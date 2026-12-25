import { useEffect, useRef, useState } from "react";
import {
BadgeCheck, Bookmark, BookmarkCheck, Briefcase, CalendarClock, Eye,
Crown, Handshake, IndianRupee, MessageCircle, Play, Repeat, Star, Ticket, Timer, TrendingUp, Users, Wallet,
} from "lucide-react";
import {
compact, DEAL_STEPS, fmtDate, inr,
type Brief, type Business, type Creator, type Deal,
} from "./lib";
import {
BrandLogo, CategoryArt, Confetti, PersonAvatar, categoryIcon,
} from "./visuals";
import { STRINGS, type Lang } from "./i18n";
import { IgStatusBadge } from "./instagram";
export { IgStatusBadge };

/* Back-compat: illustrated person avatar */
export function Avatar({ name, size = 48 }: { name: string; size?: number }) {
  return <PersonAvatar name={name} size={size} />;
}

export const COLLAB_LABEL: Record<string, string> = {
  "paid-only": "Paid only", "barter-only": "Barter only", "paid-barter": "Paid + Barter",
};
export function CollabPill({ pref, symbolOnly = false }: { pref: string; symbolOnly?: boolean }) {
  const Icon = pref === "paid-only" ? IndianRupee : pref === "barter-only" ? Repeat : Handshake;
  const style = pref === "paid-only"
    ? { background: "var(--gold-soft)", color: "var(--gold)" }
    : pref === "barter-only"
      ? { background: "var(--green-soft)", color: "var(--green)" }
      : { background: "var(--accent-soft)", color: "var(--accent)" };
  const label = COLLAB_LABEL[pref] ?? pref;
  if (symbolOnly) {
    return (
      <span role="img" title={`${label} — collaboration preference`} aria-label={`${label} collaboration preference`}
        className="inline-flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full" style={style}>
        <Icon size={12} aria-hidden />
      </span>
    );
  }
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-extrabold"
      style={style} title={`${label} — collaboration preference`}>
      <Icon size={11} aria-hidden /> {label}
    </span>
  );
}

/* Featured is a paid-membership signal only — never a score/collabs
   proxy. Demo profiles carry no paid plan, so they are not featured. */
export function FeaturedBadge() {
  return (
    <span role="img" title="Featured — membership + regular activity" aria-label="Featured"
      className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full"
      style={{ background: "var(--gold-soft)", color: "var(--gold)" }}>
      <Star size={11} fill="currentColor" aria-hidden />
    </span>
  );
}
export const isFeaturedCreator = (c: Creator) => c.featured;
export const isFeaturedBrand = (b: Business) => b.featured;
/* Demo dataset is labelled on every card — ratings, badges and scores
   on demo profiles must never read as real member proof. */
export function DemoChip() {
  return (
    <span title="Demo profile — sample data, not a real member"
      className="inline-flex shrink-0 items-center rounded-full px-1.5 py-px text-[10px] font-extrabold uppercase tracking-wide"
      style={{ background: "var(--gold-soft)", color: "var(--gold)" }}>
      Demo
    </span>
  );
}

export function ScoreBadge({ score, onTrust, label = "Organic Score" }: { score: number; onTrust?: () => void; label?: string }) {
  const cls = "inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold";
  const style = { background: "var(--gold-soft)", color: "var(--gold)" };
  if (!onTrust) {
    return (
      <span className={cls} style={style}
        title={`${label}: verified reach + engagement + completed work, 0–100`}>
        <TrendingUp size={12} /> {score}
      </span>
    );
  }
  return (
    <button type="button" onClick={onTrust} className={cls} style={style}
      aria-label={`${label} ${score}. Tap to see how scores and verification work`}>
      <TrendingUp size={12} /> {score}
    </button>
  );
}

export function VerifiedBadge({ onTrust, size = 16 }: { onTrust?: () => void; size?: number }) {
  if (!onTrust) return <span role="img" title="Verified" aria-label="Verified" className="inline-flex shrink-0"><BadgeCheck size={size} style={{ color: "var(--accent)" }} /></span>;
  return (
    <button type="button" onClick={onTrust} title="Verified" aria-label="Verified. Tap to see what verification means"
      className="inline-flex shrink-0 items-center rounded-full p-0.5">
      <BadgeCheck size={size} style={{ color: "var(--accent)" }} />
    </button>
  );
}

