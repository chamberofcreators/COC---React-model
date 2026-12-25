import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
BadgeCheck, Bell, Bookmark, Check, Copy, Crown, Download, FileText, Handshake, Heart, Lightbulb, Link2, Lock,
MapPin, MessageCircle, Palette, Pin, Plus, QrCode, Send, Share2, ShieldCheck, Sparkles, Wallet, X,
} from "lucide-react";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api } from "./api";
import {
CARD_TEMPLATES, FREE_CARD_EDITIONS, plansForRole, planLimits, aiQuotaLabel, cycleMonths, cyclePerMonth,
compact, inr, lowestRate, shownGender, type BillingCycle, type Business, type Creator, type Post, type State,
} from "./lib";
import { Field, Sheet } from "./modals";
import { copyText, type CheckoutPlan } from "./tools";
import { downloadA4Pdf } from "./pdf";
import {
  BrandKitEditor, ColourField, CrownBadge, FontPicker, hasUnsavedCustom, readableOn, useToolTemplate,
} from "./brandkit";
import { CategoryArt, Confetti, PairArtSet, PersonAvatar, PhysicalCCard, ProfileDP } from "./visuals";
import { RealQr, drawQrToCanvas } from "./qr";
import { FreeToolsHub, type FreeToolId } from "./freetools";
import { IgStatusBadge, isIgLinked } from "./instagram";
import { AvailabilityPill, CollabPill, DemoChip, FeaturedBadge, isFeaturedBrand, isFeaturedCreator } from "./cards";
import { CollabPrefPicker } from "./auth";
import type { BriefDraft } from "./modals";
import type { Lang } from "./i18n";
import { UsageMeter } from "./ui";
import { PaymentChoice } from "./improve";
import {
  ProOptions, ProToggle, SaveBar, ToolBack, ToolSectionLabel, ToolViewShell,
  VersionChips, checkVersionCap, docUsesLeft,
  shareOrCopy, useDocCreation, useToolVersions,
} from "./toolflow";

const FIELDS = actionFields<typeof Actions>();

/* Tools — the calm creator workspace aligned to
   chamberofcreators.netlify.app: Deal agreement,
   UPI payment (0% commission), Creative Card editions,
   Plans and My plans. OTP / AI / payments are simulated and labelled
   as such; QR codes are real and encode the entered link/UPI ID. Posts,
   applauds, replies, handle, UPI ID,
   plan and notifications persist on the server. */

export type StudioTab = "free" | "brandkit" | "deal" | "upi" | "ccard";

export const STUDIO_TABS: { key: StudioTab; label: string }[] = [
  { key: "free", label: "Free tools" },
  { key: "brandkit", label: "Brand Kit" },
  { key: "deal", label: "Deal agreement" },
  { key: "upi", label: "UPI payment" },
  { key: "ccard", label: "My card" },
];

export type StudioProps = {
  data: State;
  tab: StudioTab;
  onTab: (t: StudioTab) => void;
  signedIn: boolean;
  isPro: boolean;
  token: string;
  planName: string;
  creditsUsed: number;
  creditsLimit: number;
  onUseCredit: () => boolean;
  requireAuth: (reason: string, action: () => void) => void;
  onNotice: (msg: string) => void;
  onUpgrade: () => void;
  onCheckout: (p: CheckoutPlan) => void;
  checkoutPlan: CheckoutPlan | null;
  onPaid: (plan: CheckoutPlan, cycle: BillingCycle, total: number) => Promise<void>;
  onOpenProfile: () => void;
  /* Community author preview → full creator/brand profile sheet. */
  onOpenCreator?: (c: Creator) => void;
  onOpenBusiness?: (b: Business) => void;
  onOpenDeals: () => void;
  invalidate: () => void;
  upiPrefill: { client: string; title: string; amount: number } | null;
  onUpiPrefill: (p: { client: string; title: string; amount: number }) => void;
  freeTool: FreeToolId | null;
  role: "CR" | "BR";
  lang: Lang;
  onPostBriefDraft: (draft: BriefDraft) => void;
  onCompare: () => void;
  onFind: () => void;
  defaultCraft?: string;
  defaultBizType?: string;
  onFreeTool?: (t: FreeToolId | null) => void;
  /* Free-tools hub reports when a dedicated tool page is open. */
  onToolPage?: (open: boolean) => void;
  onSwitchAccount?: (r: "CR" | "BR") => void;
};

const inputCls = "w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm text-[var(--text)]";
const KIND_LABEL: Record<Post["kind"], string> = {
  achievement: "Achievement", collab: "Gig post", story: "Creator Story", tip: "Tip of the Day",
};
const KIND_CHIP: Record<Post["kind"], { bg: string; fg: string }> = {
  achievement: { bg: "#fff7ed", fg: "#c2410c" },
  collab: { bg: "#dcf2e8", fg: "#262626" },
  story: { bg: "#f5f5f5", fg: "#262626" },
  tip: { bg: "#ffedd5", fg: "#c2410c" },
};

/* Community authors are stored as name + handle only, so a profile is
   resolved by matching either against the creator/brand lists (handles
   first — names repeat, handles don't). Brand posts may carry an area
   or a person ("Café Aroma, Indiranagar", "Imran, Café Aroma"), so
   those forms match the brand too. */
export type CommunityAuthor = { name: string; handle: string };
const normHandle = (h: string) => h.replace(/^@/, "").trim().toLowerCase();
const normNameKey = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .toLowerCase().replace(/[^a-z0-9]/g, "");

function matchCreator(data: State, author: CommunityAuthor): Creator | undefined {
  const handle = normHandle(author.handle);
  return data.creators.find((c) => normHandle(c.handle) === handle)
    ?? data.creators.find((c) => c.name === author.name);
}
function matchBusiness(data: State, author: CommunityAuthor): Business | undefined {
  const handleBase = normHandle(author.handle).split(".")[0] ?? "";
  return data.businesses.find((b) => b.name === author.name)
    ?? data.businesses.find((b) => author.name.startsWith(`${b.name},`)
      || author.name.endsWith(`, ${b.name}`))
    ?? (handleBase.length >= 5
      ? data.businesses.find((b) => normNameKey(b.name) === handleBase)
      : undefined);
}

export type ResolvedAuthor =
  | { kind: "creator"; creator: Creator }
  | { kind: "brand"; business: Business }
  | { kind: "self" }
  | { kind: "chamber" }
  | { kind: "member" };

export function resolveAuthor(data: State, author: CommunityAuthor, signedIn: boolean): ResolvedAuthor {
  const handle = normHandle(author.handle);
  const p = data.profile;
  /* Own posts carry the account handle (or Chamber ID before a handle
     is claimed) — that match is exact, so it wins over demo profiles. */
  if (signedIn && p && ((p.handle && normHandle(p.handle) === handle)
    || p.chamberId.toLowerCase() === handle)) return { kind: "self" };
  if (author.name === "Chamber of Creators" || handle === "chamber") return { kind: "chamber" };
  const creator = matchCreator(data, author);
  if (creator) return { kind: "creator", creator };
  const business = matchBusiness(data, author);
  if (business) return { kind: "brand", business };
  /* Handle changed since posting: fall back to the account name. */
  if (signedIn && p && p.name === author.name) return { kind: "self" };
  return { kind: "member" };
}

/* Same DP everywhere: brand monogram for businesses, illustrated
   person for creators, Chamber mark for Tip of the Day. */
export function authorDp(data: State, name: string, handle = ""): {
  kind: "person" | "brand"; category: string; gender: string | null;
  igLinked?: boolean; igHandle?: string;
} {
  if (data.profile && data.profile.name === name) return {
    kind: data.profile.role === "BR" ? "brand" : "person",
    category: data.profile.category, gender: null,
    igLinked: isIgLinked(data.profile.settings), igHandle: data.profile.settings.igHandle,
  };
  const biz = matchBusiness(data, { name, handle });
  if (biz) return { kind: "brand", category: biz.category, gender: null, igLinked: biz.igLinked };
  const creator = matchCreator(data, { name, handle });
  if (creator) return {
    kind: "person", category: creator.craft,
    gender: creator.showGender ? creator.gender : null,
    igLinked: creator.verifiedKind === "instagram", igHandle: creator.handle,
  };
  if (name === "Chamber of Creators") return { kind: "brand", category: "Lifestyle", gender: null };
  return { kind: "person", category: "Lifestyle", gender: null, igLinked: false };
}

export function timeAgo(ts: number): string {
  const mins = Math.max(1, Math.round((Date.now() - ts) / 60000));
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.round(hrs / 24);
  return days === 1 ? "1d ago" : `${days}d ago`;
}

/* Profile preview for a Community author — tap the DP/name on any post
   or reply (including while replying) to see who they are before you
   pitch. Highlights only; "View full profile" opens the full creator/
   brand sheet, and closing returns to the post/reply you came from.
   No Instagram-link status here (Community rule) and no locked
   insights numbers — contact stays masked until a deal is confirmed. */
export function AuthorPreview({ data, author, signedIn, onClose, onViewCreator, onViewBusiness, onViewMine }: {
  data: State; author: CommunityAuthor; signedIn: boolean; onClose: () => void;
  onViewCreator?: (c: Creator) => void;
  onViewBusiness?: (b: Business) => void;
  onViewMine?: () => void;
}) {
  const resolved = resolveAuthor(data, author, signedIn);
  const handle = normHandle(author.handle);
  const isAuthor = (name: string, h: string) =>
    normHandle(h) === handle || name === author.name;
  const ownPosts = data.posts.filter((p) => isAuthor(p.authorName, p.authorHandle));
  const replyCount = data.posts.reduce(
    (n, p) => n + p.replies.filter((r) => isAuthor(r.authorName, r.authorHandle)).length, 0);
  const applauds = ownPosts.reduce((n, p) => n + p.applauds, 0);
  const activity = [
    `${ownPosts.length} ${ownPosts.length === 1 ? "post" : "posts"}`,
    `${replyCount} ${replyCount === 1 ? "reply" : "replies"}`,
    ...(applauds > 0 ? [`${compact(applauds)} applauds`] : []),
  ].join(" · ");

  const p = data.profile;
  const view = (() => {
    switch (resolved.kind) {
      case "creator": {
        const c = resolved.creator;
        const cheapest = c.serviceRates.length
          ? c.serviceRates.reduce((a, b) => (b.price < a.price ? b : a))
          : null;
        return {
          name: c.name, role: "Creator", dpKind: "person" as const, category: c.craft,
          gender: c.showGender ? c.gender : null, verified: c.verifiedKind === "instagram",
          featured: isFeaturedCreator(c),
          handleLine: `@${normHandle(c.handle)} · ${c.chamberId}`,
          meta: [c.area ? `${c.area}, ${c.city}` : c.city, c.craft, c.language],
          bio: c.bio,
          stats: [
            [`${c.rating.toFixed(1)}★`, "Avg. rating"],
            [String(c.collabs), "Gigs done"],
            [`~${c.responseHrs}h`, "Responds in"],
            [String(c.organicScore), "Chamber Score"],
          ] as [string, string][],
          priceLine: `From ${inr(lowestRate(c))} / ${cheapest && cheapest.price <= c.reelPrice ? cheapest.unit : "reel"}`,
          services: c.services.slice(0, 3),
          creator: c, business: null as Business | null,
        };
      }
      case "brand": {
        const b = resolved.business;
        return {
          name: b.name, role: "Brand", dpKind: "brand" as const, category: b.category,
          gender: null, verified: b.igLinked, featured: isFeaturedBrand(b),
          handleLine: `@${handle} · ${b.chamberId}`,
          meta: [b.area ? `${b.area}, ${b.city}` : b.city, b.category, b.language],
          bio: b.bio,
          stats: [
            [`${b.rating.toFixed(1)}★`, "Avg. rating"],
            [String(b.collabs), "Collabs hosted"],
            [`~${b.responseHrs}h`, "Responds in"],
          ] as [string, string][],
          priceLine: `Budget ${b.budgetRange}`,
          services: [] as string[],
          creator: null as Creator | null, business: b,
        };
      }
      case "self": {
        const isBrand = p?.role === "BR";
        return {
          name: p?.name ?? author.name, role: isBrand ? "You · Brand" : "You · Creator",
          dpKind: isBrand ? "brand" as const : "person" as const,
          category: isBrand ? p?.category ?? "Lifestyle" : p?.craft ?? "Social / Reels",
          gender: p?.gender ?? null, verified: !!p && isIgLinked(p.settings), featured: p?.plan === "Pro" || p?.plan === "Pro Brand",
          handleLine: `@${handle}${p ? ` · ${p.chamberId}` : ""}`,
          meta: p ? [p.area ? `${p.area}, ${p.city}` : p.city,
            isBrand ? p.category : p.craft, p.language] : [],
          bio: p?.tagline ?? "",
          stats: [
            [String(ownPosts.length), "Posts"],
            [String(replyCount), "Replies"],
            [compact(applauds), "Applauds"],
          ] as [string, string][],
          priceLine: "",
          services: (p?.services ?? []).slice(0, 3),
          creator: null as Creator | null, business: null as Business | null,
        };
      }
      case "chamber":
        return {
          name: "Chamber of Creators", role: "Official", dpKind: "brand" as const,
          category: "Lifestyle", gender: null, verified: true, featured: false,
          handleLine: `@${handle}`,
          meta: ["Every creator. Every brand."],
          bio: "One chamber. 0% commission — creators keep 100%.",
          stats: [
            [String(ownPosts.length), "Tips & posts"],
            [String(replyCount), "Replies"],
            [compact(applauds), "Applauds"],
          ] as [string, string][],
          priceLine: "", services: [] as string[],
          creator: null as Creator | null, business: null as Business | null,
        };
      default:
        return {
          name: author.name, role: "Community member", dpKind: "person" as const,
          category: "Lifestyle", gender: null, verified: false, featured: false,
          handleLine: `@${handle}`,
          meta: [] as string[],
          bio: "Full profile isn't public yet — say hi in the replies.",
          stats: [
            [String(ownPosts.length), "Posts"],
            [String(replyCount), "Replies"],
            [compact(applauds), "Applauds"],
          ] as [string, string][],
          priceLine: "", services: [] as string[],
          creator: null as Creator | null, business: null as Business | null,
        };
    }
  })();

  const postedAs = author.name !== view.name
    ? `Posted as ${author.name} · @${handle}`
    : resolved.kind === "creator" && normHandle(resolved.creator.handle) !== handle
      ? `Posted as @${handle}`
      : "";
  const fullCreator = view.creator;
  const fullBusiness = view.business;
  const primary = fullCreator && onViewCreator
    ? { label: "View full profile", run: () => onViewCreator(fullCreator) }
    : fullBusiness && onViewBusiness
      ? { label: "View full profile", run: () => onViewBusiness(fullBusiness) }
      : resolved.kind === "self" && onViewMine
        ? { label: "View my profile", run: onViewMine }
        : null;

  return (
    <Sheet title="Profile preview" onClose={onClose} footer={(
      <div className="flex gap-2">
        {primary && (
          <button type="button" onClick={primary.run}
            aria-label={`${primary.label} of ${view.name}`}
            className="cta-gradient min-w-0 flex-1 rounded-full px-5 py-3 text-sm font-extrabold">
            {primary.label} →
          </button>
        )}
        <button type="button" onClick={onClose}
          className={`rounded-full border border-[var(--border)] px-5 py-3 text-sm font-bold ${primary ? "" : "flex-1"}`}>
          Close
        </button>
      </div>
    )}>
      <div className="relative -mx-5 -mt-1 sm:-mx-7">
        <CategoryArt category={view.category} seed={view.name} className="h-28 w-full sm:h-32" iconSize={48} />
        <span className="absolute left-5 top-3 rounded-full bg-black/50 px-2.5 py-1 text-xs font-extrabold text-white backdrop-blur-sm sm:left-7">
          {view.role}
        </span>
      </div>
      <div className="mt-3 flex items-start gap-3">
        <span className="-mt-12 shrink-0 rounded-full bg-[var(--bg)] p-1">
          <ProfileDP name={view.name} kind={view.dpKind} category={view.category}
            gender={view.gender} size={68} ring />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="flex items-center gap-1.5 font-display text-xl font-extrabold leading-tight">
            <span className="min-w-0 truncate">{view.name}</span>
            {view.verified && (
              <span role="img" title="Verified" aria-label="Verified" className="inline-flex shrink-0">
                <BadgeCheck size={19} style={{ color: "var(--accent)" }} />
              </span>
            )}
            {view.featured && <FeaturedBadge />}
          </h3>
          <p className="font-mono2 truncate text-[13px] text-[var(--dim)]">{view.handleLine}</p>
          {view.meta.length > 0 && (
            <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm text-[var(--dim)]">
              <span className="inline-flex items-center gap-0.5">
                <MapPin size={13} aria-hidden />{view.meta[0]}
              </span>
              {view.meta.slice(1).map((m) => (
                <span key={m} className="inline-flex items-center gap-1.5">
                  <span aria-hidden>·</span>{m}
                </span>
              ))}
            </p>
          )}
          {postedAs && <p className="mt-0.5 text-xs font-semibold text-[var(--dim)]">{postedAs}</p>}
        </div>
      </div>

      {view.bio && <p className="mt-3 text-sm leading-relaxed">{view.bio}</p>}

      {(view.creator || view.priceLine || view.services.length > 0) && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {view.creator && <AvailabilityPill creator={view.creator} />}
          {view.creator && <CollabPill pref={view.creator.collabPref} />}
          {view.priceLine && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface2)] px-2.5 py-1 text-xs font-bold">
              <Wallet size={13} aria-hidden style={{ color: "var(--dim)" }} />{view.priceLine}
            </span>
          )}
          {view.business && (
            <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold"
              style={{ background: "var(--green-soft)", color: "var(--green)" }}>
              <ShieldCheck size={13} aria-hidden /> Pays on time
            </span>
          )}
          {view.services.map((s) => (
            <span key={s} className="rounded-full px-2.5 py-1 text-xs font-bold"
              style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>{s}</span>
          ))}
        </div>
      )}

      <div className={`mt-4 grid gap-2 text-center ${view.stats.length > 3 ? "grid-cols-4" : "grid-cols-3"}`}>
        {view.stats.map(([v, l]) => (
          <div key={l} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-1 py-2.5">
            <p className="font-display text-base font-extrabold">{v}</p>
            <p className="text-[11px] font-semibold text-[var(--dim)]">{l}</p>
          </div>
        ))}
      </div>

      <p className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] font-semibold text-[var(--dim)]">
        <MessageCircle size={14} aria-hidden style={{ color: "var(--accent)" }} />
        In Community: {activity}
        {(view.creator || view.business) && (
          <span className="inline-flex items-center gap-1">
            <Lock size={12} aria-hidden /> Contact unlocks after deal confirmation.
          </span>
        )}
      </p>
    </Sheet>
  );
}



