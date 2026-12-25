import { useEffect, useRef, useState, type FormEvent } from "react";
import {
Eye, EyeOff, Instagram, KeyRound, Lock,
Mail, Phone, ShieldCheck, Store, Video,
} from "lucide-react";
import { Field, Select, Sheet } from "./modals";
import { CATEGORIES, CRAFT_NAMES, LANGUAGES, STATES, citiesForState, craftServices } from "./lib";
import { AvatarStack, Confetti } from "./visuals";
import { SuccessCheck } from "./ui";
import { LegalSheet, type LegalDoc } from "./legal";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";

const FIELDS = actionFields<typeof Actions>();

export type AuthResult = { chamberId: string; name: string; role: string; email: string; sessionToken: string; recoveryCode?: string };
export type SocialProvider = "google" | "instagram";
export type SocialDraft = {
  provider: SocialProvider; name?: string; email?: string; handle?: string;
  role?: "CR" | "BR"; category?: string; craft?: string; services?: string[];
  collabPref?: "paid-only" | "barter-only" | "paid-barter"; consent?: boolean;
  password?: string; recoveryCode?: string;
};
export type SocialResult = AuthResult & {
  status: "authed" | "needs-role" | "needs-verify"; isNew: boolean;
  verifyWith: "password" | "recovery" | ""; recoveryCode: string;
};

const inputCls = "w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm text-[var(--text)]";
export type OtpPurpose = "signup-phone" | "reset";

/* Official-style multicolour Google "G" (drawn, no external asset). */
function GoogleIcon({ size = 19 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" className="shrink-0">
      <path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3l5.7-5.7C34.3 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 8 3l5.7-5.7C34.3 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C36.9 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z" />
    </svg>
  );
}

function SocialButtons({ onPick, busy }: {
  onPick: (p: SocialProvider) => void; busy: boolean;
}) {
  const btn = "flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm font-extrabold text-[var(--text)] disabled:opacity-60";
  return (
    <div className="grid grid-cols-2 gap-2">
      <button type="button" disabled={busy} onClick={() => onPick("google")} className={btn}
        aria-label="Continue with Google">
        <GoogleIcon /> Google
      </button>
      <button type="button" disabled={busy} onClick={() => onPick("instagram")} className={btn}
        aria-label="Continue with Instagram">
        <span className="flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-[7px] text-white"
          style={{ background: "linear-gradient(45deg,#f09433,#e6683c 30%,#dc2743 55%,#cc2366 80%,#bc1888)" }}>
          <Instagram size={15} aria-hidden />
        </span>
        Instagram
      </button>
      <p className="col-span-2 text-center text-[11px] font-semibold text-[var(--dim)]">
        Google / Instagram simulated in this prototype.
      </p>
    </div>
  );
}

function OrDivider({ label = "or" }: { label?: string }) {
  return (
    <div className="flex items-center gap-3" role="separator" aria-label={label}>
      <span className="h-px flex-1 bg-[var(--border)]" />
      <span className="text-xs font-bold text-[var(--dim)]">{label}</span>
      <span className="h-px flex-1 bg-[var(--border)]" />
    </div>
  );
}

/* Left visual (desktop) / compact strip (phone): black panel, orange
   gradient, avatar stack, mini C-Card. Own design, locked palette. */
function AuthVisual() {
  return (
    <aside aria-hidden="true"
      className="relative hidden overflow-hidden px-7 py-8 text-white lg:flex lg:flex-col lg:justify-between"
      style={{ background: "linear-gradient(160deg,#111111 0%,#1c1c1c 55%,#431407 130%)" }}>
      <span className="pointer-events-none absolute -right-10 -top-14 select-none font-display text-[11rem] font-extrabold leading-none text-white/[0.05] lg:text-[15rem]">C</span>
      <div className="relative">
        <span className="flex items-center gap-2.5">
          <span className="cta-gradient flex h-9 w-9 items-center justify-center rounded-xl font-display text-lg font-extrabold">C</span>
          <span className="font-display text-[15px] font-extrabold">Chamber of Creators</span>
        </span>
        <p className="mt-3 max-w-[16rem] font-display text-xl font-extrabold leading-snug lg:mt-8 lg:text-[2rem] lg:leading-[1.15]">
          Every creator.<br />Every brand.<br />
          <span className="grad-text">One chamber.</span>
        </p>
        <p className="mt-2 hidden text-sm font-semibold text-white/70 lg:block">
          Talent finds work. Brands find creators. Trust before every deal.
        </p>
      </div>
      <div className="relative mt-3 lg:mt-10">
        <div className="hidden rounded-2xl border border-white/15 bg-white/[0.06] p-4 lg:block">
          <p className="flex items-center justify-between text-xs font-extrabold tracking-wide text-white/60">
            C-CARD <span className="text-orange-300">OPEN FOR BUSINESS!</span>
          </p>
          <p className="mt-2 font-mono2 text-lg font-bold">CR-••••••</p>
          <p className="text-xs font-semibold text-white/60">chamberofcreators.in/@you</p>
        </div>
        <div className="flex flex-wrap items-center gap-3 lg:mt-5">
          <AvatarStack names={["Divya S", "Aarav Menon", "Sana Iqbal", "Rohan Kulkarni"]} size={30} />
          <span className="rounded-full px-2.5 py-1 text-[11px] font-extrabold text-white"
            style={{ background: "var(--grad)" }}>0% commission · keep 100%</span>
        </div>
        <p className="mt-3 hidden text-xs font-semibold text-white/50 lg:block">Free forever. No card. Chai optional.</p>
      </div>
    </aside>
  );
}

