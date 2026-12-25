import { useEffect, useRef, useState } from "react";
import {
BadgeCheck, BarChart3, Check, Eye, Instagram, Lock, MapPin, RefreshCw,
ShieldCheck, Sparkles, TrendingUp, Unlink, Users, X,
} from "lucide-react";
import { compact, type AccountSettings, type State } from "./lib";
import { Confetti, PersonAvatar, ScoreRing, Seal, hashOf } from "./visuals";
import { PendingDot, SuccessCheck } from "./ui";
import { useScrollLock } from "./modals";

/* Instagram linking — an explicit activation step, not a buried setting.
   Simulated Meta OAuth in this prototype; the real pilot uses the Meta API
   with read-only insights permission. Insights shown after linking are
   deterministic demo numbers derived from the chosen handle. */

export type IgInsights = {
  handle: string; followers: number; reach7d: number; engagement: number;
  audienceCity: string; audienceCityPct: number; audienceLangPct: number; score: number;
};

export function deriveInsights(handle: string, city: string): IgInsights {
  const h = hashOf(handle.toLowerCase());
  const followers = 4200 + (h % 38000);
  const reach7d = Math.round(followers * (0.9 + (h % 140) / 100));
  const engagement = Math.round((3.2 + (h % 58) / 10) * 10) / 10;
  const audienceCityPct = 38 + (h % 34);
  const audienceLangPct = 52 + (h % 36);
  const score = Math.min(96, Math.round(
    52 + engagement * 3.4 + audienceCityPct * 0.22 + audienceLangPct * 0.12));
  return {
    handle, followers, reach7d, engagement,
    audienceCity: city || "Bengaluru", audienceCityPct, audienceLangPct, score,
  };
}

export function igPatch(ins: IgInsights): Partial<AccountSettings> {
  return {
    instagramConnected: true, igSkipped: false,
    igHandle: ins.handle, igFollowers: ins.followers, igReach7d: ins.reach7d,
    igEngagement: ins.engagement, igAudienceCity: ins.audienceCity,
    igAudienceCityPct: ins.audienceCityPct, igAudienceLangPct: ins.audienceLangPct,
    igScore: ins.score, igSyncedAt: new Date().toISOString(),
  };
}

export const igUnlinkPatch: Partial<AccountSettings> = {
  instagramConnected: false, igHandle: "", igFollowers: 0, igReach7d: 0,
  igEngagement: 0, igAudienceCity: "", igAudienceCityPct: 0,
  igAudienceLangPct: 0, igScore: 0, igSyncedAt: "",
};

export function isIgLinked(s: AccountSettings | undefined): boolean {
  return !!s?.instagramConnected && !!s.igHandle;
}

/* Single source of truth for a name's Instagram status. The signed-in
   profile wins over demo creator/brand rows with the same name, so
   linking updates cards, gigs, deals, chat and posts immediately. */
export function igStatusFor(
  name: string, data: State | null | undefined,
): { linked: boolean; handle?: string } | undefined {
  if (!data || !name) return undefined;
  const p = data.profile;
  if (p && p.name === name) {
    return { linked: isIgLinked(p.settings), handle: p.settings.igHandle || undefined };
  }
  const c = data.creators.find((x) => x.name === name);
  if (c) return { linked: c.verifiedKind === "instagram", handle: c.handle };
  const b = data.businesses.find((x) => x.name === name);
  if (b) return { linked: b.igLinked };
  return undefined;
}

/* Instagram status beside names (not in Community): linked = Instagram
   badge; not linked = neutral portfolio-verified badge, never a warning. */
export function IgStatusBadge({ linked, handle, size = 20 }: {
  linked: boolean; handle?: string; size?: number;
}) {
  const clean = (handle ?? "").replace(/^@/, "").trim();
  const box = { width: size, height: size };
  return linked ? (
    <a href={clean ? `https://www.instagram.com/${clean}/` : undefined}
      target="_blank" rel="noopener noreferrer"
      title={`Instagram linked${clean ? ` — @${clean}` : ""}`}
      aria-label={`Instagram linked${clean ? `, open @${clean} on Instagram` : ""}`}
      onClick={(e) => e.stopPropagation()}
      className="inline-flex shrink-0 items-center justify-center rounded-full text-white"
      style={{ ...box, background: "linear-gradient(135deg,#171717,#ea580c 55%,#fb923c)" }}>
      <Instagram size={Math.round(size * 0.58)} aria-hidden />
    </a>
  ) : (
    <span role="img" title="Portfolio-verified · Instagram not linked"
      aria-label="Portfolio-verified, Instagram not linked"
      className="inline-flex shrink-0 items-center justify-center rounded-full"
      style={{ ...box, background: "var(--surface2)", color: "var(--dim)", border: "1px solid var(--border)" }}>
      <BadgeCheck size={Math.round(size * 0.62)} aria-hidden />
    </span>
  );
}