export function Studio(props: StudioProps) {
  const { tab, onTab } = props;
  const [freeToolPage, setFreeToolPage] = useState(false);
  /* Dedicated tool page = Back → Editor → Preview, nothing else.
     The tools list (heading + sections rail) shows only on the list. */
  const dedicated = tab !== "free" || freeToolPage;
  const backToTools = () => {
    setFreeToolPage(false);
    props.onFreeTool?.(null);
    onTab("free");
    window.setTimeout(() => window.scrollTo({ top: 0, behavior: "smooth" }), 40);
  };
  const openTab = (t: StudioTab) => {
    if (t === "free") { backToTools(); return; }
    setFreeToolPage(false);
    onTab(t);
    window.setTimeout(() => window.scrollTo({ top: 0, behavior: "smooth" }), 40);
  };
  return (
    <section>
      {!dedicated && (<>
        <p className="eyebrow">Tools</p>
        <h1 className="mt-1 font-display text-4xl font-extrabold leading-[1.02] sm:text-5xl sm:text-4xl">
          Tools that do the <span className="serif-accent grad-text">boring bits</span>
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--dim)]">
          Card, deals, UPI — handled. You do the talent part. <strong className="text-[var(--text)]">0% commission</strong>.
        </p>
      </>)}
      <div className={dedicated ? "" : "mt-6 lg:grid lg:grid-cols-[210px_minmax(0,1fr)] lg:items-start lg:gap-8"}>
      {!dedicated && (
      <div className="flex flex-wrap gap-1.5 pb-1 lg:sticky lg:top-24 lg:flex-col lg:flex-nowrap lg:gap-1" role="group" aria-label="Tools sections">
        {STUDIO_TABS.map((t) => (
          <button key={t.key} type="button" onClick={() => openTab(t.key)} aria-pressed={tab === t.key}
            className="inline-flex min-h-11 shrink-0 items-center rounded-full px-4 py-2.5 text-sm font-bold lg:w-full lg:rounded-2xl lg:px-4 lg:py-3 lg:text-left"
            style={tab === t.key
              ? { background: "var(--text)", color: "var(--bg)" }
              : { background: "var(--surface)", color: "var(--dim)", border: "1px solid var(--border)" }}>
            {t.label}
            {t.key === "brandkit" && !props.isPro && (
              <span className="ml-2"><CrownBadge /></span>
            )}
          </button>
        ))}
      </div>
      )}
      <div key={tab} className={`view-enter min-w-0 ${dedicated ? "" : "mt-5 lg:mt-0"}`}>
        {tab !== "free" && <ToolBack onBack={backToTools} />}
        {tab === "free" && (
          <FreeToolsHub data={props.data} signedIn={props.signedIn} isPro={props.isPro} planName={props.planName} onUpgrade={props.onUpgrade}
            embedded role={props.role} lang={props.lang}
            initialTool={props.freeTool} creditsUsed={props.creditsUsed} creditsLimit={props.creditsLimit}
            onUseCredit={props.onUseCredit} requireAuth={props.requireAuth} onNotice={props.onNotice}
            onStudio={openTab} onPostBriefDraft={props.onPostBriefDraft}
            onCompare={props.onCompare} onFind={props.onFind} onProfile={props.onOpenProfile}
            defaultCraft={props.defaultCraft} defaultBizType={props.defaultBizType}
            onToolPage={(open) => { setFreeToolPage(open); props.onToolPage?.(open); }} />
        )}
        {tab === "brandkit" && (
          <section aria-label="Brand Kit" className="premium-surface rounded-3xl p-5 sm:p-6">
            <ToolSectionLabel>Editor</ToolSectionLabel>
            <h2 className="mt-1 font-display text-2xl font-extrabold leading-tight">Brand Kit</h2>
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[var(--dim)]">
              {props.isPro
                ? "Save your logo, colours and font once — it rides on your exports."
                : "Three templates free. Preview custom colours + font, save with membership."}
            </p>
            <div className="mt-4">
              <BrandKitEditor isPro={props.isPro} planName={props.planName} onUpgrade={props.onUpgrade} onNotice={props.onNotice}
                defaultName={props.data.profile?.name ?? ""} defaultHandle={props.data.profile?.handle ?? ""} />
            </div>
          </section>
        )}
        {tab === "deal" && <DealBuilderStudio {...props} />}
        {tab === "upi" && <UpiCheckout {...props} />}
        {tab === "ccard" && <CCardStudio {...props} />}
      </div>
      </div>
    </section>
  );
}

/* ================= Community ================= */

export function PostCard({ post, onOpen, onApplaud, onAuthor, dp }: {
  post: Post; onOpen: () => void; onApplaud: () => void;
  /* Tap DP/name → author profile preview. */
  onAuthor?: () => void;
  dp?: { kind: "person" | "brand"; category: string; gender: string | null; igLinked?: boolean; igHandle?: string };
}) {
  const chip = KIND_CHIP[post.kind];
  const authorInner = (
    <>
      <ProfileDP name={post.authorName} kind={dp?.kind ?? "person"} category={dp?.category}
        gender={dp?.gender} size={40} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-extrabold leading-tight group-hover:underline group-hover:underline-offset-2">{post.authorName}</span>
        <span className="font-mono2 block truncate text-xs text-[var(--dim)]">@{post.authorHandle} • {timeAgo(post.createdAt)}</span>
      </span>
    </>
  );
  return (
    <article className="premium-surface rise overflow-hidden rounded-[1.75rem] p-5 sm:p-6 lg:p-7">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {onAuthor ? (
          <button type="button" onClick={onAuthor}
            aria-label={`View profile preview of ${post.authorName}`}
            title={`View ${post.authorName}'s profile`}
            className="group flex min-w-[13rem] flex-1 items-center gap-3 rounded-2xl text-left active:opacity-70">
            {authorInner}
          </button>
        ) : (
          <span className="flex min-w-[13rem] flex-1 items-center gap-3">{authorInner}</span>
        )}
        <span className="ml-auto flex shrink-0 flex-wrap items-center justify-end gap-2">
          {post.isDemo && <DemoChip />}
          <span className="shrink-0 rounded-full px-3 py-1.5 text-xs font-extrabold uppercase tracking-wide"
            style={{ background: chip.bg, color: chip.fg }}>{KIND_LABEL[post.kind]}</span>
          {(post.budget || post.tag) && (
            <span className="shrink-0 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-bold">
              {post.budget || post.tag}
            </span>
          )}
        </span>
      </div>
      <h3 className="mt-4 font-display text-xl font-semibold leading-snug">{post.title}</h3>
      <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[var(--dim)]">{post.body}</p>
      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[var(--border)] pt-4">
        <button type="button" onClick={onApplaud} aria-pressed={post.applauded}
          aria-label={`${post.applauded ? "Remove applause from" : "Applaud"} ${post.title}`}
          className="inline-flex items-center gap-1.5 text-sm font-bold"
          style={{ color: post.applauded ? "var(--accent)" : "var(--dim)" }}>
          <Heart size={16} fill={post.applauded ? "currentColor" : "none"}
            className={post.applauded ? "pop" : undefined} />
          {post.applauds} Applaud
        </button>
        <button type="button" onClick={onOpen}
          className="inline-flex items-center gap-1.5 text-sm font-bold text-[var(--dim)]">
          <MessageCircle size={16} /> {post.replies.length} Replies
        </button>
        <button type="button" onClick={onOpen}
          className="ml-auto text-sm font-extrabold" style={{ color: "var(--accent)" }}>
          View Now →
        </button>
      </div>
    </article>
  );
}

function CollabHub(props: StudioProps) {
  const { data, token, requireAuth, onNotice, invalidate, signedIn,
    onOpenCreator, onOpenBusiness, onOpenProfile } = props;
  const [filter, setFilter] = useState<"all" | Post["kind"]>("all");
  const [topic, setTopic] = useState("all");
  const feed = data.posts.filter((p) => p.kind !== "tip");
  const topics = [...new Set(feed.map((p) => p.tag).filter(Boolean))];
  const [openId, setOpenId] = useState<number | null>(null);
  const [preview, setPreview] = useState<CommunityAuthor | null>(null);
  const [showComposer, setShowComposer] = useState(false);
  const posts = feed.filter((p) => (filter === "all" || p.kind === filter) && (topic === "all" || p.tag === topic));
  const open = data.posts.find((p) => p.id === openId) ?? null;

  const applaud = (post: Post) => requireAuth(
    "Sign up to applaud and reply.",
    async () => {
      try { await api.applaudPost({ postId: post.id, sessionToken: token }); invalidate(); }
      catch { onNotice("Couldn't save your applause. Try again."); }
    });

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Community Pulse</p>
          <h2 className="mt-1 font-display text-2xl font-semibold sm:text-3xl">Wins, stories, gigs — fresh from the chamber</h2>
        </div>
        <button type="button"
          onClick={() => requireAuth("Sign up to post.",
            () => setShowComposer(true))}
          className="inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 text-sm font-extrabold"
          style={{ background: "var(--text)", color: "var(--bg)" }}>
          <Plus size={16} /> New post
        </button>
      </div>

      <div className="mt-4 flex flex-wrap gap-1.5" role="group" aria-label="Filter community posts">
        {([["all", "All"], ["achievement", "Achievements"], ["collab", "Gig posts"], ["story", "Creator Stories"]] as const).map(([key, label]) => (
          <button key={key} type="button" onClick={() => setFilter(key)} aria-pressed={filter === key}
            className="rounded-full px-3.5 py-1.5 text-[13px] font-bold"
            style={filter === key
              ? { background: "var(--accent)", color: "#fff" }
              : { background: "var(--surface)", color: "var(--dim)", border: "1px solid var(--border)" }}>
            {label}
          </button>
        ))}
      </div>

      {topics.length > 1 && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter community posts by topic">
          <span className="text-xs font-extrabold uppercase tracking-wide text-[var(--dim)]">Topics</span>
          {["all", ...topics].map((tag) => (
            <button key={tag} type="button" onClick={() => setTopic(tag)} aria-pressed={topic === tag}
              className="rounded-full px-3 py-1.5 text-[13px] font-bold"
              style={topic === tag
                ? { background: "var(--text)", color: "var(--bg)" }
                : { background: "var(--surface)", color: "var(--dim)", border: "1px solid var(--border)" }}>
              {tag === "all" ? "All topics" : tag}
            </button>
          ))}
        </div>
      )}

      {showComposer && (
        <Composer {...props} onDone={() => setShowComposer(false)} />
      )}

      <div className="mt-5 grid gap-4">
        {posts.map((post) => (
          <PostCard key={post.id} post={post} dp={authorDp(data, post.authorName, post.authorHandle)}
            onOpen={() => setOpenId(post.id)}
            onAuthor={() => setPreview({ name: post.authorName, handle: post.authorHandle })}
            onApplaud={() => applaud(post)} />
        ))}
        {posts.length === 0 && (
          <p className="py-10 text-center text-sm text-[var(--dim)]">
            Quiet here — be the first to break the silence.
          </p>
        )}
      </div>

      {open && (
        <PostDetail post={open} {...props}
          onApplaud={() => applaud(open)}
          onClose={() => setOpenId(null)} />
      )}
      {preview && (
        <AuthorPreview data={data} author={preview} signedIn={signedIn}
          onClose={() => setPreview(null)}
          onViewCreator={onOpenCreator ? (c) => { setPreview(null); onOpenCreator(c); } : undefined}
          onViewBusiness={onOpenBusiness ? (b) => { setPreview(null); onOpenBusiness(b); } : undefined}
          onViewMine={() => { setPreview(null); onOpenProfile(); }} />
      )}
    </div>
  );
}


/* Dedicated Community page — its own view, not a Tools tab. Collab Hub
   feed with posts/replies/applauds/composer, kind + topic filters,
   guidelines and a join CTA, in the locked design. */
export function CommunityPage(props: StudioProps & { onJoin: () => void }) {
  const { data, signedIn, onJoin, token, requireAuth, onNotice, invalidate, onFreeTool,
    onOpenCreator, onOpenBusiness, onOpenProfile } = props;
  const feed = data.posts.filter((p) => p.kind !== "tip");
  const applauds = feed.reduce((n, p) => n + p.applauds, 0);
  const replies = feed.reduce((n, p) => n + p.replies.length, 0);
  const guidelines = [
    "Be kind. Be specific.",
    "Paid gigs only.",
    "No phone or email in posts.",
    "Agree terms in writing.",
  ];
  /* Tip of the Day: pinned today (IST), archive below. The server
     publishes it daily by schedule; opening Community also ensures it. */
  const tips = data.posts.filter((p) => p.kind === "tip" && p.tipDate)
    .sort((a, b) => (b.tipDate ?? "").localeCompare(a.tipDate ?? ""));
  const todayKey = new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);
  const todayTip = tips.find((t) => t.tipDate === todayKey) ?? tips[0] ?? null;
  const archive = tips.filter((t) => t.id !== todayTip?.id);
  const [openTipId, setOpenTipId] = useState<number | null>(null);
  const [preview, setPreview] = useState<CommunityAuthor | null>(null);
  const [savedOnly, setSavedOnly] = useState(false);
  const openTip = data.posts.find((p) => p.id === openTipId) ?? null;
  useEffect(() => {
    api.ensureDailyTip({}).then((r) => { if (r.created) invalidate(); }).catch(() => { /* retry next visit */ });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const applaudTip = (post: Post) => requireAuth(
    "Sign up to applaud and reply.",
    async () => {
      try { await api.applaudPost({ postId: post.id, sessionToken: token }); invalidate(); }
      catch { onNotice("Couldn't save your applause. Try again."); }
    });
  const saveTip = (post: Post) => requireAuth(
    "Sign up to save tips.",
    async () => {
      try {
        await api.toggleSavePost({ postId: post.id, sessionToken: token });
        invalidate();
        onNotice(post.saved ? "Removed from saved." : "Tip saved.");
      } catch { onNotice("Couldn't save. Try again."); }
    });
  const shareTip = async (post: Post) => {
    const text = `Tip of the Day — ${post.title}\n${post.body}\n— Chamber of Creators`;
    const nav = navigator as Navigator & { share?: (d: { title: string; text: string }) => Promise<void> };
    if (nav.share) {
      try { await nav.share({ title: "Tip of the Day", text }); return; } catch { /* fall through */ }
    }
    onNotice(await copyText(`${text}\n\nCreated with Chamber of Creators · https://chamberofcreators.in`) ? "Tip copied — paste it anywhere." : text);
  };
  const tipDateLabel = (key: string | null) => key
    ? new Date(`${key}T00:00:00`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })
    : "";

  return (
    <section aria-label="Community">
      <p className="eyebrow">Community</p>
      <h1 className="mt-1 font-display text-4xl font-extrabold leading-[1.02] sm:text-5xl">
        <span className="serif-accent grad-text">Talking shop.</span>
      </h1>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--dim)] sm:text-base">
        {signedIn
          ? "Wins, war stories and gigs from people like you. Post yours."
          : "Wins, war stories and gigs from people like you. Sign up to post yours."}
      </p>
      <div className="mt-4 flex flex-wrap gap-1.5" aria-label="Community activity">
        {([[String(feed.length), "posts"], [String(applauds), "applauds"], [String(replies), "replies"]] as [string, string][]).map(([big, small]) => (
          <span key={small} className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs font-extrabold">
            <span style={{ color: "var(--accent)" }}>{big}</span> {small}
          </span>
        ))}
        <span className="rounded-full px-3.5 py-2 text-xs font-extrabold" style={{ background: "var(--green-soft)", color: "var(--green)" }}>
          Free · keep 100%
        </span>
      </div>

      {todayTip && (
        <article className="dark-panel rise mt-6 rounded-[2rem] px-5 py-6 sm:rounded-[2.5rem] sm:px-8 sm:py-8"
          aria-label={`Tip of the Day: ${todayTip.title}`}>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold uppercase tracking-wide"
              style={{ background: "var(--gold-soft)", color: "var(--gold)" }}>
              <Pin size={12} /> Tip of the Day
            </span>
            <span className="rounded-full border border-[var(--border)] px-3 py-1 text-xs font-extrabold text-[var(--dim)]">
              {todayTip.tag}
            </span>
            <span className="text-xs font-bold text-[var(--dim)]">{tipDateLabel(todayTip.tipDate)} · new tip daily</span>
            <button type="button"
              onClick={() => setPreview({ name: todayTip.authorName, handle: todayTip.authorHandle })}
              aria-label={`View profile preview of ${todayTip.authorName}`}
              title={`View ${todayTip.authorName}'s profile`}
              className="group ml-auto flex items-center gap-2 rounded-full text-left active:opacity-70">
              <ProfileDP name="Chamber of Creators" kind="brand" size={30} />
              <span className="hidden text-xs font-extrabold group-hover:underline group-hover:underline-offset-2 sm:inline">Chamber</span>
            </button>
          </div>
          <h2 className="mt-4 flex items-start gap-2.5 font-display text-2xl font-extrabold leading-tight sm:text-3xl">
            <Lightbulb size={26} aria-hidden className="mt-1 shrink-0" style={{ color: "var(--gold)" }} />
            {todayTip.title}
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--dim)] sm:text-base">{todayTip.body}</p>
          <div className="mt-5 flex flex-wrap items-center gap-2">
            {todayTip.toolId && onFreeTool && (
              <button type="button" onClick={() => onFreeTool(todayTip.toolId as FreeToolId)}
                className="cta-gradient rounded-full px-5 py-2.5 text-sm font-extrabold">
                Try it free →
              </button>
            )}
            <button type="button" onClick={() => applaudTip(todayTip)} aria-pressed={todayTip.applauded}
              aria-label={`${todayTip.applauded ? "Remove applause from" : "Applaud"} today's tip`}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] px-4 py-2.5 text-sm font-extrabold"
              style={todayTip.applauded ? { background: "var(--accent-soft)", color: "var(--accent)" } : undefined}>
              <Heart size={15} fill={todayTip.applauded ? "currentColor" : "none"} /> {todayTip.applauds}
            </button>
            <button type="button" onClick={() => setOpenTipId(todayTip.id)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] px-4 py-2.5 text-sm font-extrabold">
              <MessageCircle size={15} /> Discuss · {todayTip.replies.length}
            </button>
            <button type="button" onClick={() => saveTip(todayTip)} aria-pressed={todayTip.saved}
              aria-label={todayTip.saved ? "Remove today's tip from saved" : "Save today's tip"}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] px-4 py-2.5 text-sm font-extrabold"
              style={todayTip.saved ? { background: "var(--gold-soft)", color: "var(--gold)" } : undefined}>
              <Bookmark size={15} fill={todayTip.saved ? "currentColor" : "none"} /> {todayTip.saved ? "Saved" : "Save"}
            </button>
            <button type="button" onClick={() => void shareTip(todayTip)}
              aria-label="Share today's tip"
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] px-4 py-2.5 text-sm font-extrabold">
              <Share2 size={15} /> Share
            </button>
          </div>
        </article>
      )}

      <div className="mt-8 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-10">
        <div className="min-w-0">
          <CollabHub {...props} />
          {archive.length > 0 && (
            <section className="mt-10" aria-label="Tip archive">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-2xl font-semibold">Tip archive</h2>
                <button type="button" onClick={() => setSavedOnly((v) => !v)} aria-pressed={savedOnly}
                  className="ml-auto inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[13px] font-extrabold"
                  style={savedOnly
                    ? { background: "var(--gold-soft)", color: "var(--gold)", borderColor: "var(--gold)" }
                    : { borderColor: "var(--border)", color: "var(--dim)" }}>
                  <Bookmark size={13} fill={savedOnly ? "currentColor" : "none"} /> Saved
                </button>
              </div>
              <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                {archive.filter((t) => !savedOnly || t.saved).map((t) => (
                  <article key={t.id} className="premium-surface card-lift overflow-hidden rounded-3xl p-5 sm:p-6">
                    <p className="flex items-center gap-2 text-xs font-extrabold">
                      <span style={{ color: "var(--gold)" }}>{t.tag}</span>
                      <span className="font-semibold text-[var(--dim)]">{tipDateLabel(t.tipDate)}</span>
                      {t.saved && <Bookmark size={13} aria-label="Saved" fill="currentColor" style={{ color: "var(--gold)" }} className="ml-auto" />}
                    </p>
                    <h3 className="mt-1.5 font-display text-[15px] font-extrabold leading-snug">{t.title}</h3>
                    <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-[var(--dim)]">{t.body}</p>
                    <div className="mt-3 flex items-center gap-3 text-[13px] font-bold text-[var(--dim)]">
                      <span className="inline-flex items-center gap-1"><Heart size={13} /> {t.applauds}</span>
                      <span className="inline-flex items-center gap-1"><MessageCircle size={13} /> {t.replies.length}</span>
                      <button type="button" onClick={() => setOpenTipId(t.id)}
                        aria-label={`Open tip: ${t.title}`}
                        className="ml-auto font-extrabold" style={{ color: "var(--accent)" }}>
                        Open →
                      </button>
                    </div>
                  </article>
                ))}
                {savedOnly && !archive.some((t) => t.saved) && (
                  <p className="py-6 text-sm text-[var(--dim)] sm:col-span-2">No saved tips yet. Tap Save and future-you says thanks.</p>
                )}
              </div>
            </section>
          )}
        </div>
        <aside className="grid gap-3 lg:sticky lg:top-24" aria-label="Community guidelines">
          <article className="premium-surface overflow-hidden rounded-[1.75rem] p-6">
            <h2 className="font-display text-lg font-extrabold">Community guidelines</h2>
            <ul className="mt-3 space-y-2.5">
              {guidelines.map((g) => (
                <li key={g} className="flex gap-2 text-sm font-semibold leading-relaxed text-[var(--dim)]">
                  <Check size={16} className="mt-0.5 shrink-0" style={{ color: "var(--green)" }} />{g}
                </li>
              ))}
            </ul>
          </article>
          <article className="ccard-object overflow-hidden rounded-[1.75rem] p-6">
            <div className="relative z-[2]">
              <h2 className="font-display text-lg font-extrabold">
                {signedIn ? "You're in the chamber" : "Join the conversation"}
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed opacity-90">
                {signedIn
                  ? "Share a win, a story, or a gig. Bragging is allowed here."
                  : "Sign up. No commission, no gatekeeping."}
              </p>
              {!signedIn && (
                <button type="button" onClick={onJoin}
                  className="cta-gradient mt-4 w-full rounded-full px-5 py-3 text-sm font-extrabold">
                  Sign up →
                </button>
              )}
            </div>
          </article>
        </aside>
      </div>
      {openTip && (
        <PostDetail post={openTip} {...props}
          onApplaud={() => applaudTip(openTip)}
          onClose={() => setOpenTipId(null)} />
      )}
      {preview && (
        <AuthorPreview data={data} author={preview} signedIn={signedIn}
          onClose={() => setPreview(null)}
          onViewCreator={onOpenCreator ? (c) => { setPreview(null); onOpenCreator(c); } : undefined}
          onViewBusiness={onOpenBusiness ? (b) => { setPreview(null); onOpenBusiness(b); } : undefined}
          onViewMine={() => { setPreview(null); onOpenProfile(); }} />
      )}
    </section>
  );
}

