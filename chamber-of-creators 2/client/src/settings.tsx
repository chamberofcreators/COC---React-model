import { useEffect, useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { api } from "./api";
import {
BadgeCheck, Ban, Bell, Briefcase, Check, ChevronLeft, Crown, Download,
Eye, FileText, Globe, Handshake, HelpCircle, Info, KeyRound, Languages,
LifeBuoy, Lock, LogOut, Mail, MessageCircle, Moon, Phone, Receipt,
Share2, ShieldCheck, Sparkles, Star, Sun, Trash2, UserRound, Wallet,
type LucideIcon,
} from "lucide-react";
import { Field } from "./modals";
import { PendingDot, SectionCard, SettingsRow, Toggle, ToggleRow, UsageMeter, pendingOutline } from "./ui";
import { LegalSheet, type LegalDoc } from "./legal";
import { BrandKitEditor } from "./brandkit";
import { Palette } from "lucide-react";
import { copyText, downloadText } from "./tools";
import { PLAN_INFO, fmtDate, inr, isProPlan, profilePending, type AccountSettings, type Profile } from "./lib";
import { LANG_OPTIONS, type Lang } from "./i18n";
import type { UpgradeFeature } from "./paywall";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";

const FIELDS = actionFields<typeof Actions>();

export type SettingsPage =
  | "account" | "notifications" | "privacy" | "appearance"
  | "subscription" | "help" | "about" | "data" | "delete" | "brandkit";

const inputCls = "w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm text-[var(--text)]";
const btnPrimary = "w-full rounded-xl px-4 py-3 text-sm font-extrabold shadow-sm disabled:opacity-60";
const btnGhost = "w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-sm font-bold";

export function SettingsPanel({ profile, lang, onLang, themePref, onUpdateSettings, onUpdateAccount,
  onCancelPlan, onUpgrade, onPricing, onExport, onDelete, onSignOut, onNotice, onEditProfile, blockableNames,
  openPage, openNonce }: {
  profile: Profile;
  lang: Lang; onLang: (l: Lang) => void;
  // The theme actually being rendered (device preference), so the
  // checkmark here always matches the header/menu toggle.
  themePref?: AccountSettings["theme"];
  onUpdateSettings: (patch: Partial<AccountSettings>) => void;
  onUpdateAccount: (args: { currentPassword: string; email?: string; phone?: string; newPassword?: string }) => Promise<void>;
  onCancelPlan: () => void;
  onUpgrade: (f: UpgradeFeature) => void;
  onPricing?: () => void;
  onExport: () => Promise<string>;
  onDelete: (password: string) => Promise<void>;
  onSignOut: () => void;
  onNotice: (msg: string) => void;
  onEditProfile: () => void;
  blockableNames: string[];
  // Avatar-menu deep link: open this settings page (null = list).
  openPage?: SettingsPage | null;
  openNonce?: number;
}) {
  const [page, setPage] = useState<SettingsPage | null>(null);
  useEffect(() => {
    if (openNonce) setPage(openPage ?? null);
  }, [openNonce, openPage]);
  const [legal, setLegal] = useState<LegalDoc | null>(null);
  const [savedTick, setSavedTick] = useState(false);
  const s = themePref ? { ...profile.settings, theme: themePref } : profile.settings;
  const role = profile.role === "BR" ? "BR" : "CR";
  const pro = isProPlan(profile.plan);

  const save = (patch: Partial<AccountSettings>) => {
    onUpdateSettings(patch);
    setSavedTick(true);
    setTimeout(() => setSavedTick(false), 1600);
  };

  const shareApp = async () => {
    const text = "Chamber of Creators — creators and brands, direct. Applying is free, direct UPI 0%. Join the Bengaluru pilot!";
    const nav = navigator as Navigator & { share?: (d: { title: string; text: string }) => Promise<void> };
    if (nav.share) {
      try { await nav.share({ title: "Chamber of Creators", text }); return; } catch { /* fall through */ }
    }
    onNotice(await copyText(text) ? "Invite copied — paste it on WhatsApp." : text);
  };

  if (!page) {
    const pendingKeys = new Set(profilePending(profile, pro).map((x) => x.key));
    return (
      <div className="space-y-4">
        <SectionCard title="Account">
          <SettingsRow icon={UserRound} title="Edit profile & C-Card"
            pending={pendingKeys.has("profile") || pendingKeys.has("ccard")}
            sub={`${profile.name} · ${profile.chamberId}`} onClick={onEditProfile} />
          <SettingsRow icon={KeyRound} title="Account & security" pending={pendingKeys.has("account")}
            sub={[profile.authProvider
              ? `${profile.authProvider === "instagram" ? "Instagram" : "Google"} Login`
              : null,
              profile.emailMasked ?? "No email", profile.phoneMasked ?? "No phone"]
              .filter(Boolean).join(" · ")}
            onClick={() => setPage("account")} />
          <SettingsRow icon={Palette} title="Brand Kit" pending={pendingKeys.has("brandkit")}
            sub={pro ? "Colours, logo, font — on your exports" : "Three templates free · custom kit with membership"}
            onClick={() => setPage("brandkit")} />
          <SettingsRow icon={Crown} title="Membership & billing"
            sub={pro ? `${profile.plan} · ${profile.planCycle ?? "monthly"}` : "Free plan — see what Pro adds"}
            onClick={() => (onPricing ? onPricing() : setPage("subscription"))} />
        </SectionCard>
        <SectionCard title="Preferences">
          <SettingsRow icon={Bell} title="Notifications"
            sub="Gigs, deals, chat" onClick={() => setPage("notifications")} />
          <SettingsRow icon={Lock} title="Privacy"
            sub="Visibility and contact" onClick={() => setPage("privacy")} />
          <SettingsRow icon={Moon} title="Appearance & language"
            sub={`${s.theme === "system" ? "System theme" : s.theme === "dark" ? "Dark" : "Light"} · ${LANG_OPTIONS.find((o) => o.value === lang)?.aria ?? "English"}`}
            onClick={() => setPage("appearance")} />
        </SectionCard>
        <SectionCard title="Support & legal">
          <SettingsRow icon={LifeBuoy} title="Help & support" sub="FAQ and contact"
            onClick={() => setPage("help")} />
          <SettingsRow icon={ShieldCheck} title="Privacy Policy" sub="Data and controls"
            onClick={() => setLegal("privacy")} />
          <SettingsRow icon={FileText} title="Terms of Service" sub="Deals and membership"
            onClick={() => setLegal("terms")} />
          <SettingsRow icon={Handshake} title="Community Guidelines" sub="Member rules"
            onClick={() => setLegal("guidelines")} />
          <SettingsRow icon={Info} title="About Chamber" sub="Version and share"
            onClick={() => setPage("about")} />
        </SectionCard>
        <SectionCard title="Your data">
          <SettingsRow icon={Download} title="Download my data" sub="JSON copy"
            onClick={() => setPage("data")} />
          <SettingsRow icon={Trash2} title="Delete account" sub="Permanent"
            danger onClick={() => setPage("delete")} />
        </SectionCard>
        <button type="button" onClick={onSignOut}
          className="flex w-full items-center justify-center gap-2 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-4 py-3.5 text-sm font-extrabold"
          style={{ color: "var(--rose)" }}>
          <LogOut size={17} /> Log out
        </button>
        {legal && <LegalSheet doc={legal} onClose={() => setLegal(null)} />}
      </div>
    );
  }

  const titles: Record<SettingsPage, string> = {
    account: "Account & security", notifications: "Notifications", privacy: "Privacy",
    appearance: "Appearance & language", subscription: "Membership & billing",
    help: "Help & support", about: "About Chamber", data: "Download my data", brandkit: "Brand Kit",
    delete: "Delete account",
  };

  return (
    <div className="view-enter space-y-4">
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => setPage(null)} aria-label="Back to settings"
          className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)]">
          <ChevronLeft size={19} />
        </button>
        <h2 className="font-display text-xl font-extrabold">{titles[page]}</h2>
        {savedTick && (
          <span className="pop ml-auto inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-extrabold"
            style={{ background: "var(--green-soft)", color: "var(--green)" }}>
            <Check size={13} /> Saved
          </span>
        )}
      </div>

      {page === "brandkit" && (
        <SectionCard title="Brand Kit">
          <p className="mb-4 text-sm leading-relaxed text-[var(--dim)]">
            Saved once, rides on your exports. Every tool also has its own three templates + Custom.
          </p>
          <BrandKitEditor isPro={pro} onUpgrade={() => onUpgrade("brandkit")} onNotice={onNotice}
            defaultName={profile.name} defaultHandle={profile.handle ?? ""} />
        </SectionCard>
      )}

      {page === "account" && (
        <AccountPage profile={profile} onUpdateAccount={onUpdateAccount} onNotice={onNotice} />
      )}

      {page === "notifications" && (
        <SectionCard title="Notify me about">
          <ToggleRow icon={Briefcase} title="New gig briefs"
            sub={role === "CR" ? "Matching gigs" : "New applicants"}
            checked={s.notifyBriefs} onChange={(v) => save({ notifyBriefs: v })} />
          <ToggleRow icon={Handshake} title="Deal updates"
            sub="Deal progress"
            checked={s.notifyDeals} onChange={(v) => save({ notifyDeals: v })} />
          <ToggleRow icon={MessageCircle} title="Chat messages"
            sub="New messages"
            checked={s.notifyChat} onChange={(v) => save({ notifyChat: v })} />
          <ToggleRow icon={Sparkles} title="Offers & Pro tips"
            sub="Off by default"
            checked={s.notifyOffers} onChange={(v) => save({ notifyOffers: v })} />
        </SectionCard>
      )}

      {page === "privacy" && (
        <>
          <SectionCard title="Who can see my profile">
            {([
              ["public", "Everyone", "Anyone browsing the Chamber can find your card"],
              ["members", "Members only", "Only signed-in creators and brands"],
              ["hidden", "Hidden", "Not listed — share your C-Card link directly"],
            ] as const).map(([value, label, sub]) => (
              <SettingsRow key={value} icon={Eye} title={label} sub={sub}
                onClick={() => save({ profileVisibility: value })}
                right={s.profileVisibility === value
                  ? <span className="pop flex h-6 w-6 items-center justify-center rounded-full" style={{ background: "var(--green)", color: "#fff" }}><Check size={14} /></span>
                  : <span className="h-6 w-6 rounded-full border border-[var(--border)]" />} />
            ))}
            <ToggleRow icon={Globe} title="Discoverable in search"
              sub="Appear in Find"
              checked={s.discoverable} onChange={(v) => save({ discoverable: v })} />
          </SectionCard>
          <SectionCard title="Contact details">
            <ToggleRow icon={Phone} title="Phone after deal"
              sub="Hidden before confirmation"
              checked={s.showPhone} onChange={(v) => save({ showPhone: v })} />
            <ToggleRow icon={Mail} title="Show email on my card"
              sub="Off by default"
              checked={s.showEmail} onChange={(v) => save({ showEmail: v })} />
            <SettingsRow icon={UserRound} title="Gender visibility"
              sub={profile.showGender && profile.gender
                ? "Shown on your profile and card"
                : "Private — nobody sees it"}
              onClick={onEditProfile} />
          </SectionCard>
          <BlockedUsers blocked={s.blockedUsers} names={blockableNames}
            onChange={(blockedUsers) => save({ blockedUsers })} onNotice={onNotice} />
        </>
      )}

      {page === "appearance" && (
        <>
          <SectionCard title="Theme">
            {([
              ["light", "Light", Sun], ["dark", "Dark", Moon], ["system", "System default", Globe],
            ] as [AccountSettings["theme"], string, LucideIcon][]).map(([value, label, Icon]) => (
              <SettingsRow key={value} icon={Icon} title={label}
                sub={value === "system" ? "Follows your phone setting" : undefined}
                onClick={() => save({ theme: value })}
                right={s.theme === value
                  ? <span className="pop flex h-6 w-6 items-center justify-center rounded-full" style={{ background: "var(--green)", color: "#fff" }}><Check size={14} /></span>
                  : <span className="h-6 w-6 rounded-full border border-[var(--border)]" />} />
            ))}
          </SectionCard>
          <SectionCard title="App language">
            {LANG_OPTIONS.map((o) => (
              <SettingsRow key={o.value} icon={Languages} title={o.aria}
                sub="Main screens"
                onClick={() => onLang(o.value)}
                right={lang === o.value
                  ? <span className="pop flex h-6 w-6 items-center justify-center rounded-full" style={{ background: "var(--green)", color: "#fff" }}><Check size={14} /></span>
                  : <span className="h-6 w-6 rounded-full border border-[var(--border)]" />} />
            ))}
          </SectionCard>
        </>
      )}

      {page === "subscription" && (
        <>
          <section className="paywall-hero relative overflow-hidden rounded-3xl p-5 text-white">
            <span aria-hidden className="floaty absolute -right-6 -top-8 h-32 w-32 rounded-full bg-white/15" />
            <p className="relative inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.14em] text-white/85">
              <Crown size={15} /> Current plan
            </p>
            <h3 className="relative mt-1.5 font-display text-2xl font-extrabold">{profile.plan}</h3>
            <p className="relative mt-1 text-sm text-white/90">
              {pro
                ? `${profile.planCycle === "quarterly" ? "Quarterly" : "Monthly"} billing · renews automatically (simulated) · cancel anytime`
                : "Free forever — applying and discovery never cost anything."}
            </p>
            {!pro && (
              <button type="button" onClick={() => onUpgrade("general")}
                className="relative mt-4 rounded-xl bg-white px-4 py-3 text-sm font-extrabold shadow"
                style={{ color: "var(--accent)" }}>
                Start {PLAN_INFO[role].proName} membership — {inr(PLAN_INFO[role].monthly)}/month
              </button>
            )}
          </section>
          <SectionCard title="Usage this month">
            <div className="px-4 py-4">
              <UsageMeter label="Chamber AI runs" used={profile.creditsUsed} limit={profile.creditsLimit}
                hint={pro ? "Resets on your billing date." : "Free: 3 runs/month. Membership raises the cap."} />
            </div>
          </SectionCard>
          <SectionCard title="Billing history">
            {profile.billingHistory.length === 0 ? (
              <SettingsRow icon={Receipt} title="No payments yet"
                sub="Free plan" />
            ) : profile.billingHistory.map((b, i) => (
              <SettingsRow key={`${b.date}-${i}`} icon={Receipt}
                title={`${b.plan} · ${b.cycle}`}
                sub={`${fmtDate(b.date)} · ${b.status}`}
                right={<span className="font-mono2 text-sm font-bold">{b.amount ? inr(b.amount) : "—"}</span>} />
            ))}
          </SectionCard>
          {pro && (
            <button type="button" onClick={onCancelPlan} className={btnGhost} style={{ color: "var(--rose)" }}>
              Cancel membership
            </button>
          )}
          <p className="text-center text-xs text-[var(--dim)]">
            +18% GST. No deal guarantee.
          </p>
        </>
      )}

      {page === "help" && <HelpPage onNotice={onNotice} />}

      {page === "about" && (
        <>
          <SectionCard>
            <SettingsRow icon={Info} title="Chamber of Creators"
              sub="Creators and brands, direct" />
            <SettingsRow icon={BadgeCheck} title="App version"
              sub="Prototype · simulated OTP/payments"
              right={<span className="font-mono2 text-sm font-bold text-[var(--dim)]">2.0</span>} />
            <SettingsRow icon={Share2} title="Share the app"
              sub="Invite to pilot" onClick={shareApp} />
          </SectionCard>
          <RateApp onNotice={onNotice} />
          <SectionCard title="Legal">
            <SettingsRow icon={ShieldCheck} title="Privacy Policy" onClick={() => setLegal("privacy")} />
            <SettingsRow icon={FileText} title="Terms of Service" onClick={() => setLegal("terms")} />
            <SettingsRow icon={Handshake} title="Community Guidelines" onClick={() => setLegal("guidelines")} />
          </SectionCard>
        </>
      )}

      {page === "data" && (
        <section className="rise rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5">
          <Download size={28} style={{ color: "var(--accent)" }} />
          <h3 className="mt-2 font-display font-bold">Your data</h3>
          <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
            JSON export. Password excluded.
          </p>
          <button type="button" className={`${btnPrimary} mt-4`}
            style={{ background: "var(--accent)", color: "var(--on-accent)" }}
            onClick={async () => {
              try {
                downloadText(`chamber-data-${profile.chamberId}.json`, await onExport(), "application/json");
                onNotice("Downloading data.");
              } catch { onNotice("Couldn't prepare your data. Try again."); }
            }}>
            Download data
          </button>
        </section>
      )}

      {page === "delete" && (
        <DeletePage profile={profile} onDelete={onDelete} onNotice={onNotice} />
      )}
      {legal && <LegalSheet doc={legal} onClose={() => setLegal(null)} />}
    </div>
  );
}

