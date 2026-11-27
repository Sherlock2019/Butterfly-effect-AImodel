"use client";

/**
 * The future: a Polymarket simulator (live open prediction markets → the world each one most affects
 * → "what if YES / NO" runs through the cascade) and a time-travel control (Earth in 1 · 3 · 5 · 10 ·
 * 50 · 100 years). Market prices are traders' probabilities, not this app's predictions; reference
 * projections are quoted with their source, not computed here.
 */

import { useEffect, useMemo, useState } from "react";
import type { PmMarket } from "@/app/api/polymarket/route";
import { route } from "@/lib/router";
import { WORLDS, color, worldById, type TopWorldId } from "@/lib/worlds";

export type Pm = { state: "loading" } | { state: "ok"; markets: PmMarket[]; at: string } | { state: "error"; error: string };

export function usePolymarket(): Pm {
  const [pm, setPm] = useState<Pm>({ state: "loading" });
  useEffect(() => {
    let alive = true;
    const load = () => fetch("/api/polymarket").then((r) => r.json()).then((d) => {
      if (!alive) return;
      setPm(d.ok ? { state: "ok", markets: d.markets, at: d.fetchedAt } : { state: "error", error: d.error });
    }).catch(() => alive && setPm({ state: "error", error: "Polymarket unavailable" }));
    load();
    const id = window.setInterval(load, 60_000);
    return () => { alive = false; window.clearInterval(id); };
  }, []);
  return pm;
}

const pct = (p: number | null) => (p === null ? "–" : `${Math.round(p * 100)}%`);
const date = (s: string | null) => (s ? new Date(s).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) : "open");
const money = (v: number) => (v >= 1e6 ? `$${(v / 1e6).toFixed(1)}M` : v >= 1e3 ? `$${Math.round(v / 1e3)}K` : `$${Math.round(v)}`);

/* ---------------- Polymarket simulator ---------------- */
const TOPICS: Record<string, { label: string; world: TopWorldId }> = {
  economy: { label: "Economy", world: "society" },
  tech: { label: "Tech", world: "digital" },
  finance: { label: "Finance", world: "business" },
  business: { label: "Business", world: "business" },
  climate: { label: "Environment", world: "earth" },
  geopolitics: { label: "Geopolitics", world: "government" },
  science: { label: "Science", world: "physical" },
};

/** The world a market topic points to when the word router has no rule for its question. */
export const topicWorld = (topic: string): TopWorldId | null => TOPICS[topic]?.world ?? null;

/** The world a market most affects: ACMP's router on the question; if no rule matches, the topic's world. */
function worldOf(m: PmMarket): { world: TopWorldId; how: string } {
  const r = route({ text: m.question });
  return r.fallback ? { world: TOPICS[m.topic]?.world ?? "society", how: `topic: ${TOPICS[m.topic]?.label ?? m.topic}` } : { world: r.world, how: `router rule ${r.rule}` };
}

