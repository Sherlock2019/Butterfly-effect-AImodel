/**
 * Owner-only "use my Claude subscription" mode: answer through the Claude Code CLI (`claude -p`), which is signed in
 * with the owner's claude.ai account on the server, instead of the paid API. Used only for the signed-in owner.
 * Safety: no tools (--tools ""), no MCP servers, no settings or session files, run in an empty temp folder, so text
 * from Polymarket or the chat can only produce text. Options verified against Claude Code 2.1.311 `claude --help`.
 */

import { execFile } from "child_process";
import { mkdtempSync } from "fs";
import os from "os";
import path from "path";

export const cliEnabled = () => process.env.BF_OWNER_CLAUDE_CLI !== "0";

interface CliResult { is_error?: boolean; result?: string; structured_output?: unknown; api_error?: string }

export function runClaudeCli(prompt: string, system: string, schema?: object, timeoutMs = 240_000): Promise<{ ok: true; text: string; json?: unknown } | { ok: false; error: string }> {
  const args = ["-p", prompt, "--output-format", "json", "--no-session-persistence", "--tools", "", "--strict-mcp-config",
    "--setting-sources", "", "--system-prompt", system];
  if (schema) args.push("--json-schema", JSON.stringify(schema));
  const cwd = mkdtempSync(path.join(os.tmpdir(), "bf-claude-"));
  return new Promise((resolve) => {
    const child = execFile(process.env.BF_CLAUDE_BIN || "claude", args, { cwd, timeout: timeoutMs, maxBuffer: 8 * 1024 * 1024, env: { ...process.env, ANTHROPIC_API_KEY: "" } }, (err, stdout, stderr) => {
      let r: CliResult | null = null;
      try { r = JSON.parse(stdout) as CliResult; } catch { /* not JSON */ }
      if (!r) {
        const reason = (stderr || String(err ?? "")).split("\n").find((l) => l.trim() && !/^warning:/i.test(l.trim())) || "no output";
        const hint = /ENOENT/.test(String(err)) ? "Claude Code is not installed on the server." : /log ?in|auth/i.test(reason) ? "Claude Code is not signed in on the server: run `claude` there and /login." : "";
        return resolve({ ok: false, error: `Claude Code (subscription) failed: ${reason}${hint ? ` ${hint}` : ""}` });
      }
      if (r.is_error) return resolve({ ok: false, error: `Claude subscription: ${r.result ?? r.api_error ?? "error"}` });
      const text = (r.result ?? "").trim();
      let json: unknown = r.structured_output;
      if (schema && json === undefined) { try { json = JSON.parse(text.replace(/^```json\s*|```$/g, "")); } catch { /* left undefined */ } }
      resolve({ ok: true, text, json });
    });
    child.stdin?.end(); // the prompt is in the args; an open stdin makes the CLI wait
  });
}
