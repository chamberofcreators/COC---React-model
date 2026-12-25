import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { BadgeCheck, Car, Clock3, Crown, Handshake, Lock, Mail, MapPin, Megaphone, MessageCircle, Phone, ShieldCheck, X } from "lucide-react";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { AvailabilityPill, CollabPill, FeaturedBadge, IgStatusBadge, PortfolioTile, Stars, isFeaturedBrand, isFeaturedCreator } from "./cards";
import { BrandLogo, CategoryArt, PersonAvatar, ScoreRing } from "./visuals";
import {
  BLR_AREAS, CATEGORIES, STATES, citiesForState, compact, CRAFT_NAMES, GENDER_OPTIONS, inr,
  isSocialCraft, LANGUAGES, shownGender,
  type Business, type Creator, type Gender,
} from "./lib";
import { PaymentChoice } from "./improve";
import { PendingDot, PendingError, pendingOutline } from "./ui";
import { IgBadge } from "./instagram";

const FIELDS = actionFields<typeof Actions>();

/* Background scroll lock shared by every modal/sheet/drawer: the page
   behind never scrolls while an overlay is open (nested-safe). */
let lockCount = 0;
export function useScrollLock() {
  useEffect(() => {
    lockCount += 1;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    return () => {
      lockCount -= 1;
      /* Always clear fully when the last overlay closes — restoring a
         captured "hidden" from a nested overlay left the page stuck. */
      if (lockCount <= 0) {
        lockCount = 0;
        document.body.style.overflow = "";
        document.documentElement.style.overflow = "";
      }
    };
  }, []);
}

/* Open-sheet stack: Escape closes only the topmost sheet, so a profile
   preview over a post (or a full profile over that) unwinds one layer
   at a time instead of closing everything at once. */
const sheetStack: symbol[] = [];

