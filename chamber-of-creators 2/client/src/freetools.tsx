import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  BadgeCheck, Calculator, CalendarDays, Camera, Copy, Crown, Download, FileText, IdCard,
  Handshake, IndianRupee, Link2, Megaphone, MessageCircle, Palette, Plus,
  QrCode, Share2, Sparkles, Star, Trash2, TrendingUp, Wallet, type LucideIcon,
} from "lucide-react";
import {
  BLR_AREAS, BRAND_CREDIT, CRAFT_NAMES, craftServices, inr, LANGUAGES,
  withBrandCredit, type State,
} from "./lib";
import { CollabPill } from "./cards";
import { PairArtSet } from "./visuals";
import { IgStatusBadge, isIgLinked } from "./instagram";
import { Field, Select } from "./modals";
import { PosterMakerPro } from "./poster";
import { downloadA4Pdf } from "./pdf";
import {
  BrandKitEditor, CrownBadge, TemplateFrame, ToolTemplateContext, hasUnsavedCustom, useToolTemplate,
} from "./brandkit";
import { AiStudio, chambReply, copyText, downloadText, InvoiceGenerator } from "./tools";
import { RealQr, drawQrToCanvas, normalizeUrl } from "./qr";
import type { BriefDraft } from "./modals";
import type { Lang } from "./i18n";
import {
  ProOptions, ProToggle, ToolBack, ToolFlow, ToolSectionLabel, docUsesLeft, downloadPlain,
  newFlowRef, readToolInputs, shareOrCopy, useDocCreation, type FlowRef,
} from "./toolflow";

/* Document / menu / poster creation tools: Free 5 uses/day total,
   paid unlimited (separate from saved-version caps). */
const DOC_TOOLS: FreeToolId[] = ["invoice", "mediakit", "agreement", "qrposter", "poster", "reviewqr"];
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";

const FIELDS = actionFields<typeof Actions>();

/* Free Tools growth layer: try instantly as a guest, sign up free (phone
   OTP) only to save / download / share / post. Non-AI tools are unlimited;
   AI tools use the existing taste quota and are labelled simulated. */

export type FreeToolId =
  | "rate" | "invoice" | "mediakit" | "portfolio" | "pitch" | "caption"
  | "agreement" | "earnings" | "qrposter"
  | "briefgen" | "budget" | "roi" | "poster" | "reviewqr" | "whatsapp"
  | "calendar" | "compare";

type ToolMeta = {
  id: FreeToolId; audience: "CR" | "BR" | "both"; icon: LucideIcon;
  title: string; benefit: string; ai?: boolean;
};
export const FREE_TOOLS: ToolMeta[] = [
  { id: "rate", audience: "CR", icon: Calculator, title: "Rate Calculator", benefit: "Know what to charge — no more guessing." },
  { id: "invoice", audience: "CR", icon: FileText, title: "Invoice Generator", benefit: "A clean GST invoice, ready to send." },
  { id: "mediakit", audience: "CR", icon: BadgeCheck, title: "Media Kit / C-Card maker", benefit: "Your whole story, one tidy link." },
  { id: "portfolio", audience: "CR", icon: Link2, title: "Portfolio Link", benefit: "Samples, services, rates — no PDF hunting." },
  { id: "pitch", audience: "CR", icon: Megaphone, title: "Pitch Generator", benefit: "A pitch that sounds like you, in three languages.", ai: true },
  { id: "caption", audience: "CR", icon: Sparkles, title: "Caption + Bio helper", benefit: "Captions and bios without the blank stare.", ai: true },
  { id: "agreement", audience: "both", icon: Handshake, title: "Agreement / Deal Sheet", benefit: "Clear terms on one page. No fine-print games." },
  { id: "earnings", audience: "CR", icon: Wallet, title: "Earnings Tracker", benefit: "Every payment, tracked till tax time." },
  { id: "qrposter", audience: "CR", icon: QrCode, title: "QR Poster for creators", benefit: "One scan — portfolio and rates, sorted." },
  { id: "briefgen", audience: "BR", icon: Sparkles, title: "Brief Generator", benefit: "A clear gig brief in minutes, not meetings.", ai: true },
  { id: "budget", audience: "BR", icon: IndianRupee, title: "Budget Calculator", benefit: "Honest local prices, before you commit." },
  { id: "roi", audience: "BR", icon: TrendingUp, title: "ROI / Footfall Estimator", benefit: "Will it bring footfall? Do the maths first." },
  { id: "poster", audience: "BR", icon: Palette, title: "Poster & Menu Maker", benefit: "Posters and menus that look shop-ready." },
  { id: "reviewqr", audience: "BR", icon: Star, title: "Review QR Stand", benefit: "Happy customers, one scan from a review." },
  { id: "whatsapp", audience: "BR", icon: MessageCircle, title: "WhatsApp Message Generator", benefit: "Offers and reminders, written for you." },
  { id: "calendar", audience: "BR", icon: CalendarDays, title: "30-Day Content Calendar", benefit: "30 days of ideas. No more “what to post?”", ai: true },
  { id: "compare", audience: "BR", icon: Camera, title: "Shortlist & Compare", benefit: "Compare proof and price, side by side." },
];

const HUB_I18N: Record<Lang, { title: string; sub: string; tryFree: string; seeAll: string }> = {
  en: { title: "Free tools, no card needed", sub: "For any client — even outside Chamber. Try free.", tryFree: "Try free", seeAll: "See all tools" },
  kn: { title: "ಉಚಿತ ಟೂಲ್ಸ್, ಕಾರ್ಡ್ ಬೇಡ", sub: "ಈಗಲೇ ಪ್ರಯತ್ನಿಸಿ — ಉಳಿಸಲು/ಡೌನ್‌ಲೋಡ್ ಮಾಡಲು ಮಾತ್ರ ಉಚಿತ ಸೈನ್ ಅಪ್.", tryFree: "ಉಚಿತ ಪ್ರಯತ್ನಿಸಿ", seeAll: "ಎಲ್ಲಾ ಉಚಿತ ಟೂಲ್ಸ್ ನೋಡಿ" },
  hi: { title: "फ्री टूल्स, कार्ड नहीं चाहिए", sub: "तुरंत आज़माएँ — सेव/डाउनलोड के लिए ही फ्री साइन अप।", tryFree: "फ्री आज़माएँ", seeAll: "सभी फ्री टूल्स देखें" },
};

/* ---- funnel + saved results (local persistence) ---- */
type Funnel = { tried: number; saved: number };
const readJson = <T,>(key: string, fallback: T): T => {
  try { return JSON.parse(localStorage.getItem(key) ?? "") as T; } catch { return fallback; }
};
export function toolFunnel(): Funnel {
  return readJson<Funnel>("coc-tool-funnel", { tried: 0, saved: 0 });
}
function bumpFunnel(kind: keyof Funnel) {
  const f = toolFunnel(); f[kind] += 1;
  try { localStorage.setItem("coc-tool-funnel", JSON.stringify(f)); } catch { /* private mode */ }
}
type SavedTool = { tool: string; title: string; summary: string; at: number };
function saveToolResult(tool: string, title: string, summary: string) {
  const list = readJson<SavedTool[]>("coc-saved-tools", []);
  list.unshift({ tool, title, summary, at: Date.now() });
  try { localStorage.setItem("coc-saved-tools", JSON.stringify(list.slice(0, 20))); } catch { /* private mode */ }
  bumpFunnel("saved");
}

const inputCls = "w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm text-[var(--text)]";
const rowCls = "rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm";
const btnPrimary = "cta-gradient inline-flex items-center gap-1.5 rounded-full px-5 py-3 text-sm font-extrabold";
const btnGhost = "inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-sm font-extrabold";

export function FreeToolsStrip({ role, lang, onOpen, tools: toolsProp, signedIn = false }: {
  role: "CR" | "BR"; lang: Lang; onOpen: (tool: FreeToolId | null) => void; tools?: FreeToolId[];
  signedIn?: boolean;
}) {
  const t = HUB_I18N[lang];
  // Home shows the top 3 tools only — equal cards, one symmetrical row.
  // Members see their own category's tools, never a sign-up prompt.
  const popular = toolsProp ?? (signedIn
    ? (role === "BR" ? ["briefgen", "budget", "poster"] : ["rate", "invoice", "pitch"]) as FreeToolId[]
    : (["rate", "invoice", "poster"] as FreeToolId[]));
  const tools = popular.map((id) => FREE_TOOLS.find((x) => x.id === id)).filter((x) => x !== undefined);
  return (
    <section data-spy="tools" className="phone-tools-strip pair-host mt-12" aria-label={t.title}>
      <PairArtSet pair={6} top="0px" right="96px" />
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="eyebrow">{t.title}</p>
          <h2 className="mt-1 font-display text-4xl font-extrabold leading-[1.02] sm:text-5xl">
            {role === "CR" ? "Price it, pitch it, get paid" : "Plan it, post it, fill the shop"}
          </h2>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[var(--dim)]">
            {signedIn ? "For your next client — saved to your account." : t.sub}
          </p>
        </div>
        <button type="button" onClick={() => onOpen(null)}
          className="py-2 text-sm font-extrabold" style={{ color: "var(--accent)" }}>
          {t.seeAll} →
        </button>
      </div>
      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        {tools.map((tool, i) => (
          <article key={tool.id} className="card-lift rise premium-surface flex h-full flex-col rounded-[1.75rem] p-5"
            style={{ animationDelay: `${i * 70}ms` }}>
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl text-white shadow-[var(--elev-1)]"
              style={{ background: "var(--grad)" }}>
              <tool.icon size={21} />
            </span>
            <h3 className="mt-3 font-display text-[22px] font-extrabold">{tool.title}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--dim)]">{tool.benefit}</p>
            <button type="button" onClick={() => onOpen(tool.id)}
              aria-label={`${t.tryFree}: ${tool.title}`}
              className="mt-auto inline-flex min-h-11 items-end self-start pt-4 text-sm font-extrabold" style={{ color: "var(--accent)" }}>
              {t.tryFree} →
            </button>
          </article>
        ))}
      </div>
      <p className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold text-[var(--dim)]">
        {signedIn ? (
          <><span className="font-extrabold text-[var(--text)]">Yours to use.</span> Results save to your account.</>
        ) : (
          <><span className="font-extrabold text-[var(--text)]">Free to try.</span> Sign up only to save.</>
        )}
      </p>
    </section>
  );
}

type HubProps = {
  data: State; signedIn: boolean; isPro?: boolean; planName?: string; onUpgrade?: () => void;
  role: "CR" | "BR"; lang: Lang;
  initialTool: FreeToolId | null;
  creditsUsed: number; creditsLimit: number;
  onUseCredit: () => boolean;
  requireAuth: (reason: string, action: () => void) => void;
  onNotice: (msg: string) => void;
  onStudio: (tab: "ccard" | "deal" | "upi" | "brandkit") => void;
  /* Reports dedicated tool page open/closed to the Tools shell. */
  onToolPage?: (open: boolean) => void;
  onPostBriefDraft: (draft: BriefDraft) => void;
  onCompare: () => void;
  onFind: () => void;
  onProfile: () => void;
  defaultCraft?: string;
  defaultBizType?: string;
  /* Inside the Tools page the page already carries the heading. */
  embedded?: boolean;
};

