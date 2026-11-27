"use client";

/**
 * "Living world" chrome for the console: theme menu (incl. a 24 h clock theme), the soundtrack switch,
 * draggable column splitters and a small live solar system for the Earth view.
 */

import { useEffect, useRef, useState } from "react";
import { ElectroMusic } from "@/lib/electro-music";
import { ParadiseMusic } from "@/lib/paradise-music";
import { SpaceMusic } from "@/lib/space-music";

/* ---------------- themes ---------------- */
export const THEMES = [
  { id: "night", label: "Night" },
  { id: "day", label: "Daylight" },
  { id: "clock", label: "24 h (follows your clock)" },
  { id: "starship", label: "Starship bridge (captain's chair)" },
  { id: "neon", label: "Neon grid" },
  { id: "holo", label: "Holo 3D" },
] as const;
export type ThemeId = (typeof THEMES)[number]["id"];

/** The 24 h theme: daylight 7–17 h, dusk 17–20 h and 5–7 h, night otherwise. */
const clockTheme = (h: number) => (h >= 7 && h < 17 ? "day" : (h >= 17 && h < 20) || (h >= 5 && h < 7) ? "dusk" : "night");

export function useTheme() {
  const [theme, setTheme] = useState<ThemeId | null>(null);
  const [applied, setApplied] = useState("night");
  useEffect(() => {
    const saved = localStorage.getItem("bf.theme") as ThemeId | null;
    setTheme(saved && THEMES.some((t) => t.id === saved) ? saved : "night");
  }, []);
  useEffect(() => {
    if (!theme) return; // not read yet: never overwrite the saved choice
    localStorage.setItem("bf.theme", theme);
    const apply = () => {
      const t = theme === "clock" ? clockTheme(new Date().getHours()) : theme;
      document.documentElement.dataset.theme = t;
      setApplied(t);
    };
    apply();
    if (theme !== "clock") return;
    const id = window.setInterval(apply, 60_000);
    return () => window.clearInterval(id);
  }, [theme]);
  return { theme: theme ?? "night", setTheme, applied };
}

