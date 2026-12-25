import { useEffect, useRef, useState } from "react";
import {
BadgeCheck, BookOpen, Brush, Camera, Car, Clapperboard, Dumbbell, Film, Home, Laugh, Mic,
Lock, Music, Palette, PenLine, Plane, Scissors, Shirt, Smartphone, Sparkles, Trophy,
UtensilsCrossed, Video, type LucideIcon,
} from "lucide-react";
import { RealQr } from "./qr";

/* ---------- deterministic helpers ---------- */
export const hashOf = (s: string) => {
  let h = 7;
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) % 100003;
  return h;
};
const pick = <T,>(arr: readonly T[], seed: number, salt = 0): T =>
  arr[(seed + salt * 13) % arr.length] as T;

export const CATEGORY_ICONS: Record<string, LucideIcon> = {
  Food: UtensilsCrossed, Fashion: Shirt, Beauty: Sparkles, Fitness: Dumbbell,
  Travel: Plane, Tech: Smartphone, Comedy: Laugh, Lifestyle: Home,
  Education: BookOpen, Auto: Car, Dance: Music, Sports: Trophy,
  "Social / Reels": Clapperboard, Design: Palette, Photography: Camera,
  Videography: Video, Editing: Scissors, Art: Brush, Music: Music,
  Writing: PenLine, "Makeup & Styling": Sparkles, Animation: Film,
  "Podcast & Anchoring": Mic,
};
export const categoryIcon = (c: string): LucideIcon => CATEGORY_ICONS[c] ?? Sparkles;

const BG_PAIRS: [string, string][] = [
  ["#262626", "#737373"], ["#c2410c", "#fb923c"], ["#262626", "#a3a3a3"],
  ["#b45309", "#f97316"], ["#404040", "#a3a3a3"], ["#9a3412", "#fb923c"],
  ["#404040", "#d4d4d4"], ["#c2410c", "#fb923c"], ["#262626", "#a3a3a3"],
  ["#7c2d12", "#ea580c"], ["#262626", "#a3a3a3"], ["#7c2d12", "#f97316"],
];
const SKIN = ["#8d5524", "#a0662c", "#b07a45", "#c68642", "#e0ac69", "#6b4423"];
const HAIR = ["#111111", "#241a12", "#3b2416", "#0f0f12", "#4a2c17"];
const CLOTH = ["#262626", "#c2410c", "#262626", "#b45309", "#404040", "#9a3412", "#404040", "#c2410c", "#f97316", "#f97316"];

/* ---------- illustrated person avatar (SVG, unique per name) ---------- */
export function PersonAvatar({ name, size = 52, ring = false, gender }: {
  name: string; size?: number; ring?: boolean;
  /** When the person chose to show their gender, keep the illustrated hair
   *  style consistent with it. Omit for private/unknown. */
  gender?: string | null;
}) {
  const seed = hashOf(name);
  const [bg1, bg2] = pick(BG_PAIRS, seed);
  const skin = pick(SKIN, seed, 1);
  const hair = pick(HAIR, seed, 2);
  const cloth = pick(CLOTH, seed, 3);
  // 0 bun · 1 long · 2 short · 3 cap · 4 curly · 5 ponytail · 6 wavy · 7 fade
  const stylePool = gender === "female" ? [0, 1, 4, 5, 6]
    : gender === "male" ? [2, 3, 4, 7]
    : gender === "non-binary" ? [1, 2, 4, 6]
    : [3, 4, 6]; // unset / private: neutral styles, no gendered cues
  const style = stylePool[seed % stylePool.length] ?? 2;
  const glasses = seed % 4 === 0;
  const beard = gender === "male" && style === 2 && seed % 3 === 0;
  const gid = `av${seed % 9973}`;
  return (
    <span aria-hidden className="relative inline-block shrink-0 overflow-hidden rounded-full"
      style={{
        width: size, height: size,
        boxShadow: ring ? "0 0 0 2px var(--surface), 0 0 0 4px var(--accent)" : "inset 0 0 0 1px rgba(0,0,0,.08)",
      }}>
      <svg viewBox="0 0 64 64" width={size} height={size} role="img" aria-label={`${name} avatar`}>
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={bg1} /><stop offset="100%" stopColor={bg2} />
          </linearGradient>
        </defs>
        <rect width="64" height="64" fill={`url(#${gid})`} />
        <circle cx="52" cy="12" r="14" fill="#ffffff" opacity="0.14" />
        <circle cx="8" cy="54" r="10" fill="#ffffff" opacity="0.10" />
        {/* shoulders / clothing */}
        <path d="M8 64c2-11 11-16 24-16s22 5 24 16z" fill={cloth} />
        {seed % 3 === 0 && <path d="M8 64c2-11 11-16 24-16l-14 16z" fill="#ffffff" opacity="0.16" />}
        {seed % 3 === 1 && (<><circle cx="18" cy="58" r="1.6" fill="#ffffff" opacity="0.35" /><circle cx="46" cy="58" r="1.6" fill="#ffffff" opacity="0.35" /><circle cx="32" cy="61" r="1.6" fill="#ffffff" opacity="0.35" /></>)}
        <path d="M26 49h12l-6 7z" fill="#ffffff" opacity="0.85" />
        {/* neck + face */}
        <rect x="28" y="40" width="8" height="9" rx="3" fill={skin} />
        {style === 1 && <path d="M17 30c0-12 6-19 15-19s15 7 15 19v16c0 3-4 4-6 2V30H23v18c-2 2-6 1-6-2z" fill={hair} />}
        <ellipse cx="32" cy="30" rx="11.5" ry="13" fill={skin} />
        {/* hair styles */}
        {style === 0 && (<>
          <circle cx="32" cy="12" r="5.5" fill={hair} />
          <path d="M20.5 29c-1-9 4-15 11.5-15s12.5 6 11.5 15c-2-6-6-8.5-11.5-8.5S22.5 23 20.5 29z" fill={hair} />
        </>)}
        {style === 1 && <path d="M20.5 28c0-9 5-15 11.5-15s11.5 6 11.5 15c-2.5-6-6-9-11.5-9s-9 3-11.5 9z" fill={hair} />}
        {style === 2 && <path d="M20.5 27c0-8.5 5-13.5 11.5-13.5S43.5 18.5 43.5 27c-3-5.5-6.5-7.5-11.5-7.5s-8.5 2-11.5 7.5z" fill={hair} />}
        {style === 3 && (<>
          <path d="M20 25a12 10 0 0 1 24 0z" fill={cloth} />
          <rect x="17" y="24" width="30" height="3.6" rx="1.8" fill={hair} opacity="0.85" />
        </>)}
        {style === 4 && (<>
          <circle cx="24" cy="19" r="5" fill={hair} /><circle cx="32" cy="15.5" r="5.5" fill={hair} />
          <circle cx="40" cy="19" r="5" fill={hair} /><circle cx="21" cy="25" r="4" fill={hair} />
          <circle cx="43" cy="25" r="4" fill={hair} />
        </>)}
        {style === 5 && (<>
          <path d="M41 16c5 3 6.5 10 4.5 18l-4.5-2c1.5-6 1-11-1.5-15z" fill={hair} />
          <path d="M20.5 28c0-9 5-15 11.5-15s11.5 6 11.5 15c-2.5-6-6-9-11.5-9s-9 3-11.5 9z" fill={hair} />
        </>)}
        {style === 6 && (<>
          <path d="M18.5 34c-2-13 4-22 13.5-22S47.5 21 45.5 34c-1 5-4 7-6 6 1.5-8 .5-15-2-18-2 2.5-9 2.5-11 0-2.5 3-3.5 10-2 18-2 1-5-1-6-6z" fill={hair} />
        </>)}
        {style === 7 && <path d="M21 26c.5-7.5 5-12 11-12s10.5 4.5 11 12c-3-4.5-6.5-6.5-11-6.5S24 21.5 21 26z" fill={hair} opacity="0.92" />}
        {beard && <path d="M23 34c1 7 4.5 10 9 10s8-3 9-10c-2.5 3-5.5 4-9 4s-6.5-1-9-4z" fill={hair} opacity="0.9" />}
        {/* face */}
        <path d="M24.8 26.8c1.6-.9 3.8-.9 5.4 0M33.8 26.8c1.6-.9 3.8-.9 5.4 0" stroke={hair} strokeWidth="1.5" strokeLinecap="round" fill="none" opacity="0.85" />
        <circle cx="27.5" cy="30" r="1.35" fill="#171717" />
        <circle cx="36.5" cy="30" r="1.35" fill="#171717" />
        <path d="M32 31.5c.7 1.6.7 2.6-.4 3.4" stroke="#00000033" strokeWidth="1.3" strokeLinecap="round" fill="none" />
        <path d="M28.5 37.2c1.2 1.5 5.8 1.5 7 0" stroke="#8a4b3a" strokeWidth="1.7" strokeLinecap="round" fill="none" />
        <circle cx="24" cy="34.5" r="2" fill="#f97316" opacity="0.35" />
        <circle cx="40" cy="34.5" r="2" fill="#f97316" opacity="0.35" />
        {glasses && (<g stroke="#171717" strokeWidth="1.5" fill="none">
          <circle cx="27.5" cy="30" r="4" /><circle cx="36.5" cy="30" r="4" />
          <path d="M31.5 30h1M23.5 29l-3-1.5M40.5 29l3-1.5" />
        </g>)}
        {(gender === "female" || gender === "non-binary") && (style === 0 || style === 1 || style === 5 || style === 6) && (<>
          <circle cx="20.8" cy="35" r="1.5" fill="#f97316" />
          <circle cx="43.2" cy="35" r="1.5" fill="#f97316" />
        </>)}
      </svg>
    </span>
  );
}