export function Stars({ rating, demo = false }: { rating: number; demo?: boolean }) {
  return (
    <span role="img" title={`${demo ? "Demo rating" : "Rating"} ${rating.toFixed(1)} of 5`} aria-label={`${demo ? "Demo rating" : "Rating"} ${rating.toFixed(1)} of 5`}
      className="inline-flex items-center gap-1 text-sm font-bold" style={{ color: "var(--gold)" }}>
      <Star size={14} fill="currentColor" aria-hidden /> {rating.toFixed(1)}
    </span>
  );
}

export function AvailabilityPill({ creator }: { creator: Creator }) {
  return (
    <span className="inline-flex w-fit items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-semibold"
      style={creator.available
        ? { background: "var(--green-soft)", color: "var(--green)" }
        : { background: "var(--surface2)", color: "var(--dim)" }}>
      <span className={`h-1.5 w-1.5 rounded-full ${creator.available ? "availability-dot" : ""}`}
        style={{ background: "currentColor" }} />
      {creator.availability}
    </span>
  );
}

const stagger = (index = 0) => ({ animationDelay: `${Math.min(index, 11) * 55}ms` });

/* One clean card system for profiles and gigs: header row (avatar /
   logo, name, place, save), one proof row, one price row above a
   divider, then actions. No cover art, no floating badges — every
   signal sits in the row it belongs to. Details live inside. */
function SaveButton({ saved, label, onClick }: { saved: boolean; label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={saved} aria-label={label}
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border"
      style={saved
        ? { background: "var(--accent)", color: "#fff", borderColor: "var(--accent)" }
        : { background: "var(--surface)", color: "var(--dim)", borderColor: "var(--border)" }}>
      <span key={String(saved)} className="pop inline-flex">
        {saved ? <BookmarkCheck size={15} /> : <Bookmark size={15} />}
      </span>
    </button>
  );
}

const cardShell = "card-lift rise flex h-full w-full min-w-0 flex-col gap-2.5 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-3.5";
const cardName = "line-clamp-2 min-w-0 flex-1 break-words font-display text-[15px] font-extrabold leading-tight text-[var(--text)]";
const cardSub = "mt-0.5 line-clamp-2 text-xs font-semibold leading-snug text-[var(--dim)]";
const viewBtn = "min-w-0 flex-1 whitespace-nowrap rounded-full border border-[var(--border)] px-2 py-2.5 text-[13px] font-bold text-[var(--text)]";
const primaryBtn = "min-w-0 flex-1 whitespace-nowrap rounded-full px-2 py-2.5 text-[13px] font-extrabold";

