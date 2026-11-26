"use client";

/**
 * "Living world" chrome for the console: theme menu (incl. a 24 h clock theme), the soundtrack switch,
 * draggable column splitters and a small live solar system for the Earth view.
 */

import { useEffect, useRef, useState } from "react";
import { ElectroMusic } from "@/lib/electro-music";

/* ---------------- themes ---------------- */
export const THEMES = [
  { id: "night", label: "Night" },
  { id: "day", label: "Daylight" },
  { id: "clock", label: "24 h (follows your clock)" },
  { id: "starship", label: "Starship bridge" },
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
let music: ElectroMusic | null = null;
export const rippleChime = () => music?.ripple();

export function SoundButton() {
  const [on, setOn] = useState(false);
  useEffect(() => () => { music?.dispose(); music = null; }, []);
  const toggle = () => {
    if (!music) music = new ElectroMusic();
    if (on) music.disable(); else music.enable();
    setOn(!on);
  };
  return (
    <button type="button" className="hbtn !px-2.5 !py-1 !text-[10px]" aria-pressed={on} onClick={toggle} title="Electronic soundtrack, generated in your browser">
      {on ? "♪ Sound on" : "♪ Sound off"}
    </button>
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