/* ---------- brand monogram logo tile ---------- */
export function BrandLogo({ name, category, size = 52, round = false }: { name: string; category: string; size?: number; round?: boolean }) {
  const seed = hashOf(name);
  const [bg1, bg2] = pick(BG_PAIRS, seed, 5);
  const Icon = categoryIcon(category);
  const mono = name.split(" ").map((w) => w[0] ?? "").slice(0, 2).join("").toUpperCase();
  return (
    <span aria-hidden className="relative inline-flex shrink-0 items-center justify-center overflow-hidden text-white"
      style={{
        width: size, height: size, borderRadius: round ? size / 2 : size * 0.3,
        background: `linear-gradient(135deg, ${bg1}, ${bg2})`,
        boxShadow: "inset 0 0 0 1px rgba(255,255,255,.25), 0 4px 12px rgba(0,0,0,.14)",
      }}>
      <span className="absolute -right-2 -top-2 h-6 w-6 rounded-full bg-white/20" />
      <span className="absolute -bottom-3 -left-1 h-7 w-7 rounded-full bg-black/10" />
      <span className="font-display relative font-extrabold tracking-tight" style={{ fontSize: size * 0.34 }}>{mono}</span>
      <span className="absolute bottom-1 right-1 flex items-center justify-center rounded-full bg-white/90 text-neutral-800"
        style={{ width: size * 0.34, height: size * 0.34 }}>
        <Icon size={size * 0.2} strokeWidth={2.4} />
      </span>
    </span>
  );
}

/* One DP everywhere: illustrated person, brand monogram, or initials
   fallback — always the same face for the same name. */
export function ProfileDP({ name, kind = "person", category = "Lifestyle", size = 44, ring = false, gender }: {
  name: string; kind?: "person" | "brand"; category?: string;
  size?: number; ring?: boolean; gender?: string | null;
}) {
  const clean = name.trim();
  if (!clean) {
    return (
      <span aria-hidden className="inline-flex shrink-0 items-center justify-center rounded-full font-display font-extrabold text-white"
        style={{ width: size, height: size, fontSize: size * 0.36, background: "var(--grad)",
          boxShadow: ring ? "0 0 0 2px var(--surface), 0 0 0 4px var(--accent)" : undefined }}>
        ?
      </span>
    );
  }
  if (kind === "brand") return <BrandLogo name={clean} category={category} size={size} round />;
  return <PersonAvatar name={clean} size={size} ring={ring} gender={gender} />;
}

export function AvatarStack({ names, genders, size = 30, max = 4, extraLabel }: {
  names: string[]; genders?: (string | null | undefined)[];
  size?: number; max?: number; extraLabel?: string;
}) {
  const shown = names.slice(0, max);
  const extra = names.length - shown.length;
  return (
    <span className="inline-flex items-center" aria-label={`${names.length} people`}>
      {shown.map((n, i) => (
        <span key={n + i} className="rounded-full" style={{ marginLeft: i ? -size * 0.32 : 0, zIndex: max - i, position: "relative" }}>
          <span className="block rounded-full" style={{ boxShadow: "0 0 0 2px var(--surface)" }}>
            <PersonAvatar name={n} size={size} gender={genders?.[i]} />
          </span>
        </span>
      ))}
      {(extra > 0 || extraLabel) && (
        <span className="relative z-10 inline-flex items-center justify-center rounded-full bg-[var(--surface2)] text-xs font-extrabold text-[var(--dim)]"
          style={{ width: size, height: size, marginLeft: -size * 0.32, boxShadow: "0 0 0 2px var(--surface)" }}>
          {extraLabel ?? `+${extra}`}
        </span>
      )}
    </span>
  );
}

/* ---------- animated number ---------- */
export function AnimatedNumber({ value, suffix = "", duration = 1100 }: { value: number; suffix?: string; duration?: number }) {
  const [shown, setShown] = useState(0);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setShown(value); return; }
    const start = Date.now();
    const tick = () => {
      const p = Math.max(0, Math.min(1, (Date.now() - start) / duration));
      setShown(Math.round(value * (1 - Math.pow(1 - p, 3))));
      if (p >= 1) window.clearInterval(timer);
    };
    const timer = window.setInterval(tick, 16);
    tick();
    return () => window.clearInterval(timer);
  }, [value, duration]);
  return <span ref={ref}>{shown.toLocaleString("en-IN")}{suffix}</span>;
}

/* ---------- organic score ring ---------- */
export function ScoreRing({ score, size = 74, locked = false }: { score: number; size?: number; locked?: boolean }) {
  const r = (size - 10) / 2;
  const c = 2 * Math.PI * r;
  const [on, setOn] = useState(false);
  useEffect(() => { const t = setTimeout(() => setOn(true), 60); return () => clearTimeout(t); }, []);
  return (
    <span className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }}
      role="img" aria-label={locked ? "Organic Score locked" : `Organic Score ${score} out of 100`}>
      <svg width={size} height={size} className="-rotate-90">
        <defs>
          <linearGradient id={`scoreGrad${size}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#f97316" /><stop offset="55%" stopColor="#ea580c" />
            <stop offset="100%" stopColor="#c2410c" />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface2)" strokeWidth="7" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={`url(#scoreGrad${size})`} strokeWidth="7"
          strokeLinecap="round" strokeDasharray={c}
          strokeDashoffset={on && !locked ? c * (1 - score / 100) : c}
          style={{ transition: "stroke-dashoffset 1.1s cubic-bezier(.22,1,.36,1)" }} />
      </svg>
      <span className="absolute text-center">
        <span className="font-display block font-extrabold leading-none" style={{ fontSize: size * 0.3 }}>
          {locked ? "•••" : <AnimatedNumber value={score} />}
        </span>
        <span className="block text-[8.5px] font-bold uppercase tracking-wide text-[var(--dim)]">Organic</span>
      </span>
    </span>
  );
}

/* ---------- confetti burst (CSS, reduced-motion safe) ---------- */
const CONFETTI_COLORS = ["#262626", "#f97316", "#262626", "#f97316", "#a3a3a3", "#fb923c"];
export function Confetti({ pieces = 30 }: { pieces?: number }) {
  return (
    <span aria-hidden className="confetti-layer">
      {Array.from({ length: pieces }, (_, i) => (
        <span key={i} className="confetti-piece" style={{
          left: `${(i * 37) % 100}%`,
          background: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
          animationDelay: `${(i % 10) * 0.07}s`,
          transform: `rotate(${(i * 53) % 360}deg)`,
          borderRadius: i % 3 === 0 ? "50%" : "2px",
        }} />
      ))}
    </span>
  );
}