function passwordStrength(pw: string): { score: number; label: string } {
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++;
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) score++;
  return { score, label: ["Too short", "Weak", "Okay", "Good", "Strong"][score] ?? "Weak" };
}

function PasswordField({ label, value, onChange, autoComplete }: {
  label: string; value: string; onChange: (v: string) => void; autoComplete: string;
}) {
  const [show, setShow] = useState(false);
  const strength = passwordStrength(value);
  const colors = ["var(--rose)", "var(--rose)", "var(--gold)", "var(--green)", "var(--green)"];
  return (
    <div>
      <Field label={label}>
        <span className="relative block">
          <Lock size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--dim)]" />
          <input aria-label={label} type={show ? "text" : "password"} autoComplete={autoComplete}
            className={`${inputCls} pl-9 pr-11`} value={value}
            onChange={(e) => onChange(e.target.value)} placeholder="At least 8 characters" />
          <button type="button" onClick={() => setShow(!show)}
            aria-label={show ? "Hide password" : "Show password"}
            className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-[var(--dim)]">
            {show ? <EyeOff size={17} /> : <Eye size={17} />}
          </button>
        </span>
      </Field>
      {value && (
        <div className="mt-1.5" aria-live="polite">
          <div className="flex gap-1">
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className="h-1.5 flex-1 rounded-full"
                style={{
                  background: i < strength.score ? colors[strength.score] : "var(--surface2)",
                  transition: "background-color .3s ease",
                }} />
            ))}
          </div>
          <p className="mt-1 text-xs font-semibold text-[var(--dim)]">
            Password strength: {strength.label}
            {strength.score < 3 ? " — add length, capitals, a number or symbol." : ""}
          </p>
        </div>
      )}
    </div>
  );
}

/** Six-box OTP input: auto-advance, backspace-back, paste support. */
export function OtpInput({ label, value, onChange, shake }: {
  label: string; value: string; onChange: (v: string) => void; shake: boolean;
}) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const digits = value.padEnd(6, " ").split("").slice(0, 6);
  const setDigit = (i: number, ch: string) => {
    const clean = ch.replace(/\D/g, "");
    if (!clean) {
      const next = digits.map((d, j) => (j === i ? " " : d)).join("").replace(/ /g, "");
      onChange(next);
      return;
    }
    if (clean.length > 1) { onChange(clean.slice(0, 6)); refs.current[Math.min(5, clean.length)]?.focus(); return; }
    const arr = digits.slice();
    arr[i] = clean;
    onChange(arr.join("").replace(/ /g, ""));
    if (i < 5) refs.current[i + 1]?.focus();
  };
  return (
    <div className={`flex justify-between gap-2 ${shake ? "shake" : ""}`} role="group" aria-label={label}>
      {digits.map((d, i) => (
        <input key={i} ref={(el) => { refs.current[i] = el; }}
          aria-label={`${label} digit ${i + 1}`} inputMode="numeric" autoComplete={i === 0 ? "one-time-code" : "off"}
          className="otp-box h-14 w-full min-w-0 rounded-2xl border text-center font-mono2 text-2xl font-bold text-[var(--text)]"
          style={{
            borderColor: d.trim() ? "var(--accent)" : "var(--border)",
            background: d.trim() ? "var(--accent-soft)" : "var(--surface)",
          }}
          value={d.trim()}
          onChange={(e) => setDigit(i, e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Backspace" && !digits[i]?.trim() && i > 0) refs.current[i - 1]?.focus();
          }}
          onPaste={(e) => { e.preventDefault(); setDigit(0, e.clipboardData.getData("text")); }} />
      ))}
    </div>
  );
}

function ResendTimer({ onResend }: { onResend: () => void }) {
  const [left, setLeft] = useState(30);
  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);
  return left > 0
    ? <span className="text-xs font-semibold text-[var(--dim)]">Resend code in {left}s</span>
    : (
      <button type="button" onClick={() => { setLeft(30); onResend(); }}
        className="text-xs font-extrabold underline underline-offset-2" style={{ color: "var(--accent)" }}>
        Resend code
      </button>
    );
}

export function CollabPrefPicker({ value, onChange }: {
  value: "paid-only" | "barter-only" | "paid-barter";
  onChange: (v: "paid-only" | "barter-only" | "paid-barter") => void;
}) {
  return (
    <div>
      <p className="text-sm font-extrabold">Collabs you accept</p>
      <div className="mt-2 grid grid-cols-3 gap-1.5" role="group" aria-label="Collaboration preference">
        {([["paid-only", "Paid only"], ["barter-only", "Barter only"], ["paid-barter", "Paid + Barter"]] as const).map(([key, label]) => (
          <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)}
            className="rounded-full border px-2 py-2.5 text-xs font-extrabold"
            style={value === key
              ? { background: "var(--accent)", color: "#fff", borderColor: "var(--accent)" }
              : { borderColor: "var(--border)", color: "var(--dim)" }}>
            {label}
          </button>
        ))}
      </div>
      <p className="mt-1.5 text-xs font-semibold text-[var(--dim)]">Shown on your profile and C-Card. Change anytime.</p>
    </div>
  );
}

