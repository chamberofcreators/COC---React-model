import type { ApiResponse } from "./api";
import type { api } from "./api";

export type State = ApiResponse<typeof api, "getState">;
export type Creator = State["creators"][number];
export type Business = State["businesses"][number];
export type Brief = State["briefs"][number];
export type Deal = State["deals"][number];
export type Post = State["posts"][number];
export type AppNotification = State["notifications"][number];

/* Pan-India state → cities. Demo data is Bengaluru/Karnataka; every
   state is selectable at sign-up, in profile and in Find, and Find
   filters on the stored state (empty states say so honestly). */
export const STATE_CITIES: Record<string, string[]> = {
  "Andhra Pradesh": ["Visakhapatnam", "Vijayawada", "Guntur", "Nellore", "Tirupati"],
  "Arunachal Pradesh": ["Itanagar"],
  "Assam": ["Guwahati", "Dibrugarh", "Silchar"],
  "Bihar": ["Patna", "Gaya", "Muzaffarpur"],
  "Chhattisgarh": ["Raipur", "Bhilai", "Bilaspur"],
  "Goa": ["Panaji", "Margao", "Vasco da Gama"],
  "Gujarat": ["Ahmedabad", "Surat", "Vadodara", "Rajkot"],
  "Haryana": ["Gurugram", "Faridabad", "Panipat", "Ambala"],
  "Himachal Pradesh": ["Shimla", "Dharamshala"],
  "Jharkhand": ["Ranchi", "Jamshedpur", "Dhanbad"],
  "Karnataka": ["Bengaluru", "Mysuru", "Hubballi", "Hospete", "Mangaluru", "Belagavi", "Kalaburagi", "Davanagere"],
  "Kerala": ["Kochi", "Thiruvananthapuram", "Kozhikode", "Thrissur"],
  "Madhya Pradesh": ["Indore", "Bhopal", "Jabalpur", "Gwalior"],
  "Maharashtra": ["Mumbai", "Pune", "Nagpur", "Nashik", "Aurangabad"],
  "Manipur": ["Imphal"],
  "Meghalaya": ["Shillong"],
  "Mizoram": ["Aizawl"],
  "Nagaland": ["Kohima", "Dimapur"],
  "Odisha": ["Bhubaneswar", "Cuttack", "Rourkela"],
  "Punjab": ["Ludhiana", "Amritsar", "Jalandhar", "Patiala"],
  "Rajasthan": ["Jaipur", "Jodhpur", "Udaipur", "Kota"],
  "Sikkim": ["Gangtok"],
  "Tamil Nadu": ["Chennai", "Coimbatore", "Madurai", "Tiruchirappalli", "Salem"],
  "Telangana": ["Hyderabad", "Warangal", "Nizamabad"],
  "Tripura": ["Agartala"],
  "Uttar Pradesh": ["Lucknow", "Kanpur", "Agra", "Varanasi", "Noida", "Meerut"],
  "Uttarakhand": ["Dehradun", "Haridwar", "Haldwani"],
  "West Bengal": ["Kolkata", "Howrah", "Durgapur", "Siliguri"],
  "Andaman and Nicobar Islands": ["Port Blair"],
  "Chandigarh": ["Chandigarh"],
  "Dadra and Nagar Haveli and Daman and Diu": ["Daman", "Silvassa"],
  "Delhi": ["New Delhi", "Delhi"],
  "Jammu and Kashmir": ["Srinagar", "Jammu"],
  "Ladakh": ["Leh"],
  "Lakshadweep": ["Kavaratti"],
  "Puducherry": ["Puducherry"],
};
export const STATES = Object.keys(STATE_CITIES);
export const citiesForState = (state: string): string[] =>
  STATE_CITIES[state] ?? [];
export const stateForCity = (city: string): string =>
  STATES.find((st) => (STATE_CITIES[st] ?? []).includes(city)) ?? "Karnataka";
export const CITIES = STATE_CITIES["Karnataka"] ?? [];
/* Pan-India languages: every scheduled language + English/Hinglish.
   Kannada stays first (Bengaluru pilot default); the rest alphabetical. */