export function FreeToolsHub(props: HubProps) {
  const { signedIn, role, lang, requireAuth, onNotice } = props;
  const t = HUB_I18N[lang];
  const [audienceState, setAudience] = useState<"CR" | "BR">(role);
  // Signed in, tools follow your category — no other-side browsing.
  const audience = signedIn ? role : audienceState;
  const [tool, setTool] = useState<FreeToolId>(props.initialTool ?? (props.role === "BR" ? "briefgen" : "rate"));
  const [savedTick, setSavedTick] = useState(0);
  /* Dedicated tool page: null = tools list; otherwise that one tool
     alone — Back → Editor → Preview. */
  const [page, setPage] = useState<FreeToolId | "brandkit" | null>(props.initialTool ?? null);
  const showBrandKit = page === "brandkit";
  // Web menu / landing can switch the open tool while the hub is mounted.
  useEffect(() => {
    if (!props.initialTool) return;
    setPage(props.initialTool);
    setTool(props.initialTool);
    const meta = FREE_TOOLS.find((x) => x.id === props.initialTool);
    if (meta && meta.audience !== "both") setAudience(meta.audience);
  }, [props.initialTool]);
  // Account switch Creator ⇄ Brand: panel follows the new category.
  useEffect(() => {
    if (!signedIn) return;
    const meta = FREE_TOOLS.find((x) => x.id === tool);
    if (meta && meta.audience !== "both" && meta.audience !== role) {
      setTool(role === "BR" ? "briefgen" : "rate");
    }
  }, [signedIn, role, tool]);
  const saved = readJson<SavedTool[]>("coc-saved-tools", []);
  void savedTick;
  /* Create→save→view flow for the open tool (versions per plan). */
  const flowRef = useMemo(() => newFlowRef(), []);
  const openTool = (id: FreeToolId) => {
    setTool(id); setPage(id); bumpFunnel("tried");
    window.setTimeout(() => window.scrollTo({ top: 0, behavior: "smooth" }), 40);
  };
  const openBrandKit = () => {
    setPage("brandkit");
    window.setTimeout(() => window.scrollTo({ top: 0, behavior: "smooth" }), 40);
  };
  const backToList = () => {
    setPage(null);
    window.setTimeout(() => window.scrollTo({ top: 0, behavior: "smooth" }), 40);
  };
  useEffect(() => { props.onToolPage?.(page !== null); }, [page]); // eslint-disable-line react-hooks/exhaustive-deps
  /** Gate only save/download/share/post — the result itself is always free.
      After the action, the tool switches to view-only (saved version). */
  const gate = (toolTitle: string, summary: string, action: () => void) => {
    if (hasUnsavedCustom(tool)) {
      onNotice("Custom colours & font — save them with membership, or pick a template.");
      props.onUpgrade?.();
      return;
    }
    const isDocTool = DOC_TOOLS.includes(tool);
    if (isDocTool && docUsesLeft(!!props.isPro) <= 0) {
      useDocCreation(!!props.isPro, props.onUpgrade, onNotice); // prompts upgrade
      return;
    }
    requireAuth(
      `Sign up to save your ${toolTitle} result.`,
      () => {
        if (isDocTool && !useDocCreation(!!props.isPro, props.onUpgrade, onNotice)) return;
        saveToolResult(tool, toolTitle, summary);
        setSavedTick((n) => n + 1);
        action();
        flowRef.requestView?.();
        onNotice("Saved.");
      });
  };
  const ctx = { ...props, gate, openTool, flowRef };
  return (
    <section className="phone-tools-hub" aria-label={t.title}>
      {page === null && (<>
      {!props.embedded && (<>
      <p className="eyebrow">{t.title}</p>
      <h2 className="mt-1 font-display text-4xl font-extrabold leading-[1.02] sm:text-5xl">
        Tools that earn their keep
      </h2>
      </>)}
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--dim)]">
        {signedIn
          ? role === "BR"
            ? "Tools for your brand — brief, budget, poster, reviews."
            : "Tools for your craft — price, pitch, invoice, get paid."
          : t.sub}{" "}
        AI: {props.creditsUsed}/{props.creditsLimit > 9000 ? "∞" : props.creditsLimit} runs used.
      </p>
      {!signedIn && (
      <div className="mt-4 flex gap-1.5" role="group" aria-label="Tools for">
        {(["CR", "BR"] as const).map((a) => (
          <button key={a} type="button" onClick={() => setAudience(a)} aria-pressed={audience === a}
            className="inline-flex min-h-11 items-center rounded-full px-4 py-2.5 text-sm font-extrabold"
            style={audience === a
              ? { background: "var(--text)", color: "var(--bg)" }
              : { background: "var(--surface)", color: "var(--dim)", border: "1px solid var(--border)" }}>
            {a === "CR" ? "For creators" : "For brands & shops"}
          </button>
        ))}
      </div>
      )}
      <div className="phone-tools-grid mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
        {([
          { tab: "ccard" as const, icon: IdCard, title: "My C-Card", benefit: "Your visiting card — same as the home preview." },
          { tab: "deal" as const, icon: Handshake, title: "Deal agreement", benefit: "A4 deal sheet — terms clear before work." },
          { tab: "upi" as const, icon: QrCode, title: "UPI payment", benefit: "Collect advance direct. Keep 100%." },
        ]).map((x) => (
          <article key={x.tab} className="card-lift premium-surface rounded-3xl p-4">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl"
              style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
              <x.icon size={19} />
            </span>
            <h3 className="mt-2.5 font-display text-lg font-semibold leading-tight">{x.title}</h3>
            <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">{x.benefit}</p>
            <button type="button" onClick={() => props.onStudio(x.tab)}
              aria-label={`Open ${x.title}`}
              className="mt-1 inline-flex min-h-11 items-center py-2 text-sm font-extrabold" style={{ color: "var(--accent)" }}>
              Open →
            </button>
          </article>
        ))}
        <article className="card-lift premium-surface rounded-3xl p-4" style={{ borderColor: "var(--gold)" }}>
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl"
            style={{ background: "var(--gold-soft)", color: "var(--gold)" }}>
            <Palette size={19} />
          </span>
          <h3 className="mt-2.5 font-display text-lg font-semibold leading-tight">Brand Kit
            {!props.isPro && <span className="ml-2 align-middle"><CrownBadge /></span>}
          </h3>
          <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
            {props.isPro
              ? "Your logo, colours & font — saved once, on your exports."
              : "Three templates free. Save a custom kit with membership."}
          </p>
          <button type="button"
            onClick={openBrandKit}
            aria-label="Open Brand Kit"
            className="mt-1 inline-flex min-h-11 items-center py-2 text-sm font-extrabold" style={{ color: "var(--accent)" }}>
            Open Brand Kit →
          </button>
        </article>
        {FREE_TOOLS.filter((x) => x.audience === audience || x.audience === "both").map((x) => (
          <article key={x.id} className="card-lift premium-surface rounded-3xl p-4"
            style={tool === x.id ? { borderColor: "var(--accent)" } : undefined}>
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl"
              style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
              <x.icon size={19} />
            </span>
            <h3 className="mt-2.5 font-display text-lg font-semibold leading-tight">{x.title}
              {x.ai && <span className="ml-2 rounded-full px-2 py-0.5 align-middle text-xs font-extrabold"
                style={{ background: "var(--gold-soft)", color: "var(--gold)" }}>AI · free taste</span>}
            </h3>
            <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">{x.benefit}</p>
            <button type="button" onClick={() => openTool(x.id)}
              aria-label={`${t.tryFree}: ${x.title}`}
              className="mt-1 inline-flex min-h-11 items-center py-2 text-sm font-extrabold" style={{ color: "var(--accent)" }}>
              {t.tryFree} →
            </button>
          </article>
        ))}
      </div>
      </>)}

      {page !== null && (
      <div id="free-tool-panel">
        <ToolBack onBack={backToList} />
        {showBrandKit ? (
          <section aria-label="Brand Kit" className="premium-surface rounded-3xl p-5 sm:p-6">
            <ToolSectionLabel>Editor</ToolSectionLabel>
            <h3 className="mt-1 flex items-center gap-2 font-display text-2xl font-semibold leading-tight">
              Brand Kit {!props.isPro && <CrownBadge />}
            </h3>
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[var(--dim)]">
              {props.isPro
                ? "Save your logo, colours and font once — it rides on your exports."
                : "Three templates free. Preview custom colours + font, save with membership."}
            </p>
            <div className="mt-4">
              <BrandKitEditor isPro={!!props.isPro} planName={props.planName} onUpgrade={props.onUpgrade} onNotice={onNotice}
                defaultName={props.data.profile?.name ?? ""} defaultHandle={props.data.profile?.handle ?? ""} />
            </div>
          </section>
        ) : (
          <ToolTemplateContext.Provider value={{
            toolKey: tool,
            label: FREE_TOOLS.find((x) => x.id === tool)?.title ?? "Tool",
            isPro: !!props.isPro, onUpgrade: props.onUpgrade, onNotice,
          }}>
            {DOC_TOOLS.includes(tool) && (
              <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-[var(--dim)]" role="status">
                {props.isPro
                  ? "Document creations: unlimited on your plan."
                  : <>Document creations today: {docUsesLeft(false)}/5 free left · unlimited <CrownBadge /></>}
              </p>
            )}
            {tool === "compare" ? (
              <ToolPanel tool={tool} ctx={ctx} />
            ) : (
              <ToolFlow key={tool} flowKey={tool} flowRef={flowRef}
                title={FREE_TOOLS.find((x) => x.id === tool)?.title ?? "Tool"}
                gateSave={gate} onNotice={onNotice}
                planName={props.planName} onUpgrade={props.onUpgrade}
                emptyHint="Create your result first, then save.">
                <ToolPanel tool={tool} ctx={ctx} />
              </ToolFlow>
            )}
          </ToolTemplateContext.Provider>
        )}
      </div>
      )}

      {page === null && saved.length > 0 && (
        <section aria-label="Saved tool results" className="mt-6 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <h3 className="font-display text-lg font-semibold">
            {signedIn ? "Saved to your account" : "Your tool results on this device"}
          </h3>
          <ul className="mt-2 space-y-1.5 text-sm text-[var(--dim)]">
            {saved.slice(0, 10).map((s, i) => {
              const reopenId = FREE_TOOLS.find((x) => x.id === s.tool)?.id;
              return (
                <li key={`${s.at}-${i}`} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="min-w-0 flex-1"><strong className="text-[var(--text)]">{s.title}</strong> · {s.summary}</span>
                  <span>{new Date(s.at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span>
                  {reopenId && (
                    <button type="button" onClick={() => openTool(reopenId)}
                      aria-label={`Reopen ${s.title}`}
                      className="rounded-full border border-[var(--border)] px-3 py-1.5 text-xs font-extrabold"
                      style={{ color: "var(--accent)" }}>
                      Reopen
                    </button>
                  )}
                  <button type="button"
                    aria-label={`Copy saved ${s.title} summary`}
                    onClick={async () => onNotice(await copyText(`${s.title}: ${s.summary}`) ? "Saved result copied." : "Couldn't copy.")}
                    className="rounded-full border border-[var(--border)] px-3 py-1.5 text-xs font-extrabold">
                    Copy
                  </button>
                  <button type="button"
                    aria-label={`Delete saved ${s.title}`}
                    onClick={() => {
                      const next = saved.filter((_, j) => j !== i);
                      try { localStorage.setItem("coc-saved-tools", JSON.stringify(next)); } catch { /* private mode */ }
                      setSavedTick((n) => n + 1);
                    }}
                    className="rounded-full border border-[var(--border)] px-3 py-1.5 text-xs font-extrabold"
                    style={{ color: "var(--rose)" }}>
                    Delete
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" className={btnGhost}
              onClick={async () => onNotice(await copyText(
                "Join Chamber of Creators — free tools, 0% commission: chamberofcreators.in")
                ? "Invite copied." : "Couldn’t copy.")}>
              <Share2 size={15} /> Invite a creator
            </button>
            <button type="button" className={btnPrimary}
              onClick={() => role === "BR" ? props.onFind() : props.onProfile()}>
              {role === "BR" ? "Find creators →" : "Complete C-Card →"}
            </button>
          </div>
        </section>
      )}
    </section>
  );
}

type Ctx = HubProps & {
  gate: (toolTitle: string, summary: string, action: () => void) => void;
  openTool: (id: FreeToolId) => void;
  flowRef: FlowRef;
};

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="rise premium-surface rounded-3xl p-5 sm:p-6">
      <ToolSectionLabel>Editor</ToolSectionLabel>
      <h3 className="mt-1 font-display text-2xl font-semibold leading-tight">{title}</h3>
      <div className="mt-4">{children}</div>
    </section>
  );
}
/* Professional output preview frame shared by every tool: the
   result renders as the finished document/card/message, with a
   live-preview bar. Saved views clone this node as-is. */
function ResultBox({ label = "Output preview", children }: { label?: string; children: ReactNode }) {
  return (
    <TemplateFrame>
      <div data-tool-result aria-live="polite" aria-label={`Live preview — ${label}`} className="output-preview">
        <p className="output-preview-bar">Preview · {label}<span className="output-live">Live</span></p>
        <div className="output-paper">{children}</div>
      </div>
    </TemplateFrame>
  );
}
function OutputFoot({ left, right }: { left: string; right?: string }) {
  return (
    <p className="output-foot">
      <span>{left}</span>
      <span>{right ?? "Created with Chamber of Creators · chamberofcreators.in"}</span>
    </p>
  );
}
function GateButtons({ ctx, toolTitle, summary, downloadLabel, onDownload, extra, validate }: {
  ctx: Ctx; toolTitle: string; summary: string; downloadLabel: string;
  onDownload: () => void; extra?: ReactNode;
  /** Checked before the sign-up gate, so guests fix inputs first. */
  validate?: () => boolean;
}) {
  return (
    <div className="mt-4 flex flex-wrap gap-2">
      <button type="button" className={btnPrimary}
        onClick={() => { if (!validate || validate()) ctx.gate(toolTitle, summary, onDownload); }}>
        <Download size={15} /> {ctx.signedIn ? downloadLabel : `${downloadLabel} — free account`}
      </button>
      {extra}
    </div>
  );
}

function ToolPanel({ tool, ctx }: { tool: FreeToolId; ctx: Ctx }) {
  switch (tool) {
    case "rate": return <RateCalculator ctx={ctx} />;
    case "invoice": return (
      <Panel title="Invoice Generator">
        <InvoiceGenerator defaultParty="Café Aroma, Indiranagar" defaultAmount={12000}
          flowRef={ctx.flowRef}
          onNotice={ctx.onNotice} isPro={!!ctx.isPro} onUpgrade={ctx.onUpgrade}
          brandName={ctx.signedIn ? ctx.data.profile?.name ?? "" : ""}
          chamberId={ctx.signedIn ? ctx.data.profile?.chamberId ?? "" : ""}
          onGateDownload={(action) => ctx.gate("Invoice Generator", "GST invoice", action)} />
        <p className="mt-3 text-sm text-[var(--dim)]">Collect advances in Tools → UPI.</p>
      </Panel>
    );
    case "mediakit": return <MediaKitMaker ctx={ctx} />;
    case "portfolio": return <PortfolioLink ctx={ctx} />;
    case "pitch": return <PitchGenerator ctx={ctx} />;
    case "caption": return (
      <Panel title="Caption + Bio helper">
        <CaptionSets ctx={ctx} />
        <AiStudio creditsUsed={ctx.creditsUsed} creditsLimit={ctx.creditsLimit} isPro={!!ctx.isPro}
          onUseCredit={ctx.onUseCredit} onNotice={ctx.onNotice} onUpgrade={ctx.onUpgrade}
          onGateCopy={(action) => ctx.gate("Caption + Bio helper", "AI caption/bio", action)} />
      </Panel>
    );
    case "agreement": return <AgreementGenerator ctx={ctx} />;
    case "earnings": return <EarningsTracker ctx={ctx} />;
    case "qrposter": return <QrPoster ctx={ctx} kind="creator" />;
    case "briefgen": return <BriefGenerator ctx={ctx} />;
    case "budget": return <BudgetCalculator ctx={ctx} />;
    case "roi": return <RoiEstimator ctx={ctx} />;
    case "poster": return <PosterMakerPro isPro={!!ctx.isPro} onUpgrade={ctx.onUpgrade} onNotice={ctx.onNotice} gate={ctx.gate} flowRef={ctx.flowRef} />;
    case "reviewqr": return <QrPoster ctx={ctx} kind="review" />;
    case "whatsapp": return <WhatsAppGenerator ctx={ctx} />;
    case "calendar": return <ContentCalendar ctx={ctx} />;
    case "compare": return <CompareTool ctx={ctx} />;
  }
}


/* ---------- Shortlist & compare preview ---------- */
function CompareTool({ ctx }: { ctx: Ctx }) {
  const [restored] = useState(() => readToolInputs<{ sortBy: string; highlight: boolean }>("compare"));
  const [sortBy, setSortBy] = useState(restored?.sortBy ?? "Score");
  const [highlight, setHighlight] = useState(restored?.highlight ?? true);
  const saved = ctx.data.creators.filter((c) => ctx.data.shortlist.includes(c.id)).slice(0, 3)
    .sort((a, b) => sortBy === "Price (low first)"
      ? (a.serviceRates[0]?.price ?? a.reelPrice) - (b.serviceRates[0]?.price ?? b.reelPrice)
      : sortBy === "Rating" ? b.rating - a.rating
      : sortBy === "Fastest reply" ? a.responseHrs - b.responseHrs
      : b.organicScore - a.organicScore);
  const bestId = highlight && saved.length
    ? [...saved].sort((a, b) => b.organicScore - a.organicScore)[0]?.id : null;
  const body = saved.length
    ? ["COMPARE — saved creators",
       ...saved.map((c) => `${c.name} · ${c.craft} · ${c.area || c.city} · Score ${c.organicScore} · from ${inr(c.serviceRates[0]?.price ?? c.reelPrice)} · ${c.rating.toFixed(1)}★ · ${c.collabs} gigs`),
      ].join("\n")
    : "";
  ctx.flowRef.current = {
    title: "Shortlist & Compare",
    summary: saved.length ? `${saved.length} creators compared` : "Compare saved creators",
    body,
    validate: () => {
      if (!saved.length) { ctx.onNotice("Save creators in Find first, then compare."); return false; }
      return true;
    },
    download: () => { downloadPlain("creator-compare.txt", body); ctx.onNotice("Compare downloaded."); },
    downloadLabel: "Download compare",
    share: () => { void shareOrCopy("Creator compare", body, ctx.onNotice); },
    inputs: { ids: saved.map((c) => c.id), sortBy, highlight },
  };
  const rows: [string, (c: (typeof saved)[number]) => string][] = [
    ["Craft", (c) => c.craft],
    ["Area", (c) => c.area || c.city],
    ["Organic Score", (c) => String(c.organicScore)],
    ["From", (c) => inr(c.serviceRates[0]?.price ?? c.reelPrice)],
    ["Rating", (c) => `${c.rating.toFixed(1)}★`],
    ["Gigs done", (c) => String(c.collabs)],
    ["Replies in", (c) => `~${c.responseHrs}h`],
    ["Collabs", (c) => c.collabPref === "paid-only" ? "Paid only" : c.collabPref === "barter-only" ? "Barter only" : "Paid + Barter"],
  ];
  return (
    <Panel title="Shortlist & Compare">
      <p className="text-sm leading-relaxed text-[var(--dim)]">
        Compare up to 3 saved creators. You have{" "}
        <strong className="text-[var(--text)]">{ctx.data.shortlist.length} saved</strong> right now.
      </p>
      <ProOptions hint="rank the shortlist">
        <Select label="Sort creators by" value={sortBy} onChange={setSortBy}
          options={["Score", "Price (low first)", "Rating", "Fastest reply"]} />
        <ProToggle label="Highlight best score" hint="Marks the strongest proof"
          checked={highlight} onChange={setHighlight} />
      </ProOptions>
      <TemplateFrame>
      <div data-tool-result aria-live="polite" aria-label="Live preview — Creator compare" className="output-preview">
        <p className="output-preview-bar">Compare preview<span className="output-live">Live</span></p>
        <div className="output-paper">
          {saved.length === 0 ? (
            <div className="text-center">
              <p className="font-display text-lg font-extrabold">No creators saved yet</p>
              <p className="mx-auto mt-1 max-w-sm text-sm text-[var(--dim)]">
                Tap the bookmark on any creator in Find — proof, price and score land here side by side.
              </p>
              <div className="output-stat-grid mt-4 text-left" aria-hidden>
                <p className="output-stat"><span>Organic Score</span><b>—</b></p>
                <p className="output-stat"><span>Rate</span><b>—</b></p>
                <p className="output-stat"><span>Rating</span><b>—</b></p>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[26rem] border-collapse text-sm">
                <thead>
                  <tr>
                    <th className="p-2 text-left text-xs font-extrabold uppercase tracking-wide text-[var(--dim)]">Creator</th>
                    {saved.map((c) => (
                      <th key={c.id} className="p-2 text-left align-top">
                        <span className="block font-display font-extrabold">{c.name}
                          {c.id === bestId && <span className="ml-1.5 rounded-full px-2 py-0.5 align-middle text-[11px] font-extrabold" style={{ background: "var(--green-soft)", color: "var(--green)" }}>Best score</span>}
                        </span>
                        <span className="block text-xs font-semibold text-[var(--dim)]">@{c.handle}{c.isDemo ? " · demo" : ""}</span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map(([label, get]) => (
                    <tr key={label} className="border-t border-dashed border-[var(--border)]">
                      <th className="p-2 text-left font-semibold text-[var(--dim)]">{label}</th>
                      {saved.map((c) => (
                        <td key={c.id} className="p-2 font-bold">{get(c)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <OutputFoot left="Proof and price, side by side" />
        </div>
      </div>
      </TemplateFrame>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" className={btnPrimary} onClick={ctx.onCompare}>Open compare →</button>
        <button type="button" className={btnGhost} onClick={ctx.onFind}>Find creators</button>
      </div>
    </Panel>
  );
}

/* ---------- Media kit / C-Card maker ---------- */
const MEDIA_SECTIONS = ["About", "Services", "Rates", "Portfolio", "Stats", "Collabs"] as const;
function MediaKitMaker({ ctx }: { ctx: Ctx }) {
  const p = ctx.data.profile;
  const [restored] = useState(() => readToolInputs<{ handle: string; sections: string[]; tagline?: string; availability?: string; showContact?: boolean }>("mediakit"));
  const [handle, setHandle] = useState(restored?.handle ?? p?.handle ?? "");
  const [sections, setSections] = useState<string[]>(restored?.sections ?? [...MEDIA_SECTIONS]);
  const [tagline, setTagline] = useState(restored?.tagline ?? p?.tagline ?? "");
  const [availability, setAvailability] = useState(restored?.availability ?? "Available this week");
  const [showContact, setShowContact] = useState(restored?.showContact ?? true);
  const clean = handle.trim().toLowerCase().replace(/^@/, "");
  const valid = /^[a-z0-9._]{3,30}$/.test(clean);
  const name = p?.name ?? "Your name";
  const craft = p?.craft ?? "Social / Reels";
  const services = p?.services.length ? p.services : craftServices(craft).slice(0, 3);
  const rates = p?.serviceRates.length ? p.serviceRates
    : (RATE_BASE[craft] ?? []).map(([label, price, unit]) => ({ label, price, unit }));
  const samples = p?.portfolioSamples.length ? p.portfolioSamples.map((x) => x.title)
    : ["Best work sample 1", "Best work sample 2", "Best work sample 3"];
  const kitText = [
    `MEDIA KIT — ${name} (${craft})`,
    `chamberofcreators.in/@${clean || "yourhandle"}`,
    ...(tagline.trim() ? [tagline.trim()] : []),
    ...(sections.includes("About") ? [`About: ${p?.tagline || `${craft} · ${p?.area || p?.city || "Bengaluru"} · ${p?.language || "Kannada"}`}`] : []),
    `Availability: ${availability}`,
    ...(showContact ? ["Contact: masked — unlocks after deal confirmation"] : []),
    ...(sections.includes("Services") ? [`Services: ${services.join(", ")}`] : []),
    ...(sections.includes("Rates") ? ["Rates:", ...rates.map((r) => `• ${r.label}: ${inr(r.price)} / ${r.unit}`)] : []),
    ...(sections.includes("Portfolio") ? ["Portfolio:", ...samples.map((x) => `• ${x}`)] : []),
    ...(sections.includes("Stats") ? [`Stats: ${isIgLinked(p?.settings) ? `Instagram @${p?.settings.igHandle} linked · verified insights` : "Instagram not linked · portfolio proof"}`] : []),
    ...(sections.includes("Collabs") ? [`Collabs: ${p?.collabPref === "paid-only" ? "Paid only" : p?.collabPref === "barter-only" ? "Barter only" : "Paid + Barter"}`] : []),
    BRAND_CREDIT,
  ].join("\n");
  ctx.flowRef.current = {
    title: "Media Kit / C-Card maker",
    summary: `chamberofcreators.in/@${clean || "yourhandle"}`,
    body: kitText,
    validate: () => {
      if (clean && !valid) { ctx.onNotice("Use 3–30 letters, numbers, . or _."); return false; }
      return true;
    },
    download: () => { void downloadA4Pdf("media-kit.pdf", "Media Kit", kitText); ctx.onNotice("Media kit A4 PDF downloaded."); },
    downloadLabel: "Download media kit A4 PDF",
    share: () => { void shareOrCopy("Media Kit", kitText, ctx.onNotice); },
    downloadReady: !!restored,
    inputs: { handle, sections, tagline, availability, showContact },
  };
  return (
    <Panel title="Media Kit / C-Card maker">
      <p className="text-sm leading-relaxed text-[var(--dim)]">
        Work, rates and record. One link.
      </p>
      <div className="mt-4 max-w-md">
        <Field label="Pick your handle — chamberofcreators.in/@">
          <input aria-label="Pick your Chamber handle" className={`${inputCls} font-mono2`} value={handle}
            onChange={(e) => setHandle(e.target.value.replace(/[^a-zA-Z0-9._]/g, "").toLowerCase())}
            placeholder="yourhandle" />
        </Field>
        <p className="mt-1.5 text-xs font-semibold text-[var(--dim)]" role="status">
          {clean
            ? valid ? `chamberofcreators.in/@${clean} — available to claim.` : "Use 3–30 letters, numbers, dots or _."
            : "e.g. yourname.blr"}
        </p>
      </div>
      <p className="mt-4 text-xs font-extrabold uppercase tracking-wide text-[var(--dim)]">Sections</p>
      <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Media kit sections">
        {MEDIA_SECTIONS.map((sec) => {
          const on = sections.includes(sec);
          return (
            <button key={sec} type="button" aria-pressed={on}
              onClick={() => setSections(on ? sections.filter((x) => x !== sec) : [...sections, sec])}
              className="rounded-full border px-3.5 py-2 text-[13px] font-extrabold"
              style={on
                ? { background: "var(--accent)", color: "#fff", borderColor: "var(--accent)" }
                : { borderColor: "var(--border)", color: "var(--dim)" }}>
              {sec}
            </button>
          );
        })}
      </div>
      <ProOptions hint="headline & booking line">
        <Field label="Headline / tagline">
          <input aria-label="Media kit headline" className={inputCls} value={tagline}
            onChange={(e) => setTagline(e.target.value)} placeholder="What you make, for whom" />
        </Field>
        <Select label="Availability" value={availability} onChange={setAvailability}
          options={["Available this week", "Booking next week", "Weekends only", "Waitlist open"]} />
        <ProToggle label="Show masked contact" hint="Unlocks after deal confirmation"
          checked={showContact} onChange={setShowContact} />
      </ProOptions>
      <TemplateFrame>
      <div data-tool-result aria-live="polite" aria-label="Live media kit preview" className="output-preview">
        <p className="output-preview-bar">Media kit · A4<span className="output-live">Live</span></p>
        <div className="output-paper">
        <p className="flex min-w-0 items-center gap-1.5 font-display text-xl font-extrabold">
          <span className="min-w-0 truncate">{name}</span>
          <IgStatusBadge linked={isIgLinked(p?.settings)} handle={p?.settings.igHandle} />
        </p>
        <p className="font-mono2 text-xs font-bold" style={{ color: "var(--accent)" }}>
          chamberofcreators.in/@{clean || "yourhandle"}
        </p>
        {sections.includes("About") && (
          <p className="mt-2 text-sm text-[var(--dim)]">
            {p?.tagline || `${craft} · ${p?.area || p?.city || "Bengaluru"} · ${p?.language || "Kannada"}`}
          </p>
        )}
        {sections.includes("Services") && (
          <p className="mt-2.5 flex flex-wrap gap-1.5">
            {services.map((x) => (
              <span key={x} className="rounded-full px-2.5 py-1 text-xs font-bold"
                style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>{x}</span>
            ))}
          </p>
        )}
        {sections.includes("Rates") && (
          <ul className="mt-3 space-y-1 text-sm">
            {rates.map((r) => (
              <li key={r.label} className="flex justify-between gap-3">
                <span className="text-[var(--dim)]">{r.label}</span>
                <span className="font-mono2 font-extrabold">{inr(r.price)} <span className="text-xs text-[var(--dim)]">/ {r.unit}</span></span>
              </li>
            ))}
          </ul>
        )}
        {sections.includes("Portfolio") && (
          <ul className="mt-3 space-y-1 text-sm text-[var(--dim)]">
            {samples.map((x) => <li key={x}>▸ {x}</li>)}
          </ul>
        )}
        {sections.includes("Stats") && (
          <p className="mt-3 text-sm font-semibold">
            {isIgLinked(p?.settings)
              ? <>Instagram @{p?.settings.igHandle} linked · verified insights</>
              : "Instagram not linked · portfolio proof"}
          </p>
        )}
        {tagline.trim() && <p className="mt-2 font-semibold">{tagline.trim()}</p>}
        <p className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <span className="rounded-full px-2.5 py-1 text-xs font-bold" style={{ background: "var(--green-soft)", color: "var(--green)" }}>{availability}</span>
          {showContact && <span className="rounded-full bg-[var(--surface2)] px-2.5 py-1 text-xs font-bold text-[var(--dim)]">Contact after confirmation</span>}
        </p>
        {sections.includes("Collabs") && (
          <p className="mt-2.5"><CollabPill pref={p?.collabPref ?? "paid-barter"} /></p>
        )}
        <OutputFoot left="One link · rates + proof upfront" />
        </div>
      </div>
      </TemplateFrame>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" className={btnPrimary}
          onClick={() => {
            if (clean && !valid) { ctx.onNotice("Use 3–30 letters, numbers, . or _."); return; }
            if (clean) {
              try {
                const draft = readJson<Record<string, unknown>>("coc-ccard-draft", {});
                localStorage.setItem("coc-ccard-draft", JSON.stringify({ ...draft, handle: clean }));
              } catch { /* private mode */ }
            }
            ctx.onStudio("ccard");
          }}>
          Design C-Card →
        </button>
        <button type="button" className={btnGhost} onClick={() => ctx.openTool("portfolio")}>
          Preview link
        </button>
        <button type="button" className={btnGhost}
          onClick={() => ctx.gate("Media Kit", `chamberofcreators.in/@${clean || "yourhandle"}`, () => {
            void downloadA4Pdf("media-kit.pdf", "Media Kit", kitText);
            ctx.onNotice("Media kit A4 PDF downloaded.");
          })}>
          <Download size={15} /> Download kit · A4 PDF
        </button>
        <button type="button" className={btnGhost}
          onClick={() => ctx.gate("Media Kit", `chamberofcreators.in/@${clean || "yourhandle"}`, async () =>
            ctx.onNotice(await copyText(kitText) ? "Media kit copied." : "Couldn't copy."))}>
          <Copy size={15} /> Copy kit
        </button>
      </div>
    </Panel>
  );
}

/* ---------- Rate calculator ---------- */
const RATE_BASE: Record<string, [string, number, string][]> = {
  "Social / Reels": [["Reel", 2500, "reel"], ["Story set", 800, "set"], ["UGC video", 4000, "video"]],
  "Design": [["Logo & brand kit", 15000, "project"], ["Menu design", 5000, "project"], ["Social creatives pack", 6000, "month"]],
  "Photography": [["Product shoot", 12000, "half-day"], ["Wedding day", 35000, "day"], ["Portrait session", 6000, "session"]],
  "Videography": [["Brand film", 25000, "project"], ["Wedding film", 45000, "event"], ["Event coverage", 15000, "day"]],
  "Editing": [["Reel edit", 800, "video"], ["YouTube edit", 3500, "video"], ["Wedding film edit", 12000, "film"]],
  "Art": [["Café mural", 18000, "wall"], ["Illustration", 4000, "piece"], ["Custom portrait", 3500, "piece"]],
  "Music": [["Jingle", 12000, "track"], ["Live set", 20000, "event"], ["Background score", 8000, "track"]],
  "Writing": [["Reel script", 2500, "script"], ["Brand copy project", 6000, "project"], ["Caption pack", 5000, "month"]],
  "Makeup & Styling": [["Bridal makeup", 15000, "event"], ["Party makeup", 3500, "session"], ["Shoot styling", 8000, "day"]],
  "Animation": [["Explainer video", 18000, "minute"], ["Logo animation", 6000, "project"], ["Motion pack", 9000, "pack"]],
  "Dance": [["Sangeet choreography", 12000, "event"], ["Dance cover", 6000, "video"], ["Class session", 1500, "session"]],
  "Podcast & Anchoring": [["Event anchoring", 8000, "event"], ["Podcast episode", 10000, "episode"], ["Modelling shoot", 8000, "day"]],
};
type RateInputs = { craft: string; deliverable: string; area: string; experience: number; followers: number; usage: string; rush: boolean; qty: number; travelKm?: number; exclusivity?: string; revisions?: number; advancePct?: number };
function RateCalculator({ ctx }: { ctx: Ctx }) {
  const [restored] = useState(() => readToolInputs<RateInputs>("rate"));
  const [craft, setCraft] = useState(restored?.craft ?? ctx.defaultCraft ?? ctx.data.profile?.craft ?? "Design");
  const options = RATE_BASE[craft] ?? RATE_BASE["Social / Reels"]!;
  const [deliverable, setDeliverable] = useState(restored?.deliverable ?? options[0]?.[0] ?? "Reel");
  const [area, setArea] = useState(restored?.area ?? "Indiranagar");
  const [experience, setExperience] = useState(restored?.experience ?? 3);
  const [followers, setFollowers] = useState(restored?.followers ?? 10000);
  const [usage, setUsage] = useState(restored?.usage ?? "Organic / standard");
  const [rush, setRush] = useState(restored?.rush ?? false);
  const [qty, setQty] = useState(restored?.qty ?? 1);
  const [travelKm, setTravelKm] = useState(restored?.travelKm ?? 5);
  const [exclusivity, setExclusivity] = useState(restored?.exclusivity ?? "None");
  const [revisions, setRevisions] = useState(restored?.revisions ?? 1);
  const [advancePct, setAdvancePct] = useState(restored?.advancePct ?? 50);
  const base = (options.find((o) => o[0] === deliverable) ?? options[0])!;
  const why: [string, number][] = [["Bengaluru base rate", 1]];
  if (["Indiranagar", "Koramangala", "MG Road"].includes(area)) why.push([`${area} premium area`, 1.15]);
  if (experience >= 5) why.push([`${experience} yrs experience`, 1.3]);
  else if (experience >= 2) why.push([`${experience} yrs experience`, 1.15]);
  if (craft === "Social / Reels" && followers >= 50000) why.push(["50k+ followers", 1.6]);
  else if (craft === "Social / Reels" && followers >= 10000) why.push(["10k+ followers", 1.25]);
  if (usage === "Paid ads / full usage") why.push(["Paid ads / full usage rights", 1.5]);
  if (rush) why.push(["Rush delivery (48h)", 1.25]);
  if (travelKm > 15) why.push([`Travel ${travelKm} km`, 1.1]);
  if (exclusivity === "30 days") why.push(["Category exclusivity · 30 days", 1.2]);
  else if (exclusivity === "7 days") why.push(["Category exclusivity · 7 days", 1.08]);
  if (revisions > 1) why.push([`${revisions} revisions included`, 1 + (revisions - 1) * 0.05]);
  const mid = Math.round(base[1] * why.reduce((n, [, m]) => n * m, 1) / 100) * 100;
  const low = Math.round(mid * 0.8 / 100) * 100;
  const high = Math.round(mid * 1.25 / 100) * 100;
  const bundle = qty >= 4 ? 0.9 : qty >= 2 ? 0.95 : 1;
  const total = Math.round(mid * qty * bundle / 100) * 100;
  const advance = Math.round(total * advancePct / 100 / 50) * 50;
  const card = [
    `RATE CARD — ${craft} · ${area}, Bengaluru (demo benchmark)`,
    `${base[0]}: ${inr(low)}–${inr(high)} per ${base[2]}`,
    `Suggested quote: ${inr(mid)}${qty > 1 ? ` × ${qty} = ${inr(total)}${bundle < 1 ? ` (bundle −${Math.round((1 - bundle) * 100)}%)` : ""}` : ""}`,
    ...why.map(([label, m]) => `• ${label}: ×${m}`),
    `Advance ${advancePct}% ${inr(advance)} · balance ${inr(total - advance)}. Direct UPI 0%.`,
    `Travel ${travelKm} km · exclusivity ${exclusivity.toLowerCase()} · ${revisions} revision${revisions === 1 ? "" : "s"}.`,
    "Created with Chamber of Creators · https://chamberofcreators.in",
  ].join("\n");
  ctx.flowRef.current = {
    title: "Rate Calculator", summary: `${craft} ${base[0]} ${inr(low)}–${inr(high)}`, body: card,
    download: () => { void downloadA4Pdf("my-rate-card.pdf", "Rate Card", card); ctx.onNotice("Rate card A4 PDF downloaded."); },
    share: () => { void shareOrCopy("Rate card", card, ctx.onNotice); },
    downloadReady: !!restored?.craft,
    inputs: { craft, deliverable, area, experience, followers, usage, rush, qty, travelKm, exclusivity, revisions, advancePct } satisfies RateInputs,
  };
  return (
    <Panel title="Rate Calculator">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Select label="Your craft" value={craft}
          onChange={(v) => { setCraft(v); setDeliverable((RATE_BASE[v] ?? [])[0]?.[0] ?? ""); }}
          options={CRAFT_NAMES} />
        <Select label="Deliverable" value={deliverable} onChange={setDeliverable}
          options={options.map((o) => o[0])} />
        <Select label="Bengaluru area" value={area} onChange={setArea} options={BLR_AREAS} />
        <Field label="Years of experience">
          <input aria-label="Years of experience" type="number" min={0} max={40} className={inputCls}
            value={experience} onChange={(e) => setExperience(Math.min(40, Math.max(0, Number(e.target.value) || 0)))} />
        </Field>
        {craft === "Social / Reels" && (
          <Field label="Followers">
            <input aria-label="Followers" type="number" min={0} className={inputCls}
              value={followers} onChange={(e) => setFollowers(Math.min(100000000, Math.max(0, Number(e.target.value) || 0)))} />
          </Field>
        )}
        <Select label="Usage rights" value={usage} onChange={setUsage}
          options={["Organic / standard", "Paid ads / full usage"]} />
        <Field label={`How many (${base[2]}s)?`}>
          <input aria-label="Quantity" type="number" min={1} max={50} className={inputCls}
            value={qty} onChange={(e) => setQty(Math.min(50, Math.max(1, Number(e.target.value) || 1)))} />
        </Field>
        <label className="flex cursor-pointer items-end gap-2 pb-1 text-sm font-semibold">
          <input type="checkbox" checked={rush} onChange={(e) => setRush(e.target.checked)}
            className="h-5 w-5" aria-label="Rush delivery" /> Rush delivery (48h)
        </label>
      </div>
      <ProOptions hint="terms that move the price">
        <Field label="Travel distance (km)">
          <input aria-label="Travel distance in kilometres" type="number" className={inputCls}
            value={travelKm} onChange={(e) => setTravelKm(Math.min(200, Math.max(0, Number(e.target.value) || 0)))} />
        </Field>
        <Select label="Category exclusivity" value={exclusivity} onChange={setExclusivity}
          options={["None", "7 days", "30 days"]} />
        <Field label="Revisions included">
          <input aria-label="Revisions included in rate" type="number" className={inputCls}
            value={revisions} onChange={(e) => setRevisions(Math.min(10, Math.max(0, Number(e.target.value) || 0)))} />
        </Field>
        <Field label="Advance %">
          <input aria-label="Advance percentage for rate card" type="number" className={inputCls}
            value={advancePct} onChange={(e) => setAdvancePct(Math.min(100, Math.max(0, Number(e.target.value) || 0)))} />
        </Field>
      </ProOptions>
      <ResultBox label="Rate card">
        <p className="output-kicker">{craft} · {area}, Bengaluru</p>
        <p className="mt-1 font-display text-xl font-extrabold">{base[0]}</p>
        <p className="mt-2 font-display text-3xl font-extrabold tracking-tight">
          {inr(low)}–{inr(high)}
          <span className="ml-2 align-middle text-sm font-semibold text-[var(--dim)]">per {base[2]}</span>
        </p>
        <div className="output-bar-track mt-3" aria-hidden>
          <div className="output-bar-fill" style={{ width: `${Math.round(((mid - low) / Math.max(1, high - low)) * 100)}%` }} />
        </div>
        <p className="mt-1.5 text-sm font-bold">Suggested quote {inr(mid)} <span className="font-semibold text-[var(--dim)]">· Bengaluru demo benchmark</span></p>
        <div className="mt-3">
          {why.map(([label, m]) => (
            <p key={label} className="output-row">
              <span className="text-[var(--dim)]">{label}</span>
              <span className="output-leader" aria-hidden />
              <span className="font-mono2 font-extrabold">×{m}</span>
            </p>
          ))}
        </div>
        <div className="output-stat-grid mt-4">
          <p className="output-stat"><span>{qty > 1 ? `${qty} × total` : "Total"}</span><b>{inr(total)}{bundle < 1 ? ` (−${Math.round((1 - bundle) * 100)}%)` : ""}</b></p>
          <p className="output-stat"><span>Advance {advancePct}%</span><b>{inr(advance)}</b></p>
          <p className="output-stat"><span>Balance</span><b>{inr(total - advance)}</b></p>
        </div>
        <OutputFoot left="Direct UPI · 0% commission" />
      </ResultBox>
      {ctx.planName === "Pro" ? (
        <div className="mt-3 rounded-2xl border border-[var(--border)] bg-[var(--surface2)] p-4" aria-label="Pro rate optimiser">
          <p className="flex items-center gap-1.5 text-sm font-extrabold">Rate optimiser <CrownBadge /></p>
          <div className="mt-2 grid gap-2 text-sm font-semibold sm:grid-cols-3">
            <p>Essential<br /><span className="font-display text-lg font-extrabold">{inr(low)}</span></p>
            <p>Standard ★<br /><span className="font-display text-lg font-extrabold">{inr(mid)}</span></p>
            <p>Premium<br /><span className="font-display text-lg font-extrabold">{inr(high)}</span></p>
          </div>
          <p className="mt-2 text-[13px] text-[var(--dim)]">Quote Standard, keep Premium for usage/rush. Advance {inr(advance)}.</p>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-3 rounded-2xl border border-[var(--border)] p-4" style={{ background: "var(--accent-soft)" }}>
          <p className="min-w-0 flex-1 text-sm font-semibold">
            <strong>Rate optimiser</strong> — three-tier quote, with membership.
          </p>
          <button type="button" onClick={ctx.onUpgrade}
            className="cta-gradient inline-flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2.5 text-sm font-extrabold">
            <Crown size={15} aria-hidden /> See plans
          </button>
        </div>
      )}
      <GateButtons ctx={ctx} toolTitle="Rate Calculator"
        summary={`${craft} ${base[0]} ${inr(low)}–${inr(high)}`}
        downloadLabel="Download rate card A4 PDF"
        onDownload={() => { void downloadA4Pdf("my-rate-card.pdf", "Rate Card", card); ctx.onNotice("Rate card A4 PDF downloaded."); }}
        extra={(
          <>
          <button type="button" className={btnGhost}
            onClick={() => ctx.gate("Rate Calculator", `${craft} rate card`, async () => {
              ctx.onNotice(await copyText(card) ? "Rate card copied." : "Couldn’t copy.");
            })}>
            <Copy size={15} /> Copy card
          </button>
          <button type="button" className={btnGhost} onClick={() => ctx.openTool("pitch")}>
            Pitch brand →
          </button>
          </>
        )} />
    </Panel>
  );
}

/* ---------- Portfolio link ---------- */
function PortfolioLink({ ctx }: { ctx: Ctx }) {
  const p = ctx.data.profile;
  const [restored] = useState(() => readToolInputs<{ name: string; craft: string; area: string; tagline?: string; servicesText?: string; samplesText?: string; startRate?: number; showRate?: boolean }>("portfolio"));
  const [name, setName] = useState(restored?.name ?? p?.name ?? "Aarav Menon");
  const [craft, setCraft] = useState(restored?.craft ?? p?.craft ?? "Design");
  const [area, setArea] = useState(restored?.area || p?.area || "Indiranagar");
  const [tagline, setTagline] = useState(restored?.tagline ?? p?.tagline ?? "");
  const [servicesText, setServicesText] = useState(restored?.servicesText ?? "");
  const [samplesText, setSamplesText] = useState(restored?.samplesText ?? "");
  const [startRate, setStartRate] = useState(restored?.startRate ?? 2500);
  const [showRate, setShowRate] = useState(restored?.showRate ?? true);
  const handle = (p?.handle ?? name.toLowerCase().replace(/[^a-z0-9]+/g, ".")).replace(/^\.|\.$/g, "");
  const services = servicesText.trim()
    ? servicesText.split(",").map((x) => x.trim()).filter(Boolean).slice(0, 6)
    : p?.services.length && craft === p.craft ? p.services : craftServices(craft).slice(0, 3);
  const SAMPLES: Record<string, string[]> = {
    "Design": ["Café identity + menu system", "Boutique logo & packaging", "Festive creatives pack"],
    "Photography": ["Menu shoot — 25 edited photos", "Product flat-lays for delivery apps", "Wedding highlights set"],
    "Videography": ["60-sec brand film", "Wedding teaser", "Event coverage reel"],
    "Editing": ["12-reel monthly pack", "YouTube long-form edit", "Wedding film edit"],
    "Social / Reels": ["Weekend café reel — 48k views", "Kannada voiceover series", "Launch-day story set"],
    "Art": ["Café wall mural", "Custom portrait commission", "Festive illustration series"],
    "Music": ["15-sec brand jingle", "Live café set", "Reel background score"],
    "Writing": ["Reel scripts pack", "Menu & brand copy", "Caption calendar"],
    "Makeup & Styling": ["Bridal look book", "Shoot styling day", "Party makeup set"],
    "Animation": ["Explainer video", "Logo animation", "Motion creatives pack"],
    "Dance": ["Sangeet choreography", "Dance cover video", "Weekend class batch"],
    "Podcast & Anchoring": ["Event anchoring reel", "Podcast episode", "Brand launch hosting"],
  };
  const samples = samplesText.trim()
    ? samplesText.split("\n").map((x) => x.trim()).filter(Boolean).slice(0, 6)
    : p?.portfolioSamples.length && craft === p.craft
      ? p.portfolioSamples.map((s) => s.title)
      : SAMPLES[craft] ?? SAMPLES.Design!;
  const link = `https://chamberofcreators.in/@${handle || "yourhandle"}`;
  ctx.flowRef.current = {
    title: "Portfolio Link",
    summary: `chamberofcreators.in/@${handle || "yourhandle"}`,
    body: `${name || "Your name"} · ${craft} · ${area}, Bengaluru${tagline.trim() ? `\n${tagline.trim()}` : ""}\n${services.join(", ")}\n${samples.map((s) => `▸ ${s}`).join("\n")}${showRate && startRate > 0 ? `\nFrom ${inr(startRate)}` : ""}\n${link}`,
    download: () => ctx.onStudio("ccard"),
    downloadLabel: "Claim link",
    share: () => { void shareOrCopy("Portfolio Link", link, ctx.onNotice); },
    downloadReady: !!restored,
    inputs: { name, craft, area, tagline, servicesText, samplesText, startRate, showRate },
  };
  return (
    <Panel title="Portfolio Link">
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Your name">
          <input aria-label="Your name" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Select label="Your craft" value={craft} onChange={setCraft} options={CRAFT_NAMES} />
        <Select label="Bengaluru area" value={area} onChange={setArea} options={BLR_AREAS} />
      </div>
      <ProOptions hint="your page, your words">
        <Field label="Tagline">
          <input aria-label="Portfolio tagline" className={inputCls} value={tagline}
            onChange={(e) => setTagline(e.target.value)} placeholder="What you make, for whom" />
        </Field>
        <Field label="Services (comma separated)">
          <input aria-label="Portfolio services" className={inputCls} value={servicesText}
            onChange={(e) => setServicesText(e.target.value)} placeholder="Logo, Menu design, Packaging" />
        </Field>
        <Field label="Starting rate (₹)">
          <input aria-label="Portfolio starting rate in rupees" type="number" min={0} className={inputCls}
            value={startRate} onChange={(e) => setStartRate(Math.max(0, Number(e.target.value) || 0))} />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Work samples (one per line)">
            <textarea aria-label="Portfolio work samples" className={inputCls} rows={3} value={samplesText}
              onChange={(e) => setSamplesText(e.target.value)} placeholder={"Café identity + menu\nBoutique packaging"} />
          </Field>
        </div>
        <ProToggle label="Show starting rate" hint="From-price on your page"
          checked={showRate} onChange={setShowRate} />
      </ProOptions>
      <p className="mt-5 text-xs font-extrabold uppercase tracking-wide text-[var(--dim)]" role="status">
        Preview · Portfolio page · live
      </p>
      <TemplateFrame>
      <div data-tool-result aria-live="polite" aria-label="Live portfolio preview" className="ccard-object mt-2 px-5 py-5">
        <div className="relative z-[2]">
          <p className="font-mono2 text-xs font-bold opacity-80">chamberofcreators.in/@{handle || "yourhandle"}</p>
          <p className="mt-1 font-display text-2xl font-semibold">{name || "Your name"}</p>
          <p className="text-sm opacity-90">{craft} · {area}, Bengaluru</p>
          {tagline.trim() && <p className="mt-1 text-sm font-semibold">{tagline.trim()}</p>}
          {showRate && startRate > 0 && <p className="mt-1 text-sm font-extrabold">From {inr(startRate)}</p>}
          <p className="mt-3 flex flex-wrap gap-1.5">
            {services.map((s) => (
              <span key={s} className="rounded-full bg-white/15 px-2.5 py-1 text-xs font-bold">{s}</span>
            ))}
          </p>
          <ul className="mt-3 space-y-1 text-sm opacity-90">
            {samples.map((s) => <li key={s}>▸ {s}</li>)}
          </ul>
          <button type="button"
            onClick={() => ctx.gate("Portfolio Link", link, async () =>
              ctx.onNotice(await copyText(`Namaskara! Portfolio + rates: ${link}`)
                ? "Intro copied." : `Link: ${link}`))}
            className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-2 text-sm font-extrabold text-neutral-900">
            <MessageCircle size={15} /> WhatsApp me
          </button>
        </div>
      </div>
      </TemplateFrame>
      <GateButtons ctx={ctx} toolTitle="Portfolio Link" summary={`chamberofcreators.in/@${handle}`}
        downloadLabel="Claim link"
        onDownload={() => ctx.onStudio("ccard")}
        extra={(
          <button type="button" className={btnGhost}
            onClick={() => ctx.gate("Portfolio Link", link, async () =>
              ctx.onNotice(await copyText(link) ? `Link copied: ${link}` : `Link: ${link}`))}>
            <Copy size={15} /> Copy link
          </button>
        )} />
    </Panel>
  );
}

/* ---------- Caption sets: 3 ready captions + hashtag sets ---------- */
type CaptionInputs = { topic: string; place: string; tone: string; lang: string; sets: { caption: string; tags: string }[]; length?: string; cta?: string; tagCount?: number; emoji?: boolean };
function CaptionSets({ ctx }: { ctx: Ctx }) {
  const [restored] = useState(() => readToolInputs<CaptionInputs>("caption"));
  const [topic, setTopic] = useState(restored?.topic ?? "weekend breakfast combo");
  const [place, setPlace] = useState(restored?.place ?? "Indiranagar, Bengaluru");
  const [tone, setTone] = useState(restored?.tone ?? "Friendly");
  const [lang, setLang] = useState(restored?.lang ?? "English");
  const [sets, setSets] = useState<{ caption: string; tags: string }[]>(restored?.sets ?? []);
  const [length, setLength] = useState(restored?.length ?? "Standard");
  const [cta, setCta] = useState(restored?.cta ?? "Save this");
  const [tagCount, setTagCount] = useState(restored?.tagCount ?? 5);
  const [emoji, setEmoji] = useState(restored?.emoji ?? true);
  const generate = () => {
    if (!topic.trim()) { ctx.onNotice("Add topic."); return; }
    if (!ctx.onUseCredit()) { ctx.onNotice("AI limit reached. Membership raises it."); return; }
    const t = topic.trim();
    const tagBase = t.toLowerCase().replace(/[^a-z0-9 ]/g, "").split(/\s+/).filter(Boolean);
    const camel = tagBase.map((w) => w[0]?.toUpperCase() + w.slice(1)).join("");
    const areaTag = place.split(",")[0]?.replace(/\s+/g, "") ?? "Bengaluru";
    const byLang: Record<string, string[]> = {
      English: [
        `${tone === "Premium" ? "Crafted for the weekend." : "Weekend plans, sorted."} ${t} in ${place}. Save this for your next outing.`,
        `POV: you found ${t} in ${place}. Tag who you are bringing.`,
        `${t} — honest review, no filter. Worth it? Watch till the end.`,
      ],
      Kannada: [
        `ವೀಕೆಂಡ್ ಪ್ಲಾನ್ ರೆಡಿ! ${place} ನಲ್ಲಿ ${t}. ಸೇವ್ ಮಾಡಿ, ಸ್ನೇಹಿತರಿಗೆ ಕಳಿಸಿ.`,
        `${t} — ${place} ನಲ್ಲಿ ಸಿಕ್ಕಿತು. ಯಾರ ಜೊತೆ ಹೋಗ್ತೀರಾ? ಟ್ಯಾಗ್ ಮಾಡಿ.`,
        `${t} ನಿಜವಾದ ರಿವ್ಯೂ, ಫಿಲ್ಟರ್ ಇಲ್ಲ. ಕೊನೆಯವರೆಗೂ ನೋಡಿ.`,
      ],
      Hindi: [
        `वीकेंड प्लान तय! ${place} में ${t}. सेव करो, दोस्तों को भेजो।`,
        `${t} — ${place} में मिला। किसके साथ जाओगे? टैग करो।`,
        `${t} का ईमानदार रिव्यू, बिना फ़िल्टर। अंत तक देखो।`,
      ],
    };
    const captions = byLang[lang] ?? byLang.English!;
    const tagSets = [
      `#${camel} #${areaTag} #Bengaluru #NammaBengaluru #WeekendPlans`,
      `#${areaTag}Eats #BangaloreDiaries #${camel} #SupportLocal #ChamberOfCreators`,
      `#${camel} #BengaluruCreator #LocalFirst #${areaTag} #MustTry`,
    ];
    const ctaLine = cta === "None" ? "" : ` ${cta}.`;
    setSets(captions.map((caption, i) => {
      let text = length === "Short" ? caption.split(". ")[0] + "."
        : length === "Long" ? `${caption} Full details in the reel — watch till the end and tell us your pick in comments.`
        : caption;
      text = `${emoji ? "✨ " : ""}${text}${ctaLine}`;
      const tags = (tagSets[i] ?? tagSets[0]!).split(" ").slice(0, tagCount).join(" ");
      return { caption: text, tags };
    }));
  };
  const captionBody = sets.map((set, i) => `Set ${i + 1}\n${set.caption}\n${set.tags}`).join("\n\n");
  const domBody = () => Array.from(document.querySelectorAll<HTMLElement>("[data-tool-result]"))
    .map((n) => n.innerText.trim()).filter(Boolean).join("\n\n");
  ctx.flowRef.current = {
    title: "Caption + Bio helper", summary: sets.length ? `3 caption sets · ${topic}` : "AI caption / bio",
    body: captionBody,
    validate: () => {
      if (!captionBody && !domBody()) { ctx.onNotice("Generate first, then save."); return false; }
      return true;
    },
    download: () => { downloadPlain("captions.txt", captionBody || domBody()); ctx.onNotice("Captions downloaded."); },
    share: () => { void shareOrCopy("Caption + Bio helper", captionBody || domBody(), ctx.onNotice); },
    downloadReady: !!restored?.sets?.length,
    inputs: { topic, place, tone, lang, sets, length, cta, tagCount, emoji } satisfies CaptionInputs,
  };
  return (
    <div className="mb-6">
      <p className="text-sm font-extrabold">Caption sets — 3 ready to post</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Topic"><input aria-label="Caption topic" className={inputCls} value={topic} onChange={(e) => setTopic(e.target.value)} /></Field>
        <Field label="Place"><input aria-label="Caption place" className={inputCls} value={place} onChange={(e) => setPlace(e.target.value)} /></Field>
        <Select label="Tone" value={tone} onChange={setTone} options={["Friendly", "Premium", "Funny"]} />
        <Select label="Language" value={lang} onChange={setLang} options={LANGUAGES} />
      </div>
      <ProOptions hint="shape every set">
        <Select label="Caption length" value={length} onChange={setLength}
          options={["Short", "Standard", "Long"]} />
        <Select label="Call to action" value={cta} onChange={setCta}
          options={["Save this", "Tag your person", "Comment your pick", "DM to book", "None"]} />
        <Field label="Hashtags per set">
          <input aria-label="Hashtags per caption set" type="number" className={inputCls}
            value={tagCount} onChange={(e) => setTagCount(Math.min(5, Math.max(0, Number(e.target.value) || 0)))} />
        </Field>
        <ProToggle label="Emoji opener" hint="✨ at the start"
          checked={emoji} onChange={setEmoji} />
      </ProOptions>
      <button type="button" className={`${btnPrimary} mt-4`} onClick={generate}>
        <Sparkles size={15} /> Generate 3 sets · −1
      </button>
      {(
        <TemplateFrame>
        <div data-tool-result aria-live="polite" aria-label="Live preview — Caption sets" className="output-preview">
          <p className="output-preview-bar">Caption sets · {topic}<span className="output-live">Live</span></p>
          {sets.length === 0 ? (
            <div className="output-paper">
              <p className="font-display text-lg font-extrabold">Your 3 caption sets land here</p>
              <p className="mt-1 text-sm text-[var(--dim)]">Pick a template above, then generate.</p>
            </div>
          ) : (
          <div className="output-paper grid gap-3 lg:grid-cols-3">
          {sets.map((set, i) => (
            <article key={i} className="flex flex-col rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 text-sm leading-relaxed shadow-sm">
              <p className="flex items-center gap-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-extrabold text-white" style={{ background: "var(--grad)" }} aria-hidden>{i + 1}</span>
                <span className="min-w-0">
                  <span className="block truncate font-display font-extrabold">Set {i + 1} · {tone}</span>
                  <span className="block truncate text-xs font-semibold text-[var(--dim)]">{place}</span>
                </span>
              </p>
              <p className="mt-2.5">{set.caption}</p>
              <p className="mt-2 font-semibold" style={{ color: "var(--accent)" }}>{set.tags}</p>
              <button type="button" className={`${btnGhost} mt-3`}
                aria-label={`Copy caption set ${i + 1}`}
                onClick={() => ctx.gate("Caption sets", `Set ${i + 1}: ${topic}`, async () =>
                  ctx.onNotice(await copyText(withBrandCredit(`${set.caption}\n${set.tags}`))
                    ? `Set ${i + 1} copied.` : "Couldn't copy."))}>
                <Copy size={14} /> Copy set
              </button>
            </article>
          ))}
          </div>
          )}
        </div>
        </TemplateFrame>
      )}
      {sets.length > 0 && <p className="mt-2 text-xs font-semibold text-[var(--dim)]">Simulated AI.</p>}
    </div>
  );
}

/* ---------- Pitch generator (AI taste) ---------- */
type PitchInputs = { craft: string; brandType: string; lang: string; area: string; tone: string; out: string; serviceText?: string; proof?: string; cta?: string; startRate?: number };
function PitchGenerator({ ctx }: { ctx: Ctx }) {
  const [restored] = useState(() => readToolInputs<PitchInputs>("pitch"));
  const [craft, setCraft] = useState(restored?.craft ?? ctx.data.profile?.craft ?? "Photography");
  const [brandType, setBrandType] = useState(restored?.brandType ?? "Café / restaurant");
  const [lang, setLang] = useState(restored?.lang ?? "English");
  const [area, setArea] = useState(restored?.area || ctx.data.profile?.area || "Indiranagar");
  const [tone, setTone] = useState(restored?.tone ?? "Friendly");
  const [serviceText, setServiceText] = useState(restored?.serviceText ?? "");
  const [proof, setProof] = useState(restored?.proof ?? "");
  const [cta, setCta] = useState(restored?.cta ?? "Share 2 ideas?");
  const [startRate, setStartRate] = useState(restored?.startRate ?? 0);
  const [run, setRun] = useState(0);
  const [out, setOut] = useState(restored?.out ?? "");
  const generate = () => {
    if (!ctx.onUseCredit()) { setOut("AI limit reached. Membership raises it."); return; }
    const service = serviceText.trim() || craftServices(craft)[0] || craft;
    const anchor = (RATE_BASE[craft] ?? RATE_BASE["Social / Reels"])![0]!;
    const openers = [
      `Namaskara! I'm a ${craft.toLowerCase()} creator in ${area}, Bengaluru.`,
      `Namaskara — I make ${service.toLowerCase()} for ${area} brands.`,
      `Hello! ${craft} creator here, based in ${area}.`,
    ];
    const closers = [
      "Send a weekend plan?",
      "Share 2 ideas?",
      "Start with a small gig?",
    ];
    const opener = openers[run % openers.length] ?? openers[0]!;
    const closer = cta.trim() || closers[run % closers.length] || closers[0]!;
    setRun((n) => n + 1);
    const priceLine = startRate > 0
      ? `${service} from ${inr(startRate)}`
      : `${anchor[0]} from ${inr(anchor[1])} per ${anchor[2]}`;
    const pitches: Record<string, string> = {
      English: `${opener} ${service} for ${brandType.toLowerCase()}s — ${priceLine}. Portfolio + rates: chamberofcreators.in/@${ctx.data.profile?.handle ?? "yourhandle"}. ${closer}`,
      Kannada: `ನಮಸ್ಕಾರ! ನಾನು ${area}, ಬೆಂಗಳೂರಿನ ${craft} ಕ್ರಿಯೇಟರ್. ${brandType} ಗಳಿಗೆ ${service} ಮಾಡಿಕೊಡುತ್ತೇನೆ — ${priceLine} ಇಂದ, ಸ್ಪಷ್ಟ ರೇಟ್ ಕಾರ್ಡ್, ಪೋರ್ಟ್‌ಫೋಲಿಯೋ ಪರಿಶೀಲನೆ, ನೇರ UPI ಅಡ್ವಾನ್ಸ್ (0% ಕಮಿಷನ್). ನನ್ನ C-Card ನಲ್ಲಿ ಸ್ಯಾಂಪಲ್‌ಗಳಿವೆ: chamberofcreators.in — ಈ ವಾರಾಂತ್ಯಕ್ಕೆ ಒಂದು ಪ್ಲಾನ್ ಕಳಿಸಲೇ?`,
      Hindi: `नमस्कार! मैं ${area}, बेंगलुरु का ${craft} क्रिएटर हूँ। ${brandType} के लिए ${service} करता/करती हूँ — ${priceLine} से शुरू, साफ़ रेट कार्ड, पोर्टफ़ोलियो-वेरिफ़ाइड, डायरेक्ट UPI एडवांस (0% कमीशन)। मेरे C-Card पर सैंपल हैं: chamberofcreators.in — इस वीकेंड का प्लान भेजूँ?`,
    };
    const toneNote = tone === "Short & direct"
      ? "\n\nShort version: " + `${craft} · ${area} · ${priceLine} · portfolio + rates on my C-Card. Shall I send samples?`
      : tone === "Premium"
        ? "\n\nLead with your best result."
        : "";
    setOut((pitches[lang] ?? pitches.English)
      + (proof.trim() ? `\nProof: ${proof.trim()}` : "")
      + toneNote + "\n\nSimulated AI.");
  };
  const pitchBody = out && !out.startsWith("AI limit reached") ? out : "";
  ctx.flowRef.current = {
    title: "Pitch Generator", summary: `${craft} pitch for ${brandType}`, body: pitchBody,
    validate: () => {
      if (!pitchBody) { ctx.onNotice("Generate pitch first, then save."); return false; }
      return true;
    },
    download: () => { downloadPlain("pitch.txt", pitchBody); ctx.onNotice("Pitch downloaded."); },
    share: () => { void shareOrCopy("Pitch", pitchBody, ctx.onNotice); },
    downloadReady: !!restored?.out,
    inputs: { craft, brandType, lang, area, tone, out, serviceText, proof, cta, startRate } satisfies PitchInputs,
  };
  return (
    <Panel title="Pitch Generator">
      <div className="grid gap-3 sm:grid-cols-3">
        <Select label="Your craft" value={craft} onChange={setCraft} options={CRAFT_NAMES} />
        <Select label="Brand type" value={brandType} onChange={setBrandType}
          options={["Café / restaurant", "Boutique / fashion", "Salon / beauty", "Gym / fitness", "Electronics shop", "Wedding planner"]} />
        <Select label="Language" value={lang} onChange={setLang} options={LANGUAGES} />
        <Select label="Your Bengaluru area" value={area} onChange={setArea} options={BLR_AREAS} />
        <Select label="Tone" value={tone} onChange={setTone} options={["Friendly", "Short & direct", "Premium"]} />
      </div>
      <ProOptions hint="make it yours">
        <Field label="Service you pitch">
          <input aria-label="Service you pitch" className={inputCls} value={serviceText}
            onChange={(e) => setServiceText(e.target.value)} placeholder="e.g. Menu photography" />
        </Field>
        <Field label="Proof line">
          <input aria-label="Pitch proof line" className={inputCls} value={proof}
            onChange={(e) => setProof(e.target.value)} placeholder="e.g. 48k views on last café reel" />
        </Field>
        <Field label="Starting rate (₹, 0 = benchmark)">
          <input aria-label="Pitch starting rate in rupees" type="number" min={0} className={inputCls}
            value={startRate} onChange={(e) => setStartRate(Math.max(0, Number(e.target.value) || 0))} />
        </Field>
        <Select label="Closing ask" value={cta} onChange={setCta}
          options={["Share 2 ideas?", "Send a weekend plan?", "Start with a small gig?", "Shall I send samples?"]} />
      </ProOptions>
      <button type="button" className={`${btnPrimary} mt-4`} onClick={generate}>
        <Sparkles size={15} /> Generate pitch · −1
      </button>
      {!out.startsWith("AI limit reached") && (
        <ResultBox label="Pitch message">
          {!out ? (
            <>
              <p className="font-display text-lg font-extrabold">Your pitch lands here</p>
              <p className="mt-1 text-sm text-[var(--dim)]">Pick a template above, then generate.</p>
            </>
          ) : (<>
          <p className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-extrabold text-white" style={{ background: "var(--grad)" }} aria-hidden>
              {craft.slice(0, 1)}
            </span>
            <span className="min-w-0">
              <span className="block truncate font-display font-extrabold">{craft} creator · {area}</span>
              <span className="block text-xs font-semibold text-[var(--dim)]">To {brandType} · {lang} · {tone}</span>
            </span>
          </p>
          <p className="mt-3 whitespace-pre-wrap rounded-2xl rounded-tl-md bg-[var(--surface2)] p-4 leading-relaxed">{out.replace(/\n\nSimulated AI\.$/, "")}</p>
          <OutputFoot left="Simulated AI · edit before sending" />
          </>)}
        </ResultBox>
      )}
      {out && out.startsWith("AI limit reached") && (
        <p role="alert" className="mt-4 text-sm font-bold" style={{ color: "var(--rose)" }}>{out}</p>
      )}
      {out && !out.startsWith("AI limit reached") && (
        <GateButtons ctx={ctx} toolTitle="Pitch Generator" summary={`${craft} pitch for ${brandType}`}
          downloadLabel="Save pitch"
          onDownload={async () => ctx.onNotice(await copyText(withBrandCredit(out)) ? "Pitch copied." : "Pitch saved.")} />
      )}
    </Panel>
  );
}

/* ---------- Agreement generator ---------- */
type AgreementInputs = { creator: string; brand: string; deliverables: string; fee: number; usage: string; revisions: number; handover: string; raw: string; deadline: string; clauses: string[]; project?: string; advancePct?: number; dueDays?: number; location?: string };
function AgreementGenerator({ ctx }: { ctx: Ctx }) {
  const [restored] = useState(() => readToolInputs<AgreementInputs>("agreement"));
  const [creator, setCreator] = useState(restored?.creator ?? "Sana Iqbal (Photography)");
  const [brand, setBrand] = useState(restored?.brand ?? "Spice Route Kitchen, Indiranagar");
  const [deliverables, setDeliverables] = useState(restored?.deliverables ?? "25 edited photos in 5 days");
  const [fee, setFee] = useState(restored?.fee ?? 15000);
  const [usage, setUsage] = useState(restored?.usage ?? "Menu + social + delivery apps, 12 months");
  const [revisions, setRevisions] = useState(restored?.revisions ?? 1);
  const [handover, setHandover] = useState(restored?.handover ?? "Drive link with edited JPG + WebP");
  const [raw, setRaw] = useState(restored?.raw ?? "RAW files as paid add-on");
  const [deadline, setDeadline] = useState(restored?.deadline ?? new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10));
  const CLAUSES: [string, string][] = [
    ["Cancellation", "Cancel 48h+ before shoot: advance refunded. Later: pay for work done."],
    ["Late payment", "Balance due on delivery. Late payment pauses usage rights."],
    ["Kill fee", "Brand cancels after approval: 50% fee payable."],
    ["Exclusivity", "No competing brand in same category for 30 days."],
    ["Credit / tagging", "Brand tags creator on every post using the work."],
    ["Reshoot", "One reshoot for creator error. Brand changes are a new gig."],
    ["Travel & food", "Travel beyond 15 km and shoot-day food reimbursed."],
    ["GST / TDS", "GST extra if registered. TDS certificate shared in 30 days."],
    ["Disputes", "Chamber reviews the deal sheet and chats, decision in 48 hours."],
  ];
  const [clauses, setClauses] = useState<string[]>(restored?.clauses ?? ["Cancellation", "Late payment", "Credit / tagging"]);
  const [project, setProject] = useState(restored?.project ?? "");
  const [advancePct, setAdvancePct] = useState(restored?.advancePct ?? 50);
  const [dueDays, setDueDays] = useState(restored?.dueDays ?? 2);
  const [location, setLocation] = useState(restored?.location ?? "Bengaluru");
  const advance = Math.round(fee * advancePct / 100);
  const text = [
    "CHAMBER OF CREATORS — DEAL SHEET (demo)",
    ...(project.trim() ? [`Project: ${project.trim()}`] : []),
    `Creator: ${creator.trim() || "—"}`, `Brand: ${brand.trim() || "—"}`,
    `Location: ${location}`,
    `Deliverables: ${deliverables.trim() || "—"}`,
    `Deadline: ${deadline}`,
    `Fee: ${inr(fee)} · advance ${advancePct}% ${inr(advance)} · balance ${inr(fee - advance)} due within ${dueDays} days`,
    `Usage rights: ${usage}`,
    `Revisions included: ${revisions}`,
    `File handover: ${handover}`,
    `Raw / source files: ${raw}`,
    ...CLAUSES.filter(([name]) => clauses.includes(name)).map(([name, body]) => `${name}: ${body}`),
    BRAND_CREDIT,
  ].join("\n");
  const valid = () => {
    if (!creator.trim() || !brand.trim()) { ctx.onNotice("Add both names."); return false; }
    if (!deliverables.trim()) { ctx.onNotice("Add deliverables."); return false; }
    if (!(fee > 0)) { ctx.onNotice("Add fee."); return false; }
    if (!deadline) { ctx.onNotice("Pick deadline."); return false; }
    return true;
  };
  ctx.flowRef.current = {
    title: "Agreement Generator", summary: `${brand} deal sheet ${inr(fee)}`, body: text,
    validate: valid,
    download: () => { void downloadA4Pdf("chamber-deal-sheet.pdf", "Deal Sheet", text); ctx.onNotice("Deal sheet A4 PDF downloaded."); },
    share: () => { void shareOrCopy("Deal sheet", text, ctx.onNotice); },
    downloadReady: !!restored?.creator,
    inputs: { creator, brand, deliverables, fee, usage, revisions, handover, raw, deadline, clauses, project, advancePct, dueDays, location } satisfies AgreementInputs,
  };
  return (
    <Panel title="Agreement Generator">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Creator"><input aria-label="Creator" className={inputCls} value={creator} onChange={(e) => setCreator(e.target.value)} /></Field>
        <Field label="Brand"><input aria-label="Brand" className={inputCls} value={brand} onChange={(e) => setBrand(e.target.value)} /></Field>
        <Field label="Deliverables"><input aria-label="Deliverables" className={inputCls} value={deliverables} onChange={(e) => setDeliverables(e.target.value)} /></Field>
        <Field label="Fee (₹)"><input aria-label="Fee in rupees" type="number" min={0} className={inputCls} value={fee} onChange={(e) => setFee(Math.max(0, Number(e.target.value) || 0))} /></Field>
        <Select label="Usage rights" value={usage} onChange={setUsage}
          options={["Organic only", "Organic repost by brand, 30 days", "Paid ads usage, 30 days",
            "Menu + social + delivery apps, 12 months", "Full brand usage, all media, forever"]} />
        <Field label="Revisions included"><input aria-label="Revisions included" type="number" className={inputCls} value={revisions} onChange={(e) => setRevisions(Math.min(10, Math.max(0, Number(e.target.value) || 0)))} /></Field>
        <Field label="File handover"><input aria-label="File handover" className={inputCls} value={handover} onChange={(e) => setHandover(e.target.value)} /></Field>
        <Field label="Raw / source files"><input aria-label="Raw or source files" className={inputCls} value={raw} onChange={(e) => setRaw(e.target.value)} /></Field>
        <Field label="Deadline"><input aria-label="Deadline" type="date" className={inputCls} value={deadline} onChange={(e) => setDeadline(e.target.value)} /></Field>
      </div>
      <ProOptions hint="project terms">
        <Field label="Project title">
          <input aria-label="Agreement project title" className={inputCls} value={project}
            onChange={(e) => setProject(e.target.value)} placeholder="e.g. Weekend menu shoot" />
        </Field>
        <Field label="Advance %">
          <input aria-label="Agreement advance percentage" type="number" className={inputCls}
            value={advancePct} onChange={(e) => setAdvancePct(Math.min(100, Math.max(0, Number(e.target.value) || 0)))} />
        </Field>
        <Field label="Balance due (days)">
          <input aria-label="Agreement balance due in days" type="number" className={inputCls}
            value={dueDays} onChange={(e) => setDueDays(Math.min(60, Math.max(0, Number(e.target.value) || 0)))} />
        </Field>
        <Field label="Shoot / work location">
          <input aria-label="Agreement work location" className={inputCls} value={location}
            onChange={(e) => setLocation(e.target.value)} />
        </Field>
      </ProOptions>
      <p className="mt-4 text-xs font-extrabold uppercase tracking-wide text-[var(--dim)]">Clauses</p>
      <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Agreement clauses">
        {CLAUSES.map(([name]) => {
          const on = clauses.includes(name);
          return (
            <button key={name} type="button" aria-pressed={on}
              onClick={() => setClauses(on ? clauses.filter((x) => x !== name) : [...clauses, name])}
              className="rounded-full border px-3.5 py-2 text-[13px] font-extrabold"
              style={on
                ? { background: "var(--accent)", color: "#fff", borderColor: "var(--accent)" }
                : { borderColor: "var(--border)", color: "var(--dim)" }}>
              {name}
            </button>
          );
        })}
      </div>
      <ResultBox label="Deal sheet">
        <p className="output-kicker">Chamber of Creators · Deal sheet</p>
        <p className="mt-1 font-display text-xl font-extrabold leading-snug">{project.trim() || deliverables.trim() || "Deliverables"}</p>
        {project.trim() && <p className="mt-0.5 text-sm font-semibold text-[var(--dim)]">{deliverables} · {location}</p>}
        <div className="output-stat-grid mt-3">
          <p className="output-stat"><span>Creator</span><b className="text-[15px]">{creator.trim() || "—"}</b></p>
          <p className="output-stat"><span>Brand</span><b className="text-[15px]">{brand.trim() || "—"}</b></p>
          <p className="output-stat"><span>Deadline</span><b className="text-[15px]">{deadline}</b></p>
        </div>
        <div className="mt-3">
          <p className="output-row"><span className="text-[var(--dim)]">Fee</span><span className="output-leader" aria-hidden /><span className="font-mono2 font-extrabold">{inr(fee)}</span></p>
          <p className="output-row"><span className="text-[var(--dim)]">Advance ({advancePct}%)</span><span className="output-leader" aria-hidden /><span className="font-mono2 font-extrabold">{inr(advance)}</span></p>
          <p className="output-row"><span className="text-[var(--dim)]">Balance · due in {dueDays}d</span><span className="output-leader" aria-hidden /><span className="font-mono2 font-extrabold">{inr(fee - advance)}</span></p>
          <p className="output-row"><span className="text-[var(--dim)]">Usage rights</span><span className="output-leader" aria-hidden /><span className="max-w-[55%] text-right font-bold">{usage}</span></p>
          <p className="output-row"><span className="text-[var(--dim)]">Revisions</span><span className="output-leader" aria-hidden /><span className="font-bold">{revisions} included</span></p>
          <p className="output-row"><span className="text-[var(--dim)]">File handover</span><span className="output-leader" aria-hidden /><span className="max-w-[55%] text-right font-bold">{handover}</span></p>
          <p className="output-row"><span className="text-[var(--dim)]">Raw / source files</span><span className="output-leader" aria-hidden /><span className="max-w-[55%] text-right font-bold">{raw}</span></p>
        </div>
        {clauses.length > 0 && (
          <div className="mt-3 space-y-2">
            {CLAUSES.filter(([name]) => clauses.includes(name)).map(([name, body]) => (
              <p key={name} className="rounded-xl bg-[var(--surface2)] px-3.5 py-2.5 text-[13px] leading-relaxed">
                <strong>{name}.</strong> <span className="text-[var(--dim)]">{body}</span>
              </p>
            ))}
          </div>
        )}
        <OutputFoot left="Direct UPI · 0% commission · demo sheet" />
      </ResultBox>
      <GateButtons ctx={ctx} toolTitle="Agreement Generator" summary={`${brand} deal sheet ${inr(fee)}`}
        downloadLabel="Download deal sheet A4 PDF" validate={valid}
        onDownload={() => { void downloadA4Pdf("chamber-deal-sheet.pdf", "Deal Sheet", text); ctx.onNotice("Deal sheet A4 PDF downloaded."); }}
        extra={(
          <>
            <button type="button" className={btnGhost}
              onClick={() => { if (valid()) ctx.gate("Agreement Generator", `${brand} deal sheet`, async () =>
                ctx.onNotice(await copyText(text) ? "Deal sheet copied." : "Couldn’t copy.")); }}>
              <Copy size={15} /> Copy sheet
            </button>
            <button type="button" className={btnGhost} onClick={() => ctx.onStudio("deal")}>
              A4 sheet →
            </button>
          </>
        )} />
    </Panel>
  );
}

/* ---------- Earnings tracker ---------- */
type Earning = { label: string; amount: number; date: string; category?: string; method?: string; status?: string };
type EarningsInputs = { entries: Earning[]; label: string; amount: number; date: string; __fresh?: boolean; category?: string; method?: string; status?: string; filter?: string };
function EarningsTracker({ ctx }: { ctx: Ctx }) {
  const [restored] = useState(() => readToolInputs<EarningsInputs>("earnings"));
  const [entries, setEntries] = useState<Earning[]>(() => restored?.__fresh ? []
    : restored?.entries ?? readJson<Earning[]>("coc-earnings", [
      { label: "Example: Menu design", amount: 12000, date: "2026-12-15" },
      { label: "Example: Reel", amount: 3500, date: "2026-12-20" },
    ]));
  const [label, setLabel] = useState(restored?.label ?? "");
  const [amount, setAmount] = useState(restored?.amount ?? 5000);
  const [date, setDate] = useState(restored?.date ?? new Date().toISOString().slice(0, 10));
  const [category, setCategory] = useState(restored?.category ?? "Gig");
  const [method, setMethod] = useState(restored?.method ?? "UPI");
  const [status, setStatus] = useState(restored?.status ?? "Received");
  const [filter, setFilter] = useState(restored?.filter ?? "All");
  const total = entries.reduce((n, e) => n + e.amount, 0);
  const monthKey = new Date().toISOString().slice(0, 7);
  const monthTotal = entries.filter((e) => e.date.startsWith(monthKey)).reduce((n, e) => n + e.amount, 0);
  const persist = (next: Earning[]) => {
    setEntries(next);
    try { localStorage.setItem("coc-earnings", JSON.stringify(next)); } catch { /* private mode */ }
  };
  const add = () => {
    if (!label.trim()) { ctx.onNotice("Add payment label."); return; }
    if (!(amount > 0)) { ctx.onNotice("Add amount."); return; }
    persist([{ label: label.trim(), amount, date: date || new Date().toISOString().slice(0, 10), category, method, status }, ...entries]);
    setLabel("");
    ctx.onNotice("Payment tracked.");
  };
  const shown = filter === "All" ? entries
    : entries.filter((e) => (e.status ?? "Received") === filter || (e.category ?? "Gig") === filter);
  const pendingTotal = entries.filter((e) => (e.status ?? "Received") === "Pending")
    .reduce((n, e) => n + e.amount, 0);
  const summary = [
    "CHAMBER EARNINGS SUMMARY (demo, tax-ready)",
    ...shown.map((e) => `${e.date} · ${e.label} · ${e.category ?? "Gig"} · ${e.method ?? "UPI"} · ${e.status ?? "Received"} · ${inr(e.amount)}`),
    `Total shown: ${inr(shown.reduce((n, e) => n + e.amount, 0))} · Pending: ${inr(pendingTotal)}`,
    `Check GST/TDS records.`,
  ].join("\n");
  ctx.flowRef.current = {
    title: "Earnings Tracker", summary: `${inr(total)} tracked`, body: summary,
    validate: () => {
      if (!entries.length) { ctx.onNotice("Add a payment."); return false; }
      return true;
    },
    download: () => { void downloadA4Pdf("chamber-earnings-summary.pdf", "Earnings Summary", summary); ctx.onNotice("Summary A4 PDF downloaded."); },
    share: () => { void shareOrCopy("Earnings summary", summary, ctx.onNotice); },
    downloadReady: !!restored?.entries,
    inputs: { entries, label, amount, date, category, method, status, filter } satisfies EarningsInputs,
  };
  return (
    <Panel title="Earnings Tracker">
      <div className="grid gap-3 sm:grid-cols-[1fr_auto_auto_auto]">
        <Field label="Payment for"><input aria-label="Payment for" className={inputCls} value={label}
          onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Product shoot" /></Field>
        <Field label="Amount (₹)"><input aria-label="Amount in rupees" type="number" min={0} className={inputCls}
          value={amount} onChange={(e) => setAmount(Math.max(0, Number(e.target.value) || 0))} /></Field>
        <Field label="Date"><input aria-label="Payment date" type="date" className={inputCls}
          value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <button type="button" className={`${btnPrimary} self-end`} onClick={add}>Add</button>
      </div>
      <ProOptions hint="classify every payment">
        <Select label="Category" value={category} onChange={setCategory}
          options={["Gig", "Retainer", "Product sale", "Teaching", "Other"]} />
        <Select label="Payment method" value={method} onChange={setMethod}
          options={["UPI", "Bank transfer", "Cash", "Card"]} />
        <Select label="Status" value={status} onChange={setStatus}
          options={["Received", "Pending", "Advance"]} />
        <Select label="Show in statement" value={filter} onChange={setFilter}
          options={["All", "Received", "Pending", "Advance", "Gig", "Retainer"]} />
      </ProOptions>
      <ResultBox label="Earnings statement">
        <div className="output-stat-grid">
          <p className="output-stat"><span>Total tracked</span><b>{inr(total)}</b></p>
          <p className="output-stat"><span>This month</span><b>{inr(monthTotal)}</b></p>
          <p className="output-stat"><span>Payments</span><b>{entries.length}</b></p>
          <p className="output-stat"><span>Pending</span><b>{inr(pendingTotal)}</b></p>
        </div>
        {entries.length === 0
          ? <p className="mt-2 text-[var(--dim)]">No payments yet — first one’s coming.</p>
          : (
            <ul className="mt-2 space-y-1 text-[var(--dim)]">
              {shown.map((e) => { const i = entries.indexOf(e); return (
                <li key={`${e.date}-${i}`} className="flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-[var(--border)] py-2 last:border-0">
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-[var(--text)]">{e.label}</span>
                    <span className="output-bar-track mt-1 block max-w-44" aria-hidden>
                      <span className="output-bar-fill block" style={{ width: `${total ? Math.max(4, Math.round((e.amount / total) * 100)) : 0}%` }} />
                    </span>
                    <span className="mt-0.5 block text-xs">{e.date} · {e.category ?? "Gig"} · {e.method ?? "UPI"} · {e.status ?? "Received"}</span>
                  </span>
                  <span className="font-mono2 font-extrabold text-[var(--text)]">{inr(e.amount)}</span>
                  <button type="button" aria-label={`Delete ${e.label}`}
                    onClick={() => persist(entries.filter((_, j) => j !== i))}
                    className="rounded-full border border-[var(--border)] px-2.5 py-1 text-xs font-extrabold"
                    style={{ color: "var(--rose)" }}>
                    Delete
                  </button>
                </li>
              ); })}
            </ul>
          )}
        <OutputFoot left="Tax-ready summary · check GST/TDS records" />
      </ResultBox>
      <GateButtons ctx={ctx} toolTitle="Earnings Tracker" summary={`${inr(total)} tracked`}
        downloadLabel="Download summary A4 PDF"
        validate={() => {
          if (entries.length === 0) { ctx.onNotice("Add a payment."); return false; }
          return true;
        }}
        onDownload={() => { void downloadA4Pdf("chamber-earnings-summary.pdf", "Earnings Summary", summary); ctx.onNotice("Summary A4 PDF downloaded."); }} />
    </Panel>
  );
}

/* ---------- QR posters (creator / review) ---------- */
/* Poster PNG: text lines + (optionally) a REAL QR encoding qrValue.
   Text colour flips for light poster colours so it stays readable. */
function posterTextColour(colour: string): string {
  const hex = colour.replace("#", "");
  if (hex.length !== 6) return "#ffffff";
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const lum = 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
  return lum > 0.55 ? "#111111" : "#ffffff";
}
/* True print/digital sizes: print at 300 dpi, story at 1080×1920. */
export const QR_SIZES = [
  { key: "a5", label: "A5 table stand · 148×210 mm", w: 1748, h: 2480 },
  { key: "a4", label: "A4 counter poster · 210×297 mm", w: 2480, h: 3508 },
  { key: "poster", label: "Poster · 12×18 in", w: 3600, h: 5400 },
  { key: "sticker", label: "Square sticker · 4×4 in", w: 1200, h: 1200 },
  { key: "story", label: "Story · 9:16", w: 1080, h: 1920 },
] as const;

async function drawPoster(lines: string[], colour: string, filename: string, qrValue?: string, footer?: string,
  opts?: { w?: number; h?: number; logo?: string; accent?: string; font?: string; showLink?: boolean }) {
  const W = opts?.w ?? 900, H = opts?.h ?? 1200;
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext("2d");
  if (!g) return;
  const cx = W / 2;
  g.fillStyle = colour; g.fillRect(0, 0, W, H);
  if (opts?.accent) { g.fillStyle = opts.accent; g.fillRect(0, 0, W, Math.round(H * 0.012)); }
  const fg = posterTextColour(colour);
  g.fillStyle = fg; g.textAlign = "center";
  let y = Math.round(H * 0.09);
  if (opts?.logo) {
    await new Promise<void>((resolve) => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min((W * 0.34) / img.width, (H * 0.1) / img.height, 1);
        g.drawImage(img, cx - (img.width * scale) / 2, y, img.width * scale, img.height * scale);
        y += img.height * scale + H * 0.03; resolve();
      };
      img.onerror = () => resolve();
      img.src = opts.logo!;
    });
  }
  const wrapped: string[] = [];
  lines.forEach((line) => {
    line.split(" · ").forEach((part) => wrapped.push(part));
  });
  const titleSize = Math.round(W * 0.068), lineSize = Math.round(W * 0.042);
  wrapped.slice(0, 6).forEach((line, i) => {
    g.font = i === 0 ? `700 ${titleSize}px ${opts?.font ?? "Georgia, serif"}`
      : `600 ${lineSize}px ${opts?.font ?? "system-ui, sans-serif"}`;
    y += i === 0 ? titleSize : Math.round(lineSize * 1.9);
    g.fillText(line, cx, y, W * 0.88);
  });
  if (qrValue) {
    const qrSize = Math.round(Math.min(W * 0.52, H * 0.34));
    const qrY = Math.min(y + H * 0.05, H - qrSize - H * 0.16);
    drawQrToCanvas(g, qrValue, cx - qrSize / 2, qrY, qrSize);
    g.fillStyle = fg; g.font = `600 ${Math.round(W * 0.033)}px system-ui, sans-serif`;
    g.fillText(footer ?? "Scan me", cx, qrY + qrSize + H * 0.045, W * 0.9);
    if (opts?.showLink !== false) {
      g.font = `500 ${Math.round(W * 0.026)}px system-ui, sans-serif`;
      g.fillText(qrValue.replace(/^https?:\/\//, "").slice(0, 52), cx, qrY + qrSize + H * 0.045 + W * 0.045, W * 0.9);
    }
  } else if (footer) {
    g.fillStyle = fg; g.font = `600 ${Math.round(W * 0.035)}px system-ui, sans-serif`;
    g.fillText(footer, cx, H * 0.88, W * 0.9);
  }
  g.fillStyle = fg; g.globalAlpha = 0.75; g.font = `600 ${Math.round(W * 0.024)}px system-ui, sans-serif`;
  g.fillText("Created with Chamber of Creators · chamberofcreators.in", cx, H - Math.round(H * 0.025), W * 0.92);
  g.globalAlpha = 1;
  const a = document.createElement("a");
  a.href = canvas.toDataURL("image/png"); a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
}

type QrInputs = {
  name: string; line: string; colour: string;
  sizeKey: (typeof QR_SIZES)[number]["key"]; rawLink: string; kitPaused: boolean;
  footerNote?: string; qrCaption?: string; showLink?: boolean;
};

function QrPoster({ ctx, kind }: { ctx: Ctx; kind: "creator" | "review" }) {
  const storageKey = kind === "creator" ? "coc-qr-creator-link" : "coc-qr-review-link";
  const flowKey = kind === "creator" ? "qrposter" : "reviewqr";
  const [restored] = useState(() => readToolInputs<QrInputs>(flowKey));
  const [name, setName] = useState(restored?.name ?? (kind === "creator"
    ? (ctx.data.profile?.name ? `${ctx.data.profile.name} — ${ctx.data.profile.craft}` : "Aarav Menon — Design")
    : "Café Aroma, Indiranagar"));
  const [line, setLine] = useState(restored?.line ?? (kind === "creator"
    ? "Scan to see my portfolio & rates" : "Loved it? Scan to review us ★★★★★"));
  const [sizeKey, setSizeKey] = useState<(typeof QR_SIZES)[number]["key"]>(restored?.sizeKey ?? "a5");
  const size = QR_SIZES.find((x) => x.key === sizeKey) ?? QR_SIZES[0];
  /* Three best poster templates + Custom beside them — no Brand Kit
     panel on this tool. */
  const tpl = useToolTemplate({
    toolKey: flowKey,
    label: kind === "creator" ? "QR Poster" : "Review QR Stand",
    isPro: !!ctx.isPro, onUpgrade: ctx.onUpgrade, onNotice: ctx.onNotice,
  });
  const posterColour = tpl.theme.primary;
  const [rawLink, setRawLink] = useState(() => {
    if (restored?.rawLink) return restored.rawLink;
    try { return localStorage.getItem(storageKey) ?? ""; } catch { return ""; }
  });
  const link = normalizeUrl(rawLink);
  const linkError = rawLink.trim() && !link
    ? "Paste a valid link."
    : "";
  const setLink = (v: string) => {
    setRawLink(v);
    try { localStorage.setItem(storageKey, v); } catch { /* private mode */ }
  };
  const [footerNote, setFooterNote] = useState(restored?.footerNote ?? "");
  const [qrCaption, setQrCaption] = useState(restored?.qrCaption
    ?? (kind === "creator" ? "Scan for portfolio & rates" : "Scan to review us"));
  const [showLink, setShowLink] = useState(restored?.showLink ?? true);
  const fg = posterTextColour(posterColour);
  const downloadPng = () => {
    if (!link) return;
    void drawPoster([name, line, ...(footerNote.trim() ? [footerNote.trim()] : [])], posterColour,
      `${kind === "creator" ? "creator-qr-poster" : "review-qr-stand"}-${size.key}.png`,
      link, qrCaption.trim() || "Scan me",
      { w: size.w, h: size.h, accent: tpl.theme.secondary, font: tpl.theme.font, showLink });
    ctx.onNotice(`${size.label} downloaded · ${size.w}×${size.h}px.`);
  };
  ctx.flowRef.current = {
    title: kind === "creator" ? "QR Poster for creators" : "Review QR Stand",
    summary: link ? `${name} · ${link}` : name,
    body: `${name}\n${line}${footerNote.trim() ? `\n${footerNote.trim()}` : ""}\n${qrCaption}\n${link ?? "Add your link"}\n${size.label}`,
    validate: () => {
      if (!name.trim()) { ctx.onNotice("Add poster name."); return false; }
      if (!link) {
        ctx.onNotice(kind === "creator" ? "Add portfolio link." : "Add review link.");
        return false;
      }
      return true;
    },
    download: downloadPng,
    downloadLabel: "Download poster PNG",
    share: () => { if (link) void shareOrCopy(name, `${line}\n${link}`, ctx.onNotice); },
    downloadReady: !!restored,
    inputs: { name, line, colour: posterColour, sizeKey, rawLink, kitPaused: false, footerNote, qrCaption, showLink } satisfies QrInputs,
  };
  return (
    <Panel title={kind === "creator" ? "QR Poster for creators" : "Review QR Stand"}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={kind === "creator" ? "Your name & craft" : "Shop name"}>
          <input aria-label="Name on poster" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Poster line">
          <input aria-label="Poster line" className={inputCls} value={line} onChange={(e) => setLine(e.target.value)} />
        </Field>
      </div>
      <div className="mt-3">
        <Field label={kind === "creator" ? "Your portfolio link" : "Your review link"}>
          <input aria-label={kind === "creator" ? "Your portfolio link" : "Your review link"}
            className={`${inputCls} font-mono2`} value={rawLink} inputMode="url"
            onChange={(e) => setLink(e.target.value)}
            placeholder={kind === "creator" ? "chamberofcreators.in/@yourhandle" : "Google review link"} />
        </Field>
        {linkError
          ? <p role="alert" className="mt-1.5 text-xs font-bold" style={{ color: "var(--rose)" }}>{linkError}</p>
          : link
            ? <p className="mt-1.5 text-xs font-semibold" style={{ color: "var(--green)" }} role="status">
                ✓ QR ready
              </p>
            : <p className="mt-1.5 text-xs font-semibold text-[var(--dim)]">
                {kind === "creator"
                  ? "Add link to generate QR."
                  : "Add link to generate QR."}
              </p>}
        {kind === "review" && (
          <details className="mt-2 rounded-2xl bg-[var(--surface2)] px-4 py-3 text-sm">
            <summary className="cursor-pointer font-extrabold">Get review link</summary>
            <ol className="mt-2 list-decimal space-y-1 pl-5 leading-relaxed text-[var(--dim)]">
              <li>Search shop on Google Maps.</li>
              <li>Tap <strong className="text-[var(--text)]">Share</strong>.</li>
              <li>Copy the link.</li>
              <li>Paste above.</li>
            </ol>
          </details>
        )}
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Select label="Print size" value={size.label}
          onChange={(v) => setSizeKey(QR_SIZES.find((x) => x.label === v)?.key ?? "a5")}
          options={QR_SIZES.map((x) => x.label)} />
        <p className="self-end pb-2 text-xs font-semibold text-[var(--dim)]">
          {size.w}×{size.h}px PNG · print-ready · preview updates live
        </p>
      </div>
      <ProOptions hint="counter-ready details">
        <Field label="Extra line (area / timing)">
          <input aria-label="Poster extra line" className={inputCls} value={footerNote}
            onChange={(e) => setFooterNote(e.target.value)} placeholder="e.g. Indiranagar · 9am–9pm" />
        </Field>
        <Field label="Caption under QR">
          <input aria-label="Caption under QR" className={inputCls} value={qrCaption}
            onChange={(e) => setQrCaption(e.target.value)} />
        </Field>
        <ProToggle label="Show link text" hint="Printed under the QR"
          checked={showLink} onChange={setShowLink} />
      </ProOptions>
      {tpl.picker}
      <p className="mt-4 text-center text-xs font-extrabold uppercase tracking-wide text-[var(--dim)]" role="status">
        Preview · {size.label} · {size.w}×{size.h}px · {tpl.theme.name} · live
      </p>
      <div data-tool-result aria-live="polite" aria-label="Live QR poster preview"
        className="relative mx-auto mt-2 max-w-[260px] overflow-hidden rounded-[6px] p-5 text-center shadow-lg sm:max-w-xs sm:p-6"
        style={{ background: posterColour, color: fg, fontFamily: tpl.theme.font, aspectRatio: `${size.w} / ${size.h}` }}>
        <span aria-hidden className="absolute inset-x-0 top-0 h-1.5" style={{ background: tpl.theme.secondary }} />
        <span aria-hidden className="pointer-events-none absolute inset-2.5 rounded-[4px] border opacity-30" style={{ borderColor: fg }} />
        <p className="text-2xl font-semibold leading-tight">{name || "Your name"}</p>
        <p className="mt-1.5 text-sm font-semibold opacity-90">{line}</p>
        {footerNote.trim() && <p className="mt-1 text-xs font-semibold opacity-80">{footerNote.trim()}</p>}
        <div className="mt-4 flex justify-center">
          {link
            ? (
              <span className="rounded-2xl bg-white p-2.5 shadow-sm">
                <RealQr value={link} size={160} label={`QR code opening ${link}`} />
              </span>
            )
            : (
              <div className="flex h-[170px] w-[170px] items-center justify-center rounded-xl border-2 border-dashed p-4 text-center text-xs font-bold"
                style={{ borderColor: fg, color: fg }} role="status">
                Add link for QR
              </div>
            )}
        </div>
        <p className="mt-3 text-xs font-extrabold opacity-90">{qrCaption}</p>
        {showLink && (
          <p className="mt-1 break-all text-xs font-bold opacity-80">
            {link ? link.replace(/^https?:\/\//, "") : "Your link"}
          </p>
        )}
        <p className="mt-3 text-[10px] font-semibold opacity-70">
          Created with Chamber of Creators · chamberofcreators.in
        </p>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {link && (
          <a href={link} target="_blank" rel="noreferrer" className={btnGhost}>
            Test link ↗
          </a>
        )}
        <button type="button" className={btnGhost}
          onClick={() => {
            if (kind === "creator" && ctx.data.profile?.handle) {
              setLink(`https://chamberofcreators.in/@${ctx.data.profile.handle}`);
            } else if (kind === "creator") {
              ctx.onStudio("ccard");
            } else {
              ctx.onNotice("Paste review link above.");
            }
          }}>
          {kind === "creator" ? "Use C-Card" : "Find link"}
        </button>
      </div>
      <GateButtons ctx={ctx} toolTitle={kind === "creator" ? "QR Poster" : "Review QR Stand"}
        summary={link ? `${name} · ${link}` : name} downloadLabel="Download poster PNG"
        validate={() => {
          if (!name.trim()) { ctx.onNotice("Add poster name."); return false; }
          if (!link) {
            ctx.onNotice(kind === "creator"
              ? "Add portfolio link."
              : "Add review link.");
            return false;
          }
          return true;
        }}
        onDownload={downloadPng} />
    </Panel>
  );
}

/* ---------- Brief generator (AI taste) ---------- */
type BriefInputs = {
  business: string; businessType: string; goal: string; craft: string;
  area: string; budget: number; language: string; slots: number;
  deadlineDays: number; draft: BriefDraft | null;
  deliverables?: string; mustHave?: string; reference?: string;
};

function BriefGenerator({ ctx }: { ctx: Ctx }) {
  const [restored] = useState(() => readToolInputs<BriefInputs>("briefgen"));
  const [business, setBusiness] = useState(restored?.business ?? "Café Aroma");
  const [businessType, setBusinessType] = useState(restored?.businessType ?? ctx.defaultBizType ?? "Café / restaurant");
  const [goal, setGoal] = useState(restored?.goal ?? "Weekend footfall");
  const [craft, setCraft] = useState(restored?.craft ?? ctx.defaultCraft ?? "Photography");
  const [area, setArea] = useState(restored?.area ?? "Indiranagar");
  const [budget, setBudget] = useState(restored?.budget ?? 15000);
  const [language, setLanguage] = useState(restored?.language ?? "Kannada");
  const [slots, setSlots] = useState(restored?.slots ?? 1);
  const [deadlineDays, setDeadlineDays] = useState(restored?.deadlineDays ?? 14);
  const [draft, setDraft] = useState<BriefDraft | null>(restored?.draft ?? null);
  const [deliverables, setDeliverables] = useState(restored?.deliverables ?? "");
  const [mustHave, setMustHave] = useState(restored?.mustHave ?? "");
  const [reference, setReference] = useState(restored?.reference ?? "");
  const CATEGORY: Record<string, string> = {
    "Café / restaurant": "Food", "Boutique / fashion": "Fashion", "Salon / beauty": "Beauty",
    "Gym / fitness": "Fitness", "Electronics shop": "Tech", "Wedding planner": "Lifestyle",
  };
  const generate = () => {
    if (!business.trim()) { ctx.onNotice("Add business name."); return; }
    if (!(budget > 0)) { ctx.onNotice("Add budget."); return; }
    if (!ctx.onUseCredit()) { ctx.onNotice("AI limit reached."); return; }
    const service = craftServices(craft)[0] ?? craft;
    const deadline = new Date(Date.now() + deadlineDays * 86400000).toISOString().slice(0, 10);
    setDraft({
      businessName: business.trim(),
      title: `${goal} — ${service.toLowerCase()} wanted in ${area}`,
      state: "Karnataka", city: "Bengaluru", area, craft,
      category: CATEGORY[businessType] ?? "Lifestyle", language,
      budget, deadline, slots,
      description: `${businessType}, ${area}. Goal: ${goal.toLowerCase()}.${deliverables.trim() ? ` Deliverables: ${deliverables.trim()}.` : ""}${mustHave.trim() ? ` Must have: ${mustHave.trim()}.` : ""}${reference.trim() ? ` Reference: ${reference.trim()}.` : ""} ${inr(budget)} · ${slots} creator${slots === 1 ? "" : "s"}. Terms agreed before work. Simulated AI draft.`.slice(0, 400),
    });
  };
  const briefBody = draft
    ? `${draft.title}\n${draft.description}\n${inr(draft.budget)} · ${draft.craft} · ${draft.area}, Bengaluru · ${draft.slots} slot${draft.slots === 1 ? "" : "s"} · by ${draft.deadline} · free to apply`
    : "";
  ctx.flowRef.current = {
    title: "Brief Generator",
    summary: draft?.title ?? "Gig brief",
    body: briefBody,
    validate: () => {
      if (!draft) { ctx.onNotice("Generate the brief first, then save."); return false; }
      return true;
    },
    download: () => { if (draft) ctx.onPostBriefDraft(draft); },
    downloadLabel: "Post gig",
    share: () => { void shareOrCopy("Gig brief", briefBody, ctx.onNotice); },
    downloadReady: !!restored?.draft,
    inputs: {
      business, businessType, goal, craft, area, budget, language, slots, deadlineDays, draft, deliverables, mustHave, reference,
    } satisfies BriefInputs,
  };
  return (
    <Panel title="Brief Generator">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Business name"><input {...FIELDS.createBrief.businessName} aria-label="Business name" className={inputCls} value={business} onChange={(e) => setBusiness(e.target.value)} /></Field>
        <Select label="Business type" value={businessType} onChange={setBusinessType}
          options={["Café / restaurant", "Boutique / fashion", "Salon / beauty", "Gym / fitness", "Electronics shop", "Wedding planner"]} />
        <Select label="Goal" value={goal} onChange={setGoal}
          options={["Weekend footfall", "New launch", "Festival offer", "Menu / catalogue refresh", "Wedding bookings"]} />
        <Select label="Craft needed" value={craft} onChange={setCraft} options={CRAFT_NAMES} />
        <Select label="Bengaluru area" value={area} onChange={setArea} options={BLR_AREAS} />
        <Field label="Budget (₹)"><input {...FIELDS.createBrief.budget} aria-label="Budget in rupees" className={inputCls}
          value={budget} onChange={(e) => setBudget(Math.max(0, Number(e.target.value) || 0))} /></Field>
        <Select label="Language" value={language} onChange={setLanguage} options={LANGUAGES} />
        <Field label="Creators needed"><input {...FIELDS.createBrief.slots} aria-label="Creators needed" className={inputCls}
          value={slots} onChange={(e) => setSlots(Math.min(50, Math.max(1, Number(e.target.value) || 1)))} /></Field>
        <Select label="Deadline" value={`${deadlineDays} days`} onChange={(v) => setDeadlineDays(Number(v.split(" ")[0]))}
          options={["7 days", "14 days", "30 days"]} />
      </div>
      <ProOptions hint="clear brief, better replies">
        <Field label="Deliverables">
          <input aria-label="Brief deliverables" className={inputCls} value={deliverables}
            onChange={(e) => setDeliverables(e.target.value)} placeholder="e.g. 1 reel + 3 stories" />
        </Field>
        <Field label="Must-have">
          <input aria-label="Brief must have" className={inputCls} value={mustHave}
            onChange={(e) => setMustHave(e.target.value)} placeholder="Shoot at shop, Kannada voiceover" />
        </Field>
        <Field label="Reference link (optional)">
          <input aria-label="Brief reference link" className={inputCls} value={reference}
            onChange={(e) => setReference(e.target.value)} placeholder="Reel or page you like" />
        </Field>
      </ProOptions>
      <button type="button" className={`${btnPrimary} mt-4`} onClick={generate}>
        <Sparkles size={15} /> Generate brief · −1
      </button>
      {draft && (
        <div className="mt-4">
          <Field label="Gig title (edit before posting)">
            <input {...FIELDS.createBrief.title} aria-label="Edit gig title before posting" className={inputCls} value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value.slice(0, 120) })} />
          </Field>
        </div>
      )}
      {(
        <ResultBox label="Gig preview">
          {!draft ? (
            <>
              <p className="font-display text-lg font-extrabold">Your gig preview lands here</p>
              <p className="mt-1 text-sm text-[var(--dim)]">Pick a template above, then generate the brief.</p>
            </>
          ) : (<>
          <p className="flex flex-wrap items-center gap-2">
            <span className="output-kicker">{draft.craft} gig</span>
            <span className="ml-auto rounded-full px-2.5 py-1 text-xs font-extrabold" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
              {inr(draft.budget)}
            </span>
          </p>
          <p className="mt-1.5 font-display text-xl font-extrabold leading-snug">{draft.title}</p>
          <p className="mt-1 text-sm font-semibold text-[var(--dim)]">{draft.businessName} · {draft.area}, Bengaluru</p>
          <p className="mt-2.5 leading-relaxed text-[var(--dim)]">{draft.description}</p>
          <div className="output-stat-grid mt-4">
            <p className="output-stat"><span>Budget</span><b>{inr(draft.budget)}</b></p>
            <p className="output-stat"><span>Slots</span><b>{draft.slots}</b></p>
            <p className="output-stat"><span>Language</span><b>{draft.language}</b></p>
            <p className="output-stat"><span>Deadline</span><b>{draft.deadline}</b></p>
          </div>
          <OutputFoot left="Free to apply · 0% commission" />
          </>)}
        </ResultBox>
      )}
      {draft && (
        <GateButtons ctx={ctx} toolTitle="Brief Generator" summary={draft.title}
          downloadLabel="Post gig"
          onDownload={() => ctx.onPostBriefDraft(draft)} />
      )}
    </Panel>
  );
}

/* ---------- Budget calculator + ROI ---------- */
type BudgetInputs = { goal: string; area: string; cap: number; lines: { label: string; qty: number; amount: number }[] | null; contingency?: number; gst?: boolean };
function BudgetCalculator({ ctx }: { ctx: Ctx }) {
  const [restored] = useState(() => readToolInputs<BudgetInputs>("budget"));
  const [goal, setGoal] = useState(restored?.goal ?? "Weekend footfall");
  const [area, setArea] = useState(restored?.area ?? "Indiranagar");
  const [cap, setCap] = useState(restored?.cap ?? 30000);
  const packs: Record<string, [string, number][]> = {
    "Weekend footfall": [["3 food reels (Kannada creators)", 10500], ["Menu photo shoot (25 photos)", 15000], ["Reel-editing pack, 12 reels", 9600]],
    "New launch": [["Logo + menu design kit", 20000], ["Brand film (60 sec)", 25000], ["5 launch reels", 17500]],
    "Festival offer": [["Festival poster + creatives", 6000], ["2 festive reels", 7000], ["Jingle, 15-sec hook", 12000]],
    "Wedding bookings": [["Wedding film (highlight + teaser)", 45000], ["Bridal makeup trial reel", 15000], ["Venue photo set", 20000]],
  };
  const areaMult = ["Indiranagar", "Koramangala", "MG Road"].includes(area) ? 1.1
    : ["Electronic City", "Whitefield", "Hebbal"].includes(area) ? 0.9 : 1;
  const suggested = (packs[goal] ?? packs["Weekend footfall"]!)
    .map(([label, v]) => ({ label, qty: 1, amount: Math.round(v * areaMult / 100) * 100 }));
  const [lines, setLines] = useState<{ label: string; qty: number; amount: number }[] | null>(restored?.lines ?? null);
  const rows = lines ?? suggested;
  const setRow = (i: number, patch: Partial<{ label: string; qty: number; amount: number }>) =>
    setLines(rows.map((r, j) => j === i ? { ...r, ...patch } : r));
  const [contingency, setContingency] = useState(restored?.contingency ?? 0);
  const [gst, setGst] = useState(restored?.gst ?? false);
  const base = rows.reduce((n, r) => n + r.qty * r.amount, 0);
  const contingencyAmt = Math.round(base * contingency / 100);
  const gstAmt = gst ? Math.round((base + contingencyAmt) * 0.18) : 0;
  const total = base + contingencyAmt + gstAmt;
  const text = [`BUDGET PLAN — ${goal} · ${area}, Bengaluru (demo benchmarks)`,
    ...rows.filter((r) => r.label.trim()).map((r) => `• ${r.label} × ${r.qty}: ${inr(r.qty * r.amount)}`),
    ...(contingency > 0 ? [`Contingency ${contingency}%: ${inr(contingencyAmt)}`] : []),
    ...(gst ? [`GST 18%: ${inr(gstAmt)}`] : []),
    `Suggested pack total: ${inr(total)}`,
    cap > 0 ? `Your cap: ${inr(cap)} — pack is ${total <= cap ? "within" : "over"} budget.` : "",
    "Applying free · Direct UPI 0%."].filter(Boolean).join("\n");
  ctx.flowRef.current = {
    title: "Budget Calculator", summary: `${goal} pack ${inr(total)}`, body: text,
    validate: () => {
      if (!rows.some((r) => r.label.trim() && r.amount > 0)) { ctx.onNotice("Add a budget line."); return false; }
      return true;
    },
    download: () => { void downloadA4Pdf("chamber-budget-plan.pdf", "Budget Plan", text); ctx.onNotice("Budget plan A4 PDF downloaded."); },
    share: () => { void shareOrCopy("Budget plan", text, ctx.onNotice); },
    downloadReady: !!restored?.goal,
    inputs: { goal, area, cap, lines, contingency, gst } satisfies BudgetInputs,
  };
  return (
    <Panel title="Budget Calculator">
      <div className="grid gap-3 sm:grid-cols-3">
        <Select label="Your goal" value={goal} onChange={(v) => { setGoal(v); setLines(null); }} options={Object.keys(packs)} />
        <Select label="Bengaluru area" value={area} onChange={setArea} options={BLR_AREAS} />
        <Field label="Your budget cap (₹)"><input aria-label="Your budget cap in rupees" type="number" min={0} className={inputCls}
          value={cap} onChange={(e) => setCap(Math.max(0, Number(e.target.value) || 0))} /></Field>
      </div>
      <p className="mt-4 text-xs font-extrabold uppercase tracking-wide text-[var(--dim)]">
        Budget lines — edit, add yours
      </p>
      <ul className="mt-2 space-y-2">
        {rows.map((r, i) => (
          <li key={i} className="flex flex-wrap items-center gap-2">
            <input aria-label={`Budget line ${i + 1} name`} className={`${rowCls} min-w-0 flex-1 basis-44`}
              value={r.label} placeholder="Line item"
              onChange={(e) => setRow(i, { label: e.target.value })} />
            <input aria-label={`Budget line ${i + 1} quantity`} type="number" min={1} max={50}
              className={`${rowCls} w-20 shrink-0`} value={r.qty}
              onChange={(e) => setRow(i, { qty: Math.min(50, Math.max(1, Number(e.target.value) || 1)) })} />
            <input aria-label={`Budget line ${i + 1} amount in rupees`} type="number" min={0}
              className={`${rowCls} w-28 shrink-0`} value={r.amount} placeholder="₹ each"
              onChange={(e) => setRow(i, { amount: Math.max(0, Number(e.target.value) || 0) })} />
            <span className="font-mono2 w-24 text-right text-sm font-extrabold">{inr(r.qty * r.amount)}</span>
            <button type="button" aria-label={`Remove budget line ${r.label || i + 1}`}
              onClick={() => setLines(rows.filter((_, j) => j !== i))}
              className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border)]"
              style={{ color: "var(--rose)" }}><Trash2 size={15} /></button>
          </li>
        ))}
      </ul>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" className={btnGhost}
          onClick={() => setLines([...rows, { label: "", qty: 1, amount: 0 }])}>
          <Plus size={14} /> Add line
        </button>
        {lines && (
          <button type="button" className={btnGhost} onClick={() => setLines(null)}>
            Reset to suggested
          </button>
        )}
      </div>
      <ProOptions hint="no surprise totals">
        <Field label="Contingency %">
          <input aria-label="Budget contingency percentage" type="number" className={inputCls}
            value={contingency} onChange={(e) => setContingency(Math.min(50, Math.max(0, Number(e.target.value) || 0)))} />
        </Field>
        <ProToggle label="Add GST 18%" hint="On lines + contingency"
          checked={gst} onChange={setGst} />
      </ProOptions>
      <ResultBox label="Budget plan">
        <p className="output-kicker">{goal} · {area}, Bengaluru</p>
        <div className="mt-2">
          {rows.filter((r) => r.label.trim()).map((r, i) => (
            <div key={i} className="border-b border-dashed border-[var(--border)] py-2 last:border-0">
              <p className="flex items-baseline gap-2">
                <span className="min-w-0 flex-1 font-semibold">{r.label}{r.qty > 1 ? ` × ${r.qty}` : ""}</span>
                <span className="font-mono2 font-extrabold">{inr(r.qty * r.amount)}</span>
              </p>
              <span className="output-bar-track mt-1.5 block" aria-hidden>
                <span className="output-bar-fill block" style={{ width: `${base ? Math.max(3, Math.round(((r.qty * r.amount) / base) * 100)) : 0}%` }} />
              </span>
            </div>
          ))}
        </div>
        {contingency > 0 && <p className="output-row mt-2"><span className="text-[var(--dim)]">Contingency {contingency}%</span><span className="output-leader" aria-hidden /><span className="font-mono2 font-extrabold">{inr(contingencyAmt)}</span></p>}
        {gst && <p className="output-row"><span className="text-[var(--dim)]">GST 18%</span><span className="output-leader" aria-hidden /><span className="font-mono2 font-extrabold">{inr(gstAmt)}</span></p>}
        <p className="mt-3 flex flex-wrap items-baseline justify-between gap-2">
          <span className="font-display text-lg font-extrabold">Suggested pack</span>
          <span className="font-display text-2xl font-extrabold">{inr(total)}</span>
        </p>
        {cap > 0 && (
          <>
            <div className="output-bar-track mt-2" role="progressbar" aria-valuenow={Math.min(100, Math.round((total / cap) * 100))} aria-valuemin={0} aria-valuemax={100} aria-label="Pack total against your cap">
              <div className="output-bar-fill" style={{ width: `${Math.min(100, Math.round((total / cap) * 100))}%`, background: total <= cap ? "var(--grad)" : "var(--rose)" }} />
            </div>
            <p className="mt-1.5 text-sm font-bold" style={{ color: total <= cap ? "var(--green)" : "var(--rose)" }}>
              {total <= cap ? `Fits your ${inr(cap)} cap · ${inr(cap - total)} to spare` : `${inr(total - cap)} over your ${inr(cap)} cap`}
            </p>
          </>
        )}
        <OutputFoot left={`Demo benchmarks${areaMult !== 1 ? ` · ${area} ×${areaMult}` : ""} · applying free`} />
      </ResultBox>
      <GateButtons ctx={ctx} toolTitle="Budget Calculator" summary={`${goal} pack ${inr(total)}`}
        downloadLabel="Download budget plan A4 PDF"
        validate={() => {
          if (!rows.some((r) => r.label.trim() && r.amount > 0)) { ctx.onNotice("Add a budget line."); return false; }
          return true;
        }}
        onDownload={() => { void downloadA4Pdf("chamber-budget-plan.pdf", "Budget Plan", text); ctx.onNotice("Budget plan A4 PDF downloaded."); }}
        extra={(
          <>
            <button type="button" className={btnGhost} onClick={ctx.onFind}>Find creators</button>
            <button type="button" className={btnGhost} onClick={() => ctx.openTool("briefgen")}>Write brief →</button>
          </>
        )} />
    </Panel>
  );
}
type RoiInputs = { spend: number; ticket: number; marginPct: number; repeatVisits: number; enquiryPct: number; convertPct: number; days: number; scenario?: string };
function RoiEstimator({ ctx }: { ctx: Ctx }) {
  const [restored] = useState(() => readToolInputs<RoiInputs>("roi"));
  const [spend, setSpend] = useState(restored?.spend ?? 15000);
  const [ticket, setTicket] = useState(restored?.ticket ?? 600);
  const [marginPct, setMarginPct] = useState(restored?.marginPct ?? 40);
  const [repeatVisits, setRepeatVisits] = useState(restored?.repeatVisits ?? 2);
  const [enquiryPct, setEnquiryPct] = useState(restored?.enquiryPct ?? 0.25);
  const [convertPct, setConvertPct] = useState(restored?.convertPct ?? 35);
  const [days, setDays] = useState(restored?.days ?? 30);
  const [scenario, setScenario] = useState(restored?.scenario ?? "Expected");
  // Local model: ₹1 buys ~2.5–6 local views via creator content;
  // enquiry/conversion rates are editable assumptions.
  const scenarioMul = scenario === "Conservative" ? 0.65 : scenario === "Bold" ? 1.4 : 1;
  const reachLow = Math.round(spend * 2.5 * scenarioMul), reachHigh = Math.round(spend * 6 * scenarioMul);
  const enqLow = Math.max(0, Math.round(reachLow * (enquiryPct / 100) * 0.6));
  const enqHigh = Math.round(reachHigh * (enquiryPct / 100) * 1.6);
  const salesLow = Math.round(enqLow * (convertPct / 100) * 0.7);
  const salesHigh = Math.round(enqHigh * (convertPct / 100) * 1.3);
  const lifetimeTicket = ticket * Math.max(1, repeatVisits);
  const profitLow = Math.round(salesLow * lifetimeTicket * (marginPct / 100)) - spend;
  const profitHigh = Math.round(salesHigh * lifetimeTicket * (marginPct / 100)) - spend;
  const breakEven = ticket > 0 && marginPct > 0
    ? Math.ceil(spend / (lifetimeTicket * (marginPct / 100))) : 0;
  const roiText = `ROI ESTIMATE — ${days} days · ${scenario} scenario\nSpend ${inr(spend)} · bill ${inr(ticket)} × ${repeatVisits} visits · margin ${marginPct}%\nReach ${reachLow}–${reachHigh} · enquiries ${enqLow}–${enqHigh} · customers ${salesLow}–${salesHigh}\nProfit ${inr(profitLow)} to ${inr(profitHigh)} · break-even ${breakEven} customers (demo model)`;
  ctx.flowRef.current = {
    title: "ROI / Footfall Estimator", summary: `${inr(spend)} spend → ${enqLow}–${enqHigh} enquiries`, body: roiText,
    validate: () => {
      if (!(spend > 0) || !(ticket > 0)) { ctx.onNotice("Add spend and bill."); return false; }
      return true;
    },
    download: () => { void downloadA4Pdf("chamber-roi-estimate.pdf", "ROI Estimate", roiText); ctx.onNotice("Estimate A4 PDF downloaded."); },
    share: () => { void shareOrCopy("ROI estimate", roiText, ctx.onNotice); },
    downloadReady: !!restored?.spend,
    inputs: { spend, ticket, marginPct, repeatVisits, enquiryPct, convertPct, days, scenario } satisfies RoiInputs,
  };
  return (
    <Panel title="ROI / Footfall Estimator">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Campaign spend (₹)"><input aria-label="Campaign spend in rupees" type="number" min={0} className={inputCls}
          value={spend} onChange={(e) => setSpend(Math.max(0, Number(e.target.value) || 0))} /></Field>
        <Field label="Average bill / ticket (₹)"><input aria-label="Average bill in rupees" type="number" min={0} className={inputCls}
          value={ticket} onChange={(e) => setTicket(Math.max(0, Number(e.target.value) || 0))} /></Field>
        <Field label="Profit margin (%)"><input aria-label="Profit margin percent" type="number" min={1} max={95} className={inputCls}
          value={marginPct} onChange={(e) => setMarginPct(Math.min(95, Math.max(1, Number(e.target.value) || 1)))} /></Field>
        <Field label="Visits per new customer"><input aria-label="Visits per new customer" type="number" min={1} max={24} className={inputCls}
          value={repeatVisits} onChange={(e) => setRepeatVisits(Math.min(24, Math.max(1, Number(e.target.value) || 1)))} /></Field>
        <Field label="Viewers who enquire (%)"><input aria-label="Viewers who enquire percent" type="number" min={0} max={10} step={0.05} className={inputCls}
          value={enquiryPct} onChange={(e) => setEnquiryPct(Math.min(10, Math.max(0, Number(e.target.value) || 0)))} /></Field>
        <Field label="Enquiries who buy (%)"><input aria-label="Enquiries who buy percent" type="number" min={0} max={100} className={inputCls}
          value={convertPct} onChange={(e) => setConvertPct(Math.min(100, Math.max(0, Number(e.target.value) || 0)))} /></Field>
        <Select label="Campaign window" value={`${days} days`}
          onChange={(v) => setDays(Number(v.split(" ")[0]))} options={["7 days", "14 days", "30 days", "90 days"]} />
      </div>
      <ProOptions hint="plan for the real range">
        <Select label="Scenario" value={scenario} onChange={setScenario}
          options={["Conservative", "Expected", "Bold"]} />
      </ProOptions>
      <ResultBox label="ROI estimate">
        <p className="output-kicker">{days}-day campaign · {inr(spend)} spend · {scenario}</p>
        <div className="mt-3 space-y-2.5">
          {([
            ["Reach", `${reachLow.toLocaleString("en-IN")}–${reachHigh.toLocaleString("en-IN")} people`, 100],
            ["Enquiries", `${enqLow}–${enqHigh}`, 62],
            [`Customers in ${days} days`, `${salesLow}–${salesHigh}`, 38],
          ] as const).map(([label, value, w]) => (
            <div key={label}>
              <p className="flex items-baseline justify-between gap-3">
                <span className="font-semibold text-[var(--dim)]">{label}</span>
                <span className="font-mono2 font-extrabold">{value}</span>
              </p>
              <span className="output-bar-track mt-1 block" aria-hidden>
                <span className="output-bar-fill block" style={{ width: `${w}%` }} />
              </span>
            </div>
          ))}
        </div>
        <div className="output-stat-grid mt-4">
          <p className="output-stat"><span>Revenue</span><b>{inr(salesLow * lifetimeTicket)}–{inr(salesHigh * lifetimeTicket)}</b></p>
          <p className="output-stat"><span>Profit after spend</span><b style={{ color: profitHigh >= 0 ? "var(--green)" : "var(--rose)" }}>{inr(profitLow)} to {inr(profitHigh)}</b></p>
          <p className="output-stat"><span>Break-even</span><b>{breakEven} customers{salesHigh >= breakEven ? " · reachable" : " · above range"}</b></p>
        </div>
        <OutputFoot left={`${repeatVisits} visit${repeatVisits === 1 ? "" : "s"} × ${inr(ticket)} · ${marginPct}% margin · demo ranges, not promises`} />
      </ResultBox>
      <GateButtons ctx={ctx} toolTitle="ROI Estimator" summary={`${inr(spend)} spend → ${enqLow}–${enqHigh} enquiries`}
        downloadLabel="Download estimate A4 PDF"
        validate={() => {
          if (!(spend > 0) || !(ticket > 0)) { ctx.onNotice("Add spend and bill."); return false; }
          return true;
        }}
        onDownload={() => { void downloadA4Pdf("chamber-roi-estimate.pdf", "ROI Estimate", `ROI ESTIMATE — ${days} days\nSpend ${inr(spend)} · bill ${inr(ticket)} × ${repeatVisits} visits · margin ${marginPct}%\nReach ${reachLow}–${reachHigh} · enquiries ${enqLow}–${enqHigh} · customers ${salesLow}–${salesHigh}\nProfit ${inr(profitLow)} to ${inr(profitHigh)} · break-even ${breakEven} customers (demo model)`); ctx.onNotice("Estimate A4 PDF downloaded."); }} />
    </Panel>
  );
}

/* ---------- Poster & menu maker ---------- */
/* ---------- WhatsApp generator ---------- */
type WhatsAppInputs = { kind: string; lang: string; shop: string; detail: string; when: string; customer: string; price: string; link: string; tone?: string; emoji?: boolean; cta?: string };
function WhatsAppGenerator({ ctx }: { ctx: Ctx }) {
  const [restored] = useState(() => readToolInputs<WhatsAppInputs>("whatsapp"));
  const [kind, setKind] = useState(restored?.kind ?? "Weekend offer");
  const [lang, setLang] = useState(restored?.lang ?? "Kannada");
  const [shop, setShop] = useState(restored?.shop ?? "Café Aroma, Indiranagar");
  const [detail, setDetail] = useState(restored?.detail ?? "buy 1 get 1 free on breakfast combos");
  const [when, setWhen] = useState(restored?.when ?? "this Saturday–Sunday");
  const [customer, setCustomer] = useState(restored?.customer ?? "Priya");
  const [price, setPrice] = useState(restored?.price ?? "₹299");
  const [link, setLink] = useState(restored?.link ?? "chamberofcreators.in");
  const [tone, setTone] = useState(restored?.tone ?? "Friendly");
  const [emoji, setEmoji] = useState(restored?.emoji ?? true);
  const [cta, setCta] = useState(restored?.cta ?? "Reply YES to confirm");
  const templates: Record<string, Record<string, string>> = {
    "Weekend offer": {
      English: `Namaskara! ${shop} · ${when}: ${detail}. Show at counter.`,
      Kannada: `ನಮಸ್ಕಾರ! ${shop} ಆಫರ್ ${when}: ${detail}. ಕೌಂಟರ್‌ನಲ್ಲಿ ಈ ಮೆಸೇಜ್ ತೋರಿಸಿ. ಬೇಗ ಭೇಟಿಯಾಗೋಣ!`,
      Hindi: `नमस्कार! ${shop} ऑफ़र ${when}: ${detail}। काउंटर पर यह मैसेज दिखाएँ। जल्द मिलते हैं!`,
    },
    "Booking reminder": {
      English: `${shop}: booking ${when}. Reply YES to confirm.`,
      Kannada: `${shop} ಇಂದ ನಮಸ್ಕಾರ — ${when} ನಿಮ್ಮ ಬುಕಿಂಗ್ ನೆನಪು. ಖಚಿತಪಡಿಸಲು YES ಎಂದು ಉತ್ತರಿಸಿ.`,
      Hindi: `${shop} से नमस्कार — ${when} आपकी बुकिंग की याद दिला रहे हैं। कन्फर्म करने के लिए YES भेजें।`,
    },
    "Thank you + review": {
      English: `Thanks for visiting ${shop}! Please leave a Google review.`,
      Kannada: `${shop} ಗೆ ಬಂದಿದ್ದಕ್ಕೆ ಧನ್ಯವಾದಗಳು! ಇಷ್ಟವಾದರೆ ಒಂದು Google review ನಮ್ಮ ಸಣ್ಣ ತಂಡಕ್ಕೆ ತುಂಬಾ ಸಹಾಯ ಮಾಡುತ್ತದೆ.`,
      Hindi: `${shop} आने के लिए धन्यवाद! अच्छा लगा हो तो एक Google review हमारी छोटी टीम की बहुत मदद करेगा।`,
    },
    "Festival greeting": {
      English: `Festival wishes from ${shop}! ${detail} — ${when}. Drop by with family.`,
      Kannada: `${shop} ಇಂದ ಹಬ್ಬದ ಶುಭಾಶಯಗಳು! ${detail} — ${when}. ಕುಟುಂಬದೊಂದಿಗೆ ಬನ್ನಿ.`,
      Hindi: `${shop} की ओर से त्योहार की शुभकामनाएँ! ${detail} — ${when}। परिवार के साथ आइए।`,
    },
    "New arrival": {
      English: `New at ${shop}: ${detail}. Available ${when} — reply to reserve yours.`,
      Kannada: `${shop} ನಲ್ಲಿ ಹೊಸದು: ${detail}. ${when} ಲಭ್ಯ — ಕಾಯ್ದಿರಿಸಲು ಉತ್ತರಿಸಿ.`,
      Hindi: `${shop} पर नया: ${detail}। ${when} उपलब्ध — रिज़र्व करने के लिए जवाब दें।`,
    },
  };
  const baseText = templates[kind]?.[lang] ?? templates[kind]?.English ?? "";
  const vars: Record<string, string> = {
    "{name}": customer.trim(), "{shop}": shop.trim(), "{offer}": detail.trim(),
    "{when}": when.trim(), "{price}": price.trim(), "{link}": link.trim(),
  };
  const filled = Object.entries(vars).reduce(
    (acc, [key, value]) => acc.split(key).join(value), baseText);
  const greeting = customer.trim()
    ? (lang === "Kannada" ? `ಹಾಯ್ ${customer.trim()}, ` : lang === "Hindi" ? `हाय ${customer.trim()}, ` : `Hi ${customer.trim()}, `)
    : "";
  const priceLine = price.trim() && kind !== "Thank you + review" ? ` (${price.trim()})` : "";
  const linkLine = link.trim() ? `\n${link.trim()}` : "";
  const toneOpen = tone === "Formal" && !greeting ? "Respected sir/madam, " : "";
  const text = `${emoji ? "🙏 " : ""}${toneOpen}${greeting}${filled}${priceLine}\n${cta}${linkLine}`;
  ctx.flowRef.current = {
    title: "WhatsApp Message Generator", summary: `${kind} (${lang})`, body: text,
    validate: () => {
      if (!shop.trim()) { ctx.onNotice("Add shop name."); return false; }
      return true;
    },
    download: () => { downloadPlain("whatsapp-message.txt", text); ctx.onNotice("Message downloaded."); },
    downloadLabel: "Download WhatsApp message",
    share: () => { void shareOrCopy("WhatsApp message", text, ctx.onNotice); },
    downloadReady: !!restored?.shop,
    inputs: { kind, lang, shop, detail, when, customer, price, link, tone, emoji, cta } satisfies WhatsAppInputs,
  };
  return (
    <Panel title="WhatsApp Message Generator">
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Shop name"><input aria-label="Shop name" className={inputCls} value={shop} onChange={(e) => setShop(e.target.value)} /></Field>
        <Select label="Message type" value={kind} onChange={setKind} options={Object.keys(templates)} />
        <Select label="Language" value={lang} onChange={setLang} options={LANGUAGES} />
        <Field label="Offer / detail"><input aria-label="Offer or detail" className={inputCls} value={detail} onChange={(e) => setDetail(e.target.value)} /></Field>
        <Field label="When"><input aria-label="When" className={inputCls} value={when} onChange={(e) => setWhen(e.target.value)} /></Field>
        <Field label="Customer name {name}"><input aria-label="Customer name variable" className={inputCls} value={customer} onChange={(e) => setCustomer(e.target.value)} placeholder="Priya" /></Field>
        <Field label="Price {price}"><input aria-label="Price variable" className={inputCls} value={price} onChange={(e) => setPrice(e.target.value)} placeholder="₹299" /></Field>
        <Field label="Link {link}"><input aria-label="Link variable" className={`${inputCls} font-mono2`} value={link} onChange={(e) => setLink(e.target.value)} placeholder="chamberofcreators.in/@you" /></Field>
      </div>
      <p className="mt-2 text-xs font-semibold text-[var(--dim)]">
        Variables: {"{name} {shop} {offer} {when} {price} {link}"} — type them in any field.
      </p>
      <ProOptions hint="tone that gets replies">
        <Select label="Tone" value={tone} onChange={setTone}
          options={["Friendly", "Formal", "Short"]} />
        <Select label="Closing line" value={cta} onChange={setCta}
          options={["Reply YES to confirm", "Reply with a time", "Call us to book", "Visit us today"]} />
        <ProToggle label="Emoji opener" hint="🙏 at the start"
          checked={emoji} onChange={setEmoji} />
      </ProOptions>
      <ResultBox label="WhatsApp preview">
        <div className="mx-auto max-w-md overflow-hidden rounded-2xl border border-[var(--border)]">
          <p className="flex items-center gap-2.5 px-4 py-3 text-white" style={{ background: "#075e54" }}>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/20 font-display font-extrabold" aria-hidden>
              {(shop.trim() || "S").slice(0, 1)}
            </span>
            <span className="min-w-0">
              <span className="block truncate font-display font-extrabold">{shop.trim() || "Your shop"}</span>
              <span className="block text-xs font-semibold opacity-80">{kind} · {lang}</span>
            </span>
          </p>
          <div className="px-4 py-4" style={{ background: "#ece5dd" }}>
            <p className="ml-auto max-w-[88%] whitespace-pre-wrap rounded-2xl rounded-tr-md px-3.5 py-2.5 leading-relaxed text-neutral-900 shadow-sm" style={{ background: "#dcf8c6" }}>
              {text}
              <span className="mt-1 block text-right text-[11px] font-semibold text-neutral-500">now ✓✓</span>
            </p>
          </div>
        </div>
        <OutputFoot left="Copy, paste in WhatsApp, send" />
      </ResultBox>
      <GateButtons ctx={ctx} toolTitle="WhatsApp Generator" summary={`${kind} (${lang})`}
        downloadLabel="Copy message"
        validate={() => {
          if (!shop.trim()) { ctx.onNotice("Add shop name."); return false; }
          return true;
        }}
        onDownload={async () => ctx.onNotice(await copyText(withBrandCredit(text)) ? "Message copied." : "Message saved.")} />
    </Panel>
  );
}

/* ---------- Content calendar (AI taste) ---------- */
function ContentCalendar({ ctx }: { ctx: Ctx }) {
  const [restored] = useState(() => readToolInputs<{ shopType: string; ideas: string[]; lang?: string; goal?: string; mix?: string; startDay?: string; postTime?: string }>("calendar"));
  const [shopType, setShopType] = useState(restored?.shopType ?? "Café / restaurant");
  const [ideas, setIdeas] = useState<string[]>(restored?.ideas ?? []);
  const [lang, setLang] = useState(restored?.lang ?? "English");
  const [goal, setGoal] = useState(restored?.goal ?? "Footfall");
  const [mix, setMix] = useState(restored?.mix ?? "Balanced");
  const [startDay, setStartDay] = useState(restored?.startDay ?? "Monday");
  const [postTime, setPostTime] = useState(restored?.postTime ?? "10:00");
  const [error, setError] = useState("");
  const generate = () => {
    if (!ctx.onUseCredit()) {
      setError("AI limit reached. Membership raises it.");
      return;
    }
    setError("");
    const byType: Record<string, string[]> = {
      "Café / restaurant": ["morning filter-coffee pour", "chef's secret ingredient", "₹299 combo reveal", "regulars' table story", "rainy-day menu", "beans-to-cup journey"],
      "Boutique / fashion": ["new drop try-on", "₹999-under rack", "styling one kurta 3 ways", "festive colour edit", "customer fitting-room pick", "fabric close-up"],
      "Salon / beauty": ["before/after hair spa", "bridal trial diary", "₹499 cleanup day", "stylist's product pick", "festive nail art", "men's grooming basics"],
      "Gym / fitness": ["member transformation", "5-minute home routine", "protein breakfast ideas", "form-check Friday", "first-week offer", "trainer myth-busting"],
      "Electronics shop": ["phone under ₹15k picks", "exchange-offer explainer", "accessory of the week", "EMI maths in 30 seconds", "service-centre trust story", "festive TV deals"],
    };
    const formats = mix === "Reels heavy" ? ["Reel", "Reel", "Reel", "Story poll"]
      : mix === "Photos + offers" ? ["Photo post", "Offer post", "Photo post", "Story poll"]
      : ["Reel", "Carousel", "Story poll", "Live Q&A", "Photo post", "Reel"];
    const hooks = [
      "Behind-the-counter", "Customer of the week", "Price reveal in 7 seconds",
      "Staff favourite", "Festival special", "Before/after",
      "Kannada voiceover tour", "Weekend countdown", "New arrival unboxing",
      "Answer a common question", "Myth vs fact", "Day in the life",
      "Regulars recommend", "Limited-stock alert", "How it's made",
    ];
    const seeds = byType[shopType] ?? byType["Café / restaurant"]!;
    const goalLine = goal === "WhatsApp enquiries" ? " · WhatsApp CTA"
      : goal === "Online orders" ? " · Order link" : goal === "Reviews" ? " · Review QR" : "";
    const langLine = lang === "English" ? "" : ` · ${lang}`;
    const dayIdx = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].indexOf(startDay);
    const startOffset = (dayIdx - new Date().getDay() + 7) % 7;
    const today = new Date(Date.now() + startOffset * 86400000);
    setIdeas(Array.from({ length: 30 }, (_, i) => {
      const d = new Date(today.getTime() + i * 86400000);
      const date = d.toLocaleDateString("en-IN", { day: "numeric", month: "short", weekday: "short" });
      const hook = hooks[i % hooks.length];
      const seed = seeds[Math.floor(i / hooks.length) % seeds.length];
      const format = formats[i % formats.length];
      return `${date} · ${format}: ${hook} — ${seed}${langLine}${goalLine}`;
    }));
  };
  const exportIcs = () => {
    const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
    const [hh = 10, mm = 0] = postTime.split(":").map(Number);
    const dayIdx = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].indexOf(startDay);
    const startOffset = (dayIdx - new Date().getDay() + 7) % 7;
    const events = ideas.map((idea, i) => {
      const start = new Date(Date.now() + (startOffset + i) * 86400000);
      start.setHours(hh || 10, mm || 0, 0, 0);
      const end = new Date(start.getTime() + 3600000);
      return ["BEGIN:VEVENT", `UID:chamber-${Date.now()}-${i}@chamberofcreators.in`,
        `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(start)}`, `DTEND:${stamp(end)}`,
        `SUMMARY:${idea.replace(/,/g, "\\,")}`, "END:VEVENT"].join("\r\n");
    });
    downloadText("30-day-content-calendar.ics",
      ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Chamber of Creators//EN", ...events, "END:VCALENDAR"].join("\r\n"),
      "text/calendar");
    ctx.onNotice("Calendar exported — import into Google/Apple Calendar.");
  };
  ctx.flowRef.current = {
    title: "30-Day Content Calendar",
    summary: `30 ideas for ${shopType}`,
    body: ideas.join("\n"),
    validate: () => {
      if (!ideas.length) { ctx.onNotice("Generate ideas first, then save."); return false; }
      return true;
    },
    download: exportIcs,
    downloadLabel: "Export .ics calendar",
    share: () => { void shareOrCopy("30-Day Content Calendar", ideas.join("\n"), ctx.onNotice); },
    downloadReady: !!restored?.ideas?.length,
    inputs: { shopType, ideas, lang, goal, mix, startDay, postTime },
  };
  return (
    <Panel title="30-Day Content Calendar">
      <div className="grid gap-3 sm:grid-cols-2">
        <Select label="Shop type" value={shopType} onChange={setShopType}
          options={["Café / restaurant", "Boutique / fashion", "Salon / beauty", "Gym / fitness", "Electronics shop"]} />
        <button type="button" className={`${btnPrimary} self-end`} onClick={generate}>
          <Sparkles size={15} /> Generate ideas · −1
        </button>
      </div>
      <ProOptions hint="plan you will actually post">
        <Select label="Language" value={lang} onChange={setLang}
          options={["English", "Kannada", "Hindi", "Tamil", "Telugu"]} />
        <Select label="Goal" value={goal} onChange={setGoal}
          options={["Footfall", "WhatsApp enquiries", "Online orders", "Reviews"]} />
        <Select label="Format mix" value={mix} onChange={setMix}
          options={["Balanced", "Reels heavy", "Photos + offers"]} />
        <Select label="Start day" value={startDay} onChange={setStartDay}
          options={["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]} />
        <Field label="Posting time">
          <input aria-label="Calendar posting time" type="time" className={inputCls}
            value={postTime} onChange={(e) => setPostTime(e.target.value)} />
        </Field>
      </ProOptions>
      {error && <p role="alert" className="mt-3 text-sm font-bold" style={{ color: "var(--rose)" }}>{error}</p>}
      {(
        <ResultBox label="30-day calendar">
          {ideas.length === 0 ? (
            <>
              <p className="font-display text-lg font-extrabold">Your 30 days land here</p>
              <p className="mt-1 text-sm text-[var(--dim)]">Pick a template above, then generate ideas.</p>
            </>
          ) : (<>
          <p className="output-kicker">{shopType} · 30 days of posts</p>
          {[0, 1, 2, 3, 4].map((week) => {
            const slice = ideas.slice(week * 7, week * 7 + 7);
            if (!slice.length) return null;
            return (
              <div key={week} className="mt-4">
                <p className="text-xs font-extrabold uppercase tracking-wide text-[var(--dim)]">Week {week + 1}</p>
                <ol className="mt-1.5 grid gap-1.5 sm:grid-cols-2">
                  {slice.map((idea) => {
                    const [datePart, ...rest] = idea.split(" · ");
                    return (
                      <li key={idea} className="flex items-start gap-2.5 rounded-xl bg-[var(--surface2)] px-3 py-2.5 text-[13px] leading-snug">
                        <span className="shrink-0 rounded-lg px-2 py-1 text-center font-mono2 text-[11px] font-extrabold" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
                          {datePart}
                        </span>
                        <span className="min-w-0 font-semibold">{rest.join(" · ")}</span>
                      </li>
                    );
                  })}
                </ol>
              </div>
            );
          })}
          <OutputFoot left={`Simulated AI · export adds ${postTime} reminders`} />
          </>)}
        </ResultBox>
      )}
      {ideas.length > 0 && (
        <GateButtons ctx={ctx} toolTitle="Content Calendar" summary={`30 ideas for ${shopType}`}
          downloadLabel="Export .ics calendar"
          onDownload={exportIcs}
          extra={<button type="button" className={btnGhost} onClick={() => ctx.openTool("briefgen")}>Brief creator →</button>} />
      )}
    </Panel>
  );
}

export { chambReply };