function RoleCards({ role, onRole }: { role: "CR" | "BR"; onRole: (r: "CR" | "BR") => void }) {
  return (
    <div className="grid grid-cols-2 gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)] p-1" role="group" aria-label="I am joining as">
      {([
        ["CR", "Creator", Video],
        ["BR", "Brand", Store],
      ] as const).map(([r, label, Icon]) => (
        <button key={r} type="button" aria-pressed={role === r} onClick={() => onRole(r)}
          className="flex items-center justify-center gap-2 rounded-full py-2.5 text-sm font-extrabold"
          style={role === r
            ? { background: "var(--accent)", color: "var(--on-accent)" }
            : { color: "var(--dim)" }}>
          <Icon size={16} aria-hidden /> {label}
        </button>
      ))}
    </div>
  );
}

export type QuickSignUpDraft = { role: "CR" | "BR"; name: string; email?: string; phone: string; phoneOtp: string; password: string };
/* Asked only AFTER sign-up succeeds — never on the first page. */
export type CompleteProfileDraft = {
  role: "CR" | "BR"; name: string; category: string;
  craft: string; services: string[];
  collabPref: "paid-only" | "barter-only" | "paid-barter";
  handle?: string; state: string; city: string; language: string };

type AuthView = "login" | "quick" | "forgot" | "social" | "social-role" | "social-verify" | "success";

