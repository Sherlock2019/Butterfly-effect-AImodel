import { checkLogin, cookieHeader, isAdmin, makeSession } from "@/lib/admin/auth";
import { cliEnabled } from "@/lib/admin/claude-cli";

export const dynamic = "force-dynamic";

const tries = new Map<string, number[]>();
const ipOf = (req: Request) => (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || req.headers.get("x-real-ip") || "local";
const secure = (req: Request) => (req.headers.get("x-forwarded-proto") || new URL(req.url).protocol.replace(":", "")) === "https";

export async function GET(req: Request) {
  return Response.json({ admin: isAdmin(req), serverKey: !!process.env.ANTHROPIC_API_KEY, subscription: cliEnabled() });
}

export async function POST(req: Request) {
  const ip = ipOf(req);
  const now = Date.now();
  const recent = (tries.get(ip) || []).filter((t) => now - t < 15 * 60_000);
  if (recent.length >= 10) return Response.json({ ok: false, error: "Too many attempts: wait 15 minutes." }, { status: 429 });
  const b = (await req.json().catch(() => ({}))) as { user?: string; pass?: string };
  if (!checkLogin(b.user ?? "", b.pass ?? "")) {
    tries.set(ip, [...recent, now]);
    return Response.json({ ok: false, error: "Wrong login or password." }, { status: 401 });
  }
  tries.delete(ip);
  return new Response(JSON.stringify({ ok: true }), { headers: { "Content-Type": "application/json", "Set-Cookie": cookieHeader(makeSession(), 7 * 86400, secure(req)) } });
}

export async function DELETE(req: Request) {
  return new Response(JSON.stringify({ ok: true }), { headers: { "Content-Type": "application/json", "Set-Cookie": cookieHeader("", 0, secure(req)) } });
}