export function Sheet({ title, onClose, children, wide = false, split = false, footer }: {
  title: string; onClose: () => void; children: ReactNode; wide?: boolean;
  /* Split: extra-wide sheet, edge-to-edge body (auth visual + form). */
  split?: boolean;
  footer?: ReactNode;
}) {
  useScrollLock();
  const sheetId = useRef(Symbol("sheet"));
  useEffect(() => {
    const id = sheetId.current;
    sheetStack.push(id);
    return () => {
      const i = sheetStack.indexOf(id);
      if (i >= 0) sheetStack.splice(i, 1);
    };
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && sheetStack[sheetStack.length - 1] === sheetId.current) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  /* Portal: transformed ancestors (.view-enter) would trap fixed positioning. */
  return createPortal(
    <div className="backdrop-enter fixed inset-0 z-50 flex items-end justify-center bg-[#111111]/65 backdrop-blur-md sm:items-center sm:p-6"
      role="dialog" aria-modal="true" aria-label={title}
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`sheet-enter flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-t-[2rem] border border-[var(--border)] bg-[var(--bg)] shadow-2xl sm:max-h-[88dvh] sm:rounded-[2rem] ${split ? "max-w-lg lg:max-w-4xl" : wide ? "max-w-lg sm:max-w-2xl" : "max-w-lg sm:max-w-[560px]"}`}>
        <div className="shrink-0 px-5 pt-4 sm:px-7 sm:pt-6">
          <div className="sheet-handle sm:hidden" aria-hidden />
          <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] pb-3.5">
            <h2 className="min-w-0 truncate font-display text-lg font-bold text-[var(--text)]">{title}</h2>
            <button type="button" onClick={onClose} aria-label="Close"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--surface2)] text-[var(--text)]">
              <X size={18} />
            </button>
          </div>
        </div>
        <div className={`min-h-0 flex-1 overflow-y-auto overscroll-contain ${split ? "" : "px-5 py-4 sm:px-7 sm:py-5"}`}>
          {children}
        </div>
        {footer && (
          <div className="shrink-0 border-t border-[var(--border)] bg-[var(--bg)] px-5 py-3.5 pb-safe sm:px-7">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

const inputCls = "w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm text-[var(--text)]";
const labelCls = "mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--dim)]";

export function Field({ label, children, pending = false, error }: {
  label: string; children: ReactNode;
  /** Pending: red dot beside the label + short error line under the field. */
  pending?: boolean; error?: string;
}) {
  return (
    <label className="block">
      <span className={`${labelCls} flex items-center gap-1.5`}>
        {label}{pending && <PendingDot label={`${label} — pending`} />}
      </span>
      {children}
      {pending && error && <PendingError>{error}</PendingError>}
    </label>
  );
}

export function Select({ label, value, onChange, options, allLabel, pending = false, error, id }: {
  label: string; value: string; onChange: (v: string) => void;
  options: string[]; allLabel?: string;
  pending?: boolean; error?: string; id?: string;
}) {
  return (
    <Field label={label} pending={pending} error={error}>
      <select id={id} aria-label={label} aria-invalid={pending || undefined}
        className={inputCls} style={pending ? pendingOutline : undefined}
        value={value} onChange={(e) => onChange(e.target.value)}>
        {allLabel && <option value="">{allLabel}</option>}
        {options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    </Field>
  );
}

/** Optional gender selection with a visibility choice. Used in sign-up and
 *  Profile for both creators and the brand contact person. */
export function GenderPicker({ role, value, onChange, show, onShowChange, savedPrivate = false }: {
  role: "CR" | "BR";
  value: Gender | null; onChange: (g: Gender | null) => void;
  show: boolean; onShowChange: (show: boolean) => void;
  /** A selection is saved but kept private — its value is never sent to the client. */
  savedPrivate?: boolean;
}) {
  const neverShown = value === "prefer-not-to-say";
  return (
    <fieldset className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5">
      <legend className="px-1 text-xs font-bold uppercase tracking-wide text-[var(--dim)]">
        {role === "CR" ? "Gender (optional)" : "Your gender — contact person (optional)"}
      </legend>
      <p className="-mt-0.5 text-[13px] leading-relaxed text-[var(--dim)]">
        {role === "CR"
          ? "For casting-specific gigs. Optional."
          : "Optional. Doesn’t affect hiring."}
      </p>
      {savedPrivate && !value && (
        <p className="mt-2 rounded-xl bg-[var(--surface2)] px-3 py-2 text-[13px] font-semibold text-[var(--dim)]">
          <Lock size={13} className="mr-1 inline" />Saved privately.
        </p>
      )}
      <div className="mt-2.5 grid grid-cols-2 gap-2" role="group" aria-label="Select gender">
        {GENDER_OPTIONS.map((o) => (
          <button key={o.value} type="button" aria-pressed={value === o.value}
            onClick={() => onChange(value === o.value ? null : o.value)}
            className="rounded-xl border px-3 py-2.5 text-sm font-bold"
            style={value === o.value
              ? { background: "var(--accent-soft)", color: "var(--accent)", borderColor: "var(--accent)" }
              : { borderColor: "var(--border)", color: "var(--text)" }}>
            {value === o.value ? "✓ " : ""}{o.label}
          </button>
        ))}
      </div>
      {value && (
        <button type="button" onClick={() => onChange(null)}
          className="mt-1.5 text-xs font-bold text-[var(--dim)] underline underline-offset-2">
          Clear selection
        </button>
      )}
      <label className={`mt-2.5 flex items-start gap-2.5 text-sm font-semibold ${!value || neverShown ? "opacity-60" : "cursor-pointer"}`}>
        <input type="checkbox" checked={show && !neverShown} disabled={!value || neverShown}
          onChange={(e) => onShowChange(e.target.checked)}
          className="mt-0.5 h-5 w-5 shrink-0"
          aria-label={role === "CR" ? "Show my gender on my profile and C-Card" : "Show my gender on my Brand Card"} />
        <span>
          {role === "CR" ? "Show on my profile & C-Card" : "Show on my Brand Card"}
          <span className="block text-[13px] font-medium text-[var(--dim)]">
            {!value
              ? "Nothing shown yet."
              : neverShown
                ? "“Prefer not to say” is never shown to anyone."
                : show
                  ? role === "CR"
                    ? "Visible for casting search."
                    : "Creators can see it on your Brand Card."
                  : "Private. Not in gender search."}
          </span>
        </span>
      </label>
    </fieldset>
  );
}

/** Contact option on every profile. Phone and email stay masked until a
 *  deal with this person is confirmed (accepted); only then does the
 *  server send the full details and the call/WhatsApp/email actions open. */
export function ContactSection({ name, contact, ctaLabel, onCta }: {
  name: string;
  contact: Creator["contact"];
  ctaLabel: string;
  onCta: () => void;
}) {
  const [explained, setExplained] = useState(false);
  const first = name.split(" ")[0] ?? name;
  const rowCls = "flex items-center gap-2.5 text-sm";
  if (contact.unlocked && contact.phone && contact.email) {
    const digits = contact.phone.replace(/\D/g, "");
    return (
      <section aria-label={`Contact ${name}`} className="mt-4 rounded-xl border p-3.5"
        style={{ borderColor: "var(--green)", background: "var(--green-soft)" }}>
        <h4 className="flex items-center gap-1.5 font-display text-sm font-bold text-[var(--text)]">
          <Phone size={15} style={{ color: "var(--green)" }} /> Contact {first}
          <span className="ml-auto inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-extrabold"
            style={{ background: "var(--surface)", color: "var(--green)" }}>
            <BadgeCheck size={12} /> Deal confirmed — contact unlocked
          </span>
        </h4>
        <div className="mt-2.5 space-y-1.5">
          <p className={rowCls}><Phone size={14} className="shrink-0 text-[var(--dim)]" />
            <span className="font-mono2 font-bold text-[var(--text)]">{contact.phone}</span></p>
          <p className={rowCls}><Mail size={14} className="shrink-0 text-[var(--dim)]" />
            <span className="font-mono2 min-w-0 truncate font-bold text-[var(--text)]">{contact.email}</span></p>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2">
          <a href={`tel:+${digits}`} aria-label={`Call ${name}`}
            className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-2 text-sm font-extrabold"
            style={{ background: "var(--green)", color: "#fff" }}>
            <Phone size={15} /> Call
          </a>
          <a href={`https://wa.me/${digits}`} target="_blank" rel="noreferrer"
            aria-label={`WhatsApp ${name}`}
            className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2 text-sm font-extrabold text-[var(--text)]">
            <MessageCircle size={15} /> WhatsApp
          </a>
          <a href={`mailto:${contact.email}`} aria-label={`Email ${name}`}
            className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2 text-sm font-extrabold text-[var(--text)]">
            <Mail size={15} /> Email
          </a>
        </div>
        <p className="mt-2 text-xs font-semibold text-[var(--dim)]">
          Deal confirmed. Demo contact.
        </p>
      </section>
    );
  }
  return (
    <section aria-label={`Contact ${name}`} className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5">
      <h4 className="flex items-center gap-1.5 font-display text-sm font-bold text-[var(--text)]">
        <Phone size={15} style={{ color: "var(--accent)" }} /> Contact {first}
        <span className="ml-auto inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-extrabold"
          style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
          <Lock size={12} /> Masked
        </span>
      </h4>
      <div className="mt-2.5 space-y-1.5" aria-label="Masked phone and email">
        <p className={rowCls}><Phone size={14} className="shrink-0 text-[var(--dim)]" />
          <span className="font-mono2 font-bold tracking-wide text-[var(--text)]">{contact.phoneMasked}</span></p>
        <p className={rowCls}><Mail size={14} className="shrink-0 text-[var(--dim)]" />
          <span className="font-mono2 min-w-0 truncate font-bold tracking-wide text-[var(--text)]">{contact.emailMasked}</span></p>
      </div>
      <p className="mt-2 flex items-start gap-1.5 text-[13px] font-semibold leading-relaxed text-[var(--dim)]">
        <Lock size={13} className="mt-0.5 shrink-0" />
        Visible after deal confirmation.
      </p>
      {explained ? (
        <div className="mt-3">
          <p className="text-sm leading-relaxed text-[var(--text)]">
            Start a deal to unlock contact.
          </p>
          <button type="button" onClick={onCta}
            className="cta-gradient mt-2.5 w-full rounded-xl px-4 py-3 text-sm font-extrabold">
            {ctaLabel}
          </button>
        </div>
      ) : (
        <button type="button" onClick={() => setExplained(true)}
          aria-label={`Contact ${name} — how contact unlocks`}
          className="mt-3 w-full rounded-xl border px-4 py-3 text-sm font-extrabold"
          style={{ borderColor: "var(--accent)", color: "var(--accent)", background: "var(--accent-soft)" }}>
          <Lock size={14} className="mr-1.5 inline" />Contact {first}
        </button>
      )}
    </section>
  );
}

/* Instagram insights: linked profile + linked viewer only. */
export function InsightsBlock({ linked, viewerLinked, onLinkInstagram, rows, note }: {
  linked: boolean; viewerLinked: boolean; onLinkInstagram?: () => void;
  rows: [string, string][]; note: string;
}) {
  if (!linked) {
    return (
      <div className="mt-4 rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] px-4 py-3.5 text-sm font-semibold text-[var(--dim)]">
        Instagram not linked — no insights to show.
      </div>
    );
  }
  if (!viewerLinked) {
    return (
      <div className="relative mt-4 overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
        <div className="locked-blur grid grid-cols-4 gap-2 text-center" aria-hidden>
          {rows.slice(0, 4).map(([v, l]) => (
            <div key={l}><p className="font-display font-extrabold">{v}</p><p className="text-xs">{l}</p></div>
          ))}
        </div>
        <div className="mt-3 text-center">
          <p className="text-sm font-extrabold">Insights locked</p>
          <button type="button" onClick={onLinkInstagram}
            className="cta-gradient mt-2 rounded-full px-5 py-2.5 text-sm font-extrabold">
            Link Instagram to view insights
          </button>
        </div>
      </div>
    );
  }
  return (
    <div className="mt-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
      <p className="flex items-center gap-2 text-sm font-extrabold">
        Instagram insights
        <span className="rounded-full px-2 py-0.5 text-[11px] font-extrabold"
          style={{ background: "var(--gold-soft)", color: "var(--gold)" }}>Demo data</span>
      </p>
      <div className={`mt-3 grid gap-2 text-center ${rows.length <= 2 ? "grid-cols-2" : "grid-cols-4"}`}>
        {rows.map(([v, l]) => (
          <div key={l} className="rounded-xl bg-[var(--surface2)] px-1 py-2.5">
            <p className="font-display text-base font-extrabold">{v}</p>
            <p className="text-[11px] font-semibold text-[var(--dim)]">{l}</p>
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs font-semibold text-[var(--dim)]">{note}</p>
    </div>
  );
}

export function CreatorDetail({ creator, saved, onToggleShortlist, onDeal, onClose, onChat, onMediaKit, onTrust, actionLabel = "Send gig", viewerIgLinked = false, onLinkInstagram }: {
  creator: Creator; saved: boolean;
  onToggleShortlist: () => void; onDeal: () => void; onClose: () => void;
  actionLabel?: string;
  onChat?: () => void; onMediaKit?: () => void; onTrust?: () => void;
  viewerIgLinked?: boolean; onLinkInstagram?: () => void;
}) {
  const social = creator.verifiedKind === "instagram";
  return (
    <Sheet title="Creator profile" onClose={onClose} wide>
      <div className="relative -mx-5 -mt-1 mb-0">
        <CategoryArt category={creator.craft} seed={creator.name} className="h-36 w-full lg:h-48" iconSize={58} />
        <span className="absolute left-5 top-3">{social
          ? <IgBadge handle={creator.handle.replace(/^@/, "")} />
          : <span className="inline-flex items-center gap-1 rounded-full bg-black/50 px-2.5 py-1 text-xs font-extrabold text-white backdrop-blur-sm"><BadgeCheck size={12} /> Portfolio-verified</span>}</span>
        <span className="absolute bottom-3 right-5 rounded-full bg-black/50 px-2.5 py-1 text-xs font-bold text-white backdrop-blur-sm">
          {creator.craft} · {creator.area ? `${creator.area}, ${creator.city}` : creator.city}
        </span>
        <span aria-hidden className="reel-progress"><span /></span>
      </div>
      <div className="mt-3 flex items-start gap-3">
        <span className="-mt-12 shrink-0 rounded-full bg-[var(--bg)] p-1"><PersonAvatar name={creator.name} size={72} gender={creator.showGender ? creator.gender : null} /></span>
        <div className="min-w-0 flex-1">
          <h3 className="flex items-center gap-1.5 font-display text-xl font-bold leading-tight text-[var(--text)]">
            <span className="min-w-0 truncate">{creator.name}</span>
            <IgStatusBadge linked={social} handle={creator.handle} />
            {isFeaturedCreator(creator) && <FeaturedBadge />}
            {social && (onTrust ? (
              <button type="button" onClick={onTrust} aria-label="Verified. Tap to see what verification means"
                className="inline-flex shrink-0 items-center rounded-full p-0.5">
                <BadgeCheck size={19} style={{ color: "var(--accent)" }} />
              </button>
            ) : (
              <BadgeCheck size={19} style={{ color: "var(--accent)" }} aria-label="Verified" />
            ))}
          </h3>
          <p className="text-sm text-[var(--dim)]">{creator.handle} · <span className="font-mono2">{creator.chamberId}</span></p>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-[var(--dim)]">
            <span className="inline-flex items-center gap-0.5"><MapPin size={13} />{creator.area ? `${creator.area}, ${creator.city}` : creator.city}</span>
            <span className="font-bold text-[var(--text)]">{creator.craft}</span><span>·</span><span>{creator.language}</span>
            {shownGender(creator.gender, creator.showGender) && (
              <><span>·</span><span>{shownGender(creator.gender, creator.showGender)}</span></>
            )}
          </p>
        </div>
        <ScoreRing score={creator.organicScore} size={72} locked={social && !viewerIgLinked} />
      </div>

      <p className="mt-3 text-sm leading-relaxed text-[var(--text)]">{creator.bio}</p>
      {creator.services.length > 0 && (
        <p className="mt-2 flex flex-wrap gap-1.5" aria-label={`Services: ${creator.services.join(", ")}`}>
          {creator.services.map((s) => (
            <span key={s} className="rounded-full px-2.5 py-1 text-xs font-bold"
              style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>{s}</span>
          ))}
        </p>
      )}
      {creator.tools && (
        <p className="mt-2 text-sm text-[var(--dim)]"><strong className="text-[var(--text)]">Tools & gear:</strong> {creator.tools}</p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <AvailabilityPill creator={creator} />
        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface2)] px-2 py-0.5 text-xs font-semibold text-[var(--dim)]">
          <Car size={13} /> Travels up to {creator.travelKm} km
        </span>
        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface2)] px-2 py-0.5 text-xs font-semibold text-[var(--dim)]">
          <Clock3 size={13} /> Replies in ~{creator.responseHrs}h
        </span>
      </div>

      {/* One insights section: locked/masked for unverified viewers,
          shown once for verified viewers. No duplicate block below. */}
      <div className="mt-4 grid grid-cols-4 gap-2 text-center">
        {(social ? [
          [compact(creator.followers), "Followers"],
          [compact(creator.reach7d), "7-day reach"],
          [`${creator.engagement}%`, "Engagement"],
          [String(creator.organicScore), "Organic Score"],
        ] : [
          [String(creator.collabs), "Gigs done"],
          [`${creator.rating.toFixed(1)}★`, "Avg. rating"],
          [`~${creator.responseHrs}h`, "Responds in"],
          [String(creator.organicScore), "Chamber Score"],
        ]).map(([v, l]) => (
          <div key={l} className="rounded-xl bg-[var(--surface)] px-1 py-2.5 border border-[var(--border)]">
            <p className={`font-display text-base font-bold text-[var(--text)] ${social && !viewerIgLinked ? "locked-blur" : ""}`}
              aria-hidden={social && !viewerIgLinked || undefined}>
              {social && !viewerIgLinked ? "•••" : v}
            </p>
            <p className="text-xs text-[var(--dim)]">{l}</p>
          </div>
        ))}
      </div>
      {social && !viewerIgLinked && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <p className="text-xs font-bold text-[var(--dim)]">
            <Lock size={12} className="mr-1 inline" />Instagram insights locked — visible to verified members only.
          </p>
          <button type="button" onClick={onLinkInstagram}
            className="cta-gradient rounded-full px-4 py-2 text-xs font-extrabold">
            Link Instagram to view insights
          </button>
        </div>
      )}
      <p className="mt-1.5 text-xs text-[var(--dim)]">
        {social
          ? viewerIgLinked
            ? "Verified Instagram insights (simulated in this demo)."
            : ""
          : "Portfolio-verified. Instagram optional."}
        {onTrust && (
          <button type="button" onClick={onTrust}
            className="ml-1.5 font-bold underline underline-offset-2" style={{ color: "var(--accent)" }}>
            How scoring works
          </button>
        )}
      </p>

      <h4 className="mb-2 mt-5 font-display text-sm font-bold text-[var(--text)]">
        {social ? "Best work" : "Portfolio samples"}
      </h4>
      <div className="grid grid-cols-3 gap-2">
        {creator.portfolio.map((p, i) => (
          <PortfolioTile key={p.title} title={p.title} views={p.views} category={creator.craft}
            seed={creator.name + i} kind={isSocialCraft(creator.craft) ? "reel" : "sample"} />
        ))}
      </div>

      {social && viewerIgLinked && (
        <InsightsBlock linked viewerLinked onLinkInstagram={onLinkInstagram}
          rows={[
            [compact(Math.round(creator.reach7d * 3.6)), "Reach 28d"],
            [compact(Math.max(...creator.portfolio.map((x) => x.views), 0)), "Top content"],
          ]}
          note="More verified Instagram insights (demo)." />
      )}
      {social && viewerIgLinked && (<>
      <h4 className="mb-2 mt-5 font-display text-sm font-bold text-[var(--text)]">Audience truth</h4>
      <div className="space-y-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5">
        {[
          [`${creator.audienceCityPct}% in ${creator.audienceCity}`, creator.audienceCityPct],
          [`${creator.audienceLangPct}% ${creator.language}`, creator.audienceLangPct],
        ].map(([label, pct]) => (
          <div key={String(label)}>
            <p className="mb-1 text-sm text-[var(--text)]">{label}</p>
            <div className="h-2.5 overflow-hidden rounded-full bg-[var(--surface2)]">
              <div className="bar-animated h-full rounded-full" style={{ width: `${pct}%`, background: "linear-gradient(90deg, var(--accent), var(--gold))" }} />
            </div>
          </div>
        ))}
        <p className="text-sm text-[var(--dim)]">Age split: <span className="font-semibold text-[var(--text)]">{creator.ageSplit}</span></p>
      </div>
      </>)}

      <h4 className="mb-2 mt-5 font-display text-sm font-bold text-[var(--text)]">Rate card & trust</h4>
      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5">
        {(creator.serviceRates.length ? creator.serviceRates : [
          { label: "Reel", price: creator.reelPrice, unit: "reel" },
          { label: "Story", price: creator.storyPrice, unit: "story" },
        ]).map((r, i) => (
          <div key={r.label} className={`flex items-center justify-between text-sm ${i ? "mt-1.5" : ""}`}>
            <span className="text-[var(--dim)]">{r.label} <span className="text-xs">· per {r.unit}</span></span>
            <span className="font-mono2 font-bold text-[var(--text)]">{inr(r.price)}</span>
          </div>
        ))}
        <div className="mt-1.5 flex items-center justify-between text-sm">
          <span className="inline-flex items-center gap-1 text-[var(--dim)]"><Handshake size={14} /> Collab preference</span>
          <CollabPill pref={creator.collabPref} />
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[var(--border)] pt-3 text-sm text-[var(--dim)]">
          <Stars rating={creator.rating} />
          <span>{creator.collabs} gigs completed</span>
          <span className="inline-flex items-center gap-1"><ShieldCheck size={14} style={{ color: "var(--green)" }} /> {social ? "Instagram linked · demo profile" : "Portfolio shown · demo profile"}</span>
        </div>
      </div>

      <div className="mt-4 rounded-xl p-3.5" style={{ background: "var(--accent-soft)" }}>
        <p className="text-xs font-extrabold uppercase tracking-wide" style={{ color: "var(--accent)" }}>Recent review</p>
        <p className="mt-1 text-sm leading-relaxed text-[var(--text)]">
          {social
            ? (creator.collabs > 20
              ? `"Posted by 7pm. Enquiries doubled." — ${creator.city} brand`
              : `"Same-day post. Clear rate, local audience." — ${creator.city} brand`)
            : `"On time. Clear rates. Booking again." — ${creator.area || creator.city} client`}
        </p>
      </div>

      <ContactSection name={creator.name} contact={creator.contact}
        ctaLabel={actionLabel} onCta={onDeal} />

      {(onChat || onMediaKit) && (
        <div className="mt-4 grid grid-cols-2 gap-2">
          {onChat && (
            <button type="button" onClick={onChat}
              className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm font-bold">
              Chat
            </button>
          )}
          {onMediaKit && (
            <button type="button" onClick={onMediaKit}
              className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm font-bold">
              Share kit
            </button>
          )}
        </div>
      )}
      <div className="mt-4 flex gap-2 pb-2">
        <button type="button" onClick={onToggleShortlist} aria-pressed={saved}
          className="flex-1 rounded-xl border px-3 py-2.5 text-sm font-bold"
          style={saved
            ? { background: "var(--accent-soft)", color: "var(--accent)", borderColor: "var(--accent)" }
            : { borderColor: "var(--border)", color: "var(--text)" }}>
          {saved ? "Saved ✓" : "Save"}
        </button>
        <button type="button" onClick={onDeal}
          className="flex-1 rounded-xl px-3 py-2.5 text-sm font-bold"
          style={{ background: "var(--accent)", color: "var(--on-accent)" }}>
          {actionLabel}
        </button>
      </div>
    </Sheet>
  );
}

/** Brand profile view — same masked-contact rule as creators. */
export function BusinessDetail({ business, interested, onShare, onClose, onTrust, actionLabel, viewerIgLinked = false, onLinkInstagram }: {
  business: Business; interested: boolean;
  onShare: () => void; onClose: () => void; onTrust?: () => void;
  actionLabel?: string; viewerIgLinked?: boolean; onLinkInstagram?: () => void;
}) {
  return (
    <Sheet title="Brand profile" onClose={onClose} wide>
      <div className="relative -mx-5 -mt-1 mb-0">
        <CategoryArt category={business.category} seed={business.name} className="h-36 w-full lg:h-44" iconSize={54} />
        <span aria-hidden className="awning absolute inset-x-0 top-0 h-4 opacity-90" />
        <span className="absolute bottom-3 right-5 rounded-full bg-black/50 px-2.5 py-1 text-xs font-bold text-white backdrop-blur-sm">
          {business.category} · {business.area ? `${business.area}, ${business.city}` : business.city}
        </span>
      </div>
      <div className="mt-3 flex items-start gap-3">
        <span className="-mt-12 shrink-0 rounded-[24px] bg-[var(--bg)] p-1">
          <BrandLogo name={business.name} category={business.category} size={72} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="flex items-center gap-1.5 font-display text-xl font-bold leading-tight text-[var(--text)]">
            {business.name}
            <IgStatusBadge linked={business.igLinked} />
            {isFeaturedBrand(business) && <FeaturedBadge />}
            {business.igLinked && (onTrust ? (
              <button type="button" onClick={onTrust} aria-label="Verified brand. Tap to see what verification means"
                className="inline-flex shrink-0 items-center rounded-full p-0.5">
                <BadgeCheck size={19} style={{ color: "var(--accent)" }} />
              </button>
            ) : (
              <BadgeCheck size={19} style={{ color: "var(--accent)" }} aria-label="Verified brand" />
            ))}
          </h3>
          <p className="text-sm text-[var(--dim)]"><span className="font-mono2">{business.chamberId}</span></p>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-[var(--dim)]">
            <span className="inline-flex items-center gap-0.5"><MapPin size={13} />{business.area ? `${business.area}, ${business.city}` : business.city}</span>
            <span className="font-bold text-[var(--text)]">{business.category}</span><span>·</span><span>{business.language}</span>
          </p>
        </div>
      </div>

      <p className="mt-3 text-sm leading-relaxed text-[var(--text)]">{business.bio}</p>

      <div className="mt-4 grid grid-cols-3 gap-2 text-center">
        {([
          [String(business.collabs), "Collabs hosted"],
          [`${business.rating.toFixed(1)}★`, "Avg. rating"],
          [`~${business.responseHrs}h`, "Responds in"],
        ] as [string, string][]).map(([v, l]) => (
          <div key={l} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-1 py-2.5">
            <p className="font-display text-base font-bold text-[var(--text)]">{v}</p>
            <p className="text-xs text-[var(--dim)]">{l}</p>
          </div>
        ))}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface2)] px-2.5 py-1 text-xs font-bold text-[var(--dim)]">
          Budget <span className="font-mono2 text-[var(--text)]">{business.budgetRange}</span>
        </span>
        <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold"
          style={{ background: "var(--green-soft)", color: "var(--green)" }}>
          <ShieldCheck size={13} /> Pays on time
        </span>
      </div>

      <InsightsBlock linked={business.igLinked}
        viewerLinked={viewerIgLinked} onLinkInstagram={onLinkInstagram}
        rows={[
          [compact(business.collabs * 4200), "Followers"],
          [compact(business.collabs * 6800), "Reach 7d"],
          [compact(business.collabs * 24000), "Reach 28d"],
          [`${(business.rating * 1.4).toFixed(1)}%`, "Engagement"],
          [String(Math.min(98, Math.round(business.rating * 18))), "Organic Score"],
        ]}
        note="Verified via Instagram (demo)." />
      <ContactSection name={business.name} contact={business.contact}
        ctaLabel={actionLabel ?? "Share C-Card"} onCta={onShare} />

      <div className="mt-4 flex gap-2 pb-2">
        <button type="button" onClick={onShare} aria-pressed={interested}
          className="flex-1 rounded-xl px-3 py-3 text-sm font-extrabold"
          style={interested
            ? { background: "var(--green-soft)", color: "var(--green)" }
            : { background: "var(--accent)", color: "var(--on-accent)" }}>
          {actionLabel ?? (interested ? "C-Card shared ✓" : "Share my C-Card")}
        </button>
      </div>
    </Sheet>
  );
}

export type DealDraft = {
  creatorName: string; creatorActor?: string; businessName: string; title: string; amount: number;
  deadline: string; deliverables: string; usageRights: string;
  revisions: number; paymentDate: string;
  handover?: string; rawFiles?: string;
};

export function DealBuilder({ creator, defaultBusiness, onSubmit, onClose, saving, error }: {
  creator: Creator; defaultBusiness: string;
  onSubmit: (d: DealDraft) => void; onClose: () => void;
  saving: boolean; error: string;
}) {
  const firstRate = creator.serviceRates[0];
  const social = isSocialCraft(creator.craft);
  const businessName = defaultBusiness;
  const [title, setTitle] = useState(social
    ? `Collab reel with ${creator.name.split(" ")[0] ?? creator.name}`
    : `${firstRate?.label ?? creator.craft} with ${creator.name.split(" ")[0] ?? creator.name}`);
  const [amount, setAmount] = useState(firstRate?.price ?? creator.reelPrice);
  const [deadline, setDeadline] = useState("2027-01-10");
  const [deliverables, setDeliverables] = useState(social
    ? "1 reel (30–45s) + 2 stories"
    : `${firstRate?.label ?? creator.craft} — final files as listed in the rate card`);
  const [usageRights, setUsageRights] = useState(social
    ? "Organic repost by brand, 30 days" : "Full brand usage, all media, 12 months");
  const [handover, setHandover] = useState(social ? "Post link shared in the deal tracker" : "Drive folder with final files");
  const [rawFiles, setRawFiles] = useState(social ? "Not included" : "Source/raw files as agreed in chat");
  const [revisions, setRevisions] = useState(social ? 1 : 2);
  const [paymentDate, setPaymentDate] = useState("2027-01-14");
  const [localError, setLocalError] = useState("");

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!businessName.trim() || !title.trim() || !deliverables.trim()) {
      setLocalError("Fill in the business, deal title and deliverables first.");
      return;
    }
    onSubmit({
      creatorName: creator.name, creatorActor: creator.chamberId, businessName: businessName.trim(), title: title.trim(),
      amount, deadline, deliverables: deliverables.trim(), usageRights,
      revisions, paymentDate,
      handover: handover.trim(), rawFiles: rawFiles.trim(),
    });
  };

  return (
    <Sheet title={`Deal · ${creator.name}`} onClose={onClose}>
      <div className="mb-4 flex items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3">
        <PersonAvatar name={creator.name} size={48} gender={creator.showGender ? creator.gender : null} />
        <div className="min-w-0">
          <p className="flex min-w-0 items-center gap-1.5 font-display font-bold text-[var(--text)]"><span className="min-w-0 truncate">{creator.name}</span><IgStatusBadge linked={creator.verifiedKind === "instagram"} handle={creator.handle} size={18} /></p>
          <p className="text-xs text-[var(--dim)]">{creator.area ? `${creator.area}, ${creator.city}` : creator.city} · {creator.craft} · ~{creator.responseHrs}h</p>
        </div>
        <span className="ml-auto shrink-0"><ScoreRing score={creator.organicScore} size={52} /></span>
      </div>
      <p className="mb-4 text-sm text-[var(--dim)]">
        Rate card: <span className="font-mono2 font-bold text-[var(--text)]">{firstRate ? `${inr(firstRate.price)} · ${firstRate.label} per ${firstRate.unit}` : `${inr(creator.reelPrice)}/reel`}</span>
        {" · "}{creator.availability.toLowerCase()}.
      </p>
      <form onSubmit={submit} className="grid grid-cols-2 gap-3">
        <div className="col-span-2"><Field label="Your business (your account)">
          <input {...FIELDS.createDeal.businessName} aria-label="Your business" className={inputCls} value={businessName}
            readOnly placeholder="Your brand name" />
        </Field></div>
        <div className="col-span-2"><Field label="Deal title">
          <input {...FIELDS.createDeal.title} aria-label="Deal title" className={inputCls} value={title}
            onChange={(e) => setTitle(e.target.value)} />
        </Field></div>
        <Field label="Amount (₹)">
          <input {...FIELDS.createDeal.amount} aria-label="Amount in rupees" className={inputCls}
            value={amount} onChange={(e) => setAmount(Number(e.target.value))} />
        </Field>
        <Field label="Revisions included">
          <input {...FIELDS.createDeal.revisions} aria-label="Revisions included" className={inputCls}
            value={revisions} onChange={(e) => setRevisions(Number(e.target.value))} />
        </Field>
        <Field label="Content deadline">
          <input aria-label="Content deadline" type="date" className={inputCls}
            value={deadline} onChange={(e) => setDeadline(e.target.value)} />
        </Field>
        <Field label="Payment date">
          <input aria-label="Payment date" type="date" className={inputCls}
            value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} />
        </Field>
        <div className="col-span-2"><Field label="Deliverables">
          <input {...FIELDS.createDeal.deliverables} aria-label="Deliverables" className={inputCls} value={deliverables}
            onChange={(e) => setDeliverables(e.target.value)} />
        </Field></div>
        <div className="col-span-2">
          <Select label="Usage rights" value={usageRights} onChange={setUsageRights}
            options={["Organic only", "Organic repost by brand, 30 days", "Paid ads usage, 30 days", "Paid ads usage, 90 days",
              "Full brand usage, all media, 12 months", "Full brand usage, all media, forever",
              "Menu + social + delivery apps, 12 months"]} />
        </div>
        <div className="col-span-2"><Field label="File handover">
          <input {...FIELDS.createDeal.handover} aria-label="File handover" className={inputCls} value={handover}
            onChange={(e) => setHandover(e.target.value)} placeholder="e.g. Drive link in 5 days" />
        </Field></div>
        <div className="col-span-2"><Field label="Raw / source files">
          <input {...FIELDS.createDeal.rawFiles} aria-label="Raw or source files" className={inputCls} value={rawFiles}
            onChange={(e) => setRawFiles(e.target.value)} placeholder="e.g. RAW add-on" />
        </Field></div>
        <div className="col-span-2">
          <PaymentChoice amount={amount} />
        </div>
        {(localError || error) && <p role="alert" className="col-span-2 text-sm font-semibold" style={{ color: "var(--rose)" }}>{localError || error}</p>}
        <button type="submit" disabled={saving}
          className="col-span-2 rounded-xl px-4 py-3 text-sm font-bold disabled:opacity-60"
          style={{ background: "var(--accent)", color: "var(--on-accent)" }}>
          {saving ? "Sending brief…" : "Send gig brief & start deal tracker"}
        </button>
      </form>
    </Sheet>
  );
}