function AccountPage({ profile, onUpdateAccount, onNotice }: {
  profile: Profile;
  onUpdateAccount: (args: { currentPassword: string; email?: string; phone?: string; newPassword?: string }) => Promise<void>;
  onNotice: (msg: string) => void;
}) {
  const [current, setCurrent] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [newPw, setNewPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (patch: { email?: string; phone?: string; newPassword?: string }, doneMsg: string) => {
    setError("");
    if (profile.hasPassword && !current) { setError("Enter your current password to confirm changes."); return; }
    setBusy(true);
    try {
      // Social-only accounts confirm with their live session; the server
      // ignores this placeholder until a password exists.
      await onUpdateAccount({ currentPassword: current || "social-login", ...patch });
      setCurrent(""); setEmail(""); setPhone(""); setNewPw("");
      onNotice(doneMsg);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save. Try again.");
    } finally { setBusy(false); }
  };

  const verified: [LucideIcon, string, string][] = [
    ...(profile.authProvider
      ? [[KeyRound, `${profile.authProvider === "instagram" ? "Instagram" : "Google"} Login`,
          "Simulated in this prototype"] as [LucideIcon, string, string]]
      : []),
    ...(profile.emailMasked
      ? [[Mail, "Email verified", profile.emailMasked] as [LucideIcon, string, string]]
      : [[Mail, "Email missing", "Add it below"] as [LucideIcon, string, string]]),
    ...(profile.phoneMasked
      ? [[Phone, "Phone verified", profile.phoneMasked] as [LucideIcon, string, string]]
      : [[Phone, "Phone missing", "Add it below"] as [LucideIcon, string, string]]),
    ...(profile.settings.instagramConnected && profile.settings.igHandle
      ? [[BadgeCheck, `Instagram linked @${profile.settings.igHandle}`,
          `Organic Score ${profile.settings.igScore} · insights simulated in this demo`] as [LucideIcon, string, string]]
      : [[BadgeCheck, "Instagram not linked yet",
          "Link it from Profile — step 2, unlocks your Organic Score"] as [LucideIcon, string, string]]),
    ...(profile.role === "BR"
      ? [[Wallet, "Direct payment", "Pay creators direct by UPI · 0%"] as [LucideIcon, string, string]]
      : []),
  ];

  return (
    <>
      <SectionCard title="Identity">
        <SettingsRow icon={BadgeCheck} title={profile.chamberId}
          sub={`${profile.role === "BR" ? "Brand" : "Creator"} Chamber ID · ${profile.city} · ${profile.category}`}
          right={<span className="rounded-full px-2.5 py-1 text-xs font-extrabold" style={{ background: "var(--green-soft)", color: "var(--green)" }}>Verified</span>} />
        {verified.map(([Icon, title, sub]) => (
          <SettingsRow key={title} icon={Icon} title={title} sub={sub}
            pending={title.endsWith("missing") || title.startsWith("Instagram not linked")}
            right={title.endsWith("missing") || title.startsWith("Instagram not linked")
              ? <PendingDot label={`${title} — pending`} />
              : <Check size={18} style={{ color: "var(--green)" }} />} />
        ))}
      </SectionCard>
      <section className="rise rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
        <h3 className="font-display font-bold">Account details</h3>
        <p className="mt-1 text-sm text-[var(--dim)]">
          {profile.hasPassword
            ? "Confirm password first."
            : `You Login with ${profile.authProvider === "instagram" ? "Instagram" : "Google"}. Add email, phone or a password to Login other ways too.`}
        </p>
        <div className="mt-3 space-y-3">
          {profile.hasPassword && (
            <Field label="Current password">
              <input aria-label="Current password" type="password" autoComplete="current-password"
                {...FIELDS.updateAccount.currentPassword} className={inputCls} value={current}
                onChange={(e) => setCurrent(e.target.value)} placeholder="Your current password" />
            </Field>
          )}
          <Field label="New email" pending={!profile.emailMasked} error="Email missing — add it to secure your account.">
            <input id="pf-email" aria-label="New email" type="email" autoComplete="email" className={inputCls}
              aria-invalid={!profile.emailMasked || undefined}
              style={!profile.emailMasked ? pendingOutline : undefined}
              {...FIELDS.updateAccount.email} value={email} onChange={(e) => setEmail(e.target.value)}
              placeholder={profile.emailMasked ?? "you@example.com"} />
          </Field>
          <button type="button" disabled={busy || !email.trim()} className={btnGhost}
            onClick={() => submit({ email: email.trim() }, "Email updated.")}>
            Update email
          </button>
          <Field label="New phone" pending={!profile.phoneMasked} error="Phone missing — add it for gig alerts.">
            <input id="pf-phone" aria-label="New phone" type="tel" autoComplete="tel" className={inputCls}
              aria-invalid={!profile.phoneMasked || undefined}
              style={!profile.phoneMasked ? pendingOutline : undefined}
              {...FIELDS.updateAccount.phone} value={phone} onChange={(e) => setPhone(e.target.value)}
              placeholder={profile.phoneMasked ?? "98765 43210"} />
          </Field>
          <button type="button" disabled={busy || phone.replace(/\D/g, "").length < 10} className={btnGhost}
            onClick={() => submit({ phone: phone.trim() }, "Phone updated.")}>
            Update phone
          </button>
          <Field label="New password">
            <input {...FIELDS.updateAccount.newPassword} aria-label="New password" type="password" autoComplete="new-password"
              className={inputCls} value={newPw}
              onChange={(e) => setNewPw(e.target.value)} placeholder="At least 8 characters" />
          </Field>
          <button type="button" disabled={busy || newPw.length < 8} className={btnPrimary}
            style={{ background: "var(--accent)", color: "var(--on-accent)" }}
            onClick={() => submit({ newPassword: newPw },
              profile.hasPassword ? "Password changed." : "Password set — email/phone Login is on.")}>
            {profile.hasPassword ? "Change password" : "Set password"}
          </button>
          {error && <p role="alert" className="text-sm font-semibold" style={{ color: "var(--rose)" }}>{error}</p>}
        </div>
      </section>
    </>
  );
}

function BlockedUsers({ blocked, names, onChange, onNotice }: {
  blocked: string[]; names: string[];
  onChange: (b: string[]) => void; onNotice: (msg: string) => void;
}) {
  const [pick, setPick] = useState("");
  const available = names.filter((n) => !blocked.includes(n));
  return (
    <SectionCard title="Blocked users">
      {blocked.length === 0 && (
        <SettingsRow icon={Ban} title="Nobody blocked"
          sub="They can’t contact you." />
      )}
      {blocked.map((name) => (
        <SettingsRow key={name} icon={Ban} title={name} sub="Blocked"
          right={
            <button type="button" onClick={() => { onChange(blocked.filter((b) => b !== name)); onNotice(`${name} unblocked.`); }}
              className="rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs font-extrabold">
              Unblock
            </button>
          } />
      ))}
      <div className="flex gap-2 px-4 py-3">
        <select aria-label="Choose someone to block" value={pick} onChange={(e) => setPick(e.target.value)}
          className="min-w-0 flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm">
          <option value="">Block someone…</option>
          {available.map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
        <button type="button" disabled={!pick}
          onClick={() => { onChange([...blocked, pick]); onNotice(`${pick} blocked safely.`); setPick(""); }}
          className="shrink-0 rounded-xl px-4 py-2.5 text-sm font-extrabold disabled:opacity-50"
          style={{ background: "var(--rose)", color: "#fff" }}>
          Block
        </button>
      </div>
    </SectionCard>
  );
}

function HelpPage({ onNotice }: { onNotice: (msg: string) => void }) {
  const [msg, setMsg] = useState("");
  const faqs: [string, string][] = [
    ["Is applying really free?", "Yes. Membership is optional."],
    ["How does payment work?", "Brand pays creator direct by UPI. 0% commission."],
    ["When is my phone number shared?", "After deal confirmation."],
    ["How do I cancel membership?", "Pricing → My Plan → Cancel."],
    ["What is Monthly Barter Match?", "Paid perk: 1 best-fit barter suggestion every month (Pro: 2, priority). Matched by preference, Organic Score + activity. Accept or skip — both sides accept before contact unlocks. Accepting earns the Barter Trusted badge + ranking boost, so better deals find you. Matches expire at month end; unused priority carries to next month. No-show? Open a dispute from the deal, and review after completion."],
    ["I have few followers. Can I join?", "Yes. Local reach matters."],
  ];
  const send = (e: FormEvent) => {
    e.preventDefault();
    if (!msg.trim()) { onNotice("Write a line about the problem first."); return; }
    setMsg("");
    onNotice("Ticket created (simulated).");
  };
  return (
    <>
      <SectionCard title="Contact">
        <SettingsRow icon={MessageCircle} title="WhatsApp support"
          sub="Mon–Sat, 10am–7pm"
          onClick={() => onNotice("Simulated here.")} />
        <SettingsRow icon={Mail} title="Email support"
          sub="hello@chamberofcreators.in · reply in 2 days"
          onClick={() => onNotice("Simulated here.")} />
      </SectionCard>
      <section className="rise rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
        <h3 className="flex items-center gap-2 font-display font-bold">
          <HelpCircle size={18} style={{ color: "var(--accent)" }} /> FAQ
        </h3>
        <div className="mt-3 space-y-2">
          {faqs.map(([q, a]) => (
            <details key={q} className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3">
              <summary className="cursor-pointer text-sm font-extrabold">{q}</summary>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--dim)]">{a}</p>
            </details>
          ))}
        </div>
      </section>
      <form onSubmit={send} className="rise rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
        <h3 className="font-display font-bold">Report a problem</h3>
        <textarea aria-label="Describe the problem" rows={3} value={msg}
          onChange={(e) => setMsg(e.target.value)}
          placeholder="What happened?"
          className={`${inputCls} mt-3`} />
        <button type="submit" className={`${btnPrimary} mt-3`}
          style={{ background: "var(--accent)", color: "var(--on-accent)" }}>
          Send to support
        </button>
      </form>
      <MemberFeedback onNotice={onNotice} />
    </>
  );
}

