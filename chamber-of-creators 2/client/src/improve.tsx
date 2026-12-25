import { useState } from "react";
import {
ArrowRight, BadgeCheck, Check, Copy, Download, Handshake, Lock,
MessageCircle, QrCode, TrendingUp, Users, Wallet,
} from "lucide-react";
import { inr, type State } from "./lib";
import { CategoryArt, PersonAvatar, Seal, Sparkline } from "./visuals";
import { IgStatusBadge, igStatusFor, isIgLinked } from "./instagram";
import type { Lang } from "./i18n";
import { STRINGS } from "./i18n";
import { drawQrToCanvas } from "./qr";

export async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; }
  catch {
    try {
      const ta = document.createElement("textarea");
      ta.value = text; document.body.appendChild(ta); ta.select();
      document.execCommand("copy"); ta.remove(); return true;
    } catch { return false; }
  }
}

/* ---------- 1. One next action + activation checklist ---------- */
export function NextAction({ role, data, signedIn, lang, onClaimPreview, onCompleteCard, onBriefs, onPostBrief, onDeals, onJoinBrand, onLinkInstagram }: {
  role: "CR" | "BR"; data: State; signedIn: boolean; lang: Lang;
  onClaimPreview: () => void; onCompleteCard: () => void; onBriefs: () => void;
  onPostBrief: () => void; onDeals: () => void; onJoinBrand: () => void;
  onLinkInstagram: () => void;
}) {
  const t = STRINGS[lang];
  const p = signedIn ? data.profile : null;
  const isBrand = (p?.role ?? role) === "BR";
  const hasHandle = !!p?.handle;
  const cardComplete = !!p && !!p.handle && p.tagline.trim().length > 8 && !!p.city && !!p.category;
  // Demo rows must not count as the guest's own progress.
  const firstDone = signedIn && (isBrand
    ? data.deals.length > 0 || data.shortlist.length > 0
    : data.applications.length > 0 || data.deals.length > 0);
  const igLinked = isIgLinked(p?.settings);
  const socialCraft = !p?.craft || p.craft === "Social / Reels";
  const proofDone = igLinked || (p?.portfolioSamples.length ?? 0) > 0;
  const igSkipped = !!p?.settings.igSkipped;
  const steps = isBrand
    ? [
        { done: signedIn, label: "Sign up" },
        { done: igLinked, label: "Link Instagram" },
        { done: cardComplete || signedIn, label: "Complete Brand Card" },
        { done: firstDone, label: "Post first gig" },
      ]
    : [
        { done: hasHandle, label: "Claim handle" },
        { done: proofDone, label: socialCraft ? "Link Instagram" : "Add samples" },
        { done: cardComplete, label: "Complete C-Card" },
        { done: firstDone, label: "Apply free" },
      ];
  const done = steps.filter((s) => s.done).length;
  const pct = Math.round((done / steps.length) * 100);
  let title: string, sub: string, cta: string, run: () => void;
  if (!signedIn && !isBrand) {
    title = "Preview your C-Card";
    sub = "See your card before sign-up.";
    cta = "Preview card"; run = onClaimPreview;
  } else if (!signedIn && isBrand) {
    title = "Sign up as a brand";
    sub = "Compare creators. Post free.";
    cta = "Sign up as brand"; run = onJoinBrand;
  } else if (!isBrand && !socialCraft && !proofDone && hasHandle) {
    title = "Add portfolio samples";
    sub = "Your work is your proof.";
    cta = "Add samples"; run = onCompleteCard;
  } else if (!igLinked && !igSkipped && (isBrand || hasHandle)) {
    title = "Link Instagram";
    sub = isBrand
      ? "Optional. Read-only. Disconnect anytime."
      : "Verified reach. Read-only. No password.";
    cta = "Link Instagram"; run = onLinkInstagram;
  } else if (!cardComplete) {
    title = isBrand ? "Complete your Brand Card" : "Complete your C-Card";
    sub = "Complete cards get replies.";
    cta = "Complete card"; run = onCompleteCard;
  } else if (!firstDone) {
    title = isBrand ? "Post your first gig" : "Apply to a gig";
    sub = isBrand
      ? "Budget and deadline. Applying is free."
      : "Your C-Card goes with each application.";
    cta = isBrand ? "Post gig" : "See gigs"; run = isBrand ? onPostBrief : onBriefs;
  } else {
    title = "Track your deals";
    sub = "Brief to payment, one place.";
    cta = "Open deals"; run = onDeals;
  }
  return (
    <section aria-label="Your next step" className="rise mt-6 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 max-w-xl">
          <p className="eyebrow">{t.yourNextStep} · {pct}% {t.setupDone}</p>
          <h2 className="mt-1 font-display text-2xl font-semibold leading-tight">{title}</h2>
          <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">{sub}</p>
        </div>
        <button type="button" onClick={run}
          className="cta-gradient inline-flex shrink-0 items-center gap-1.5 rounded-full px-5 py-3 text-sm font-extrabold">
          {cta} <ArrowRight size={16} />
        </button>
      </div>
      <div className="mt-4 h-2 overflow-hidden rounded-full bg-[var(--surface2)]" role="progressbar"
        aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Profile completeness">
        <div className="bar-animated h-full rounded-full" style={{ width: `${pct}%`, background: "var(--green)" }} />
      </div>
      <ol className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5">
        {steps.map((s, i) => (
          <li key={s.label} className="flex items-center gap-1.5 text-[13px] font-bold"
            style={{ color: s.done ? "var(--green)" : "var(--dim)" }}>
            <span className="flex h-5 w-5 items-center justify-center rounded-full text-xs"
              style={s.done ? { background: "var(--green)", color: "#fff" } : { background: "var(--surface2)" }}>
              {s.done ? <Check size={12} /> : i + 1}
            </span>{s.label}
          </li>
        ))}
      </ol>
    </section>
  );
}