export const LANGUAGES = [
  "Kannada", "Assamese", "Bengali", "Bodo", "Dogri", "English", "Gujarati",
  "Hindi", "Hinglish", "Kashmiri", "Konkani", "Maithili", "Malayalam",
  "Manipuri", "Marathi", "Nepali", "Odia", "Punjabi", "Sanskrit",
  "Santali", "Sindhi", "Tamil", "Telugu", "Urdu",
];
export const CATEGORIES = ["Food", "Fashion", "Beauty", "Fitness", "Travel", "Tech", "Comedy", "Lifestyle", "Education", "Auto", "Dance", "Sports"];

export type Gender = "female" | "male" | "non-binary" | "prefer-not-to-say";
export const GENDER_OPTIONS: { value: Gender; label: string }[] = [
  { value: "female", label: "Female" },
  { value: "male", label: "Male" },
  { value: "non-binary", label: "Non-binary" },
  { value: "prefer-not-to-say", label: "Prefer not to say" },
];
export const genderLabel = (g: Gender | null | undefined): string | null =>
  GENDER_OPTIONS.find((o) => o.value === g)?.label ?? null;
/** Gender as others may see it: only when the person chose to show it, and
 *  "Prefer not to say" is never displayed. Returns null when private. */
export const shownGender = (g: Gender | null | undefined, show: boolean): string | null =>
  show && g && g !== "prefer-not-to-say" ? genderLabel(g) : null;

export const inr = (n: number) => "₹" + n.toLocaleString("en-IN");

/* Every share/download carries Chamber credit (small footer, never
   covering content — paid brand kit keeps it too). */
export const BRAND_CREDIT = "Created with Chamber of Creators · https://chamberofcreators.in";
export const withBrandCredit = (text: string) =>
  text.includes("Created with Chamber of Creators") ? text : `${text.trimEnd()}\n\n${BRAND_CREDIT}`;

/* Brand Kit (Profile → Brand Kit): custom colours/logo/font/name/handle
   are a membership feature; templates are free. Whatever is applied
   auto-applies to every tool and export. Saved on the account. */
export type BrandKit = {
  primary: string; secondary: string; font: string; logo: string;
  name: string; handle: string;
  /* Professional display options */
  tagline?: string; logoShape?: "rounded" | "circle" | "square";
  showHandle?: boolean; showHex?: boolean;
};
/* Professional font library for Brand Kit + tool templates. Webfonts
   load in theme.css; system stacks stay as fallbacks (and keep older
   saved kits working). `hint` says where each font shines. */
export const BRAND_FONTS = [
  { label: "Chamber Sans", value: "'Sora', system-ui, sans-serif", hint: "Modern · all-round" },
  { label: "Elegant Serif", value: "'Playfair Display', Georgia, serif", hint: "Premium · cafés, weddings" },
  { label: "Classic Serif", value: "Georgia, serif", hint: "Trust · documents" },
  { label: "Friendly Round", value: "'Poppins', system-ui, sans-serif", hint: "Shops · offers" },
  { label: "Clean Sans", value: "system-ui, sans-serif", hint: "Simple · invoices" },
  { label: "Editorial", value: "'Lora', Georgia, serif", hint: "Stories · media kits" },
  { label: "Bold Poster", value: "'Oswald', system-ui, sans-serif", hint: "Posters · headlines" },
  { label: "Tech Mono", value: "'JetBrains Mono', ui-monospace, monospace", hint: "Rates · numbers" },
  { label: "Handwritten", value: "'Caveat', cursive", hint: "Personal · notes" },
  { label: "Typewriter", value: "'Courier New', monospace", hint: "Retro · menus" },
] as const;
export const brandFontLabel = (value: string): string =>
  BRAND_FONTS.find((f) => f.value === value)?.label ?? "Custom font";
export const BRAND_TEMPLATES: { name: string; primary: string; secondary: string; font: string }[] = [
  { name: "Marigold", primary: "#c2410c", secondary: "#f97316", font: "Georgia, serif" },
  { name: "Ink Plum", primary: "#111111", secondary: "#f97316", font: "system-ui, sans-serif" },
  { name: "Leaf", primary: "#14532d", secondary: "#facc15", font: "system-ui, sans-serif" },
  { name: "Rose", primary: "#881337", secondary: "#fed7aa", font: "Georgia, serif" },
  { name: "Cream Café", primary: "#ffffff", secondary: "#c2410c", font: "Georgia, serif" },
  { name: "Midnight", primary: "#111111", secondary: "#a3a3a3", font: "'Courier New', monospace" },
];
export type BrandMode = "kit" | "none" | `template:${string}`;
const lsGet = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* full/private */ } };