/* ---------- category scene art (portfolio tiles / scenario covers) ---------- */
const SCENE_PAIRS: Record<string, [string, string]> = {
  Food: ["#7c2d12", "#ea580c"], Fashion: ["#7c2d12", "#f97316"], Beauty: ["#7c2d12", "#fdba74"],
  Fitness: ["#052e22", "#10b981"], Travel: ["#0b2239", "#0ea5e9"], Tech: ["#1e1b4b", "#6366f1"],
  Comedy: ["#713f12", "#f97316"], Lifestyle: ["#262626", "#a3a3a3"], Education: ["#172554", "#3b82f6"],
  Auto: ["#18181b", "#71717a"], Dance: ["#4a044e", "#d946ef"], Sports: ["#052e16", "#22c55e"],
};
export function CategoryArt({ category, seed = "", className = "", iconSize = 44 }: {
  category: string; seed?: string; className?: string; iconSize?: number;
}) {
  const [a, b] = SCENE_PAIRS[category] ?? ["#171717", "#737373"];
  const Icon = categoryIcon(category);
  const s = hashOf(seed + category);
  return (
    <span aria-hidden className={`reel-frame relative block overflow-hidden ${className}`}
      style={{ background: `linear-gradient(150deg, ${a} 0%, ${b} 118%)` }}>
      {/* warm light + motif pattern, like a designed reel cover */}
      <span className="absolute rounded-full" style={{ width: 150, height: 150, right: -44, top: -62, background: "radial-gradient(circle, rgba(255,214,160,.5), transparent 68%)" }} />
      <span className="absolute rounded-full bg-black/20" style={{ width: 84, height: 84, left: -26, bottom: -38 }} />
      <span className="absolute inset-0 opacity-[0.13]"
        style={{ backgroundImage: "radial-gradient(rgba(255,255,255,.9) 1px, transparent 1.5px)", backgroundSize: "15px 15px" }} />
      <span className="scene-drift absolute text-white drop-shadow-[0_6px_14px_rgba(0,0,0,.35)]" style={{ left: `${10 + (s % 16)}%`, top: "14%", animationDelay: `${(s % 5) * 0.4}s` }}>
        <Icon size={iconSize} strokeWidth={1.5} />
      </span>
      <span className="absolute text-white/30" style={{ right: "9%", top: "46%" }}>
        <Icon size={iconSize * 0.6} strokeWidth={1.5} />
      </span>
      <span className="absolute text-white/20" style={{ right: "30%", top: "10%" }}>
        <Icon size={iconSize * 0.42} strokeWidth={1.5} />
      </span>
    </span>
  );
}

/* ---------- hero illustration: creator filming at a local café ---------- */
export function HeroIllustration() {
  return (
    <svg viewBox="0 0 520 400" className="h-auto w-full" role="img"
      aria-label="Illustration of a creator filming a reel at a local café while the owner watches">
      <defs>
        <linearGradient id="heroSky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f5f5f5" /><stop offset="100%" stopColor="#fff7ed" />
        </linearGradient>
        <linearGradient id="heroPhone" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#262626" /><stop offset="100%" stopColor="#737373" />
        </linearGradient>
      </defs>
      <rect x="6" y="6" width="508" height="388" rx="28" fill="url(#heroSky)" />
      <circle cx="452" cy="64" r="30" fill="#f97316" opacity="0.85" />
      <circle cx="452" cy="64" r="44" fill="#f97316" opacity="0.18" />
      {/* storefront */}
      <rect x="52" y="128" width="300" height="212" rx="10" fill="#ffffff" />
      <rect x="52" y="128" width="300" height="212" rx="10" fill="none" stroke="#e5e5e5" strokeWidth="2" />
      <path d="M40 132h324l-16-40H56z" fill="#262626" />
      {Array.from({ length: 8 }, (_, i) => (
        <path key={i} d={`M${56 + i * 40} 92h20l4 40H${52 + i * 40}z`} fill={i % 2 ? "#f97316" : "#ffffff"} opacity="0.92" />
      ))}
      <rect x="150" y="52" width="150" height="34" rx="17" fill="#111111" />
      <text x="225" y="75" textAnchor="middle" fontFamily="Sora, sans-serif" fontWeight="700" fontSize="16" fill="#ffffff">CAFÉ AROMA</text>
      {/* window + door */}
      <rect x="74" y="160" width="150" height="104" rx="10" fill="#dbeafe" />
      <path d="M74 212h150M149 160v104" stroke="#ffffff" strokeWidth="6" />
      <circle cx="112" cy="192" r="15" fill="#f97316" opacity="0.75" />
      <rect x="252" y="160" width="72" height="180" rx="10" fill="#171717" />
      <rect x="264" y="174" width="48" height="76" rx="8" fill="#a5b4fc" opacity="0.85" />
      <circle cx="314" cy="262" r="4.5" fill="#f97316" />
      {/* ground */}
      <rect x="6" y="340" width="508" height="54" fill="#e7e2d6" />
      <path d="M6 340h508" stroke="#d6cfbc" strokeWidth="3" />
      {/* café table with dosa + coffee */}
      <ellipse cx="150" cy="346" rx="62" ry="9" fill="#00000018" />
      <rect x="146" y="300" width="8" height="44" fill="#78716c" />
      <ellipse cx="150" cy="298" rx="58" ry="11" fill="#ffffff" stroke="#e5e5e5" strokeWidth="2" />
      <ellipse cx="128" cy="292" rx="30" ry="8" fill="#fed7aa" />
      <path d="M104 292c10-12 38-12 48 0-12 5-36 5-48 0z" fill="#f97316" />
      <rect x="172" y="278" width="20" height="16" rx="4" fill="#c2410c" />
      <path d="M192 282c8 0 8 9 0 9" fill="none" stroke="#c2410c" strokeWidth="3" />
      <path className="steam" d="M178 270c-3-6 3-8 0-14" stroke="#a8a29e" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      <path className="steam" style={{ animationDelay: ".5s" }} d="M186 270c-3-6 3-8 0-14" stroke="#a8a29e" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      {/* creator filming (right) */}
      <ellipse cx="408" cy="352" rx="52" ry="8" fill="#00000018" />
      <path d="M392 348l14-58 14 58" stroke="#292524" strokeWidth="11" strokeLinecap="round" fill="none" />
      <path d="M384 292c0-30 10-44 24-44s24 14 24 44l-4 14h-40z" fill="#262626" />
      <circle cx="408" cy="226" r="21" fill="#b07a45" />
      <circle cx="408" cy="203" r="9" fill="#111111" />
      <path d="M387 224c0-14 9-22 21-22s21 8 21 22c-5-9-12-13-21-13s-16 4-21 13z" fill="#111111" />
      <circle cx="401" cy="227" r="2" fill="#171717" /><circle cx="415" cy="227" r="2" fill="#171717" />
      <path d="M402 235c2 2.4 10 2.4 12 0" stroke="#171717" strokeWidth="2" fill="none" strokeLinecap="round" />
      <path d="M390 262c-16 4-28 14-34 26" stroke="#b07a45" strokeWidth="10" strokeLinecap="round" fill="none" />
      <path d="M428 262c12 2 20 10 24 20" stroke="#b07a45" strokeWidth="10" strokeLinecap="round" fill="none" />
      {/* phone on mini tripod, recording the table */}
      <g className="floaty">
        <rect x="322" y="238" width="40" height="70" rx="9" fill="#111111" transform="rotate(-8 342 273)" />
        <rect x="327" y="245" width="30" height="56" rx="6" fill="url(#heroPhone)" transform="rotate(-8 342 273)" />
        <circle cx="335" cy="258" r="4" fill="#fb923c" />
        <path d="M346 282l14 8-14 8z" fill="#ffffff" />
      </g>
      <path d="M340 312l-12 36M344 312l14 36M342 312v36" stroke="#44403c" strokeWidth="4.5" strokeLinecap="round" />
      {/* owner giving thumbs up (left) */}
      <ellipse cx="66" cy="352" rx="34" ry="7" fill="#00000018" />
      <path d="M56 348l8-44 10 44" stroke="#44403c" strokeWidth="9" strokeLinecap="round" fill="none" />
      <path d="M50 306c0-24 6-36 16-36s16 12 16 36l-3 10H53z" fill="#b45309" />
      <circle cx="66" cy="252" r="16" fill="#8d5524" />
      <path d="M50 250c0-11 7-17 16-17s16 6 16 17c-4-7-9-10-16-10s-12 3-16 10z" fill="#111111" />
      <path d="M56 262c6 5 14 5 20 0l-2 9c-5 3-11 3-16 0z" fill="#111111" opacity="0.9" />
      <path d="M80 284c10-6 16-14 18-24" stroke="#8d5524" strokeWidth="8" strokeLinecap="round" fill="none" />
      <circle cx="99" cy="256" r="6" fill="#8d5524" />
      {/* floating chips */}
      <g className="floaty" style={{ animationDelay: ".3s" }}>
        <rect x="376" y="118" width="122" height="40" rx="20" fill="#ffffff" stroke="#e5e5e5" strokeWidth="2" />
        <path d="M398 128c-6-6-16 1-12 8 3 5 12 9 12 9s9-4 12-9c4-7-6-14-12-8z" fill="#c2410c" />
        <text x="418" y="144" fontFamily="Manrope, sans-serif" fontWeight="800" fontSize="15" fill="#111111">74k views</text>
      </g>
      <g className="floaty" style={{ animationDelay: "1s" }}>
        <rect x="36" y="150" width="128" height="40" rx="20" fill="#111111" />
        <text x="52" y="176" fontFamily="JetBrains Mono, monospace" fontWeight="700" fontSize="14" fill="#f97316">CR-482910 ✓</text>
      </g>
      <g className="floaty" style={{ animationDelay: "1.6s" }}>
        <circle cx="472" cy="216" r="24" fill="#ffffff" stroke="#e5e5e5" strokeWidth="2" />
        <text x="472" y="214" textAnchor="middle" fontFamily="Sora, sans-serif" fontWeight="800" fontSize="16" fill="#b45309">88</text>
        <text x="472" y="229" textAnchor="middle" fontFamily="Manrope, sans-serif" fontWeight="700" fontSize="8.5" fill="#5f5a6e">ORGANIC</text>
      </g>
    </svg>
  );
}