export function CreatorCard({ creator, saved, onToggleShortlist, onOpen, onDeal, index = 0, lang = "en", onTrust, actionLabel }: {
  creator: Creator; saved: boolean; index?: number; lang?: Lang; onTrust?: () => void;
  onToggleShortlist: () => void; onOpen: () => void; onDeal: () => void;
  actionLabel?: string;
}) {
  const t = STRINGS[lang];
  const social = creator.verifiedKind === "instagram";
  const firstRate = creator.serviceRates[0];
  const place = creator.area || creator.city;
  return (
    <article className={cardShell} style={stagger(index)}>
      <div className="flex items-center gap-2">
        <PersonAvatar name={creator.name} size={40} gender={creator.showGender ? creator.gender : null} ring />
        <span className="flex-1" />
        <IgStatusBadge linked={social} handle={creator.handle} size={20} />
        <SaveButton saved={saved} onClick={onToggleShortlist}
          label={`${saved ? "Remove" : "Save"} ${creator.name} to compare later`} />
      </div>
      <div className="min-w-0">
        <p className="flex min-w-0 items-start gap-1">
          <button type="button" onClick={onOpen} title={creator.name}
            className={`${cardName} text-left`}>
            {creator.name}
          </button>
          {isFeaturedCreator(creator) && <FeaturedBadge />}
          {social && <VerifiedBadge onTrust={onTrust} size={14} />}
        </p>
        <p className={cardSub} title={`${creator.craft} · ${place}${creator.isDemo ? " · Demo" : ""}`}>
          {creator.craft} · {place}{creator.isDemo ? " · Demo" : ""}
        </p>
      </div>

      <p className="flex items-center gap-2 text-[13px] text-[var(--dim)]">
        {creator.rating > 0 ? <Stars rating={creator.rating} demo={creator.isDemo} />
          : <span className="font-bold">New</span>}
        <span aria-hidden>·</span>
        <span role="img" title={`${creator.collabs} gigs done`} aria-label={`${creator.collabs} gigs done`}
          className="inline-flex shrink-0 items-center gap-1 font-semibold">
          <Briefcase size={13} aria-hidden />{creator.collabs}
        </span>
        <span className="ml-auto shrink-0">
          <ScoreBadge score={creator.organicScore} onTrust={onTrust} label={social ? "Organic Score" : "Chamber Score"} />
        </span>
      </p>

      <p className="flex items-start gap-1.5 text-xs font-semibold leading-snug"
        style={{ color: creator.available ? "var(--green)" : "var(--dim)" }}>
        <span aria-hidden className={`mt-1 h-1.5 w-1.5 shrink-0 rounded-full ${creator.available ? "availability-dot" : ""}`}
          style={{ background: "currentColor" }} />
        <span className="min-w-0 flex-1" title={creator.availability}>{creator.availability}</span>
      </p>

      <p className="mt-auto flex items-center gap-2 border-t border-[var(--border)] pt-2.5 text-sm">
        <span className="min-w-0 flex-1 truncate">
          <span className="font-semibold text-[var(--dim)]">from </span>
          <span className="font-mono2 font-extrabold text-[var(--text)]">
            {firstRate ? inr(firstRate.price) : inr(creator.reelPrice)}
          </span>
          <span className="font-semibold text-[var(--dim)]"> / {firstRate ? firstRate.unit : "reel"}</span>
        </span>
        <CollabPill pref={creator.collabPref} symbolOnly />
      </p>

      <div className="flex flex-col gap-1.5 min-[430px]:flex-row min-[430px]:gap-2">
        <button type="button" onClick={onOpen} className={viewBtn}>
          {t.viewProfile}
        </button>
        <button type="button" onClick={onDeal} className={`cta-gradient ${primaryBtn}`}>
          {actionLabel ?? t.sendBrief}
        </button>
      </div>
    </article>
  );
}

export function BusinessCard({ business, interested, onShare, onOpen, index = 0, lang = "en", onTrust, saved, onToggleSave, actionLabel }: {
  business: Business; interested: boolean; onShare: () => void;
  onOpen?: () => void; index?: number;
  lang?: Lang; onTrust?: () => void;
  saved?: boolean; onToggleSave?: () => void;
  actionLabel?: string;
}) {
  const isSaved = saved ?? interested;
  const t = STRINGS[lang];
  const place = business.area || business.city;
  return (
    <article className={cardShell} style={stagger(index)}>
      <div className="flex items-center gap-2">
        <BrandLogo name={business.name} category={business.category} size={40} />
        <span className="flex-1" />
        <IgStatusBadge linked={business.igLinked} size={20} />
        <SaveButton saved={isSaved} onClick={onToggleSave ?? onShare}
          label={`${isSaved ? "Remove" : "Save"} ${business.name}`} />
      </div>
      <div className="min-w-0">
        <h3 className="flex min-w-0 items-start gap-1">
          <span className={cardName} title={business.name}>{business.name}</span>
          {isFeaturedBrand(business) && <FeaturedBadge />}
          {business.igLinked && <VerifiedBadge onTrust={onTrust} size={14} />}
        </h3>
        <p className={cardSub} title={`${business.category} · ${place}${business.isDemo ? " · Demo" : ""}`}>
          {business.category} · {place}{business.isDemo ? " · Demo" : ""}
        </p>
      </div>

      <p className="flex items-center gap-2 text-[13px] text-[var(--dim)]">
        {business.rating > 0 ? <Stars rating={business.rating} demo={business.isDemo} />
          : <span className="font-bold">New</span>}
        <span aria-hidden>·</span>
        <span role="img" title={`${business.collabs} collabs hosted`} aria-label={`${business.collabs} collabs hosted`}
          className="inline-flex shrink-0 items-center gap-1 font-semibold">
          <Handshake size={13} aria-hidden />{business.collabs}
        </span>
      </p>

      <p className="mt-auto flex items-start gap-1.5 border-t border-[var(--border)] pt-2.5 text-[13px]">
        <Wallet size={14} aria-hidden className="mt-0.5 shrink-0" style={{ color: "var(--dim)" }} />
        <span role="img" title={`Budget ${business.budgetRange}`} aria-label={`Budget ${business.budgetRange}`}
          className="font-mono2 min-w-0 break-words font-extrabold leading-snug text-[var(--text)]">
          {business.budgetRange}
        </span>
      </p>

      <div className="flex flex-col gap-1.5 min-[430px]:flex-row min-[430px]:gap-2">
        {onOpen && (
          <button type="button" onClick={onOpen}
            aria-label={`View profile of ${business.name}`} className={viewBtn}>
            View profile
          </button>
        )}
        <button type="button" onClick={onShare} aria-pressed={interested}
          className={primaryBtn}
          style={interested
            ? { background: "var(--green-soft)", color: "var(--green)" }
            : { background: "var(--accent)", color: "var(--on-accent)" }}>
          <span key={String(interested)} className="pop inline-block">
            {actionLabel ?? (interested ? t.sharedCCard : t.shareCCard)}
          </span>
        </button>
      </div>
    </article>
  );
}