export function IgBadge({ handle }: { handle?: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-extrabold text-white"
      style={{ background: "linear-gradient(120deg,#171717,#ea580c 55%,#fb923c)" }}
      title={handle ? `Instagram @${handle} linked — insights verified` : "Instagram insights verified"}>
      <Instagram size={11} /> IG verified
    </span>
  );
}

function AudienceBars({ ins, language }: { ins: IgInsights; language: string }) {
  const rows: [string, number][] = [
    [`Audience in ${ins.audienceCity}`, ins.audienceCityPct],
    [`Audience speaking ${language}`, ins.audienceLangPct],
  ];
  return (
    <div className="grid gap-2.5">
      {rows.map(([label, pct], i) => (
        <div key={label}>
          <div className="flex items-center justify-between text-[13px] font-bold">
            <span>{label}</span><span className="tnum">{pct}%</span>
          </div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-[var(--surface2)]" role="progressbar"
            aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
            <div className="bar-animated h-full rounded-full"
              style={{ width: `${pct}%`, background: "linear-gradient(90deg,#171717,#ea580c,#fb923c)", animationDelay: `${i * 140}ms` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

type Step = "explain" | "picker" | "consent" | "syncing" | "done";

export function InstagramLinkSheet({ name, role, city, language, defaultHandle, onClose, onLinked, onSkip }: {
  name: string; role: "CR" | "BR"; city: string; language: string;
  defaultHandle: string;
  onClose: () => void;
  onLinked: (patch: Partial<AccountSettings>, ins: IgInsights) => void;
  onSkip?: () => void;
}) {
  useScrollLock();
  const isBrand = role === "BR";
  const [step, setStep] = useState<Step>("explain");
  const [handle, setHandle] = useState(defaultHandle.replace(/^@/, ""));
  const clean = handle.trim().toLowerCase().replace(/^@/, "");
  const valid = /^[a-z0-9._]{2,30}$/.test(clean);
  const ins = deriveInsights(clean || "yourhandle", city);

  const linkedRef = useRef(false);
  useEffect(() => {
    if (step !== "syncing") return;
    const t = window.setTimeout(() => {
      /* Save the moment linking succeeds — closing this sheet any way
         (Done, X, backdrop) must never lose the linked state. */
      if (!linkedRef.current) { linkedRef.current = true; onLinked(igPatch(ins), ins); }
      setStep("done");
    }, 1600);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  const reads: [typeof Eye, string, string][] = [
    [BarChart3, "Reach & engagement", "Unlocks your Organic Score."],
    [MapPin, "Audience city & language", "Where your audience is."],
    [Users, "Follower count", "Shown with verified reach."],
  ];

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center" role="dialog"
      aria-modal="true" aria-label="Link your Instagram">
      <button type="button" aria-label="Close Instagram linking" onClick={onClose}
        className="backdrop-enter absolute inset-0 bg-[#111111]/60 backdrop-blur-md" />
      <div className="sheet-enter relative max-h-[92dvh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-t-[2rem] border border-[var(--border)] bg-[var(--bg)] p-5 pb-safe sm:rounded-[2rem]">
        <div className="sheet-handle" aria-hidden />
        <button type="button" onClick={onClose} aria-label="Close"
          className="absolute right-4 top-4 flex h-11 w-11 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)]">
          <X size={18} />
        </button>

        {step === "explain" && (
          <div className="view-enter">
            <span className="flex h-14 w-14 items-center justify-center rounded-[18px] text-white shadow-lg"
              style={{ background: "linear-gradient(135deg,#171717,#ea580c 55%,#fb923c)" }}>
              <Instagram size={28} />
            </span>
            <p className="eyebrow mt-4">Step 2</p>
            <h2 className="mt-1 font-display text-4xl font-extrabold leading-[1.02] sm:text-5xl">
              Link Instagram
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">
              {isBrand
                ? "Prove your shop is real."
                : "Prove reach. Unlock your score."}
            </p>
            <div className="mt-4 grid gap-2.5">
              {reads.map(([Icon, title, body]) => (
                <div key={title} className="premium-surface flex gap-3 rounded-2xl p-3.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                    style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
                    <Icon size={19} />
                  </span>
                  <div>
                    <p className="text-sm font-extrabold">{title}</p>
                    <p className="text-[13px] leading-relaxed text-[var(--dim)]">{body}</p>
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-4 flex items-start gap-2 rounded-2xl px-4 py-3 text-[13px] font-semibold leading-relaxed"
              style={{ background: "var(--green-soft)" }}>
              <Lock size={16} className="mt-0.5 shrink-0" style={{ color: "var(--green)" }} />
              Read-only. We never ask for your Instagram password. Disconnect anytime. Simulated here.
            </p>
            <button type="button" onClick={() => setStep("picker")}
              className="mt-4 w-full rounded-full px-5 py-3.5 text-base font-extrabold text-white shadow-lg"
              style={{ background: "linear-gradient(120deg,#171717,#ea580c 55%,#fb923c)" }}>
              <span className="inline-flex items-center gap-2"><Instagram size={18} /> Continue with Instagram</span>
            </button>
            {onSkip && (
              <button type="button" onClick={onSkip}
                className="mt-1 w-full py-3 text-sm font-bold text-[var(--dim)] underline underline-offset-4">
                Skip for now
              </button>
            )}
          </div>
        )}

        {step === "picker" && (
          <div className="view-enter">
            <p className="eyebrow">Demo</p>
            <h2 className="mt-1 font-display text-2xl font-semibold">Which Instagram is yours?</h2>
            <p className="mt-1.5 text-sm text-[var(--dim)]">
              Confirm your handle. We never see your password.
            </p>
            <div className="premium-surface mt-4 flex items-center gap-3 rounded-2xl p-3.5">
              <PersonAvatar name={name || "Your Name"} size={46} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-extrabold">{name || "Your Name"}</p>
                <p className="text-xs font-semibold text-[var(--dim)]">{isBrand ? "Shop / brand account" : "Creator account"} · {city}</p>
              </div>
              <BadgeCheck size={20} style={{ color: "var(--accent)" }} />
            </div>
            <label className="mt-4 block">
              <span className="text-xs font-extrabold text-[var(--dim)]">Instagram handle</span>
              <span className="mt-1 flex items-center gap-1 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4">
                <span className="font-bold text-[var(--dim)]">@</span>
                <input aria-label="Your Instagram handle" value={handle} autoFocus
                  onChange={(e) => setHandle(e.target.value.replace(/[^a-zA-Z0-9._]/g, "").toLowerCase())}
                  placeholder="yourhandle"
                  className="font-mono2 min-w-0 flex-1 bg-transparent py-3.5 text-sm font-bold outline-none" />
              </span>
            </label>
            {!valid && handle && (
              <p role="alert" className="mt-2 text-sm font-semibold" style={{ color: "var(--rose)" }}>
                Handles use 2–30 letters, numbers, dots or underscores.
              </p>
            )}
            <button type="button" disabled={!valid} onClick={() => setStep("consent")}
              className="cta-gradient mt-4 w-full rounded-full px-5 py-3.5 text-base font-extrabold disabled:opacity-50">
              Continue →
            </button>
            <button type="button" onClick={() => setStep("explain")}
              className="mt-1 w-full py-3 text-sm font-bold text-[var(--dim)] underline underline-offset-4">
              Back
            </button>
          </div>
        )}

        {step === "consent" && (
          <div className="view-enter">
            <p className="eyebrow">Permissions · demo</p>
            <h2 className="mt-1 font-display text-2xl font-semibold">Allow insights?</h2>
            <div className="premium-surface mt-4 rounded-2xl p-4">
              <p className="flex items-center gap-2 text-sm font-extrabold">
                <Instagram size={17} style={{ color: "#ea580c" }} /> @{clean}
              </p>
              <ul className="mt-3 grid gap-2 text-sm font-semibold">
                {["Read insights",
                  "Read profile basics"].map((x) => (
                  <li key={x} className="flex gap-2">
                    <Check size={17} className="mt-0.5 shrink-0" style={{ color: "var(--green)" }} /> {x}
                  </li>
                ))}
                {["Post or message",
                  "See password or messages"].map((x) => (
                  <li key={x} className="flex gap-2 text-[var(--dim)]">
                    <X size={17} className="mt-0.5 shrink-0" style={{ color: "var(--rose)" }} /> Never: {x.toLowerCase()}
                  </li>
                ))}
              </ul>
            </div>
            <p className="mt-3 text-[13px] leading-relaxed text-[var(--dim)]">
              Revoke anytime. Simulated consent.
            </p>
            <button type="button" onClick={() => setStep("syncing")}
              className="mt-4 w-full rounded-full px-5 py-3.5 text-base font-extrabold text-white shadow-lg"
              style={{ background: "linear-gradient(120deg,#171717,#ea580c 55%,#fb923c)" }}>
              Allow &amp; link @{clean}
            </button>
            <button type="button" onClick={() => setStep("picker")}
              className="mt-1 w-full py-3 text-sm font-bold text-[var(--dim)] underline underline-offset-4">
              Not now
            </button>
          </div>
        )}

        {step === "syncing" && (
          <div className="view-enter py-10 text-center" role="status" aria-label="Syncing your Instagram insights">
            <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-[20px] text-white shadow-lg"
              style={{ background: "linear-gradient(135deg,#171717,#ea580c 55%,#fb923c)" }}>
              <RefreshCw size={28} className="animate-spin" />
            </span>
            <h2 className="mt-4 font-display text-2xl font-semibold">Reading your insights…</h2>
            <p className="mt-1 text-sm text-[var(--dim)]">
              Calculating your score…
            </p>
            <div className="mx-auto mt-6 grid max-w-xs gap-2">
              <div className="skeleton h-4 rounded-full" />
              <div className="skeleton h-4 w-4/5 rounded-full" />
              <div className="skeleton h-4 w-3/5 rounded-full" />
            </div>
          </div>
        )}

        {step === "done" && (
          <div className="view-enter relative">
            <Confetti pieces={26} />
            <SuccessCheck size={64} />
            <h2 className="mt-3 text-center font-display text-4xl font-extrabold">Instagram linked</h2>
            <p className="mt-1 text-center text-sm font-semibold text-[var(--dim)]">
              <span className="font-mono2 font-extrabold" style={{ color: "#ea580c" }}>@{ins.handle}</span>
              {" "}· verified (simulated)
            </p>
            <div className="premium-surface mt-5 flex items-center gap-4 rounded-3xl p-4">
              <ScoreRing score={ins.score} size={92} />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2">
                  <span className="font-display text-lg font-bold">Score unlocked</span>
                  <Seal label="Verified" tone="var(--green)" />
                </p>
                <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">
                  Verified audience, on your card.
                </p>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              {([
                [compact(ins.followers), "followers"],
                [compact(ins.reach7d), "reach · 7 days"],
                [`${ins.engagement}%`, "engagement"],
              ] as [string, string][]).map(([v, l]) => (
                <div key={l} className="rounded-2xl bg-[var(--surface2)] px-2 py-3">
                  <p className="font-display text-lg font-extrabold">{v}</p>
                  <p className="text-xs font-semibold text-[var(--dim)]">{l}</p>
                </div>
              ))}
            </div>
            <div className="premium-surface mt-3 rounded-3xl p-4">
              <AudienceBars ins={ins} language={language} />
            </div>
            <button type="button" onClick={onClose}
              className="cta-gradient mt-5 w-full rounded-full px-5 py-3.5 text-base font-extrabold">
              Done
            </button>
            <p className="mt-2 text-center text-xs font-semibold text-[var(--dim)]">
              Demo insights. Disconnect anytime.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

/** Profile / next-step card: linked status with sync + disconnect, or the prompt. */
export function InstagramStepCard({ settings, role, signedIn, onLink, onUpdate, onNotice }: {
  settings: AccountSettings | undefined; role: "CR" | "BR"; signedIn: boolean;
  onLink: () => void;
  onUpdate: (patch: Partial<AccountSettings>) => void;
  onNotice: (m: string) => void;
}) {
  const linked = isIgLinked(settings);
  const isBrand = role === "BR";
  if (!linked) {
    return (
      <section aria-label="Link your Instagram"
        className="rise relative mt-4 overflow-hidden rounded-3xl p-5 text-white shadow-lg"
        style={{ background: "linear-gradient(125deg,#4a1d6b,#9a3412 52%,#ea580c 115%)" }}>
        <span aria-hidden className="absolute -right-8 -top-10 opacity-20"><Instagram size={150} strokeWidth={1} /></span>
        <p className="relative text-xs font-extrabold uppercase tracking-[0.16em] text-white/85">
          Step 2 · Link Instagram
        </p>
        <h2 className="relative mt-1 flex items-center gap-2 font-display text-2xl font-semibold leading-tight">
          Link Instagram
          {!settings?.igSkipped && (
            <span className="rounded-full border-2 border-white/90 leading-none">
              <PendingDot label="Link Instagram — pending" />
            </span>
          )}
        </h2>
        <p className="relative mt-1.5 max-w-lg text-sm leading-relaxed text-white/90">
          {isBrand
            ? "Optional. Read-only."
            : "Verified reach. Read-only. We never ask for your Instagram password."}
        </p>
        <div className="relative mt-4 flex flex-wrap gap-2">
          <button type="button" disabled={!signedIn} onClick={onLink}
            className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-extrabold text-[#9a3412] shadow disabled:opacity-60">
            <Instagram size={17} /> Link Instagram
          </button>
          {signedIn && !settings?.igSkipped && (
            <button type="button"
              onClick={() => { onUpdate({ igSkipped: true }); onNotice("Skipped."); }}
              className="rounded-full border border-white/50 px-4 py-3 text-sm font-bold text-white">
              Skip for now
            </button>
          )}
        </div>
        {!signedIn && <p className="relative mt-2 text-xs font-semibold text-white/85">Sign up first.</p>}
      </section>
    );
  }
  const s = settings!;
  const synced = s.igSyncedAt ? new Date(s.igSyncedAt) : null;
  return (
    <section aria-label="Instagram linked" className="premium-surface rise mt-4 rounded-3xl p-5">
      <div className="flex flex-wrap items-start gap-4">
        <ScoreRing score={s.igScore} size={84} />
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2">
            <span className="font-display text-xl font-bold">Instagram linked</span>
            <IgBadge handle={s.igHandle} />
          </p>
          <p className="font-mono2 mt-0.5 text-sm font-extrabold" style={{ color: "#ea580c" }}>@{s.igHandle}</p>
          <p className="mt-1 text-sm text-[var(--dim)]">
            {compact(s.igFollowers)} followers · {compact(s.igReach7d)} reach (7d) · {s.igEngagement}% engagement ·
            {" "}{s.igAudienceCityPct}% audience in {s.igAudienceCity}
          </p>
          <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-bold text-[var(--dim)]">
            <ShieldCheck size={13} style={{ color: "var(--green)" }} />
            Last synced {synced ? synced.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "—"} (simulated)
          </p>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button"
          onClick={() => {
            const ins = deriveInsights(s.igHandle, s.igAudienceCity);
            onUpdate(igPatch(ins));
            onNotice(`Synced. Score ${ins.score}.`);
          }}
          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-sm font-extrabold">
          <RefreshCw size={15} /> Sync insights
        </button>
        <button type="button" onClick={onLink}
          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-sm font-extrabold">
          <Instagram size={15} /> Relink account
        </button>
        <button type="button"
          onClick={() => { onUpdate(igUnlinkPatch); onNotice("Instagram disconnected."); }}
          className="inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 text-sm font-extrabold"
          style={{ background: "var(--surface2)", color: "var(--rose)" }}>
          <Unlink size={15} /> Disconnect
        </button>
      </div>
      <p className="mt-3 flex items-start gap-1.5 text-xs font-semibold leading-relaxed text-[var(--dim)]">
        <Sparkles size={13} className="mt-0.5 shrink-0" style={{ color: "var(--gold)" }} />
        <span className="inline-flex items-center gap-1"><TrendingUp size={13} /></span>
        Read-only. Revoke anytime. Simulated.
      </p>
    </section>
  );
}