/* ---------- small scene illustrations for empty / success states ---------- */
export function SceneIllustration({ variant, className = "" }: {
  variant: "search" | "deal" | "card" | "brief"; className?: string;
}) {
  return (
    <svg viewBox="0 0 220 150" className={className} role="img" aria-hidden>
      <ellipse cx="110" cy="132" rx="78" ry="10" fill="#00000014" />
      {variant === "search" && (<>
        <rect x="58" y="22" width="72" height="104" rx="14" fill="#171717" />
        <rect x="66" y="34" width="56" height="66" rx="9" fill="#f5f5f5" />
        <circle cx="94" cy="58" r="14" fill="#737373" />
        <path d="M76 92c4-12 32-12 36 0z" fill="#262626" />
        <rect x="74" y="108" width="40" height="7" rx="3.5" fill="#f97316" />
        <g className="floaty"><circle cx="152" cy="66" r="27" fill="none" stroke="#b45309" strokeWidth="9" />
          <path d="M171 86l22 24" stroke="#b45309" strokeWidth="11" strokeLinecap="round" /></g>
      </>)}
      {variant === "deal" && (<>
        <circle cx="76" cy="56" r="24" fill="#b07a45" /><path d="M52 54c0-15 11-24 24-24s24 9 24 24c-6-10-14-14-24-14s-18 4-24 14z" fill="#111111" />
        <path d="M40 126c4-24 18-34 36-34s32 10 36 34z" fill="#262626" />
        <circle cx="148" cy="56" r="24" fill="#8d5524" /><path d="M124 54c0-15 11-24 24-24s24 9 24 24c-6-10-14-14-24-14s-18 4-24 14z" fill="#111111" />
        <path d="M112 126c4-24 18-34 36-34s32 10 36 34z" fill="#b45309" />
        <g className="floaty"><circle cx="112" cy="96" r="19" fill="#262626" />
          <path d="M103 96l7 7 12-13" stroke="#fff" strokeWidth="4.5" fill="none" strokeLinecap="round" strokeLinejoin="round" /></g>
      </>)}
      {variant === "card" && (<>
        <g className="floaty"><rect x="34" y="34" width="152" height="92" rx="16" fill="#171717" transform="rotate(-4 110 80)" />
          <circle cx="66" cy="66" r="15" fill="#f97316" />
          <rect x="90" y="56" width="66" height="9" rx="4.5" fill="#ffffff" opacity="0.9" />
          <rect x="90" y="72" width="44" height="8" rx="4" fill="#a99bff" />
          <text x="52" y="112" fontFamily="JetBrains Mono, monospace" fontWeight="700" fontSize="14" fill="#f97316">CR-482910</text></g>
      </>)}
      {variant === "brief" && (<>
        <rect x="62" y="16" width="96" height="116" rx="12" fill="#ffffff" stroke="#e5e5e5" strokeWidth="2" />
        <rect x="78" y="34" width="64" height="10" rx="5" fill="#262626" />
        <rect x="78" y="54" width="64" height="7" rx="3.5" fill="#e5e5e5" />
        <rect x="78" y="67" width="48" height="7" rx="3.5" fill="#e5e5e5" />
        <rect x="78" y="88" width="64" height="24" rx="8" fill="#262626" />
        <path d="M92 100l6 6 12-12" stroke="#fff" strokeWidth="4" fill="none" strokeLinecap="round" />
        <g className="floaty"><circle cx="168" cy="40" r="17" fill="#f97316" />
          <text x="168" y="46" textAnchor="middle" fontFamily="Sora, sans-serif" fontWeight="800" fontSize="15" fill="#111111">₹</text></g>
      </>)}
    </svg>
  );
}

/* ---------- desktop hero side illustrations ----------
   Outlined SVG line art only (no filled panels or figures): paint,
   reel, camera and shop — scattered in the empty hero wings on web
   widths. Decorative only — hidden below lg in theme.css. */
