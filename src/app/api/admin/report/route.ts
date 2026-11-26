import { buildReport, readEvents, visitorCounts } from "@/lib/admin/analytics";
import { isAdmin, readHistory } from "@/lib/admin/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Admin metrics (owner only): visits, visitors, sources, places, devices, pages, sessions + Claude history. */
export async function GET(req: Request) {
  if (!isAdmin(req)) return Response.json({ ok: false, error: "Sign in first (Shift+A)." }, { status: 401 });
  const days = Math.min(365, Math.max(1, Number(new URL(req.url).searchParams.get("days")) || 30));
  const dayMs = 86_400_000;
  const since = Math.floor(Date.now() / dayMs) * dayMs - (days - 1) * dayMs;
  const [events, counts, history] = await Promise.all([readEvents(since).catch(() => []), visitorCounts(), readHistory()]);
  const report = buildReport(events, days);
  return Response.json({ ok: true, report: { ...report, clicks: undefined }, counts, history });
}