export function ThemeMenu({ theme, setTheme }: { theme: ThemeId; setTheme: (t: ThemeId) => void }) {
  return (
    <label className="flex items-center gap-1.5">
      <span className="sr-only">Theme</span>
      <select className="hbtn !py-1 !pr-2 !text-[10px]" value={theme} onChange={(e) => setTheme(e.target.value as ThemeId)} aria-label="Theme">
        {THEMES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
      </select>
    </label>
  );
}

/* ---------------- soundtrack ---------------- */
/** Soundtracks, all generated live in the browser (no recordings): a new ambient one, the electronic one, and
 *  the portfolio site's "Paradise" soundtrack reused unchanged. */
const TRACKS = [
  { id: "space", label: "Space chill", make: () => new SpaceMusic() },
  { id: "electro", label: "Electronic", make: () => new ElectroMusic() },
  { id: "paradise", label: "Paradise (Myweb)", make: () => new ParadiseMusic(0.6) },
] as const;
type Player = { enable: () => unknown; disable: () => void; dispose: () => void; ripple?: () => void };
let music: Player | null = null;
export const rippleChime = () => music?.ripple?.();

export function SoundButton() {
  const [on, setOn] = useState(false);
  const [track, setTrack] = useState<string>("space");
  useEffect(() => { const t = localStorage.getItem("bf.track"); if (t && TRACKS.some((x) => x.id === t)) setTrack(t); }, []);
  useEffect(() => () => { music?.dispose(); music = null; }, []);
  const start = (id: string) => { music?.dispose(); music = TRACKS.find((x) => x.id === id)!.make(); music.enable(); };
  const toggle = () => {
    if (on) music?.disable(); else start(track);
    setOn(!on);
  };
  const pick = (id: string) => {
    setTrack(id);
    localStorage.setItem("bf.track", id);
    if (on) start(id);
  };
  return (
    <span className="flex items-center">
      <button type="button" className="hbtn !rounded-r-none !px-2.5 !py-1 !text-[10px]" aria-pressed={on} onClick={toggle} title="Soundtrack, generated in your browser">
        {on ? "♪ Sound on" : "♪ Sound off"}
      </button>
      <select className="hbtn !rounded-l-none !border-l-0 !px-1.5 !py-1 !text-[10px]" value={track} onChange={(e) => pick(e.target.value)} aria-label="Soundtrack">
        {TRACKS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
      </select>
    </span>
  );
}

/* ---------------- settings: the visitor's own Claude API key (this browser only) ---------------- */
export const CLAUDE_MODELS = [
  { id: "claude-opus-5-5", label: "Claude Opus 5.5 (best)" },
  { id: "claude-sonnet-5-5", label: "Claude Sonnet 5.5 (faster)" },
  { id: "claude-haiku-5-5", label: "Claude Haiku 5.5 (cheapest)" },
];
export const claudeSettings = () => ({
  key: typeof window === "undefined" ? "" : localStorage.getItem("bf.claude.key") ?? "",
  /** Signed in as owner (Shift+A): the server uses the owner's own key; the server checks the session cookie. */
  owner: typeof window !== "undefined" && localStorage.getItem("bf.admin") === "1",
  model: typeof window === "undefined" ? CLAUDE_MODELS[0].id : localStorage.getItem("bf.claude.model") ?? CLAUDE_MODELS[0].id,
});

/** Open ⚙ Settings from anywhere (e.g. the chat's "Add your chatbot" button). */
export const openSettings = () => window.dispatchEvent(new Event("bf:open-settings"));

export function SettingsButton() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const on = () => setOpen(true);
    window.addEventListener("bf:open-settings", on);
    return () => window.removeEventListener("bf:open-settings", on);
  }, []);
  const [key, setKey] = useState("");
  const [model, setModel] = useState(CLAUDE_MODELS[0].id);
  const [saved, setSaved] = useState(false);
  const [test, setTest] = useState<string | null>(null);
  useEffect(() => { if (open) { const s = claudeSettings(); setKey(s.key); setModel(s.model); setTest(null); } }, [open]);
  const save = () => {
    if (key.trim()) localStorage.setItem("bf.claude.key", key.trim()); else localStorage.removeItem("bf.claude.key");
    localStorage.setItem("bf.claude.model", model);
    window.dispatchEvent(new Event("bf:settings-changed"));
    setSaved(true); setTimeout(() => setSaved(false), 1500);
  };
  const check = async () => {
    setTest("Testing…");
    const r = await fetch("/api/ask", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ apiKey: key.trim(), model, question: "Reply with the single word: ready" }) }).then((x) => x.json()).catch(() => ({ ok: false, error: "network error" }));
    setTest(r.ok ? `✓ Works (${r.model})` : `✗ ${r.error}`);
  };
  return (
    <>
      <button type="button" className="hbtn !px-2.5 !py-1 !text-[10px]" aria-expanded={open} onClick={() => setOpen(true)} title="Settings: use your Claude API key to answer chat questions">⚙ Settings</button>
      {open && (
        <div className="fixed inset-0 z-[100] grid place-items-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-label="Settings" onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
          <div className="glass w-[min(460px,100%)] p-5">
            <div className="flex items-center justify-between"><h2 className="hud-label !text-[var(--accent)]">Settings · Claude answers</h2><button type="button" className="hbtn !px-2 !py-0.5 !text-[10px]" onClick={() => setOpen(false)}>✕</button></div>
            <p className="dim mt-2 text-[12.5px] leading-relaxed">Add your Claude API key so questions in the chat box (ending with “?”) are answered by Claude, using the Butterfly engine&apos;s output for the current action: worlds, consequences, rules and assumptions.</p>
            <label className="mt-3 block text-[11px] faint" htmlFor="bf-key">Claude API key</label>
            <input id="bf-key" type="password" autoComplete="off" spellCheck={false} className="hfield mt-1 font-mono !text-[12px]" placeholder="sk-ant-…" value={key} onChange={(e) => setKey(e.target.value)} />
            <label className="mt-3 block text-[11px] faint" htmlFor="bf-model">Model</label>
            <select id="bf-model" className="hfield mt-1 !text-[12.5px]" value={model} onChange={(e) => setModel(e.target.value)}>
              {CLAUDE_MODELS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
            </select>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button type="button" className="hbtn-primary !py-1.5" onClick={save}>{saved ? "Saved ✓" : "Save"}</button>
              <button type="button" className="hbtn !py-1.5" onClick={check} disabled={!key.trim()}>Test key</button>
              <button type="button" className="hbtn !py-1.5" onClick={() => { setKey(""); localStorage.removeItem("bf.claude.key"); window.dispatchEvent(new Event("bf:settings-changed")); }}>Forget key</button>
              {test && <span className="mono text-[11px]">{test}</span>}
            </div>
            <p className="faint mt-3 text-[10.5px] leading-snug">Your key stays in this browser (local storage) and is sent to this site&apos;s server only to call Claude for your question; the server does not save or log it. Usage is billed to your Anthropic account. Get a key at console.anthropic.com/settings/keys. Site owner: sign in with Shift+A and leave this empty to use your own Claude subscription instead.</p>
          </div>
        </div>
      )}
    </>
  );
}