export function HeroSideArt({ variant }: {
  variant: "reel" | "paint" | "camera" | "shop";
}) {
  const ink = "var(--text)";
  const accent = "var(--accent)";
  const line = {
    fill: "none",
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };
  return (
    <svg viewBox="0 0 220 170" className="h-auto w-full" aria-hidden style={{ opacity: 0.92 }}>
      {/* faint dashed orbit behind each doodle */}
      <circle cx="110" cy="85" r="74" {...line} stroke={accent} strokeWidth="2" strokeDasharray="3 9" opacity="0.45" />
      {variant === "reel" && (<g {...line}>
        {/* phone with a reel playing */}
        <rect x="78" y="18" width="64" height="134" rx="16" stroke={ink} strokeWidth="5" />
        <path d="M98 32h24" stroke={ink} strokeWidth="5" />
        <path d="M100 66l28 17-28 17z" stroke={accent} strokeWidth="5" />
        <path d="M92 122h36M92 134h22" stroke={ink} strokeWidth="4" opacity="0.55" />
        {/* film strip holes */}
        <path d="M52 34v102M44 46h16M44 70h16M44 94h16M44 118h16" stroke={ink} strokeWidth="4" opacity="0.7" />
        {/* heart + sparkles */}
        <path d="M168 52c-6-9-22-3-19 7 2 8 13 14 19 18 6-4 17-10 19-18 3-10-13-16-19-7z" stroke={accent} strokeWidth="4.5" />
        <path d="M166 108v22M155 119h22M178 96l7-7M185 110h10" stroke={ink} strokeWidth="4" opacity="0.7" />
      </g>)}
      {variant === "paint" && (<g {...line}>
        {/* artist palette */}
        <path d="M58 128c-24-8-34-34-24-58C44 46 72 32 100 36c30 4 52 24 50 46-1 16-14 24-28 24h-12c-10 0-14 6-12 13 1 8-6 14-15 13-8 0-16-1-25-4z" stroke={ink} strokeWidth="5" />
        <circle cx="66" cy="66" r="9" stroke={accent} strokeWidth="4.5" />
        <circle cx="98" cy="56" r="9" stroke={ink} strokeWidth="4.5" />
        <circle cx="126" cy="72" r="9" stroke={accent} strokeWidth="4.5" />
        <circle cx="74" cy="98" r="9" stroke={ink} strokeWidth="4.5" />
        <circle cx="108" cy="126" r="7" stroke={ink} strokeWidth="4" opacity="0.6" />
        {/* brush */}
        <path d="M140 138l44-62 14 10-44 62-18 6z" stroke={accent} strokeWidth="5" />
        <path d="M136 154l18-6-8 14z" stroke={ink} strokeWidth="4.5" />
        <path d="M176 88l14 10" stroke={ink} strokeWidth="4" />
      </g>)}
      {variant === "camera" && (<g {...line}>
        {/* camera body + lens */}
        <rect x="34" y="58" width="152" height="92" rx="18" stroke={ink} strokeWidth="5" />
        <path d="M78 58l12-20h40l12 20" stroke={ink} strokeWidth="5" />
        <circle cx="110" cy="104" r="32" stroke={accent} strokeWidth="5" />
        <circle cx="110" cy="104" r="17" stroke={ink} strokeWidth="4.5" />
        <circle cx="118" cy="96" r="4" stroke={accent} strokeWidth="3.5" />
        <rect x="150" y="72" width="22" height="14" rx="4" stroke={ink} strokeWidth="4" />
        <path d="M48 76h18" stroke={accent} strokeWidth="5" />
        {/* strap + sparkles */}
        <path d="M34 70C14 52 22 26 48 22M186 70c20-18 12-44-14-48" stroke={ink} strokeWidth="4" opacity="0.6" />
        <path d="M110 8v14M103 15h14" stroke={accent} strokeWidth="4" />
      </g>)}
      {variant === "shop" && (<g {...line}>
        {/* shopfront with scalloped awning */}
        <path d="M40 62h140l-10-34H50z" stroke={ink} strokeWidth="5" />
        <path d="M40 62c0 12 18 12 20 0 2 12 20 12 20 0 2 12 20 12 20 0 2 12 20 12 20 0 2 12 20 12 20 0 2 12 20 12 20 0 2 12 20 12 20 0" stroke={accent} strokeWidth="5" />
        <path d="M72 40l6 22M110 28v34M148 40l-6 22" stroke={ink} strokeWidth="4" opacity="0.55" />
        <path d="M52 78v72h116V78" stroke={ink} strokeWidth="5" />
        <rect x="66" y="92" width="46" height="38" rx="6" stroke={ink} strokeWidth="4.5" />
        <path d="M66 111h46M89 92v38" stroke={ink} strokeWidth="3.5" opacity="0.55" />
        <path d="M128 150V92h28v58" stroke={accent} strokeWidth="5" />
        <circle cx="148" cy="122" r="3.5" stroke={ink} strokeWidth="3.5" />
        {/* shopping bag */}
        <path d="M172 116h34l-4 36h-26z" stroke={ink} strokeWidth="4.5" />
        <path d="M181 116c0-12 16-12 16 0" stroke={accent} strokeWidth="4.5" />
      </g>)}
    </svg>
  );
}

/* ---------- illustration pairs 1–12 (chosen from the options sheet) ----------
   One pair per suitable section, creator left / brand right, exactly as
   drawn in the sheet: outlined ink, white/paper fill, one orange accent.
   Colours ride the theme tokens, so the same art reads on light sections
   and on the dark panels. Decorative only. Placement (web wings, mobile
   half-visible at the edge) lives in theme.css under .pair-art. */
type PairIconName =
  | "reel" | "shop" | "camera" | "bag" | "palette" | "mega" | "clapper" | "deal"
  | "mic" | "cafe" | "pen" | "qr" | "easel" | "boutique" | "tripod" | "pin"
  | "edit" | "target" | "headphones" | "ticket" | "drone" | "cloche"
  | "ccardCreator" | "ccardBrand";

const PAIR_ICONS: Record<number, [PairIconName, PairIconName]> = {
  1: ["reel", "shop"],           // Reel + Shop — About, who we are (never the first hero)
  2: ["camera", "bag"],          // Camera + Shopping bag — creators/gigs proof
  3: ["palette", "mega"],        // Palette + Megaphone — final join CTA
  4: ["clapper", "deal"],        // Clapper + Signed deal — how it works
  5: ["mic", "cafe"],            // Mic + Café cup — ask a query
  6: ["pen", "qr"],              // Pen tool + QR stand — free tools
  7: ["easel", "boutique"],      // Easel + Boutique — Find
  8: ["tripod", "pin"],          // Video camera + Location pin — nearby path
  9: ["edit", "target"],         // Edit timeline + Target — pricing
  10: ["headphones", "ticket"],  // Headphones + Event ticket — who it's for
  11: ["drone", "cloche"],       // Drone + Restaurant cloche — gigs this week
  12: ["ccardCreator", "ccardBrand"], // Creator C-Card + Brand C-Card — founder
};

