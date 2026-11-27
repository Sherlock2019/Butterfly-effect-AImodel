/**
 * Ask Claude about the current Butterfly engine run, with the visitor's OWN Claude API key.
 * The key comes from the visitor's browser (Settings) with each request; it is used for this one call
 * and never stored or logged on the server. Claude answers only from the engine output it is given.
 */

import Anthropic from "@anthropic-ai/sdk";
import { isAdmin, logHistory } from "@/lib/admin/auth";
import { cliEnabled, runClaudeCli } from "@/lib/admin/claude-cli";

export const dynamic = "force-dynamic";

const MODELS = ["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"] as const;
type Model = (typeof MODELS)[number];

const SYSTEM = `You answer questions inside the Butterfly Effect Prediction console.
The console's engine takes an action, finds the world it directly impacts (one of ten worlds: Earth & Ecosystems,
Government, Society & Economy, Business, Social Media & News, Network, Digital & IT, Human & Animal Behaviour,
Perception, Physical World) and runs prototype cascade rules to list possible consequences in other worlds.

Answer from the ENGINE OUTPUT in the user's message. Name the worlds, consequences, rules and assumptions you rely on.
If the engine output does not support an answer, say so plainly ("the engine has no rule for that") and, if useful,
add general knowledge clearly marked "General knowledge, not from the engine:". Never invent probabilities or numbers.
The engine's cascade is illustrative (prototype rules), so do not present consequences as certain.
Keep answers short: a few sentences or a short list.`;

interface Body { question?: string; context?: string; history?: { role: "user" | "assistant"; text: string }[]; model?: string; apiKey?: string }

export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as Body;
  const owner = isAdmin(req);
  // the visitor's own key, or the owner's server key when the owner is signed in (Shift+A)
  const apiKey = (b.apiKey ?? "").trim() || (owner ? process.env.ANTHROPIC_API_KEY ?? "" : "");
  const question = (b.question ?? "").trim().slice(0, 4000);
  if (!question) return Response.json({ ok: false, error: "Empty question." }, { status: 400 });
  if (!apiKey && owner && cliEnabled()) {
    // owner without an API key: answer with the owner's Claude subscription (Claude Code CLI on the server)
    const hist = (b.history ?? []).slice(-6).map((h) => `${h.role === "user" ? "Q" : "A"}: ${h.text.slice(0, 1500)}`).join("\n");
    const r = await runClaudeCli(`ENGINE OUTPUT (current run):\n${(b.context ?? "No action has been analysed yet.").slice(0, 20000)}\n${hist ? `\nEARLIER IN THIS CHAT:\n${hist}\n` : ""}\nQUESTION: ${question}`, SYSTEM);
    await logHistory({ ts: Date.now(), kind: "ask", model: "claude subscription (Claude Code)", who: "owner", input: question, output: (r.ok ? r.text : r.error).slice(0, 4000), ok: r.ok });
    return Response.json(r.ok ? { ok: true, text: r.text || "(no answer)", model: "your Claude subscription" } : { ok: false, error: r.error });
  }
  if (!apiKey) return Response.json({ ok: false, error: "No Claude API key: add yours in ⚙ Settings." }, { status: 400 });
  const model: Model = (MODELS as readonly string[]).includes(b.model ?? "") ? (b.model as Model) : "claude-opus-5-5";

  const history: Anthropic.MessageParam[] = (b.history ?? []).slice(-8).map((h) => ({ role: h.role, content: h.text.slice(0, 4000) }));
  const messages: Anthropic.MessageParam[] = [
    ...history,
    { role: "user", content: `ENGINE OUTPUT (current run):\n${(b.context ?? "No action has been analysed yet.").slice(0, 20000)}\n\nQUESTION: ${question}` },
  ];

  const client = new Anthropic({ apiKey, maxRetries: 1 });
  try {
    const res = await client.beta.messages.create({
      model,
      max_tokens: 4000,
      system: SYSTEM,
      messages,
      output_config: { effort: "low" },
      // refusal fallback: route to a fallback model chosen by refusal category (Opus / Sonnet only)
      ...(model === "claude-haiku-5-5" ? {} : { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const }),
    });
    const log = (ok: boolean, output: string) => logHistory({ ts: Date.now(), kind: "ask", model: res.model, who: owner ? "owner" : "visitor", input: question, output: output.slice(0, 4000), ok });
    if (res.stop_reason === "refusal") { await log(false, "declined"); return Response.json({ ok: false, error: "Claude declined to answer this question." }); }
    const text = res.content.flatMap((c) => (c.type === "text" ? [c.text] : [])).join("\n").trim();
    await log(true, text);
    return Response.json({ ok: true, text: text || "(no answer)", model: res.model });
  } catch (e) {
    const msg = e instanceof Anthropic.AuthenticationError ? "Claude rejected this API key: check it in ⚙ Settings."
      : e instanceof Anthropic.PermissionDeniedError ? "This API key has no access to that model."
        : e instanceof Anthropic.RateLimitError ? "Rate limited by Claude: try again in a minute."
          : e instanceof Anthropic.BadRequestError ? `Claude refused the request: ${e.message}`
            : e instanceof Anthropic.APIConnectionError ? "Could not reach Claude from the server."
              : e instanceof Anthropic.APIError ? `Claude error ${e.status}: ${e.message}` : "Unexpected error calling Claude.";
    return Response.json({ ok: false, error: msg });
  }
}