/* ---------------- splitter (drag to resize a column) ---------------- */
export function usePersisted(key: string, initial: number) {
  const [v, setV] = useState(initial);
  const loaded = useRef(false);
  useEffect(() => { const s = Number(localStorage.getItem(key)); if (s) setV(s); loaded.current = true; }, [key]);
  useEffect(() => { if (loaded.current) localStorage.setItem(key, String(v)); }, [key, v]);
  return [v, setV] as const;
}

export function Splitter({ onDrag, label }: { onDrag: (dx: number) => void; label: string }) {
  const last = useRef<number | null>(null);
  return (
    <div role="separator" aria-orientation="vertical" aria-label={label} tabIndex={0} className="splitter hidden lg:block"
      onPointerDown={(e) => { last.current = e.clientX; (e.target as HTMLElement).setPointerCapture(e.pointerId); }}
      onPointerMove={(e) => { if (last.current === null) return; onDrag(e.clientX - last.current); last.current = e.clientX; }}
      onPointerUp={() => { last.current = null; }}
      onKeyDown={(e) => { if (e.key === "ArrowLeft") onDrag(-24); if (e.key === "ArrowRight") onDrag(24); }} />
  );
}

/* ---------------- solar system (Earth view inset) ---------------- */
const PLANETS = [
  { r: 0.15, d: 0.24, size: 1.6, c: "#9aa0a6" },
  { r: 0.22, d: 0.61, size: 2.4, c: "#d9c48a" },
  { r: 0.30, d: 1, size: 2.8, c: "earth" },
  { r: 0.38, d: 1.88, size: 2.1, c: "#c8643c" },
  { r: 0.55, d: 11.9, size: 5.2, c: "#cdb08a" },
  { r: 0.69, d: 29.5, size: 4.4, c: "#e3d3a3" },
  { r: 0.82, d: 84, size: 3.2, c: "#9fd8e0" },
  { r: 0.94, d: 165, size: 3.1, c: "#5b7fd6" },
];

export function SolarSystem({ size = 200 }: { size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const dpr = window.devicePixelRatio || 1;
    cv.width = cv.height = size * dpr;
    const g = cv.getContext("2d")!;
    g.scale(dpr, dpr);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const accent = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#5ac8fa";
    const c = size / 2, R = size / 2 - 6;
    let raf = 0;
    const t0 = performance.now();
    const draw = (now: number) => {
      const t = still ? 40 : (now - t0) / 1000 + 40; // one Earth year ≈ 12 s
      g.clearRect(0, 0, size, size);
      const sun = g.createRadialGradient(c, c, 0, c, c, 14);
      sun.addColorStop(0, "#fff6d5"); sun.addColorStop(0.4, "#ffc94a"); sun.addColorStop(1, "rgba(255,170,40,0)");
      g.fillStyle = sun; g.beginPath(); g.arc(c, c, 14, 0, 7); g.fill();
      for (const p of PLANETS) {
        const isEarth = p.c === "earth";
        g.strokeStyle = isEarth ? accent : "rgba(160,170,190,.18)";
        g.globalAlpha = isEarth ? 0.55 : 1;
        g.lineWidth = isEarth ? 1 : 0.6;
        g.beginPath(); g.arc(c, c, p.r * R, 0, 7); g.stroke();
        g.globalAlpha = 1;
        const a = (t / 12) * (2 * Math.PI) / p.d;
        const x = c + Math.cos(a) * p.r * R, y = c + Math.sin(a) * p.r * R;
        g.fillStyle = isEarth ? "#3d8bff" : p.c;
        g.beginPath(); g.arc(x, y, p.size, 0, 7); g.fill();
        if (isEarth) {
          g.strokeStyle = accent; g.lineWidth = 1;
          g.beginPath(); g.arc(x, y, p.size + 4 + Math.sin(t * 3) * 1.2, 0, 7); g.stroke();
          const ma = t * 2 * Math.PI / 1; // the Moon
          g.fillStyle = "#cfd3da"; g.beginPath(); g.arc(x + Math.cos(ma) * 8, y + Math.sin(ma) * 8, 1, 0, 7); g.fill();
          g.fillStyle = accent; g.font = "9px ui-monospace, monospace";
          g.fillText("YOU ARE HERE", x + 9, y - 6);
        }
      }
      if (!still) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [size]);
  return <canvas ref={ref} style={{ width: size, height: size }} role="img" aria-label="The solar system: Earth orbiting the Sun (not to scale)" />;
}