function PairIcon({ name }: { name: PairIconName }) {
  const ink = "var(--text)";
  const accent = "var(--accent)";
  const soft = "var(--accent-soft)";
  const paper = "var(--surface)";
  return (
    <svg viewBox="0 0 200 200" className="h-auto w-full" aria-hidden fill="none"
      stroke={ink} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
      {name === "reel" && (<>
        <rect x="62" y="18" width="76" height="164" rx="16" fill={paper} />
        <line x1="88" y1="34" x2="112" y2="34" />
        <circle cx="100" cy="92" r="30" fill={soft} stroke={accent} />
        <path d="M92 78 L116 92 L92 106 Z" fill={accent} stroke={accent} />
        <path d="M78 140 h44 M78 156 h28" />
        <path d="M146 58 c8-10 24 0 16 12 l-16 14 l-16-14 c-8-12 8-22 16-12Z" fill={paper} stroke={accent} />
      </>)}
      {name === "shop" && (<>
        <path d="M38 78 L48 38 h104 l10 40" fill={soft} />
        <path d="M38 78 a16 14 0 0 0 32 0 a16 14 0 0 0 32 0 a16 14 0 0 0 32 0 a16 14 0 0 0 28 0" fill={paper} stroke={accent} />
        <path d="M48 92 v78 h104 V92" />
        <rect x="84" y="118" width="34" height="52" fill={soft} />
        <circle cx="111" cy="146" r="3" fill={accent} stroke={accent} />
        <rect x="56" y="108" width="20" height="26" />
        <rect x="126" y="108" width="20" height="26" />
        <path d="M30 182 h140" />
      </>)}
      {name === "camera" && (<>
        <path d="M52 62 C70 30 130 30 148 62" stroke={accent} />
        <rect x="28" y="62" width="144" height="98" rx="16" fill={paper} />
        <path d="M70 62 l12-16 h36 l12 16" fill={soft} />
        <circle cx="100" cy="112" r="34" fill={soft} />
        <circle cx="100" cy="112" r="19" stroke={accent} />
        <circle cx="100" cy="112" r="7" fill={accent} stroke={accent} />
        <circle cx="148" cy="82" r="6" fill={accent} stroke={accent} />
        <path d="M42 82 h24" />
      </>)}
      {name === "bag" && (<>
        <path d="M48 66 h104 l10 104 a10 10 0 0 1-10 10 H48 a10 10 0 0 1-10-10 Z" fill={paper} />
        <path d="M72 66 v-8 a28 28 0 0 1 56 0 v8" stroke={accent} />
        <circle cx="72" cy="82" r="5" fill={accent} stroke={accent} />
        <circle cx="128" cy="82" r="5" fill={accent} stroke={accent} />
        <path d="M100 104 l7 15 16 2 -12 11 3 16 -14-8 -14 8 3-16 -12-11 16-2 Z" fill={soft} stroke={accent} />
      </>)}
      {name === "palette" && (<>
        <path d="M100 26 a74 70 0 1 0 46 122 c-14 2-22-12-13-22 c8-9 1-20-12-20 h-14 a22 22 0 0 1-22-22 V48 c0-12 6-22 15-22Z" fill={paper} />
        <circle cx="60" cy="64" r="11" fill={accent} stroke={accent} />
        <circle cx="98" cy="48" r="11" fill={soft} />
        <circle cx="132" cy="70" r="11" fill={accent} stroke={accent} />
        <circle cx="50" cy="104" r="11" fill={soft} />
        <path d="M122 168 L170 92" stroke={accent} strokeWidth="7" />
        <path d="M170 92 l16-24 -28 8 Z" fill={soft} />
      </>)}
      {name === "mega" && (<>
        <path d="M34 82 v36 h24 l78 42 V40 Z" fill={paper} />
        <path d="M58 82 l78-42 v120 l-78-42" fill={soft} />
        <path d="M62 118 l10 44 a12 12 0 0 0 24-4 l-8-32" />
        <path d="M152 68 a42 42 0 0 1 0 64 M166 52 a64 64 0 0 1 0 96" stroke={accent} />
      </>)}
      {name === "clapper" && (
        <g transform="rotate(-8 100 100)">
          <rect x="34" y="66" width="132" height="96" rx="10" fill={paper} />
          <rect x="34" y="34" width="132" height="34" rx="8" fill={soft} />
          <path d="M58 34 l18 34 M94 34 l18 34 M130 34 l18 34" stroke={accent} />
          <path d="M88 92 l38 22 -38 22 Z" fill={accent} stroke={accent} />
        </g>
      )}
      {name === "deal" && (<>
        <path d="M52 22 h76 l26 26 v130 H52 Z" fill={paper} />
        <path d="M128 22 v26 h26" fill={soft} />
        <path d="M72 66 h60 M72 88 h60 M72 110 h38" />
        <path d="M70 146 c14-18 22 8 34-10 c8-12 14 4 24 0" stroke={accent} />
        <circle cx="140" cy="148" r="24" fill={soft} stroke={accent} />
        <path d="M129 148 l8 8 15-16" stroke={accent} />
        <path d="M128 168 l-6 18 18-8 18 8 -6-18" fill={paper} />
      </>)}
      {name === "mic" && (<>
        <rect x="76" y="18" width="48" height="92" rx="24" fill={paper} />
        <path d="M76 48 h48 M76 70 h48" stroke={accent} />
        <path d="M52 78 a48 48 0 0 0 96 0" />
        <path d="M100 126 v34 M66 178 h68 M100 160 v18" />
        <circle cx="100" cy="34" r="5" fill={accent} stroke={accent} />
      </>)}
      {name === "cafe" && (<>
        <path d="M72 28 c-10 12 10 16 0 28 M108 28 c-10 12 10 16 0 28" stroke={accent} />
        <path d="M38 76 h104 l-10 78 a14 14 0 0 1-14 12 H62 a14 14 0 0 1-14-12 Z" fill={paper} />
        <path d="M142 88 h8 a24 24 0 0 1 0 48 h-14" />
        <path d="M44 104 h92" stroke={accent} />
        <path d="M90 122 c8-10 24 0 16 12 l-16 13 -16-13 c-8-12 8-22 16-12Z" fill={soft} stroke={accent} />
        <path d="M30 184 h140" />
      </>)}
      {name === "pen" && (<>
        <path d="M36 156 C70 60 118 150 164 44" stroke={accent} strokeDasharray="2 10" strokeWidth="5" />
        <rect x="28" y="148" width="16" height="16" fill={paper} />
        <rect x="156" y="36" width="16" height="16" fill={paper} />
        <circle cx="100" cy="112" r="8" fill={accent} stroke={accent} />
        <path d="M100 24 L132 104 L100 88 L68 104 Z" fill={paper} />
        <circle cx="100" cy="76" r="9" fill={soft} stroke={accent} />
        <path d="M100 85 v54" />
      </>)}
      {name === "qr" && (<>
        <rect x="44" y="24" width="112" height="126" rx="12" fill={paper} />
        <rect x="62" y="42" width="34" height="34" fill={soft} />
        <rect x="72" y="52" width="14" height="14" fill={accent} stroke={accent} />
        <rect x="112" y="42" width="26" height="26" />
        <rect x="120" y="50" width="10" height="10" fill={accent} stroke={accent} />
        <rect x="62" y="92" width="26" height="26" />
        <rect x="70" y="100" width="10" height="10" fill={accent} stroke={accent} />
        <path d="M106 92 h14 v14 h-14 Z M126 112 h12 v12 h-12 Z M106 122 h10" fill={ink} />
        <path d="M74 150 l-14 32 M126 150 l14 32 M48 182 h104" stroke={accent} />
      </>)}
      {name === "easel" && (<>
        <rect x="38" y="30" width="124" height="96" rx="8" fill={paper} />
        <circle cx="132" cy="56" r="13" fill={soft} stroke={accent} />
        <path d="M48 116 L84 72 L108 98 L126 80 L152 116" stroke={accent} />
        <path d="M100 126 L62 182 M100 126 L138 182 M100 126 v56 M52 160 h96" />
      </>)}
      {name === "boutique" && (<>
        <path d="M100 20 a14 14 0 1 1 14 14 c-8 2-14 6-14 14" stroke={accent} />
        <path d="M100 48 L40 84 h120 Z" fill={paper} />
        <path d="M74 84 L56 176 h88 L126 84" fill={soft} />
        <path d="M74 84 a26 15 0 0 0 52 0" stroke={accent} />
        <path d="M64 140 h72" />
        <circle cx="146" cy="132" r="17" fill={paper} stroke={accent} />
        <path d="M139 132 h14 M146 125 v14" stroke={accent} />
      </>)}
      {name === "tripod" && (<>
        <rect x="30" y="52" width="92" height="62" rx="12" fill={paper} />
        <path d="M122 70 l44-24 v74 l-44-24" fill={soft} />
        <circle cx="72" cy="83" r="18" stroke={accent} />
        <circle cx="72" cy="83" r="6" fill={accent} stroke={accent} />
        <path d="M76 114 L44 182 M76 114 v68 M76 114 L112 182" stroke={accent} />
        <circle cx="46" cy="66" r="4" fill={accent} stroke={accent} />
      </>)}
      {name === "pin" && (<>
        <path d="M100 182 C100 182 38 116 38 72 a62 62 0 0 1 124 0 c0 44-62 110-62 110Z" fill={paper} />
        <circle cx="100" cy="74" r="36" fill={soft} stroke={accent} />
        <path d="M78 74 l6-14 h32 l6 14 a11 10 0 0 1-22 0 a11 10 0 0 1-22 0Z" fill={paper} />
        <path d="M82 84 v18 h36 V84 M94 102 V90 h12 v12" />
      </>)}
      {name === "edit" && (<>
        <rect x="26" y="34" width="148" height="92" rx="12" fill={paper} />
        <path d="M88 58 l36 22 -36 22 Z" fill={accent} stroke={accent} />
        <path d="M26 146 h148" />
        <rect x="34" y="156" width="52" height="18" rx="5" fill={soft} stroke={accent} />
        <rect x="94" y="156" width="34" height="18" rx="5" fill={paper} />
        <rect x="136" y="156" width="30" height="18" rx="5" fill={soft} stroke={accent} />
        <path d="M112 140 v42" stroke={accent} strokeWidth="5" />
      </>)}
      {name === "target" && (<>
        <circle cx="88" cy="104" r="64" fill={paper} />
        <circle cx="88" cy="104" r="44" fill={soft} />
        <circle cx="88" cy="104" r="24" fill={paper} stroke={accent} />
        <circle cx="88" cy="104" r="8" fill={accent} stroke={accent} />
        <path d="M88 104 L158 34" stroke={accent} strokeWidth="6" />
        <path d="M132 30 h30 v30 l-14-14 Z" fill={paper} stroke={accent} />
        <path d="M30 184 h130" />
      </>)}
      {name === "headphones" && (<>
        <path d="M42 132 v-28 a58 58 0 0 1 116 0 v28" />
        <rect x="28" y="118" width="34" height="58" rx="16" fill={soft} stroke={accent} />
        <rect x="138" y="118" width="34" height="58" rx="16" fill={soft} stroke={accent} />
        <path d="M155 176 c0 14-22 16-34 8" />
        <circle cx="112" cy="184" r="7" fill={accent} stroke={accent} />
        <path d="M82 66 v44 M82 66 l30-10 v42" stroke={accent} />
        <circle cx="72" cy="112" r="10" fill={paper} />
        <circle cx="102" cy="100" r="10" fill={paper} />
      </>)}
      {name === "ticket" && (<>
        <path d="M28 62 h144 v28 a18 18 0 0 0 0 36 v28 H28 v-28 a18 18 0 0 0 0-36 Z" fill={paper} />
        <path d="M126 62 v92" stroke={accent} strokeDasharray="3 9" strokeWidth="5" />
        <path d="M74 82 l8 17 18 2 -13 12 3 18 -16-9 -16 9 3-18 -13-12 18-2 Z" fill={soft} stroke={accent} />
        <path d="M140 92 h14 M140 112 h14 M140 132 h9" />
      </>)}
      {name === "drone" && (<>
        <ellipse cx="42" cy="52" rx="34" ry="10" fill={soft} stroke={accent} />
        <ellipse cx="158" cy="52" rx="34" ry="10" fill={soft} stroke={accent} />
        <path d="M58 66 L84 92 M142 66 L116 92" />
        <rect x="64" y="88" width="72" height="42" rx="18" fill={paper} />
        <circle cx="100" cy="122" r="18" fill={soft} stroke={accent} />
        <circle cx="100" cy="122" r="7" fill={accent} stroke={accent} />
        <path d="M72 146 l-10 26 M128 146 l10 26 M52 182 h28 M120 182 h28" />
      </>)}
      {name === "cloche" && (<>
        <path d="M78 34 c-10 12 10 16 0 28 M116 34 c-10 12 10 16 0 28" stroke={accent} />
        <path d="M34 138 a66 58 0 0 1 132 0 Z" fill={paper} />
        <circle cx="100" cy="72" r="10" fill={soft} stroke={accent} />
        <path d="M22 150 h156 M36 168 h128" stroke={accent} />
        <path d="M52 112 a48 40 0 0 1 28-26" stroke={accent} />
      </>)}
      {name === "ccardCreator" && (
        <g transform="rotate(-7 100 100)">
          <rect x="24" y="52" width="152" height="96" rx="16" fill={paper} />
          <circle cx="62" cy="92" r="22" fill={soft} stroke={accent} />
          <circle cx="62" cy="84" r="8" />
          <path d="M48 106 a16 12 0 0 1 28 0" />
          <path d="M96 78 h58 M96 96 h42" stroke={accent} />
          <path d="M44 128 h72 M44 138 h46" />
          <rect x="140" y="116" width="22" height="22" rx="5" fill={soft} />
          <path d="M148 122 l8 5 -8 5 Z" fill={accent} stroke={accent} />
        </g>
      )}
      {name === "ccardBrand" && (
        <g transform="rotate(7 100 100)">
          <rect x="24" y="52" width="152" height="96" rx="16" fill={paper} />
          <path d="M42 92 l6-18 h36 l6 18 a12 10 0 0 1-24 0 a12 10 0 0 1-24 0Z" fill={soft} stroke={accent} />
          <path d="M46 102 v24 h40 v-24 M60 126 v-14 h12 v14" />
          <path d="M104 78 h52 M104 96 h36" stroke={accent} />
          <path d="M104 122 h24 v24 h-24 Z M110 128 h5 v5 h-5 Z M120 136 h5 v5 h-5 Z" />
          <path d="M42 138 h44" />
        </g>
      )}
    </svg>
  );
}