function Composer(props: StudioProps & { onDone: () => void }) {
  const { token, onNotice, invalidate, onDone, data, signedIn } = props;
  const isBrand = signedIn && data.profile?.role === "BR";
  const [kind, setKind] = useState<"achievement" | "collab" | "story">(isBrand ? "collab" : "achievement");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [budget, setBudget] = useState("");
  const [tag, setTag] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const publish = async (e: FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 4) { setError("Give your post a clear title."); return; }
    if (body.trim().length < 10) { setError("Add a few details so people can reply."); return; }
    setError(""); setSaving(true);
    try {
      await api.createPost({
        kind, title: title.trim(), body: body.trim(),
        budget: kind === "collab" ? budget.trim() : "",
        tag: tag.trim() || (kind === "achievement" ? "Milestone" : kind === "story" ? "Creator Story" : "Paid Brief"),
        sessionToken: token,
      });
      invalidate(); onDone();
      onNotice("Published to the Community.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't publish. Try again.");
    } finally { setSaving(false); }
  };

  return (
    <form onSubmit={publish} className="rise mt-4 overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6"
      aria-label="Publish to the Community">
      {signedIn && data.profile && (
        <div className="mb-4 flex items-center gap-2.5">
          <ProfileDP name={data.profile.name} kind={isBrand ? "brand" : "person"}
            category={data.profile.category} gender={data.profile.gender} size={38} ring />
          <span className="min-w-0">
            <span className="block truncate text-sm font-extrabold leading-tight">{data.profile.name}</span>
            <span className="font-mono2 block truncate text-xs text-[var(--dim)]">
              @{data.profile.handle ?? data.profile.chamberId.toLowerCase()}
            </span>
          </span>
        </div>
      )}
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Post type">
        {(Object.keys(KIND_LABEL) as ("achievement" | "collab" | "story")[]).filter((k) => !isBrand || k === "collab").map((k) => (
          <button key={k} type="button" onClick={() => setKind(k)} aria-pressed={kind === k}
            className="rounded-full px-3.5 py-1.5 text-[13px] font-extrabold"
            style={kind === k
              ? { background: KIND_CHIP[k].bg, color: KIND_CHIP[k].fg, outline: `2px solid ${KIND_CHIP[k].fg}` }
              : { background: "var(--surface2)", color: "var(--dim)" }}>
            {KIND_LABEL[k]}
          </button>
        ))}
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Field label="Title">
            <input {...FIELDS.createPost.title} aria-label="Post title" className={inputCls} value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={kind === "collab" ? "e.g. Weekend launch — 2 food creators wanted" : "e.g. Closed my first paid retainer"} />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label="Details">
            <textarea {...FIELDS.createPost.body} aria-label="Post details" className={inputCls} rows={4} value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Details, dates, city, language" />
          </Field>
        </div>
        {kind === "collab" && (
          <Field label="Budget">
            <input {...FIELDS.createPost.budget} aria-label="Budget" className={inputCls} value={budget}
              onChange={(e) => setBudget(e.target.value)} placeholder="e.g. ₹3,000 / reel" />
          </Field>
        )}
        <Field label="Tag">
          <input {...FIELDS.createPost.tag} aria-label="Tag" className={inputCls} value={tag}
            onChange={(e) => setTag(e.target.value)} placeholder={kind === "achievement" ? "Milestone" : "Behind the Scenes"} />
        </Field>
      </div>
      {error && <p role="alert" className="mt-3 text-sm font-semibold" style={{ color: "var(--rose)" }}>{error}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="submit" disabled={saving}
          className="cta-gradient inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 text-sm font-extrabold disabled:opacity-60">
          <Send size={15} /> {saving ? "Publishing…" : "Publish"}
        </button>
        <button type="button" onClick={onDone}
          className="rounded-full border border-[var(--border)] px-5 py-2.5 text-sm font-bold">Cancel</button>
      </div>
    </form>
  );
}

function PostDetail({ post, onClose, onApplaud, ...props }: StudioProps & {
  post: Post; onClose: () => void; onApplaud: () => void;
}) {
  const { token, requireAuth, onNotice, invalidate, data, signedIn,
    onOpenCreator, onOpenBusiness, onOpenProfile } = props;
  const [reply, setReply] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  /* Author preview stacks over this sheet; closing it (or the full
     profile) returns here with the reply draft intact. */
  const [preview, setPreview] = useState<CommunityAuthor | null>(null);
  const chip = KIND_CHIP[post.kind];

  const send = () => {
    if (reply.trim().length < 2) { setError("Write a reply first."); return; }
    requireAuth("Sign up to reply.", async () => {
      setSending(true); setError("");
      try {
        await api.replyPost({ postId: post.id, body: reply.trim(), sessionToken: token });
        setReply(""); invalidate();
        onNotice("Reply posted.");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Couldn't post your reply.");
      } finally { setSending(false); }
    });
  };

  return (
    <>
    <Sheet title={KIND_LABEL[post.kind]} onClose={onClose} footer={(
      <div>
        <div className="flex items-end gap-2">
          <label className="min-w-0 flex-1">
            <span className="sr-only">{post.kind === "collab" ? "Reply / pitch yourself" : "Reply"}</span>
            <textarea {...FIELDS.replyPost.body} aria-label="Write a reply" className={inputCls} rows={2} value={reply}
              onChange={(e) => setReply(e.target.value)}
              placeholder={post.kind === "collab" ? "City, language, availability." : "Reply…"} />
          </label>
          <button type="button" onClick={send} disabled={sending}
            className="cta-gradient flex shrink-0 items-center justify-center gap-1.5 rounded-full px-5 py-3 text-sm font-extrabold disabled:opacity-60">
            <Send size={15} /> {sending ? "Posting…" : post.kind === "collab" ? "Send pitch" : "Post reply"}
          </button>
        </div>
        {error && <p role="alert" className="mt-2 text-sm font-semibold" style={{ color: "var(--rose)" }}>{error}</p>}
      </div>
    )}>
      <div className="flex items-center gap-3">
        <button type="button"
          onClick={() => setPreview({ name: post.authorName, handle: post.authorHandle })}
          aria-label={`View profile preview of ${post.authorName}`}
          title={`View ${post.authorName}'s profile`}
          className="group flex min-w-0 flex-1 items-center gap-3 rounded-2xl text-left active:opacity-70">
          {(() => { const dp = authorDp(data, post.authorName, post.authorHandle); return (
            <ProfileDP name={post.authorName} kind={dp.kind} category={dp.category} gender={dp.gender} size={44} ring />); })()}
          <span className="min-w-0 flex-1 text-[13px] font-semibold text-[var(--dim)]">
            <span className="block truncate text-[15px] font-extrabold text-[var(--text)] group-hover:underline group-hover:underline-offset-2">{post.authorName}</span>
            <span className="font-mono2">@{post.authorHandle}</span> · {timeAgo(post.createdAt)}
            {(post.budget || post.tag) && <> · {post.budget || post.tag}</>}
            <span className="mt-0.5 block text-xs font-extrabold" style={{ color: "var(--accent)" }}>
              View profile →
            </span>
          </span>
        </button>
        <span className="shrink-0 rounded-full px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wide"
          style={{ background: chip.bg, color: chip.fg }}>{KIND_LABEL[post.kind]}</span>
      </div>
      <h3 className="mt-3.5 font-display text-2xl font-semibold leading-snug">{post.title}</h3>
      <p className="mt-3 text-sm leading-relaxed">{post.body}</p>
      <button type="button" onClick={onApplaud} aria-pressed={post.applauded}
        className="mt-4 inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-extrabold"
        style={post.applauded
          ? { background: "var(--accent-soft)", color: "var(--accent)", borderColor: "var(--accent)" }
          : { borderColor: "var(--border)" }}>
        <Heart size={16} fill={post.applauded ? "currentColor" : "none"} /> {post.applauds} Applaud
      </button>

      <h4 className="mt-6 font-display text-base font-semibold">Replies ({post.replies.length})</h4>
      <ul className="mt-2 space-y-3">
        {post.replies.map((r) => (
          <li key={r.id} className="overflow-hidden rounded-2xl bg-[var(--surface2)] p-4 sm:p-5">
            <button type="button"
              onClick={() => setPreview({ name: r.authorName, handle: r.authorHandle })}
              aria-label={`View profile preview of ${r.authorName}`}
              title={`View ${r.authorName}'s profile`}
              className="group flex w-full min-w-0 items-center gap-3 rounded-2xl text-left active:opacity-70">
              {(() => { const dp = authorDp(data, r.authorName, r.authorHandle); return (
                <ProfileDP name={r.authorName} kind={dp.kind} category={dp.category} gender={dp.gender} size={34} />); })()}
              <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] font-bold">
                <span className="min-w-0 truncate group-hover:underline group-hover:underline-offset-2">{r.authorName}</span>
                <span className="font-mono2 font-semibold text-[var(--dim)]">@{r.authorHandle} • {timeAgo(r.createdAt)}</span>
              </span>
            </button>
            <p className="mt-2 pl-[46px] text-sm leading-relaxed">{r.body}</p>
          </li>
        ))}
        {post.replies.length === 0 && (
          <li className="text-sm text-[var(--dim)]">No replies yet. Someone go first?</li>
        )}
      </ul>
    </Sheet>
    {preview && (
      <AuthorPreview data={data} author={preview} signedIn={signedIn}
        onClose={() => setPreview(null)}
        onViewCreator={onOpenCreator ? (c) => { setPreview(null); onOpenCreator(c); } : undefined}
        onViewBusiness={onOpenBusiness ? (b) => { setPreview(null); onOpenBusiness(b); } : undefined}
        onViewMine={() => { setPreview(null); onClose(); onOpenProfile(); }} />
    )}
    </>
  );
}

/* ================= Deal agreement ================= */

type DealInputs = {
  creator: string; client: string; title: string; fee: number;
  advancePct: number; terms: string; scope: string; usage: string; briefLine: string;
  colour?: string;
  /* Professional terms */
  deadline?: string; revisions?: number; dueDays?: number;
  cancellation?: boolean; signatures?: boolean; showHandle?: boolean;
};

/* Deal sheet: three best templates + Custom beside them (crown),
   via useToolTemplate — colour + font on preview and PDF. */