/* Member feedback — Profile → Help only (visitors get the Home
   Query section instead). */
function MemberFeedback({ onNotice }: { onNotice: (msg: string) => void }) {
  const [mood, setMood] = useState<"loved" | "okay" | "needs-work">("okay");
  const [category, setCategory] = useState<"idea" | "bug" | "praise" | "other">("idea");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const submit = useMutation({
    mutationFn: () => api.submitFeedback({ mood, category, message: message.trim(), page: "profile-help",
      sessionToken: (() => { try { return localStorage.getItem("coc-session") ?? ""; } catch { return ""; } })() }),
    onSuccess: () => { setSent(true); setMessage(""); onNotice("Feedback saved. Thank you — we read every one."); },
    onError: (e) => setError(e instanceof Error ? e.message : "Couldn't save. Try again."),
  });
  const chip = (active: boolean) =>
    `rounded-full px-3.5 py-2 text-[13px] font-extrabold ${active ? "" : "border border-[var(--border)] bg-[var(--bg)]"}`;
  const chipStyle = (active: boolean) => active
    ? { background: "var(--accent)", color: "#fff" } : { color: "var(--dim)" };
  return (
    <section aria-label="Feedback" className="rise rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
      <h3 className="font-display font-bold">Feedback</h3>
      <p className="mt-1 text-sm text-[var(--dim)]">How are we doing? Honest words help.</p>
      {sent ? (
        <p role="status" className="mt-3 rounded-2xl px-4 py-3 text-sm font-extrabold"
          style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
          ✓ Thank you — feedback saved.
          <button type="button" onClick={() => setSent(false)}
            className="ml-3 underline underline-offset-4">Send more</button>
        </p>
      ) : (
        <>
          <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Overall feeling">
            {([["loved", "Loved it"], ["okay", "It's okay"], ["needs-work", "Needs work"]] as const).map(([key, label]) => (
              <button key={key} type="button" aria-pressed={mood === key} onClick={() => setMood(key)}
                className={chip(mood === key)} style={chipStyle(mood === key)}>{label}</button>
            ))}
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Feedback type">
            {([["idea", "Idea"], ["bug", "Something broke"], ["praise", "Praise"], ["other", "Other"]] as const).map(([key, label]) => (
              <button key={key} type="button" aria-pressed={category === key} onClick={() => setCategory(key)}
                className={chip(category === key)} style={chipStyle(category === key)}>{label}</button>
            ))}
          </div>
          <label className="mt-3 block">
            <span className="sr-only">Your feedback</span>
            <textarea {...FIELDS.submitFeedback.message} value={message} rows={3}
              onChange={(e) => { setMessage(e.target.value); setError(""); }}
              placeholder="What worked? What didn't? What should we build next?"
              aria-label="Your feedback" className={inputCls} />
          </label>
          {error && <p role="alert" className="mt-2 text-sm font-semibold" style={{ color: "var(--rose)" }}>{error}</p>}
          <button type="button" disabled={submit.isPending}
            onClick={() => {
              if (!message.trim()) { setError("Tell us a little more — even one line helps."); return; }
              submit.mutate();
            }}
            className={`${btnPrimary} mt-3 disabled:opacity-60`}
            style={{ background: "var(--accent)", color: "var(--on-accent)" }}>
            {submit.isPending ? "Sending…" : "Send feedback"}
          </button>
        </>
      )}
    </section>
  );
}

