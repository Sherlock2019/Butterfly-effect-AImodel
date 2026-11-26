/**
 * Polymarket listener: open prediction markets that bear on the Earth's economy and future, from
 * Polymarket's public Gamma API (read-only, no key, nothing about the visitor is sent).
 * Cached 60 s on the server. Each market: question, Yes probability, end date, volume, topic, link.
 */

export const dynamic = "force-dynamic";

const TOPICS = ["economy", "tech", "finance", "business", "climate", "geopolitics", "science"] as const;
const GAMMA = "https://gamma-api.polymarket.com/events";

interface GammaMarket { question?: string; outcomes?: string; outcomePrices?: string; endDate?: string; closed?: boolean; active?: boolean; volume?: string | number; slug?: string }
interface GammaEvent { title?: string; slug?: string; endDate?: string; volume?: number; markets?: GammaMarket[] }

export interface PmMarket { id: string; topic: string; event: string; question: string; yes: number | null; end: string | null; volume: number; url: string }

let cache: { at: number; body: { ok: true; markets: PmMarket[]; fetchedAt: string } } | null = null;

async function topic(t: string): Promise<PmMarket[]> {
  const r = await fetch(`${GAMMA}?closed=false&active=true&limit=24&order=volume&ascending=false&tag_slug=${t}`, { signal: AbortSignal.timeout(8000), cache: "no-store" });
  if (!r.ok) throw new Error(`Polymarket ${r.status}`);
  const events = (await r.json()) as GammaEvent[];
  const now = Date.now();
  const out: PmMarket[] = [];
  for (const e of events) {
    // the event's leading open market (the one closest to resolving that is still open)
    const open = (e.markets ?? []).filter((m) => !m.closed && m.active !== false && (!m.endDate || Date.parse(m.endDate) > now))
      .sort((a, b) => Date.parse(a.endDate ?? "9999") - Date.parse(b.endDate ?? "9999"));
    const m = open[0];
    if (!m?.question) continue;
    let yes: number | null = null;
    try {
      const outs = JSON.parse(m.outcomes ?? "[]") as string[];
      const prices = (JSON.parse(m.outcomePrices ?? "[]") as string[]).map(Number);
      const i = outs.findIndex((o) => /^yes$/i.test(o));
      yes = prices[i >= 0 ? i : 0] ?? null;
    } catch { /* leave null */ }
    out.push({ id: `${t}-${m.slug ?? m.question}`, topic: t, event: e.title ?? m.question, question: m.question, yes, end: m.endDate ?? e.endDate ?? null, volume: Number(e.volume ?? m.volume ?? 0), url: `https://polymarket.com/event/${e.slug ?? ""}` });
  }
  return out;
}

export async function GET() {
  if (cache && Date.now() - cache.at < 60_000) return Response.json(cache.body);
  try {
    const lists = await Promise.allSettled(TOPICS.map(topic));
    const seen = new Set<string>();
    const markets = lists.flatMap((l) => (l.status === "fulfilled" ? l.value : []))
      .filter((m) => (seen.has(m.question) ? false : (seen.add(m.question), true)))
      .sort((a, b) => b.volume - a.volume);
    if (!markets.length) throw new Error("Polymarket returned no open markets");
    cache = { at: Date.now(), body: { ok: true, markets, fetchedAt: new Date().toISOString() } };
    return Response.json(cache.body);
  } catch (e) {
    return Response.json({ ok: false, error: e instanceof Error ? e.message : "Polymarket unavailable", markets: [] });
  }
}