function DealBuilderStudio(props: StudioProps) {
  const { data, signedIn, isPro, planName, onUseCredit, creditsUsed, creditsLimit, onNotice, onUpgrade, onTab, onUpiPrefill, requireAuth, token, invalidate, onOpenDeals } = props;
  const p = signedIn ? data.profile : null;
  const flow = useToolVersions("deal", planName, onUpgrade, onNotice, false);
  const restored = flow.selected?.inputs as DealInputs | undefined;
  const [creator, setCreator] = useState(restored?.creator ?? (p?.role === "CR" ? p.name : ""));
  const [client, setClient] = useState(restored?.client ?? (p?.role === "BR" ? p.name : ""));
  const [title, setTitle] = useState(restored?.title ?? "Weekend launch reel — 1 reel + 2 stories");
  const [fee, setFee] = useState(restored?.fee ?? 5000);
  const [advancePct, setAdvancePct] = useState(restored?.advancePct ?? 50);
  const [terms, setTerms] = useState(restored?.terms ?? "50% UPI advance, balance on posting. 0% commission.");
  const [scope, setScope] = useState(restored?.scope ?? "1 reel + 2 stories\nSaturday shoot, Sunday 7pm post\nKannada captions\n48-hour results");
  const [usage, setUsage] = useState(restored?.usage ?? "Organic repost 30 days; paid boost is an add-on. 1 revision included.");
  const [briefLine, setBriefLine] = useState(restored?.briefLine ?? "");
  const [deadline, setDeadline] = useState(restored?.deadline ?? "");
  const [revisions, setRevisions] = useState(restored?.revisions ?? 1);
  const [dueDays, setDueDays] = useState(restored?.dueDays ?? 2);
  const [cancellation, setCancellation] = useState(restored?.cancellation ?? true);
  const [signatures, setSignatures] = useState(restored?.signatures ?? true);
  const [showHandle, setShowHandle] = useState(restored?.showHandle ?? true);
  const tpl = useToolTemplate({
    toolKey: "deal", label: "Deal agreement",
    isPro, onUpgrade, onNotice,
  });
  const colour = tpl.theme.primary;
  /* A very light custom colour stays on the top bar, but headings
     switch to ink so the sheet always stays readable in print. */
  const textAccent = readableOn(colour) === "#1c1917" ? "#111111" : colour;
  const [aiNote, setAiNote] = useState("");
  const [saving, setSaving] = useState(false);

  const advance = Math.round(fee * advancePct / 100);
  const balance = fee - advance;
  const ref = useMemo(() => {
    const base = `${creator}${client}${title}${fee}`;
    let h = 0;
    for (const ch of base) h = (h * 31 + ch.charCodeAt(0)) % 900000;
    return `COC-${new Date().getFullYear()}-${100000 + h}`;
  }, [creator, client, title, fee]);
  const scopeLines = scope.split("\n").map((l) => l.trim()).filter(Boolean);

  const summary = [
    `CHAMBER OF CREATORS — DEAL SHEET ${ref}`,
    `Project: ${title}`,
    `Prepared by: ${creator || "Creator"} · For: ${client || "Client / brand"}`,
    `Scope: ${scopeLines.join("; ")}`,
    `Usage & revisions: ${usage} (${revisions} revision${revisions === 1 ? "" : "s"} included)`,
    ...(deadline ? [`Delivery deadline: ${deadline}`] : []),
    `Balance due within ${dueDays} day${dueDays === 1 ? "" : "s"} of posting.`,
    ...(cancellation ? ["Cancellation: 48h+ before shoot — advance refunded; later, pay for work done."] : []),
    `Fee: ${inr(fee)} · Advance ${advancePct}%: ${inr(advance)} · Balance: ${inr(balance)}`,
    `Payment terms: ${terms}`,
    `Chamber commission: 0% — creator keeps 100%.`,
    "Created with Chamber of Creators · https://chamberofcreators.in",
  ].join("\n");

  const inputs: DealInputs = {
    creator, client, title, fee, advancePct, terms, scope, usage, briefLine, colour,
    deadline, revisions, dueDays, cancellation, signatures, showHandle,
  };
  const applyInputs = (raw: unknown) => {
    const v = raw as DealInputs;
    setCreator(v.creator ?? ""); setClient(v.client ?? ""); setTitle(v.title ?? "");
    setFee(v.fee ?? 0); setAdvancePct(v.advancePct ?? 50);
    setTerms(v.terms ?? ""); setScope(v.scope ?? ""); setUsage(v.usage ?? "");
    setBriefLine(v.briefLine ?? "");
    setDeadline(v.deadline ?? ""); setRevisions(v.revisions ?? 1);
    setDueDays(v.dueDays ?? 2); setCancellation(v.cancellation ?? true);
    setSignatures(v.signatures ?? true); setShowHandle(v.showHandle ?? true);
  };
  const resetInputs = () => {
    setCreator(p?.role === "CR" ? p.name : "");
    setClient(p?.role === "BR" ? p.name : "");
    setTitle(""); setFee(0); setAdvancePct(50);
    setTerms("50% UPI advance, balance on posting. 0% commission.");
    setScope(""); setUsage("Organic repost 30 days; paid boost is an add-on. 1 revision included.");
    setBriefLine(""); setAiNote("");
    setDeadline(""); setRevisions(1); setDueDays(2);
    setCancellation(true); setSignatures(true); setShowHandle(true);
  };
  const validateDeal = () => {
    if (!creator.trim()) { onNotice("Add creator / studio name."); return false; }
    if (!client.trim()) { onNotice("Add client / brand name."); return false; }
    if (!title.trim()) { onNotice("Add project title."); return false; }
    if (!(fee > 0)) { onNotice("Add fee."); return false; }
    return true;
  };
  const canCommit = () => {
    const isNew = !flow.editingId || !flow.versions.some((v) => v.id === flow.editingId);
    return !isNew || checkVersionCap(planName, flow.versions.length, onUpgrade, onNotice);
  };
  const commitVersion = () => flow.commit({
    title: "Deal agreement", summary: `${title} · ${inr(fee)}`, body: summary, inputs,
  });
  /* Save (document creation: Free 5/day total, paid unlimited), then
     show only the saved sheet. Internal download/copy do the same. */
  const saveVersion = (after?: () => void) => {
    if (hasUnsavedCustom("deal")) {
      onNotice("Custom colours & font — save them with membership, or pick a template.");
      onUpgrade(); return;
    }
    if (!validateDeal() || !canCommit()) return;
    if (!isPro && docUsesLeft(false) <= 0) { useDocCreation(false, onUpgrade, onNotice); return; }
    requireAuth("Create your free account to save your deal agreement.", () => {
      if (!useDocCreation(isPro, onUpgrade, onNotice)) return;
      if (commitVersion()) { onNotice("Deal agreement saved."); after?.(); }
    });
  };

  const aiDraft = () => {
    const line = briefLine.trim();
    if (!line) { setAiNote("Describe gig in one line."); return; }
    if (!onUseCredit()) {
      setAiNote(`AI limit reached (${creditsUsed}/${creditsLimit}).`);
      return;
    }
    const q = line.toLowerCase();
    const benchmark = /wedding|bridal/.test(q) ? 12000
      : /shoot|photo|campaign/.test(q) ? 6500
      : /tech|phone|gadget/.test(q) ? 4500
      : /fashion|saree|boutique/.test(q) ? 3500
      : /food|café|cafe|restaurant/.test(q) ? 2500 : 3000;
    setTitle(line.replace(/\.$/, ""));
    setFee(benchmark);
    setScope(`1 reel + 2 stories — ${line.replace(/\.$/, "")}\nAgreed window\nRegional captions\n48-hour results`);
    setAiNote(`AI draft (simulated) · benchmark ${inr(benchmark)}.`);
  };

  const polish = () => {
    if (!isPro) { onUpgrade(); return; }
    setTerms("50% UPI advance; balance within 48 hours. Late payment pauses usage. 0% commission.");
    setUsage("Organic repost 30 days. Paid use separate. 1 revision; extras 15%.");
    onNotice("Terms polished (simulated).");
  };

  const downloadA4 = () => {
    if (hasUnsavedCustom("deal")) {
      onNotice("Custom colours & font — save them with membership, or pick a template.");
      onUpgrade(); return;
    }
    const body = [
      `Ref ${ref}`,
      `Prepared by: ${creator || "Creator"}`,
      `Prepared for: ${client || "Client / brand"}`,
      "",
      "SCOPE OF WORK",
      ...scopeLines.map((l, i) => `${i + 1}. ${l}`),
      "",
      `Usage rights & revisions: ${usage} (${revisions} revision${revisions === 1 ? "" : "s"} included)`,
      ...(deadline ? [`Delivery deadline: ${deadline}`] : []),
      "",
      "FEE",
      `Total fee: ${inr(fee)}`,
      `Advance (${advancePct}%): ${inr(advance)}`,
      `Balance on posting: ${inr(balance)}`,
      "Chamber commission: 0% — creator keeps 100%",
      "",
      `Payment terms: ${terms} Balance due within ${dueDays} day${dueDays === 1 ? "" : "s"} of posting.`,
      ...(cancellation ? ["Cancellation: 48h+ before shoot — advance refunded; later, pay for work done."] : []),
      ...(signatures ? [
        "", "",
        `Signature & date: ${creator || "Creator"} ______________________`,
        "",
        `Signature & date: ${client || "Client / brand"} ______________________`,
      ] : []),
    ].join("\n");
    void downloadA4Pdf(`Deal-Sheet-${ref}.pdf`, title || "Deal Sheet", body, textAccent);
    onNotice("Deal sheet A4 PDF downloaded.");
  };

  const sendToUpi = () => {
    onUpiPrefill({ client: client || "Client", title, amount: advance });
    onTab("upi");
    onNotice(`UPI payment checkout ready — ${inr(advance)} advance, 0% commission.`);
  };

  const saveToTracker = () => {
    if (!validateDeal() || !canCommit()) return;
    if (!isPro && docUsesLeft(false) <= 0) { useDocCreation(false, onUpgrade, onNotice); return; }
    requireAuth(
    "Create your free account to save this deal to your tracker.",
    async () => {
      if (!useDocCreation(isPro, onUpgrade, onNotice)) return;
      setSaving(true);
      try {
        await api.createDeal({
          creatorName: creator || p?.name || "Creator",
          businessName: client || "Client / brand",
          title, amount: fee,
          deadline: deadline || new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
          deliverables: scopeLines.join("; ").slice(0, 200) || title,
          usageRights: usage.slice(0, 120), revisions,
          paymentDate: new Date(Date.now() + 9 * 86400000).toISOString().slice(0, 10),
          sessionToken: token,
        });
        invalidate();
        commitVersion();
        onNotice("Deal saved.");
        onOpenDeals();
      } catch { onNotice("Couldn’t save deal."); }
      finally { setSaving(false); }
    });
  };

  /* True A4 page preview: type scales with page width (cqw) and
     shrinks as content grows, so the whole sheet — fee, terms and
     signatures included — is always visible at once. */
  const estLines =
    scopeLines.reduce((n, l) => n + Math.max(1, Math.ceil(l.length / 44)), 0)
    + Math.ceil((title.trim().length || 12) / 30) * 1.6
    + Math.ceil(usage.trim().length / 58) + Math.ceil(terms.trim().length / 58)
    + (creator.length > 22 ? 1 : 0) + (client.length > 22 ? 1 : 0)
    + (deadline ? 1 : 0) + (cancellation ? 1.4 : 0) + 0.8;
  const d = estLines <= 14 ? 1 : estLines <= 18 ? 0.9 : estLines <= 22 ? 0.8
    : estLines <= 27 ? 0.7 : 0.62;
  const cq = (n: number) => `${(n * d).toFixed(2)}cqw`;
  const amount = { fontWeight: 800, fontVariantNumeric: "tabular-nums" as const, whiteSpace: "nowrap" as const };
  const sheet = (
    <div className="deal-sheet" aria-label="Live A4 deal sheet preview"
      style={{ fontFamily: tpl.theme.font }}>
      <span aria-hidden className="absolute inset-x-0 top-0" style={{ height: "1.1cqw", background: colour }} />
      <div className="deal-sheet-inner">
        <div className="flex items-start justify-between" style={{ gap: "4cqw", borderBottom: "2px solid #111111", paddingBottom: "4cqw" }}>
          <div className="min-w-0">
            <p className="font-display" style={{ fontSize: "4.6cqw", fontWeight: 800, lineHeight: 1.15 }}>Chamber of Creators</p>
            <p style={{ fontSize: "2.3cqw", fontWeight: 700, letterSpacing: ".1em", textTransform: "uppercase", color: "#525252", marginTop: "1cqw", lineHeight: 1.5, overflowWrap: "anywhere" }}>
              Official Deal Sheet · A4
            </p>
          </div>
          <p className="font-mono2 shrink-0 text-right" style={{ fontSize: "2.6cqw", fontWeight: 700, lineHeight: 1.45, color: "#525252", overflowWrap: "anywhere" }}>
            Ref<span className="block" style={{ color: "#111111" }}>{ref}</span>
          </p>
        </div>

        <h3 className="font-display" style={{
          fontSize: cq(6.2), fontWeight: 700, lineHeight: 1.18, marginTop: "5cqw",
          overflowWrap: "anywhere", color: title.trim() ? "#111111" : "#a3a3a3",
        }}>
          {title.trim() || "Project title"}
        </h3>
        <span aria-hidden className="block" style={{ width: "14cqw", height: "0.9cqw", borderRadius: 999, background: tpl.theme.secondary, marginTop: "3cqw" }} />

        <div className="grid grid-cols-2" style={{
          gap: "5cqw", marginTop: "4.5cqw", border: "1px solid #e5e5e5",
          borderRadius: "3.5cqw", background: "#fafafa", padding: "4cqw",
        }}>
          <p className="min-w-0">
            <span className="block" style={{ fontSize: "2.7cqw", fontWeight: 800, letterSpacing: ".12em", textTransform: "uppercase", color: "#737373" }}>Prepared by</span>
            <strong className="block" style={{ fontSize: cq(3.9), lineHeight: 1.35, marginTop: "1.2cqw", overflowWrap: "anywhere", color: creator.trim() ? "#111111" : "#a3a3a3" }}>
              {creator.trim() || "Creator / studio"}
            </strong>
            {showHandle && p?.handle && creator === p.name && (
              <span className="font-mono2 block" style={{ fontSize: "2.8cqw", lineHeight: 1.4, color: "#737373", overflowWrap: "anywhere" }}>
                chamberofcreators.in/@{p.handle}
              </span>
            )}
          </p>
          <p className="min-w-0" style={{ borderLeft: "1px solid #e5e5e5", paddingLeft: "5cqw" }}>
            <span className="block" style={{ fontSize: "2.7cqw", fontWeight: 800, letterSpacing: ".12em", textTransform: "uppercase", color: "#737373" }}>Prepared for</span>
            <strong className="block" style={{ fontSize: cq(3.9), lineHeight: 1.35, marginTop: "1.2cqw", overflowWrap: "anywhere", color: client.trim() ? "#111111" : "#a3a3a3" }}>
              {client.trim() || "Client / brand"}
            </strong>
          </p>
        </div>

        <h4 style={{ fontSize: "3.1cqw", fontWeight: 800, letterSpacing: ".18em", textTransform: "uppercase", color: textAccent, marginTop: "5.5cqw" }}>
          Scope of work
        </h4>
        {scopeLines.length ? (
          <ol className="list-decimal" style={{ fontSize: cq(3.9), lineHeight: 1.55, marginTop: "2cqw", paddingLeft: "5.5cqw" }}>
            {scopeLines.map((l, i) => (
              <li key={i} style={{ marginTop: i ? "1.1cqw" : 0, overflowWrap: "anywhere" }}>{l}</li>
            ))}
          </ol>
        ) : (
          <p style={{ fontSize: cq(3.9), lineHeight: 1.55, marginTop: "2cqw", color: "#a3a3a3" }}>
            Add scope — one deliverable per line.
          </p>
        )}

        <p style={{ fontSize: cq(3.8), lineHeight: 1.55, marginTop: "4cqw", overflowWrap: "anywhere" }}>
          <strong>Usage rights &amp; revisions:</strong>{" "}
          <span style={{ color: usage.trim() ? "#262626" : "#a3a3a3" }}>{usage.trim() || "—"}</span>
          {" "}({revisions} revision{revisions === 1 ? "" : "s"} included)
          {deadline && <span className="block" style={{ marginTop: "1.2cqw" }}><strong>Delivery deadline:</strong> {deadline}</span>}
        </p>

        <dl style={{
          marginTop: "4.5cqw", border: "1px solid #e5e5e5", borderRadius: "3.5cqw",
          background: "#fafafa", padding: "4cqw", fontSize: cq(3.9), lineHeight: 1.4,
        }}>
          <div className="flex items-baseline justify-between" style={{ gap: "4cqw", paddingBottom: "2.2cqw", borderBottom: "1px solid #e5e5e5" }}>
            <dt style={{ fontWeight: 700 }}>Total fee</dt>
            <dd style={{ ...amount, fontSize: cq(4.6), color: textAccent }}>{inr(fee)}</dd>
          </div>
          <div className="flex items-baseline justify-between" style={{ gap: "4cqw", paddingTop: "2.2cqw" }}>
            <dt style={{ color: "#525252" }}>Advance ({advancePct}%)</dt>
            <dd style={amount}>{inr(advance)}</dd>
          </div>
          <div className="flex items-baseline justify-between" style={{ gap: "4cqw", paddingTop: "1.4cqw" }}>
            <dt style={{ color: "#525252" }}>Balance on posting</dt>
            <dd style={amount}>{inr(balance)}</dd>
          </div>
          <div className="flex items-baseline justify-between" style={{ gap: "4cqw", marginTop: "2.4cqw", paddingTop: "2.4cqw", borderTop: "1px solid #e5e5e5" }}>
            <dt style={{ fontWeight: 800 }}>Chamber commission</dt>
            <dd style={{ ...amount, color: "#15803d" }}>0% · ₹0</dd>
          </div>
        </dl>

        <p style={{ fontSize: cq(3.8), lineHeight: 1.55, marginTop: "4cqw", overflowWrap: "anywhere" }}>
          <strong>Payment terms:</strong>{" "}
          <span style={{ color: terms.trim() ? "#262626" : "#a3a3a3" }}>{terms.trim() || "—"}</span>
          {" "}Balance due within {dueDays} day{dueDays === 1 ? "" : "s"} of posting.
          {cancellation && (
            <span className="block" style={{ marginTop: "1.2cqw" }}>
              <strong>Cancellation:</strong> 48h+ before shoot — advance refunded; later, pay for work done.
            </span>
          )}
        </p>

        {signatures && (
        <div className="grid grid-cols-2" style={{ gap: "8cqw", marginTop: "auto", paddingTop: "9cqw", fontSize: cq(3.8), lineHeight: 1.4 }}>
          <p className="min-w-0" style={{ borderTop: "1.5px solid #111111", paddingTop: "2cqw", overflowWrap: "anywhere" }}>
            {creator.trim() || "Creator"}
            <span className="block" style={{ fontSize: "2.8cqw", color: "#737373" }}>Signature &amp; date</span>
          </p>
          <p className="min-w-0" style={{ borderTop: "1.5px solid #111111", paddingTop: "2cqw", overflowWrap: "anywhere" }}>
            {client.trim() || "Client / brand"}
            <span className="block" style={{ fontSize: "2.8cqw", color: "#737373" }}>Signature &amp; date</span>
          </p>
        </div>
        )}

        <p className="text-center" style={{
          marginTop: "5cqw", paddingTop: "3cqw", borderTop: "1px solid #e5e5e5",
          fontSize: "2.3cqw", fontWeight: 600, color: "#737373", lineHeight: 1.5, overflowWrap: "anywhere",
        }}>
          Created with Chamber of Creators · chamberofcreators.in
        </p>
      </div>
    </div>
  );

  if (flow.mode === "view") {
    return (
      <ToolViewShell title="Deal agreement" subtitle={`${title} · ${inr(fee)} · advance ${inr(advance)}`}
        onEdit={flow.edit}
        onCreateNew={() => flow.createNew(resetInputs)}
        onDownload={downloadA4} downloadLabel="Download deal agreement A4 PDF"
        onShare={() => { void shareOrCopy("Deal agreement", summary, onNotice); }}
        shareLabel="Share deal agreement"
        extra={(
          <>
            <button type="button" onClick={sendToUpi} aria-label="Collect UPI advance" title="Collect UPI advance"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] shadow-sm">
              <QrCode size={17} aria-hidden />
            </button>
            <button type="button" onClick={saveToTracker} disabled={saving} aria-label="Save deal to tracker" title="Save deal to tracker"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] shadow-sm disabled:opacity-60">
              <FileText size={17} aria-hidden />
            </button>
          </>
        )}
        versionsBar={(
          <VersionChips title="Deal agreement" versions={flow.versions}
            selectedId={flow.selected?.id ?? null} planName={planName}
            onSelect={(v) => flow.select(v, applyInputs)}
            onDelete={(v) => flow.remove(v, applyInputs, resetInputs)} />
        )}>
        <ToolSectionLabel hint="· A4 · saved sheet">Preview</ToolSectionLabel>
        <div className="mx-auto mt-2 w-full" style={{ maxWidth: 520 }}>{sheet}</div>
      </ToolViewShell>
    );
  }

  return (
    <div>
      <div className="rounded-3xl p-5 text-white" style={{ background: "linear-gradient(120deg,#111111,#7a2d12 60%,#ea580c 135%)" }}>
        <p className="flex items-center gap-2 text-sm font-extrabold">
          <Sparkles size={17} /> AI draft
          <span className="ml-auto rounded-full bg-white/20 px-2.5 py-1 text-xs font-bold">{aiQuotaLabel(creditsUsed, creditsLimit)}</span>
        </p>
        <p className="mt-1.5 text-sm leading-relaxed text-white/90">
          One line. AI drafts scope and rate.
        </p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <input aria-label="Describe the gig in one line" value={briefLine}
            onChange={(e) => setBriefLine(e.target.value)}
            placeholder="e.g. Café launch reel in Indiranagar this weekend"
            className="min-w-0 flex-1 rounded-full border border-white/30 bg-white/95 px-4 py-2.5 text-sm text-[#111111]" />
          <button type="button" onClick={aiDraft}
            className="shrink-0 rounded-full bg-white px-5 py-2.5 text-sm font-extrabold text-[#c2410c]">
            Draft with AI
          </button>
        </div>
        {aiNote && <p role="status" className="rise mt-3 rounded-2xl bg-white/15 px-3.5 py-2.5 text-sm font-semibold">{aiNote}</p>}
      </div>

      <div className="mt-5 grid items-start gap-5 lg:grid-cols-2">
        <form className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5"
          aria-label="Deal agreement form" onSubmit={(e) => e.preventDefault()}>
          <ToolSectionLabel>Editor</ToolSectionLabel>
          <h2 className="mt-1 font-display text-xl font-semibold">Deal agreement</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Field label="Creator / studio">
              <input {...FIELDS.createDeal.creatorName} aria-label="Creator or studio name" className={inputCls} value={creator}
                onChange={(e) => setCreator(e.target.value)} placeholder="e.g. Divya S." />
            </Field>
            <Field label="Client / brand">
              <input {...FIELDS.createDeal.businessName} aria-label="Client or brand name" className={inputCls} value={client}
                onChange={(e) => setClient(e.target.value)} placeholder="e.g. Café Aroma, Indiranagar" />
            </Field>
            <div className="sm:col-span-2">
              <Field label="Project title">
                <input {...FIELDS.createDeal.title} aria-label="Project title" className={inputCls} value={title}
                  onChange={(e) => setTitle(e.target.value)} />
              </Field>
            </div>
            <Field label="Fee (₹)">
              <input {...FIELDS.createDeal.amount} aria-label="Fee in rupees" className={inputCls} value={fee}
                onChange={(e) => setFee(Math.max(0, Number(e.target.value) || 0))} />
            </Field>
            <Field label="Advance %">
              <input aria-label="Advance percentage" type="number" className={inputCls} value={advancePct}
                onChange={(e) => setAdvancePct(Math.min(100, Math.max(0, Number(e.target.value) || 0)))} />
            </Field>
            <div className="sm:col-span-2">
              <Field label="Payment terms">
                <input aria-label="Payment terms" className={inputCls} value={terms}
                  onChange={(e) => setTerms(e.target.value)} />
              </Field>
            </div>
            <div className="sm:col-span-2">
              <Field label="Scope / deliverables (one per line)">
                <textarea aria-label="Scope and deliverables" className={inputCls} rows={4} value={scope}
                  onChange={(e) => setScope(e.target.value)} />
              </Field>
            </div>
            <div className="sm:col-span-2">
              <Field label="Usage rights & revisions">
                <textarea aria-label="Usage rights and revisions" className={inputCls} rows={2} value={usage}
                  onChange={(e) => setUsage(e.target.value)} />
              </Field>
            </div>
            <div className="sm:col-span-2">{tpl.picker}</div>
          </div>
          <ProOptions hint="terms on the sheet">
            <Field label="Delivery deadline">
              <input aria-label="Delivery deadline" type="date" className={inputCls} value={deadline}
                onChange={(e) => setDeadline(e.target.value)} />
            </Field>
            <Field label="Revisions included">
              <input {...FIELDS.createDeal.revisions} aria-label="Revisions included" className={inputCls} value={revisions}
                onChange={(e) => setRevisions(Math.min(10, Math.max(0, Number(e.target.value) || 0)))} />
            </Field>
            <Field label="Balance due (days after posting)">
              <input aria-label="Balance due in days after posting" type="number" className={inputCls} value={dueDays}
                onChange={(e) => setDueDays(Math.min(60, Math.max(0, Number(e.target.value) || 0)))} />
            </Field>
            <ProToggle label="Cancellation clause" hint="48h+ refund rule on the sheet"
              checked={cancellation} onChange={setCancellation} />
            <ProToggle label="Signature lines" hint="Both parties sign & date"
              checked={signatures} onChange={setSignatures} />
            <ProToggle label="Show my Chamber handle" hint="Under your name, when signed in"
              checked={showHandle} onChange={setShowHandle} />
          </ProOptions>
          <button type="button" onClick={polish}
            className="mt-4 flex w-full items-center gap-2.5 rounded-2xl border border-[var(--border)] px-3.5 py-3 text-left text-sm font-bold">
            <Sparkles size={17} style={{ color: "var(--accent)" }} />
            <span className="flex-1">Polish terms with AI
              <span className="block text-[13px] font-semibold text-[var(--dim)]">
                {isPro ? "Included" : "Membership tool"}
              </span>
            </span>
            {!isPro && <Crown size={16} style={{ color: "var(--gold)" }} />}
          </button>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            <button type="button" onClick={() => saveVersion(downloadA4)}
              className="inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-3 text-sm font-extrabold"
              style={{ background: "var(--text)", color: "var(--bg)" }}>
              <Download size={15} /> Download A4 PDF
            </button>
            <button type="button" onClick={() => saveVersion(() => { void shareOrCopy("Deal agreement", summary, onNotice); })}
              className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[var(--border)] px-4 py-3 text-sm font-bold">
              <Copy size={15} /> Copy summary
            </button>
            <button type="button" onClick={sendToUpi}
              className="cta-gradient inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-3 text-sm font-extrabold">
              <QrCode size={15} /> Collect UPI
            </button>
            <button type="button" onClick={saveToTracker} disabled={saving}
              className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[var(--border)] px-4 py-3 text-sm font-bold disabled:opacity-60">
              <FileText size={15} /> {saving ? "Saving…" : "Save deal"}
            </button>
          </div>
          <SaveBar label={flow.editingId ? "Save changes" : "Save deal agreement"}
            onSave={() => saveVersion()}
            onBackToSaved={flow.versions.length ? () => flow.selected && flow.select(flow.selected, applyInputs) : undefined}
            hint={`Saved ${flow.versions.length}/${flow.cap} versions · ${isPro ? "document creations unlimited" : `${docUsesLeft(false)}/5 free document creations left today`}`} />
          <p className="mt-3 text-xs leading-relaxed text-[var(--dim)]">
            Direct UPI = 0% commission.
          </p>
        </form>

        <div className="lg:sticky lg:top-24">
          <p className="mb-2 text-center text-xs font-extrabold uppercase tracking-wide text-[var(--dim)]" role="status">Preview · Deal sheet · A4 · Live</p>
          <div className="mx-auto w-full" style={{ maxWidth: 520 }}>{sheet}</div>
        </div>
      </div>
    </div>
  );
}

/* ================= UPI payment ================= */

type UpiInputs = {
  client: string; title: string; amount: number; upiId: string;
  payType?: string; dueDate?: string; payerNote?: string; fixedAmount?: boolean;
};

