"use client";

/**
 * Admin backend (owner only, Shift+A from any page): visitor metrics ported from the owner's portfolio site
 * (Myweb) + the history of Claude chatbot questions and predictions, by model.
 */

import { useCallback, useEffect, useState } from "react";
import type { AnalyticsReport, VisitorCounts } from "@/lib/admin/analytics";
import type { HistoryRow } from "@/lib/admin/auth";

type Data = { report: AnalyticsReport; counts: VisitorCounts; history: HistoryRow[] };
const fmtDur = (s: number) => (s >= 60 ? `${Math.floor(s / 60)} min ${Math.round(s % 60)} s` : `${Math.round(s)} s`);
const when = (ts: number) => new Date(ts).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });

function Login({ onDone }: { onDone: () => void }) {
  const [user, setUser] = useState("");
  const [pass, setPass] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const go = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await fetch("/api/admin/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ user, pass }) }).then((x) => x.json()).catch(() => ({ ok: false, error: "network error" }));
    if (r.ok) { localStorage.setItem("bf.admin", "1"); onDone(); } else setErr(r.error);
  };
  return (
    <form onSubmit={go} className="glass mx-auto mt-[12vh] w-[min(380px,92vw)] p-6">
      <p className="hud-label !text-[var(--accent)]">Butterfly · admin</p>
      <h1 className="mt-2 text-[20px] font-semibold">Sign in</h1>
      <label className="faint mt-4 block text-[11px]" htmlFor="u">Login</label>
      <input id="u" className="hfield mt-1" autoComplete="username" value={user} onChange={(e) => setUser(e.target.value)} autoFocus />
      <label className="faint mt-3 block text-[11px]" htmlFor="p">Password</label>
      <input id="p" type="password" className="hfield mt-1" autoComplete="current-password" value={pass} onChange={(e) => setPass(e.target.value)} />
      {err && <p className="mt-3 text-[12px] text-[var(--bad)]">{err}</p>}
      <button type="submit" className="hbtn-primary mt-4 w-full">Sign in</button>
      <a href="/" className="faint mt-3 block text-center text-[11px] hover:text-[var(--text)]">← back to the console</a>
    </form>
  );
}

function Bars({ rows, label }: { rows: { k: string; n: number }[]; label: string }) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <section className="glass p-4">
      <p className="hud-label">{label}</p>
      <div className="mt-3 flex h-40 items-end gap-[3px]">
        {rows.map((r) => (
          <div key={r.k} className="flex min-w-0 flex-1 flex-col items-center justify-end" title={`${r.k}: ${r.n}`}>
            <span className="mono mb-0.5 text-[9px] text-[var(--accent)]">{r.n || ""}</span>
            <span className="w-full rounded-t bg-[var(--accent)]" style={{ height: `${(r.n / max) * 100}%`, minHeight: r.n ? 2 : 0, opacity: 0.85 }} />
          </div>
        ))}
      </div>
      <div className="mono faint mt-1 flex justify-between text-[9px]"><span>{rows[0]?.k}</span><span>{rows[rows.length - 1]?.k}</span></div>
    </section>
  );
}

function Top({ title, rows }: { title: string; rows: { key: string; n: number }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <section className="glass p-4">
      <p className="hud-label">{title}</p>
      <ul className="mt-2 flex flex-col gap-1.5">
        {rows.length ? rows.map((r) => (
          <li key={r.key} className="text-[12px]">
            <div className="flex justify-between gap-2"><span className="truncate">{r.key}</span><span className="mono text-[var(--accent)]">{r.n}</span></div>
            <span className="mt-0.5 block h-1 rounded bg-[var(--glass-border)]"><span className="block h-full rounded bg-[var(--accent)]" style={{ width: `${(r.n / max) * 100}%` }} /></span>
          </li>
        )) : <li className="faint text-[12px]">No data yet.</li>}
      </ul>
    </section>
  );
}