export function readBrandKit(): BrandKit | null {
  try {
    const kit = JSON.parse(lsGet("coc-brand-kit") ?? "null") as Partial<BrandKit> | null;
    return kit && kit.primary
      ? { primary: kit.primary, secondary: kit.secondary ?? "#f97316", font: kit.font ?? "Georgia, serif",
          logo: kit.logo ?? "", name: kit.name ?? "", handle: kit.handle ?? "",
          tagline: kit.tagline ?? "", logoShape: kit.logoShape ?? "rounded",
          showHandle: kit.showHandle ?? true, showHex: kit.showHex ?? true }
      : null;
  } catch { return null; }
}
export function readBrandMode(): BrandMode {
  const m = lsGet("coc-brand-mode");
  if (m === "kit" || m === "none" || m?.startsWith("template:")) return m as BrandMode;
  return readBrandKit() ? "kit" : "none";
}
/* Resolve what actually applies right now (custom kit only for members)
   and snapshot it so exports can read it without knowing the plan. */
export function syncBrandApplied(isPro: boolean): BrandKit | null {
  const mode = readBrandMode();
  const kit = readBrandKit();
  let applied: BrandKit | null = null;
  if (mode === "kit" && isPro && kit) applied = kit;
  else if (mode.startsWith("template:")) {
    const t = BRAND_TEMPLATES.find((x) => x.name === mode.slice(9));
    if (t) applied = { ...t, logo: "", name: isPro ? kit?.name ?? "" : "", handle: isPro ? kit?.handle ?? "" : "",
      tagline: isPro ? kit?.tagline ?? "" : "", logoShape: kit?.logoShape ?? "rounded",
      showHandle: kit?.showHandle ?? true, showHex: kit?.showHex ?? true };
  }
  lsSet("coc-brand-applied", JSON.stringify(applied));
  try { window.dispatchEvent(new Event("coc-brand-changed")); } catch { /* SSR */ }
  return applied;
}
export function readAppliedBrand(): BrandKit | null {
  try {
    const kit = JSON.parse(lsGet("coc-brand-applied") ?? "null") as BrandKit | null;
    return kit && kit.primary ? kit : null;
  } catch { return null; }
}
/* The account is the source of truth (server saveBrandKit); this
   device copy is a cache so tools/exports can read it synchronously.
   Saving dispatches coc-brand-save, which App persists to the account
   when signed in. */
export function saveBrandKit(kit: BrandKit, isPro: boolean) {
  /* Saving a custom kit is paid-only; free gets preset palettes. */
  if (!isPro) return;
  lsSet("coc-brand-kit", JSON.stringify(kit));
  lsSet("coc-brand-mode", "kit");
  syncBrandApplied(isPro);
  try { window.dispatchEvent(new Event("coc-brand-save")); } catch { /* SSR */ }
}
export function setBrandMode(mode: BrandMode, isPro: boolean) {
  lsSet("coc-brand-mode", mode);
  syncBrandApplied(isPro);
  try { window.dispatchEvent(new Event("coc-brand-save")); } catch { /* SSR */ }
}
/* Hydrate the device cache from the account copy on sign-in, so the
   kit follows the member across devices. Server wins. */
export function hydrateBrandKit(
  account: { kit: BrandKit | null; mode: string } | null | undefined,
  isPro: boolean,
) {
  if (!account) return;
  const localKit = readBrandKit();
  const localMode = readBrandMode();
  const sameKit = JSON.stringify(localKit) === JSON.stringify(account.kit);
  if (sameKit && localMode === account.mode) { syncBrandApplied(isPro); return; }
  if (account.kit) lsSet("coc-brand-kit", JSON.stringify(account.kit));
  else { try { localStorage.removeItem("coc-brand-kit"); } catch { /* private */ } }
  lsSet("coc-brand-mode", account.mode || "none");
  syncBrandApplied(isPro);
}
export const brandHeader = (kit: BrandKit | null): string =>
  !kit ? "" : [kit.name.trim(),
    kit.handle.trim() ? `chamberofcreators.in/@${kit.handle.trim().replace(/^@/, "")}` : ""]
    .filter(Boolean).join("\n");