export function AuthSheet({ initialMode, initialRole, reason, hasPending, presetCraft, presetCategory, onClose, onQuickSignUp, onCompleteProfile, onSocial, onLogIn, onReset, onRequestOtp, onAuthed }: {
  initialMode: "login" | "signup";
  initialRole: "CR" | "BR";
  presetCraft?: string; presetCategory?: string;
  reason?: string;
  hasPending: boolean;
  onClose: () => void;
  onCompleteProfile: (d: CompleteProfileDraft, sessionToken: string) => Promise<void>;
  onQuickSignUp: (d: QuickSignUpDraft) => Promise<AuthResult>;
  onSocial: (d: SocialDraft) => Promise<SocialResult>;
  onLogIn: (identifier: string, password: string) => Promise<AuthResult>;
  onReset: (identifier: string, newPassword: string, otp: string) => Promise<void>;
  onRequestOtp: (identifier: string, purpose: OtpPurpose) => Promise<string>;
  onAuthed: (r: AuthResult, isNew: boolean, next: "continue" | "home" | "profile" | "find" | "briefs") => void;
}) {
  const [view, setView] = useState<AuthView>(initialMode === "signup" ? "quick" : "login");
  const [quickStep, setQuickStep] = useState(0);
  const [forgotStep, setForgotStep] = useState(0);
  const [role, setRole] = useState<"CR" | "BR">(initialRole);
  const [firstName, setFirstName] = useState("");
  const [bizName, setBizName] = useState("");
  const fullName = role === "BR" ? bizName.trim() : firstName.trim();
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [category, setCategory] = useState(presetCategory ?? "Food");
  const [craft, setCraft] = useState(presetCraft ?? "Social / Reels");
  const [services, setServices] = useState<string[]>(craftServices(presetCraft ?? "Social / Reels").slice(0, 3));
  const [collabPref, setCollabPref] = useState<"paid-only" | "barter-only" | "paid-barter">("paid-barter");
  const [quickHandle, setQuickHandle] = useState("");
  const [state, setState] = useState("Karnataka");
  const [city, setCity] = useState("Bengaluru");
  const [language, setLanguage] = useState("Kannada");
  const [password, setPassword] = useState("");
  const [consent, setConsent] = useState(false);
  const [identifier, setIdentifier] = useState("");
  const [otp, setOtp] = useState("");
  const [demoCode, setDemoCode] = useState("");
  const [socialProvider, setSocialProvider] = useState<SocialProvider>("google");
  const [socialName, setSocialName] = useState("");
  const [socialEmail, setSocialEmail] = useState("");
  const [socialHandle, setSocialHandle] = useState("");
  const [socialReturn, setSocialReturn] = useState<AuthView>(initialMode === "signup" ? "quick" : "login");
  const [verifyWith, setVerifyWith] = useState<"password" | "recovery">("password");
  const [verifySecret, setVerifySecret] = useState("");
  const [shake, setShake] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [result, setResult] = useState<AuthResult | null>(null);
  const [legal, setLegal] = useState<LegalDoc | null>(null);

  const fail = (msg: string) => { setError(msg); setShake(true); setTimeout(() => setShake(false), 450); };
  const errMsg = (e: unknown) => e instanceof Error ? e.message : "Something went wrong. Try again.";
  const go = (v: AuthView) => { setView(v); setError(""); setInfo(""); };

  /* Returns success, not the code: reset codes are never returned to
     the browser (empty string), and treating that as failure left
     Forgot password stuck on step 1 forever. */
  const requestCode = async (id: string, purpose: OtpPurpose) => {
    setBusy(true); setError("");
    try {
      const code = await onRequestOtp(id, purpose);
      setDemoCode(code); setOtp("");
      return true;
    } catch (e) {
      fail(e instanceof Error ? e.message : "Couldn't send the code. Try again.");
      return false;
    } finally { setBusy(false); }
  };

  const submitQuick = async (e: FormEvent) => {
    e.preventDefault(); setError(""); setInfo("");
    if (quickStep === 0) {
      if (!fullName) return fail(role === "CR" ? "Enter your name." : "Enter your business name.");
      if (phone.replace(/\D/g, "").length < 10) return fail("Enter a 10-digit phone number.");
      if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return fail("Enter a valid email, or leave it blank.");
      if (password.length < 8) return fail("Set a password (8+ characters) so you can Login again.");
      if (!consent) return fail("Accept Terms and Privacy to continue.");
      if (await requestCode(phone.trim(), "signup-phone")) setQuickStep(1);
      return;
    }
    if (otp.length !== 6) return fail("Enter the 6-digit SMS code.");
    setBusy(true);
    try {
      const r = await onQuickSignUp({
        role, name: fullName, phone: phone.trim(), phoneOtp: otp, password,
        ...(email.trim() ? { email: email.trim() } : {}),
      });
      setResult(r); setView("success");
    } catch (err) { fail(errMsg(err)); } finally { setBusy(false); }
  };

  const finishSignup = () => {
    if (result) onAuthed(result, true, hasPending ? "continue" : "home");
  };

  const submitCompleteProfile = async (e: FormEvent) => {
    e.preventDefault(); setError("");
    if (!result) return;
    if (quickHandle.trim() && !/^[a-z0-9._]{3,30}$/.test(quickHandle.trim().toLowerCase()))
      return fail("Handle: 3–30 letters, numbers, dots or _.");
    setBusy(true);
    try {
      await onCompleteProfile({
        role, name: result.name, category, craft, services, collabPref, state, city, language,
        ...(quickHandle.trim() ? { handle: quickHandle.trim().toLowerCase() } : {}),
      }, result.sessionToken);
      finishSignup();
    } catch (err) { fail(errMsg(err)); } finally { setBusy(false); }
  };

  const submitLogin = async (e: FormEvent) => {
    e.preventDefault(); setError(""); setInfo("");
    if (!identifier.trim()) return fail("Enter your email or phone number.");
    if (!password) return fail("Enter your password.");
    setBusy(true);
    try {
      const r = await onLogIn(identifier.trim(), password);
      onAuthed(r, false, "continue");
    } catch (err) { fail(errMsg(err)); } finally { setBusy(false); }
  };

  const submitForgot = async (e: FormEvent) => {
    e.preventDefault(); setError(""); setInfo("");
    if (forgotStep === 0) {
      if (!identifier.trim()) return fail("Enter the email or phone on your account.");
      if (await requestCode(identifier.trim(), "reset")) setForgotStep(1);
      return;
    }
    if (forgotStep === 1) {
      if (otp.length !== 6) return fail("Enter the 6-digit reset code.");
      setForgotStep(2); return;
    }
    if (password.length < 8) return fail("New password needs at least 8 characters.");
    setBusy(true);
    try {
      await onReset(identifier.trim(), password, otp);
      setView("login"); setForgotStep(0); setPassword("");
      setInfo("Password reset. Login.");
    } catch (err) { fail(errMsg(err)); setForgotStep(1); setOtp(""); } finally { setBusy(false); }
  };

  const startSocial = (provider: SocialProvider) => {
    setSocialProvider(provider);
    setSocialReturn(view === "social" || view === "social-role" ? socialReturn : view);
    if (!socialName && fullName) setSocialName(fullName);
    if (!socialEmail && email.trim()) setSocialEmail(email.trim());
    else if (!socialEmail && identifier.includes("@")) setSocialEmail(identifier.trim());
    go("social");
  };

  const socialDraft = (withRole: boolean): SocialDraft => ({
    provider: socialProvider,
    ...(socialName.trim() ? { name: socialName.trim() } : {}),
    ...(socialProvider === "google" ? { email: socialEmail.trim() } : { handle: socialHandle.trim().toLowerCase() }),
    ...(withRole ? { role, consent } : {}),
  });

  const submitSocialIdentity = async (e: FormEvent) => {
    e.preventDefault(); setError(""); setInfo("");
    if (socialProvider === "google") {
      if (!socialName.trim()) return fail("Enter your name.");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(socialEmail.trim())) return fail("Enter a valid Google email.");
    } else if (!/^[a-z0-9._]{3,30}$/.test(socialHandle.trim().toLowerCase())) {
      return fail("Enter your Instagram handle (3–30 letters, numbers, dots or _).");
    }
    setBusy(true);
    try {
      const r = await onSocial(socialDraft(false));
      if (r.status === "authed") onAuthed(r, false, "continue");
      else if (r.status === "needs-verify") {
        setVerifyWith(r.verifyWith === "recovery" ? "recovery" : "password");
        setVerifySecret("");
        setView("social-verify");
      } else setView("social-role");
    } catch (err) { fail(errMsg(err)); } finally { setBusy(false); }
  };

  const submitSocialRole = async (e: FormEvent) => {
    e.preventDefault(); setError(""); setInfo("");
    if (!consent) return fail("Accept Terms and Privacy to continue.");
    setBusy(true);
    try {
      const r = await onSocial(socialDraft(true));
      if (r.status === "authed") { setResult(r); setView("success"); }
      else fail("Something went wrong. Try again.");
    } catch (err) { fail(errMsg(err)); } finally { setBusy(false); }
  };

  const submitSocialVerify = async (e: FormEvent) => {
    e.preventDefault(); setError(""); setInfo("");
    if (!verifySecret.trim()) {
      return fail(verifyWith === "password" ? "Enter your Chamber password." : "Enter your recovery code.");
    }
    setBusy(true);
    try {
      const r = await onSocial({
        ...socialDraft(false),
        ...(verifyWith === "password"
          ? { password: verifySecret }
          : { recoveryCode: verifySecret.trim() }),
      });
      if (r.status === "authed") onAuthed(r, false, "continue");
      else fail("Could not verify. Try again.");
    } catch (err) { fail(errMsg(err)); } finally { setBusy(false); }
  };

  /* Sign-up stays grey + disabled until every mandatory field is valid
     and Terms are accepted. */
  const emailValid = !email.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const quickValid = quickStep === 0
    ? !!fullName && phone.replace(/\D/g, "").length >= 10 && emailValid
      && password.length >= 8 && consent
    : otp.length === 6 && consent;
  const socialIdentityValid = socialProvider === "google"
    ? !!socialName.trim() && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(socialEmail.trim())
    : /^[a-z0-9._]{3,30}$/.test(socialHandle.trim().toLowerCase());
  const primaryBtnCls = (valid: boolean) => valid
    ? "cta-gradient w-full rounded-xl px-4 py-3.5 text-sm font-extrabold disabled:opacity-60"
    : "w-full cursor-not-allowed rounded-xl bg-[var(--surface2)] px-4 py-3.5 text-sm font-extrabold text-[var(--dim)] shadow-none";

  const providerName = socialProvider === "google" ? "Google" : "Instagram";
  const title = view === "success" ? "Complete profile"
    : view === "login" ? "Login"
    : view === "forgot" ? "Reset password"
    : view === "social" ? `Continue with ${providerName}`
    : view === "social-role" ? "Creator or Brand?"
    : view === "social-verify" ? "One quick check"
    : "Sign up";
  const tabActive = view === "login" || view === "forgot" || view === "social-verify"
    || ((view === "social") && socialReturn === "login") ? "login" : "signup";

  const consentRow = (
    <label className="flex cursor-pointer items-start gap-2.5 text-sm font-medium">
      <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)}
        className="mt-0.5 h-5 w-5 shrink-0" aria-label="Accept Terms and Privacy Policy" />
      <span>I accept the{" "}
        <button type="button" onClick={(e) => { e.preventDefault(); setLegal("terms"); }}
          className="font-extrabold underline underline-offset-2" style={{ color: "var(--accent)" }}>Terms</button>{" "}and{" "}
        <button type="button" onClick={(e) => { e.preventDefault(); setLegal("privacy"); }}
          className="font-extrabold underline underline-offset-2" style={{ color: "var(--accent)" }}>Privacy Policy</button>.
      </span>
    </label>
  );

  const craftPicker = role === "CR" ? (
    <div>
      <p className="text-sm font-extrabold">What do you create?</p>
      <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="What do you create">
        {CRAFT_NAMES.map((c) => (
          <button key={c} type="button" aria-pressed={craft === c}
            onClick={() => { setCraft(c); setServices(craftServices(c).slice(0, 3)); }}
            className="rounded-full border px-3 py-2 text-xs font-extrabold"
            style={craft === c
              ? { background: "var(--accent)", color: "#fff", borderColor: "var(--accent)" }
              : { borderColor: "var(--border)", color: "var(--dim)" }}>
            {c}
          </button>
        ))}
      </div>
      <p className="mt-1.5 text-xs font-semibold text-[var(--dim)]">{craft} · {services.join(", ")}</p>
    </div>
  ) : (
    <Select label="Business type" value={category} onChange={setCategory} options={CATEGORIES} />
  );

  const nameFields = role === "CR" ? (
    <Field label="Your name *">
      <input aria-label="Your name" autoComplete="name" {...FIELDS.signUp.name}
        className={inputCls} value={firstName} onChange={(e) => setFirstName(e.target.value)}
        placeholder="e.g. Divya Rao" />
    </Field>
  ) : (
    <Field label="Business name *">
      <input aria-label="Business name" autoComplete="organization" {...FIELDS.signUp.name}
        className={inputCls} value={bizName} onChange={(e) => setBizName(e.target.value)}
        placeholder="e.g. Café Aroma" />
    </Field>
  );

  const phoneField = (value: string, onChange: (v: string) => void) => (
    <span className="flex gap-2">
      <span aria-hidden="true"
        className="flex shrink-0 items-center rounded-xl border border-[var(--border)] bg-[var(--surface2)] px-3 text-sm font-extrabold text-[var(--dim)]">
        +91
      </span>
      <span className="relative min-w-0 flex-1">
        <Phone size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--dim)]" />
        <input aria-label="Phone" type="tel" autoComplete="tel" inputMode="tel"
          {...FIELDS.signUp.phone} className={`${inputCls} pl-9`} value={value}
          onChange={(e) => onChange(e.target.value)} placeholder="98765 43210" />
      </span>
    </span>
  );

  return (
    <>
    <Sheet title={title} onClose={onClose} split>
      <div className="grid lg:min-h-[560px] lg:grid-cols-[350px_minmax(0,1fr)]">
        <AuthVisual />
        <div className="min-w-0 px-5 py-4 sm:px-7 sm:py-5">
          {reason && view !== "success" && (
            <p className="rise mb-4 flex items-start gap-2 rounded-2xl px-3.5 py-3 text-sm font-semibold"
              style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
              <ShieldCheck size={17} className="mt-0.5 shrink-0" /> {reason}
            </p>
          )}

          {view !== "success" && view !== "forgot" && (
            <div className="mb-5 grid grid-cols-2 rounded-full border border-[var(--border)] bg-[var(--surface)] p-1" role="group" aria-label="Sign up or Login">
              {(["signup", "login"] as const).map((m) => (
                <button key={m} type="button" aria-pressed={tabActive === m}
                  onClick={() => { go(m === "signup" ? "quick" : "login"); setQuickStep(0); }}
                  className="rounded-full py-2.5 text-sm font-extrabold"
                  style={tabActive === m
                    ? { background: "var(--accent)", color: "var(--on-accent)" }
                    : { color: "var(--dim)" }}>
                  {m === "signup" ? "Sign up" : "Login"}
                </button>
              ))}
            </div>
          )}

          {view === "success" && result && (
            <form onSubmit={submitCompleteProfile} className="relative space-y-3.5 overflow-hidden pb-1 pt-1">
              <Confetti pieces={28} />
              <div className="text-center">
                <SuccessCheck />
                <h3 className="mt-2 font-display text-xl font-extrabold">
                  {result.name.split(" ")[0]}, you’re in
                </h3>
                <p className="mt-0.5 text-sm text-[var(--dim)]">
                  Chamber ID <span className="font-mono2 font-bold" style={{ color: "var(--accent)" }}>{result.chamberId}</span>
                </p>
              </div>
              {result.recoveryCode && (
                <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
                  <p className="text-sm font-extrabold">Save your recovery code</p>
                  <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">
                    Next {providerName} Login, we’ll ask for this — it proves the account is yours.
                  </p>
                  <p className="mt-2 select-all text-center font-mono2 text-2xl font-bold tracking-widest"
                    style={{ color: "var(--accent)" }}>{result.recoveryCode}</p>
                </div>
              )}
              <div>
                <p className="font-display text-base font-extrabold">Complete your profile</p>
                <p className="text-[13px] font-semibold text-[var(--dim)]">
                  {role === "CR" ? "So brands can find and hire you." : "So creators know who they’re working with."} 30 seconds.
                </p>
              </div>
              {craftPicker}
              <div className="grid grid-cols-2 gap-3">
                <Select label="State" value={state} options={STATES}
                  onChange={(st) => { setState(st); setCity(citiesForState(st)[0] ?? ""); }} />
                <Select label="City" value={city} onChange={setCity} options={citiesForState(state)} />
                <Select label="Language" value={language} onChange={setLanguage} options={LANGUAGES} />
              </div>
              {role === "CR" && <CollabPrefPicker value={collabPref} onChange={setCollabPref} />}
              <Field label="Handle (optional)">
                <input aria-label="Chamber handle" className={`${inputCls} font-mono2`} value={quickHandle}
                  onChange={(e) => setQuickHandle(e.target.value.replace(/[^a-zA-Z0-9._]/g, "").toLowerCase())}
                  placeholder="yourname" />
              </Field>
              {quickHandle.trim() && (
                <p className="font-mono2 break-all text-[13px] font-bold" role="status" style={{ color: "var(--accent)" }}>
                  chamberofcreators.in/@{quickHandle.trim().toLowerCase()}
                </p>
              )}
              {error && <p role="alert" className="text-sm font-semibold" style={{ color: "var(--rose)" }}>{error}</p>}
              <button type="submit" disabled={busy}
                className="cta-gradient w-full rounded-xl px-4 py-3.5 text-sm font-extrabold disabled:opacity-60">
                {busy ? "Saving…" : "Save & start"}
              </button>
              <button type="button" disabled={busy} onClick={finishSignup}
                className="w-full rounded-xl px-4 py-2.5 text-sm font-bold text-[var(--dim)] disabled:opacity-60">
                Skip — start using Chamber
              </button>
            </form>
          )}

          {view === "quick" && (
            <form onSubmit={submitQuick} className="space-y-3.5">
              {quickStep === 0 && (<>
                <SocialButtons onPick={startSocial} busy={busy} />
                <OrDivider />
                <RoleCards role={role} onRole={setRole} />
                {nameFields}
                <Field label="Phone *">{phoneField(phone, setPhone)}</Field>
                <Field label="Email (optional)">
                  <span className="relative block">
                    <Mail size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--dim)]" />
                    <input aria-label="Email (optional)" type="email" autoComplete="email" {...FIELDS.quickSignUp.email}
                      className={`${inputCls} pl-9`} value={email} onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com" />
                  </span>
                </Field>
                <PasswordField label="Set password" value={password} onChange={setPassword} autoComplete="new-password" />
                {consentRow}
              </>)}
              {quickStep === 1 && (<>
                <p className="flex items-start gap-2 text-sm text-[var(--dim)]">
                  <Phone size={16} className="mt-0.5 shrink-0" style={{ color: "var(--accent)" }} />
                  <span>One-time SMS code sent to <span className="font-bold text-[var(--text)]">+91 {phone}</span> — simulated.
                  Demo code: <span className="font-mono2 font-bold">{demoCode || "…"}</span>.</span>
                </p>
                <OtpInput label="Phone code" value={otp} onChange={setOtp} shake={shake} />
                <div className="flex items-center justify-between">
                  <ResendTimer onResend={() => requestCode(phone.trim(), "signup-phone")} />
                  <button type="button" onClick={() => setOtp(demoCode)}
                    className="text-xs font-extrabold underline underline-offset-2" style={{ color: "var(--accent)" }}>
                    Fill code
                  </button>
                </div>
              </>)}
              {error && <p role="alert" className="text-sm font-semibold" style={{ color: "var(--rose)" }}>{error}</p>}
              <button type="submit" disabled={busy || !quickValid}
                className={primaryBtnCls(quickValid)}>
                {busy ? "Creating…" : quickStep === 0 ? "Send SMS code" : "Verify phone & sign up"}
              </button>
              {!quickValid && (
                <p className="text-center text-xs font-semibold text-[var(--dim)]">
                  {quickStep === 0
                    ? "Fill the required fields and accept Terms to continue."
                    : "Enter the 6-digit code to continue."}
                </p>
              )}
              {quickStep === 1 && (
                <button type="button" onClick={() => { setQuickStep(0); setError(""); setOtp(""); }}
                  className="w-full rounded-xl px-4 py-2.5 text-sm font-bold text-[var(--dim)]">Back</button>
              )}
              <p className="text-center text-xs font-semibold text-[var(--dim)]">
                Phone verified once by SMS. Login with password after — no OTP login.
              </p>
              <p className="text-center text-sm text-[var(--dim)]">
                Already have an account?{" "}
                <button type="button" onClick={() => go("login")}
                  className="font-extrabold underline underline-offset-2" style={{ color: "var(--accent)" }}>
                  Login</button>
              </p>
            </form>
          )}

          {view === "login" && (
            <form onSubmit={submitLogin} className="space-y-3.5">
              <SocialButtons onPick={startSocial} busy={busy} />
              <OrDivider label="or Login with email / phone" />
              <p className="text-center text-xs font-semibold text-[var(--dim)]">Login credentials only — no OTP login.</p>
              <Field label="Email or phone">
                <span className="relative block">
                  <Mail size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--dim)]" />
                  <input aria-label="Email or phone" autoComplete="username" className={`${inputCls} pl-9`}
                    value={identifier} onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="you@example.com or 98765 43210" />
                </span>
              </Field>
              <PasswordField label="Password" value={password} onChange={setPassword} autoComplete="current-password" />
              <div className="flex justify-end">
                <button type="button" onClick={() => { go("forgot"); setForgotStep(0); setPassword(""); }}
                  className="text-sm font-extrabold underline underline-offset-2" style={{ color: "var(--accent)" }}>
                  Forgot password?
                </button>
              </div>
              {info && <p role="status" className="rounded-xl px-3 py-2.5 text-sm font-semibold" style={{ background: "var(--green-soft)", color: "var(--green)" }}>{info}</p>}
              {error && <p role="alert" className="text-sm font-semibold" style={{ color: "var(--rose)" }}>{error}</p>}
              <button type="submit" disabled={busy}
                className="cta-gradient w-full rounded-xl px-4 py-3.5 text-sm font-extrabold disabled:opacity-60">
                {busy ? "Logging in…" : "Login"}
              </button>
              <p className="text-center text-sm text-[var(--dim)]">
                New here?{" "}
                <button type="button" onClick={() => { go("quick"); setQuickStep(0); }}
                  className="font-extrabold underline underline-offset-2" style={{ color: "var(--accent)" }}>
                  Sign up</button>
              </p>
            </form>
          )}

          {view === "social" && (
            <form onSubmit={submitSocialIdentity} className="space-y-3.5">
              <p className="flex items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3.5">
                {socialProvider === "google" ? <GoogleIcon size={26} /> : (
                  <span className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[9px] text-white"
                    style={{ background: "linear-gradient(45deg,#f09433,#e6683c 30%,#dc2743 55%,#cc2366 80%,#bc1888)" }}>
                    <Instagram size={19} aria-hidden />
                  </span>
                )}
                <span className="min-w-0">
                  <span className="block font-display text-[15px] font-extrabold">Continue with {providerName}</span>
                  <span className="block text-xs font-semibold text-[var(--dim)]">
                    Simulated for this prototype — no real {providerName} account is opened.
                  </span>
                </span>
              </p>
              {socialProvider === "google" ? (<>
                <Field label="Your name">
                  <input aria-label="Your name" autoComplete="name" {...FIELDS.socialAuth.name}
                    className={inputCls} value={socialName} onChange={(e) => setSocialName(e.target.value)}
                    placeholder="e.g. Divya Rao" />
                </Field>
                <Field label="Google email">
                  <span className="relative block">
                    <Mail size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--dim)]" />
                    <input aria-label="Google email" type="email" autoComplete="email" {...FIELDS.socialAuth.email}
                      className={`${inputCls} pl-9`} value={socialEmail}
                      onChange={(e) => setSocialEmail(e.target.value)} placeholder="you@gmail.com" />
                  </span>
                </Field>
              </>) : (<>
                <Field label="Instagram handle">
                  <span className="relative block">
                    <Instagram size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--dim)]" />
                    <input aria-label="Instagram handle" autoComplete="username" {...FIELDS.socialAuth.handle}
                      className={`${inputCls} pl-9 font-mono2`} value={socialHandle}
                      onChange={(e) => setSocialHandle(e.target.value.replace(/^@/, "").replace(/[^a-zA-Z0-9._]/g, "").toLowerCase())}
                      placeholder="your.handle" />
                  </span>
                </Field>
                <Field label="Your name (optional)">
                  <input aria-label="Your name" autoComplete="name" {...FIELDS.socialAuth.name}
                    className={inputCls} value={socialName} onChange={(e) => setSocialName(e.target.value)}
                    placeholder="e.g. Divya Rao" />
                </Field>
                <p className="text-xs font-semibold text-[var(--dim)]">
                  Instagram links to your profile — badge, insights, the works.
                </p>
              </>)}
              {error && <p role="alert" className="text-sm font-semibold" style={{ color: "var(--rose)" }}>{error}</p>}
              <button type="submit" disabled={busy || !socialIdentityValid}
                className={primaryBtnCls(socialIdentityValid)}>
                {busy ? "Checking…" : `Continue with ${providerName}`}
              </button>
              <button type="button" onClick={() => go(socialReturn)}
                className="w-full rounded-xl px-4 py-2.5 text-sm font-bold text-[var(--dim)]">
                Back
              </button>
            </form>
          )}

          {view === "social-role" && (
            <form onSubmit={submitSocialRole} className="space-y-3.5">
              <p className="rounded-2xl px-3.5 py-3 text-sm font-semibold"
                style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
                {socialProvider === "google"
                  ? `${socialName.trim() || "Welcome"} · ${socialEmail.trim()}`
                  : `@${socialHandle.trim().toLowerCase()} · Instagram linked`}
                <span className="block text-[13px]">One last thing — who’s joining?</span>
              </p>
              <RoleCards role={role} onRole={setRole} />
              {consentRow}
              {error && <p role="alert" className="text-sm font-semibold" style={{ color: "var(--rose)" }}>{error}</p>}
              <button type="submit" disabled={busy || !consent}
                className={primaryBtnCls(consent)}>
                {busy ? "Creating…" : "Create my Chamber ID"}
              </button>
              {!consent && (
                <p className="text-center text-xs font-semibold text-[var(--dim)]">
                  Accept Terms to continue.
                </p>
              )}
              <button type="button" onClick={() => go("social")}
                className="w-full rounded-xl px-4 py-2.5 text-sm font-bold text-[var(--dim)]">
                Back
              </button>
            </form>
          )}

          {view === "social-verify" && (
            <form onSubmit={submitSocialVerify} className="space-y-3.5">
              <p className="rounded-2xl px-3.5 py-3 text-sm font-semibold leading-relaxed"
                style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
                Welcome back! {providerName} Login here is simulated, so one quick proof it’s you —
                {verifyWith === "password"
                  ? " your Chamber password."
                  : " the recovery code from your Sign up."}
              </p>
              {verifyWith === "password" ? (
                <PasswordField label="Chamber password" value={verifySecret}
                  onChange={setVerifySecret} autoComplete="current-password" />
              ) : (
                <Field label="Recovery code">
                  <input aria-label="Recovery code" autoComplete="off"
                    className={`${inputCls} text-center font-mono2 text-lg font-bold tracking-widest`}
                    value={verifySecret} onChange={(e) => setVerifySecret(e.target.value.toUpperCase())}
                    placeholder="XXXX-XXXX" />
                </Field>
              )}
              {error && <p role="alert" className="text-sm font-semibold" style={{ color: "var(--rose)" }}>{error}</p>}
              <button type="submit" disabled={busy}
                className="cta-gradient w-full rounded-xl px-4 py-3.5 text-sm font-extrabold disabled:opacity-60">
                {busy ? "Checking…" : "Verify & Login"}
              </button>
              <button type="button" onClick={() => go("social")}
                className="w-full rounded-xl px-4 py-2.5 text-sm font-bold text-[var(--dim)]">
                Back
              </button>
            </form>
          )}

          {view === "forgot" && (
            <form onSubmit={submitForgot} className="space-y-3.5">
              <p className="flex items-start gap-2 text-sm text-[var(--dim)]">
                <KeyRound size={16} className="mt-0.5 shrink-0" style={{ color: "var(--accent)" }} />
                <span>
                  {forgotStep === 0 && "Enter email or phone. We’ll send a reset code."}
                  {forgotStep === 1 && <>Reset code sent to <span className="font-bold text-[var(--text)]">{identifier}</span>. Delivery is simulated in this prototype — the code is never shown here.</>}
                  {forgotStep === 2 && "Choose a new password for your Chamber account."}
                </span>
              </p>
              {forgotStep === 0 && (
                <Field label="Email or phone">
                  <input aria-label="Email or phone" autoComplete="username" className={inputCls}
                    value={identifier} onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="you@example.com or 98765 43210" />
                </Field>
              )}
              {forgotStep === 1 && (
                <>
                  <OtpInput label="Reset code" value={otp} onChange={setOtp} shake={shake} />
                  <div className="flex items-center justify-between">
<ResendTimer onResend={() => requestCode(identifier.trim(), "reset")} />
                  </div>
                  <p className="text-xs font-semibold text-[var(--dim)]">Expires in 10 minutes</p>
                </>
              )}
              {forgotStep === 2 && (
                <PasswordField label="New password" value={password} onChange={setPassword} autoComplete="new-password" />
              )}
              {error && <p role="alert" className="text-sm font-semibold" style={{ color: "var(--rose)" }}>{error}</p>}
              <button type="submit" disabled={busy}
                className="cta-gradient w-full rounded-xl px-4 py-3.5 text-sm font-extrabold disabled:opacity-60">
                {busy ? "Resetting…" : forgotStep === 0 ? "Send reset code" : forgotStep === 1 ? "Verify code" : "Set new password"}
              </button>
              {forgotStep > 0 && (
                <button type="button" onClick={() => { setForgotStep(forgotStep - 1); setError(""); }}
                  className="w-full rounded-xl px-4 py-2.5 text-sm font-bold text-[var(--dim)]">
                  Back
                </button>
              )}
              <button type="button" onClick={() => go("login")}
                className="w-full rounded-xl px-4 py-2.5 text-sm font-bold text-[var(--dim)]">
                Back to Login
              </button>
            </form>
          )}
        </div>
      </div>
    </Sheet>
    {legal && <LegalSheet doc={legal} onClose={() => setLegal(null)} />}
    </>
  );
}