export type BriefDraft = {
  businessName: string; title: string; state: string; city: string; category: string;
  language: string; budget: number; deadline: string; slots: number; description: string;
  craft?: string; area?: string;
  featured?: boolean;
};

export function BriefForm({ defaultBusiness, defaultCraft, defaultCategory, defaultTitle, onSubmit, onClose, saving, error, isPro = false, onUpgrade }: {
  defaultBusiness: string; defaultCraft?: string; defaultCategory?: string; defaultTitle?: string;
  onSubmit: (b: BriefDraft) => void; onClose: () => void;
  saving: boolean; error: string; isPro?: boolean; onUpgrade?: () => void;
}) {
  const businessName = defaultBusiness;
  const [title, setTitle] = useState(defaultTitle ?? "");
  const [state, setState] = useState("Karnataka");
  const [city, setCity] = useState("Bengaluru");
  const [craft, setCraft] = useState(defaultCraft ?? "Social / Reels");
  const [area, setArea] = useState(""); // area optional — city is enough
  const [category, setCategory] = useState(defaultCategory ?? "Food");
  const [language, setLanguage] = useState("Kannada");
  const [budget, setBudget] = useState(3500);
  const [deadline, setDeadline] = useState("2027-01-10");
  const [slots, setSlots] = useState(3);
  const [description, setDescription] = useState("");
  const [featured, setFeatured] = useState(false);
  const [featuredNote, setFeaturedNote] = useState(false);
  const [localError, setLocalError] = useState("");

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!businessName.trim() || !title.trim()) {
      setLocalError("Name and title to start.");
      return;
    }
    onSubmit({
      businessName: businessName.trim(), title: title.trim(), state, city, category, craft,
      area: city === "Bengaluru" ? area : "",
      language, budget, deadline, slots, description: description.trim() || "Local creator needed. Terms agreed before work.",
      featured: featured && isPro,
    });
  };

  return (
    <Sheet title="Post a gig" onClose={onClose}>
      <p className="mb-4 text-sm text-[var(--dim)]">Name and title only. Applying is free.</p>
      <form onSubmit={submit} className="grid grid-cols-2 gap-3">
        <div className="col-span-2"><Field label="Business name (your account)">
          <input {...FIELDS.createBrief.businessName} aria-label="Business name" className={inputCls} value={businessName}
            readOnly placeholder="Your brand name" />
        </Field></div>
        <div className="col-span-2"><Field label="Gig title">
          <input {...FIELDS.createBrief.title} aria-label="Brief title" className={inputCls} value={title}
            onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Product shoot this weekend" />
        </Field></div>
        <Select label="Craft needed" value={craft} onChange={setCraft} options={CRAFT_NAMES} />
        <Select label="State" value={state} options={STATES}
          onChange={(st) => { setState(st); setCity(citiesForState(st)[0] ?? ""); setArea(""); }} />
        <Select label="City" value={city} onChange={setCity} options={citiesForState(state)} />
        {city === "Bengaluru" && <Select label="Bengaluru area (optional)" value={area} onChange={setArea} options={BLR_AREAS} allLabel="Any area" />}
        <Select label="Category" value={category} onChange={setCategory} options={CATEGORIES} />
        <Select label="Language" value={language} onChange={setLanguage} options={LANGUAGES} />
        <Field label="Budget per creator (₹)">
          <input {...FIELDS.createBrief.budget} aria-label="Budget per creator in rupees" className={inputCls}
            value={budget} onChange={(e) => setBudget(Number(e.target.value))} />
        </Field>
        <Field label="Deadline">
          <input aria-label="Deadline" type="date" className={inputCls}
            value={deadline} onChange={(e) => setDeadline(e.target.value)} />
        </Field>
        <Field label="Slots">
          <input {...FIELDS.createBrief.slots} aria-label="Slots" className={inputCls}
            value={slots} onChange={(e) => setSlots(Number(e.target.value))} />
        </Field>
        <div className="col-span-2"><Field label="Description">
          <textarea {...FIELDS.createBrief.description} aria-label="Description" className={inputCls} rows={3}
            value={description} onChange={(e) => setDescription(e.target.value)}
            placeholder="Deliverables, usage, revisions…" />
        </Field></div>
        <button type="button" aria-pressed={featured && isPro}
          onClick={() => { if (!isPro) { setFeaturedNote(true); return; } setFeatured(!featured); }}
          className="col-span-2 flex items-center gap-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-3 text-left text-sm font-bold">
          <Megaphone size={18} style={{ color: "var(--accent)" }} />
          <span className="flex-1">
            {featured && isPro ? "Featured" : "Feature gig"}
            <span className="block text-[13px] font-semibold text-[var(--dim)]">
              {isPro ? "Included" : "Growth feature · posting free"}
            </span>
          </span>
          {!isPro && <Crown size={17} style={{ color: "var(--gold)" }} />}
          {isPro && <span className="text-xs font-extrabold" style={{ color: featured ? "var(--green)" : "var(--dim)" }}>{featured ? "ON" : "OFF"}</span>}
        </button>
        {featuredNote && !isPro && (
          <div className="col-span-2 flex flex-wrap items-center gap-2 rounded-2xl p-3.5 text-sm font-semibold" style={{ background: "var(--accent-soft)" }}>
            <span className="min-w-0 flex-1">Featured gigs: Growth ₹499/mo · 2/month. This gig posts free as standard.</span>
            <button type="button" onClick={onUpgrade} className="cta-gradient shrink-0 rounded-full px-4 py-2 text-sm font-extrabold">See plans</button>
          </div>
        )}
        {(localError || error) && <p role="alert" className="col-span-2 text-sm font-semibold" style={{ color: "var(--rose)" }}>{localError || error}</p>}
        <button type="submit" disabled={saving}
          className="col-span-2 rounded-xl px-4 py-3 text-sm font-bold disabled:opacity-60"
          style={{ background: "var(--accent)", color: "var(--on-accent)" }}>
          {saving ? "Posting…" : "Post gig"}
        </button>
      </form>
    </Sheet>
  );
}