/* ---------- 2. Brand entry path ---------- */
export function BrandPath({ lang, onFind, onJoinBrand, onDemoBrand }: {
  lang: Lang; onFind: () => void; onJoinBrand: () => void; onDemoBrand: () => void;
}) {
  const t = STRINGS[lang];
  const steps = [
    "Find creators", "Compare rates",
    "Send a gig", "Pay direct by UPI",
  ];
  return (
    <section aria-label="For brands" className="rise mt-6 rounded-3xl p-5 sm:p-6"
      style={{ background: "var(--text)", color: "var(--bg)" }}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-xl">
          <p className="eyebrow">{t.forBrands}</p>
          <h2 className="mt-1 font-display text-2xl font-semibold leading-tight sm:text-3xl">
            {t.brandHire}
          </h2>
          <p className="mt-2 text-sm leading-relaxed opacity-80">
            Verified creators. Rates upfront. No agency.
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <button type="button" onClick={onFind}
            className="cta-gradient inline-flex items-center justify-center gap-1.5 rounded-full px-5 py-3 text-sm font-extrabold">
            {t.brandHire} <ArrowRight size={16} />
          </button>
          <button type="button" onClick={onJoinBrand}
            className="rounded-full border px-5 py-2.5 text-sm font-extrabold"
            style={{ borderColor: "var(--border)", color: "var(--bg)" }}>
            Sign up as brand
          </button>
          <button type="button" onClick={onDemoBrand}
            className="text-sm font-bold underline underline-offset-4 opacity-90">
            See brand flow
          </button>
        </div>
      </div>
      <ol className="mt-5 grid gap-2 sm:grid-cols-4">
        {steps.map((s, i) => (
          <li key={s} className="rounded-2xl bg-white/10 px-3.5 py-3 text-[13px] font-bold leading-snug">
            <span className="font-mono2 block text-xs opacity-70">0{i + 1}</span>{s}
          </li>
        ))}
      </ol>
    </section>
  );
}