/* Real gig signals only: applicants are application rows, slots are
   the openings the brand asked for, posted is the row's real age.
   Nothing is hashed, filled or invented. */
export function briefMeta(brief: Brief) {
  const ageMs = brief.createdAt ? Date.now() - brief.createdAt : 0;
  const hours = Math.floor(ageMs / 3600000);
  const posted = !brief.createdAt ? ""
    : hours < 1 ? "just now"
    : hours < 24 ? `${hours}h ago`
    : `${Math.floor(hours / 24)}d ago`;
  return { posted, applicants: brief.applicants, slots: brief.slots };
}

function closesLabel(deadline: string): { short: string; full: string } {
  const days = Math.round((new Date(`${deadline}T00:00:00`).getTime() - Date.now()) / 86400000);
  if (Number.isNaN(days)) return { short: fmtDate(deadline), full: `Closes by ${fmtDate(deadline)}` };
  if (days < 0) return { short: "Closed", full: `Closed ${fmtDate(deadline)}` };
  if (days === 0) return { short: "0D", full: `Closes today · ${fmtDate(deadline)}` };
  if (days === 1) return { short: "1D", full: `Closes in 1 day · ${fmtDate(deadline)}` };
  return { short: `${days}D`, full: `Closes in ${days} days · ${fmtDate(deadline)}` };
}

