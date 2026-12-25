import { useEffect, useState, type FormEvent } from "react";
import {
BadgeCheck, Check, ChevronLeft, ChevronRight, Copy, Instagram, Play, ShieldCheck,
PartyPopper, Sparkles, Store, TrendingUp, Video, Wallet, X,
} from "lucide-react";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { Field, Select, Sheet } from "./modals";
import { STATES, citiesForState } from "./lib";
import type { Strings } from "./i18n";
import { copyText } from "./tools";

const FIELDS = actionFields<typeof Actions>();
const inputCls = "w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm text-[var(--text)]";

/* ================= Trust explainer ================= */
export function TrustSheet({ t, onClose }: { t: Strings; onClose: () => void }) {
  return (
    <Sheet title={t.trustTitle} onClose={onClose}>
      <div className="space-y-3 pb-2">
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <h3 className="font-display font-bold">What symbols mean</h3>
          <ul className="mt-2.5 space-y-2 text-sm font-semibold text-[var(--dim)]">
            <li className="flex items-center gap-2.5">
              <span role="img" tabIndex={0} title="Featured member" aria-label="Featured member"
                className="inline-flex h-6 w-6 shrink-0 cursor-help items-center justify-center rounded-full bg-[var(--surface2)]"><Sparkles size={12} aria-hidden /></span>
              Featured member
            </li>
            <li className="flex items-center gap-2.5">
              <span role="img" tabIndex={0} title="Instagram linked" aria-label="Instagram linked"
                className="inline-flex h-6 w-6 shrink-0 cursor-help items-center justify-center rounded-full bg-[var(--surface2)]"><Instagram size={12} aria-hidden /></span>
              Instagram linked
            </li>
            <li className="flex items-center gap-2.5">
              <span role="img" tabIndex={0} title="Profile completed" aria-label="Profile completed"
                className="inline-flex h-6 w-6 shrink-0 cursor-help items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface2)]"><BadgeCheck size={13} aria-hidden /></span>
              Profile completed
            </li>
          </ul>
        </section>

        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <h3 className="flex items-center gap-2 font-display font-bold">
            <BadgeCheck size={19} style={{ color: "var(--accent)" }} /> Verified badge
          </h3>
          <ul className="mt-2 space-y-1.5 text-sm leading-relaxed text-[var(--dim)]">
            <li>✓ Phone verified once by SMS at sign-up</li>
            <li>✓ Email verification link (free)</li>
            <li>✓ Instagram insights or portfolio proof</li>
            <li>✓ Chamber ID issued</li>
          </ul>
          <p className="mt-2 text-xs text-[var(--dim)]">Simulated in prototype.</p>
        </section>

        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <h3 className="flex items-center gap-2 font-display font-bold">
            <TrendingUp size={19} style={{ color: "var(--gold)" }} /> {t.howScore}
          </h3>
          <p className="mt-1.5 text-sm leading-relaxed text-[var(--dim)]">
            Organic Score (0–100): verified reach + engagement + completed work. Never for sale.
          </p>
          <div className="mt-3 space-y-2.5">
            {([
              ["Engagement quality", 40],
              ["Consistent reach", 30],
              ["Verification + profile", 30],
            ] as [string, number][]).map(([label, pts]) => (
              <div key={label}>
                <p className="flex justify-between gap-2 text-sm">
                  <span>{label}</span>
                  <span className="font-mono2 shrink-0 font-bold">{pts} pts</span>
                </p>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-[var(--surface2)]">
                  <div className="bar-animated h-full rounded-full"
                    style={{ width: `${pts * 2.2}%`, background: "linear-gradient(90deg, var(--accent), var(--gold))" }} />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <h3 className="flex items-center gap-2 font-display font-bold">
            <Wallet size={19} style={{ color: "var(--green)" }} /> Direct payment
          </h3>
          <p className="mt-1.5 text-sm leading-relaxed text-[var(--dim)]">
            Brand pays creator <strong className="text-[var(--text)]">direct by UPI, 0% commission</strong>.
            First deal? Agree a 50% advance in the deal sheet.
          </p>
          <ol className="mt-3 grid grid-cols-3 gap-1.5 text-center text-xs font-bold">
            {["1 · Agree", "2 · Deliver", "3 · Pay direct"].map((s) => (
              <li key={s} className="rounded-lg px-1 py-2" style={{ background: "var(--green-soft)", color: "var(--green)" }}>{s}</li>
            ))}
          </ol>
        </section>

        <section className="rounded-2xl p-4" style={{ background: "var(--accent-soft)" }}>
          <h3 className="flex items-center gap-2 font-display font-bold" style={{ color: "var(--accent)" }}>
            <ShieldCheck size={19} /> Demo note
          </h3>
          <p className="mt-1.5 text-sm leading-relaxed text-[var(--text)]">
            Demo data. SMS, insights and payments simulated. Login uses email/phone + password — no OTP login.
          </p>
        </section>
      </div>
    </Sheet>
  );
}

/* ================= Reserve a pilot spot ================= */
export type PilotCounts = { total: number; creators: number; brands: number };
export type PilotDraft = { name: string; phone: string; role: "CR" | "BR"; city: string };

export function PilotReserve({ t, pilot, initialRole, onSubmit, saving, id = "pilot-reserve" }: {
  t: Strings;
  pilot: PilotCounts & { byCity?: { city: string; count: number }[] };
  initialRole: "CR" | "BR";
  onSubmit: (d: PilotDraft) => Promise<{ updated: boolean; total: number; creators: number; brands: number }>;
  saving: boolean;
  id?: string;
}) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<"CR" | "BR">(initialRole);
  const [state, setState] = useState("Karnataka");
  const [city, setCity] = useState("Bengaluru");
  const [error, setError] = useState("");
  const [done, setDone] = useState<{ updated: boolean; total: number; creators: number; brands: number } | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => { setRole(initialRole); }, [initialRole]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const digits = phone.replace(/\D/g, "");
    if (name.trim().length < 2) { setError("Enter your name."); return; }
    if (digits.length < 10 || digits.length > 13) {
      setError("Enter 10-digit WhatsApp number.");
      return;
    }
    setError("");
    try {
      const res = await onSubmit({ name: name.trim(), phone: phone.trim(), role, city: `${city}, ${state}` });
      setDone(res);
    } catch {
      setError("Couldn’t reserve. Try again.");
    }
  };

  const counts = done ?? pilot;
  return (
    <section id={id} className="scroll-mt-32 overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)]"
      aria-label={t.reserveTitle}>
      <div className="grid lg:grid-cols-[1fr_1.15fr]">
        <div className="p-5 sm:p-7" style={{ background: "var(--accent-soft)" }}>
          <p className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface)] px-3 py-1 text-xs font-extrabold"
            style={{ color: "var(--accent)" }}>
            <Sparkles size={13} /> Bengaluru pilot · Indiranagar + Koramangala
          </p>
          <h2 className="mt-3 font-display text-2xl font-extrabold leading-tight sm:text-3xl">{t.reserveTitle}</h2>
          <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">{t.reserveSub}</p>
          {counts.total > 0 ? (
          <div className="mt-5 flex flex-wrap gap-2" role="status" aria-label={`${counts.total} ${t.spotsReserved}`}>
            <span className="rounded-2xl bg-[var(--surface)] px-4 py-3 shadow-sm">
              <span className="block font-display text-2xl font-extrabold">{counts.total}</span>
              <span className="text-xs font-semibold text-[var(--dim)]">{t.spotsReserved}</span>
            </span>
            <span className="rounded-2xl bg-[var(--surface)] px-4 py-3 shadow-sm">
              <span className="block font-display text-2xl font-extrabold">{counts.creators}</span>
              <span className="text-xs font-semibold text-[var(--dim)]">{t.creatorsWord}</span>
            </span>
            <span className="rounded-2xl bg-[var(--surface)] px-4 py-3 shadow-sm">
              <span className="block font-display text-2xl font-extrabold">{counts.brands}</span>
              <span className="text-xs font-semibold text-[var(--dim)]">{t.brandsWord}</span>
            </span>
          </div>
          ) : (
            <p className="mt-5 text-sm font-bold" style={{ color: "var(--accent)" }}>{t.beFirst} — {t.freeApplyBadge}.</p>
          )}
          {counts.total > 0 && !!pilot.byCity?.length && (
            <p className="mt-3 text-xs font-semibold text-[var(--dim)]">
              {pilot.byCity.map((c) => `${c.city} ${c.count}`).join(" · ")}
            </p>
          )}
        </div>

        <div className="p-5 sm:p-7">
          {done ? (
            <div className="rise relative py-2 text-center" role="status">
              <span className="pop mx-auto flex h-16 w-16 items-center justify-center rounded-full"
                style={{ background: "var(--green-soft)", color: "var(--green)" }}>
                <Check size={32} />
              </span>
              <h3 className="mt-3 font-display text-xl font-extrabold">
                {done.updated ? "Spot updated" : "Spot reserved"} <PartyPopper size={18} className="inline" style={{ color: "var(--gold)" }} />
              </h3>
              <p className="mx-auto mt-1.5 max-w-sm text-sm leading-relaxed text-[var(--dim)]">
                {name.split(" ")[0]} · {city} · spot #{done.total}. We’ll WhatsApp {phone}.
              </p>
              <div className="mx-auto mt-4 grid max-w-sm gap-2">
                <button type="button"
                  onClick={async () => {
                    const msg = `Reserved my free Chamber pilot spot. Creators + brands, direct. Join me.`;
                    setCopied(await copyText(msg));
                  }}
                  className="inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold"
                  style={{ background: "var(--accent)", color: "var(--on-accent)" }}>
                  <Copy size={15} /> {copied ? "Copied ✓" : "Copy invite"}
                </button>
                <button type="button" onClick={() => setDone(null)}
                  className="rounded-xl border border-[var(--border)] px-4 py-2.5 text-sm font-bold">
                  Update spot
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={submit} className="grid grid-cols-2 gap-3" noValidate>
              <div className="col-span-2 grid grid-cols-2 gap-2" role="group" aria-label={t.iAm}>
                {(["CR", "BR"] as const).map((r) => (
                  <button key={r} type="button" aria-pressed={role === r} onClick={() => setRole(r)}
                    className="rounded-xl border px-3 py-3 text-sm font-extrabold"
                    style={role === r
                      ? { background: "var(--accent-soft)", color: "var(--accent)", borderColor: "var(--accent)" }
                      : { borderColor: "var(--border)", color: "var(--dim)" }}>
                    {r === "CR" ? <><Video size={15} className="mr-1 inline" />{t.creator}</> : <><Store size={15} className="mr-1 inline" />{t.brand}</>}
                  </button>
                ))}
              </div>
              <div className="col-span-2 sm:col-span-1">
                <Field label={t.yourName}>
                  <input {...FIELDS.reservePilotSpot.name} aria-label={t.yourName} className={inputCls}
                    value={name} onChange={(e) => setName(e.target.value)}
                    placeholder={role === "CR" ? "e.g. Ananya Kulkarni" : "e.g. Café Aroma"} autoComplete="name" />
                </Field>
              </div>
              <div className="col-span-2 sm:col-span-1">
                <Field label={t.whatsapp}>
                  <input {...FIELDS.reservePilotSpot.phone} aria-label={t.whatsapp} type="tel" inputMode="tel"
                    className={inputCls} value={phone} onChange={(e) => setPhone(e.target.value)}
                    placeholder="98765 43210" autoComplete="tel" />
                </Field>
              </div>
              <div className="col-span-2 sm:col-span-1">
                <Select label={t.state} value={state} options={STATES}
                  onChange={(st) => { setState(st); setCity(citiesForState(st)[0] ?? ""); }} />
                <Select label={t.city} value={city} onChange={setCity}
                  options={citiesForState(state)} />
              </div>
              <div className="col-span-2 flex items-end sm:col-span-1">
                <p className="pb-1 text-xs leading-relaxed text-[var(--dim)]">
                  Number only confirms your spot.
                </p>
              </div>
              {error && <p role="alert" className="col-span-2 text-sm font-semibold" style={{ color: "var(--rose)" }}>{error}</p>}
              <button type="submit" disabled={saving}
                className="col-span-2 rounded-xl px-4 py-3.5 text-sm font-extrabold shadow-md disabled:opacity-60"
                style={{ background: "var(--accent)", color: "var(--on-accent)" }}>
                {saving ? "Reserving…" : `${t.reserveButton} →`}
              </button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}

/* ================= Guided 60-second demo ================= */
export type DemoView = "home" | "find" | "briefs" | "deals" | "compare" | "profile";
type DemoStep = { view: DemoView; selector: string; title: string; body: string };

const DEMO_STEPS: Record<"CR" | "BR", DemoStep[]> = {
  CR: [
    { view: "home", selector: "#demo-hero", title: "1 · Apply free", body: "Verified reach + rates upfront." },
    { view: "briefs", selector: "main section", title: "2 · Gigs near you", body: "Budget, deadline, slots upfront." },
    { view: "find", selector: "#discover-results", title: "3 · Pitch direct", body: "Share your C-Card. No middleman." },
    { view: "deals", selector: "main section", title: "4 · Get paid direct", body: "Direct UPI. 0% commission." },
    { view: "profile", selector: "main section", title: "5 · Your C-Card", body: "ID, score, rates. One link." },
  ],
  BR: [
    { view: "home", selector: "#demo-hero", title: "1 · Hire direct", body: "Rates, ratings, work upfront." },
    { view: "find", selector: "#discover-results", title: "2 · Smart filters", body: "City, language, budget, audience." },
    { view: "briefs", selector: "main section", title: "3 · Post a gig", body: "Creators apply free with C-Cards." },
    { view: "deals", selector: "main section", title: "4 · Pay direct", body: "Direct UPI to the creator. Results tracked." },
    { view: "profile", selector: "main section", title: "5 · Brand Card", body: "ID + payment record build trust." },
  ],
};

export function DemoGuide({ role, step, onStep, onNavigate, onSkip, onFinish }: {
  role: "CR" | "BR"; step: number;
  onStep: (step: number) => void;
  onNavigate: (view: DemoView) => void;
  onSkip: () => void; onFinish: () => void;
}) {
  const steps = DEMO_STEPS[role];
  const current = steps[Math.min(step, steps.length - 1)] ?? steps[0]!;
  const last = step >= steps.length - 1;

  useEffect(() => {
    onNavigate(current.view);
    const timer = window.setTimeout(() => {
      const el = document.querySelector(current.selector);
      if (el) {
        el.classList.add("demo-highlight");
        el.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }, 120);
    return () => {
      window.clearTimeout(timer);
      document.querySelectorAll(".demo-highlight").forEach((n) => n.classList.remove("demo-highlight"));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, role]);

  return (
    <div className="fixed inset-x-3 bottom-safe-offset-24 z-50 mx-auto max-w-xl md:bottom-6" role="dialog"
      aria-label={`60-second demo, step ${step + 1} of ${steps.length}: ${current.title}`}>
      <div className="sheet-enter rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-2xl sm:p-5">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-extrabold"
            style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
            <Play size={11} /> DEMO · {role === "CR" ? "CREATOR" : "BRAND"}
          </span>
          <span className="text-xs font-bold text-[var(--dim)]">{step + 1} / {steps.length}</span>
          <button type="button" onClick={onSkip} aria-label="Skip demo (you can resume it from Home)"
            className="ml-auto inline-flex items-center gap-1 rounded-full bg-[var(--surface2)] px-2.5 py-1.5 text-xs font-extrabold">
            Skip <X size={13} />
          </button>
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[var(--surface2)]" role="progressbar"
          aria-valuenow={step + 1} aria-valuemin={1} aria-valuemax={steps.length} aria-label="Demo progress">
          <div className="h-full rounded-full transition-all duration-500"
            style={{ width: `${((step + 1) / steps.length) * 100}%`, background: "var(--accent)" }} />
        </div>
        <h2 className="mt-3 font-display text-lg font-extrabold leading-snug">{current.title}</h2>
        <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">{current.body}</p>
        <div className="mt-4 flex items-center gap-2">
          <button type="button" disabled={step === 0} onClick={() => onStep(step - 1)}
            className="inline-flex items-center gap-1 rounded-xl border border-[var(--border)] px-3.5 py-2.5 text-sm font-bold disabled:opacity-40">
            <ChevronLeft size={15} /> Back
          </button>
          <span className="flex-1" />
          {last ? (
            <button type="button" onClick={onFinish}
              className="rounded-xl px-5 py-2.5 text-sm font-extrabold shadow-md"
              style={{ background: "var(--green)", color: "#fff" }}>
              Reserve free →
            </button>
          ) : (
            <button type="button" onClick={() => onStep(step + 1)}
              className="inline-flex items-center gap-1 rounded-xl px-5 py-2.5 text-sm font-extrabold shadow-md"
              style={{ background: "var(--accent)", color: "var(--on-accent)" }}>
              Next <ChevronRight size={15} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