export const compact = (n: number) =>
  n >= 100000 ? `${(n / 100000).toFixed(1).replace(/\.0$/, "")}L`
  : n >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k`
  : String(n);

export const fmtDate = (iso: string) => {
  const d = new Date(`${iso}T00:00:00`);
  return Number.isNaN(d.getTime()) ? iso
    : d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
};

export const initials = (name: string) =>
  name.split(" ").map((w) => w[0] ?? "").slice(0, 2).join("").toUpperCase();

const AVATAR_HUES = [252, 18, 152, 340, 205, 32, 280, 96, 0, 175];
export const avatarColor = (name: string) => {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % 997;
  return `hsl(${AVATAR_HUES[h % AVATAR_HUES.length]} 55% 42%)`;
};

export const DEAL_STEPS = [
  { key: "brief", label: "Brief sent" },
  { key: "accepted", label: "Accepted" },
  { key: "submitted", label: "Content submitted" },
  { key: "approved", label: "Approved" },
  { key: "posted", label: "Posted" },
  { key: "paid", label: "Paid" },
] as const;

/* 15 Gallery Editions — the first 4 are free on the Free Creator Pack,
   the rest unlock on Pro (see FREE_CARD_EDITIONS). Edition 0 is the
   DEFAULT and is exactly the home-page demo card: black → charcoal →
   burnt-orange ink gradient (same as --ink-card), white text, peach
   accent. A saved card therefore looks like the home preview unless
   the member picks another colour below. */
export const CARD_TEMPLATES = [
  { name: "Chamber Ink", bg: "linear-gradient(135deg, #111111 0%, #262626 48%, #9a3412 110%)", fg: "#ffffff", accent: "#fdba74" },
  { name: "Midnight Obsidian", bg: "#14100e", fg: "#f7efe7", accent: "#ff7a4d" },
  { name: "Terracotta Warmth", bg: "#fdf0e6", fg: "#431407", accent: "#c2410c" },
  { name: "Sage Studio", bg: "#f2f5f0", fg: "#1e2b1e", accent: "#4d7c4d" },
  { name: "Chamber Indigo", bg: "#171717", fg: "#f2f0fa", accent: "#a99bff" },
  { name: "Rose Studio", bg: "#fff1f2", fg: "#4c0519", accent: "#c2410c" },
  { name: "Forest", bg: "#14231a", fg: "#e7f2e9", accent: "#7fc98f" },
  { name: "Ocean", bg: "#0b2239", fg: "#e6f2fb", accent: "#5fb3e8" },
  { name: "Sandstone", bg: "#f5e6c8", fg: "#3b2a10", accent: "#92600a" },
  { name: "Plum", bg: "#2e1065", fg: "#f3efff", accent: "#c4b5fd" },
  { name: "Charcoal Gold", bg: "#18181b", fg: "#f4f4f5", accent: "#f97316" },
  { name: "Sky Paper", bg: "#eff6ff", fg: "#172554", accent: "#2563eb" },
  { name: "Maroon", bg: "#3d0a14", fg: "#fdeef1", accent: "#fed7aa" },
  { name: "Lime Ink", bg: "#1a2e05", fg: "#f0f7e0", accent: "#d4d4d4" },
  { name: "Stone Mono", bg: "#e7e5e0", fg: "#1c1917", accent: "#57534e" },
];
export const FREE_CARD_EDITIONS = 4;

export type Profile = NonNullable<State["profile"]>;
export type AccountSettings = Profile["settings"];
export type PlanName = Profile["plan"];

/** Free tier stays genuinely useful: unlimited applying + discovery,
 *  0% UPI commission, 5 deal sheets/mo, 3 Chamber AI runs/mo, 4 C-Card
 *  editions. Paid plans add tools/visibility at natural value moments. */
export const FREE_SHORTLIST_LIMIT = 10;
export const isProPlan = (plan: PlanName | string | undefined) =>
  plan === "Pro Lite" || plan === "Pro" || plan === "Growth" || plan === "Pro Brand" ||
  plan === "Pro Studio" || plan === "Agency & Roster" ||
  plan === "Creator Pro Lite" || plan === "Local Growth";
export const isFreePlan = (plan: PlanName | string | undefined) =>
  !plan || plan.startsWith("Free") || plan === "Starter Free";

/* Pending profile items — the small red dot on the profile DP and
   beside each unfinished item inside Profile. Only real, actionable
   gaps count: a skipped Instagram link is a choice (portfolio-first),
   and Brand Kit saving is paid-only, so free plans never get nagged. */
export type PendingKey = "profile" | "instagram" | "ccard" | "upi" | "brandkit" | "account";

/* Exact next actions for the Profile checklist: one row per missing
   thing, each with a short error-style message and the fix to tap.
   Same conditions drive the red dots (profilePending), so checklist,
   dots and field outlines all clear together when done. Rate card and
   UPI are optional suggestions only — no error, no red dot. */
export type ChecklistKey =
  | "tagline" | "area" | "services" | "rates" | "samples"
  | "instagram" | "handle" | "upi" | "brandkit" | "email" | "phone";
export type ChecklistItem = {
  key: ChecklistKey; group: PendingKey;
  /** Short error message, e.g. "Instagram not linked". */
  label: string;
  /** The fix, e.g. "Link now". */
  action: string;
  /** Optional suggestion only (rate card, UPI) — never a pending
      error, never a red dot. */
  optional?: boolean;
};
export function profileChecklist(
  p: Profile | null | undefined, isPro: boolean,
): ChecklistItem[] {
  if (!p) return [];
  const out: ChecklistItem[] = [];
  if (!p.tagline.trim()) out.push({ key: "tagline", group: "profile", label: "Tagline missing", action: "Add tagline" });
  /* Location: state + city is enough. Area is optional everywhere —
     a quiet suggestion only, never a pending error or red dot. */
  if (!p.area.trim()) out.push({ key: "area", group: "profile", label: "Add area (optional)", action: "Choose area", optional: true });
  if (p.role === "CR" && p.services.length === 0) {
    out.push({ key: "services", group: "profile", label: "No services picked", action: "Pick services" });
  }
  if (p.role === "CR" && p.serviceRates.length === 0) {
    out.push({ key: "rates", group: "profile", label: "Add a rate card (optional)", action: "Add rates", optional: true });
  }
  if (p.role === "CR" && p.portfolioSamples.length === 0) {
    out.push({ key: "samples", group: "profile", label: "No portfolio samples", action: "Add a sample" });
  }
  if (!(p.settings.instagramConnected && p.settings.igHandle) && !p.settings.igSkipped) {
    out.push({ key: "instagram", group: "instagram", label: "Instagram not linked", action: "Link now" });
  }
  if (!p.handle) out.push({ key: "handle", group: "ccard", label: "Handle not claimed", action: "Claim handle" });
  if (p.role === "CR" && !p.upiId) out.push({ key: "upi", group: "upi", label: "Add UPI ID (optional)", action: "Add UPI", optional: true });
  if (isPro && !readBrandKit()) out.push({ key: "brandkit", group: "brandkit", label: "Brand Kit not saved", action: "Save Brand Kit" });
  if (!p.emailMasked) out.push({ key: "email", group: "account", label: "Email missing", action: "Add email" });
  if (!p.phoneMasked) out.push({ key: "phone", group: "account", label: "Phone missing", action: "Add phone" });
  return out;
}

const PENDING_LABELS: Record<PendingKey, string> = {
  profile: "Complete your profile", instagram: "Link Instagram",
  ccard: "Claim your C-Card handle", upi: "Add UPI ID",
  brandkit: "Save your Brand Kit", account: "Add email / phone",
};
export function profilePending(
  p: Profile | null | undefined, isPro: boolean,
): { key: PendingKey; label: string }[] {
  const seen = new Set<PendingKey>();
  const out: { key: PendingKey; label: string }[] = [];
  for (const item of profileChecklist(p, isPro)) {
    if (item.optional) continue; // suggestions never raise a red dot
    if (seen.has(item.group)) continue;
    seen.add(item.group);
    out.push({ key: item.group, label: PENDING_LABELS[item.group] });
  }
  return out;
}

export type BillingCycle = "monthly" | "quarterly" | "annual";
export type PlanDef = {
  name: PlanName; monthly: number; credits: number; blurb: string;
  persona: string;
  points: string[]; cta: string; featured?: boolean;
};
/* Aligned pricing: Quarterly = 10% off, Annual = 20% off (per-month). */
export const cyclePerMonth = (monthly: number, cycle: BillingCycle) =>
  cycle === "monthly" ? monthly : Math.round(monthly * (cycle === "quarterly" ? 0.9 : 0.8));
export const cycleMonths = (cycle: BillingCycle) =>
  cycle === "monthly" ? 1 : cycle === "quarterly" ? 3 : 12;

/* Chamber Membership — a monthly membership fee for tools and
   visibility, never a commission. Creators and brands each get a free
   pack plus two paid tiers. Quarterly = 10% off, annual = 20% off. */
export const CREATOR_PLANS: PlanDef[] = [
  {
    name: "Free Creator Pack", monthly: 0, credits: 3,
    blurb: "Free forever · 0% commission", cta: "Claim free pack",
    persona: "For starting out.",
    points: ["Apply free, unlimited", "Profile + basic C-Card",
      "Free tools + community", "Saved items",
      "3 AI runs / month", "5 document creations/day · 3 saved per tool"],
  },
  {
    name: "Pro Lite", monthly: 149, credits: 30, featured: true,
    blurb: "Monthly · cancel anytime", cta: "Start Pro Lite",
    persona: "For part-time creators.",
    points: ["1 Monthly Barter Match / month", "30 AI runs / month", "Unlimited documents · 5 saved per tool",
      "All C-Card editions", "Priority gig alerts + WhatsApp",
      "Brand Kit: save logo, colours & font", "Basic analytics"],
  },
  {
    name: "Pro", monthly: 299, credits: 150,
    blurb: "Monthly · cancel anytime", cta: "Start Pro",
    persona: "For full-time creators.",
    points: ["2 Monthly Barter Matches · priority", "Everything in Pro Lite · 10 saved per tool", "150 AI runs / month",
      "Featured badge + top search", "Brand Kit auto-applies to all tools",
      "Rate optimiser + advanced insights", "WhatsApp + priority support"],
  },
];
export const BRAND_PLANS: PlanDef[] = [
  {
    name: "Free Brand Pack", monthly: 0, credits: 3,
    blurb: "Free forever · 0% commission", cta: "Claim free pack",
    persona: "For trying Chamber.",
    points: ["2 gigs / month", "Shortlist up to 10",
      "3 AI runs / month", "5 document creations/day · 3 saved per tool",
      "Preset palettes only", "In-app alerts · WhatsApp on paid"],
  },
  {
    name: "Growth", monthly: 499, credits: 50, featured: true,
    blurb: "Monthly · cancel anytime", cta: "Start Growth",
    persona: "For regular hiring.",
    points: ["1 Monthly Barter Match / month", "10 gigs + 2 featured / month", "50 AI runs / month",
      "Applicant filters", "Brand Kit: save logo, colours & font",
      "WhatsApp alerts · Analytics", "Unlimited documents · 5 saved per tool"],
  },
  {
    name: "Pro Brand", monthly: 999, credits: 200,
    blurb: "Monthly · cancel anytime", cta: "Start Pro Brand",
    persona: "For multi-location brands.",
    points: ["2 Monthly Barter Matches · priority", "Unlimited gigs + 8 featured / month", "200 AI runs / month",
      "Team of 5 + multi-location", "Full Brand Kit, auto-applies everywhere",
      "10 saved per tool · Campaign analytics", "WhatsApp + priority support"],
  },
];
export const PLANS: PlanDef[] = CREATOR_PLANS;
export const plansForRole = (role: "CR" | "BR"): PlanDef[] =>
  role === "BR" ? BRAND_PLANS : CREATOR_PLANS;

/* Monthly membership limits (Infinity = unlimited). Applying to gigs
   and contact after a confirmed deal are never limited, on any plan. */
export const PLAN_LIMITS: Record<string, {
  ai: number; gigs: number; featuredGigs: number; dealSheets: number; shortlist: number;
}> = {
  "Free Creator Pack": { ai: 3, gigs: Infinity, featuredGigs: 0, dealSheets: 5, shortlist: 10 },
  "Pro Lite": { ai: 30, gigs: Infinity, featuredGigs: 0, dealSheets: Infinity, shortlist: Infinity },
  "Pro": { ai: 150, gigs: Infinity, featuredGigs: 0, dealSheets: Infinity, shortlist: Infinity },
  "Free Brand Pack": { ai: 3, gigs: 2, featuredGigs: 0, dealSheets: 5, shortlist: 10 },
  "Growth": { ai: 50, gigs: 10, featuredGigs: 2, dealSheets: Infinity, shortlist: Infinity },
  "Pro Brand": { ai: 200, gigs: Infinity, featuredGigs: 8, dealSheets: Infinity, shortlist: Infinity },
};
export const planLimits = (plan: string | undefined) =>
  PLAN_LIMITS[plan ?? ""] ?? PLAN_LIMITS["Free Creator Pack"]!;

export const PLAN_INFO: Record<"CR" | "BR", {
  freeName: string; proName: PlanName; monthly: number; quarterly: number; annual: number; credits: number;
}> = {
  CR: { freeName: "Free Creator Pack", proName: "Pro Lite", monthly: 149, quarterly: 134, annual: 119, credits: 30 },
  BR: { freeName: "Free Brand Pack", proName: "Growth", monthly: 499, quarterly: 449, annual: 399, credits: 50 },
};

/** AI quota label: paid plans are unlimited. */
export const aiQuotaLabel = (used: number, limit: number) =>
  limit > 9000 ? "Unlimited AI" : `${used} / ${limit} AI runs used`;
export const aiRunsLeft = (used: number, limit: number) =>
  limit > 9000 ? "Unlimited" : `${Math.max(0, limit - used)} left`;

/* Every individual creator — not only influencers. Craft is what you do;
   category above stays the topic/niche you serve. */
export const CRAFTS: { name: string; short: string; services: string[]; sampleTypes: string[] }[] = [
  { name: "Social / Reels", short: "Reels", services: ["Reels", "Stories", "UGC", "Live sessions"], sampleTypes: ["Reel", "Story set", "UGC video"] },
  { name: "Design", short: "Design", services: ["Logo & branding", "Menu design", "Packaging", "Social creatives"], sampleTypes: ["Logo", "Menu", "Packaging", "Brand kit"] },
  { name: "Photography", short: "Photo", services: ["Wedding photography", "Product shoot", "Portraits", "Event photography"], sampleTypes: ["Wedding set", "Product shoot", "Portrait"] },
  { name: "Videography", short: "Video", services: ["Wedding film", "Brand film", "Event coverage", "Reels shoot"], sampleTypes: ["Wedding film", "Brand film", "Event film"] },
  { name: "Editing", short: "Editing", services: ["Reel editing", "YouTube editing", "Wedding film edit", "Colour grading"], sampleTypes: ["Edited reel", "YouTube edit", "Film edit"] },
  { name: "Art", short: "Art", services: ["Murals", "Illustration", "Custom portraits", "Tattoo art"], sampleTypes: ["Mural", "Illustration", "Portrait art"] },
  { name: "Music", short: "Music", services: ["Jingles", "Live performance", "Background score", "Voice-over"], sampleTypes: ["Jingle", "Live set", "Score"] },
  { name: "Writing", short: "Writing", services: ["Brand copy", "Reel scripts", "Caption packs", "Anchoring scripts"], sampleTypes: ["Menu copy", "Script", "Caption pack"] },
  { name: "Makeup & Styling", short: "Makeup", services: ["Bridal makeup", "Party makeup", "Shoot styling", "Hair styling"], sampleTypes: ["Bridal look", "Shoot styling", "Party look"] },
  { name: "Animation", short: "Animation", services: ["Explainer animation", "Logo animation", "Motion graphics", "2D animation"], sampleTypes: ["Explainer", "Logo animation", "Motion pack"] },
  { name: "Dance", short: "Dance", services: ["Choreography", "Dance covers", "Wedding sangeet", "Classes"], sampleTypes: ["Choreography", "Dance cover"] },
  { name: "Podcast & Anchoring", short: "Podcast", services: ["Podcasting", "Event anchoring", "Modelling", "Voice acting"], sampleTypes: ["Podcast episode", "Anchoring clip", "Modelling set"] },
];
export const CRAFT_NAMES = CRAFTS.map((c) => c.name);
export const craftServices = (craft: string) =>
  CRAFTS.find((c) => c.name === craft)?.services ?? [];
export const craftSampleTypes = (craft: string) =>
  CRAFTS.find((c) => c.name === craft)?.sampleTypes ?? ["Sample"];
export const isSocialCraft = (craft: string | undefined) =>
  !craft || craft === "Social / Reels";
export const BLR_AREAS = [
  "Indiranagar", "Koramangala", "HSR Layout", "Electronic City", "Whitefield",
  "Malleshwaram", "JP Nagar", "Hebbal", "Jayanagar", "MG Road",
];
/** Lowest listed rate across the per-service rate card (falls back to reel). */
export const lowestRate = (c: { reelPrice: number; serviceRates?: { price: number }[] }) =>
  Math.min(c.reelPrice, ...(c.serviceRates ?? []).map((r) => r.price).filter((n) => n > 0));