export function MarketSim({ pm, onSimulate, onClose }: {
  pm: Pm;
  /** Run "this market resolves YES / NO" through the cascade. */
  onSimulate: (text: string, question: string, yes: boolean, topic: string) => void;
  onClose: () => void;
}) {
  const [topic, setTopic] = useState("all");
  const [world, setWorld] = useState<TopWorldId | null>(null);
  const routed = useMemo(() => (pm.state === "ok" ? pm.markets.map((m) => ({ m, ...worldOf(m) })) : []), [pm]);
  const inTopic = routed.filter((x) => topic === "all" || x.m.topic === topic);
  const pressure = WORLDS.map((w) => {
    const xs = inTopic.filter((x) => x.world === w.id);
    return { w, n: xs.length, vol: xs.reduce((s, x) => s + x.m.volume, 0) };
  });
  const maxVol = Math.max(1, ...pressure.map((p) => p.vol));
  const cards = inTopic.filter((x) => !world || x.world === world).slice(0, 30);

  return (
    <div className="scroll absolute inset-0 z-30 overflow-y-auto bg-[var(--bg)] p-4">
      <header className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="hud-label !text-[var(--accent)]">Polymarket simulator · markets → worlds</p>
          <h2 className="mt-1 text-[20px] font-semibold leading-tight">What the crowd expects next, and which world it moves.</h2>
        </div>
        <span className="mono faint text-[10px]">{pm.state === "ok" ? `live · ${new Date(pm.at).toLocaleTimeString()} · ${pm.markets.length} markets` : pm.state === "loading" ? "listening…" : "offline"}</span>
        <button type="button" className="hbtn !py-1 !text-[10px]" onClick={onClose}>✕ Back to the world view</button>
      </header>

      <div className="mt-3 flex flex-wrap gap-1" role="group" aria-label="Market topic">
        {[["all", "All"], ...Object.entries(TOPICS).map(([k, v]) => [k, v.label])].map(([k, l]) => (
          <button key={k} type="button" className="hbtn !px-2.5 !py-1 !text-[10px]" aria-pressed={topic === k} onClick={() => setTopic(k)}>{l}</button>
        ))}
      </div>

      {/* world pressure: how much market money bears on each world */}
      <section className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-5" aria-label="Market pressure by world">
        {pressure.map(({ w, n, vol }) => (
          <button key={w.id} type="button" aria-pressed={world === w.id} onClick={() => setWorld(world === w.id ? null : (w.id as TopWorldId))}
            className={`glass-flat px-2.5 py-2 text-left transition ${world === w.id ? "ring-1 ring-[var(--accent)]" : "hover:bg-[var(--accent-dim)]"} ${n ? "" : "opacity-40"}`}>
            <span className="flex items-center gap-1.5 text-[11.5px] font-semibold"><span aria-hidden>{w.icon}</span><span className="truncate">{w.short}</span></span>
            <span className="mt-1.5 block h-1 overflow-hidden rounded bg-[var(--glass-border)]"><span className="block h-full" style={{ width: `${(vol / maxVol) * 100}%`, background: color(w.id) }} /></span>
            <span className="mono faint mt-1 block text-[9.5px]">{n} market{n === 1 ? "" : "s"} · {money(vol)}</span>
          </button>
        ))}
      </section>

      {pm.state === "error" && <p className="mt-3 text-[12px] text-[var(--amber)]">Polymarket did not answer ({pm.error}). It retries every minute.</p>}

      <ul className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-2 2xl:grid-cols-3">
        {cards.map(({ m, world: wid, how }) => {
          const w = worldById(wid);
          return (
            <li key={m.id} className="glass flex flex-col gap-2 !rounded-xl p-3">
              <div className="flex items-start gap-2">
                <a href={m.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 text-[13px] font-semibold leading-snug hover:text-[var(--accent)]">{m.question}</a>
                <span className="mono text-[20px] font-semibold leading-none text-[var(--accent)]">{pct(m.yes)}</span>
              </div>
              <p className="faint text-[10.5px]" title={how}>moves → <span className="dim">{w.icon} {w.name}</span> · {how}</p>
              <div className="flex gap-1.5">
                <button type="button" className="hbtn flex-1 !py-1.5 !text-[10.5px]" onClick={() => onSimulate(m.question, m.question, true, m.topic)} title="Simulate: this happens">Yes — simulate</button>
                <button type="button" className="hbtn flex-1 !py-1.5 !text-[10.5px]" onClick={() => onSimulate(`It does not happen: ${m.question}`, m.question, false, m.topic)} title="Simulate: this does not happen">No — simulate</button>
              </div>
              <p className="mono faint flex justify-between text-[9.5px]"><span>{money(m.volume)} vol · {TOPICS[m.topic]?.label ?? m.topic}</span><span>ends {date(m.end)}</span></p>
            </li>
          );
        })}
      </ul>
      <p className="faint mt-3 text-[10.5px] leading-snug">
        Source: Polymarket public API (read-only, refreshed every minute). Odds are traders&apos; probabilities, not this app&apos;s.
        The world a market moves is chosen by ACMP&apos;s word router, or by its topic when no rule matches. Yes / No sends that outcome
        through the prototype cascade (illustrative). Not financial advice.
      </p>
    </div>
  );
}

/* ---------------- Real world events (right panel): Polymarket as the live source of world events ---------------- */
export function RealWorldEvents({ pm, onPick, onMore }: { pm: Pm; onPick: (question: string, topic: string) => void; onMore: () => void }) {
  const [open, setOpen] = useState(true);
  const [topic, setTopic] = useState("all");
  const list = pm.state === "ok" ? pm.markets.filter((m) => topic === "all" || m.topic === topic).slice(0, 8).map((m) => ({ m, w: worldById(worldOf(m).world) })) : [];
  return (
    <section className="border-b hairline px-4 py-3" aria-label="Real world events">
      <header className="flex items-center justify-between gap-2">
        <h2 className="hud-label !text-[var(--accent)]">Real world events · from Polymarket, real time</h2>
        <span className="flex items-center gap-2">
          <span className="mono faint text-[9.5px]">{pm.state === "ok" ? `Polymarket · ${new Date(pm.at).toLocaleTimeString()}` : pm.state === "loading" ? "listening…" : "offline"}</span>
          <button type="button" className="faint text-[10px] hover:text-[var(--text)]" aria-expanded={open} onClick={() => setOpen((o) => !o)}>{open ? "collapse" : "expand"}</button>
        </span>
      </header>
      {open && (
        <>
          <p className="faint mt-1 text-[11px] leading-snug">Events the world is betting on right now, refreshed every minute from Polymarket. Click one: the Earth flies to where it plays out and the event runs through the ten worlds (Claude predicts each layer when a key is set); the % is traders&apos; odds that it happens.</p>
          <div className="mt-2 flex flex-wrap gap-1" role="group" aria-label="Event topic">
            {[["all", "All"], ...Object.entries(TOPICS).map(([k, v]) => [k, v.label])].map(([k, l]) => (
              <button key={k} type="button" className="hbtn !px-2 !py-0.5 !text-[9.5px]" aria-pressed={topic === k} onClick={() => setTopic(k)}>{l}</button>
            ))}
          </div>
          {pm.state === "error" && <p className="mt-2 text-[11.5px] text-[var(--amber)]">Polymarket did not answer ({pm.error}); retrying every minute.</p>}
          <ul className="mt-2 flex flex-col gap-1">
            {list.map(({ m, w }) => (
              <li key={m.id}>
                <button type="button" onClick={() => onPick(m.question, m.topic)} className="glass-flat flex w-full items-center gap-2 px-2.5 py-1.5 text-left hover:ring-1 hover:ring-[var(--accent)]" title={`Run through the worlds · moves ${w.name}`}>
                  <span aria-hidden className="text-[14px]">{w.icon}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12px] font-medium">{m.question}</span>
                    <span className="mono faint block text-[9.5px]">{w.short} · {money(m.volume)} · by {date(m.end)}</span>
                  </span>
                  <span className="mono text-[12px] font-semibold text-[var(--accent)]">{pct(m.yes)}</span>
                </button>
              </li>
            ))}
          </ul>
          <button type="button" className="hbtn mt-2 w-full !py-1 !text-[10px]" onClick={onMore}>📈 All markets · simulate Yes / No</button>
        </>
      )}
    </section>
  );
}