export function BriefCard({ brief, applied, canApply, onApply, onView, index = 0, lang = "en", saved: savedProp, onToggleSave, businessIgLinked, viewerCollabPref }: {
  brief: Brief; applied: boolean; canApply: boolean; onApply: () => void;
  onView: () => void; index?: number; lang?: Lang;
  saved?: boolean; onToggleSave?: () => void;
  businessIgLinked?: boolean;
  viewerCollabPref?: "paid-only" | "barter-only" | "paid-barter";
}) {
  const prefMatches = viewerCollabPref !== undefined && (viewerCollabPref === "paid-barter"
    || (viewerCollabPref === "paid-only" && brief.budget > 0)
    || (viewerCollabPref === "barter-only" && brief.budget === 0));
  const prefLabel = viewerCollabPref === "paid-only" ? "Paid"
    : viewerCollabPref === "barter-only" ? "Barter" : "Paid · Barter";
  const t = STRINGS[lang];
  const meta = briefMeta(brief);
  const closes = closesLabel(brief.deadline);
  const closed = closes.short === "Closed";
  const deadlineText = closed ? "Closed"
    : closes.short === "0D" ? "Closes today"
    : `${closes.short.replace("D", "d")} left`;
  const [localSaved, setLocalSaved] = useState(false);
  const saved = savedProp ?? localSaved;
  const toggleSaved = () => {
    if (onToggleSave) { onToggleSave(); return; }
    setLocalSaved((cur) => !cur);
  };
  const place = brief.area || brief.city;
  return (
    <article className={cardShell} style={stagger(index)}>
      <div className="flex items-center gap-2">
        <BrandLogo name={brief.businessName} category={brief.category} size={40} />
        <span className="flex-1" />
        {businessIgLinked !== undefined && (
          <IgStatusBadge linked={businessIgLinked} size={20} />
        )}
        <SaveButton saved={saved} onClick={toggleSaved}
          label={`${saved ? "Remove" : "Save"} gig: ${brief.title}`} />
      </div>
      <div className="min-w-0">
        <p className="flex min-w-0 items-start gap-1">
          <span className="line-clamp-2 min-w-0 flex-1 break-words text-[13px] font-extrabold leading-tight text-[var(--text)]" title={brief.businessName}>
            {brief.businessName}
          </span>
          {brief.featured && (
            <span role="img" title="Featured gig" aria-label="Featured gig" className="inline-flex shrink-0"
              style={{ color: "var(--gold)" }}>
              <Crown size={13} aria-hidden />
            </span>
          )}
        </p>
        <p className={cardSub} title={meta.posted ? `${place} · Posted ${meta.posted}` : place}>
          {place}{meta.posted ? ` · ${meta.posted.replace(" ago", "")}` : ""}{brief.isDemo ? " · Demo" : ""}
        </p>
      </div>

      <h3 title={brief.title}
        className="line-clamp-3 min-h-[2.75rem] break-words font-display text-[15px] font-extrabold leading-snug text-[var(--text)]">
        {brief.title}
      </h3>

      {brief.craft && (
        <p>
          <span role="img" title={`${brief.craft} needed`} aria-label={`${brief.craft} needed`}
            className="inline-flex max-w-full truncate rounded-full px-2 py-0.5 text-[11px] font-extrabold"
            style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
            {brief.craft}
          </span>
        </p>
      )}

      <div className="mt-auto border-t border-[var(--border)] pt-2.5">
        <p className="flex items-baseline justify-between gap-2">
          <span role="img"
            title={brief.budget > 0 ? `Budget ${inr(brief.budget)} per creator` : "Barter gig — products/services, no cash"}
            aria-label={brief.budget > 0 ? `Budget ${inr(brief.budget)} per creator` : "Barter gig"}
            className="font-mono2 text-base font-extrabold text-[var(--text)]">
            {brief.budget > 0 ? inr(brief.budget) : "Barter"}
          </span>
          <span title={closes.full} aria-label={closes.full}
            className="inline-flex shrink-0 items-center gap-1 text-xs font-extrabold"
            style={{ color: closed ? "var(--dim)" : "var(--accent)" }}>
            <Timer size={13} aria-hidden />{deadlineText}
          </span>
        </p>
        <p className="mt-1 flex items-center gap-2 text-xs font-semibold text-[var(--dim)]">
          <span className="inline-flex items-center gap-1">
            <Users size={12} aria-hidden />{meta.applicants} applicant{meta.applicants === 1 ? "" : "s"}
          </span>
          <span aria-hidden>·</span>
          <span className="inline-flex items-center gap-1">
            <Ticket size={12} aria-hidden />{meta.slots} slot{meta.slots === 1 ? "" : "s"}
          </span>
        </p>
        {prefMatches && (
          <p className="mt-2 inline-flex w-fit items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-extrabold"
            style={{ background: "#dcfce7", color: "#15803d" }}>
            ✓ Matches your {prefLabel} preference
          </p>
        )}
      </div>

      <div className="flex gap-2">
        <button type="button" onClick={onView}
          aria-label={`View gig: ${brief.title}`} className={viewBtn}>
          View
        </button>
        {canApply && (
          <button type="button" onClick={onApply} aria-pressed={applied}
            disabled={closed && !applied}
            aria-label={closed && !applied ? `Gig closed: ${brief.title}` : undefined}
            className={`${primaryBtn} disabled:cursor-not-allowed disabled:opacity-60`}
            style={applied
              ? { background: "var(--green-soft)", color: "var(--green)" }
              : closed
                ? { background: "var(--surface2)", color: "var(--dim)" }
                : { background: "var(--accent)", color: "var(--on-accent)" }}>
            <span key={String(applied)} className="pop inline-block">
              {applied ? t.applied : closed ? "Closed" : "Apply"}
            </span>
          </button>
        )}
      </div>
    </article>
  );
}

