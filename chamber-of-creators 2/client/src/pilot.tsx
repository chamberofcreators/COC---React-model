import { useMemo, useState, type ReactNode } from "react";
import {
BadgeCheck, Ban, CalendarHeart, Check, Copy, Handshake, IndianRupee,
MapPin, MessageCircle, PhoneOff, Repeat, ShieldCheck, Sparkles,
Upload, Wallet,
} from "lucide-react";
import { fmtDate, inr, isSocialCraft, LANGUAGES, type AccountSettings, type Deal, type State } from "./lib";
import { toolFunnel } from "./freetools";
import type { Lang } from "./i18n";
import { copyText } from "./improve";
import { Instagram } from "lucide-react";
import { isIgLinked } from "./instagram";

/* Pilot-ready pack: safety, disputes, earnings, templates, WhatsApp-first
   alerts, manual verification, funnel, partner kit, Kannada support.
   Simulated flows are labelled demo wherever they appear. */

const card = "rise rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5";
const btn = "inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 text-sm font-extrabold";
const inputCls = "w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-sm text-[var(--text)]";

function Head({ eyebrow, title, sub }: { eyebrow: string; title: string; sub?: string }) {
  return (
    <div>
      <p className="eyebrow">{eyebrow}</p>
      <h2 className="mt-1 font-display text-2xl font-semibold leading-tight">{title}</h2>
      {sub && <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[var(--dim)]">{sub}</p>}
    </div>
  );
}

/* ---------- 10. Smart search parsing ---------- */
export type SmartParse = {
  language: string; category: string; budget: number; gender: string; city: string;
  craft: string; area: string;
  chips: { key: string; label: string }[];
};
const CRAFT_WORDS: [string, string[]][] = [
  ["Design", ["designer", "logo", "branding", "menu design", "packaging design", "graphic"]],
  ["Photography", ["photographer", "photography", "photo shoot", "product shoot", "wedding photo"]],
  ["Videography", ["videographer", "wedding film", "brand film", "event coverage", "video shoot"]],
  ["Editing", ["editor", "editing", "reel edit", "video edit"]],
  ["Art", ["artist", "illustrator", "mural", "illustration", "tattoo"]],
  ["Music", ["musician", "jingle", "singer", "live music", "background score"]],
  ["Writing", ["copywriter", "writer", "script writer", "caption"]],
  ["Makeup & Styling", ["makeup artist", "mua", "stylist", "bridal makeup"]],
  ["Animation", ["animator", "animation", "motion design", "explainer"]],
  ["Dance", ["choreographer", "dance teacher", "sangeet"]],
  ["Podcast & Anchoring", ["podcaster", "anchor", "model", "voice artist"]],
  ["Social / Reels", ["reel creator", "influencer", "content creator", "ugc"]],
];
const CATEGORY_WORDS: [string, string[]][] = [
  ["Fashion", ["saree", "fashion", "clothing", "boutique", "dress", "kurti", "textile"]],
  ["Food", ["cafe", "café", "food", "restaurant", "hotel", "bakery", "biryani", "coffee", "tiffin"]],
  ["Beauty", ["salon", "beauty", "makeup", "hair", "spa", "bridal"]],
  ["Fitness", ["gym", "fitness", "yoga", "workout"]],
  ["Tech", ["mobile", "phone shop", "electronics", "gadget", "laptop"]],
  ["Auto", ["car", "bike", "auto", "showroom"]],
  ["Education", ["school", "coaching", "tuition", "classes", "academy"]],
  ["Travel", ["travel", "tour", "resort", "homestay"]],
  ["Dance", ["dance"]],
  ["Comedy", ["comedy", "funny"]],
  ["Sports", ["sports", "cricket", "turf", "hockey"]],
  ["Lifestyle", ["lifestyle", "vlog"]],
];
export function parseSmartQuery(raw: string): SmartParse {
  const q = ` ${raw.toLowerCase()} `;
  const out: SmartParse = { language: "", category: "", budget: 0, gender: "", city: "", craft: "", area: "", chips: [] };
  for (const lang of LANGUAGES) {
    if (q.includes(lang.toLowerCase())) { out.language = lang; out.chips.push({ key: "language", label: `${lang} speaking` }); break; }
  }
  for (const [craft, words] of CRAFT_WORDS) {
    if (words.some((w) => q.includes(w))) { out.craft = craft; out.chips.push({ key: "craft", label: craft }); break; }
  }
  for (const [cat, words] of CATEGORY_WORDS) {
    if (words.some((w) => q.includes(w))) { out.category = cat; out.chips.push({ key: "category", label: cat }); break; }
  }
  const budgetMatch = q.match(/(?:under|below|max|upto|up to|within|₹|rs\.?)\s*₹?\s*([\d,]+)\s*(k)?/) ??
    q.match(/([\d,]+)\s*(k)?\s*(?:rupees|budget)/);
  if (budgetMatch?.[1]) {
    const n = Number(budgetMatch[1].replace(/,/g, "")) * (budgetMatch[2] ? 1000 : 1);
    if (n >= 300 && n <= 100000) { out.budget = n; out.chips.push({ key: "budget", label: `Under ${inr(n)}` }); }
  }
  // Gender only ever matches creators who chose to show it (server-enforced).
  if (/\b(girl|woman|female|lady|akka)\b/.test(q)) { out.gender = "Female"; out.chips.push({ key: "gender", label: "Female (shown on card)" }); }
  else if (/\b(boy|man|male|anna)\b/.test(q)) { out.gender = "Male"; out.chips.push({ key: "gender", label: "Male (shown on card)" }); }
  for (const city of ["Bengaluru", "Mysuru", "Hubballi", "Hospete"]) {
    if (q.includes(city.toLowerCase()) || (city === "Bengaluru" && (q.includes("near me") || q.includes("bangalore")))) {
      out.city = city; out.chips.push({ key: "city", label: city === "Bengaluru" && q.includes("near me") ? "Near me (Bengaluru pilot)" : city }); break;
    }
  }
  // Bengaluru neighbourhoods resolve to the Bengaluru pilot cluster.
  if (!out.city) {
    for (const area of ["Indiranagar", "Koramangala", "Electronic City", "HSR Layout", "Whitefield",
      "Malleshwaram", "JP Nagar", "Hebbal", "Jayanagar", "MG Road"]) {
      if (q.includes(area.toLowerCase())) {
        out.city = "Bengaluru"; out.area = area;
        out.chips.push({ key: "city", label: `${area}, Bengaluru` });
        break;
      }
    }
  }
  if (/\b(available|this weekend|urgent|today|tomorrow)\b/.test(q)) {
    out.chips.push({ key: "available", label: "Available now" });
  }
  return out;
}

/* ---------- 1. Time to first deal + completion prompts ---------- */
export function TimeToFirstDeal({ data, onBriefs, onPostBrief, onProfile, onLinkInstagram }: {
  data: State; role: "CR" | "BR";
  onBriefs: () => void; onPostBrief: () => void; onProfile: () => void;
  onLinkInstagram?: () => void;
}) {
  const p = data.profile;
  if (!p || !data.signedIn) return null;
  const isBrand = p.role === "BR";
  const applied = data.applications.length > 0;
  const posted = data.briefs.some((b) => b.businessName === p.name);
  const igLinked = isIgLinked(p.settings);
  const social = isSocialCraft(p.craft);
  const portfolioDone = p.portfolioSamples.length > 0;
  const steps = isBrand
    ? [
        { done: true, label: "Phone verified" },
        { done: igLinked, label: "Link Instagram" },
        { done: posted, label: "Post first gig" },
        { done: !!p.emailMasked && !!p.category, label: "Complete profile" },
      ]
    : [
        { done: true, label: "Phone verified" },
        { done: !!p.handle, label: "Claim chamberofcreators.in/@handle" },
        social
          ? { done: igLinked, label: "Link Instagram" }
          : { done: portfolioDone, label: "Add portfolio samples" },
        { done: applied, label: "Apply free" },
      ];
  const done = steps.filter((s) => s.done).length;
  const firstDealDone = isBrand ? posted : applied;
  return (
    <section aria-label="Time to first deal" className={`${card} mt-4`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <Head eyebrow="First deal"
          title={firstDealDone
            ? (isBrand ? "Gig live 🎉" : "Applied 🎉")
            : (isBrand ? "Post first gig" : "Apply to a gig")}
          sub={isBrand
            ? "Basics only. Finish profile later."
            : social
              ? "Claim handle. Link Instagram. Apply free."
              : "Claim handle. Add samples. Apply free."} />
        <span className="rounded-full px-3 py-1.5 text-xs font-extrabold"
          style={{ background: "var(--green-soft)", color: "var(--green)" }}>
          {done}/{steps.length} done
        </span>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-[var(--surface2)]" role="progressbar"
        aria-valuenow={Math.round((done / steps.length) * 100)} aria-valuemin={0} aria-valuemax={100}
        aria-label="Time to first deal progress">
        <div className="bar-animated h-full rounded-full"
          style={{ width: `${(done / steps.length) * 100}%`, background: "var(--green)" }} />
      </div>
      <ol className="mt-3 grid gap-1.5 sm:grid-cols-2">
        {steps.map((s, i) => (
          <li key={s.label} className="flex items-center gap-2 text-sm font-semibold"
            style={{ color: s.done ? "var(--green)" : "var(--dim)" }}>
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-extrabold"
              style={s.done ? { background: "var(--green)", color: "#fff" } : { background: "var(--surface2)" }}>
              {s.done ? <Check size={12} /> : i + 1}
            </span>{s.label}
          </li>
        ))}
      </ol>
      <div className="mt-4 flex flex-wrap gap-2">
        {!firstDealDone && (
          <button type="button" onClick={isBrand ? onPostBrief : onBriefs} className={`${btn} cta-gradient`}>
            {isBrand ? "Post gig" : "See gigs"}
          </button>
        )}
        {!igLinked && onLinkInstagram && (isBrand || social) && (
          <button type="button" onClick={onLinkInstagram}
            className={`${btn} text-white shadow`}
            style={{ background: "linear-gradient(120deg,#171717,#ea580c 55%,#fb923c)" }}>
            <Instagram size={16} /> Link Instagram
          </button>
        )}
        {!isBrand && !social && !portfolioDone && (
          <button type="button" onClick={onProfile} className={`${btn} cta-gradient`}>
            Add samples
          </button>
        )}
        {(!p.emailMasked || !p.category) && (
          <button type="button" onClick={onProfile}
            className={`${btn} border border-[var(--border)] bg-[var(--bg)]`}>
            Complete profile{!p.emailMasked ? " · add email" : ""}{!p.category ? " · pick category" : ""}
          </button>
        )}
      </div>
    </section>
  );
}

/* ---------- 4. Direct payment note ---------- */
export function DirectPaymentNote() {
  return (
    <p className="flex items-start gap-2 rounded-2xl px-3.5 py-3 text-[13px] font-semibold leading-relaxed"
      style={{ background: "var(--green-soft)", color: "var(--green)" }} role="note">
      <ShieldCheck size={16} className="mt-0.5 shrink-0" />
      <span>
        Brand pays creator direct by UPI. 0% commission. Agree an advance for first deals.
      </span>
    </p>
  );
}

/* ---------- 2. Safety centre ---------- */
const SAFETY_I18N: Record<Lang, { title: string; phone: string; meet: string; share: string }> = {
  en: {
    title: "Safety centre",
    phone: "Contact hidden until deal confirmation.",
    meet: "First meeting: shop, open hours.",
    share: "Share visit details first.",
  },
  kn: {
    title: "ಸುರಕ್ಷತಾ ಕೇಂದ್ರ",
    phone: "ಡೀಲ್ ದೃಢವಾದ ನಂತರ ಸಂಪರ್ಕ ಕಾಣುತ್ತದೆ.",
    meet: "ಮೊದಲ ಭೇಟಿ: ಅಂಗಡಿ, ತೆರೆದ ಸಮಯ.",
    share: "ಭೇಟಿ ವಿವರ ಹಂಚಿಕೊಳ್ಳಿ.",
  },
  hi: {
    title: "सुरक्षा केंद्र",
    phone: "डील कन्फर्म होने पर संपर्क दिखेगा।",
    meet: "पहली मुलाकात: दुकान, खुले समय।",
    share: "विज़िट जानकारी साझा करें।",
  },
};

export function SafetyCentre({ data, lang, signedIn, onNotice, onReport, reporting }: {
  data: State; lang: Lang; signedIn: boolean;
  onNotice: (m: string) => void;
  onReport: (target: string, reason: string) => void;
  reporting: boolean;
}) {
  const t = SAFETY_I18N[lang];
  const blocked = data.profile?.settings.blockedUsers ?? [];
  const names = useMemo(() => [...data.creators.map((c) => c.name), ...data.businesses.map((b) => b.name)]
    .filter((n) => n !== data.profile?.name && !blocked.includes(n)), [data, blocked]);
  const [target, setTarget] = useState("");
  const [reason, setReason] = useState("Felt unsafe / inappropriate behaviour");
  const visitShop = data.businesses.find((b) => b.city === "Bengaluru") ?? data.businesses[0];
  const visitText = visitShop
    ? `Visiting ${visitShop.name}, ${visitShop.city} for a Chamber shoot. I’ll message on arrival and leaving.`
    : "";
  return (
    <section aria-label="Safety centre" className={`${card} mt-4`}>
      <Head eyebrow="Safety first" title={t.title}
        sub="Simple safety rules." />
      <ul className="mt-4 grid gap-2.5 sm:grid-cols-2">
        {[
          { icon: PhoneOff, text: t.phone },
          { icon: MapPin, text: `Verified address before visits${visitShop ? ` · ${visitShop.name}` : ""}.` },
          { icon: Handshake, text: t.meet },
          { icon: MessageCircle, text: t.share },
        ].map(({ icon: Icon, text }) => (
          <li key={text} className="flex gap-2.5 rounded-2xl bg-[var(--surface2)] px-3.5 py-3 text-sm font-semibold leading-relaxed">
            <Icon size={17} className="mt-0.5 shrink-0" style={{ color: "var(--accent)" }} /> {text}
          </li>
        ))}
      </ul>
      {/* Symbols legend — hover any symbol for its meaning. */}
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-semibold text-[var(--dim)]"
        aria-label="What symbols mean">
        <span className="inline-flex items-center gap-1.5">
          <span role="img" tabIndex={0} title="Featured member" aria-label="Featured member"
            className="inline-flex h-6 w-6 cursor-help items-center justify-center rounded-full bg-[var(--surface2)]">
            <Sparkles size={12} aria-hidden />
          </span>
          Featured member
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span role="img" tabIndex={0} title="Instagram linked" aria-label="Instagram linked"
            className="inline-flex h-6 w-6 cursor-help items-center justify-center rounded-full bg-[var(--surface2)]">
            <Instagram size={12} aria-hidden />
          </span>
          Instagram linked
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span role="img" tabIndex={0} title="Profile completed" aria-label="Profile completed"
            className="inline-flex h-6 w-6 cursor-help items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface2)]">
            <BadgeCheck size={13} aria-hidden />
          </span>
          Profile completed
        </span>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" className={`${btn} cta-gradient`}
          onClick={async () => onNotice(await copyText(visitText)
            ? "Visit details copied."
            : "Couldn’t copy.")}>
          <Copy size={15} /> Copy visit message
        </button>
      </div>
      <div className="mt-5 border-t border-[var(--border)] pt-4">
        <h3 className="flex items-center gap-1.5 font-display font-bold">
          <Ban size={16} style={{ color: "var(--rose)" }} /> Report &amp; block
        </h3>
        <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
          Report blocks instantly. Review within 24 hours (simulated).
        </p>
        {blocked.length > 0 && (
          <p className="mt-2 text-sm font-bold" style={{ color: "var(--rose)" }} role="status">
            Blocked: {blocked.join(", ")}
          </p>
        )}
        <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
          <label className="block">
            <span className="sr-only">Person or shop to report</span>
            <select aria-label="Person or shop to report" value={target} onChange={(e) => setTarget(e.target.value)} className={inputCls}>
              <option value="">Who are you reporting?</option>
              {names.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="sr-only">Reason for report</span>
            <select aria-label="Reason for report" value={reason} onChange={(e) => setReason(e.target.value)} className={inputCls}>
              {["Felt unsafe / inappropriate behaviour", "Asked to meet at a private place", "Asked for money outside Chamber", "Spam or fake profile", "Did not pay / did not post"].map((r) =>
                <option key={r} value={r}>{r}</option>)}
            </select>
          </label>
          <button type="button" disabled={!target || reporting}
            onClick={() => { if (!signedIn) { onNotice("Login to report."); return; } onReport(target, reason); setTarget(""); }}
            className={`${btn} disabled:opacity-50`} style={{ background: "var(--rose)", color: "#fff" }}>
            Report &amp; block
          </button>
        </div>
        {data.reports.length > 0 && (
          <p className="mt-2 text-xs font-semibold text-[var(--dim)]" role="status">
            Your reports: {data.reports.map((r) => `${r.targetName} (blocked)`).join(" · ")}
          </p>
        )}
      </div>
    </section>
  );
}

/* ---------- 3. Dispute / no-show rules ---------- */
export const DISPUTE_RULES: [string, string][] = [
  ["Deadlines", "Ask before deadline. One mutual extension."],
  ["Revision", "One included. Extras are paid add-ons."],
  ["Payment", "Direct UPI from brand to creator, on the agreed date. 0% commission."],
  ["Creator no-show", "Advance refund agreed in deal sheet. Record marked."],
  ["Shop doesn’t pay", "Open a dispute. Support reviews the deal sheet and chat."],
  ["Quality dispute", "Checked against agreed brief."],
  ["Decision", "Support decision within 48 hours. Payment stays direct between brand and creator."],
];
export function DisputeRules() {
  const [open, setOpen] = useState(false);
  return (
    <section aria-label="Dispute and no-show rules" className={`${card} mt-4`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <Head eyebrow="Disputes" title="If something goes wrong" sub="Plain rules, agreed upfront." />
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}
          className={`${btn} border border-[var(--border)] bg-[var(--bg)]`}>
          {open ? "Hide" : "Read rules"}
        </button>
      </div>
      {open && (
        <dl className="mt-4 grid gap-2.5 sm:grid-cols-2">
          {DISPUTE_RULES.map(([k, v]) => (
            <div key={k} className="rounded-2xl bg-[var(--surface2)] px-3.5 py-3">
              <dt className="text-sm font-extrabold">{k}</dt>
              <dd className="mt-0.5 text-sm leading-relaxed text-[var(--dim)]">{v}</dd>
            </div>
          ))}
        </dl>
      )}
      <div className="mt-4"><DirectPaymentNote /></div>
    </section>
  );
}

/* ---------- 3+7. Per-deal dispute + repeat booking ---------- */
export function DealActions({ deal, disputes, signedIn, onDispute, onRebook, busy }: {
  deal: Deal;
  disputes: State["disputes"];
  signedIn: boolean;
  onDispute: (dealId: number, reason: string, details: string) => void;
  onRebook: (dealId: number, kind: "weekend" | "monthly-pack") => void;
  busy: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("Shop did not pay");
  const [details, setDetails] = useState("");
  const mine = disputes.filter((d) => d.dealId === deal.id);
  const repeatCount = 0; // badge rendered by parent when a repeat exists
  void repeatCount;
  return (
    <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
      <p className="text-sm font-bold leading-snug">
        {deal.title} <span className="font-semibold text-[var(--dim)]">· {deal.businessName} × {deal.creatorName} · {inr(deal.amount)} · {deal.status}</span>
      </p>
      <p className="mt-0.5 text-xs font-semibold text-[var(--dim)]">
        1 revision included · deadline {fmtDate(deal.deadline)} ·{" "}
        {"direct UPI · 0% commission"}
      </p>
      {mine.map((d) => (
        <p key={d.id} role="status" className="mt-2 rounded-xl px-3 py-2 text-[13px] font-bold"
          style={{ background: "var(--gold-soft)", color: "var(--gold)" }}>
          Dispute #{d.id}: {d.reason} · {d.status}
        </p>
      ))}
      <div className="mt-2.5 flex flex-wrap gap-2">
        {deal.status === "paid" && (
          <>
            <button type="button" disabled={busy} onClick={() => onRebook(deal.id, "weekend")}
              className={`${btn} cta-gradient disabled:opacity-50`}>
              <Repeat size={15} /> Rebook weekend
            </button>
            <button type="button" disabled={busy} onClick={() => onRebook(deal.id, "monthly-pack")}
              className={`${btn} border border-[var(--border)] bg-[var(--bg)] disabled:opacity-50`}>
              Monthly pack · {inr(Math.round(deal.amount * 4 * 0.85))}
            </button>
          </>
        )}
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}
          className={`${btn} border border-[var(--border)] bg-[var(--bg)]`}>
          Dispute
        </button>
      </div>
      {open && (
        <form className="mt-3 grid gap-2" onSubmit={(e) => {
          e.preventDefault();
          onDispute(deal.id, reason, details);
          setOpen(false); setDetails("");
        }}>
          <label className="block">
            <span className="text-xs font-extrabold uppercase tracking-wide text-[var(--dim)]">Reason</span>
            <select aria-label="Dispute reason" value={reason} onChange={(e) => setReason(e.target.value)} className={`${inputCls} mt-1`}>
              {["Creator did not post", "Shop did not pay", "Quality not as agreed", "Deadline missed", "Other"].map((r) =>
                <option key={r} value={r}>{r}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="text-xs font-extrabold uppercase tracking-wide text-[var(--dim)]">Details</span>
            <textarea aria-label="Dispute details" value={details} onChange={(e) => setDetails(e.target.value)}
              rows={2} maxLength={500} placeholder="Dates, link, agreement…"
              className={`${inputCls} mt-1`} />
          </label>
          <button type="submit" disabled={busy} className={`${btn} justify-center disabled:opacity-50`}
            style={{ background: "var(--rose)", color: "#fff" }}>
            {signedIn ? "Open dispute" : "Login"}
          </button>
        </form>
      )}
    </div>
  );
}

/* ---------- 8. Earnings / spend dashboard ---------- */
export function EarningsDashboard({ data, signedIn }: { data: State; signedIn: boolean }) {
  const p = data.profile;
  const isBrand = p?.role === "BR";
  const mine = signedIn && p
    ? data.deals.filter((d) => d.creatorName === p.name || d.businessName === p.name)
    : [];
  const deals = mine.length ? mine : data.deals;
  const demo = !mine.length;
  const paid = deals.filter((d) => d.status === "paid");
  const pending = deals.filter((d) => d.status !== "paid");
  const earned = paid.reduce((n, d) => n + d.amount, 0);
  const pendingAmt = pending.reduce((n, d) => n + d.amount, 0);
  const nextPay = pending.map((d) => d.paymentDate).sort()[0];
  const repeatClients = new Set(paid.map((d) => isBrand ? d.creatorName : d.businessName)).size;
  /* External income counts too — deals tracked outside Chamber. */
  const ext = signedIn ? data.externalDeals : [];
  const extEarned = ext.reduce((n, d) => n + (d.advancePaid ? d.advance : 0) + (d.balancePaid ? d.amount - d.advance : 0), 0);
  const extDue = ext.filter((d) => !d.balancePaid)
    .reduce((n, d) => n + d.amount - (d.advancePaid ? d.advance : 0), 0);
  const serviceOf = (title: string) =>
    /menu|logo|design/i.test(title) ? "Design"
    : /shoot|photo/i.test(title) ? "Photography"
    : /film|wedding/i.test(title) ? "Videography"
    : /edit/i.test(title) ? "Editing"
    : /mural|art/i.test(title) ? "Art"
    : /jingle|music/i.test(title) ? "Music"
    : "Social / Reels";
  const byService = [...deals.reduce((m, d) => {
    const k = serviceOf(d.title);
    m.set(k, (m.get(k) ?? 0) + d.amount);
    return m;
  }, new Map<string, number>())].sort((a, b) => b[1] - a[1]);
  return (
    <section aria-label={isBrand ? "Spend summary" : "Earnings dashboard"} className={`${card} mt-4`}>
      <Head eyebrow={isBrand ? "Your spend" : "Your earnings"}
        title={isBrand
          ? `${inr(earned)} paid to creators${demo ? " (demo deals)" : ""}`
          : `You earned ${inr(earned)} through Chamber${demo ? " (demo deals)" : ""}`}
        sub={isBrand
          ? "Rebook from paid deals."
          : `Pro Lite ₹149/month. Direct UPI keeps 100%. External deals included below.`} />
      <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {([
          [inr(earned), isBrand ? "Paid out" : "Earned (paid deals)"],
          [String(paid.length), isBrand ? "Creators paid" : "Deals completed"],
          [inr(pendingAmt), "Pending / in progress"],
          [String(pending.length), "Deals in progress"],
        ] as [string, string][]).map(([v, l]) => (
          <div key={l} className="rounded-2xl bg-[var(--surface2)] px-3 py-3 text-center">
            <p className="font-display text-lg font-extrabold">{v}</p>
            <p className="text-xs font-semibold text-[var(--dim)]">{l}</p>
          </div>
        ))}
      </div>
      {ext.length > 0 && (
        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <div className="rounded-2xl px-3 py-3 text-center" style={{ background: "var(--green-soft)" }}>
            <p className="font-display text-lg font-extrabold" style={{ color: "var(--green)" }}>{inr(extEarned)}</p>
            <p className="text-xs font-semibold text-[var(--dim)]">External income received</p>
          </div>
          <div className="rounded-2xl px-3 py-3 text-center" style={{ background: "var(--gold-soft)" }}>
            <p className="font-display text-lg font-extrabold" style={{ color: "var(--gold)" }}>{inr(extDue)}</p>
            <p className="text-xs font-semibold text-[var(--dim)]">External balance due</p>
          </div>
        </div>
      )}
      {paid.length > 0 && (
        <div className="mt-5" aria-label={isBrand ? "Payments per deal" : "Earnings per paid deal"}>
          <div className="flex h-28 items-end gap-2">
            {paid.slice(-8).map((d, i, arr) => {
              const max = Math.max(...arr.map((x) => x.amount), 1);
              return (
                <div key={d.id} className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
                  <span className="tnum text-xs font-extrabold">{inr(d.amount)}</span>
                  <div className="bar-rise w-full max-w-12 rounded-t-xl"
                    style={{ height: `${Math.max(14, (d.amount / max) * 72)}px`,
                      background: i === arr.length - 1
                        ? "linear-gradient(180deg,#a3a3a3,var(--green))"
                        : "linear-gradient(180deg,#f0643a,var(--accent))",
                      animationDelay: `${i * 80}ms` }} />
                  <span className="w-full truncate text-center text-xs font-semibold text-[var(--dim)]">
                    {(isBrand ? d.creatorName : d.businessName).split(" ")[0]}
                  </span>
                </div>
              );
            })}
          </div>
          <p className="mt-1 text-xs font-semibold text-[var(--dim)]">
            {isBrand ? "Paid per deal" : "Earned per deal"} · commission ₹0
          </p>
        </div>
      )}
      {byService.length > 1 && (
        <div className="mt-4" aria-label={isBrand ? "Spend by service" : "Earnings by service"}>
          <h3 className="text-sm font-extrabold">{isBrand ? "Spend by service" : "Earnings by service"}</h3>
          <ul className="mt-2 space-y-1.5">
            {byService.map(([service, amt]) => (
              <li key={service} className="flex items-center gap-2 text-sm">
                <span className="w-32 shrink-0 font-semibold">{service}</span>
                <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-[var(--surface2)]">
                  <span className="bar-animated block h-full rounded-full"
                    style={{ width: `${Math.max(6, (amt / (byService[0]?.[1] ?? 1)) * 100)}%`,
                      background: "linear-gradient(90deg, var(--accent), var(--gold))" }} />
                </span>
                <span className="tnum font-bold">{inr(amt)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm font-semibold text-[var(--dim)]">
        <span className="inline-flex items-center gap-1.5">
          <Wallet size={15} style={{ color: "var(--green)" }} />
          {nextPay ? `Next payment ${fmtDate(nextPay)}` : "No payment pending"}
        </span>
        {repeatClients > 0 && (
          <span className="inline-flex items-center gap-1.5">
            <Repeat size={15} style={{ color: "var(--accent)" }} />
            {repeatClients} repeat {isBrand ? "creator" : "client"}{repeatClients === 1 ? "" : "s"}
          </span>
        )}
      </p>
      {paid.length > 0 && (
        <div className="mt-3 border-t border-[var(--border)] pt-3">
          <h3 className="text-sm font-extrabold">{isBrand ? "Payment history" : "Payout history"}</h3>
          <ul className="mt-1.5 space-y-1 text-sm text-[var(--dim)]">
            {paid.slice(0, 5).map((d) => (
              <li key={d.id} className="flex flex-wrap justify-between gap-2">
                <span>{d.title} · {isBrand ? d.creatorName : d.businessName}</span>
                <span className="font-bold text-[var(--text)]">{inr(d.amount)} · {fmtDate(d.paymentDate)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

/* ---------- 9. Festival / season templates ---------- */
export type JobTemplate = {
  name: string; emoji: string; title: string; category: string; budget: number;
  deliverables: string; days: number; description: string; craft?: string;
};
export const JOB_TEMPLATES: JobTemplate[] = [
  { name: "Sankranti", emoji: "🪁", title: "Sankranti collection launch reel", category: "Fashion", budget: 2500, deliverables: "1 reel + 2 stories", days: 10, description: "Festive styling. Catalogue link in story." },
  { name: "Ugadi", emoji: "🌿", title: "Ugadi new-beginnings offer reel", category: "Lifestyle", budget: 3000, deliverables: "1 reel + 1 story", days: 12, description: "Kannada wishes + offer. Shoot in-store." },
  { name: "Ramzan / Eid", emoji: "🌙", title: "Ramzan evening specials reel", category: "Food", budget: 2200, deliverables: "1 reel + 2 stories", days: 14, description: "Iftar specials. Family-friendly." },
  { name: "Wedding season", emoji: "💍", title: "Wedding-season bridal look reel", category: "Beauty", budget: 3500, deliverables: "1 reel + 3 stories", days: 14, description: "Bridal transformation. Before/after hook." },
  { name: "School reopening", emoji: "🎒", title: "School reopening essentials reel", category: "Education", budget: 1800, deliverables: "1 reel + 1 story", days: 7, description: "Parent-focused school essentials." },
  { name: "Weekend footfall", emoji: "☕", title: "Weekend footfall booster reel", category: "Food", budget: 3500, deliverables: "1 reel", days: 5, description: "Post Friday. Bestseller + location.", craft: "Social / Reels" },
  { name: "Menu & logo refresh", emoji: "🎨", title: "Menu + logo refresh — designer wanted", category: "Lifestyle", budget: 12000, deliverables: "Logo files + print-ready menu PDF", days: 10, description: "Logo + menu. Source files included.", craft: "Design" },
  { name: "Product shoot", emoji: "📸", title: "Product & menu shoot — photographer", category: "Food", budget: 15000, deliverables: "25 edited photos in 5 days", days: 7, description: "Half-day shoot. RAW add-on.", craft: "Photography" },
  { name: "Wedding film", emoji: "🎬", title: "Wedding film — videographer wanted", category: "Lifestyle", budget: 45000, deliverables: "3-min highlight + 60-sec teaser", days: 21, description: "Full-day film. Drive delivery.", craft: "Videography" },
  { name: "Reel-editing pack", emoji: "✂️", title: "Reel-editing pack — 12 reels a month", category: "Lifestyle", budget: 9600, deliverables: "12 edited reels, 48h each", days: 30, description: "Phone clips in. Edited reels out.", craft: "Editing" },
];
export function FestivalTemplates({ onUse, busy, role = "BR", onPitch }: { onUse: (t: JobTemplate) => void; busy: boolean; role?: "CR" | "BR"; onPitch?: (t: JobTemplate) => void }) {
  const creator = role === "CR";
  return (
    <section aria-label="Festival and season gig templates" className={`${card} mt-4`}>
      <Head eyebrow="Templates" title="Festival & season" sub={creator ? "Pitch these ideas to brands." : "Prefilled. Edit before posting."} />
      <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {JOB_TEMPLATES.map((t) => (
          <article key={t.name} className="flex flex-col rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-3.5">
            <p className="font-display font-bold"><span aria-hidden>{t.emoji}</span> {t.name}</p>
            <p className="mt-0.5 text-sm font-semibold">{t.title}</p>
            <p className="mt-1 flex-1 text-[13px] leading-relaxed text-[var(--dim)]">{t.description}</p>
            <p className="mt-2 text-xs font-extrabold" style={{ color: "var(--accent)" }}>
              {creator ? `Pitch at ${inr(t.budget)}` : `${inr(t.budget)}/creator`} · {t.deliverables} · {creator ? `deliver in ${t.days} days` : `post within ${t.days} days`}
            </p>
            <button type="button" disabled={busy} onClick={() => creator ? onPitch?.(t) : onUse(t)}
              className={`${btn} cta-gradient mt-2.5 justify-center disabled:opacity-50`}>
              <CalendarHeart size={15} /> {creator ? "Pitch this idea" : "Use template"}
            </button>
          </article>
        ))}
      </div>
    </section>
  );
}

/* ---------- 5. Manual verification fallback ---------- */
export function ManualVerification({ settings, signedIn, onSubmit, busy, onLinkInstagram }: {
  settings: AccountSettings | undefined; signedIn: boolean;
  onSubmit: () => void;
  busy: boolean; onLinkInstagram?: () => void;
}) {
  const [preview, setPreview] = useState<string>("");
  const [fileName, setFileName] = useState("");
  const status = settings?.manualVerify ?? "none";
  const date = settings?.manualVerifyDate ?? "";
  return (
    <section aria-label="Verify your Instagram insights" className={`${card} mt-4`}>
      <Head eyebrow="Verification" title="Verify insights" sub="Link Instagram or upload screenshot." />
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl bg-[var(--surface2)] p-4">
          <p className="font-display font-bold">Instagram connect <span className="text-xs font-semibold text-[var(--dim)]">(simulated)</span></p>
          <p className="mt-1 text-sm text-[var(--dim)]">
            {isIgLinked(settings)
              ? `Linked @${settings?.igHandle} · score ${settings?.igScore} (simulated).`
              : "Link once. Verified reach stays fresh."}
          </p>
          <button type="button" disabled={!signedIn} onClick={onLinkInstagram}
            className={`${btn} mt-3 text-white shadow disabled:opacity-50`}
            style={{ background: "linear-gradient(120deg,#171717,#ea580c 55%,#fb923c)" }}>
            <Instagram size={15} /> {isIgLinked(settings) ? "Manage link" : "Link Instagram"}
          </button>
        </div>
        <div className="rounded-2xl bg-[var(--surface2)] p-4">
          <p className="font-display font-bold">Screenshot verification</p>
          {status === "verified" ? (
            <p className="mt-1 inline-flex items-center gap-1.5 text-sm font-extrabold" style={{ color: "var(--green)" }} role="status">
              <BadgeCheck size={16} /> Verified {date ? fmtDate(date) : ""}
            </p>
          ) : status === "pending" ? (
            <>
              <p className="mt-1 text-sm font-bold" style={{ color: "var(--gold)" }} role="status">
                Pending review · {date ? fmtDate(date) : ""}
              </p>
              <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">
                Chamber team reviews it. You can't approve your own screenshot.
              </p>
            </>
          ) : (
            <>
              <p className="mt-1 text-sm text-[var(--dim)]">
                Upload Insights screenshot. Simulated; file stays on device.
              </p>
              <label className={`${btn} mt-3 cursor-pointer border border-[var(--border)] bg-[var(--surface)]`}>
                <Upload size={15} /> {fileName || "Choose screenshot"}
                <input type="file" accept="image/*" className="sr-only" aria-label="Upload Instagram insights screenshot"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    setFileName(f.name);
                    setPreview(URL.createObjectURL(f));
                  }} />
              </label>
              {preview && (
                <img src={preview} alt="Your uploaded Instagram insights screenshot preview"
                  className="mt-3 max-h-44 w-full rounded-2xl border border-[var(--border)] object-contain bg-[var(--surface)]" />
              )}
              <button type="button" disabled={!signedIn || !preview || busy} onClick={onSubmit}
                className={`${btn} cta-gradient mt-3 disabled:opacity-50`}>
                Send for review
              </button>
              {!signedIn && <p className="mt-2 text-xs font-semibold text-[var(--dim)]">Login first.</p>}
            </>
          )}
        </div>
      </div>
    </section>
  );
}

/* ---------- 6. WhatsApp-first notifications ---------- */
export function WhatsAppPrefs({ settings, signedIn, isPro = false, onUpdate, onNotice }: {
  settings: AccountSettings | undefined; signedIn: boolean; isPro?: boolean;
  onUpdate: (patch: Partial<AccountSettings>) => void;
  onNotice: (m: string) => void;
}) {
  const rows: { key: "whatsappAlerts" | "pushAlerts" | "emailAlerts"; label: string; sub: string }[] = [
    { key: "whatsappAlerts", label: "WhatsApp alerts", sub: isPro ? "Gigs, applications, payments." : "Paid plans only — free gets in-app alerts." },
    { key: "pushAlerts", label: "App notifications", sub: "In-app updates." },
    { key: "emailAlerts", label: "Email receipts", sub: "Deal and payment records." },
  ];
  const previews: [string, string][] = [
    ["New gig nearby", "New gig: Café Aroma · Kannada reel · ₹3,500 · Saturday. Apply free: chamberofcreators.in"],
    ["Application received", "Divya S. applied. View C-Card: chamberofcreators.in"],
    ["Payment received", "₹3,500 direct by UPI. Commission ₹0."],
  ];
  return (
    <section aria-label="WhatsApp-first notifications" className={`${card} mt-4`}>
      <Head eyebrow="WhatsApp" title="Alerts" sub="WhatsApp alerts are paid-plan only. Free: in-app alerts. Simulated sending." />
      <div className="mt-4 grid gap-2.5">
        {rows.map((r) => {
          const locked = r.key === "whatsappAlerts" && !isPro;
          const on = locked ? false : (settings?.[r.key] ?? r.key !== "emailAlerts");
          return (
            <div key={r.key} className="flex items-center gap-3 rounded-2xl bg-[var(--surface2)] px-3.5 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-extrabold">{r.label}</p>
                <p className="text-[13px] text-[var(--dim)]">{r.sub}</p>
              </div>
              <button type="button" role="switch" aria-checked={on} aria-label={r.label}
                disabled={!signedIn || locked}
                onClick={() => { onUpdate({ [r.key]: !on } as Partial<AccountSettings>); onNotice(`${r.label} ${!on ? "on" : "off"} — saved.`); }}
                className="relative h-8 w-14 shrink-0 rounded-full transition-colors disabled:opacity-50"
                style={{ background: on ? "var(--green)" : "var(--border)" }}>
                <span className="absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all"
                  style={{ left: on ? 26 : 4 }} />
              </button>
            </div>
          );
        })}
      </div>
      {!signedIn && <p className="mt-2 text-xs font-semibold text-[var(--dim)]">Login to save.</p>}
      <h3 className="mt-5 text-sm font-extrabold">Message previews</h3>
      <div className="mt-2 grid gap-2.5 sm:grid-cols-3">
        {previews.map(([label, text]) => (
          <article key={label} className="rounded-2xl rounded-tl-md px-3.5 py-3 text-[13px] leading-relaxed"
            style={{ background: "var(--green-soft)" }}>
            <p className="text-xs font-extrabold uppercase tracking-wide" style={{ color: "var(--green)" }}>{label}</p>
            <p className="mt-1">{text}</p>
            <button type="button" className="mt-2 inline-flex items-center gap-1 text-xs font-extrabold underline underline-offset-2"
              style={{ color: "var(--green)" }}
              onClick={async () => onNotice(await copyText(text) ? "Copied." : "Couldn’t copy.")}>
              <Copy size={12} /> Copy
            </button>
          </article>
        ))}
      </div>
    </section>
  );
}

/* ---------- 12. Funnel (demo admin view) ---------- */
export function FunnelView({ data }: { data: State }) {
  const claimed = data.pilot.total + 128;
  const funnel = toolFunnel();
  const rows: [string, number][] = [
    ["Tool tried", funnel.tried],
    ["Saved → signed up", funnel.saved],
    ["Handle claimed", claimed],
    ["C-Card completed", Math.round(claimed * 0.72)],
    ["First application / gig", Math.round(claimed * 0.48) + data.applications.length],
    ["First deal accepted", Math.round(claimed * 0.31)],
    ["First payment received", Math.round(claimed * 0.24) + data.deals.filter((d) => d.status === "paid").length],
    ["Subscribed (Pro)", Math.round(claimed * 0.09)],
  ];
  const max = rows[0]?.[1] ?? 1;
  return (
    <section aria-label="Pilot activation funnel" className={`${card} mt-4`}>
      <Head eyebrow="Demo" title="Activation funnel" sub="Demo numbers." />
      <div className="mt-4 space-y-2">
        {rows.map(([label, n], i) => (
          <div key={label} className="flex items-center gap-3">
            <span className="w-44 shrink-0 text-[13px] font-bold leading-tight sm:w-56">{label}</span>
            <span className="h-6 flex-1 overflow-hidden rounded-full bg-[var(--surface2)]">
              <span className="bar-animated block h-full rounded-full"
                style={{ width: `${Math.max(6, (n / max) * 100)}%`, background: "var(--accent)", opacity: 1 - i * 0.12, animationDelay: `${i * 80}ms` }} />
            </span>
            <span className="w-16 shrink-0 text-right text-sm font-extrabold">
              {n}{i > 0 && <span className="block text-xs font-semibold text-[var(--dim)]">{Math.round((n / max) * 100)}% of claims</span>}
            </span>
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs font-semibold text-[var(--dim)]">
        Reservations: {data.pilot.total} · Price test ₹99 vs ₹149.
      </p>
    </section>
  );
}

/* ---------- 13. Partner kit ---------- */
export function PartnerKit({ data, onNotice, onStudio }: {
  data: State; onNotice: (m: string) => void; onStudio: () => void;
}) {
  const founding = data.profile?.settings.foundingBadge;
  const invite = "Join Chamber of Creators: post/apply free, direct UPI 0%. chamberofcreators.in";
  return (
    <section aria-label="Partner kit" className={`${card} mt-4`}>
      <Head eyebrow="Partners" title="Partner kit" sub="Badge, poster, invite." />
      <div className="mt-4 grid gap-2.5 sm:grid-cols-3">
        <div className="rounded-2xl bg-[var(--surface2)] p-4 text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-extrabold"
            style={{ background: "var(--gold-soft)", color: "var(--gold)" }}>
            <Sparkles size={13} /> {founding ? "Founding member" : "Founding badge"}
          </span>
          <p className="mt-2 text-[13px] text-[var(--dim)]">Badge stays on card.</p>
        </div>
        <div className="rounded-2xl bg-[var(--surface2)] p-4">
          <p className="font-display font-bold">Co-branded QR poster</p>
          <p className="mt-1 text-[13px] text-[var(--dim)]">Counter poster with QR.</p>
          <button type="button" onClick={onStudio} className={`${btn} mt-2.5 border border-[var(--border)] bg-[var(--surface)]`}>
            Open poster
          </button>
        </div>
        <div className="rounded-2xl bg-[var(--surface2)] p-4">
          <p className="font-display font-bold">Association pitch</p>
          <p className="mt-1 text-[13px] text-[var(--dim)]">Invite shops free.</p>
          <button type="button" className={`${btn} cta-gradient mt-2.5`}
            onClick={async () => onNotice(await copyText(invite) ? "Invite copied." : "Couldn’t copy.")}>
            <Copy size={14} /> Copy invite
          </button>
        </div>
      </div>
    </section>
  );
}

/* ---------- 14. Kannada human support ---------- */
export function SupportChat({ onNotice, onDisputeHelp }: {
  onNotice: (m: string) => void; onDisputeHelp: () => void;
}) {
  const [msgs, setMsgs] = useState<{ from: "chamber" | "me"; text: string }[]>([
    { from: "chamber", text: "Namaskara 🙏 Kannada, Hindi or English? (Simulated support.)" },
  ]);
  const [draft, setDraft] = useState("");
  const reply = (text: string) => {
    setMsgs((m) => [...m, { from: "me", text }]);
    const lower = text.toLowerCase();
    const answer = /pay|payment|money|upi|ಹಣ/.test(lower)
      ? "Brand pays creator direct by UPI. 0% commission."
      : /safe|safety|meet|visit/.test(lower)
        ? "Meet at shop, open hours. Contact hidden until confirmation."
        : /dispute|no.?show|did not|problem/.test(lower)
          ? "Open a dispute from Deals. Support decision in 48 hours."
          : "Support hours 9am–8pm. (Simulated reply)";
    window.setTimeout(() => setMsgs((m) => [...m, { from: "chamber", text: answer }]), 450);
  };
  return (
    <section aria-label="Chat with Chamber support" className={`${card} mt-4`}>
      <Head eyebrow="Support" title="Chat with Chamber" sub="Kannada first · 9am–8pm · simulated." />
      <div className="mt-4 space-y-2" aria-live="polite">
        {msgs.map((m, i) => (
          <p key={i} className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${m.from === "me" ? "ml-auto rounded-br-md" : "rounded-bl-md"}`}
            style={m.from === "me"
              ? { background: "var(--accent)", color: "#fff" }
              : { background: "var(--surface2)" }}>
            {m.text}
          </p>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {["Payment hege sigutte?", "Is meeting the shop safe?", "I have a dispute"].map((q) => (
          <button key={q} type="button" onClick={() => reply(q)}
            className="rounded-full border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2 text-[13px] font-bold">
            {q}
          </button>
        ))}
        <button type="button" onClick={onDisputeHelp}
          className="rounded-full px-3.5 py-2 text-[13px] font-extrabold"
          style={{ background: "var(--gold-soft)", color: "var(--gold)" }}>
          Open dispute →
        </button>
      </div>
      <form className="mt-3 flex gap-2" onSubmit={(e) => {
        e.preventDefault();
        if (!draft.trim()) { onNotice("Write your question."); return; }
        reply(draft.trim()); setDraft("");
      }}>
        <label className="sr-only" htmlFor="support-input">Message Chamber support</label>
        <input id="support-input" value={draft} onChange={(e) => setDraft(e.target.value)}
          placeholder="Your question…" className={inputCls} />
        <button type="submit" className={`${btn} cta-gradient shrink-0`}>Send</button>
      </form>
    </section>
  );
}

/* ---------- 11. Pricing test note ---------- */
export function PricingTestNote() {
  return (
    <p className="mt-4 flex items-start gap-2 rounded-2xl px-3.5 py-3 text-[13px] font-semibold leading-relaxed"
      style={{ background: "var(--gold-soft)", color: "var(--gold)" }} role="note">
      <IndianRupee size={16} className="mt-0.5 shrink-0" />
      <span>
        Pilot: Pro Lite <strong>₹149/month</strong>. Testing ₹99 vs ₹149; shown price applies.
      </span>
    </p>
  );
}

export function PilotSection({ children }: { children: ReactNode }) {
  return <div className="mt-2">{children}</div>;
}
