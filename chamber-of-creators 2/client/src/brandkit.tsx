import {
  createContext, useContext, useEffect, useRef, useState,
  type CSSProperties, type ReactNode,
} from "react";
import { Check, Crown, Lock, Palette, Pipette, Trash2, Upload } from "lucide-react";
import {
  BRAND_FONTS, BRAND_TEMPLATES, brandFontLabel, readAppliedBrand, readBrandKit, readBrandMode,
  saveBrandKit, setBrandMode, syncBrandApplied, type BrandKit, type BrandMode,
} from "./lib";
import { Field } from "./modals";
import {
  ProOptions, ProToggle, SaveBar, ToolSectionLabel, ToolViewShell, VersionChips, checkVersionCap,
  readToolVersions, shareOrCopy, versionCapForPlan, writeToolVersions,
  type ToolSnapshot,
} from "./toolflow";
import { downloadA4Pdf } from "./pdf";

/* Brand Kit: one place (Tools → Brand Kit / Profile), not on every
   tool. Every tool preview instead carries its own three best
   templates with a Custom option beside them (crown): anyone can
   preview custom colours + font, saving custom asks for membership.
   Brand Kit presets are free; saving a custom kit (logo, colours,
   font) is a crown feature and auto-applies to exports.
   Flow: create → save → view only (download/share/edit/create-new
   icons); edit mode only on the edit icon. Saved versions per plan:
   Free 3 · Pro Lite/Growth 5 · Pro/Pro Brand 10. */

const inputCls = "w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm text-[var(--text)]";
const btnGhost = "inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-sm font-extrabold";

export function useAppliedBrand(isPro?: boolean): BrandKit | null {
  const [applied, setApplied] = useState<BrandKit | null>(() => readAppliedBrand());
  useEffect(() => {
    if (isPro !== undefined) setApplied(syncBrandApplied(isPro));
    const on = () => setApplied(readAppliedBrand());
    window.addEventListener("coc-brand-changed", on);
    return () => window.removeEventListener("coc-brand-changed", on);
  }, [isPro]);
  return applied;
}

const swatches = (primary: string, secondary: string) => (
  <span className="flex -space-x-1" aria-hidden>
    <span className="h-4 w-4 rounded-full border border-white" style={{ background: primary }} />
    <span className="h-4 w-4 rounded-full border border-white" style={{ background: secondary }} />
  </span>
);


/* ---- Colour grade picker: palette icon opens a grade panel
   (tap/drag the shade grade, hue + shade sliders, swatches, hex),
   dropper icon picks any colour on screen (EyeDropper API, with
   the device colour picker as fallback). ---- */

const COLOUR_SWATCHES = [
  "#c2410c", "#ea580c", "#f97316", "#f5a80b", "#facc15", "#84cc16",
  "#16a34a", "#14532d", "#0d9488", "#0891b2", "#0284c7", "#1d4ed8",
  "#4338ca", "#7c3aed", "#a21caf", "#db2777", "#e11d48", "#881337",
  "#78350f", "#111111", "#525252", "#a3a3a3", "#fed7aa", "#ffffff",
];

export function normalizeHex(v: string): string | null {
  const m = v.trim().replace(/^#/, "");
  if (/^[0-9a-f]{6}$/i.test(m)) return `#${m.toLowerCase()}`;
  if (/^[0-9a-f]{3}$/i.test(m)) return `#${[...m].map((c) => c + c).join("").toLowerCase()}`;
  return null;
}

function hexToHsl(hex: string): { h: number; s: number; l: number } {
  const n = normalizeHex(hex) ?? "#c2410c";
  const r = parseInt(n.slice(1, 3), 16) / 255;
  const g = parseInt(n.slice(3, 5), 16) / 255;
  const b = parseInt(n.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l: Math.round(l * 100) };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = max === r ? (g - b) / d + (g < b ? 6 : 0)
    : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h *= 60;
  return { h: Math.round(h), s: Math.round(s * 100), l: Math.round(l * 100) };
}

function hslToHex(h: number, s: number, l: number): string {
  const sn = s / 100, ln = l / 100;
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = ln - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x]
    : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  const to = (v: number) => Math.round((v + m) * 255).toString(16).padStart(2, "0");
  return `#${to(r)}${to(g)}${to(b)}`;
}

