import type { ReactNode } from "react";
import { ChevronRight, type LucideIcon } from "lucide-react";

/* Shared standard-app building blocks: animated toggle, usage meter,
   settings row, section card, success check. One icon language (Lucide,
   consistent stroke) everywhere. */

export function Toggle({ checked, onChange, label, disabled = false }: {
  checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean;
}) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label}
      disabled={disabled} onClick={() => onChange(!checked)}
      className="relative h-7 w-12 shrink-0 rounded-full disabled:opacity-50"
      style={{
        background: checked ? "var(--green)" : "var(--surface2)",
        border: "1px solid var(--border)",
        transition: "background-color .25s ease",
      }}>
      <span aria-hidden className="absolute top-1/2 h-5 w-5 rounded-full bg-white shadow"
        style={{
          left: 3,
          transform: `translateY(-50%) translateX(${checked ? 20 : 0}px)`,
          transition: "transform .28s cubic-bezier(.22,1,.36,1)",
        }} />
    </button>
  );
}

export function UsageMeter({ label, used, limit, hint, warnAt = 0.8 }: {
  label: string; used: number; limit: number; hint?: string; warnAt?: number;
}) {
  const pct = limit > 0 ? Math.min(100, (used / limit) * 100) : 0;
  const warn = limit > 0 && used / limit >= warnAt;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="font-semibold text-[var(--dim)]">{label}</span>
        <span className="font-mono2 font-bold" style={warn ? { color: "var(--rose)" } : undefined}>
          {used} / {limit}
        </span>
      </div>
      <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-[var(--surface2)]" role="progressbar"
        aria-valuenow={used} aria-valuemin={0} aria-valuemax={limit} aria-label={label}>
        <div className="meter-fill h-full rounded-full"
          style={{ width: `${pct}%`, background: warn ? "var(--rose)" : "var(--green)" }} />
      </div>
      {hint && <p className="mt-1 text-xs text-[var(--dim)]">{hint}</p>}
    </div>
  );
}

/** The one red for everything pending: DP dot, checklist rows and the
 *  outline on the exact field that still needs filling. */
export const PENDING_RED = "#dc2626";
export const pendingOutline = {
  borderColor: PENDING_RED,
  boxShadow: `0 0 0 1px ${PENDING_RED}`,
} as const;

/** Small red dot marking a pending profile item — same dot on the
 *  profile DP and beside the unfinished item inside Profile. */
export function PendingDot({ label = "Pending" }: { label?: string }) {
  return (
    <span role="img" aria-label={label} title={label}
      className="inline-block h-2 w-2 shrink-0 rounded-full"
      style={{ background: PENDING_RED }} />
  );
}

/** Short red error line under a pending field, e.g. "UPI missing". */
export function PendingError({ children }: { children: ReactNode }) {
  return (
    <span className="mt-1 flex items-center gap-1.5 text-[13px] font-bold" style={{ color: PENDING_RED }}>
      <PendingDot />{children}
    </span>
  );
}

export function SettingsRow({ icon: Icon, title, sub, onClick, danger = false, right, pending = false }: {
  icon: LucideIcon; title: string; sub?: string; onClick?: () => void;
  danger?: boolean; right?: ReactNode; pending?: boolean;
}) {
  const inner = (
    <>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
        style={danger
          ? { background: "var(--surface2)", color: "var(--rose)" }
          : { background: "var(--accent-soft)", color: "var(--accent)" }}>
        <Icon size={19} strokeWidth={2.1} />
      </span>
      <span className="min-w-0 flex-1 text-left">
        <span className="flex items-center gap-1.5 text-sm font-bold leading-snug"
          style={danger ? { color: "var(--rose)" } : undefined}>
          {title}{pending && <PendingDot label={`${title} — pending`} />}
        </span>
        {sub && <span className="mt-0.5 block text-[13px] leading-snug text-[var(--dim)]">{sub}</span>}
      </span>
      {right ?? (onClick ? <ChevronRight size={18} className="shrink-0 text-[var(--dim)]" /> : null)}
    </>
  );
  const cls = "flex w-full items-center gap-3 px-4 py-3 text-left";
  return onClick
    ? <button type="button" onClick={onClick} className={`${cls} row-press`}>{inner}</button>
    : <div className={cls}>{inner}</div>;
}

export function SectionCard({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="rise overflow-hidden rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)]">
      {title && (
        <h3 className="px-4 pb-1 pt-4 text-xs font-extrabold uppercase tracking-[0.14em] text-[var(--dim)]">
          {title}
        </h3>
      )}
      <div className="divide-y divide-[var(--border)]">{children}</div>
    </section>
  );
}

export function ToggleRow({ icon, title, sub, checked, onChange }: {
  icon: LucideIcon; title: string; sub: string;
  checked: boolean; onChange: (v: boolean) => void;
}) {
  return (
    <SettingsRow icon={icon} title={title} sub={sub}
      right={<Toggle checked={checked} onChange={onChange} label={title} />} />
  );
}

/** Animated success tick (stroke draw) for sign-up / payment moments. */
export function SuccessCheck({ size = 72 }: { size?: number }) {
  return (
    <span className="pop mx-auto flex items-center justify-center rounded-full"
      style={{ width: size, height: size, background: "var(--green-soft)" }}>
      <svg width={size * 0.55} height={size * 0.55} viewBox="0 0 24 24" fill="none" aria-hidden>
        <path className="check-draw" d="M4 12.5l5 5L20 6.5" stroke="var(--green)"
          strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}