/* ---------- 4. Direct payment ---------- */
export function PaymentChoice({ amount }: { amount?: number }) {
  return (
    <div>
      <p className="text-sm font-extrabold">Payment</p>
      <div className="mt-2 rounded-2xl border p-3.5"
        style={{ borderColor: "var(--accent)", background: "var(--accent-soft)" }}>
        <span className="flex items-center gap-1.5 text-sm font-extrabold">
          <Wallet size={16} style={{ color: "var(--accent)" }} /> Direct UPI · 0%
          {amount ? <span className="ml-auto font-mono2">{inr(amount)}</span> : null}
        </span>
        <span className="mt-1 block text-[13px] leading-relaxed text-[var(--dim)]">
          Brand pays creator direct. Creator keeps 100%.
        </span>
      </div>
    </div>
  );
}

/* ---------- 6. Outcome stories (honest demo/pilot) ---------- */
const STORIES = [
  { creator: "Ananya Kulkarni", brand: "Café Aroma, Indiranagar", deal: "₹3,500 + meal for two",
    result: "18.4k reel views · Saturday breakfast queue by 9am", tag: "Food · Kannada",
    quote: "Clear brief. Direct UPI. No cut." },
  { creator: "Aarav Menon, designer", brand: "Café Aroma, Indiranagar", deal: "₹12,000 menu + logo refresh",
    result: "Source files handed over · new menu live in 5 days", tag: "Design · English",
    quote: "Portfolio and rates did the talking." },
  { creator: "Sana Iqbal, photographer", brand: "Spice Route Kitchen", deal: "₹15,000 product shoot",
    result: "40 edited photos · delivery-app menu updated same week", tag: "Photography · Hindi",
    quote: "Terms in writing. Zero confusion." },
];
export function OutcomeStories({ onTrust, data }: { onTrust: () => void; data?: State }) {
  return (
    <section data-spy="community" aria-label="Pilot outcome stories" className="mt-12">
      <p className="eyebrow">Proof</p>
      <h2 className="mt-1 font-display text-4xl font-extrabold leading-[1.02] sm:text-5xl">Finished deals, happy endings</h2>
      <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[var(--dim)]">
        Bengaluru demo stories — small deals, real smiles.
      </p>
      <div className="rail mt-5 sm:grid sm:grid-cols-3 sm:overflow-visible" aria-label="Finished deal stories — swipe on mobile">
        {STORIES.map((s, i) => (
          <article key={s.creator} className="card-lift rise w-[84vw] max-w-[340px] overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)] sm:w-auto sm:max-w-none"
            style={{ animationDelay: `${i * 70}ms` }}>
            <div className="relative">
              <CategoryArt category={s.tag.split(" ")[0] ?? "Food"} seed={s.creator} className="h-[86px] w-full" iconSize={40} />
              <span className="absolute bottom-3 left-3"><Seal label="Deal paid" tone="#fff" /></span>
              <span aria-hidden className="reel-progress"><span /></span>
            </div>
            <div className="p-4">
            <div className="flex items-center gap-2.5">
              <PersonAvatar name={s.creator} size={38} />
              <div className="min-w-0">
                <p className="flex min-w-0 items-center gap-1.5 text-sm font-extrabold">
                  <span className="min-w-0 truncate">{s.creator}</span>
                  {(() => { const st = igStatusFor(s.creator.split(",")[0] ?? "", data);
                    return <IgStatusBadge linked={st?.linked ?? false} handle={st?.handle} size={16} />; })()}
                </p>
                <p className="flex min-w-0 items-center gap-1.5 text-xs font-semibold text-[var(--dim)]">
                  <span className="min-w-0 truncate">× {s.brand}</span>
                  {(() => { const st = igStatusFor(s.brand.split(",")[0] ?? "", data)
                      ?? igStatusFor(data?.businesses.find((x) => s.brand.startsWith(x.name))?.name ?? "", data);
                    return <IgStatusBadge linked={st?.linked ?? false} handle={st?.handle} size={15} />; })()}
                </p>
              </div>
              <button type="button" onClick={onTrust} aria-label="What verified and Organic Score mean"
                className="ml-auto shrink-0"><BadgeCheck size={18} style={{ color: "var(--accent)" }} /></button>
            </div>
            <p className="mt-3 font-display text-lg font-semibold">{s.deal}</p>
            <p className="mt-1 flex items-start gap-1.5 text-[13px] font-semibold leading-relaxed" style={{ color: "var(--green)" }}>
              <TrendingUp size={15} className="mt-0.5 shrink-0" /> {s.result}
            </p>
            <blockquote className="mt-3 border-t border-[var(--border)] pt-3">
              <p className="serif-accent text-[17px] leading-snug">“{s.quote}”</p>
              <cite className="mt-1 block text-xs font-bold not-italic text-[var(--dim)]">
                — {s.creator.split(",")[0]} · {s.tag} · pilot/demo story
              </cite>
            </blockquote>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

/* ---------- 6b. Your Chamber record (retention moat) ---------- */
export function ChamberRecord({ data, signedIn }: { data: State; signedIn: boolean }) {
  const p = data.profile;
  const mine = p ? data.deals.filter((d) => d.creatorName === p.name || d.businessName === p.name) : [];
  const completed = mine.filter((d) => d.status === "paid");
  const ratings = completed.map((d) => (p?.role === "BR" ? d.brandRating : d.creatorRating)).filter((r): r is number => r != null);
  const avg = ratings.length ? (ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(1) : "—";
  const earned = completed.reduce((n, d) => n + d.amount, 0);
  // Score trend is illustrative until real deal history accrues; labelled as such.
  const trend = [62, 68, 71, 76, 82];
  return (
    <section aria-label="Your Chamber record" className="mt-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="eyebrow">Your Chamber record</p>
          <h2 className="mt-0.5 font-display text-lg font-bold">Your deal record</h2>
        </div>
        <span className="text-xs font-bold text-[var(--dim)]">
          {signedIn ? "Updated per deal" : "Login to start"}
        </span>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
        {([
          [String(completed.length), "deals completed"],
          [avg === "—" ? "—" : `${avg} ★`, "avg. rating"],
          [inr(earned), p?.role === "BR" ? "paid to creators" : "earned via Chamber"],
          [String(mine.length), "deals in tracker"],
        ] as [string, string][]).map(([v, l]) => (
          <div key={l} className="rounded-2xl bg-[var(--surface2)] px-2 py-3">
            <dd className="font-display text-lg font-extrabold">{v}</dd>
            <dt className="text-xs font-semibold text-[var(--dim)]">{l}</dt>
          </div>
        ))}
      </dl>
      <div className="mt-3 flex items-end justify-between gap-3">
        <p className="text-sm font-bold">Organic Score trend</p>
        <Sparkline points={trend} width={120} height={34} />
      </div>
      <div className="mt-2 flex items-end gap-1.5" aria-label="Organic Score trend, illustrative">
        {trend.map((v, i) => (
          <div key={i} className="flex-1">
            <div className="bar-rise rounded-t-md" style={{ height: `${v / 2}px`, background: i === trend.length - 1 ? "linear-gradient(180deg,#f0643a,var(--accent))" : "var(--border)", animationDelay: `${i * 90}ms` }} />
            <p className="mt-1 text-center text-xs font-bold text-[var(--dim)]">{v}</p>
          </div>
        ))}
      </div>
      <p className="mt-1.5 text-xs font-semibold text-[var(--dim)]">
        Illustrative trend.
      </p>
    </section>
  );
}

/* ---------- 8. Referral + shop poster ---------- */
export function ReferralCard({ name, handle, pilot, onNotice }: {
  name: string; handle: string | null; pilot: State["pilot"]; onNotice: (m: string) => void;
}) {
  const [sent, setSent] = useState<number>(() => {
    try { return Math.min(3, Number(localStorage.getItem("coc-invites") ?? 0) || 0); } catch { return 0; }
  });
  const invite = `Join Chamber of Creators — free, 0% commission: https://chamberofcreators.in${handle ? `/@${handle}` : ""}\nCreated with Chamber of Creators`;
  const copyInvite = async () => {
    const ok = await copyText(invite);
    if (ok) {
      const next = Math.min(3, sent + 1);
      setSent(next);
      try { localStorage.setItem("coc-invites", String(next)); } catch { /* private mode */ }
      onNotice(next >= 3
        ? "Invite copied. 3 sent."
        : `Invite copied (${next}/3).`);
    } else onNotice("Couldn’t copy.");
  };
  const downloadPoster = () => {
    const c = document.createElement("canvas"); c.width = 3600; c.height = 5400; // 12×18 in poster, 300 dpi
    const x = c.getContext("2d"); if (!x) return;
    x.scale(4, 4);
    x.fillStyle = "#fafafa"; x.fillRect(0, 0, 900, 1350);
    x.fillStyle = "#ea580c"; x.fillRect(0, 0, 900, 18);
    x.fillStyle = "#111111"; x.font = "bold 64px Georgia"; x.textAlign = "center";
    x.fillText("Creators welcome here", 450, 260);
    x.font = "36px sans-serif"; x.fillStyle = "#525252";
    x.fillText(name || "Your shop", 450, 345);
    x.fillText("is on Chamber of Creators", 450, 405);
    const link = handle ? `https://chamberofcreators.in/@${handle}` : "https://chamberofcreators.in";
    drawQrToCanvas(x, link, 255, 480, 390);
    x.font = "bold 34px monospace"; x.fillStyle = "#111111";
    x.fillText(handle ? `chamberofcreators.in/@${handle}` : "chamberofcreators.in", 450, 1025);
    x.font = "30px sans-serif"; x.fillStyle = "#525252";
    x.fillText("Scan to see our gigs and apply free", 450, 960);
    x.fillText("Free to apply · Keep 100% · 0% UPI", 450, 1095);
    x.fillStyle = "#ea580c"; x.font = "bold 34px sans-serif";
    x.fillText("Bengaluru pilot — sign up free", 450, 1190);
    x.font = "600 22px sans-serif"; x.fillStyle = "#525252";
    x.fillText("Created with Chamber of Creators · chamberofcreators.in", 450, 1295);
    const a = document.createElement("a");
    a.href = c.toDataURL("image/png"); a.download = "chamber-shop-poster.png";
    document.body.appendChild(a); a.click(); a.remove();
    onNotice("Poster downloaded · 12×18 in · 3600×5400.");
  };
  return (
    <section aria-label="Invite" className="mt-12 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
      <p className="eyebrow">Invite</p>
      <h2 className="mt-1 font-display text-2xl font-semibold leading-tight sm:text-3xl">
        Invite 3, get Pro
      </h2>
      <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[var(--dim)]">
        {pilot.total} reserved · {pilot.creators} creators · {pilot.brands} brands.
      </p>
      <div className="mt-4 flex items-center gap-2" aria-label={`Invites sent: ${sent} of 3`}>
        {[0, 1, 2].map((i) => (
          <span key={i} className="flex h-9 w-9 items-center justify-center rounded-full"
            style={i < sent ? { background: "var(--green)", color: "#fff" } : { background: "var(--surface2)", color: "var(--dim)" }}>
            {i < sent ? <Check size={16} /> : <Users size={16} />}
          </span>
        ))}
        <span className="text-sm font-extrabold">{sent}/3 invites</span>
      </div>
      <p className="mt-3 rounded-2xl bg-[var(--surface2)] p-3.5 text-[13px] leading-relaxed text-[var(--dim)]">{invite}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={copyInvite}
          className="cta-gradient inline-flex items-center gap-1.5 rounded-full px-5 py-3 text-sm font-extrabold">
          <MessageCircle size={16} /> Copy invite
        </button>
        <button type="button" onClick={downloadPoster}
          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-5 py-3 text-sm font-extrabold">
          <QrCode size={16} /> <Download size={15} /> Shop QR poster · 12×18 in
        </button>
        <button type="button" onClick={async () => onNotice(await copyText(`chamberofcreators.in/@${handle ?? "yourhandle"}`) ? "Link copied." : "Couldn’t copy.")}
          className="inline-flex items-center gap-1.5 rounded-full px-3 py-3 text-sm font-bold underline underline-offset-4">
          <Copy size={15} /> Copy my link
        </button>
      </div>
      <p className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-[var(--dim)]">
        <Handshake size={14} /> 12×18 in poster for your counter.
        <Lock size={12} /> No numbers shared.
      </p>
    </section>
  );
}