export function ColourField({ label, value, onChange, onNotice, open, onOpenChange }: {
  label: string; value: string; onChange: (hex: string) => void;
  onNotice?: (m: string) => void;
  open?: boolean; onOpenChange?: (open: boolean) => void;
}) {
  const [ownOpen, setOwnOpen] = useState(false);
  const isOpen = open ?? ownOpen;
  const setOpen = (v: boolean) => { if (onOpenChange) onOpenChange(v); else setOwnOpen(v); };
  const [hexDraft, setHexDraft] = useState(value);
  const nativeRef = useRef<HTMLInputElement>(null);
  const hex = normalizeHex(value) ?? "#c2410c";
  const { h, s, l } = hexToHsl(hex);
  useEffect(() => { setHexDraft(hex); }, [hex]);

  const pickGrade = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const y = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    onChange(hslToHex(h, Math.round(x * 100), Math.round(75 - y * 70)));
  };

  const dropper = async () => {
    const Ctor = (window as unknown as {
      EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> };
    }).EyeDropper;
    if (Ctor) {
      try {
        const result = await new Ctor().open();
        const picked = normalizeHex(result.sRGBHex);
        if (picked) { onChange(picked); onNotice?.(`Picked ${picked.toUpperCase()} with dropper.`); }
      } catch { /* user cancelled the dropper */ }
      return;
    }
    /* No screen dropper on this device: the system colour picker
       (which has its own dropper on desktop) is the fallback. */
    nativeRef.current?.click();
  };

  const iconBtn = "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)]";
  return (
    <div>
      <div className="flex items-stretch gap-2">
        <button type="button" onClick={() => setOpen(!isOpen)} aria-expanded={isOpen}
          aria-label={`${isOpen ? "Close" : "Open"} colour picker for ${label}`}
          className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-left">
          <span className="h-7 w-7 shrink-0 rounded-full border border-black/15" style={{ background: hex }} aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-mono2 text-sm font-extrabold uppercase">{hex}</span>
            <span className="block text-[11px] font-bold text-[var(--dim)]">Tap palette to choose</span>
          </span>
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
            style={{ background: "var(--accent-soft)", color: "var(--accent)" }} aria-hidden>
            <Palette size={17} />
          </span>
        </button>
        <button type="button" onClick={() => void dropper()}
          aria-label={`Pick ${label} with dropper`} title="Dropper — pick any colour on screen"
          className={iconBtn} style={{ color: "var(--accent)" }}>
          <Pipette size={18} />
        </button>
      </div>
      <input ref={nativeRef} type="color" className="hidden" tabIndex={-1}
        aria-label={`${label} system colour picker`} value={hex}
        onChange={(e) => onChange(e.target.value)} />
      {isOpen && (
        <div className="sheet-enter mt-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 shadow-md"
          role="group" aria-label={`${label} colour grade`}>
          <div className="colour-grade relative h-36 w-full overflow-hidden rounded-xl border border-black/10"
            role="img" aria-label={`${label} shade grade — drag to pick a shade`}
            style={{ background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, hsl(${h} 100% 50%))` }}
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); pickGrade(e); }}
            onPointerMove={(e) => { if (e.buttons) pickGrade(e); }}>
            <span className="pointer-events-none absolute h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow"
              style={{
                left: `${s}%`,
                top: `${Math.min(100, Math.max(0, ((75 - l) / 70) * 100))}%`,
                background: hex,
              }} aria-hidden />
          </div>
          <label className="mt-3 block text-[11px] font-extrabold uppercase tracking-wide text-[var(--dim)]">
            Colour
            <input type="range" min={0} max={360} value={h} aria-label={`${label} hue`}
              className="colour-slider mt-1"
              style={{ background: "linear-gradient(to right,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00)" }}
              onChange={(e) => {
                const nh = Number(e.target.value);
                onChange(s < 20 ? hslToHex(nh, 75, 50) : hslToHex(nh, s, l));
              }} />
          </label>
          <label className="mt-2 block text-[11px] font-extrabold uppercase tracking-wide text-[var(--dim)]">
            Shade
            <input type="range" min={5} max={95} value={l} aria-label={`${label} shade`}
              className="colour-slider mt-1"
              style={{ background: `linear-gradient(to right,#000,${hslToHex(h, Math.max(s, 60), 50)},#fff)` }}
              onChange={(e) => onChange(hslToHex(h, s, Number(e.target.value)))} />
          </label>
          <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label={`${label} ready colours`}>
            {COLOUR_SWATCHES.map((c) => (
              <button key={c} type="button" onClick={() => onChange(c)}
                aria-label={`Use colour ${c.toUpperCase()} for ${label}`} aria-pressed={hex === c}
                className="h-8 w-8 rounded-full border"
                style={{
                  background: c,
                  borderColor: hex === c ? "var(--accent)" : "rgba(0,0,0,.15)",
                  boxShadow: hex === c ? "0 0 0 2px var(--surface), 0 0 0 4px var(--accent)" : undefined,
                }} />
            ))}
          </div>
          <div className="mt-3 flex items-center gap-2">
            <span className="h-9 w-9 shrink-0 rounded-lg border border-black/15" style={{ background: hex }} aria-hidden />
            <input aria-label={`${label} hex code`} value={hexDraft}
              className={`${inputCls} font-mono2 uppercase`} maxLength={7} spellCheck={false}
              onChange={(e) => {
                setHexDraft(e.target.value);
                const n = normalizeHex(e.target.value);
                if (n) onChange(n);
              }}
              onBlur={() => setHexDraft(hex)} placeholder="#C2410C" />
            <button type="button" onClick={() => void dropper()}
              aria-label={`Pick ${label} with dropper`}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--border)] px-3.5 py-2.5 text-sm font-extrabold"
              style={{ color: "var(--accent)" }}>
              <Pipette size={15} /> Dropper
            </button>
            <button type="button" onClick={() => setOpen(false)}
              className="shrink-0 rounded-full px-4 py-2.5 text-sm font-extrabold text-white"
              style={{ background: "var(--accent)" }}>
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* Readable text on any brand colour: dark ink on light primaries
   (e.g. Cream Café white), white on dark primaries. */
export function readableOn(hex: string): string {
  const n = normalizeHex(hex) ?? "#c2410c";
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(n.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.35 ? "#1c1917" : "#ffffff";
}

/* Crown = membership. Never label a feature "paid"/"Pro" in the UI —
   the crown carries it (plan names in Pricing stay as they are). */
export function CrownBadge({ label = "Membership" }: { label?: string }) {
  return (
    <span role="img" aria-label={label} title={label}
      className="inline-flex shrink-0 items-center justify-center rounded-full px-1.5 py-0.5 align-middle"
      style={{ background: "var(--gold-soft)", color: "var(--gold)" }}>
      <Crown size={13} aria-hidden />
    </span>
  );
}

/* Visual font picker: every option shows itself (Aa + name in that
   font + where it shines), never a plain dropdown of names. */
export function FontPicker({ value, onChange, label = "Font", compact = false }: {
  value: string; onChange: (font: string) => void; label?: string; compact?: boolean;
}) {
  return (
    <div>
      <span className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--dim)]">{label}</span>
      <div className={`grid gap-2 ${compact ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5"}`}
        role="group" aria-label={`${label} options`}>
        {BRAND_FONTS.map((f) => {
          const active = value === f.value;
          return (
            <button key={f.value} type="button" onClick={() => onChange(f.value)}
              aria-pressed={active} aria-label={`Font ${f.label} — ${f.hint}`}
              className="tool-tpl-chip rounded-2xl border px-3 py-2.5 text-left"
              style={active
                ? { borderColor: "var(--accent)", background: "var(--accent-soft)", boxShadow: "0 0 0 1px var(--accent)" }
                : { borderColor: "var(--border)", background: "var(--surface)" }}>
              <span className="flex items-baseline justify-between gap-1">
                <span className="text-xl leading-none" style={{ fontFamily: f.value }} aria-hidden>Aa</span>
                {active && <Check size={14} style={{ color: "var(--accent)" }} aria-hidden />}
              </span>
              <span className="mt-1.5 block truncate text-[13px] font-extrabold leading-tight" style={{ fontFamily: f.value }}>
                {f.label}
              </span>
              {!compact && (
                <span className="mt-0.5 block text-[11px] font-semibold leading-tight text-[var(--dim)]">{f.hint}</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ---------- Tool templates: 3 best + Custom beside every preview ----
   Each tool gets the three palettes that suit its output (document,
   money, social, poster…), each with a paired font. Custom sits
   right beside them with a crown: preview any colour + font free,
   saving the custom template asks for membership. Choice persists
   per tool on this device. */

export type ToolTemplateDef = {
  name: string; primary: string; secondary: string;
  paper: string; ink: string; font: string;
};
const SANS = "'Sora', system-ui, sans-serif";
const SERIF = "'Playfair Display', Georgia, serif";
const ROUND = "'Poppins', system-ui, sans-serif";
const EDITORIAL = "'Lora', Georgia, serif";
const POSTER_FONT = "'Oswald', system-ui, sans-serif";

const TPL_SETS: Record<string, ToolTemplateDef[]> = {
  document: [
    { name: "Ivory Pro", primary: "#c2410c", secondary: "#f5a80b", paper: "#fffaf3", ink: "#1c1917", font: SANS },
    { name: "Midnight Ink", primary: "#111111", secondary: "#f97316", paper: "#ffffff", ink: "#111111", font: SERIF },
    { name: "Sage Ledger", primary: "#14532d", secondary: "#d97706", paper: "#f4f7f0", ink: "#1e2b1e", font: EDITORIAL },
  ],
  money: [
    { name: "Marigold", primary: "#c2410c", secondary: "#f5a80b", paper: "#fffaf3", ink: "#1c1917", font: SANS },
    { name: "Royal Blue", primary: "#1d4ed8", secondary: "#38bdf8", paper: "#f5f9ff", ink: "#172554", font: SANS },
    { name: "Forest", primary: "#14532d", secondary: "#facc15", paper: "#f4f7f0", ink: "#1e2b1e", font: EDITORIAL },
  ],
  social: [
    { name: "Rose Studio", primary: "#881337", secondary: "#f59e0b", paper: "#fff7f8", ink: "#4c0519", font: ROUND },
    { name: "Indigo Pop", primary: "#4338ca", secondary: "#f97316", paper: "#f6f6ff", ink: "#1e1b4b", font: SANS },
    { name: "Teal Fresh", primary: "#0f766e", secondary: "#facc15", paper: "#f2faf8", ink: "#042f2e", font: ROUND },
  ],
  poster: [
    { name: "Cream Café", primary: "#f8f1e7", secondary: "#c2410c", paper: "#f8f1e7", ink: "#221126", font: SERIF },
    { name: "Marigold", primary: "#c2410c", secondary: "#f5a80b", paper: "#c2410c", ink: "#fff7ed", font: SERIF },
    { name: "Leaf", primary: "#14532d", secondary: "#facc15", paper: "#14532d", ink: "#f0fdf4", font: POSTER_FONT },
  ],
};
const TPL_BY_TOOL: Record<string, string> = {
  invoice: "document", agreement: "document", deal: "document",
  "agreement-modal": "document", mediakit: "document", upi: "document",
  rate: "money", budget: "money", roi: "money", earnings: "money",
  compare: "money",
  caption: "social", pitch: "social", whatsapp: "social",
  calendar: "social", portfolio: "social", ai: "social",
  poster: "poster", qrposter: "poster", reviewqr: "poster",
};
export const templatesForTool = (toolKey: string): ToolTemplateDef[] =>
  TPL_SETS[TPL_BY_TOOL[toolKey] ?? "document"] ?? TPL_SETS.document!;

type CustomTpl = { primary: string; secondary: string; font: string };
type StoredTpl = { sel: number | "custom"; custom: CustomTpl };

const tplKey = (toolKey: string) => `coc-tpl-${toolKey}`;
function readStoredTpl(toolKey: string, fallback: CustomTpl): StoredTpl {
  try {
    const raw = JSON.parse(localStorage.getItem(tplKey(toolKey)) ?? "null") as Partial<StoredTpl> | null;
    if (raw && (typeof raw.sel === "number" || raw.sel === "custom") && raw.custom?.primary) {
      return { sel: raw.sel, custom: { ...fallback, ...raw.custom } };
    }
  } catch { /* private mode */ }
  return { sel: 0, custom: fallback };
}
function writeStoredTpl(toolKey: string, stored: StoredTpl) {
  try { localStorage.setItem(tplKey(toolKey), JSON.stringify(stored)); } catch { /* private mode */ }
}

/* Free custom preview is try-only: while it is on screen unsaved,
   the tool's own Save/Download must ask for membership too — not
   just the Save custom button. */
const unsavedKey = (toolKey: string) => `coc-tpl-unsaved-${toolKey}`;
export function hasUnsavedCustom(toolKey: string): boolean {
  try { return localStorage.getItem(unsavedKey(toolKey)) === "1"; } catch { return false; }
}

/* Soft tint of a colour for chips/highlights inside the preview. */
const softOf = (hex: string) => `color-mix(in srgb, ${hex} 14%, #ffffff)`;

export type ToolTemplateState = {
  /** Resolved theme the preview renders with right now. */
  theme: ToolTemplateDef;
  isCustom: boolean;
  /** Picker row (3 templates + Custom) + custom panel when open. */
  picker: ReactNode;
  /** CSS vars wrapper style that re-themes a generic preview. */
  style: CSSProperties;
};

export function useToolTemplate({ toolKey, label, isPro, onUpgrade, onNotice }: {
  toolKey: string; label: string; isPro: boolean;
  onUpgrade?: () => void; onNotice: (m: string) => void;
}): ToolTemplateState {
  const templates = templatesForTool(toolKey);
  const [stored, setStored] = useState<StoredTpl>(() => {
    const kit = readAppliedBrand();
    const seed: CustomTpl = kit
      ? { primary: kit.primary, secondary: kit.secondary, font: kit.font }
      : { primary: templates[0]!.primary, secondary: templates[0]!.secondary, font: templates[0]!.font };
    const loaded = readStoredTpl(toolKey, seed);
    /* A saved custom template only sticks for members; free preview
       of custom never persisted, so this is just belt-and-braces. */
    return loaded.sel === "custom" && !isPro ? { ...loaded, sel: 0 } : loaded;
  });
  const [customOpen, setCustomOpen] = useState(false);
  const [openColour, setOpenColour] = useState<"primary" | "secondary" | null>(null);
  const [customSaved, setCustomSaved] = useState(stored.sel === "custom");
  const isCustom = stored.sel === "custom";
  const theme: ToolTemplateDef = isCustom
    ? {
        name: "Custom", primary: stored.custom.primary, secondary: stored.custom.secondary,
        paper: readableOn(stored.custom.primary) === "#1c1917" ? stored.custom.primary : "#ffffff",
        ink: readableOn(stored.custom.primary) === "#1c1917" ? "#1c1917" : "#1c1917",
        font: stored.custom.font,
      }
    : templates[typeof stored.sel === "number" ? stored.sel : 0] ?? templates[0]!;

  const pickPreset = (i: number) => {
    const next: StoredTpl = { ...stored, sel: i };
    setStored(next); writeStoredTpl(toolKey, next);
    setCustomOpen(false);
    onNotice(`${templates[i]?.name ?? "Template"} template applied.`);
  };
  const openCustom = () => {
    /* Seed custom from what is previewing now, so tweaking starts
       from the look on screen — then it previews live. */
    const seed = customSaved || isCustom ? stored.custom
      : { primary: theme.primary, secondary: theme.secondary, font: theme.font };
    setStored({ sel: "custom", custom: seed });
    setCustomSaved(false);
    setCustomOpen(true);
  };
  const editCustom = (patch: Partial<CustomTpl>) => {
    setStored((s) => ({ sel: "custom", custom: { ...s.custom, ...patch } }));
    setCustomSaved(false);
  };
  const saveCustom = () => {
    if (!isPro) {
      onNotice("Custom colours & font — save them with membership.");
      onUpgrade?.();
      return;
    }
    writeStoredTpl(toolKey, stored);
    setCustomSaved(true);
    onNotice(`Custom template saved for ${label}.`);
  };

  useEffect(() => {
    try {
      if (isCustom && !customSaved && !isPro) localStorage.setItem(unsavedKey(toolKey), "1");
      else localStorage.removeItem(unsavedKey(toolKey));
    } catch { /* private mode */ }
  }, [isCustom, customSaved, isPro, toolKey]);

  const chipCls = "tool-tpl-chip flex min-h-11 items-center gap-2 rounded-full border px-3 py-2 text-[13px] font-extrabold";
  const picker = (
    <div className="mt-4">
      <p className="text-xs font-extrabold uppercase tracking-wide text-[var(--dim)]">
        Template <span className="font-semibold normal-case tracking-normal">· preview updates live</span>
      </p>
      <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={`${label} templates`}>
        {templates.map((t, i) => {
          const active = stored.sel === i;
          return (
            <button key={t.name} type="button" onClick={() => pickPreset(i)}
              aria-pressed={active} aria-label={`${label} template ${t.name}`}
              className={chipCls}
              style={active
                ? { borderColor: "var(--accent)", color: "var(--accent)", background: "var(--accent-soft)", boxShadow: "0 0 0 1px var(--accent)" }
                : { borderColor: "var(--border)", background: "var(--surface)" }}>
              {swatches(t.primary, t.secondary)}
              <span style={{ fontFamily: t.font }}>{t.name}</span>
              {active && <Check size={14} aria-hidden />}
            </button>
          );
        })}
        <button type="button" onClick={openCustom}
          aria-pressed={isCustom} aria-expanded={customOpen}
          aria-label={`${label} custom template — membership`}
          className={chipCls}
          style={isCustom
            ? { borderColor: "var(--gold)", color: "var(--gold)", background: "var(--gold-soft)", boxShadow: "0 0 0 1px var(--gold)" }
            : { borderColor: "var(--gold)", borderStyle: "dashed", color: "var(--gold)", background: "var(--surface)" }}>
          <Palette size={15} aria-hidden /> Custom <Crown size={14} aria-hidden />
        </button>
      </div>
      {customOpen && isCustom && (
        <div className="sheet-enter mt-3 rounded-3xl border p-4"
          style={{ borderColor: "var(--gold)", background: "var(--surface)" }}
          role="group" aria-label={`${label} custom colours and font`}>
          <p className="flex flex-wrap items-center gap-2 text-sm font-extrabold">
            <Crown size={16} style={{ color: "var(--gold)" }} aria-hidden />
            Your colours, your font
            <span className="text-xs font-semibold text-[var(--dim)]">
              {isPro ? "Save it — it stays on this tool." : "Preview free · saving is membership."}
            </span>
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field label="Primary colour — palette / dropper">
              <ColourField label={`${label} primary colour`} value={stored.custom.primary} onNotice={onNotice}
                open={openColour === "primary"}
                onOpenChange={(o) => setOpenColour(o ? "primary" : null)}
                onChange={(hex) => editCustom({ primary: hex })} />
            </Field>
            <Field label="Secondary colour — palette / dropper">
              <ColourField label={`${label} secondary colour`} value={stored.custom.secondary} onNotice={onNotice}
                open={openColour === "secondary"}
                onOpenChange={(o) => setOpenColour(o ? "secondary" : null)}
                onChange={(hex) => editCustom({ secondary: hex })} />
            </Field>
          </div>
          <div className="mt-3">
            <FontPicker compact value={stored.custom.font} label={`${label} font`}
              onChange={(font) => editCustom({ font })} />
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button type="button" onClick={saveCustom}
              aria-label={isPro ? `Save custom template for ${label}` : `Save custom template for ${label} — membership`}
              className="cta-gradient inline-flex min-h-11 items-center gap-1.5 rounded-full px-5 py-2.5 text-sm font-extrabold">
              {!isPro && <Crown size={15} aria-hidden />}
              {customSaved ? "Saved ✓" : "Save custom"}
            </button>
            <button type="button" onClick={() => pickPreset(0)}
              className="inline-flex min-h-11 items-center rounded-full border border-[var(--border)] px-4 py-2.5 text-sm font-extrabold">
              Back to templates
            </button>
            {!isPro && !customSaved && (
              <span className="text-xs font-semibold text-[var(--dim)]">
                Previewing custom — save asks for membership.
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );

  const style = {
    "--accent": theme.primary,
    "--accent-soft": softOf(theme.primary),
    "--gold": theme.secondary,
    "--gold-soft": softOf(theme.secondary),
    "--tpl-primary": theme.primary,
    "--tpl-secondary": theme.secondary,
    "--tpl-paper": theme.paper,
    "--tpl-ink": theme.ink,
    "--tpl-font": theme.font,
    "--tpl-on-primary": readableOn(theme.primary),
  } as CSSProperties;

  return { theme, isCustom, picker, style };
}

/* Hub-level context so generic previews (ResultBox) get the right
   tool's templates without every call site wiring props. */
export type ToolTemplateCtx = {
  toolKey: string; label: string; isPro: boolean;
  onUpgrade?: () => void; onNotice: (m: string) => void;
};
export const ToolTemplateContext = createContext<ToolTemplateCtx | null>(null);

/* Picker + themed wrapper around a preview. Explicit props win;
   otherwise the hub context supplies the tool. */
export function TemplateFrame({ toolKey, label, isPro, onUpgrade, onNotice, children }: {
  toolKey?: string; label?: string; isPro?: boolean;
  onUpgrade?: () => void; onNotice?: (m: string) => void; children: ReactNode;
}) {
  const ctx = useContext(ToolTemplateContext);
  const resolved: ToolTemplateCtx = {
    toolKey: toolKey ?? ctx?.toolKey ?? "document",
    label: label ?? ctx?.label ?? "Tool",
    isPro: isPro ?? ctx?.isPro ?? false,
    onUpgrade: onUpgrade ?? ctx?.onUpgrade,
    onNotice: onNotice ?? ctx?.onNotice ?? (() => {}),
  };
  const tpl = useToolTemplate(resolved);
  return (
    <>
      {tpl.picker}
      <div className="tool-tpl" style={tpl.style}>{children}</div>
    </>
  );
}

type BrandInputs = { mode: BrandMode; kit: BrandKit };

function brandBody(mode: BrandMode, kit: BrandKit): string {
  const preset = mode.startsWith("template:")
    ? BRAND_TEMPLATES.find((t) => t.name === mode.slice(9)) : null;
  const colours = preset ?? kit;
  return [
    "BRAND KIT — Chamber of Creators",
    mode === "kit" ? `Custom kit: ${kit.name || "Your brand"}`
      : preset ? `Preset palette: ${preset.name}` : "No brand applied",
    ...(kit.tagline?.trim() ? [kit.tagline.trim()] : []),
    ...((kit.showHandle ?? true) && kit.handle ? [`chamberofcreators.in/@${kit.handle.replace(/^@/, "")}`] : []),
    `Primary: ${colours.primary} · Secondary: ${colours.secondary}`,
    `Font: ${colours.font}`,
  ].join("\n");
}

export function BrandKitEditor({ isPro, planName, onUpgrade, onNotice, defaultName = "", defaultHandle = "" }: {
  isPro: boolean; planName?: string; onUpgrade?: () => void; onNotice: (m: string) => void;
  defaultName?: string; defaultHandle?: string;
}) {
  const blankKit = (): BrandKit => ({
    primary: "#c2410c", secondary: "#f5a80b", font: "Georgia, serif",
    logo: "", name: defaultName, handle: defaultHandle.replace(/^@/, ""),
    tagline: "", logoShape: "rounded", showHandle: true, showHex: true,
  });
  const [versions, setVersions] = useState<ToolSnapshot[]>(() => readToolVersions("brandkit"));
  const [selectedId, setSelectedId] = useState<string | null>(
    () => readToolVersions("brandkit").at(-1)?.id ?? null);
  const [editingId, setEditingId] = useState<string | null>(null);
  /* Dedicated page: Back → Editor → Preview. Saved view shows only
     right after saving. */
  const [viewMode, setViewMode] = useState<"view" | "edit">("edit");
  const [mode, setMode] = useState<BrandMode>(() => readBrandMode());
  const [kit, setKit] = useState<BrandKit>(() => readBrandKit() ?? blankKit());
  /* Live preview follows the last thing touched: a preset tap shows
     that preset, custom colour/font edits show the custom kit. */
  const [previewSource, setPreviewSource] = useState<"preset" | "custom">(
    () => readBrandMode().startsWith("template:") ? "preset" : "custom");
  const logoRef = useRef<HTMLInputElement>(null);
  const [openColour, setOpenColour] = useState<"primary" | "secondary" | null>(null);
  const hasSaved = !!readBrandKit();
  const selected = versions.find((v) => v.id === selectedId) ?? versions.at(-1) ?? null;

  const preset = mode.startsWith("template:")
    ? BRAND_TEMPLATES.find((t) => t.name === mode.slice(9)) : null;
  const preview = previewSource === "preset" && preset
    ? { primary: preset.primary, secondary: preset.secondary, font: preset.font, logo: "", name: kit.name || defaultName, handle: kit.handle,
        tagline: kit.tagline ?? "", logoShape: kit.logoShape ?? "rounded" as const,
        showHandle: kit.showHandle ?? true, showHex: kit.showHex ?? true }
    : kit;

  const applyMode = (m: BrandMode) => {
    setMode(m); setBrandMode(m, isPro);
    setPreviewSource(m.startsWith("template:") ? "preset" : "custom");
    onNotice(m === "none" ? "Brand off for tools."
      : m === "kit" ? "Your brand kit applied everywhere."
      : `${m.slice(9)} preset palette applied everywhere.`);
  };

  const commitVersion = (m: BrandMode, k: BrandKit): boolean => {
    const isNew = !editingId || !versions.some((v) => v.id === editingId);
    if (isNew && !checkVersionCap(planName, versions.length, onUpgrade, onNotice)) return false;
    const snap: ToolSnapshot = {
      id: isNew ? `v-${Date.now()}` : editingId!,
      title: "Brand Kit",
      summary: m === "kit" ? `Custom kit · ${k.name || "Your brand"}`
        : m === "none" ? "No brand" : `${m.slice(9)} preset`,
      body: brandBody(m, k),
      inputs: { mode: m, kit: k } satisfies BrandInputs,
      at: Date.now(),
    };
    const next = isNew ? [...versions, snap] : versions.map((v) => v.id === snap.id ? snap : v);
    writeToolVersions("brandkit", next);
    setVersions(next);
    setSelectedId(snap.id);
    setEditingId(snap.id);
    setViewMode("view");
    return true;
  };

  const save = () => {
    if (mode === "kit" || previewSource === "custom") {
      if (!isPro) {
        onNotice("Saving a custom kit is a membership feature. Pick a free preset, or upgrade.");
        onUpgrade?.();
        return;
      }
      const clean = { ...kit, handle: kit.handle.trim().replace(/^@/, "") };
      saveBrandKit(clean, isPro);
      setKit(clean); setMode("kit");
      if (commitVersion("kit", clean)) {
        onNotice("Brand kit saved — applies to all tools & exports.");
      }
      return;
    }
    setBrandMode(mode, isPro);
    if (commitVersion(mode, kit)) {
      onNotice(mode === "none" ? "Saved — no brand applied." : `${mode.slice(9)} preset saved.`);
    }
  };

  const selectVersion = (snap: ToolSnapshot) => {
    const inputs = snap.inputs as BrandInputs | undefined;
    setSelectedId(snap.id);
    setEditingId(snap.id);
    if (inputs) {
      setKit(inputs.kit);
      setMode(inputs.mode);
      setPreviewSource(inputs.mode.startsWith("template:") ? "preset" : "custom");
      if (inputs.mode === "kit") {
        if (isPro) saveBrandKit(inputs.kit, isPro);
      } else {
        setBrandMode(inputs.mode, isPro);
      }
    }
    setViewMode("view");
  };

  const deleteVersion = (snap: ToolSnapshot) => {
    const next = versions.filter((v) => v.id !== snap.id);
    writeToolVersions("brandkit", next);
    setVersions(next);
    onNotice("Version deleted.");
    if (next.length) selectVersion(next.at(-1)!);
    else { setSelectedId(null); setEditingId(null); setViewMode("edit"); }
  };

  const createNew = () => {
    if (!checkVersionCap(planName, versions.length, onUpgrade, onNotice)) return;
    setKit(blankKit());
    setMode("none");
    setPreviewSource("custom");
    setEditingId(null);
    setViewMode("edit");
  };

  const onLogo = (file: File | undefined) => {
    if (!file) return;
    if (!/\.(svg|png|jpe?g)$/i.test(file.name) && !["image/svg+xml", "image/png", "image/jpeg"].includes(file.type)) {
      onNotice("Logo must be SVG, PNG or JPG."); return;
    }
    if (file.size > 1_500_000) { onNotice("Logo under 1.5 MB, please."); return; }
    const reader = new FileReader();
    reader.onload = () => {
      setPreviewSource("custom");
      setKit((k) => ({ ...k, logo: String(reader.result ?? "") }));
    };
    reader.onerror = () => onNotice("Couldn't read logo.");
    reader.readAsDataURL(file);
  };

  const editKit = (patch: Partial<BrandKit>) => {
    setPreviewSource("custom");
    setKit((k) => ({ ...k, ...patch }));
  };

  const previewCard = (
    <div aria-live="polite"
      aria-label={`Brand preview, ${previewSource === "preset" && preset ? `${preset.name} preset` : "custom kit"}`}
      className="relative overflow-hidden rounded-3xl border border-black/10 px-5 py-5 shadow-md"
      style={{
        background: `linear-gradient(120deg, ${preview.primary} 55%, color-mix(in srgb, ${preview.primary} 72%, ${preview.secondary}))`,
        color: readableOn(preview.primary), fontFamily: preview.font,
      }}>
      <span aria-hidden className="absolute inset-x-0 top-0 h-1.5" style={{ background: preview.secondary }} />
      <div className="flex items-center gap-3.5">
        {preview.logo
          ? <img src={preview.logo} alt="" className="max-h-12 max-w-24 shrink-0 object-contain" />
          : (
            <span aria-hidden className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-xl font-extrabold"
              style={{ background: preview.secondary, color: readableOn(preview.secondary) }}>
              {(preview.name || "Y").trim().slice(0, 1).toUpperCase()}
            </span>
          )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-xl font-extrabold leading-tight">
            {preview.name || "Your brand"}
          </p>
          {preview.tagline?.trim() && (
            <p className="mt-0.5 truncate text-sm font-semibold leading-tight opacity-90">{preview.tagline}</p>
          )}
          {(preview.showHandle ?? true) && (
            <p className="mt-0.5 truncate text-xs font-bold leading-tight opacity-85">
              {preview.handle
                ? `chamberofcreators.in/@${preview.handle.replace(/^@/, "")}`
                : "chamberofcreators.in/@yourhandle"}
            </p>
          )}
        </div>
        <span className="shrink-0 text-right" aria-hidden>
          <span className="block text-2xl leading-none">Aa</span>
          <span className="mt-1 block text-[10px] font-bold uppercase tracking-wide opacity-80">
            {brandFontLabel(preview.font)}
          </span>
        </span>
      </div>
      {(preview.showHex ?? true) && (
      <div className="mt-4 flex flex-wrap gap-1.5" aria-hidden>
        {[preview.primary, preview.secondary].map((hex) => (
          <span key={hex} className="inline-flex items-center gap-1.5 rounded-full bg-black/15 px-2.5 py-1 font-mono2 text-[11px] font-bold uppercase">
            <span className="h-3 w-3 rounded-full border border-white/50" style={{ background: hex }} />
            {hex}
          </span>
        ))}
      </div>
      )}
    </div>
  );

  /* Three best presets + Custom beside them (same pattern as every
     tool). A previously saved preset outside the three still shows,
     so nothing a member picked disappears. */
  const bestPresets = ["Marigold", "Cream Café", "Leaf"]
    .map((name) => BRAND_TEMPLATES.find((t) => t.name === name))
    .filter((t) => t !== undefined);
  if (preset && !bestPresets.some((t) => t.name === preset.name)) bestPresets.push(preset);

  if (viewMode === "view") {
    const body = selected?.body ?? brandBody(mode, kit);
    return (
      <ToolViewShell title="Brand Kit"
        subtitle={selected?.summary ?? (mode === "kit" ? "Your brand kit" : mode === "none" ? "No brand" : `${mode.slice(9)} preset`)}
        onEdit={() => { setEditingId(selected?.id ?? null); setViewMode("edit"); }}
        onCreateNew={createNew}
        onDownload={() => { void downloadA4Pdf("brand-kit.pdf", "Brand Kit", body); onNotice("Brand kit A4 PDF downloaded."); }}
        onShare={() => { void shareOrCopy("Brand Kit", body, onNotice); }}
        versionsBar={versions.length ? (
          <VersionChips title="Brand Kit" versions={versions} selectedId={selected?.id ?? null}
            planName={planName} onSelect={selectVersion} onDelete={deleteVersion} />
        ) : undefined}>
        {previewCard}
        <div className="mt-3 flex flex-wrap gap-2" aria-label="Brand colours">
          {([["Primary", preview.primary], ["Secondary", preview.secondary]] as const).map(([name, hex]) => (
            <span key={name} className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] px-3 py-1.5 text-xs font-extrabold">
              <span className="h-4 w-4 rounded-full border border-black/15" style={{ background: hex }} aria-hidden />
              {name} <span className="font-mono2 uppercase">{hex}</span>
            </span>
          ))}
          <span className="inline-flex items-center rounded-full border border-[var(--border)] px-3 py-1.5 text-xs font-extrabold" style={{ fontFamily: preview.font }}>
            {brandFontLabel(preview.font)} font
          </span>
        </div>
        <p className="mt-3 text-sm font-semibold text-[var(--dim)]">
          {mode === "none"
            ? "No brand applied to exports."
            : "Applied to your exports."}
          {!isPro && <> Preset palettes free · custom kit <CrownBadge /></>}
        </p>
      </ToolViewShell>
    );
  }

  return (
    <div>
      <p className="text-xs font-extrabold uppercase tracking-wide text-[var(--dim)]">
        Templates <span className="font-semibold normal-case tracking-normal">· three best, free · preview updates live</span>
      </p>
      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="Brand templates">
        {bestPresets.map((t) => {
          const active = mode === `template:${t.name}` && previewSource === "preset";
          return (
            <button key={t.name} type="button" onClick={() => applyMode(`template:${t.name}`)}
              aria-pressed={active} aria-label={`Brand template ${t.name}`}
              className="tool-tpl-chip relative overflow-hidden rounded-2xl border p-3 text-left"
              style={{
                background: t.primary, color: readableOn(t.primary),
                borderColor: active ? "var(--accent)" : "rgba(0,0,0,.12)",
                boxShadow: active ? "0 0 0 2px var(--accent)" : undefined,
                fontFamily: t.font, minHeight: 84,
              }}>
              <span aria-hidden className="absolute inset-x-0 top-0 h-1.5" style={{ background: t.secondary }} />
              <span className="flex items-start justify-between gap-1">
                <span className="text-lg leading-none" aria-hidden>Aa</span>
                {active && <Check size={15} aria-hidden />}
              </span>
              <span className="mt-2 block text-sm font-extrabold leading-tight">{t.name}</span>
              <span className="mt-0.5 block text-[11px] font-bold opacity-80">{brandFontLabel(t.font)}</span>
            </button>
          );
        })}
        <button type="button"
          onClick={() => {
            setPreviewSource("custom");
            document.getElementById("brand-kit-custom")?.scrollIntoView({ behavior: "smooth", block: "start" });
          }}
          aria-pressed={previewSource === "custom"}
          aria-label="Custom brand kit — membership"
          className="tool-tpl-chip relative overflow-hidden rounded-2xl border border-dashed p-3 text-left"
          style={{
            borderColor: "var(--gold)", background: "var(--surface)", minHeight: 84,
            boxShadow: previewSource === "custom" ? "0 0 0 2px var(--gold)" : undefined,
          }}>
          <span className="flex items-start justify-between gap-1">
            <Palette size={20} style={{ color: "var(--gold)" }} aria-hidden />
            <Crown size={16} style={{ color: "var(--gold)" }} aria-hidden />
          </span>
          <span className="mt-2 block text-sm font-extrabold leading-tight">Custom</span>
          <span className="mt-0.5 block text-[11px] font-bold text-[var(--dim)]">Your colours + font</span>
        </button>
      </div>
      <button type="button" onClick={() => applyMode("none")} aria-pressed={mode === "none"}
        className="mt-2 rounded-full border px-3 py-1.5 text-xs font-extrabold"
        style={mode === "none"
          ? { borderColor: "var(--accent)", color: "var(--accent)", background: "var(--accent-soft)" }
          : { borderColor: "var(--border)", color: "var(--dim)" }}>
        No brand
      </button>

      <div id="brand-kit-custom" className="mt-6 flex scroll-mt-24 flex-wrap items-center gap-2">
        <p className="flex items-center gap-2 text-sm font-extrabold">
          <Crown size={16} style={{ color: "var(--gold)" }} aria-hidden /> Custom brand kit
        </p>
        {!isPro && <CrownBadge />}
        {hasSaved && isPro && mode !== "kit" && (
          <button type="button" onClick={() => applyMode("kit")} className={`${btnGhost} ml-auto`}>
            Apply saved kit
          </button>
        )}
        {mode === "kit" && isPro && (
          <span className="ml-auto inline-flex items-center gap-1 text-xs font-extrabold" style={{ color: "var(--green)" }}>
            <Check size={13} /> Applied everywhere
          </span>
        )}
      </div>

      <fieldset>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Brand name">
            <input aria-label="Brand name" className={inputCls} value={kit.name}
              onChange={(e) => editKit({ name: e.target.value })} placeholder="Café Aroma" />
          </Field>
          <Field label="Handle — chamberofcreators.in/@">
            <input aria-label="Brand handle" className={`${inputCls} font-mono2`} value={kit.handle}
              onChange={(e) => editKit({ handle: e.target.value.replace(/[^a-z0-9._]/gi, "") })}
              placeholder="cafearoma" />
          </Field>
          <Field label="Primary colour — palette / dropper">
            <ColourField label="Primary colour" value={kit.primary} onNotice={onNotice}
              open={openColour === "primary"}
              onOpenChange={(o) => setOpenColour(o ? "primary" : null)}
              onChange={(hex) => editKit({ primary: hex })} />
          </Field>
          <Field label="Secondary colour — palette / dropper">
            <ColourField label="Secondary colour" value={kit.secondary} onNotice={onNotice}
              open={openColour === "secondary"}
              onOpenChange={(o) => setOpenColour(o ? "secondary" : null)}
              onChange={(hex) => editKit({ secondary: hex })} />
          </Field>
          <div className="sm:col-span-2">
            <FontPicker value={kit.font} label="Brand font"
              onChange={(font) => editKit({ font })} />
          </div>
          <div>
            <span className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--dim)]">
              Logo — SVG / PNG / JPG
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => logoRef.current?.click()}
                aria-label={kit.logo ? "Change brand logo" : "Upload brand logo"}
                className="flex min-h-16 flex-1 items-center justify-center gap-2 rounded-2xl border border-dashed px-4 py-3 text-sm font-extrabold"
                style={{ borderColor: "var(--border)", color: "var(--accent)" }}>
                <Upload size={16} aria-hidden />
                {kit.logo ? "Change logo" : "Upload logo"}
                <span className="text-xs font-semibold text-[var(--dim)]">SVG · PNG · JPG</span>
              </button>
              {kit.logo && (
                <>
                  <span className="flex h-16 w-20 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-2">
                    <img src={kit.logo} alt="Your brand logo" className="max-h-full max-w-full object-contain" />
                  </span>
                  <button type="button" aria-label="Remove logo" onClick={() => editKit({ logo: "" })}
                    className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border)]"
                    style={{ color: "var(--rose)" }}><Trash2 size={15} /></button>
                </>
              )}
            </div>
            <input ref={logoRef} type="file" accept=".svg,.png,.jpg,.jpeg,image/svg+xml,image/png,image/jpeg"
              className="hidden" aria-label="Upload brand logo"
              onChange={(e) => { onLogo(e.target.files?.[0]); e.target.value = ""; }} />
          </div>
        </div>
      </fieldset>

      <ProOptions hint="how your brand shows">
        <Field label="Tagline">
          <input aria-label="Brand tagline" className={inputCls} value={kit.tagline ?? ""}
            onChange={(e) => editKit({ tagline: e.target.value })} placeholder="e.g. Fresh bakes, every morning" />
        </Field>
        <Field label="Logo shape">
          <select aria-label="Logo shape" className={inputCls} value={kit.logoShape ?? "rounded"}
            onChange={(e) => editKit({ logoShape: e.target.value as BrandKit["logoShape"] })}>
            <option value="rounded">Rounded</option>
            <option value="circle">Circle</option>
            <option value="square">Square</option>
          </select>
        </Field>
        <ProToggle label="Show Chamber handle" hint="chamberofcreators.in/@you"
          checked={kit.showHandle ?? true} onChange={(v) => editKit({ showHandle: v })} />
        <ProToggle label="Show colour codes" hint="Hex chips on the preview"
          checked={kit.showHex ?? true} onChange={(v) => editKit({ showHex: v })} />
      </ProOptions>

      {/* Preview after the editor — normal flow, never sticky, so it
          can never cover the fields above it while scrolling. */}
      <div className="mt-6">
        <ToolSectionLabel hint="· live">Preview</ToolSectionLabel>
        <div className="mt-2">{previewCard}</div>
      </div>

      {!isPro && previewSource === "custom" && (
        <p className="mt-4 text-sm font-semibold text-[var(--dim)]">
          <Lock size={14} className="mr-1 inline" />
          Try any colour + font free — saving your custom logo, colours & font is membership. Free keeps the three templates above — pick one, then save.
        </p>
      )}
      <SaveBar
        label={editingId ? "Save changes"
          : previewSource === "preset" && preset ? `Save ${preset.name} preset`
          : mode === "none" && previewSource !== "custom" ? "Save — no brand"
          : isPro ? "Save & apply everywhere" : "Save custom"}
        onSave={save}
        onBackToSaved={versions.length || mode !== "none" ? () => setViewMode("view") : undefined}
        hint={`Saved ${versions.length}/${versionCapForPlan(planName)} Brand Kit versions`} />
    </div>
  );
}