/** One side of a chosen pair, pinned to a section edge. Web: sits in the
 *  empty wing beside the heading. Mobile: half-visible, cropped by the
 *  edge, faded so it never fights the copy. `top` nudges it per section. */
export function PairArt({ pair, side, top = "0px", delay = "0s" }: {
  pair: number; side: "left" | "right"; top?: string; delay?: string;
}) {
  const icons = PAIR_ICONS[pair] ?? PAIR_ICONS[1]!;
  return (
    <span aria-hidden data-pair-art={`${pair}-${side}`}
      className={`pair-art pair-art-${side}`}
      style={{ top }}>
      <span className="pair-art-float block" style={{ animationDelay: delay }}>
        <PairIcon name={side === "left" ? icons[0] : icons[1]} />
      </span>
    </span>
  );
}

/** A whole chosen pair in one suitable place.
 *  wings: creator left / brand right at the section edges (centred
 *  sections — hero, final CTA, founder panel).
 *  cluster: both side by side in the empty right of a left-aligned
 *  heading row. On mobile a cluster is half-cropped by the right edge
 *  and faded; wings are half-visible on both edges. */
export function PairArtSet({ pair, layout = "cluster", top, bottom, right }: {
  pair: number; layout?: "wings" | "cluster";
  top?: string; bottom?: string; right?: string;
}) {
  if (layout === "wings") {
    return (<>
      <PairArt pair={pair} side="left" top={top} />
      <PairArt pair={pair} side="right" top={top} delay=".9s" />
    </>);
  }
  const icons = PAIR_ICONS[pair] ?? PAIR_ICONS[1]!;
  return (
    <span aria-hidden data-pair-art={`${pair}-cluster`} className="pair-cluster"
      style={{
        ...(top !== undefined ? { top } : {}),
        ...(bottom !== undefined ? { bottom } : {}),
        ...(right !== undefined ? { ["--pair-right" as string]: right } : {}),
      }}>
      <span className="pair-art-float block min-w-0 flex-1"><PairIcon name={icons[0]} /></span>
      <span className="pair-art-float block min-w-0 flex-1" style={{ animationDelay: ".9s" }}>
        <PairIcon name={icons[1]} />
      </span>
    </span>
  );
}

/* ---------- distant half C-Cards around the web card preview ----------
   Same ink card, shrunk and simplified: they hang / float far behind
   the main preview, half-clipped by the hero edge. Decorative only. */
export function DistantCCard({ label, meta, chamberId, hanging = false, wordmark = true }: {
  label: string; meta: string; chamberId: string; hanging?: boolean; wordmark?: boolean;
}) {
  return (
    <span className="block" aria-hidden>
      {hanging && (
        <span className="mx-auto block w-px border-l border-dashed"
          style={{ height: 58, borderColor: "color-mix(in srgb, var(--accent) 55%, transparent)" }} />
      )}
      {hanging && (
        <span className="mx-auto -mt-1 mb-1 block h-1.5 w-1.5 rounded-full" style={{ background: "var(--accent)" }} />
      )}
      <span className="ccard-object block aspect-[1.586] w-full p-3" style={{ borderRadius: 18 }}>
        <span className="relative z-[2] flex h-full flex-col justify-between">
          <span className="flex items-start justify-between gap-2">
            <span className="flex min-w-0 items-center gap-2">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold text-white"
                style={{ background: "linear-gradient(135deg,#ea580c,#fb923c)" }}>
                {label.charAt(0)}
              </span>
              <span className="min-w-0">
                <span className="block truncate font-display text-[12px] font-semibold leading-tight">{label}</span>
                <span className="block truncate text-[9px] font-semibold leading-snug" style={{ color: "#f3c9a8" }}>{meta}</span>
              </span>
            </span>
            {wordmark && <span className="font-display text-[9px] font-bold tracking-wide" style={{ color: "#fdba74" }}>CHAMBER</span>}
          </span>
          <span className="flex items-end justify-between gap-2">
            <span className="ccard-chip" style={{ width: 26, height: 18 }} />
            <span className="font-mono2 text-[9px] font-semibold tracking-[0.14em]" style={{ color: "rgba(253,243,231,.72)" }}>
              {chamberId}
            </span>
            <span className="block h-6 w-6 rounded-[5px] bg-white/90 p-[3px]">
              <span className="grid h-full w-full grid-cols-3 gap-[2px]">
                {[1, 0, 1, 0, 1, 0, 1, 0, 1].map((on, i) => (
                  <span key={i} className="rounded-[1px]" style={{ background: on ? "#1c0f08" : "transparent" }} />
                ))}
              </span>
            </span>
          </span>
        </span>
      </span>
    </span>
  );
}

/* ---------- premium pass: seals, sparkline, physical C-Card ---------- */

export function Seal({ label, tone = "var(--accent)" }: { label: string; tone?: string }) {
  return <span className="seal" style={{ color: tone }}>{label}</span>;
}

/** Tiny trend line that draws itself (score / earnings movement). */
export function Sparkline({ points, width = 96, height = 30, stroke = "var(--accent)" }: {
  points: number[]; width?: number; height?: number; stroke?: string;
}) {
  const max = Math.max(...points, 1);
  const min = Math.min(...points, 0);
  const span = Math.max(1, max - min);
  const coords = points.map((p, i) => [
    (i / Math.max(1, points.length - 1)) * (width - 6) + 3,
    height - 4 - ((p - min) / span) * (height - 9),
  ] as const);
  const line = coords.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const last = coords[coords.length - 1] ?? [width - 3, height / 2];
  return (
    <svg width={width} height={height} aria-hidden className="shrink-0">
      <polygon points={`3,${height} ${line} ${width - 3},${height}`} fill={stroke} opacity="0.14" />
      <polyline className="spark-line" points={line} fill="none" stroke={stroke}
        strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={last[0]} cy={last[1]} r="3.2" fill={stroke} stroke="var(--surface)" strokeWidth="1.6" />
    </svg>
  );
}