const DEAL_NEXT_NOTE: Record<Deal["status"], string> = {
  brief: "Waiting for acceptance",
  accepted: "Accepted · scheduled",
  submitted: "Submitted · in review",
  approved: "Approved · ready",
  posted: "Live · results in 48h",
  paid: "Paid · rated ★★★★★",
};

/* Only the side that owns the next step can act. Waiting labels are
   NOT buttons — a brand tapping "waiting" must never accept its own
   deal or unlock contact without creator consent. */
const DEAL_ACTION: Record<"CR" | "BR", Partial<Record<Deal["status"], string>>> = {
  CR: { brief: "Accept deal", accepted: "Submit work", approved: "Post / hand over" },
  BR: { submitted: "Approve work", posted: "Mark paid" },
};
const DEAL_WAITING: Record<"CR" | "BR", Partial<Record<Deal["status"], string>>> = {
  CR: { submitted: "Waiting for brand approval", posted: "Waiting for payment" },
  BR: { brief: "Waiting for creator to accept", accepted: "Waiting for content", approved: "Creator posting" },
};

export function DealCard({ deal, onAdvance, advancing, index = 0, onAgreement, onChat, viewerRole = "BR", onRate, businessIgLinked, creatorIg }: {
  deal: Deal; onAdvance: () => void; advancing: boolean; index?: number;
  onAgreement?: () => void; onChat?: () => void; onTrust?: () => void;
  viewerRole?: "CR" | "BR";
  onRate?: (rating: number, side: "creator" | "brand") => void;
  businessIgLinked?: boolean;
  creatorIg?: { linked: boolean; handle?: string };
}) {
  const stepIdx = DEAL_STEPS.findIndex((s) => s.key === deal.status);
  const next = DEAL_STEPS[stepIdx + 1];
  const [celebrate, setCelebrate] = useState(false);
  const prev = useRef(deal.status);
  useEffect(() => {
    if (prev.current !== "paid" && deal.status === "paid") {
      setCelebrate(true);
      const t = setTimeout(() => setCelebrate(false), 2400);
      prev.current = deal.status;
      return () => clearTimeout(t);
    }
    prev.current = deal.status;
  }, [deal.status]);

  return (
    <article className="rise relative overflow-hidden rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4"
      style={stagger(index)}>
      {celebrate && <Confetti />}
      <div className="flex items-start gap-3">
        <span className="relative shrink-0">
          <PersonAvatar name={deal.creatorName} size={46} />
          <span className="absolute -bottom-1.5 -right-2 rounded-lg bg-[var(--surface)] p-[2px]">
            <BrandLogo name={deal.businessName} category="Lifestyle" size={24} />
          </span>
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-base font-bold leading-snug text-[var(--text)]">{deal.title}</h3>
          <p className="mt-0.5 flex flex-wrap items-center gap-1 text-sm text-[var(--dim)]">
            <span>{deal.businessName}</span>
            <IgStatusBadge linked={businessIgLinked ?? false} size={16} />
            <span>× {deal.creatorName}</span>
            <IgStatusBadge linked={creatorIg?.linked ?? false} handle={creatorIg?.handle} size={16} />
          </p>
          {deal.isDemo && (
            <span className="mt-1 inline-flex rounded-full px-2 py-0.5 text-[11px] font-extrabold"
              style={{ background: "var(--gold-soft)", color: "var(--gold)" }}>Demo deal</span>
          )}
          {deal.isBarter && (
            <span className="mt-1 ml-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-extrabold"
              style={{ background: "var(--green-soft)", color: "var(--green)" }}>
              <Repeat size={11} aria-hidden /> Monthly Barter Match
            </span>
          )}
          <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-bold" style={{ color: "var(--accent)" }}>
            <span className="availability-dot h-1.5 w-1.5 rounded-full" style={{ background: "currentColor" }} />
            {deal.isBarter && deal.status === "brief"
              ? "Waiting for both sides to accept — contact unlocks after"
              : DEAL_NEXT_NOTE[deal.status]}
          </p>
        </div>
        <p className="shrink-0 text-right">
          <span className="font-mono2 text-base font-bold text-[var(--text)]">{deal.isBarter ? "Barter · ₹0" : inr(deal.amount)}</span>
          <span role="img" title={`Pay by ${fmtDate(deal.paymentDate)}`} aria-label={`Pay by ${fmtDate(deal.paymentDate)}`}
            className="flex items-center justify-end gap-1 text-xs text-[var(--dim)]">
            <CalendarClock size={12} aria-hidden />{fmtDate(deal.paymentDate)}
          </span>
        </p>
      </div>

      <ol className="mt-4 flex" aria-label={`Deal status: ${DEAL_STEPS[stepIdx]?.label ?? deal.status}`}>
        {DEAL_STEPS.map((step, i) => (
          <li key={step.key} className="flex flex-1 flex-col items-center gap-1">
            <span className="flex w-full items-center">
              <span className="h-[3px] flex-1 rounded-full transition-colors duration-500"
                style={{ background: i === 0 ? "transparent" : i <= stepIdx ? "var(--accent)" : "var(--border)" }} />
              <span key={String(i <= stepIdx)}
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${i === stepIdx && deal.status !== "paid" ? "pipeline-current" : ""} ${i === stepIdx ? "pop" : ""}`}
                style={i <= stepIdx
                  ? { background: deal.status === "paid" ? "var(--green)" : "var(--accent)", color: "var(--on-accent)" }
                  : { background: "var(--surface2)", color: "var(--dim)" }}>
                {i < stepIdx || deal.status === "paid" ? "✓" : i + 1}
              </span>
              <span className="h-[3px] flex-1 rounded-full transition-colors duration-500"
                style={{ background: i === DEAL_STEPS.length - 1 ? "transparent" : i < stepIdx ? "var(--accent)" : "var(--border)" }} />
            </span>
            <span className="px-0.5 text-center text-xs font-semibold leading-tight"
              style={{ color: i === stepIdx ? "var(--accent)" : "var(--dim)" }}>{step.label}</span>
          </li>
        ))}
      </ol>

      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 rounded-xl bg-[var(--surface2)] p-3 text-sm">
        <div><dt className="text-xs font-semibold uppercase tracking-wide text-[var(--dim)]">Deliverables</dt><dd className="text-[var(--text)]">{deal.deliverables}</dd></div>
        <div><dt className="text-xs font-semibold uppercase tracking-wide text-[var(--dim)]">Deadline</dt><dd className="text-[var(--text)]">{fmtDate(deal.deadline)}</dd></div>
        <div><dt className="text-xs font-semibold uppercase tracking-wide text-[var(--dim)]">Usage rights</dt><dd className="text-[var(--text)]">{deal.usageRights}</dd></div>
        <div><dt className="text-xs font-semibold uppercase tracking-wide text-[var(--dim)]">Revisions</dt><dd className="text-[var(--text)]">{deal.revisions} included</dd></div>
        {deal.handover && <div><dt className="text-xs font-semibold uppercase tracking-wide text-[var(--dim)]">File handover</dt><dd className="text-[var(--text)]">{deal.handover}</dd></div>}
        {deal.rawFiles && <div><dt className="text-xs font-semibold uppercase tracking-wide text-[var(--dim)]">Raw / source files</dt><dd className="text-[var(--text)]">{deal.rawFiles}</dd></div>}
      </dl>

      {(onAgreement || onChat) && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          {onChat && (
            <button type="button" onClick={onChat}
              className="rounded-xl border border-[var(--border)] px-3 py-2 text-sm font-bold">
              <MessageCircle size={15} className="mr-1.5 inline" />Safe chat
            </button>
          )}
          {onAgreement && (
            <button type="button" onClick={onAgreement}
              className="rounded-xl border border-[var(--border)] px-3 py-2 text-sm font-bold">
              Digital agreement
            </button>
          )}
        </div>
      )}

      {!deal.isDemo && deal.status === "paid" && onRate && (() => {
        const side = viewerRole === "BR" ? "creator" as const : "brand" as const;
        const given = side === "creator" ? deal.creatorRating : deal.brandRating;
        const who = side === "creator" ? deal.creatorName : deal.businessName;
        return (
          <div className="rise mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-[var(--border)] p-3">
            <p className="text-sm font-bold">
              {given ? `You rated ${who}` : `Rate ${who}`}
            </p>
            <span className="flex gap-0.5" role="group" aria-label={`Rate ${who} from 1 to 5 stars`}>
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" aria-label={`${n} star${n === 1 ? "" : "s"} for ${who}`}
                  aria-pressed={given === n} onClick={() => onRate(n, side)}
                  className="flex h-9 w-9 items-center justify-center rounded-full">
                  <span key={String(!!given && given >= n)} className={given && given >= n ? "pop inline-flex" : "inline-flex"}>
                    <Star size={21} fill={given && given >= n ? "var(--gold)" : "none"}
                      style={{ color: given && given >= n ? "var(--gold)" : "var(--dim)" }} />
                  </span>
                </button>
              ))}
            </span>
            {given && <span className="text-xs font-bold" style={{ color: "var(--green)" }}>Thanks for rating.</span>}
          </div>
        );
      })()}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold"
          style={{ background: "var(--green-soft)", color: "var(--green)" }}>
          {deal.isBarter ? <><Repeat size={14} /> Barter · no cash · 0% commission</> : <><Wallet size={14} /> Direct UPI · 0% commission</>}
        </span>
        <span className="flex-1" />
        {deal.isDemo ? (
          <span className="rounded-xl px-3 py-2 text-sm font-bold" style={{ background: "var(--surface2)", color: "var(--dim)" }}>
            Demo — read only
          </span>
        ) : deal.isBarter && deal.status === "brief" ? (
          <span className="rounded-xl px-3 py-2 text-sm font-bold" role="status"
            style={{ background: "var(--surface2)", color: "var(--dim)" }}>
            Waiting for {viewerRole === "BR" ? deal.creatorName : deal.businessName} to accept
          </span>
        ) : next && DEAL_ACTION[viewerRole][deal.status] ? (
          <button type="button" onClick={onAdvance} disabled={advancing}
            className="rounded-xl px-3 py-2 text-sm font-bold disabled:opacity-60"
            style={{ background: "var(--accent)", color: "var(--on-accent)" }}>
            {advancing ? "Updating…" : DEAL_ACTION[viewerRole][deal.status]}
          </button>
        ) : next ? (
          <span className="rounded-xl px-3 py-2 text-sm font-bold" role="status"
            style={{ background: "var(--surface2)", color: "var(--dim)" }}>
            {DEAL_WAITING[viewerRole][deal.status] ?? "Waiting"}
          </span>
        ) : (
          <span className="pop rounded-xl px-3 py-2 text-sm font-bold" style={{ background: "var(--green-soft)", color: "var(--green)" }}>
            Deal complete ✓
          </span>
        )}
      </div>
    </article>
  );
}

export function PortfolioTile({ title, views, category = "Food", seed = "", kind = "reel" }: {
  title: string; views: number; hue?: number; category?: string; seed?: string;
  kind?: "reel" | "sample";
}) {
  const Icon = categoryIcon(category);
  return (
    <div className="card-lift relative aspect-[3/4] overflow-hidden rounded-xl">
      <CategoryArt category={category} seed={seed + title} className="absolute inset-0 h-full w-full" iconSize={40} />
      {kind === "reel" && (
        <span className="absolute left-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-neutral-900 shadow">
          <Play size={15} fill="currentColor" />
        </span>
      )}
      <span className="absolute right-2.5 top-2.5 text-white/70"><Icon size={16} /></span>
      {kind === "reel" && <span aria-hidden className="reel-progress"><span /></span>}
      <div className="absolute inset-x-0 bottom-0 p-2.5 pb-4">
        <p className="text-xs font-bold leading-tight text-white">{title}</p>
        <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-semibold text-white/85">
          {kind === "reel"
            ? <span role="img" title={`${compact(views)} views`} aria-label={`${compact(views)} views`} className="inline-flex items-center gap-1"><Eye size={12} aria-hidden /> {compact(views)}</span>
            : "Portfolio sample"}
        </p>
      </div>
    </div>
  );
}