function RateApp({ onNotice }: { onNotice: (msg: string) => void }) {
  const [stars, setStars] = useState(0);
  return (
    <section className="rise rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 text-center">
      <h3 className="font-display font-bold">Rate Chamber</h3>
      <p className="mt-1 text-sm text-[var(--dim)]">Rate your experience.</p>
      <div className="mt-3 flex justify-center gap-1.5" role="group" aria-label="Rate the app from 1 to 5 stars">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" aria-label={`${n} star${n === 1 ? "" : "s"}`} aria-pressed={stars === n}
            onClick={() => { setStars(n); onNotice(`Thanks for the ${n}-star rating!`); }}
            className="flex h-11 w-11 items-center justify-center rounded-full">
            <span key={String(stars >= n)} className={stars >= n ? "pop inline-flex" : "inline-flex"}>
              <Star size={28} fill={stars >= n ? "var(--gold)" : "none"}
                style={{ color: stars >= n ? "var(--gold)" : "var(--dim)" }} />
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

function DeletePage({ profile, onDelete, onNotice }: {
  profile: Profile;
  onDelete: (password: string) => Promise<void>;
  onNotice: (msg: string) => void;
}) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <section className="rise rounded-[var(--radius)] border p-5"
      style={{ borderColor: "var(--rose)", background: "var(--surface)" }}>
      <Trash2 size={28} style={{ color: "var(--rose)" }} />
      <h3 className="mt-2 font-display text-lg font-extrabold">Delete {profile.chamberId} permanently?</h3>
      <ul className="mt-2 space-y-1.5 text-sm text-[var(--dim)]">
        {[
          "Profile and C-Card removed",
          "Saved items cleared",
          "This cannot be undone",
        ].map((line) => (
          <li key={line} className="flex gap-2"><Check size={15} className="mt-0.5 shrink-0" style={{ color: "var(--rose)" }} />{line}</li>
        ))}
      </ul>
      <div className="mt-4 space-y-3">
        {profile.hasPassword ? (
          <Field label="Password">
            <input aria-label="Password to confirm deletion" type="password" autoComplete="current-password"
              {...FIELDS.deleteAccount.password} className={inputCls} value={password}
              onChange={(e) => setPassword(e.target.value)} placeholder="Your password" />
          </Field>
        ) : (
          <Field label={`Type ${profile.authProvider === "instagram" ? "Instagram" : "Google"} to confirm`}>
            <input aria-label="Type provider name to confirm deletion" autoComplete="off"
              className={inputCls} value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={profile.authProvider === "instagram" ? "Instagram" : "Google"} />
          </Field>
        )}
        <label className="flex cursor-pointer items-start gap-2.5 text-sm font-semibold">
          <Toggle checked={confirm} onChange={setConfirm} label="I understand this is permanent" />
          <span>I understand this is permanent</span>
        </label>
        {error && <p role="alert" className="text-sm font-semibold" style={{ color: "var(--rose)" }}>{error}</p>}
        <button type="button" disabled={busy || !password || !confirm}
          className="w-full rounded-xl px-4 py-3.5 text-sm font-extrabold disabled:opacity-50"
          style={{ background: "var(--rose)", color: "#fff" }}
          onClick={async () => {
            setBusy(true); setError("");
            try { await onDelete(password); onNotice("Account deleted."); }
            catch (e) { setError(e instanceof Error ? e.message : "Couldn't delete. Try again."); }
            finally { setBusy(false); }
          }}>
          {busy ? "Deleting…" : "Delete my account"}
        </button>
      </div>
    </section>
  );
}