/* ---------------- time travel ---------------- */
export const HORIZONS = [0, 1, 3, 5, 10, 50, 100] as const;
export type Horizon = (typeof HORIZONS)[number];

/** Reference projections quoted from published sources (not computed by this app). */
function reference(h: Horizon): { text: string; src: string }[] {
  if (h === 0) return [{ text: "The 2011–2020 decade was about 1.1 °C warmer than 1850–1900.", src: "IPCC AR6 (2023)" }];
  if (h <= 10) return [{ text: "Global warming is likely to reach 1.5 °C in the early 2030s in all emission scenarios assessed.", src: "IPCC AR6 Synthesis Report (2023)" }];
  return [
    { text: "Intermediate emissions (SSP2-4.5): best estimate 2.7 °C of warming by 2081–2100 (range 2.1–3.5 °C).", src: "IPCC AR6 (2023)" },
    { text: "World population is projected to peak at about 10.3 billion in the mid-2080s.", src: "UN World Population Prospects 2024" },
  ];
}

export function TimeTravel({ h, setH, pm }: { h: Horizon; setH: (h: Horizon) => void; pm: Pm }) {
  const year = new Date().getFullYear() + h;
  const until = Date.UTC(year, 11, 31);
  const markets = pm.state === "ok" ? pm.markets.filter((m) => m.end && Date.parse(m.end) <= until) : [];
  return (
    <div className="glass w-[min(340px,100%)] p-3">
      <div className="flex items-center justify-between">
        <p className="hud-label !text-[var(--accent)]">Time travel</p>
        <p className="mono text-[18px] font-semibold tracking-wider">{year}</p>
      </div>
      <div className="mt-2 flex overflow-hidden rounded-lg border hairline" role="group" aria-label="Years ahead">
        {HORIZONS.map((y) => (
          <button key={y} type="button" aria-pressed={h === y} onClick={() => setH(y)}
            className={`mono flex-1 py-1 text-[10.5px] ${h === y ? "bg-[var(--accent)] text-[var(--bg)]" : "dim hover:bg-[var(--accent-dim)]"}`}>{y === 0 ? "Now" : `+${y}`}</button>
        ))}
      </div>
      <ul className="mt-2.5 flex flex-col gap-1.5">
        {reference(h).map((r) => (
          <li key={r.text} className="text-[11.5px] leading-snug">{r.text} <span className="faint">— {r.src}</span></li>
        ))}
      </ul>
      {h > 0 && (
        <div className="mt-2.5 border-t hairline pt-2">
          <p className="hud-label">Markets resolving by {year}</p>
          {markets.length ? (
            <ul className="mt-1 flex flex-col gap-1">
              {markets.slice(0, 3).map((m) => <li key={m.id} className="flex gap-2 text-[11px]"><span className="mono w-9 text-right text-[var(--accent)]">{pct(m.yes)}</span><span className="dim min-w-0 flex-1 truncate" title={m.question}>{m.question}</span></li>)}
              {markets.length > 3 && <li className="faint text-[10px]">+ {markets.length - 3} more in the Markets simulator</li>}
            </ul>
          ) : <p className="faint mt-1 text-[11px]">{pm.state === "ok" ? "No open market reaches this far: beyond the crowd's horizon." : "Waiting for Polymarket…"}</p>}
        </div>
      )}
      <p className="faint mt-2 text-[10px]">The Earth&apos;s tint is a visual mood, not a climate simulation. Consequences in this app are possible, not dated.</p>
    </div>
  );
}