function UpiCheckout(props: StudioProps) {
  const { data, signedIn, token, requireAuth, onNotice, onUpgrade, planName, invalidate, upiPrefill, isPro } = props;
  const tpl = useToolTemplate({
    toolKey: "upi", label: "UPI payment", isPro, onUpgrade, onNotice,
  });
  const p = signedIn ? data.profile : null;
  const flow = useToolVersions("upi", planName, onUpgrade, onNotice, !!p?.upiId && !upiPrefill);
  const restored = !upiPrefill ? flow.selected?.inputs as UpiInputs | undefined : undefined;
  const [client, setClient] = useState(upiPrefill?.client ?? restored?.client ?? "");
  const [title, setTitle] = useState(upiPrefill?.title ?? restored?.title ?? (p?.upiId ? "Advance" : "Weekend launch reel — advance"));
  const [amount, setAmount] = useState(upiPrefill?.amount ?? restored?.amount ?? (p?.upiId ? 0 : 2500));
  const [upiId, setUpiId] = useState(restored?.upiId ?? p?.upiId ?? "");
  const [payType, setPayType] = useState(restored?.payType ?? "Advance");
  const [dueDate, setDueDate] = useState(restored?.dueDate ?? "");
  const [payerNote, setPayerNote] = useState(restored?.payerNote ?? "");
  const [fixedAmount, setFixedAmount] = useState(restored?.fixedAmount ?? true);
  const [verified, setVerified] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const payee = p?.name ?? "Creator";
  const effectiveUpi = upiId.trim();
  const upiValid = /^[a-zA-Z0-9.\-_]{2,}@[a-zA-Z][a-zA-Z0-9]{1,}$/.test(effectiveUpi);
  // Real UPI QR payload: any UPI app scanning it pays this ID directly.
  const upiPayload = upiValid
    ? `upi://pay?pa=${encodeURIComponent(effectiveUpi)}&pn=${encodeURIComponent(payee)}${fixedAmount && amount > 0 ? `&am=${amount.toFixed(2)}` : ""}&cu=INR&tn=${encodeURIComponent(payerNote.trim() || title.trim() || "Chamber advance")}`
    : "";
  const payLink = upiPayload || `https://chamberofcreators.in/pay/${p?.handle ?? "creator"}?amount=${amount}&note=${encodeURIComponent(title)}`;
  const inputs: UpiInputs = { client, title, amount, upiId, payType, dueDate, payerNote, fixedAmount };
  const applyInputs = (raw: unknown) => {
    const v = raw as UpiInputs;
    setClient(v.client ?? ""); setTitle(v.title ?? "Advance");
    setAmount(v.amount ?? 0); setUpiId(v.upiId ?? p?.upiId ?? "");
    setPayType(v.payType ?? "Advance"); setDueDate(v.dueDate ?? "");
    setPayerNote(v.payerNote ?? ""); setFixedAmount(v.fixedAmount ?? true);
    setVerified(false); setFormError("");
  };
  const resetInputs = () => {
    setClient(""); setTitle(""); setAmount(0);
    setPayType("Advance"); setDueDate(""); setPayerNote(""); setFixedAmount(true);
    setUpiId(p?.upiId ?? upiId);
    setVerified(false); setFormError("");
  };
  useEffect(() => {
    if (upiPrefill) { flow.setEditingId(null); flow.setMode("edit"); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const pendingUpiRef = useRef("");
  useEffect(() => {
    if (!signedIn || !p || !token || !pendingUpiRef.current) return;
    const next = pendingUpiRef.current;
    pendingUpiRef.current = "";
    void api.updateUpi({ upiId: next, sessionToken: token })
      .then(() => invalidate())
      .catch(() => onNotice("Saved here — add UPI ID in profile to persist it."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedIn, p?.chamberId, token]);
  const validateUpi = () => {
    if (!client.trim()) { setFormError("Add the client's name first."); return false; }
    if (!title.trim()) { setFormError("Add a project / advance title."); return false; }
    if (amount <= 0) { setFormError("Add an advance amount first."); return false; }
    if (!upiValid) { setFormError("Add a valid UPI ID first."); return false; }
    setFormError("");
    return true;
  };
  const commitVersion = () => flow.commit({
    title: "UPI payment",
    summary: `${inr(amount)} · ${client} · ${effectiveUpi}`,
    body: `${title}\nClient: ${client}\n${payType}: ${fixedAmount ? inr(amount) : "any amount"}${dueDate ? ` · due ${dueDate}` : ""}\nUPI: ${effectiveUpi}\nPay: ${upiPayload}\n0% commission — creator keeps 100%.`,
    inputs,
  });
  const saveVersion = (after?: () => void) => {
    if (hasUnsavedCustom("upi")) {
      onNotice("Custom colours & font — save them with membership, or pick a template.");
      onUpgrade(); return;
    }
    if (!validateUpi()) return;
    const isNew = !flow.editingId || !flow.versions.some((v) => v.id === flow.editingId);
    if (isNew && !checkVersionCap(planName, flow.versions.length, onUpgrade, onNotice)) return;
    requireAuth("Create your free account to save your UPI payment QR.", async () => {
      try {
        if (signedIn && p && effectiveUpi !== (p.upiId ?? "")) {
          await api.updateUpi({ upiId: effectiveUpi, sessionToken: token });
          invalidate();
        } else if (!signedIn) pendingUpiRef.current = effectiveUpi;
      } catch (err) {
        onNotice(err instanceof Error ? err.message : "Couldn't save UPI ID.");
        return;
      }
      if (commitVersion()) { onNotice("UPI payment saved."); after?.(); }
    });
  };
  const downloadPng = () => {
    if (hasUnsavedCustom("upi")) {
      onNotice("Custom colours & font — save them with membership, or pick a template.");
      onUpgrade(); return;
    }
    if (!upiPayload) { onNotice("Add UPI ID first."); return; }
    const canvas = document.createElement("canvas");
    canvas.width = 1748; canvas.height = 2480; // A5 stand, 300 dpi
    const g = canvas.getContext("2d");
    if (!g) { onNotice("PNG export isn't available in this browser."); return; }
    g.scale(1748 / 900, 1748 / 900);
    g.fillStyle = "#ffffff"; g.fillRect(0, 0, 900, 1277);
    g.fillStyle = tpl.theme.primary; g.fillRect(0, 0, 900, 16);
    g.fillStyle = tpl.theme.secondary; g.fillRect(0, 16, 900, 8);
    g.fillStyle = "#111111"; g.textAlign = "center";
    g.font = `700 40px ${tpl.theme.font}`;
    g.fillText(payee.slice(0, 34), 450, 105);
    g.font = "600 30px system-ui, sans-serif"; g.fillStyle = "#525252";
    g.fillText(title.slice(0, 44), 450, 155);
    drawQrToCanvas(g, upiPayload, 210, 205, 480);
    g.fillStyle = tpl.theme.primary; g.font = `700 58px ${tpl.theme.font}`;
    g.fillText(inr(amount), 450, 790);
    g.font = "600 30px monospace"; g.fillStyle = "#525252";
    g.fillText(effectiveUpi, 450, 855);
    g.font = "600 26px system-ui, sans-serif";
    g.fillText("0% commission · Created with Chamber of Creators", 450, 1130);
    g.fillText("chamberofcreators.in", 450, 1178);
    canvas.toBlob((blob) => {
      if (!blob) { onNotice("Couldn't create the PNG."); return; }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = "UPI-payment-QR.png";
      document.body.appendChild(a); a.click(); a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      onNotice("UPI QR downloaded · A5 stand 1748×2480.");
    }, "image/png");
  };

  const simulate = () => requireAuth(
    "Sign up to verify receipts.",
    async () => {
      /* Same validation as save: no receipt verification (or UPI ID
         clearing) with an empty/invalid UPI ID. */
      if (!validateUpi()) return;
      setBusy(true);
      try {
        const nextUpi = upiId.trim();
        if (nextUpi !== (p?.upiId ?? "")) {
          await api.updateUpi({ upiId: nextUpi, sessionToken: token });
        }
        await api.recordUpiReceipt({ clientName: client.trim(), title: title.trim(), amount, sessionToken: token });
        invalidate(); setVerified(true);
        if (upiValid) commitVersion();
      } catch (err) {
        onNotice(err instanceof Error ? err.message : "Couldn't verify the receipt. Try again.");
      } finally { setBusy(false); }
    });

  const paymentCard = (showActions: boolean) => (
<div className="tool-tpl rise relative overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 text-center"
  style={{ ...tpl.style, borderTop: `4px solid ${tpl.theme.primary}`, fontFamily: tpl.theme.font }}>
        {verified && <Confetti pieces={30} />}
        <p className="eyebrow">Payee</p>
        <div className="mt-2 flex items-center justify-center gap-2.5">
          <PersonAvatar name={payee} size={40} gender={p ? shownGender(p.gender, p.showGender) : null} />
          <div className="text-left">
            <p className="font-display font-bold leading-tight">{payee}</p>
            <p className="font-mono2 text-xs text-[var(--dim)]">
              {p?.handle ? `chamberofcreators.in/@${p.handle}` : p?.chamberId ?? "Claim handle"}
            </p>
          </div>
        </div>
        <div className="mt-4 flex justify-center">
          {upiPayload
            ? <RealQr value={upiPayload} size={190} label={`UPI QR code to pay ${effectiveUpi}${amount > 0 ? ` ${inr(amount)}` : ""}`} />
            : (
              <div className="flex h-[190px] w-[190px] items-center justify-center rounded-xl border-2 border-dashed border-[var(--border)] p-4 text-center text-xs font-bold text-[var(--dim)]" role="status">
                Add UPI ID for QR
              </div>
            )}
        </div>
        <p className="mx-auto mt-2 max-w-xs text-xs font-semibold leading-relaxed text-[var(--dim)]" role="status">
          {upiPayload
            ? `Pays ${effectiveUpi}${amount > 0 ? ` ${inr(amount)}` : ""} direct.`
            : "Add a real UPI ID."}
        </p>
        <p className="font-display mt-3 text-3xl font-semibold">{fixedAmount ? inr(amount) : "Any amount"}</p>
        <p className="text-sm font-semibold text-[var(--dim)]">
          {payType}{title ? ` · ${title}` : ""}{client ? ` · ${client}` : ""}
          {dueDate ? ` · due ${dueDate}` : ""}
        </p>
        {payerNote.trim() && <p className="mt-1 text-xs font-semibold text-[var(--dim)]">Note: {payerNote.trim()}</p>}
        <div className="mt-4 flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--bg)] py-1.5 pl-4 pr-1.5">
          <span className="font-mono2 min-w-0 flex-1 truncate text-left text-sm font-bold">{effectiveUpi || "Add your UPI ID"}</span>
          {showActions && <button type="button" onClick={async () => onNotice(!upiValid ? "Add UPI ID first." : await copyText(effectiveUpi) ? "UPI ID copied." : "Couldn’t copy.")}
            className="inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-xs font-extrabold"
            style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
            <Copy size={13} /> Copy UPI
          </button>}
        </div>
        {showActions && <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <button type="button" onClick={() => saveVersion(() => { void copyText(payLink).then((ok) => onNotice(ok ? "Payment link copied." : "Couldn’t copy.")); })}
            className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[var(--border)] px-4 py-3 text-sm font-bold">
            <Link2 size={15} /> Copy link
          </button>
          <button type="button" onClick={simulate} disabled={busy}
            className="cta-gradient inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-3 text-sm font-extrabold disabled:opacity-60">
            <BadgeCheck size={15} /> {busy ? "Verifying…" : "Verify receipt"}
          </button>
        </div>}
        {verified && (
          <p role="status" className="rise mt-4 rounded-2xl px-4 py-3 text-sm font-bold"
            style={{ background: "var(--green-soft)", color: "var(--green)" }}>
            ✓ Verified (simulated). {inr(amount)} received. Commission ₹0.
          </p>
        )}
        <p className="mt-3 flex items-center justify-center gap-1.5 text-xs font-semibold text-[var(--dim)]">
          <ShieldCheck size={14} style={{ color: "var(--green)" }} />
          Direct UPI · 0% commission
        </p>
      </div>
  );

  if (flow.mode === "view") {
    return (
      <ToolViewShell title="UPI payment" subtitle={`${inr(amount)} · ${title}${client ? ` · ${client}` : ""}`}
        onEdit={flow.edit}
        onCreateNew={() => flow.createNew(resetInputs)}
        onDownload={downloadPng} downloadLabel="Download UPI QR · A5 stand PNG"
        onShare={() => { void shareOrCopy("UPI payment", `${title} — ${inr(amount)}\nPay ${effectiveUpi}: ${upiPayload || payLink}`, onNotice); }}
        shareLabel="Share UPI payment"
        extra={(
          <button type="button" onClick={simulate} disabled={busy} aria-label="Verify receipt" title="Verify receipt"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] shadow-sm disabled:opacity-60">
            <BadgeCheck size={17} aria-hidden />
          </button>
        )}
        versionsBar={(
          <VersionChips title="UPI payment" versions={flow.versions}
            selectedId={flow.selected?.id ?? null} planName={planName}
            onSelect={(v) => flow.select(v, applyInputs)}
            onDelete={(v) => flow.remove(v, applyInputs, resetInputs)} />
        )}>
        <div className="mx-auto max-w-md">
          <ToolSectionLabel hint="· saved QR">Preview</ToolSectionLabel>
          <div className="mt-2">{paymentCard(false)}</div>
          {tpl.picker}
        </div>
      </ToolViewShell>
    );
  }

  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <form className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5"
        aria-label="UPI payment checkout form" onSubmit={(e) => e.preventDefault()}>
        <ToolSectionLabel>Editor</ToolSectionLabel>
        <p className="eyebrow mt-1">UPI payment</p>
        <h2 className="mt-1 font-display text-2xl font-semibold">Collect advance. Keep 100%.</h2>
        <p className="mt-1.5 text-sm leading-relaxed text-[var(--dim)]">
          Client scans. Money goes direct to you. <strong className="text-[var(--text)]">0% commission</strong>.
        </p>
        <div className="mt-4 grid gap-3">
          <Field label="Client name">
            <input {...FIELDS.recordUpiReceipt.clientName} aria-label="Client name" className={inputCls} value={client}
              onChange={(e) => setClient(e.target.value)} placeholder="e.g. Café Aroma, Indiranagar" />
          </Field>
          <Field label="Project / advance title">
            <input {...FIELDS.recordUpiReceipt.title} aria-label="Project or advance title" className={inputCls} value={title}
              onChange={(e) => setTitle(e.target.value)} />
          </Field>
          <Field label="Advance amount (₹)">
            <input {...FIELDS.recordUpiReceipt.amount} aria-label="Advance amount in rupees" className={inputCls} value={amount}
              onChange={(e) => setAmount(Math.max(0, Number(e.target.value) || 0))} />
          </Field>
          <Field label="Your UPI ID (for payouts)">
            <input {...FIELDS.updateUpi.upiId} aria-label="Your UPI ID" className={`${inputCls} font-mono2`} value={upiId}
              onChange={(e) => setUpiId(e.target.value)} placeholder="yourname@okhdfcbank" />
          </Field>
        </div>
        {formError && <p role="alert" className="mt-3 text-sm font-semibold" style={{ color: "var(--rose)" }}>{formError}</p>}
        <dl className="mt-4 space-y-1.5 rounded-2xl bg-[var(--surface2)] p-4 text-sm">
          <div className="flex justify-between"><dt className="text-[var(--dim)]">Advance total</dt><dd className="font-mono2 font-bold">{inr(amount)}</dd></div>
          <div className="flex justify-between"><dt className="text-[var(--dim)]">Chamber Commission (0%)</dt><dd className="font-mono2 font-bold" style={{ color: "var(--green)" }}>₹0</dd></div>
          <div className="flex justify-between border-t border-[var(--border)] pt-2 text-base">
            <dt className="font-display font-bold">You Receive (100%)</dt>
            <dd className="font-mono2 font-extrabold" style={{ color: "var(--green)" }}>{inr(amount)}</dd>
          </div>
        </dl>
        <ProOptions hint="how the QR collects">
          <Field label="Payment type">
            <select aria-label="Payment type" className={inputCls} value={payType}
              onChange={(e) => setPayType(e.target.value)}>
              {["Advance", "Full payment", "Balance", "Booking fee"].map((x) => (
                <option key={x} value={x}>{x}</option>
              ))}
            </select>
          </Field>
          <Field label="Due date">
            <input aria-label="Payment due date" type="date" className={inputCls} value={dueDate}
              onChange={(e) => setDueDate(e.target.value)} />
          </Field>
          <Field label="Note shown to payer">
            <input aria-label="Note shown to payer" className={inputCls} value={payerNote}
              onChange={(e) => setPayerNote(e.target.value)} placeholder="e.g. Weekend reel advance" />
          </Field>
          <ProToggle label="Fixed amount in QR" hint="Off = payer enters the amount"
            checked={fixedAmount} onChange={setFixedAmount} />
        </ProOptions>
        {tpl.picker}
        <div className="mt-4">
<PaymentChoice amount={amount} />
        </div>
        <SaveBar label={flow.editingId ? "Save changes" : "Save UPI payment"}
          onSave={() => saveVersion()}
          onBackToSaved={flow.versions.length ? () => flow.selected && flow.select(flow.selected, applyInputs) : undefined}
          hint={`Saved ${flow.versions.length}/${flow.cap} versions per tool`} />
      </form>

      <div className="lg:sticky lg:top-24">
        <p className="mb-2 text-xs font-extrabold uppercase tracking-wide text-[var(--dim)]" role="status">Preview · Live QR — updates as you type</p>
        {paymentCard(true)}
      </div>
    </div>
  );
}

/* ================= Creative Card Studio ================= */

type CCardCustom = { primary: string; secondary: string; font: string };
type CCardInputs = {
  name: string; tagline: string; handle: string; upiId: string; edition: number;
  collabPref: "paid-only" | "barter-only" | "paid-barter"; brandOff: boolean;
  custom?: CCardCustom | null;
  showContact?: boolean; showSeal?: boolean; showCollab?: boolean;
};

function CCardStudio(props: StudioProps) {
  const [showAllEditions, setShowAllEditions] = useState(false);
  const { data, signedIn, isPro, planName, token, requireAuth, onNotice, onUpgrade, onUseCredit, creditsUsed, creditsLimit, invalidate } = props;
  const p = signedIn ? data.profile : null;
  const flow = useToolVersions("ccard", planName, onUpgrade, onNotice, signedIn);
  const restored = flow.selected?.inputs as CCardInputs | undefined;
  // Guest draft (typed before sign-up, or handle picked in Free Tools)
  // survives the OTP gate and is restored here.
  const draft = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem("coc-ccard-draft") ?? "{}") as
        { name?: string; tagline?: string; handle?: string; upiId?: string; edition?: number; pendingSave?: boolean; brandOff?: boolean; collabPref?: "paid-only" | "barter-only" | "paid-barter" };
    } catch { return {}; }
  }, []);
  const [name, setName] = useState(restored?.name ?? p?.name ?? draft.name ?? "");
  const [tagline, setTagline] = useState(restored?.tagline ?? p?.tagline ?? draft.tagline ?? "");
  const [handle, setHandle] = useState(restored?.handle ?? p?.handle ?? draft.handle ?? "");
  const [upiId, setUpiId] = useState(restored?.upiId ?? p?.upiId ?? draft.upiId ?? "");
  const [edition, setEdition] = useState(restored?.edition ?? p?.template ?? draft.edition ?? 0);
  const [collabPref, setCollabPref] = useState<"paid-only" | "barter-only" | "paid-barter">(restored?.collabPref ?? p?.collabPref ?? "paid-barter");
  const [showContact, setShowContact] = useState(restored?.showContact ?? true);
  const [showSeal, setShowSeal] = useState(restored?.showSeal ?? true);
  const [showCollab, setShowCollab] = useState(restored?.showCollab ?? true);
  const [saving, setSaving] = useState(false);
  const baseTpl = CARD_TEMPLATES[edition] ?? CARD_TEMPLATES[0]!;
  /* Three best editions + Custom beside them (crown): preview custom
     colours + font free, saving custom asks for membership. No
     Brand Kit panel on this tool. */
  const [custom, setCustom] = useState<CCardCustom | null>(restored?.custom ?? null);
  const [customOpen, setCustomOpen] = useState(false);
  const [openColour, setOpenColour] = useState<"primary" | "secondary" | null>(null);
  const tpl = custom
    ? {
        name: "Custom", bg: custom.primary, fg: readableOn(custom.primary),
        accent: custom.secondary, font: custom.font,
      }
    : { ...baseTpl, font: "'Sora', system-ui, sans-serif" };
  const openCustom = () => {
    if (!custom) {
      /* Default edition is the home demo gradient — custom starts from
         its ink colour, since the palette picker works in solids. */
      setCustom({
        primary: baseTpl.bg.startsWith("#") ? baseTpl.bg : "#111111",
        secondary: baseTpl.accent, font: "'Sora', system-ui, sans-serif",
      });
    }
    setCustomOpen(true);
  };
  const editCustom = (patch: Partial<CCardCustom>) =>
    setCustom((c) => c ? { ...c, ...patch } : c);
  const saveCustom = () => {
    if (!isPro) {
      onNotice("Custom colours & font — save them with membership.");
      onUpgrade();
      return;
    }
    setCustomOpen(false);
    onNotice("Custom card ready — tap Save C-Card to keep it.");
  };
  const displayName = name.trim() || p?.name || "Your Name";
  const displayHandle = handle.trim().toLowerCase() || p?.handle || "yourhandle";
  const genderShown = p ? shownGender(p.gender, p.showGender) : null;

  const pickEdition = (i: number) => {
    if (i >= FREE_CARD_EDITIONS && !isPro) { onUpgrade(); return; }
    setEdition(i);
    setCustom(null);
    setCustomOpen(false);
    /* The edition the user just tapped must be what the preview
       shows — pause the applied Brand Kit for this card. */
  };
  const inputs: CCardInputs = {
    name: displayName, tagline, handle, upiId, edition, collabPref, brandOff: false, custom,
    showContact, showSeal, showCollab,
  };
  const applyInputs = (raw: unknown) => {
    const v = raw as CCardInputs;
    setName(v.name ?? p?.name ?? ""); setTagline(v.tagline ?? "");
    setHandle(v.handle ?? p?.handle ?? ""); setUpiId(v.upiId ?? p?.upiId ?? "");
    setEdition(v.edition ?? 0); setCollabPref(v.collabPref ?? "paid-barter");
    setShowContact(v.showContact ?? true); setShowSeal(v.showSeal ?? true);
    setShowCollab(v.showCollab ?? true);
    setCustom(v.custom ?? null); setCustomOpen(false);
  };
  const resetInputs = () => {
    setName(p?.name ?? name); setTagline("");
    setHandle(p?.handle ?? handle); setUpiId(p?.upiId ?? upiId);
    setEdition(0); setCustom(null); setCustomOpen(false);
    setShowContact(true); setShowSeal(true); setShowCollab(true);
  };

  const aiBio = () => {
    if (!onUseCredit()) {
      onNotice(`Chamber AI limit reached (${creditsUsed}/${creditsLimit} runs). Membership raises the limit.`);
      return;
    }
    const cat = p?.category ?? "Regional";
    const city = p?.city ?? "Bengaluru";
    const lang = p?.language ?? "Kannada";
    setTagline(`${p?.craft ?? cat} · ${p?.area || city} · ${lang} — ${p?.services?.length ? p.services.join(", ") : "verified work"}, keep 100%`);
    onNotice("Bio drafted (simulated).");
  };

  const doSave = async (profile: NonNullable<typeof p>, fields: {
    name: string; tagline: string; handle: string; upiId: string; edition: number;
    collabPref?: "paid-only" | "barter-only" | "paid-barter"; brandOff?: boolean;
    custom?: CCardCustom | null;
  }, opts?: { silent?: boolean; after?: () => void }) => {
    setSaving(true);
    try {
      await api.saveProfile({
        role: profile.role === "BR" ? "BR" : "CR",
        name: fields.name.trim() || profile.name, city: profile.city,
        category: profile.category, language: profile.language,
        tagline: fields.tagline.trim().slice(0, 120), template: fields.edition,
        showRate: profile.showRate, showScore: profile.showScore,
        gender: profile.gender, showGender: profile.showGender, genderMode: "keep",
        ...(fields.handle.trim() ? { handle: fields.handle.trim().toLowerCase() } : {}),
        upiId: fields.upiId.trim(),
        collabPref: fields.collabPref ?? collabPref,
        sessionToken: token,
      });
      try { localStorage.removeItem("coc-ccard-draft"); } catch { /* private mode */ }
      invalidate();
      const savedInputs: CCardInputs = {
        name: fields.name.trim() || profile.name, tagline: fields.tagline,
        handle: fields.handle, upiId: fields.upiId, edition: fields.edition,
        collabPref: fields.collabPref ?? collabPref,
        brandOff: false,
        custom: fields.custom !== undefined ? fields.custom : custom,
        showContact, showSeal, showCollab,
      };
      flow.commit({
        title: "My C-Card",
        summary: `chamberofcreators.in/@${fields.handle.trim().toLowerCase() || profile.handle || "yourhandle"} · ${savedInputs.custom ? "Custom" : (CARD_TEMPLATES[fields.edition] ?? CARD_TEMPLATES[0]!).name}`,
        body: `${savedInputs.name}\n${savedInputs.tagline}\nchamberofcreators.in/@${fields.handle.trim().toLowerCase() || profile.handle || "yourhandle"}`,
        inputs: savedInputs,
      });
      if (!opts?.silent) onNotice(`C-Card saved — chamberofcreators.in/@${fields.handle.trim().toLowerCase() || profile.handle || "yourhandle"} is yours.`);
      opts?.after?.();
    } catch (err) {
      onNotice(err instanceof Error ? err.message : "Couldn't save your C-Card.");
    } finally { setSaving(false); }
  };
  const save = (after?: () => void) => {
    if (handle.trim() && !/^[a-z0-9._]{3,30}$/.test(handle.trim().toLowerCase())) {
      onNotice("Use 3–30 letters, numbers, . or _.");
      return;
    }
    if (custom && !isPro) {
      onNotice("Custom colours & font — save them with membership.");
      onUpgrade(); return;
    }
    if (!custom && edition >= FREE_CARD_EDITIONS && !isPro) { onUpgrade(); return; }
    const isNew = !flow.editingId || !flow.versions.some((v) => v.id === flow.editingId);
    if (isNew && !checkVersionCap(planName, flow.versions.length, onUpgrade, onNotice)) return;
    if (signedIn && p) {
      void doSave(p, inputs, { after });
      return;
    }
    // Guest: stash the draft, gate on free sign-up, auto-save after (effect
    // below) with the fresh profile/token — the pending closure can't.
    try {
      localStorage.setItem("coc-ccard-draft", JSON.stringify(
        { name, tagline, handle, upiId, edition, collabPref, custom, pendingSave: true }));
    } catch { /* private mode */ }
    requireAuth(
      "Create your free account to save your Creative Card and claim your handle.",
      () => onNotice("Account ready — saving your C-Card…"));
  };
  const autoSavedRef = useRef(false);
  useEffect(() => {
    if (!signedIn || !p || autoSavedRef.current) return;
    let pending: { name?: string; tagline?: string; handle?: string; upiId?: string; edition?: number; pendingSave?: boolean; custom?: CCardCustom | null; collabPref?: "paid-only" | "barter-only" | "paid-barter" } = {};
    try { pending = JSON.parse(localStorage.getItem("coc-ccard-draft") ?? "{}"); } catch { /* ignore */ }
    if (!pending.pendingSave) return;
    autoSavedRef.current = true;
    if (pending.name) setName(pending.name);
    if (pending.tagline) setTagline(pending.tagline);
    if (pending.handle) setHandle(pending.handle);
    if (pending.upiId) setUpiId(pending.upiId);
    if (typeof pending.edition === "number") setEdition(pending.edition);
    if (pending.custom) setCustom(pending.custom);
    void doSave(p, {
      name: pending.name ?? p.name, tagline: pending.tagline ?? "",
      handle: pending.handle ?? "", upiId: pending.upiId ?? "",
      edition: pending.edition ?? 0, collabPref: pending.collabPref, custom: pending.custom ?? null,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedIn, p?.chamberId]);

  const selectVersion = (v: (typeof flow.versions)[number]) => {
    flow.select(v, applyInputs);
    const vInputs = v.inputs as CCardInputs | undefined;
    if (signedIn && p && vInputs && !(vInputs.edition >= FREE_CARD_EDITIONS && !isPro) && !(vInputs.custom && !isPro)) {
      void doSave(p, {
        name: vInputs.name, tagline: vInputs.tagline, handle: vInputs.handle,
        upiId: vInputs.upiId, edition: vInputs.edition,
        collabPref: vInputs.collabPref, custom: vInputs.custom ?? null,
      }, { silent: true });
    }
  };
  const deleteVersion = (v: (typeof flow.versions)[number]) => {
    const wasLast = flow.versions.length === 1;
    flow.remove(v, applyInputs, () => {
      setName(p?.name ?? ""); setTagline(p?.tagline ?? "");
      setHandle(p?.handle ?? ""); setUpiId(p?.upiId ?? "");
      setEdition(p?.template ?? 0); setCustom(null); setCustomOpen(false);
    });
    if (wasLast && signedIn) flow.setMode("view");
  };

  /* One card, everywhere: this face + palette render through the same
     PhysicalCCard as the home-page demo. Edition 0 (Chamber Ink, the
     default) passes no palette, so the saved card IS the demo card —
     black/orange ink, chip, seal, QR. Other editions / Custom only
     recolour it. */
  const isDemoEdition = !custom && edition === 0;
  const face = {
    name: displayName,
    handle: displayHandle,
    meta: (p?.role === "BR"
      ? [p.category, p.city, p.language]
      : [p?.craft, p?.category, p?.area || p?.city, p?.language]
    ).filter(Boolean).join(" \u00b7 ") || "Regional creator",
    bio: tagline.trim() || undefined,
    contactMasked: showContact ? (p?.phoneMasked ?? undefined) : undefined,
    chamberId: p?.chamberId ?? "CR-\u2022\u2022\u2022\u2022\u2022\u2022",
    gender: genderShown,
    seal: !showSeal ? undefined : p?.role === "CR" && p.showScore
      ? "Organic Score 81"
      : p && isIgLinked(p.settings) ? `IG @${p.settings.igHandle}` : "Your card",
    ...(p ? { igLinked: isIgLinked(p.settings), igHandle: p.settings.igHandle } : {}),
    ...((showCollab && (!p || p.role === "CR"))
      ? { collabLabel: collabPref === "paid-only" ? "Paid only" : collabPref === "barter-only" ? "Barter only" : "Paid + Barter" }
      : {}),
  };
  const palette = isDemoEdition
    ? undefined
    : { bg: tpl.bg, fg: tpl.fg, accent: tpl.accent, font: tpl.font };

  /* Downloaded PNG is the same card as the preview / home demo:
     landscape visiting-card ratio, same colours, chip, seal and QR. */
  const downloadPng = () => {
    const canvas = document.createElement("canvas");
    canvas.width = 1500; canvas.height = 946; // 85\u00d754mm card ratio, print-ready
    const ctx = canvas.getContext("2d");
    if (!ctx) { onNotice("PNG export isn't available in this browser."); return; }
    const W = 1500, H = 946, PAD = 72;
    const fg = isDemoEdition ? "#ffffff" : tpl.fg;
    const accent = isDemoEdition ? "#fdba74" : tpl.accent;
    const metaColour = isDemoEdition ? "#f3c9a8" : tpl.accent;
    const handleColour = isDemoEdition ? "#ffb37e" : tpl.accent;
    if (isDemoEdition) {
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, "#111111"); g.addColorStop(0.48, "#262626"); g.addColorStop(1, "#9a3412");
      ctx.fillStyle = g;
    } else {
      ctx.fillStyle = tpl.bg.startsWith("#") ? tpl.bg : "#111111";
    }
    ctx.fillRect(0, 0, W, H);
    // Orange glow, top-right + bottom-left — same as the demo card.
    for (const [gx, gy, r, a] of [[W * 0.88, -60, 560, 0.5], [-80, H * 1.05, 520, 0.32]] as const) {
      const glow = ctx.createRadialGradient(gx, gy, 0, gx, gy, r);
      glow.addColorStop(0, isDemoEdition ? `rgba(249,115,22,${a})` : accent);
      glow.addColorStop(1, "rgba(249,115,22,0)");
      ctx.globalAlpha = isDemoEdition ? 1 : a;
      ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }
    const fit = (text: string, weight: number, size: number, family: string, maxWidth: number) => {
      let px = size;
      ctx.font = `${weight} ${px}px ${family}`;
      while (ctx.measureText(text).width > maxWidth && px > 20) {
        px -= 2; ctx.font = `${weight} ${px}px ${family}`;
      }
      return px;
    };
    // Avatar disc + name + meta (top-left), CHAMBER wordmark (top-right).
    const avatarR = 72;
    const disc = ctx.createLinearGradient(PAD, PAD, PAD + avatarR * 2, PAD + avatarR * 2);
    disc.addColorStop(0, "#ea580c"); disc.addColorStop(1, "#fb923c");
    ctx.beginPath(); ctx.arc(PAD + avatarR, PAD + avatarR, avatarR, 0, Math.PI * 2);
    ctx.fillStyle = disc; ctx.fill();
    ctx.fillStyle = "#ffffff"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.font = `700 72px ${tpl.font}`;
    ctx.fillText((displayName.trim().charAt(0) || "C").toUpperCase(), PAD + avatarR, PAD + avatarR + 4);
    ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
    const textX = PAD + avatarR * 2 + 36;
    ctx.fillStyle = accent; ctx.textAlign = "right";
    ctx.font = `700 42px ${tpl.font}`;
    ctx.fillText("CHAMBER", W - PAD, PAD + 44);
    ctx.textAlign = "left";
    ctx.fillStyle = fg;
    fit(displayName, 600, 62, tpl.font, W - PAD - textX - 300);
    ctx.fillText(displayName, textX, PAD + 78);
    ctx.fillStyle = metaColour;
    const metaLine = face.collabLabel ? `${face.meta} \u00b7 ${face.collabLabel}` : face.meta;
    fit(metaLine, 600, 34, "system-ui, sans-serif", W - PAD - textX);
    ctx.fillText(metaLine, textX, PAD + 128);
    // Bio, up to two lines.
    let y = PAD + avatarR * 2 + 58;
    if (face.bio) {
      ctx.fillStyle = fg; ctx.globalAlpha = 0.88;
      ctx.font = "500 34px system-ui, sans-serif";
      const words = face.bio.split(/\s+/);
      let line = ""; let lines = 0;
      for (const w of words) {
        if (ctx.measureText(`${line} ${w}`.trim()).width > W - PAD * 2 && line) {
          ctx.fillText(line, PAD, y); y += 46; line = w; lines += 1;
          if (lines >= 2) { line = ""; break; }
        } else line = `${line} ${w}`.trim();
      }
      if (line && lines < 2) { ctx.fillText(line, PAD, y); y += 46; }
      ctx.globalAlpha = 1;
    }
    // Chip + seal + QR row.
    const rowY = Math.max(y + 26, H - 330);
    const chip = ctx.createLinearGradient(PAD, rowY, PAD + 116, rowY + 84);
    chip.addColorStop(0, isDemoEdition ? "#fdba74" : accent);
    chip.addColorStop(0.55, isDemoEdition ? "#ea580c" : accent);
    chip.addColorStop(1, isDemoEdition ? "#c2410c" : accent);
    ctx.fillStyle = chip;
    ctx.beginPath(); ctx.roundRect(PAD, rowY, 116, 84, 20); ctx.fill();
    ctx.strokeStyle = "rgba(90,55,5,.45)"; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(PAD, rowY + 42); ctx.lineTo(PAD + 116, rowY + 42);
    ctx.moveTo(PAD + 58, rowY); ctx.lineTo(PAD + 58, rowY + 84);
    ctx.stroke();
    if (face.seal) {
      ctx.font = "800 32px system-ui, sans-serif";
      const sealText = face.seal.toUpperCase();
      const sealW = ctx.measureText(sealText).width + 56;
      ctx.strokeStyle = accent; ctx.lineWidth = 4; ctx.setLineDash([10, 8]);
      ctx.beginPath(); ctx.roundRect((W - sealW) / 2, rowY + 8, sealW, 68, 34); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = accent; ctx.textAlign = "center";
      ctx.fillText(sealText, W / 2, rowY + 52);
      ctx.textAlign = "left";
    }
    drawQrToCanvas(ctx, `https://chamberofcreators.in/@${displayHandle}`, W - PAD - 150, rowY - 33, 150);
    // Handle, Chamber ID, masked contact.
    ctx.fillStyle = handleColour;
    fit(`chamberofcreators.in/@${displayHandle}`, 700, 38, "monospace", W - PAD * 2);
    ctx.fillText(`chamberofcreators.in/@${displayHandle}`, PAD, H - 118);
    ctx.fillStyle = fg; ctx.globalAlpha = 0.72;
    ctx.font = "600 36px monospace";
    ctx.fillText(face.chamberId, PAD, H - 58);
    if (showContact) {
      ctx.globalAlpha = 0.9; ctx.textAlign = "right";
      ctx.font = "700 34px monospace";
      ctx.fillText(face.contactMasked ?? "+91 \u2022\u2022\u2022\u2022\u2022 \u2022\u2022\u2022\u2022\u2022", W - PAD, H - 88);
      ctx.globalAlpha = 0.62;
      ctx.font = "600 24px system-ui, sans-serif";
      ctx.fillText("CONTACT AFTER CONFIRMATION", W - PAD, H - 52);
    }
    ctx.globalAlpha = 1; ctx.textAlign = "left";
    canvas.toBlob((blob) => {
      if (!blob) { onNotice("Couldn't create the PNG."); return; }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = `C-Card-${displayHandle}.png`;
      document.body.appendChild(a); a.click(); a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      onNotice("C-Card downloaded \u00b7 1500\u00d7946 PNG.");
    }, "image/png");
  };

  const share = async () => {
    const link = `https://chamberofcreators.in/@${displayHandle}`;
    const nav = navigator as Navigator & { share?: (d: { title: string; text: string; url: string }) => Promise<void> };
    if (nav.share) {
      try {
        await nav.share({ title: `${displayName} — Chamber C-Card`, text: `My Creative Card: ${link}\nCreated with Chamber of Creators · https://chamberofcreators.in`, url: link });
        onNotice("C-Card shared.");
        return;
      } catch { /* fall through to copy */ }
    }
    onNotice(await copyText(`${link}\nCreated with Chamber of Creators · https://chamberofcreators.in`) ? `C-Card link copied: ${link}` : `Your C-Card link: ${link}`);
  };

  /* Label must not start "C-Card preview" — phone CSS shrinks that
     selector to 80vw; this card renders full-width, like home. */
  const card = (
    <div className="mx-auto w-full max-w-[440px]">
      <div className="ccard-tilt" aria-live="polite"
        aria-label={`Your card preview, ${tpl.name} edition${isDemoEdition ? " — same as the home page card" : ""}`}>
        <PhysicalCCard face={face} palette={palette} />
      </div>
    </div>
  );
  const shownEditions = showAllEditions
    ? CARD_TEMPLATES.map((t, i) => ({ t, i }))
    : CARD_TEMPLATES.slice(0, 3).map((t, i) => ({ t, i }));
  const editions = (
    <>
      <h3 className="mt-6 font-display text-base font-semibold">
        Card colour <span className="text-sm font-semibold text-[var(--dim)]">· Chamber Ink is the home-page default</span>
      </h3>
      <div className="mt-3 grid grid-cols-4 gap-2" role="group" aria-label="C-Card templates">
        {shownEditions.map(({ t, i }) => {
          const locked = i >= FREE_CARD_EDITIONS && !isPro;
          const active = edition === i && !custom;
          return (
            <button key={t.name} type="button" onClick={() => pickEdition(i)}
              aria-pressed={active}
              aria-label={`Edition ${t.name}${locked ? " — membership" : ""}`}
              className="tool-tpl-chip relative overflow-hidden rounded-2xl p-2.5 text-left"
              style={{
                background: t.bg, color: t.fg, minHeight: 74,
                outline: active ? "3px solid var(--accent)" : "1px solid var(--border)",
              }}>
              <span className="block h-1.5 w-8 rounded-full" style={{ background: t.accent }} />
              <span className="mt-2 block text-xs font-extrabold leading-tight">{t.name}</span>
              <span className="mt-0.5 flex items-center gap-0.5 text-xs font-bold opacity-80">
                {locked
                  ? <Crown size={12} aria-hidden />
                  : i === 0 ? "Default · Free"
                  : i < FREE_CARD_EDITIONS ? "Free" : <><Crown size={12} aria-hidden /> ✓</>}
              </span>
            </button>
          );
        })}
        {!showAllEditions && (
          <button type="button" onClick={openCustom}
            aria-pressed={!!custom} aria-expanded={customOpen}
            aria-label="Custom C-Card template — membership"
            className="tool-tpl-chip relative overflow-hidden rounded-2xl border border-dashed p-2.5 text-left"
            style={{
              borderColor: "var(--gold)", background: "var(--surface)", minHeight: 74,
              outline: custom ? "3px solid var(--gold)" : undefined,
            }}>
            <span className="flex items-start justify-between gap-1">
              <Palette size={18} style={{ color: "var(--gold)" }} aria-hidden />
              <Crown size={14} style={{ color: "var(--gold)" }} aria-hidden />
            </span>
            <span className="mt-2 block text-xs font-extrabold leading-tight">Custom</span>
            <span className="mt-0.5 block text-[11px] font-bold text-[var(--dim)]">Colours + font</span>
          </button>
        )}
      </div>
      {customOpen && custom && (
        <div className="sheet-enter mt-3 rounded-3xl border p-4"
          style={{ borderColor: "var(--gold)", background: "var(--surface)" }}
          role="group" aria-label="Custom C-Card colours and font">
          <p className="flex flex-wrap items-center gap-2 text-sm font-extrabold">
            <Crown size={16} style={{ color: "var(--gold)" }} aria-hidden />
            Your colours, your font
            <span className="text-xs font-semibold text-[var(--dim)]">
              {isPro ? "Save it — it stays on your card." : "Preview free · saving is membership."}
            </span>
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field label="Card colour — palette / dropper">
              <ColourField label="Card colour" value={custom.primary} onNotice={onNotice}
                open={openColour === "primary"}
                onOpenChange={(o) => setOpenColour(o ? "primary" : null)}
                onChange={(hex) => editCustom({ primary: hex })} />
            </Field>
            <Field label="Accent colour — palette / dropper">
              <ColourField label="Accent colour" value={custom.secondary} onNotice={onNotice}
                open={openColour === "secondary"}
                onOpenChange={(o) => setOpenColour(o ? "secondary" : null)}
                onChange={(hex) => editCustom({ secondary: hex })} />
            </Field>
          </div>
          <div className="mt-3">
            <FontPicker compact value={custom.font} label="Card font"
              onChange={(font) => editCustom({ font })} />
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button type="button" onClick={saveCustom}
              aria-label={isPro ? "Save custom C-Card template" : "Save custom C-Card template — membership"}
              className="cta-gradient inline-flex min-h-11 items-center gap-1.5 rounded-full px-5 py-2.5 text-sm font-extrabold">
              {!isPro && <Crown size={15} aria-hidden />} Save custom
            </button>
            <button type="button" onClick={() => pickEdition(edition)}
              className="inline-flex min-h-11 items-center rounded-full border border-[var(--border)] px-4 py-2.5 text-sm font-extrabold">
              Back to templates
            </button>
          </div>
        </div>
      )}
      <button type="button" onClick={() => setShowAllEditions(!showAllEditions)}
        aria-expanded={showAllEditions}
        className="mt-3 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-sm font-extrabold">
        {showAllEditions ? "Show three best" : `All ${CARD_TEMPLATES.length} editions →`}
      </button>
    </>
  );

  if (flow.mode === "view") {
    return (
      <ToolViewShell title="My C-Card" subtitle={`chamberofcreators.in/@${displayHandle} · ${tpl.name}`}
        onEdit={flow.edit}
        onCreateNew={() => flow.createNew(resetInputs)}
        onDownload={downloadPng} downloadLabel="Download C-Card PNG"
        onShare={() => { void share(); }} shareLabel="Share C-Card"
        versionsBar={(
          <VersionChips title="C-Card" versions={flow.versions}
            selectedId={flow.selected?.id ?? null} planName={planName}
            onSelect={selectVersion} onDelete={deleteVersion} />
        )}>
        {card}
      </ToolViewShell>
    );
  }

  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <ToolSectionLabel>Editor</ToolSectionLabel>
        <p className="eyebrow mt-1">Creative Card</p>
        <h2 className="mt-1 font-display text-2xl font-semibold">Your C-Card</h2>
        <p className="mt-1 text-sm font-semibold text-[var(--dim)]">
          {p?.craft ? <><strong className="text-[var(--text)]">{p.craft}</strong>{p.area ? ` · ${p.area}` : ""}</> : "For every craft."}
        </p>
        <div className="mt-4 grid gap-3">
          <Field label="Name on card">
            <input {...FIELDS.saveProfile.name} aria-label="Name on card" className={inputCls} value={name}
              onChange={(e) => setName(e.target.value)} placeholder="Your name or studio" />
          </Field>
          <Field label="Handle — chamberofcreators.in/@">
            <input {...FIELDS.claimHandle.handle} aria-label="Chamber handle" className={`${inputCls} font-mono2`} value={handle}
              onChange={(e) => setHandle(e.target.value.replace(/[^a-zA-Z0-9._]/g, "").toLowerCase())}
              placeholder="yourhandle" />
          </Field>
          <div>
            <Field label="Tagline / bio">
              <textarea {...FIELDS.saveProfile.tagline} aria-label="Card tagline or bio" className={inputCls} rows={2} value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                placeholder="What you make, where, in which language" />
            </Field>
            <button type="button" onClick={aiBio}
              className="mt-2 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-extrabold"
              style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
              <Sparkles size={13} /> AI Bio (−1 run · {aiQuotaLabel(creditsUsed, creditsLimit)})
            </button>
          </div>
          {(!p || p.role === "CR") && <CollabPrefPicker value={collabPref} onChange={setCollabPref} />}
          <Field label="UPI ID for payouts">
            <input {...FIELDS.saveProfile.upiId} aria-label="UPI ID for payouts" className={`${inputCls} font-mono2`} value={upiId}
              onChange={(e) => setUpiId(e.target.value)} placeholder="yourname@okhdfcbank" />
          </Field>
        </div>

        {editions}
        <ProOptions hint="what the card shows">
          <ProToggle label="Masked contact" hint="Full contact after deal confirmation"
            checked={showContact} onChange={setShowContact} />
          <ProToggle label="Score / IG seal" hint="Trust badge on the card"
            checked={showSeal} onChange={setShowSeal} />
          <ProToggle label="Paid / barter label" hint="How you like to collab"
            checked={showCollab} onChange={setShowCollab} />
        </ProOptions>
        <SaveBar label={flow.editingId ? "Save changes" : "Save C-Card"} saving={saving}
          onSave={() => save()}
          onBackToSaved={flow.versions.length ? () => flow.selected && selectVersion(flow.selected) : signedIn ? () => flow.setMode("view") : undefined}
          hint={`Saved ${flow.versions.length}/${flow.cap} versions per tool`} />
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <button type="button" onClick={() => save(downloadPng)}
            className="inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-3 text-sm font-extrabold"
            style={{ background: "var(--text)", color: "var(--bg)" }}>
            <Download size={15} /> Download PNG
          </button>
          <button type="button" onClick={() => save(() => { void share(); })}
            className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[var(--border)] px-4 py-3 text-sm font-bold">
            <Share2 size={15} /> Share card
          </button>
        </div>
        {!signedIn && (
          <p className="mt-3 text-xs font-semibold text-[var(--dim)]">
            Sign up to save and claim @{displayHandle}.
          </p>
        )}
      </div>

      <div className="lg:sticky lg:top-24">
        <p className="mb-2 text-center text-xs font-extrabold uppercase tracking-wide text-[var(--dim)]" role="status">Preview · Live — {tpl.name}</p>
        {card}
      </div>
    </div>
  );
}