/* Visiting-card face: name, craft/category meta, bio, masked contact,
   handle, QR and Chamber ID. No rate on the card. */
export type CCardFace = {
  name: string; handle: string; meta: string; chamberId: string;
  bio?: string; contactMasked?: string;
  gender?: string | null; seal?: string;
  igLinked?: boolean; igHandle?: string; collabLabel?: string;
};

/* Colour edition for the same physical card. Omit it (the default,
   "Chamber Ink") and the card is exactly the home-page demo card;
   pass another edition / custom colours and only the colours change —
   layout, chip, seal, QR and type stay identical. */
export type CCardPalette = { bg: string; fg: string; accent: string; font?: string };

/** The C-Card as a physical object: ink card, gold chip, sheen, seal.
    This one component is the home demo, My Card (preview + saved) and
    the profile card, so what a member saves is what home promised. */
export function PhysicalCCard({ face, tilt = 0, className = "", compact = false, palette }: {
  face: CCardFace; tilt?: number; className?: string; compact?: boolean;
  palette?: CCardPalette;
}) {
  const meta = palette ? palette.accent : "#f3c9a8";
  const wordmark = palette ? palette.accent : "#fdba74";
  const bio = palette ? `color-mix(in srgb, ${palette.fg} 88%, transparent)` : "rgba(253,243,231,.88)";
  const handle = palette ? palette.accent : "#ffb37e";
  const muted = palette ? `color-mix(in srgb, ${palette.fg} 72%, transparent)` : "rgba(253,243,231,.72)";
  const contact = palette ? `color-mix(in srgb, ${palette.fg} 90%, transparent)` : "rgba(253,243,231,.9)";
  const faint = palette ? `color-mix(in srgb, ${palette.fg} 62%, transparent)` : "rgba(253,243,231,.62)";
  return (
    <div className={`ccard-object ${className}`}
      style={{
        ["--tilt" as string]: `${tilt}deg`,
        ...(palette ? {
          background: palette.bg, color: palette.fg,
          ...(palette.font ? { fontFamily: palette.font } : {}),
          ["--ccard-glow-a" as string]: `color-mix(in srgb, ${palette.accent} 42%, transparent)`,
          ["--ccard-glow-b" as string]: `color-mix(in srgb, ${palette.accent} 26%, transparent)`,
          ["--ccard-dot" as string]: `color-mix(in srgb, ${palette.fg} 16%, transparent)`,
        } : {}),
      }}
      role="img" aria-label={`C-Card of ${face.name}, chamberofcreators.in/@${face.handle}`}>
      <span aria-hidden className="ccard-sheen" />
      <div className={`relative z-[2] ${compact ? "p-4" : "p-5"}`}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="ccard-avatar-wrap rounded-full p-[2px]"
              style={{ background: palette ? `color-mix(in srgb, ${palette.fg} 35%, transparent)` : "rgba(255,240,220,.35)" }}>
              <PersonAvatar name={face.name} size={compact ? 40 : 48} gender={face.gender} />
            </span>
            <div className="min-w-0">
              <p className={`flex min-w-0 items-center gap-1.5 font-display font-semibold leading-tight ${compact ? "text-base" : "text-lg"}`}>
                <span className="min-w-0 truncate">{face.name}</span>
                {face.igLinked !== undefined && (face.igLinked ? (
                  <a href={face.igHandle ? `https://www.instagram.com/${face.igHandle.replace(/^@/, "")}/` : undefined}
                    target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}
                    title={`Instagram linked${face.igHandle ? ` — @${face.igHandle.replace(/^@/, "")}` : ""}`}
                    aria-label="Instagram linked"
                    className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-extrabold text-white"
                    style={{ background: "linear-gradient(135deg,#171717,#ea580c 55%,#fb923c)" }}>IG</a>
                ) : (
                  <span role="img" title="Portfolio-verified · Instagram not linked" aria-label="Portfolio-verified, Instagram not linked"
                    className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full"
                    style={palette
                      ? { background: `color-mix(in srgb, ${palette.fg} 16%, transparent)`, color: palette.fg, border: `1px solid color-mix(in srgb, ${palette.fg} 35%, transparent)` }
                      : { background: "rgba(255,255,255,.16)", color: "#e7e5e4", border: "1px solid rgba(255,255,255,.35)" }}>
                    <BadgeCheck size={12} aria-hidden />
                  </span>
                ))}
              </p>
              <p className="ccard-meta text-[11px] font-semibold leading-snug" style={{ color: meta }}>{face.meta}{face.collabLabel ? ` · ${face.collabLabel}` : ""}</p>
            </div>
          </div>
          <span className="ccard-brand-word font-display text-sm font-bold tracking-wide" style={{ color: wordmark }}>CHAMBER</span>
        </div>
        {face.bio && (
          <p className="ccard-bio mt-2 line-clamp-2 text-[11px] font-medium leading-snug" style={{ color: bio }}>
            {face.bio}
          </p>
        )}
        <div className={`${compact ? "mt-2.5" : "mt-3.5"} flex items-center justify-between gap-3`}>
          <span aria-hidden className="ccard-chip"
            style={palette ? { background: `linear-gradient(140deg, ${palette.accent}, color-mix(in srgb, ${palette.accent} 55%, #000000))` } : undefined} />
          {face.seal && <Seal label={face.seal} tone={wordmark} />}
          <RealQr value={`https://chamberofcreators.in/@${face.handle}`} size={compact ? 40 : 46} label={`QR code for chamberofcreators.in/@${face.handle}`} />
        </div>
        <div className={`${compact ? "mt-3" : "mt-4"}`}>
          <p className="font-mono2 break-all text-[11px] font-bold leading-snug" style={{ color: handle }}>
            chamberofcreators.in/@{face.handle}
          </p>
          <div className="mt-0.5 flex items-end justify-between gap-x-3">
            <p className="font-mono2 shrink-0 text-xs font-semibold tracking-[0.14em]" style={{ color: muted }}>
              {face.chamberId}
            </p>
          <div className="ccard-contact shrink-0 text-right">
            <p className="font-mono2 flex items-center justify-end gap-1 whitespace-nowrap text-[11px] font-bold" style={{ color: contact }}>
              <Lock size={10} aria-hidden /> {face.contactMasked ?? "+91 ••••• •••••"}
            </p>
            <p className="text-[9px] font-semibold uppercase tracking-[0.08em]" style={{ color: faint }}>
              Contact after confirmation
            </p>
          </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Hero moment: three C-Cards stacked like physical cards on paper. */
export function LayeredCCards({ faces }: { faces: [CCardFace, CCardFace, CCardFace] }) {
  const [front, mid, back] = faces;
  return (
    <div className="relative mx-auto w-full max-w-[440px]" aria-hidden={false}>
      <div className="stack-in absolute inset-x-4 top-0" style={{ ["--tilt" as string]: "5deg", animationDelay: "260ms" }}>
        <div className="gentle-float" style={{ ["--tilt" as string]: "5deg", animationDelay: "1.2s" }}>
          <PhysicalCCard face={back} tilt={5} compact />
        </div>
      </div>
      <div className="stack-in absolute inset-x-2 top-9" style={{ ["--tilt" as string]: "-4deg", animationDelay: "140ms" }}>
        <div className="gentle-float" style={{ ["--tilt" as string]: "-4deg", animationDelay: ".6s" }}>
          <PhysicalCCard face={mid} tilt={-4} compact />
        </div>
      </div>
      <div className="stack-in relative top-[74px]" style={{ ["--tilt" as string]: "1.5deg" }}>
        <div className="gentle-float" style={{ ["--tilt" as string]: "1.5deg" }}>
          <PhysicalCCard face={front} tilt={1.5} />
        </div>
      </div>
      <div aria-hidden className="h-[124px]" />
    </div>
  );
}