export default function Admin() {
  const [admin, setAdmin] = useState<boolean | null>(null);
  const [serverKey, setServerKey] = useState(false);
  const [days, setDays] = useState(30);
  const [data, setData] = useState<Data | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const check = useCallback(() => fetch("/api/admin/login").then((r) => r.json()).then((d) => { setAdmin(d.admin); setServerKey(d.serverKey); if (!d.admin) localStorage.removeItem("bf.admin"); }), []);
  useEffect(() => { check(); }, [check]);
  useEffect(() => {
    if (!admin) return;
    fetch(`/api/admin/report?days=${days}`).then((r) => r.json()).then((d) => (d.ok ? setData(d) : setErr(d.error))).catch(() => setErr("network error"));
  }, [admin, days]);

  if (admin === null) return <main className="gridbg min-h-screen" />;
  if (!admin) return <main className="gridbg min-h-screen p-4"><Login onDone={check} /></main>;

  const r = data?.report;
  const byModel = Object.entries((data?.history ?? []).reduce<Record<string, { ask: number; predict: number }>>((m, h) => {
    m[h.model] ??= { ask: 0, predict: 0 }; m[h.model][h.kind]++; return m;
  }, {}));
  return (
    <main className="gridbg min-h-screen p-4 sm:p-6">
      <header className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="hud-label !text-[var(--accent)]">Butterfly Effect Prediction · admin</p>
          <h1 className="mt-1 text-[22px] font-semibold">Connections & predictions</h1>
        </div>
        <div className="flex gap-1" role="group" aria-label="Range">
          {[[1, "Today"], [7, "7 days"], [30, "30 days"], [90, "90 days"]].map(([d, l]) => (
            <button key={d} type="button" className="hbtn !py-1 !text-[10px]" aria-pressed={days === d} onClick={() => setDays(d as number)}>{l}</button>
          ))}
        </div>
        <a href="/" className="hbtn !py-1 !text-[10px]">← Console</a>
        <button type="button" className="hbtn !py-1 !text-[10px]" onClick={async () => { await fetch("/api/admin/login", { method: "DELETE" }); localStorage.removeItem("bf.admin"); setAdmin(false); }}>Sign out</button>
      </header>
      <p className="faint mt-2 text-[11.5px]">
        Claude for the owner: {serverKey ? <span className="text-[var(--good)]">server API key set: the chat and Claude engine work while you are signed in.</span> : <span className="text-[var(--good)]">your Claude subscription (Claude Code signed in on the server) answers while you are signed in, within your plan&apos;s usage limits; visitors still need their own key.</span>}
        {" "}Your own visits are not counted while signed in.
      </p>
      {err && <p className="mt-3 text-[var(--bad)]">{err}</p>}

      {r && data && (
        <>
          <section className="mt-4 grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-7">
            {[["Visitors today", data.counts.today], ["Visitors 7 d", data.counts.week], ["Visitors 30 d", data.counts.month], ["Visits", r.totals.visits], ["Page views", r.totals.pageviews], ["Avg. time", fmtDur(r.totals.avgDur)], ["Claude calls", data.history.length]].map(([k, v]) => (
              <div key={k as string} className="glass p-3"><p className="hud-label">{k}</p><p className="mono mt-1 text-[22px] font-semibold">{v}</p></div>
            ))}
          </section>
          <div className="mt-3 grid gap-3 lg:grid-cols-2">
            {days === 1
              ? <Bars label="Visits per hour today (UTC)" rows={r.hourly.map((h) => ({ k: `${h.hour}h`, n: h.n }))} />
              : <Bars label={`Visits per day · last ${days} days`} rows={r.daily.map((d) => ({ k: d.day.slice(5), n: d.n }))} />}
            <Top title="Sources" rows={r.sources} />
          </div>
          <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            <Top title="Places (country / language)" rows={r.places} />
            <Top title="Devices" rows={r.devices} />
            <Top title="Pages" rows={r.pages} />
            <Top title="Tracking links (?r=name)" rows={r.refs.map((x) => ({ key: x.ref, n: x.visits }))} />
          </div>

          <section className="glass mt-3 p-4">
            <p className="hud-label !text-[var(--accent)]">Claude history · questions and predictions by model</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {byModel.length ? byModel.map(([m, c]) => <span key={m} className="chip">{m} · {c.predict} predictions · {c.ask} questions</span>) : <span className="faint text-[12px]">No Claude calls yet.</span>}
            </div>
            <div className="scroll mt-3 max-h-[420px] overflow-auto">
              <table className="tbl">
                <thead><tr><th>When</th><th>Kind</th><th>Model</th><th>Who</th><th>Input</th><th>Result</th></tr></thead>
                <tbody>
                  {data.history.map((h, i) => (
                    <tr key={i}>
                      <td className="mono whitespace-nowrap !text-[11px]">{when(h.ts)}</td>
                      <td className="!font-normal">{h.kind === "predict" ? "prediction" : "question"}</td>
                      <td className="mono !text-[11px]">{h.model}</td>
                      <td>{h.who}</td>
                      <td className="max-w-[320px] !text-[12px]">{h.input}</td>
                      <td className={`max-w-[420px] !text-[12px] ${h.ok ? "" : "text-[var(--amber)]"}`}><span className="line-clamp-4">{h.output}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="glass mt-3 p-4">
            <p className="hud-label">Recent visits</p>
            <div className="scroll mt-2 max-h-[420px] overflow-auto">
              <table className="tbl">
                <thead><tr><th>Start</th><th>Source</th><th>Place</th><th>Device</th><th>Pages</th><th>Time</th><th>Clicks</th></tr></thead>
                <tbody>
                  {r.recent.map((s) => (
                    <tr key={s.sid}>
                      <td className="mono whitespace-nowrap !text-[11px]">{when(s.start)}</td>
                      <td className="!font-normal">{s.ref ? `${s.ref} · ` : ""}{s.src || "Direct"}</td>
                      <td>{s.where || "–"}</td><td>{s.dev}</td>
                      <td className="!text-[12px]">{s.pages.join(", ")}</td>
                      <td className="mono">{fmtDur(s.dur)}</td><td className="mono">{s.clicks}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <p className="faint mt-3 text-[10.5px]">Cookie-free, self-hosted metrics (ported from the portfolio site): no IP address stored; unique visitors use a daily-salted hash. Data lives on the server in ~/.butterfly-data, outside the app folders, so every deploy keeps it.</p>
        </>
      )}
    </main>
  );
}