/* ================= Pricing & Plans ================= */

export function PricingSection({ currentPlan, onCheckout, onJoin, signedIn, role = "CR", onSwitchAccount, onFreePlan, embedded = false }: {
  currentPlan: string;
  onCheckout: (p: CheckoutPlan) => void;
  onJoin: () => void;
  onFreePlan?: () => void;
  /* Inside PricingPage the page already carries the heading. */
  embedded?: boolean;
  signedIn: boolean;
  role?: "CR" | "BR";
  onSwitchAccount?: (r: "CR" | "BR") => void;
}) {
  const [cycle, setCycle] = useState<BillingCycle>("monthly");
  const [compare, setCompare] = useState(false);
  const [side, setSide] = useState<"CR" | "BR">(role);
  const plans = plansForRole(side);
  return (
    <section aria-label="Membership pricing">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          {!embedded && (<>
          <p className="eyebrow">Chamber Membership</p>
          <h2 className="mt-1 font-display text-4xl font-extrabold leading-[1.02] sm:text-5xl sm:text-4xl">
            Membership, not commission. Ever.
          </h2>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-[var(--dim)]">
            {signedIn
              ? "Keep 100%, cancel anytime. No fine-print gymnastics."
              : "Start free, keep 100%, cancel anytime. No fine-print gymnastics."}
          </p>
          </>)}
          <p className="mt-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-extrabold"
            style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
            Launch pricing. Lock this price while it lasts.
          </p>
          <div className="mt-4 inline-flex rounded-full border border-[var(--border)] bg-[var(--surface)] p-1"
            role="group" aria-label="Membership for creators or brands">
            {([["CR", "For Creators"], ["BR", "For Brands"]] as const).map(([key, label]) => (
              <button key={key} type="button" onClick={() => setSide(key)} aria-pressed={side === key}
                className="rounded-full px-5 py-2.5 text-sm font-extrabold"
                style={side === key ? { background: "var(--text)", color: "var(--bg)" } : { color: "var(--dim)" }}>
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="flex w-full rounded-full border border-[var(--border)] bg-[var(--surface)] p-1 sm:w-auto"
          role="group" aria-label="Billing cycle">
          {(["monthly", "quarterly", "annual"] as BillingCycle[]).map((c) => (
            <button key={c} type="button" onClick={() => setCycle(c)} aria-pressed={cycle === c}
              className="flex-1 whitespace-nowrap rounded-full px-2 py-2 text-xs font-extrabold capitalize sm:flex-none sm:px-4 sm:text-[13px]"
              style={cycle === c ? { background: "var(--text)", color: "var(--bg)" } : { color: "var(--dim)" }}>
              {c}{c === "quarterly" ? " −10%" : c === "annual" ? " −20%" : ""}
            </button>
          ))}
        </div>
      </div>

      <div key={side} className="view-enter mt-6 grid gap-4 md:grid-cols-3">
        {plans.map((plan, i) => {
          const perMonth = cyclePerMonth(plan.monthly, cycle);
          const isCurrent = signedIn && side === role && currentPlan === plan.name;
          const otherSide = signedIn && side !== role;
          const featured = !!plan.featured;
          return (
            <article key={plan.name}
              className="rise card-lift relative flex flex-col rounded-[1.75rem] border p-6"
              style={{
                animationDelay: `${i * 70}ms`,
                background: featured ? "linear-gradient(155deg,#111111,#262626 55%,#8a2d12)" : "var(--surface)",
                color: featured ? "#f7efe7" : "var(--text)",
                borderColor: featured ? "rgba(255,214,178,.35)" : "var(--border)",
                boxShadow: featured ? "0 30px 60px -18px rgba(138,45,18,.55), 0 0 0 1px rgba(245,168,11,.25)" : undefined,
              }}>
              {featured && (
                <span className="absolute -top-3 right-4 rounded-full px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-white"
                  style={{ background: "var(--grad)" }}>★ Most Popular</span>
              )}
              <p className="eyebrow">{plan.name}</p>
              <p className="mt-2 font-display text-5xl font-extrabold">{inr(perMonth)}</p>
              <p className="mt-1 text-[13px] font-semibold" style={{ color: featured ? "#b8a89b" : "var(--dim)" }}>
                {plan.monthly === 0
                  ? plan.blurb
                  : cycle === "monthly"
                    ? `per month · cancel anytime`
                    : `/month · billed ${cycle} (${inr(perMonth * cycleMonths(cycle))})`}
              </p>
              <p className="mt-3 rounded-2xl px-3.5 py-2.5 text-[13px] font-semibold leading-relaxed"
                style={{ background: featured ? "rgba(255,214,178,.14)" : "var(--accent-soft)", color: featured ? "#ffedd5" : "var(--accent)" }}>
                {plan.persona}
              </p>
              <ul className="mt-4 flex-1 space-y-2 text-sm font-medium">
                {plan.points.map((pt) => (
                  <li key={pt} className="flex gap-2">
                    <Check size={15} className="mt-0.5 shrink-0" style={{ color: "var(--accent)" }} /> {pt}
                  </li>
                ))}
              </ul>
              <button type="button" disabled={isCurrent}
                onClick={() => {
                  if (otherSide) { onSwitchAccount?.(side); return; }
                  if (plan.monthly === 0) {
                    if (signedIn) { onFreePlan?.(); } else { onJoin(); }
                    return;
                  }
                  onCheckout({
                    name: plan.name, monthly: plan.monthly,
                    quarterly: cyclePerMonth(plan.monthly, "quarterly"),
                    annual: cyclePerMonth(plan.monthly, "annual"),
                    credits: plan.credits,
                  });
                }}
                className={`${featured ? "cta-gradient" : ""} mt-5 w-full rounded-full px-4 py-3 text-sm font-extrabold disabled:opacity-70`}
                style={featured ? undefined : { border: "1px solid var(--border)", background: "var(--surface)" }}>
                {isCurrent ? "Current Plan ✓"
                  : otherSide ? `Switch to ${side === "BR" ? "Brand" : "Creator"} account`
                  : signedIn && plan.monthly === 0 ? "Switch to free →"
                  : `${plan.cta} →`}
              </button>
            </article>
          );
        })}
      </div>

      <div className="mt-5 text-center">
        <button type="button" onClick={() => setCompare(!compare)} aria-expanded={compare}
          className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-5 py-2.5 text-sm font-extrabold">
          Compare plans {compare ? "↑" : "↓"}
        </button>
      </div>
      {compare && (
        <div className="rise mt-4 overflow-x-auto rounded-3xl border border-[var(--border)] bg-[var(--surface)]">
          <table className="w-full min-w-[640px] border-collapse text-[13px]">
            <thead>
              <tr className="bg-[var(--surface2)] text-left">
                <th className="p-3.5 font-extrabold">Feature</th>
                {plans.map((pl) => <th key={pl.name} className="p-3.5 font-extrabold">{pl.name}</th>)}
              </tr>
            </thead>
            <tbody>
              {(side === "CR" ? [
                ["Best for", "Starting out", "Part-time creators (job/studies + gigs)", "Full-time creators"],
                ["Commission on your earnings", "0% — keep 100%", "0% — keep 100%", "0% — keep 100%"],
                ["Profile, C-Card & community", "Included", "Included", "Included"],
                ["Apply to gigs", "Free, unlimited", "Free, unlimited", "Free, unlimited"],
                ["Chamber AI runs (monthly cap)", "3 / month", "30 / month", "150 / month"],
                ["Monthly Barter Match", "—", "1 best-fit barter / month", "2 / month · priority matching"],
                ["WhatsApp alerts", "— (in-app only)", "Included", "Included"],
                ["Brand Kit (logo, colours, font)", "Preset palettes only", "Save custom kit", "Save + auto-apply all tools"],
                ["Document/menu/poster creations", "5 / day", "Unlimited", "Unlimited"],
                ["Saved versions per tool", "3", "5", "10"],
                ["C-Card gallery editions", "4 classic", "All 15", "All 15"],
                ["Search placement", "Standard", "Featured rotation", "Featured badge + top rotation"],
                ["Analytics & rate help", "7-day insights", "Basic profile analytics", "Advanced analytics + rate optimiser"],
                ["Support", "Community", "Priority alerts", "Verified priority support"],
                ["Membership (monthly)", "₹0", "₹149", "₹299"],
              ] : [
                ["Best for", "Trying Chamber out", "Regular businesses", "Multi-location / serious marketing"],
                ["Commission on creator payments", "0% — creators keep 100%", "0%", "0%"],
                ["Active gigs / month", "2 free", "10", "Unlimited"],
                ["Featured gigs / month", "—", "2", "8"],
                ["Shortlist & compare", "Up to 10 creators", "Unlimited", "Unlimited"],
                ["Applicant filters", "Basic", "Craft, area, score", "Craft, area, score"],
                ["Chamber AI runs (monthly cap)", "3 / month", "50 / month", "200 / month"],
                ["Monthly Barter Match", "—", "1 best-fit barter / month", "2 / month · priority matching"],
                ["WhatsApp alerts", "— (in-app only)", "Included", "Included"],
                ["Brand Kit (logo, colours, font)", "Preset palettes only", "Save custom kit", "Full kit, auto-apply everywhere"],
                ["Document/menu/poster creations", "5 / day", "Unlimited", "Unlimited"],
                ["Saved versions per tool", "3", "5", "10"],
                ["Locations & team", "1 location", "1 location", "Multi-location + 5 team seats"],
                ["Analytics", "Standard listing", "Basic gig analytics", "Campaign analytics & spend reports"],
                ["Support", "Community", "Priority support", "Priority support"],
                ["Membership (monthly)", "₹0", "₹499", "₹999"],
              ] as string[][]).map((row) => (
                <tr key={row[0]} className="border-t border-[var(--border)]">
                  <th className="p-3.5 text-left font-bold">{row[0]}</th>
                  {row.slice(1).map((cell, i) => (
                    <td key={i} className="p-3.5 font-medium text-[var(--dim)]">{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-4 text-center text-xs font-semibold text-[var(--dim)]">
        Quarterly −10% · Annual −20% · GST extra
      </p>
    </section>
  );
}

function PlanCheckout(props: StudioProps & { onMyPlan: () => void; onCancelPlan?: () => Promise<void> }) {
  const { checkoutPlan, planName, signedIn, onCheckout, requireAuth, onPaid, onNotice, role } = props;
  const [cycle, setCycle] = useState<BillingCycle>("monthly");
  const [method, setMethod] = useState<"UPI" | "Card" | "Net Banking">("UPI");
  const [paid, setPaid] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!checkoutPlan) {
    return (
      <div>
        <p className="mb-5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-sm font-semibold">
          Current plan:{" "}
          <strong>{signedIn ? planName : role === "BR" ? "Free Brand Pack (guest preview)" : "Free Creator Pack (guest preview)"}</strong>.
        </p>
        <PricingSection embedded currentPlan={planName} signedIn={signedIn} role={role}
          onSwitchAccount={props.onSwitchAccount}
          onCheckout={onCheckout}
          onFreePlan={() => { void props.onCancelPlan?.(); }}
          onJoin={() => requireAuth("Sign up to claim your pack.", () => {})} />
      </div>
    );
  }

  const perMonth = cyclePerMonth(checkoutPlan.monthly, cycle);
  const months = cycleMonths(cycle);
  const subtotal = perMonth * months;
  const gst = Math.round(subtotal * 0.18);
  const total = subtotal + gst;

  const pay = () => requireAuth(
    "Sign up first, then upgrade.",
    async () => {
      setBusy(true);
      try { await onPaid(checkoutPlan, cycle, total); setPaid(true); }
      catch { onNotice("Membership didn’t save. Try again."); }
      finally { setBusy(false); }
    });

  if (paid) {
    return (
      <div className="relative overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
        <Confetti pieces={34} />
        <span className="pop mx-auto flex h-16 w-16 items-center justify-center rounded-full"
          style={{ background: "var(--green-soft)", color: "var(--green)" }}>
          <BadgeCheck size={32} />
        </span>
        <h2 className="mt-3 font-display text-2xl font-semibold">{checkoutPlan.name} active</h2>
        <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-[var(--dim)]">
          {checkoutPlan.credits > 9000 ? "Unlimited AI" : `${checkoutPlan.credits} AI runs/month`}.
          Keep 100%. Cancel anytime. Simulated {method} payment.
        </p>
        <p className="mx-auto mt-3 flex max-w-md items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-extrabold"
          style={{ background: "var(--green-soft)", color: "var(--green)" }}>
          <Handshake size={17} aria-hidden />
          {checkoutPlan.name === "Pro" || checkoutPlan.name === "Pro Brand"
            ? "Your Monthly Barter Matches are ready — 2 priority matches, every month. See them on Home."
            : "Your Monthly Barter Match is ready — 1 best-fit barter, every month. See it on Home."}
        </p>
        <button type="button" onClick={props.onMyPlan}
          className="cta-gradient mt-5 rounded-full px-6 py-3 text-sm font-extrabold">
          Open My Plan →
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
      <p className="eyebrow">Checkout</p>
      <h2 className="mt-1 font-display text-2xl font-semibold">{checkoutPlan.name}</h2>
      <div className="mt-4 grid grid-cols-3 gap-2" role="group" aria-label="Billing cycle">
        {(["monthly", "quarterly", "annual"] as BillingCycle[]).map((c) => (
          <button key={c} type="button" onClick={() => setCycle(c)} aria-pressed={cycle === c}
            className="rounded-2xl border px-2 py-2.5 text-sm font-extrabold capitalize"
            style={cycle === c
              ? { background: "var(--accent-soft)", color: "var(--accent)", borderColor: "var(--accent)" }
              : { borderColor: "var(--border)" }}>
            {c}
            <span className="block text-xs font-semibold text-[var(--dim)]">
              {inr(cyclePerMonth(checkoutPlan.monthly, c))}/mo{c === "quarterly" ? " · Save 10%" : c === "annual" ? " · Save 20%" : ""}
            </span>
          </button>
        ))}
      </div>
      <dl className="mt-4 space-y-1.5 rounded-2xl bg-[var(--surface2)] p-4 text-sm" aria-label="Order summary">
        <div className="flex justify-between"><dt className="font-display font-bold">Order summary</dt><dd /></div>
        <div className="flex justify-between"><dt className="text-[var(--dim)]">{checkoutPlan.name} · {inr(perMonth)}/mo × {months} month{months === 1 ? "" : "s"}</dt><dd className="font-mono2 font-bold">{inr(subtotal)}</dd></div>
        <div className="flex justify-between"><dt className="text-[var(--dim)]">GST (18%)</dt><dd className="font-mono2">{inr(gst)}</dd></div>
        <div className="flex justify-between"><dt className="text-[var(--dim)]">Commission</dt><dd className="font-mono2 font-bold" style={{ color: "var(--green)" }}>0% · ₹0</dd></div>
        <div className="flex justify-between border-t border-[var(--border)] pt-2 text-base">
          <dt className="font-display font-bold">Total payable</dt>
          <dd className="font-mono2 font-extrabold" style={{ color: "var(--accent)" }}>{inr(total)}</dd>
        </div>
      </dl>
      <fieldset className="mt-4">
        <legend className="text-sm font-extrabold">Payment method</legend>
        <div className="mt-2 grid grid-cols-3 gap-2" role="group" aria-label="Payment method">
          {(["UPI", "Card", "Net Banking"] as const).map((m) => (
            <button key={m} type="button" onClick={() => setMethod(m)} aria-pressed={method === m}
              className="rounded-full border px-2 py-2.5 text-[13px] font-extrabold"
              style={method === m
                ? { background: "var(--text)", color: "var(--bg)", borderColor: "var(--text)" }
                : { borderColor: "var(--border)" }}>
              {m}
            </button>
          ))}
        </div>
      </fieldset>
      <p className="mt-3 flex items-start gap-1.5 text-xs leading-relaxed text-[var(--dim)]">
        <ShieldCheck size={14} className="mt-0.5 shrink-0" style={{ color: "var(--green)" }} />
        Membership, not commission. Ever. Simulated checkout.
      </p>
      <button type="button" onClick={pay} disabled={busy}
        className="cta-gradient mt-4 w-full rounded-full px-4 py-3.5 text-sm font-extrabold disabled:opacity-60">
        {busy ? "Processing…" : `Pay ${inr(total)} with ${method} (demo)`}
      </button>
    </div>
  );
}

/* ================= My plans ================= */

function MySpace(props: StudioProps & { onOpenCard: () => void; onPlans: () => void; onCancelPlan?: () => Promise<void> }) {
  const { data, signedIn, isPro, planName, creditsUsed, creditsLimit, token, requireAuth, onNotice, invalidate, onCheckout, onOpenProfile, onOpenCard, onPlans, role } = props;
  const p = signedIn ? data.profile : null;
  const [upiId, setUpiId] = useState(p?.upiId ?? "");
  const [savingUpi, setSavingUpi] = useState(false);

  const saveUpi = () => requireAuth("Sign up to save UPI ID.", async () => {
    setSavingUpi(true);
    try {
      await api.updateUpi({ upiId: upiId.trim(), sessionToken: token });
      invalidate();
      onNotice(upiId.trim() ? "UPI ID saved." : "UPI ID removed.");
    } catch (err) {
      onNotice(err instanceof Error ? err.message : "Couldn't save that UPI ID.");
    } finally { setSavingUpi(false); }
  });

  return (
    <div>
      <div className="grid gap-3 lg:grid-cols-[1.2fr_1fr]">
        <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5" aria-label="My Plan profile summary">
          <p className="eyebrow">My Plan · Chamber Membership</p>
          {p ? (
            <>
              <div className="mt-3 flex items-center gap-3">
                <PersonAvatar name={p.name} size={52} gender={shownGender(p.gender, p.showGender)} />
                <div className="min-w-0">
                  <h2 className="flex min-w-0 items-center gap-1.5 font-display text-xl font-semibold leading-tight">
                    <span className="min-w-0 truncate">{p.name}</span>
                    <IgStatusBadge linked={isIgLinked(p.settings)} handle={p.settings.igHandle} />
                  </h2>
                  <p className="font-mono2 text-xs font-bold text-[var(--dim)]">
                    {p.chamberId}{p.handle ? ` · chamberofcreators.in/@${p.handle}` : " · claim your handle on Home"}
                  </p>
                  <p className="text-[13px] font-semibold text-[var(--dim)]">{p.category} · {p.city} · {p.language}</p>
                </div>
                <span className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-xs font-extrabold"
                  style={isPro
                    ? { background: "var(--gold-soft)", color: "var(--gold)" }
                    : { background: "var(--accent-soft)", color: "var(--accent)" }}>
                  {isPro && <Crown size={13} />} {planName}
                </span>
              </div>
              <div className="mt-5">
                <UsageMeter label="Chamber AI runs this month"
                  used={creditsLimit > 9000 ? 0 : creditsUsed}
                  limit={creditsLimit > 9000 ? 1 : creditsLimit}
                  hint={creditsLimit > 9000
                    ? "Unlimited."
                    : isPro
                      ? `${creditsLimit} runs/month.`
                      : "3 runs/mo free."} />
              </div>
              <div className="mt-4 flex items-start gap-2.5 rounded-2xl px-4 py-3"
                style={{ background: "var(--green-soft)", color: "var(--green)" }}>
                <Handshake size={18} className="mt-0.5 shrink-0" aria-hidden />
                <p className="text-sm font-bold leading-relaxed">
                  Monthly Barter Match · {data.barterMatch.monthLabel}:{" "}
                  {data.barterMatch.status === "ready"
                    ? `${data.barterMatch.remaining} of ${data.barterMatch.limit} left${data.barterMatch.priority ? " · priority matching" : ""} — best match ready on Home${data.barterMatch.suggestion ? `: ${data.barterMatch.suggestion.name}` : ""}.`
                    : data.barterMatch.status === "accepted"
                      ? `used — waiting for ${data.barterMatch.accepted?.name ?? "your match"} to accept. New match${data.barterMatch.limit === 2 ? "es" : ""} next month.`
                      : data.barterMatch.status === "paid-only"
                        ? "switch to Paid + Barter in Profile to unlock it."
                        : data.barterMatch.status === "none"
                          ? "no more matches this month. New match next month."
                          : "members get 1 best-fit barter suggestion every month (top plan: 2, priority)."}
                  {data.barterMatch.trustBadge && (
                    <span className="mt-1.5 flex items-center gap-1.5 font-extrabold">
                      <BadgeCheck size={15} aria-hidden /> Barter Trusted badge · ranking boost on
                    </span>
                  )}
                </p>
              </div>
              {(() => {
                const limits = planLimits(planName);
                const monthAgo = Date.now() - 30 * 24 * 3600 * 1000;
                const myGigs = data.briefs.filter((b) => b.businessName === p.name && b.createdAt >= monthAgo);
                const myDeals = data.deals.filter((d) => !d.isDemo && (d.creatorName === p.name || d.businessName === p.name));
                const rows: { label: string; used: number; limit: number; hint: string }[] = role === "BR"
                  ? [
                      { label: "Active gigs this month", used: myGigs.length, limit: limits.gigs,
                        hint: Number.isFinite(limits.gigs) ? `${limits.gigs}/month.` : "Unlimited." },
                      { label: "Featured gigs this month", used: myGigs.filter((b) => b.featured).length, limit: limits.featuredGigs,
                        hint: limits.featuredGigs ? `${limits.featuredGigs}/month.` : "Growth and above." },
                      { label: "Shortlisted creators", used: data.shortlist.length, limit: limits.shortlist,
                        hint: Number.isFinite(limits.shortlist) ? `Free limit: ${limits.shortlist}.` : "Unlimited." },
                    ]
                  : [
                      { label: "Deal Sheets this month", used: myDeals.length, limit: limits.dealSheets,
                        hint: Number.isFinite(limits.dealSheets) ? `${limits.dealSheets}/month.` : "Unlimited." },
                      { label: "Shortlisted / saved", used: data.shortlist.length, limit: limits.shortlist,
                        hint: Number.isFinite(limits.shortlist) ? `Free limit: ${limits.shortlist}.` : "Unlimited." },
                    ];
                return (
                  <div className="mt-4 space-y-4">
                    {rows.map((r) => Number.isFinite(r.limit) ? (
                      <div key={r.label}>
                        <UsageMeter label={r.label} used={Math.min(r.used, r.limit)} limit={r.limit} hint={r.hint} />
                        {r.used >= r.limit && (
                          <button type="button" onClick={onPlans}
                            className="mt-1.5 text-[13px] font-extrabold underline underline-offset-2" style={{ color: "var(--accent)" }}>
                            See membership →
                          </button>
                        )}
                      </div>
                    ) : (
                      <p key={r.label} className="flex items-baseline justify-between gap-2 text-sm">
                        <span className="font-semibold text-[var(--dim)]">{r.label}</span>
                        <span className="font-mono2 font-bold" style={{ color: "var(--green)" }}>{r.used} · Unlimited</span>
                      </p>
                    ))}
                  </div>
                );
              })()}
              <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                {([
                  [String(data.posts.filter((post) => post.authorName === p.name).length), "Your posts"],
                  [String(data.deals.filter((d) => !d.isDemo && d.status !== "paid" && (d.creatorName === p.name || d.businessName === p.name)).length), "Active deals"],
                  ["0%", "UPI commission"],
                ] as [string, string][]).map(([v, l]) => (
                  <div key={l} className="rounded-2xl bg-[var(--surface2)] px-2 py-3">
                    <p className="font-display text-lg font-semibold">{v}</p>
                    <p className="text-xs font-semibold text-[var(--dim)]">{l}</p>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <>
              <h2 className="mt-2 font-display text-xl font-semibold">
                {role === "BR" ? "Brand workspace" : "Creator workspace"}
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--dim)]">
                {role === "BR"
                  ? "Post gigs free. 0% commission."
                  : "C-Card, tools, 0% UPI."}
              </p>
              <button type="button"
                onClick={() => requireAuth("Sign up to claim your pack.", () => {})}
                className="cta-gradient mt-4 rounded-full px-5 py-3 text-sm font-extrabold">
                Claim free →
              </button>
            </>
          )}
          <div className="mt-5 border-t border-[var(--border)] pt-4">
            <Field label="UPI ID · 0%">
              <div className="flex gap-2">
                <input {...FIELDS.updateUpi.upiId} aria-label="UPI ID for payouts" className={`${inputCls} font-mono2 min-w-0 flex-1`}
                  value={upiId} onChange={(e) => setUpiId(e.target.value)}
                  placeholder="yourname@okhdfcbank" />
                <button type="button" onClick={saveUpi} disabled={savingUpi}
                  className="shrink-0 rounded-xl px-4 py-2.5 text-sm font-extrabold disabled:opacity-60"
                  style={{ background: "var(--text)", color: "var(--bg)" }}>
                  {savingUpi ? "Saving…" : "Save UPI"}
                </button>
              </div>
            </Field>
            <p className="mt-2 text-xs font-semibold text-[var(--dim)]">
              Paid direct to you.
            </p>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={onOpenCard}
              className="rounded-full border border-[var(--border)] px-4 py-2.5 text-sm font-bold">My C-Card</button>
            <button type="button" onClick={onOpenProfile}
              className="rounded-full border border-[var(--border)] px-4 py-2.5 text-sm font-bold">
              Profile & settings →
            </button>
          </div>
        </section>

        <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5" aria-label="Membership tiers">
          <p className="eyebrow">Membership</p>
          <h2 className="mt-1 font-display text-xl font-semibold">Membership</h2>
          <ul className="mt-4 space-y-2.5">
            {plansForRole(role).map((plan) => (
              <li key={plan.name}>
                <button type="button" disabled={signedIn && planName === plan.name}
                  onClick={() => {
                    if (plan.monthly === 0) {
                      if (signedIn) { void props.onCancelPlan?.(); }
                      else { requireAuth("Sign up to claim your pack.", () => {}); }
                      return;
                    }
                    onCheckout({
                      name: plan.name, monthly: plan.monthly,
                      quarterly: cyclePerMonth(plan.monthly, "quarterly"),
                      annual: cyclePerMonth(plan.monthly, "annual"),
                      credits: plan.credits,
                    });
                  }}
                  className="flex w-full items-center gap-3 rounded-2xl border border-[var(--border)] px-4 py-3 text-left disabled:opacity-70">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-extrabold">{plan.name}
                      {plan.featured && <span className="ml-2 rounded-full px-2 py-0.5 text-xs font-extrabold uppercase text-white" style={{ background: "var(--accent)" }}>Most Popular</span>}
                    </span>
                    <span className="block text-xs font-semibold text-[var(--dim)]">{plan.blurb}</span>
                  </span>
                  <span className="font-display text-lg font-semibold">{inr(plan.monthly)}<span className="text-xs font-semibold text-[var(--dim)]">/mo</span></span>
                  <span className="text-sm font-extrabold" style={{ color: "var(--accent)" }}>
                    {signedIn && planName === plan.name ? "Current ✓" : "→"}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs font-semibold leading-relaxed text-[var(--dim)]">
            Cancel anytime. Quarterly −10%, annual −20%. <button type="button" onClick={onPlans} className="font-extrabold underline underline-offset-2" style={{ color: "var(--accent)" }}>Compare plans →</button>
          </p>
        </section>
      </div>
    </div>
  );
}


/* Dedicated Pricing page — Plans and My Plan live here only, never in
   Tools. Plans: comparison, billing toggle and checkout. My Plan:
   current subscription, usage meters, upgrade/downgrade, billing
   history and cancellation. */
export function PricingPage(props: StudioProps & {
  section: "plans" | "myplan";
  onSection: (s: "plans" | "myplan") => void;
  onOpenCard: () => void;
  onCancelPlan: () => Promise<void>;
}) {
  const { section, onSection, data, signedIn, isPro, onCancelPlan } = props;
  const history = signedIn ? data.profile?.billingHistory ?? [] : [];
  return (
    <section aria-label="Pricing" className="pair-host">
      <PairArtSet pair={9} top="-10px" />
      <p className="eyebrow">Chamber Membership</p>
      <h1 className="mt-1 font-display text-4xl font-extrabold leading-[1.02] sm:text-5xl">
        {signedIn ? <>Membership. <span className="serif-accent grad-text">Keep 100%.</span></>
          : <>Start free. <span className="serif-accent grad-text">Keep 100%.</span></>}
      </h1>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--dim)] sm:text-base">
        A small monthly fee if you grow. Commission? Never — we’re not that relative. The core stays free.
      </p>
      <div className="mt-5 inline-flex rounded-full border border-[var(--border)] bg-[var(--surface)] p-1"
        role="group" aria-label="Pricing sections">
        {([["plans", "Plans"], ["myplan", "My Plan"]] as const).map(([key, label]) => (
          <button key={key} type="button" onClick={() => onSection(key)} aria-pressed={section === key}
            className="rounded-full px-5 py-2.5 text-sm font-extrabold"
            style={section === key ? { background: "var(--text)", color: "var(--bg)" } : { color: "var(--dim)" }}>
            {label}
          </button>
        ))}
      </div>
      <div key={section} className="view-enter mt-6">
        {section === "plans" ? (
          <PlanCheckout {...props} onMyPlan={() => onSection("myplan")} />
        ) : (
          <>
            <MySpace {...props} onPlans={() => onSection("plans")} />
            <section className="mt-3 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5" aria-label="Billing history">
              <p className="eyebrow">Billing history</p>
              <h2 className="mt-1 font-display text-xl font-semibold">Invoices &amp; payments</h2>
              {history.length === 0 ? (
                <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">
                  {signedIn
                    ? "No payments yet — your wallet is resting."
                    : "Sign up to see billing."}
                </p>
              ) : (
                <ul className="mt-3 divide-y divide-[var(--border)]">
                  {history.map((b, i) => (
                    <li key={`${b.date}-${i}`} className="flex flex-wrap items-center gap-2 py-3 text-sm">
                      <span className="font-extrabold">{b.plan} · {b.cycle}</span>
                      <span className="font-semibold text-[var(--dim)]">{b.date} · {b.status}</span>
                      <span className="font-mono2 ml-auto font-bold">{b.amount ? inr(b.amount) : "—"}</span>
                    </li>
                  ))}
                </ul>
              )}
              {signedIn && isPro && (
                <button type="button" onClick={() => void onCancelPlan()}
                  className="mt-4 rounded-full border border-[var(--border)] px-5 py-2.5 text-sm font-extrabold"
                  style={{ color: "var(--rose)" }}>
                  Cancel subscription
                </button>
              )}
              <p className="mt-3 text-xs font-semibold text-[var(--dim)]">
                +18% GST. Simulated checkout. Cancel anytime.
              </p>
            </section>
          </>
        )}
      </div>
    </section>
  );
}

/* ================= Notifications — spot-view panel =================
   Bell opens a small dropdown (desktop) / bottom sheet (mobile),
   grouped Today / Earlier, DP + minimal text + unread dot + CTA. */

const NOTIF_ICON: Record<string, typeof Bell> = {
  brief: FileText, gig: FileText, "gig-applied": Check, deal: Handshake,
  payment: Wallet, upi: Wallet, applaud: Heart, community: MessageCircle,
  tip: Lightbulb, ai: Sparkles, plan: Crown, profile: BadgeCheck,
  welcome: Sparkles, dispute: ShieldCheck,
};

/* CTA per kind, where one is required. */
const NOTIF_CTA: Record<string, string> = {
  brief: "View gig", gig: "View gig", "gig-applied": "View gig",
  deal: "View deal", payment: "Pay balance", upi: "View deal",
  community: "Reply", applaud: "Reply", tip: "View tip",
  ai: "Upgrade", plan: "View plan", profile: "View profile",
  welcome: "View profile", dispute: "View deal",
};

export function NotificationsDrawer({ data, signedIn, onClose, onMarkAll, onOpenCommunity, onCta }: {
  data: State; signedIn: boolean; onClose: () => void;
  onMarkAll: () => void; onOpenCommunity: () => void;
  onCta?: (kind: string) => void;
}) {
  const [showAll, setShowAll] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const unread = data.notifications.filter((n) => !n.read).length;
  const istDay = (ts: number) => new Date(ts + 5.5 * 3600000).toISOString().slice(0, 10);
  const todayKey = istDay(Date.now());
  const visible = showAll ? data.notifications : data.notifications.slice(0, 8);
  const groups: [string, typeof visible][] = [
    ["Today", visible.filter((n) => istDay(n.createdAt) === todayKey)],
    ["Earlier", visible.filter((n) => istDay(n.createdAt) !== todayKey)],
  ];
  const row = (n: (typeof visible)[number]) => {
    const Icon = NOTIF_ICON[n.kind] ?? Bell;
    const actor = [...data.businesses.map((b) => b.name), ...data.creators.map((c) => c.name)]
      .find((name) => `${n.title} ${n.body}`.includes(name));
    const dp = actor ? authorDp(data, actor) : null;
    const cta = NOTIF_CTA[n.kind];
    return (
      <article key={n.id} className="flex items-start gap-2.5 px-4 py-3"
        style={!n.read ? { background: "var(--accent-soft)" } : undefined}>
        {actor && dp
          ? <ProfileDP name={actor} kind={dp.kind} category={dp.category} gender={dp.gender} size={38} />
          : <span className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-full"
              style={{ background: n.read ? "var(--surface2)" : "var(--surface)", color: "var(--accent)" }}>
              <Icon size={16} aria-hidden />
            </span>}
        <div className="min-w-0 flex-1">
          <p className="flex min-w-0 items-center gap-1.5 text-[13px] font-extrabold leading-snug">
            <span className="min-w-0 truncate">{n.title}</span>
            {actor && dp?.igLinked !== undefined && (
              <IgStatusBadge linked={dp.igLinked} handle={dp.igHandle} size={15} />
            )}
            {!n.read && <span aria-label="Unread" className="h-2 w-2 shrink-0 rounded-full" style={{ background: "var(--accent)" }} />}
          </p>
          <p className="truncate text-xs font-semibold text-[var(--dim)]">{n.body}</p>
          <p className="mt-0.5 flex items-center gap-2 text-[11px] font-bold text-[var(--dim)]">
            {timeAgo(n.createdAt)}
            {cta && (
              <button type="button"
                onClick={() => { onClose(); if (onCta) onCta(n.kind); else onOpenCommunity(); }}
                className="font-extrabold underline underline-offset-2" style={{ color: "var(--accent)" }}>
                {cta} →
              </button>
            )}
          </p>
        </div>
      </article>
    );
  };
  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Notifications">
      <button type="button" aria-label="Close notifications" onClick={onClose}
        className="backdrop-enter absolute inset-0 h-full w-full cursor-default bg-[#111111]/45 backdrop-blur-[2px] md:bg-transparent md:backdrop-blur-0" />
      <aside className="sheet-enter absolute inset-x-3 bottom-safe-offset-3 flex max-h-[78svh] flex-col overflow-hidden rounded-[1.75rem] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--elev-3)] md:inset-x-auto md:bottom-auto md:right-5 md:top-[76px] md:w-[384px] md:max-h-[min(620px,calc(100svh-96px))]">
        <div className="flex items-center gap-2 border-b border-[var(--border)] px-4 py-3">
          <Bell size={17} style={{ color: "var(--accent)" }} aria-hidden />
          <h2 className="font-display text-base font-bold">Notifications</h2>
          {unread > 0 && (
            <span className="rounded-full px-2 py-0.5 text-[11px] font-extrabold text-white"
              style={{ background: "var(--accent)" }}>{unread} new</span>
          )}
          <button type="button" onClick={onMarkAll} disabled={unread === 0}
            className="ml-auto text-xs font-extrabold underline underline-offset-2 disabled:opacity-40"
            style={{ color: "var(--accent)" }}>
            Mark all read
          </button>
          <button type="button" onClick={onClose} aria-label="Close notifications"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--surface2)]">
            <X size={16} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto pb-1">
          {groups.map(([label, items]) => items.length > 0 && (
            <section key={label} aria-label={`${label} notifications`}>
              <p className="px-4 pb-0.5 pt-3 text-[11px] font-extrabold uppercase tracking-[0.14em] text-[var(--dim)]">
                {label}
              </p>
              <div className="divide-y divide-[var(--border)]">{items.map(row)}</div>
            </section>
          ))}
          {data.notifications.length === 0 && (
            <p className="px-4 py-10 text-center text-sm font-semibold text-[var(--dim)]">
              All quiet. No notifications — enjoy the peace.
            </p>
          )}
          {!signedIn && (
            <p className="px-4 py-2 text-center text-xs font-semibold text-[var(--dim)]">Demo notifications.</p>
          )}
        </div>
        <div className="flex items-center justify-between border-t border-[var(--border)] px-4 py-2.5 pb-safe">
          {data.notifications.length > 8 && !showAll ? (
            <button type="button" onClick={() => setShowAll(true)}
              className="text-xs font-extrabold underline underline-offset-2" style={{ color: "var(--accent)" }}>
              View all ({data.notifications.length})
            </button>
          ) : (
            <span className="text-xs font-semibold text-[var(--dim)]">
              {data.notifications.length} notification{data.notifications.length === 1 ? "" : "s"}
            </span>
          )}
          <button type="button" onClick={() => { onClose(); onOpenCommunity(); }}
            className="text-xs font-extrabold" style={{ color: "var(--accent)" }}>
            Community →
          </button>
        </div>
      </aside>
    </div>
  );
}
