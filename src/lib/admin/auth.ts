/**
 * Owner login for the admin backend (Shift+A). One account. The password is checked on the server against a
 * SHA-256 hash (override with BF_ADMIN_USER / BF_ADMIN_PASSWORD_SHA256); the session is an HMAC-signed,
 * httpOnly cookie valid 7 days. The signing secret comes from BF_SESSION_SECRET or a random file in the data dir.
 */

import { createHash, createHmac, randomBytes, timingSafeEqual } from "crypto";
import { promises as fs, readFileSync, writeFileSync, mkdirSync } from "fs";
import path from "path";
import { dataDir } from "./analytics";

export const COOKIE = "bf_admin";
const USER = process.env.BF_ADMIN_USER || "Dzoan";
// sha256("oneworld"), the password the owner chose; replace via BF_ADMIN_PASSWORD_SHA256
const PASS_SHA256 = process.env.BF_ADMIN_PASSWORD_SHA256 || "1c94bb574e40820c8a5a8a13b293387f98f8365ad15d24375b6875339173503c";
const TTL_MS = 7 * 86_400_000;

let secret: Buffer | null = null;
function key(): Buffer {
  if (secret) return secret;
  if (process.env.BF_SESSION_SECRET) return (secret = Buffer.from(process.env.BF_SESSION_SECRET));
  const f = path.join(dataDir(), "session.key");
  try { secret = readFileSync(f); } catch {
    mkdirSync(dataDir(), { recursive: true });
    secret = randomBytes(32);
    writeFileSync(f, secret, { mode: 0o600 });
  }
  return secret;
}

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export function checkLogin(user: string, pass: string) {
  return same(user.trim().toLowerCase(), USER.toLowerCase()) && same(sha256(pass), PASS_SHA256);
}

export function makeSession(): string {
  const exp = Date.now() + TTL_MS;
  const body = `${USER}.${exp}`;
  return `${body}.${createHmac("sha256", key()).update(body).digest("base64url")}`;
}

function valid(token: string | undefined): boolean {
  if (!token) return false;
  const i = token.lastIndexOf(".");
  const body = token.slice(0, i), sig = token.slice(i + 1);
  const exp = Number(body.split(".").pop());
  return !!sig && exp > Date.now() && same(sig, createHmac("sha256", key()).update(body).digest("base64url"));
}

export function isAdmin(req: Request): boolean {
  const c = req.headers.get("cookie") || "";
  const m = c.match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`));
  return valid(m ? decodeURIComponent(m[1]) : undefined);
}

export const cookieHeader = (value: string, maxAge: number, secure: boolean) =>
  `${COOKIE}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure ? "; Secure" : ""}`;

/* ---------- Claude history: every chatbot question and prediction, by model ---------- */
export interface HistoryRow { ts: number; kind: "ask" | "predict"; model: string; who: "owner" | "visitor"; input: string; output: string; ok: boolean }

export async function logHistory(r: HistoryRow) {
  const dir = path.join(dataDir(), "history");
  await fs.mkdir(dir, { recursive: true });
  await fs.appendFile(path.join(dir, `${new Date(r.ts).toISOString().slice(0, 7)}.jsonl`), JSON.stringify(r) + "\n").catch(() => {});
}

export async function readHistory(limit = 300): Promise<HistoryRow[]> {
  const dir = path.join(dataDir(), "history");
  const files = (await fs.readdir(dir).catch(() => [] as string[])).filter((f) => f.endsWith(".jsonl")).sort().slice(-3);
  const rows: HistoryRow[] = [];
  for (const f of files) {
    for (const line of (await fs.readFile(path.join(dir, f), "utf8").catch(() => "")).split("\n")) {
      try { if (line) rows.push(JSON.parse(line)); } catch { /* torn line */ }
    }
  }
  return rows.sort((a, b) => b.ts - a.ts).slice(0, limit);
}
