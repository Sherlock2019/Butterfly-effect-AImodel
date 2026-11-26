import { BOT_UA, recordEvents, trackPayload } from "@/lib/admin/analytics";
import { isAdmin } from "@/lib/admin/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Public beacon endpoint for the visitor tracker (components/Tracker.tsx), ported from Myweb.
// Always answers 204 for ignored traffic so the browser has nothing to retry.

const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 60;
const hits = new Map<string, number[]>();

function limited(id: string, now = Date.now()) {
  const list = (hits.get(id) || []).filter((t) => now - t < WINDOW_MS);
  list.push(now);
  hits.set(id, list);
  if (hits.size > 10_000) hits.clear();
  return list.length > MAX_PER_WINDOW;
}

const done = () => new Response(null, { status: 204 });
const clientIp = (req: Request) => (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || req.headers.get("x-real-ip") || "local";
function sameOrigin(req: Request) {
  const o = req.headers.get("origin");
  if (!o) return true; // sendBeacon from same-origin pages may omit it
  try { return new URL(o).host === (req.headers.get("x-forwarded-host") || req.headers.get("host")); } catch { return false; }
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return new Response(null, { status: 403 });
  const ua = req.headers.get("user-agent") || "";
  if (!ua || BOT_UA.test(ua)) return done();
  const ip = clientIp(req);
  if (limited(ip)) return new Response(null, { status: 429 });
  if (isAdmin(req)) return done(); // don't count the owner's own visits

  const text = await req.text();
  if (text.length > 64_000) return new Response(null, { status: 413 });
  let body: unknown;
  try { body = JSON.parse(text); } catch { return new Response(null, { status: 400 }); }
  const parsed = trackPayload.safeParse(body);
  if (!parsed.success) return new Response(null, { status: 400 });
  await recordEvents(parsed.data, { ip, ua, headers: req.headers });
  return done();
}
