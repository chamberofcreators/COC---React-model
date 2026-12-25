import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { and, asc, desc, eq } from "drizzle-orm";
import * as schema from "./schema";
import { BRIEFS, BUSINESSES, CREATORS, DEALS } from "./demo";
import { istDateKey, tipForDate, tipTimestamp } from "./tips";

const ok = z.object({ ok: z.literal(true) });

const gender = z.enum(["female", "male", "non-binary", "prefer-not-to-say"]);

export const settingsSchema = z.object({
  notifyBriefs: z.boolean(), notifyDeals: z.boolean(),
  notifyChat: z.boolean(), notifyOffers: z.boolean(),
  profileVisibility: z.enum(["public", "members", "hidden"]),
  showPhone: z.boolean(), showEmail: z.boolean(), discoverable: z.boolean(),
  blockedUsers: z.array(z.string().max(80)).max(50),
  theme: z.enum(["light", "dark", "system"]),
  whatsappAlerts: z.boolean(), pushAlerts: z.boolean(), emailAlerts: z.boolean(),
  manualVerify: z.enum(["none", "pending", "verified"]),
  manualVerifyDate: z.string().max(20),
  instagramConnected: z.boolean(),
  igHandle: z.string().max(40), igFollowers: z.number().int().min(0).max(100000000),
  igReach7d: z.number().int().min(0).max(100000000), igEngagement: z.number().min(0).max(100),
  igAudienceCity: z.string().max(40), igAudienceCityPct: z.number().int().min(0).max(100),
  igAudienceLangPct: z.number().int().min(0).max(100), igScore: z.number().int().min(0).max(100),
  igSyncedAt: z.string().max(40), igSkipped: z.boolean(),
  foundingBadge: z.boolean(),
  trustedContact: z.string().max(80),
});
export type AccountSettings = z.infer<typeof settingsSchema>;
const DEFAULT_SETTINGS: AccountSettings = {
  notifyBriefs: true, notifyDeals: true, notifyChat: true, notifyOffers: false,
  profileVisibility: "public", showPhone: false, showEmail: false,
  discoverable: true, blockedUsers: [], theme: "light", // new users start light
  whatsappAlerts: true, pushAlerts: true, emailAlerts: false,
  manualVerify: "none", manualVerifyDate: "",
  instagramConnected: false, foundingBadge: false, trustedContact: "",
  igHandle: "", igFollowers: 0, igReach7d: 0, igEngagement: 0,
  igAudienceCity: "", igAudienceCityPct: 0, igAudienceLangPct: 0,
  igScore: 0, igSyncedAt: "", igSkipped: false,
};
function parseSettings(raw: string): AccountSettings {
  try {
    const parsed = settingsSchema.partial().parse(JSON.parse(raw));
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch { return DEFAULT_SETTINGS; }
}
/* Trust fields are never client-writable: verification status, Instagram
   link + insights/score and badges are set only by server actions
   (linkInstagram / submitManualVerification), so nobody can self-verify
   or inflate their score through updateSettings. */
const PROTECTED_SETTINGS = [
  "manualVerify", "manualVerifyDate", "instagramConnected", "igHandle",
  "igFollowers", "igReach7d", "igEngagement", "igAudienceCity",
  "igAudienceCityPct", "igAudienceLangPct", "igScore", "igSyncedAt",
  "foundingBadge",
] as const;
/* Simulated Instagram insights, derived on the server from the handle
   (same deterministic demo maths the client previews) — the stored
   score is always this server value, never a client-supplied number. */
function deriveIgInsights(handle: string, city: string) {
  let h = 7;
  for (const ch of handle.toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) % 100003;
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

const planName = z.enum(["Free Creator Pack", "Pro Lite", "Pro", "Free Brand Pack", "Growth", "Pro Brand"]);
type PlanNameT = z.infer<typeof planName>;
/* Chamber Membership AI quotas (monthly caps): Free 3, Pro Lite 30,
   Pro 150, Growth 50, Pro Brand 200. */
const PLAN_CREDITS: Record<PlanNameT, number> = {
  "Free Creator Pack": 3, "Pro Lite": 30, "Pro": 150,
  "Free Brand Pack": 3, "Growth": 50, "Pro Brand": 200,
};
const isPaidPlan = (planRaw: string) => !normalizePlan(planRaw).startsWith("Free");
/* Membership is per side. The active side's plan/cycle/credits are
   derived from the per-side columns; a Creator plan can never unlock
   Brand limits or the other way round. */
const CREATOR_PLANS: PlanNameT[] = ["Free Creator Pack", "Pro Lite", "Pro"];
const BRAND_PLANS: PlanNameT[] = ["Free Brand Pack", "Growth", "Pro Brand"];
const PLAN_MONTHLY: Record<PlanNameT, number> = {
  "Free Creator Pack": 0, "Pro Lite": 149, "Pro": 299,
  "Free Brand Pack": 0, "Growth": 499, "Pro Brand": 999,
};
type ProfileRowT = typeof schema.profile.$inferSelect;
const sidePlan = (p: ProfileRowT): PlanNameT =>
  normalizePlan(p.role === "BR" ? p.brandPlan : p.creatorPlan);
const sidePlanCycle = (p: ProfileRowT): string | null =>
  p.role === "BR" ? p.brandPlanCycle : p.creatorPlanCycle;
const sideCreditsUsed = (p: ProfileRowT): number =>
  p.role === "BR" ? p.brandCreditsUsed : p.creatorCreditsUsed;
const sidePatch = (p: ProfileRowT, plan: PlanNameT, cycle: string | null, creditsUsed: number) =>
  p.role === "BR"
    ? { brandPlan: plan, brandPlanCycle: cycle, brandCreditsUsed: creditsUsed,
        plan, planCycle: cycle, creditsUsed }
    : { creatorPlan: plan, creatorPlanCycle: cycle, creatorCreditsUsed: creditsUsed,
        plan, planCycle: cycle, creditsUsed };
/* Monthly membership limits. Applying and post-deal contact are never
   limited. Infinity = unlimited. */
const PLAN_LIMITS: Record<PlanNameT, { gigs: number; featuredGigs: number; dealSheets: number; shortlist: number }> = {
  "Free Creator Pack": { gigs: Infinity, featuredGigs: 0, dealSheets: 5, shortlist: 10 },
  "Pro Lite": { gigs: Infinity, featuredGigs: 0, dealSheets: Infinity, shortlist: Infinity },
  "Pro": { gigs: Infinity, featuredGigs: 0, dealSheets: Infinity, shortlist: Infinity },
  "Free Brand Pack": { gigs: 2, featuredGigs: 0, dealSheets: 5, shortlist: 10 },
  "Growth": { gigs: 10, featuredGigs: 2, dealSheets: Infinity, shortlist: Infinity },
  "Pro Brand": { gigs: Infinity, featuredGigs: 8, dealSheets: Infinity, shortlist: Infinity },
};
const MONTH_MS = 30 * 24 * 3600 * 1000;
const withinMonth = (d: Date | null | undefined) =>
  !!d && Date.now() - d.getTime() < MONTH_MS;
function creditsLimitFor(planRaw: string): number {
  return PLAN_CREDITS[normalizePlan(planRaw)];
}
/* Migrate legacy plan names from the earlier pricing to the aligned plans. */
function normalizePlan(raw: string | null | undefined): PlanNameT {
  if (raw === "Creator Pro Lite") return "Pro Lite";
  if (raw === "Pro Studio" || raw === "Agency & Roster") return "Pro";
  if (raw === "Local Growth") return "Growth";
  const parsed = planName.safeParse(raw);
  return parsed.success ? parsed.data : "Free Creator Pack";
}
const billingEntry = z.object({
  date: z.string(), plan: z.string(), cycle: z.string(),
  amount: z.number(), status: z.string(),
});
function parseBilling(raw: string): z.infer<typeof billingEntry>[] {
  try { return z.array(billingEntry).parse(JSON.parse(raw)); } catch { return []; }
}

async function hashPassword(password: string, salt: string): Promise<string> {
  const bytes = new TextEncoder().encode(`${salt}:${password}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function newSalt(): string {
  return [...crypto.getRandomValues(new Uint8Array(16))]
    .map((b) => b.toString(16).padStart(2, "0")).join("");
}
const normPhone = (raw: string) => {
  const digits = raw.replace(/\D/g, "");
  return digits.length === 10 ? `91${digits}` : digits;
};
const maskEmail = (email: string | null) => {
  if (!email) return null;
  const [user = "", domain = ""] = email.split("@");
  return `${user.slice(0, 2)}•••@${domain}`;
};
const maskPhone = (phone: string | null) =>
  phone ? `+91 ••••• •••${phone.slice(-2)}` : null;

/* Server-issued session: an unguessable token returned once at sign-up /
   log-in; only its SHA-256 hash is stored. Every protected action
   requires it, so the login UI cannot be bypassed by calling actions
   directly. OTP codes are demo values in this prototype, but they are
   verified here on the server, never trusted from the client. */
type OtpPurpose = "signup-email" | "signup-phone" | "reset";
async function verifyOtp(ctx: Ctx, identifier: string, purpose: OtpPurpose, code: string) {
  const db = ctx.db<typeof schema>();
  const id = identifier.toLowerCase();
  const [challenge] = await db.select().from(schema.otpChallenges)
    .where(and(eq(schema.otpChallenges.identifier, id), eq(schema.otpChallenges.purpose, purpose)))
    .orderBy(desc(schema.otpChallenges.id)).limit(1);
  if (!challenge || challenge.used === 1) throw new Error("Request a fresh code first.");
  if (Date.now() > challenge.expiresAt) throw new Error("That code has expired — request a new one.");
  if (challenge.attempts >= 5) throw new Error("Too many wrong tries — request a new code.");
  const hash = await hashPassword(code, `${id}:${purpose}`);
  if (hash !== challenge.codeHash) {
    await db.update(schema.otpChallenges)
      .set({ attempts: challenge.attempts + 1 })
      .where(eq(schema.otpChallenges.id, challenge.id));
    throw new Error("That code doesn't match.");
  }
  await db.update(schema.otpChallenges).set({ used: 1 })
    .where(eq(schema.otpChallenges.id, challenge.id));
}
const sessionField = z.string().min(20, "Please Login again.").max(128);
/* An account exists via email, phone, or a social provider (Google /
   Instagram) — a social-only member may have none of the first two. */
type ProfileRow = typeof schema.profile.$inferSelect;
const hasAccountRow = (p: ProfileRow | undefined | null) =>
  !!(p && (p.email || p.phone || p.authProvider));
const providerLabel = (provider: string | null | undefined) =>
  provider === "instagram" ? "Instagram" : "Google";
async function issueSession(): Promise<{ token: string; hash: string }> {
  const token = [...crypto.getRandomValues(new Uint8Array(32))]
    .map((b) => b.toString(16).padStart(2, "0")).join("");
  return { token, hash: await hashPassword(token, "session") };
}
/* Immutable account id: Chamber number digits, stable across the
   Creator/Brand side switch. Party authorization compares this —
   never the editable display name. */
const accountDigits = (chamberId: string) => chamberId.replace(/^(CR|BR)-/, "");
const isActor = (actor: string, profile: ProfileRow) =>
  !!actor && actor === accountDigits(profile.chamberId);
async function assertNameNotDemo(ctx: Ctx, name: string, existingName?: string) {
  if (existingName && name.trim().toLowerCase() === existingName.trim().toLowerCase()) return;
  const db = ctx.db<typeof schema>();
  const [cs, bs] = await Promise.all([
    db.select({ name: schema.creators.name }).from(schema.creators),
    db.select({ name: schema.businesses.name }).from(schema.businesses),
  ]);
  const taken = [...cs, ...bs].some(
    (r) => r.name.trim().toLowerCase() === name.trim().toLowerCase());
  if (taken) throw new Error("That name belongs to a demo profile — use your own name.");
}
async function requireSession(ctx: Ctx, token: string) {
  const db = ctx.db<typeof schema>();
  const [p] = await db.select().from(schema.profile).where(eq(schema.profile.id, 1));
  if (!hasAccountRow(p) || !p?.sessionTokenHash) throw new Error("Please Login again.");
  if (await hashPassword(token, "session") !== p.sessionTokenHash) {
    throw new Error("Your session has expired — please Login again.");
  }
  return p;
}


const serviceRate = z.object({
  label: z.string(), price: z.number(), unit: z.string(),
});
const parseJson = <T,>(raw: string, fallback: T): T => {
  try { return JSON.parse(raw) as T; } catch { return fallback; }
};
const craftFields = {
  craft: z.string().trim().min(1).max(40).optional(),
  services: z.array(z.string().trim().min(1).max(40)).max(3).optional(),
  area: z.string().trim().max(40).optional(),
  tools: z.string().trim().max(120).optional(),
  serviceRates: z.array(serviceRate.extend({
    label: z.string().trim().min(1).max(40),
    price: z.number().int().min(0).max(1000000),
    unit: z.string().trim().min(1).max(20),
  })).max(6).optional(),
  portfolioSamples: z.array(z.object({
    title: z.string().trim().min(1).max(80),
    type: z.string().trim().min(1).max(30),
  })).max(9).optional(),
};

/** Contact as others may see it: masked until a deal is confirmed.
 *  Full phone/email are non-null only for a signed-in viewer with an
 *  accepted-or-later deal involving that profile. */
const contactOut = z.object({
  phoneMasked: z.string(), emailMasked: z.string(),
  unlocked: z.boolean(),
  phone: z.string().nullable(), email: z.string().nullable(),
});
const contactFor = (phone: string, email: string, unlocked: boolean) => ({
  phoneMasked: phone ? `+91 ••••• ••${phone.replace(/\D/g, "").slice(-3)}` : "+91 ••••• •••••",
  emailMasked: email
    ? `${email.slice(0, 1)}•••@${email.split("@")[1] ?? ""}`
    : "•••@•••",
  unlocked,
  phone: unlocked && phone ? phone : null,
  email: unlocked && email ? email : null,
});

const creatorOut = z.object({
  id: z.number(), chamberId: z.string(), name: z.string(), handle: z.string(),
  state: z.string(), city: z.string(), category: z.string(), language: z.string(), bio: z.string(),
  followers: z.number(), reach7d: z.number(), engagement: z.number(),
  organicScore: z.number(), reelPrice: z.number(), storyPrice: z.number(),
  barter: z.boolean(), collabPref: z.enum(["paid-only", "barter-only", "paid-barter"]),
  travelKm: z.number(), availability: z.string(),
  available: z.boolean(), rating: z.number(), collabs: z.number(),
  responseHrs: z.number(), audienceCity: z.string(), audienceCityPct: z.number(),
  audienceLangPct: z.number(), ageSplit: z.string(),
  portfolio: z.array(z.object({ title: z.string(), views: z.number() })),
  gender: gender.nullable(), showGender: z.boolean(),
  craft: z.string(), services: z.array(z.string()), area: z.string(),
  tools: z.string(), serviceRates: z.array(serviceRate),
  verifiedKind: z.enum(["instagram", "portfolio"]),
  contact: contactOut,
  /* Directory rows are the labelled demo dataset; featured is a paid
     signal only and demo profiles carry no plan, so never featured. */
  isDemo: z.boolean(), featured: z.boolean(),
});

/* Monthly Barter Match — paid membership perk, both sides: one best-fit
   barter suggestion per paid month. Ranked by preference match first
   (category, city, language, area, availability, barter-open), then
   Organic Score. Accepting creates a ₹0 barter deal that still needs
   the other party's accept before contact unlocks; skipping shows the
   next-best match and never burns the month's match. */
const barterSuggestionOut = z.object({
  kind: z.enum(["creator", "brand"]), id: z.number(), name: z.string(),
  category: z.string(), city: z.string(), area: z.string(), language: z.string(),
  craft: z.string(), organicScore: z.number(), matchScore: z.number(),
  activityScore: z.number(),
  reasons: z.array(z.string()), isDemo: z.boolean(),
});
type BarterSuggestion = z.infer<typeof barterSuggestionOut>;
const barterMonthKey = () => istDateKey().slice(0, 7);
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"];
const barterMonthLabel = (monthKey: string) =>
  MONTH_NAMES[Number(monthKey.slice(5, 7)) - 1] ?? monthKey;

function rankBarterCandidates(
  profile: ProfileRow,
  creators: (typeof schema.creators.$inferSelect)[],
  businesses: (typeof schema.businesses.$inferSelect)[],
  excludedIds: Set<number>,
): BarterSuggestion[] {
  const pref = (same: boolean, points: number, reason: string, reasons: string[]) => {
    if (same) reasons.push(reason);
    return same ? points : 0;
  };
  if (profile.role === "BR") {
    return creators
      .filter((c) => c.collabPref !== "paid-only" && !excludedIds.has(c.id)
        && c.name.toLowerCase() !== profile.name.toLowerCase())
      .map((c) => {
        const reasons: string[] = [];
        let match = c.organicScore;
        match += pref(c.category === profile.category, 18, `Same category · ${c.category}`, reasons);
        match += pref(c.city === profile.city, 14, `Same city · ${c.city}`, reasons);
        match += pref(c.language === profile.language, 10, `Speaks ${c.language}`, reasons);
        match += pref(!!profile.area && c.area === profile.area, 8, `Same area · ${c.area}`, reasons);
        match += pref(c.available === 1, 6, "Available now", reasons);
        match += pref(c.collabPref === "barter-only", 4, "Barter-first creator", reasons);
        /* Activity ranking: completed collabs, rating, reply speed and
           engagement lift active members above dormant high scores. */
        const activity = Math.round(
          Math.min(10, c.collabs / 3) + Math.max(0, (c.rating - 4) * 6)
          + (c.responseHrs <= 2 ? 4 : c.responseHrs <= 5 ? 2 : 0)
          + Math.min(4, c.engagement / 2));
        match += activity;
        if (c.collabs >= 15) reasons.push(`Active · ${c.collabs} collabs`);
        if (c.responseHrs <= 2) reasons.push("Fast replies");
        if (c.rating >= 4.8) reasons.push(`Rated ${c.rating.toFixed(1)}`);
        reasons.push(`Organic Score ${c.organicScore}`);
        return {
          kind: "creator" as const, id: c.id, name: c.name, category: c.category,
          city: c.city, area: c.area, language: c.language, craft: c.craft,
          organicScore: c.organicScore, matchScore: match, activityScore: activity,
          reasons, isDemo: true,
        };
      })
      .sort((a, b) => b.matchScore - a.matchScore || b.organicScore - a.organicScore || a.id - b.id);
  }
  return businesses
    .filter((b) => !excludedIds.has(b.id)
      && b.name.toLowerCase() !== profile.name.toLowerCase())
    .map((b) => {
      const organicScore = Math.min(98, Math.round(b.rating * 18));
      const reasons: string[] = [];
      let match = organicScore;
      match += pref(b.category === profile.category, 18, `Same category · ${b.category}`, reasons);
      match += pref(b.city === profile.city, 14, `Same city · ${b.city}`, reasons);
      match += pref(b.language === profile.language, 10, `Speaks ${b.language}`, reasons);
      match += pref(!!profile.area && b.area === profile.area, 8, `Same area · ${b.area}`, reasons);
      match += pref(/barter/i.test(b.budgetRange), 6, "Barter-friendly budget", reasons);
      const activity = Math.round(
        Math.min(10, b.collabs / 3) + Math.max(0, (b.rating - 4) * 6)
        + (b.responseHrs <= 2 ? 4 : b.responseHrs <= 5 ? 2 : 0));
      match += activity;
      if (b.collabs >= 15) reasons.push(`Active · ${b.collabs} collabs`);
      if (b.responseHrs <= 2) reasons.push("Fast replies");
      if (b.rating >= 4.8) reasons.push(`Rated ${b.rating.toFixed(1)}`);
      reasons.push(`Organic Score ${organicScore}`);
      return {
        kind: "brand" as const, id: b.id, name: b.name, category: b.category,
        city: b.city, area: b.area, language: b.language, craft: "",
        organicScore, matchScore: match, activityScore: activity,
        reasons, isDemo: true,
      };
    })
    .sort((a, b) => b.matchScore - a.matchScore || b.organicScore - a.organicScore || a.id - b.id);
}

const stateResponse = z.object({
  signedIn: z.boolean(),
  /* Existence only, so guests get Login vs Sign up. No identity,
     plan, saved items or deals leave the server for a guest. */
  hasAccount: z.boolean(),
  creators: z.array(creatorOut),
  businesses: z.array(z.object({
    id: z.number(), chamberId: z.string(), name: z.string(), state: z.string(), city: z.string(),
    category: z.string(), language: z.string(), bio: z.string(), rating: z.number(),
    collabs: z.number(), budgetRange: z.string(), responseHrs: z.number(),
    area: z.string(), igLinked: z.boolean(), contact: contactOut,
    isDemo: z.boolean(), featured: z.boolean(),
  })),
  briefs: z.array(z.object({
    id: z.number(), businessName: z.string(), title: z.string(), state: z.string(), city: z.string(),
    category: z.string(), language: z.string(), budget: z.number(), deadline: z.string(),
    slots: z.number(), description: z.string(), featured: z.boolean(),
    craft: z.string(), area: z.string(),
    /* Real counts only: applicants = application rows for this gig;
       slots = openings the brand asked for (never invented fill). */
    applicants: z.number(), createdAt: z.number(), isDemo: z.boolean(),
  })),
  deals: z.array(z.object({
    id: z.number(), creatorName: z.string(), businessName: z.string(), title: z.string(),
    amount: z.number(), status: z.enum(["brief", "accepted", "submitted", "approved", "posted", "paid"]),
    deadline: z.string(), deliverables: z.string(), usageRights: z.string(),
    revisions: z.number(), paymentDate: z.string(),
    handover: z.string(), rawFiles: z.string(),
    creatorRating: z.number().nullable(), brandRating: z.number().nullable(),
    isDemo: z.boolean(), isBarter: z.boolean(),
  })),
  /* Monthly Barter Match for the signed-in side. Suggestion is only
     revealed to paid members whose collab preference allows barter. */
  barterMatch: z.object({
    status: z.enum(["guest", "free", "paid-only", "ready", "accepted", "none"]),
    monthKey: z.string(), monthLabel: z.string(),
    suggestion: barterSuggestionOut.nullable(),
    accepted: z.object({
      name: z.string(), kind: z.enum(["creator", "brand"]),
      dealId: z.number().nullable(),
    }).nullable(),
    skippedCount: z.number(),
    /* Pro / Pro Brand: 2 matches a month + priority matching.
       Accepting a match earns the Barter Trusted badge + ranking boost. */
    limit: z.number(), used: z.number(), remaining: z.number(),
    priority: z.boolean(), trustBadge: z.boolean(), carryPriority: z.boolean(),
    /* Free members see a few locked suggestions (no names) as an
       upgrade teaser; paid members get the real suggestion above. */
    lockedSuggestions: z.array(z.object({
      kind: z.enum(["creator", "brand"]), category: z.string(), city: z.string(),
      area: z.string(), language: z.string(), craft: z.string(),
      organicScore: z.number(), activityScore: z.number(),
      reasons: z.array(z.string()),
    })),
  }),
  posts: z.array(z.object({
    id: z.number(), kind: z.enum(["achievement", "collab", "story", "tip"]),
    authorName: z.string(), authorHandle: z.string(), title: z.string(),
    body: z.string(), budget: z.string(), tag: z.string(),
    applauds: z.number(), applauded: z.boolean(), createdAt: z.number(),
    tipDate: z.string().nullable(), toolId: z.string(),
    saved: z.boolean(), saves: z.number(), isDemo: z.boolean(),
    replies: z.array(z.object({
      id: z.number(), authorName: z.string(), authorHandle: z.string(),
      body: z.string(), createdAt: z.number(),
    })),
  })),
  notifications: z.array(z.object({
    id: z.number(), kind: z.string(), title: z.string(), body: z.string(),
    read: z.boolean(), createdAt: z.number(),
  })),
  disputes: z.array(z.object({
    id: z.number(), dealId: z.number(), reason: z.string(), details: z.string(),
    status: z.enum(["open", "reviewing", "resolved"]), createdAt: z.number(),
  })),
  reports: z.array(z.object({
    id: z.number(), targetName: z.string(), reason: z.string(),
    blocked: z.boolean(), createdAt: z.number(),
  })),
  shortlist: z.array(z.number()),
  savedItems: z.object({
    creators: z.array(z.number()), brands: z.array(z.number()), gigs: z.array(z.number()),
  }),
  connections: z.array(z.string()),
  externalDeals: z.array(z.object({
    id: z.number(), clientName: z.string(), contact: z.string(), work: z.string(),
    amount: z.number(), advance: z.number(), advancePaid: z.boolean(),
    balancePaid: z.boolean(), deadline: z.string(), notes: z.string(),
    stage: z.enum(["created", "invoiced", "advance", "delivered", "paid"]),
    createdAt: z.number(),
  })),
  applications: z.array(z.number()),
  /* Creator's own applications with the brand's decision status. */
  myApplications: z.array(z.object({
    briefId: z.number(),
    status: z.enum(["applied", "shortlisted", "rejected"]),
    appliedAt: z.number(),
  })),
  /* Applicants to gigs YOU posted (brand side only) — nobody else's. */
  gigApplicants: z.array(z.object({
    briefId: z.number(), actor: z.string(), name: z.string(),
    handle: z.string(), craft: z.string(), city: z.string(),
    language: z.string(), score: z.number(),
    status: z.enum(["applied", "shortlisted", "rejected"]),
    appliedAt: z.number(),
  })),
  interests: z.array(z.number()),
  // Aggregate only — reservation names/phones never leave the server.
  pilot: z.object({
    total: z.number(), creators: z.number(), brands: z.number(),
    byCity: z.array(z.object({ city: z.string(), count: z.number() })),
  }),
  profile: z.object({
    role: z.string(), name: z.string(), chamberId: z.string(), state: z.string(), city: z.string(),
    category: z.string(), language: z.string(), tagline: z.string(),
    template: z.number(), showRate: z.boolean(), showScore: z.boolean(),
    gender: gender.nullable(), showGender: z.boolean(),
    // True when a gender selection is saved but kept private (value masked).
    genderSaved: z.boolean(),
    hasAccount: z.boolean(),
    authProvider: z.enum(["google", "instagram"]).nullable(),
    hasPassword: z.boolean(),
    emailMasked: z.string().nullable(), phoneMasked: z.string().nullable(),
    plan: planName, planCycle: z.string().nullable(),
    /* Featured badge + top rotation: Pro (creator) / Pro Brand. */
    featured: z.boolean(),
    handle: z.string().nullable(), upiId: z.string().nullable(),
    creditsUsed: z.number(), creditsLimit: z.number(),
    settings: settingsSchema,
    billingHistory: z.array(billingEntry),
    collabPref: z.enum(["paid-only", "barter-only", "paid-barter"]),
    craft: z.string(), services: z.array(z.string()), area: z.string(),
    tools: z.string(), serviceRates: z.array(serviceRate),
    portfolioSamples: z.array(z.object({ title: z.string(), type: z.string() })),
    /* Brand Kit saved on the account (paid custom kit + chosen mode).
       logo is a blob URL when a logo is stored. */
    brandKit: z.object({
      kit: z.object({
        primary: z.string(), secondary: z.string(), font: z.string(),
        logo: z.string(), name: z.string(), handle: z.string(),
      }).nullable(),
      mode: z.string(),
    }),
  }).nullable(),
});

async function loadState(ctx: Ctx, sessionToken?: string): Promise<z.infer<typeof stateResponse>> {
  const db = ctx.db<typeof schema>();
  const [creators, businesses, briefs, deals, shortlist, applications, interests, profiles, reservations, posts, replies, applauds, saves, savedRows, connectionRows, externalDealRows, notifs, disputeRows, reportRows, barterRows] =
    await Promise.all([
      db.select().from(schema.creators).orderBy(desc(schema.creators.organicScore)),
      db.select().from(schema.businesses).orderBy(asc(schema.businesses.id)),
      db.select().from(schema.briefs).orderBy(desc(schema.briefs.id)),
      db.select().from(schema.deals).orderBy(desc(schema.deals.id)),
      db.select().from(schema.shortlist),
      db.select().from(schema.applications),
      db.select().from(schema.interests),
      db.select().from(schema.profile),
      db.select({ role: schema.pilotReservations.role, city: schema.pilotReservations.city })
        .from(schema.pilotReservations),
      db.select().from(schema.communityPosts).orderBy(desc(schema.communityPosts.id)),
      db.select().from(schema.postReplies).orderBy(asc(schema.postReplies.id)),
      db.select().from(schema.postApplauds),
      db.select().from(schema.postSaves),
      db.select().from(schema.savedItems),
      db.select().from(schema.connections),
      db.select().from(schema.externalDeals).orderBy(desc(schema.externalDeals.id)),
      db.select().from(schema.notifications).orderBy(desc(schema.notifications.id)).limit(60),
      db.select().from(schema.disputes).orderBy(desc(schema.disputes.id)),
      db.select().from(schema.reports).orderBy(desc(schema.reports.id)),
      db.select().from(schema.barterMatches).orderBy(desc(schema.barterMatches.id)),
    ]);
  const cityCounts = new Map<string, number>();
  for (const r of reservations) cityCounts.set(r.city, (cityCounts.get(r.city) ?? 0) + 1);
  const p = profiles[0];
  const signedIn = !!p?.sessionTokenHash && !!sessionToken &&
    await hashPassword(sessionToken, "session") === p.sessionTokenHash;
  const actor = signedIn && p ? p.chamberId : "";
  /* Legacy per-account rows (actor "") were created by this prototype's
     single account before actor scoping; they belong to that account
     only, never to a guest. */
  const mine = (rowActor: string) => signedIn && (rowActor === actor || rowActor === "");
  /* Party-only contact unlock: the viewer must be the other party of a
     confirmed (accepted-or-later, non-demo) deal with that profile.
     Any other signed-in member, and every guest, stays masked. */
  const confirmedCreators = new Set(
    deals.filter((d) => d.isDemo !== 1 && d.status !== "brief" && signedIn && p
      && isActor(d.businessActor, p)).map((d) => d.creatorName));
  const confirmedBusinesses = new Set(
    deals.filter((d) => d.isDemo !== 1 && d.status !== "brief" && signedIn && p
      && isActor(d.creatorActor, p)).map((d) => d.businessName));
  /* Deals: guests and members see labelled demo deals; real deals only
     ever go to a party to that deal. */
  const visibleDeals = deals.filter((d) =>
    d.isDemo === 1 || (signedIn && p && (isActor(d.creatorActor, p) || isActor(d.businessActor, p))));
  const applicantCount = new Map<number, number>();
  for (const a of applications) {
    applicantCount.set(a.briefId, (applicantCount.get(a.briefId) ?? 0) + 1);
  }
  const plan = p ? sidePlan(p) : "Free Creator Pack" as PlanNameT;
  /* Brand Kit from the account; logo bytes live in blobs. */
  let brandKitOut: { kit: { primary: string; secondary: string; font: string; logo: string; name: string; handle: string } | null; mode: string } =
    { kit: null, mode: "none" };
  if (signedIn && p?.brandKit) {
    try {
      const stored = JSON.parse(p.brandKit) as {
        kit?: { primary: string; secondary: string; font: string; name: string; handle: string } | null;
        mode?: string; logoKey?: string;
      };
      brandKitOut = {
        kit: stored.kit ? {
          ...stored.kit,
          logo: stored.logoKey ? await ctx.blobs.getUrl(stored.logoKey) : "",
        } : null,
        mode: stored.mode ?? "none",
      };
    } catch { /* corrupted kit reads as none */ }
  }
  const demoBriefKeys = new Set(BRIEFS.map((b) => `${b.businessName}|${b.title}`));
  const demoPostHandles = new Set([
    "cafearoma.blr", "divya.eats.blr", "rohan.frames", "nammaweaves",
    "ananya.kulkarni", "aarav.designs.blr", "sana.frames.blr",
  ]);
  const digitsOf = (id: string) => id.replace(/^(CR|BR)-/, "");
  const ownBriefIds = new Set(signedIn && p && p.role === "BR"
    ? briefs.filter((b) => isActor(b.ownerActor, p)).map((b) => b.id) : []);
  return {
    signedIn,
    hasAccount: hasAccountRow(p),
    creators: creators.map(({ contactPhone, contactEmail, ...c }) => ({
      ...c, barter: c.barter === 1, available: c.available === 1, showGender: c.showGender === 1,
      /* Instagram insights are verified-member data: guests and
         unlinked members get zeros from the server, not just a
         client-side blur over real numbers. Score stays public. */
      ...(signedIn && p && parseSettings(p.settings).instagramConnected
        ? {}
        : { followers: 0, reach7d: 0, engagement: 0,
            audienceCityPct: 0, audienceLangPct: 0, ageSplit: "" }),
      contact: contactFor(contactPhone, contactEmail,
        signedIn && confirmedCreators.has(c.name)),
      gender: c.showGender === 1 && c.gender !== "prefer-not-to-say" ? c.gender : null,
      portfolio: JSON.parse(c.portfolio) as { title: string; views: number }[],
      services: parseJson<string[]>(c.services, []),
      serviceRates: parseJson<z.infer<typeof serviceRate>[]>(c.serviceRates, []),
      isDemo: true, featured: false,
    })),
    businesses: businesses.map(({ contactPhone, contactEmail, igLinked, ...b }) => ({
      ...b, igLinked: igLinked === 1,
      contact: contactFor(contactPhone, contactEmail,
        signedIn && confirmedBusinesses.has(b.name)),
      isDemo: true, featured: false,
    })),
    briefs: briefs.map(({ createdAt, featured, ownerActor: _oa, ...b }) => ({
      ...b, featured: featured === 1,
      applicants: applicantCount.get(b.id) ?? 0,
      createdAt: createdAt ? createdAt.getTime() : 0,
      isDemo: demoBriefKeys.has(`${b.businessName}|${b.title}`),
    })),
    deals: visibleDeals.map(({ createdAt: _c, isDemo, isBarter, creatorActor: _ca, businessActor: _ba, ...d }) => ({
      ...d, isDemo: isDemo === 1, isBarter: isBarter === 1,
    })),
    barterMatch: (() => {
      const monthKey = barterMonthKey();
      const priority = plan === "Pro" || plan === "Pro Brand";
      const limit = priority ? 2 : 1;
      const trustBadge = !!p && barterRows.some(
        (r) => r.actor === p.chamberId && r.status === "accepted");
      const base = { monthKey, monthLabel: barterMonthLabel(monthKey),
        suggestion: null, accepted: null, skippedCount: 0,
        limit, used: 0, remaining: limit, priority, trustBadge,
        carryPriority: false,
        lockedSuggestions: [] as {
          kind: "creator" | "brand"; category: string; city: string; area: string;
          language: string; craft: string; organicScore: number;
          activityScore: number; reasons: string[];
        }[] };
      if (!signedIn || !p) return { ...base, status: "guest" as const };
      if (!isPaidPlan(plan)) {
        const lockedSuggestions = rankBarterCandidates(p, creators, businesses, new Set())
          .slice(0, 3)
          .map(({ id: _id, name: _name, matchScore: _m, isDemo: _d, ...rest }) => rest);
        return { ...base, status: "free" as const, lockedSuggestions };
      }
      const mineRows = barterRows.filter(
        (r) => r.actor === p.chamberId && r.monthKey === monthKey);
      /* Expiry + carry: an unused match expires at month end, but its
         priority carries into next month. */
      const [yy = 2026, mm = 1] = monthKey.split("-").map(Number);
      const prevKey = mm === 1 ? `${yy - 1}-12` : `${yy}-${String(mm - 1).padStart(2, "0")}`;
      const accountBeforeMonth = !!p.accountCreatedAt
        && new Date(p.accountCreatedAt).toISOString().slice(0, 7) < monthKey;
      base.carryPriority = accountBeforeMonth && !barterRows.some(
        (r) => r.actor === p.chamberId && r.monthKey === prevKey && r.status === "accepted");
      const skipped = mineRows.filter((r) => r.status === "skipped");
      const acceptedRows = mineRows.filter((r) => r.status === "accepted");
      const used = acceptedRows.length;
      const lastAccepted = acceptedRows[0];
      const counts = { skippedCount: skipped.length, used,
        remaining: Math.max(0, limit - used),
        accepted: lastAccepted ? { name: lastAccepted.counterpartName,
          kind: lastAccepted.counterpartKind, dealId: lastAccepted.dealId } : null };
      if (used >= limit) return { ...base, ...counts, status: "accepted" as const };
      if (p.collabPref === "paid-only") {
        return { ...base, ...counts, status: "paid-only" as const };
      }
      const [best] = rankBarterCandidates(p, creators, businesses,
        new Set(mineRows.map((r) => r.counterpartId)));
      return best
        ? { ...base, ...counts, status: "ready" as const, suggestion: best }
        : { ...base, ...counts, status: "none" as const };
    })(),
    posts: posts.map((post) => ({
      ...post,
      applauded: signedIn && !!p && applauds.some((a) => a.postId === post.id && a.actor === p.chamberId),
      saved: signedIn && !!p && saves.some((a) => a.postId === post.id && a.actor === p.chamberId),
      saves: saves.filter((a) => a.postId === post.id).length,
      isDemo: demoPostHandles.has(post.authorHandle.replace(/^@/, "")),
      replies: replies.filter((r) => r.postId === post.id)
        .map(({ postId: _pid, ...r }) => r),
    })),
    /* Notifications: the owner only; guests see labelled demo rows. */
    notifications: notifs
      .filter((n) => signedIn ? mine(n.actor) : n.actor === "demo")
      .slice(0, 30)
      .map(({ isRead, actor: _a, ...n }) => ({ ...n, read: isRead === 1 })),
    disputes: signedIn ? disputeRows.filter((d) => mine(d.actor))
      .map(({ actor: _a, ...d }) => d) : [],
    reports: signedIn ? reportRows.filter((r) => mine(r.actor))
      .map(({ blocked, actor: _a, ...r }) => ({ ...r, blocked: blocked === 1 })) : [],
    shortlist: signedIn ? shortlist.filter((x) => mine(x.actor)).map((x) => x.creatorId) : [],
    savedItems: signedIn && p ? {
      creators: [...new Set([...shortlist.filter((x) => mine(x.actor)).map((x) => x.creatorId),
        ...savedRows.filter((x) => x.actor === p.chamberId && x.kind === "creator").map((x) => x.refId)])],
      brands: [...new Set([...interests.filter((x) => mine(x.actor)).map((x) => x.businessId),
        ...savedRows.filter((x) => x.actor === p.chamberId && x.kind === "brand").map((x) => x.refId)])],
      gigs: savedRows.filter((x) => x.actor === p.chamberId && x.kind === "gig").map((x) => x.refId),
    } : { creators: [], brands: [], gigs: [] },
    connections: signedIn && p
      ? connectionRows.filter((x) => x.actor === p.chamberId).map((x) => x.targetName)
      : [],
    externalDeals: signedIn && p
      ? externalDealRows.filter((x) => x.actor === p.chamberId)
          .map(({ actor: _a, advancePaid, balancePaid, ...d }) => ({
            ...d, advancePaid: advancePaid === 1, balancePaid: balancePaid === 1,
          }))
      : [],
    applications: signedIn ? applications.filter((x) => mine(x.actor)).map((x) => x.briefId) : [],
    myApplications: signedIn ? applications.filter((x) => mine(x.actor)).map((x) => ({
      briefId: x.briefId, status: x.status, appliedAt: x.createdAt,
    })) : [],
    gigApplicants: signedIn && p ? applications
      .filter((x) => ownBriefIds.has(x.briefId))
      .map((x) => {
        /* Legacy rows have no snapshot; the only account that could
           have applied is this one, so fill from the profile. */
        const own = digitsOf(x.actor) === digitsOf(p.chamberId) || x.actor === "";
        return {
          briefId: x.briefId, actor: x.actor,
          name: x.applicantName || (own ? p.name : "Creator"),
          handle: x.applicantHandle || (own ? p.handle || "" : ""),
          craft: x.craft || (own ? p.craft : ""),
          city: x.city || (own ? p.city : ""),
          language: x.language || (own ? p.language : ""),
          score: x.score || (own ? parseSettings(p.settings).igScore : 0),
          status: x.status, appliedAt: x.createdAt,
        };
      }) : [],
    interests: signedIn ? interests.filter((x) => mine(x.actor)).map((x) => x.businessId) : [],
    pilot: {
      total: reservations.length,
      creators: reservations.filter((r) => r.role === "CR").length,
      brands: reservations.filter((r) => r.role === "BR").length,
      byCity: [...cityCounts.entries()]
        .map(([city, count]) => ({ city, count }))
        .sort((a, b) => b.count - a.count),
    },
    /* The account itself is never sent to a guest. */
    profile: signedIn && p ? {
      role: p.role, name: p.name, chamberId: p.chamberId, state: p.state, city: p.city,
      category: p.category, language: p.language, tagline: p.tagline,
      template: p.template,
      showRate: p.showRate === 1, showScore: p.showScore === 1, showGender: p.showGender === 1,
      gender: p.showGender === 1 && p.gender !== "prefer-not-to-say" ? p.gender : null,
      genderSaved: p.gender !== null,
      hasAccount: hasAccountRow(p),
      authProvider: p.authProvider ?? null,
      hasPassword: !!p.passwordHash,
      emailMasked: maskEmail(p.email), phoneMasked: maskPhone(p.phone),
      plan,
      /* Ranking boost: Pro / Pro Brand, or any paid member who has
         accepted a Monthly Barter Match (Barter Trusted). */
      featured: plan === "Pro" || plan === "Pro Brand"
        || (isPaidPlan(plan) && barterRows.some(
          (r) => r.actor === p.chamberId && r.status === "accepted")),
      planCycle: sidePlanCycle(p),
      handle: p.handle ?? null, upiId: p.upiId ?? null,
      creditsUsed: sideCreditsUsed(p),
      creditsLimit: creditsLimitFor(plan),
      settings: { ...parseSettings(p.settings),
        whatsappAlerts: isPaidPlan(plan) && parseSettings(p.settings).whatsappAlerts },
      billingHistory: parseBilling(p.billingHistory),
      collabPref: p.collabPref,
      craft: p.craft, area: p.area, tools: p.tools,
      services: parseJson<string[]>(p.services, []),
      serviceRates: parseJson<z.infer<typeof serviceRate>[]>(p.serviceRates, []),
      portfolioSamples: parseJson<{ title: string; type: string }[]>(p.portfolioSamples, []),
      brandKit: brandKitOut,
    } : null,
  };
}

async function issueOtp(ctx: Ctx, identifier: string, purpose: OtpPurpose): Promise<string> {
  const db = ctx.db<typeof schema>();
  const recent = await db.select().from(schema.otpChallenges)
    .where(and(eq(schema.otpChallenges.identifier, identifier),
      eq(schema.otpChallenges.purpose, purpose)))
    .orderBy(desc(schema.otpChallenges.id)).limit(6);
  const hourAgo = Date.now() - 3600000;
  if (recent.filter((c) => c.createdAt > hourAgo).length >= 5) {
    throw new Error("Too many codes requested — wait a while and try again.");
  }
  const code = String(Math.floor(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] ?? 0) % 900000));
  await db.insert(schema.otpChallenges).values({
    identifier, purpose,
    codeHash: await hashPassword(code, `${identifier}:${purpose}`),
    attempts: 0, used: 0,
    expiresAt: Date.now() + 600000, createdAt: Date.now(),
  });
  return code;
}

/* Real-event notifications: gig applied/posted, deal stages, payment,
   community replies/applause, plan changes — shown in the bell panel. */
async function notify(ctx: Ctx, kind: string, title: string, body: string) {
  const db = ctx.db<typeof schema>();
  const [owner] = await db.select({ chamberId: schema.profile.chamberId })
    .from(schema.profile).where(eq(schema.profile.id, 1));
  await db.insert(schema.notifications).values({
    actor: owner?.chamberId ?? "demo",
    kind, title, body, isRead: 0, createdAt: Date.now(),
  });
}

export const Actions = {
  getState: defineAction({
    description: "Loads the full Chamber of Creators v2 prototype state: creators, businesses, briefs, deals, shortlist, applications and profile.",
    request: z.object({ sessionToken: z.string().max(128).optional() }),
    response: stateResponse,
    handler: (ctx, args) => loadState(ctx, args.sessionToken),
  }),

  seedDemo: defineAction({
    description: "Seeds the explicitly requested demo dataset (creators, businesses, briefs, deals, Collab Hub posts and notifications) once, where empty.",
    request: z.object({}),
    response: z.object({ seeded: z.boolean() }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      let seeded = false;
      // Insert any missing demo rows (first seed + later demo additions like
      // the craft creators) without touching user-created content.
      const haveCreators = new Set(
        (await db.select({ id: schema.creators.chamberId }).from(schema.creators)).map((r) => r.id));
      const missingCreators = CREATORS.filter((c) => !haveCreators.has(c.chamberId));
      if (missingCreators.length) { await db.insert(schema.creators).values(missingCreators); seeded = true; }
      const haveBusinesses = new Set(
        (await db.select({ id: schema.businesses.chamberId }).from(schema.businesses)).map((r) => r.id));
      const missingBusinesses = BUSINESSES.filter((b) => !haveBusinesses.has(b.chamberId));
      if (missingBusinesses.length) { await db.insert(schema.businesses).values(missingBusinesses); seeded = true; }
      // Backfill simulated demo contact details on rows seeded before the
      // contact columns existed (masked on profiles until deal confirmation).
      const blankCreators = await db.select({ id: schema.creators.chamberId })
        .from(schema.creators).where(eq(schema.creators.contactPhone, ""));
      for (const row of blankCreators) {
        const seed = CREATORS.find((c) => c.chamberId === row.id);
        if (seed) {
          await db.update(schema.creators)
            .set({ contactPhone: seed.contactPhone, contactEmail: seed.contactEmail })
            .where(eq(schema.creators.chamberId, row.id));
          seeded = true;
        }
      }
      const blankBusinesses = await db.select({ id: schema.businesses.chamberId })
        .from(schema.businesses).where(eq(schema.businesses.contactPhone, ""));
      for (const row of blankBusinesses) {
        const seed = BUSINESSES.find((b) => b.chamberId === row.id);
        if (seed) {
          await db.update(schema.businesses)
            .set({ contactPhone: seed.contactPhone, contactEmail: seed.contactEmail })
            .where(eq(schema.businesses.chamberId, row.id));
          seeded = true;
        }
      }
      const haveBriefs = new Set(
        (await db.select({ b: schema.briefs.businessName, t: schema.briefs.title }).from(schema.briefs))
          .map((r) => `${r.b}|${r.t}`));
      const missingBriefs = BRIEFS.filter((b) => !haveBriefs.has(`${b.businessName}|${b.title}`));
      if (missingBriefs.length) { await db.insert(schema.briefs).values(missingBriefs); seeded = true; }
      const haveDeals = new Set(
        (await db.select({ c: schema.deals.creatorName, b: schema.deals.businessName, t: schema.deals.title })
          .from(schema.deals)).map((r) => `${r.c}|${r.b}|${r.t}`));
      const missingDeals = DEALS.filter((d) => !haveDeals.has(`${d.creatorName}|${d.businessName}|${d.title}`));
      if (missingDeals.length) { await db.insert(schema.deals).values(missingDeals); seeded = true; }
      const now = Date.now();
      const existingPosts = await db.select({ id: schema.communityPosts.id }).from(schema.communityPosts).limit(1);
      if (existingPosts.length === 0) {
        await db.insert(schema.communityPosts).values([
          { kind: "collab", authorName: "Café Aroma, Indiranagar", authorHandle: "cafearoma.blr",
            title: "Weekend breakfast — 3 creators",
            body: "Saturday 8am shoot. Reel by Sunday 10am. Meal included. 50% UPI advance.",
            budget: "₹3,500 + meal / creator", tag: "Paid Brief", applauds: 28, createdAt: now - 2 * 3600000 },
          { kind: "achievement", authorName: "Divya S.", authorHandle: "divya.eats.blr",
            title: "First café retainer closed",
            body: "C-Card + deal sheet. 50% advance same evening. Local audience mattered.",
            budget: "", tag: "Milestone", applauds: 64, createdAt: now - 5 * 3600000 },
          { kind: "story", authorName: "Rohan Kulkarni", authorHandle: "rohan.frames",
            title: "2-light travel kit",
            body: "Two COB lights + V-mount rig for founder portraits.",
            budget: "", tag: "Behind the Scenes", applauds: 41, createdAt: now - 26 * 3600000 },
          { kind: "collab", authorName: "Namma Weaves Studio", authorHandle: "nammaweaves",
            title: "Sankranti saree drop",
            body: "Style one saree. Catalogue story. UPI advance.",
            budget: "₹3,000 / reel", tag: "Paid Brief", applauds: 19, createdAt: now - 30 * 3600000 },
          { kind: "achievement", authorName: "Ananya Kulkarni", authorHandle: "ananya.kulkarni",
            title: "74k views, 40+ walk-ins",
            body: "Strong hook. Kannada voiceover. Monthly retainer booked.",
            budget: "", tag: "Milestone", applauds: 87, createdAt: now - 50 * 3600000 },
        ]);
        const seededPosts = await db.select().from(schema.communityPosts).orderBy(asc(schema.communityPosts.id));
        const first = seededPosts[0];
        const second = seededPosts[1];
        if (first && second) {
          await db.insert(schema.postReplies).values([
            { postId: first.id, authorName: "Divya S.", authorHandle: "divya.eats.blr",
              body: "Kannada food reels. 61% Bengaluru. Free Saturday.", createdAt: now - 90 * 60000 },
            { postId: second.id, authorName: "Imran, Café Aroma", authorHandle: "cafearoma.blr",
              body: "Deal sheet worked. Advance sent.", createdAt: now - 4 * 3600000 },
          ]);
        }
        seeded = true;
      }
      const havePostHandles = new Set(
        (await db.select({ h: schema.communityPosts.authorHandle }).from(schema.communityPosts)).map((r) => r.h));
      const craftPosts = [
        { kind: "collab" as const, authorName: "Aarav Menon", authorHandle: "aarav.designs.blr",
          title: "Menu + logo slots open",
          body: "Logo, print + QR menu. Source files, 2 revisions.",
          budget: "From ₹5,000 / project", tag: "Design", applauds: 23, createdAt: now - 3 * 3600000 },
        { kind: "achievement" as const, authorName: "Sana Iqbal", authorHandle: "sana.frames.blr",
          title: "25 menu photos in 4 days",
          body: "Terms fixed upfront. Paid direct by UPI on handover.",
          budget: "", tag: "Photography", applauds: 52, createdAt: now - 8 * 3600000 },
      ].filter((post) => !havePostHandles.has(post.authorHandle));
      if (craftPosts.length) { await db.insert(schema.communityPosts).values(craftPosts); seeded = true; }
      const existingNotifs = await db.select({ id: schema.notifications.id }).from(schema.notifications).limit(1);
      if (existingNotifs.length === 0) {
        await db.insert(schema.notifications).values([
          { actor: "demo", kind: "brief", title: "New gig match", body: "Café Aroma · 3 creators · ₹3,500 + meal.", isRead: 0, createdAt: now - 2 * 3600000 },
          { actor: "demo", kind: "applaud", title: "Milestone applauded", body: "64 applauds in Community.", isRead: 0, createdAt: now - 5 * 3600000 },
          { actor: "demo", kind: "upi", title: "UPI advance received", body: "₹1,000 direct to bank. Commission ₹0.", isRead: 0, createdAt: now - 26 * 3600000 },
          { actor: "demo", kind: "ai", title: "AI runs reset", body: "3 AI runs/month free. Membership raises the cap.", isRead: 0, createdAt: now - 50 * 3600000 },
        ]);
        seeded = true;
      }
      if (seeded) ctx.invalidateQueries();
      return { seeded };
    },
  }),

  toggleShortlist: defineAction({
    description: "Adds or removes a creator from the brand shortlist used by the compare view.",
    request: z.object({ creatorId: z.number().int().positive() , sessionToken: sessionField }),
    response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      const profile = await requireSession(ctx, args.sessionToken);
      const db = ctx.db<typeof schema>();
      const found = (await db.select().from(schema.shortlist)
        .where(eq(schema.shortlist.creatorId, args.creatorId)))
        .filter((x) => x.actor === profile.chamberId || x.actor === "");
      if (found.length) {
        await db.delete(schema.shortlist).where(and(
          eq(schema.shortlist.creatorId, args.creatorId),
          eq(schema.shortlist.actor, profile.chamberId)));
        await db.delete(schema.shortlist).where(and(
          eq(schema.shortlist.creatorId, args.creatorId),
          eq(schema.shortlist.actor, "")));
        await db.delete(schema.savedItems).where(and(
          eq(schema.savedItems.actor, profile.chamberId),
          eq(schema.savedItems.kind, "creator"),
          eq(schema.savedItems.refId, args.creatorId)));
      } else {
        const limit = PLAN_LIMITS[sidePlan(profile)].shortlist;
        const all = (await db.select().from(schema.shortlist))
          .filter((x) => x.actor === profile.chamberId || x.actor === "");
        if (all.length >= limit) {
          throw new Error(`Free shortlist limit reached (${limit} creators). Growth membership makes shortlist & compare unlimited — see Pricing.`);
        }
        await db.insert(schema.shortlist)
          .values({ creatorId: args.creatorId, actor: profile.chamberId })
          .onConflictDoNothing();
        await db.insert(schema.savedItems).values({
          actor: profile.chamberId, kind: "creator", refId: args.creatorId, createdAt: Date.now(),
        }).onConflictDoNothing();
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  applyBrief: defineAction({
    description: "Records a creator's free application to an open brief (toggle).",
    request: z.object({ briefId: z.number().int().positive() , sessionToken: sessionField }),
    response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      const profile = await requireSession(ctx, args.sessionToken);
      if (profile.role !== "CR") {
        throw new Error("Switch to your Creator account to apply to gigs.");
      }
      const db = ctx.db<typeof schema>();
      const found = (await db.select().from(schema.applications)
        .where(eq(schema.applications.briefId, args.briefId)))
        .filter((x) => x.actor === profile.chamberId || x.actor === "");
      if (found.length) {
        await db.delete(schema.applications).where(and(
          eq(schema.applications.briefId, args.briefId),
          eq(schema.applications.actor, profile.chamberId)));
        await db.delete(schema.applications).where(and(
          eq(schema.applications.briefId, args.briefId),
          eq(schema.applications.actor, "")));
      } else {
        const [brief] = await db.select().from(schema.briefs)
          .where(eq(schema.briefs.id, args.briefId));
        if (!brief) throw new Error("That gig no longer exists.");
        if (isActor(brief.ownerActor, profile)) {
          throw new Error("That's your own gig — applicants appear in Deals.");
        }
        if (brief.deadline < new Date().toISOString().slice(0, 10)) {
          throw new Error("This gig has closed.");
        }
        const settings = parseSettings(profile.settings);
        await db.insert(schema.applications).values({
          briefId: args.briefId, actor: profile.chamberId,
          applicantName: profile.name,
          applicantHandle: settings.igHandle || profile.handle || "",
          craft: profile.craft, city: profile.city,
          language: profile.language,
          score: settings.instagramConnected ? settings.igScore : 0,
          status: "applied", createdAt: Date.now(),
        }).onConflictDoNothing();
        await notify(ctx, "gig-applied", "Gig applied ✓",
          `${brief.businessName} · ${brief.title} · ₹${brief.budget.toLocaleString("en-IN")}`);
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  setApplicantStatus: defineAction({
    description: "Brand decision on an applicant to their own gig: shortlist, pass, or back to applied. The creator sees the status in My applications.",
    request: z.object({
      briefId: z.number().int().positive(),
      actor: z.string().max(20),
      status: z.enum(["applied", "shortlisted", "rejected"]),
      sessionToken: sessionField,
    }),
    response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      const profile = await requireSession(ctx, args.sessionToken);
      if (profile.role !== "BR") throw new Error("Switch to your Brand account to review applicants.");
      const db = ctx.db<typeof schema>();
      const [brief] = await db.select().from(schema.briefs)
        .where(eq(schema.briefs.id, args.briefId));
      if (!brief || !isActor(brief.ownerActor, profile)) throw new Error("Gig not found.");
      await db.update(schema.applications).set({ status: args.status }).where(and(
        eq(schema.applications.briefId, args.briefId),
        eq(schema.applications.actor, args.actor)));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  shareInterest: defineAction({
    description: "Records a creator sharing their C-Card interest with a business (toggle).",
    request: z.object({ businessId: z.number().int().positive() , sessionToken: sessionField }),
    response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      const profile = await requireSession(ctx, args.sessionToken);
      const db = ctx.db<typeof schema>();
      const found = (await db.select().from(schema.interests)
        .where(eq(schema.interests.businessId, args.businessId)))
        .filter((x) => x.actor === profile.chamberId || x.actor === "");
      if (found.length) {
        await db.delete(schema.interests).where(and(
          eq(schema.interests.businessId, args.businessId),
          eq(schema.interests.actor, profile.chamberId)));
        await db.delete(schema.interests).where(and(
          eq(schema.interests.businessId, args.businessId),
          eq(schema.interests.actor, "")));
      } else {
        await db.insert(schema.interests)
          .values({ businessId: args.businessId, actor: profile.chamberId })
          .onConflictDoNothing();
        const [biz] = await db.select().from(schema.businesses)
          .where(eq(schema.businesses.id, args.businessId));
        if (biz) await notify(ctx, "profile", "C-Card shared",
          `${biz.name} · ${biz.category}, ${biz.area || biz.city}`);
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  toggleSavedItem: defineAction({
    description: "Saves or unsaves a creator, brand or gig for the signed-in account (bookmark icons; shown in Profile > Saved).",
    request: z.object({
      kind: z.enum(["creator", "brand", "gig"]),
      refId: z.number().int().positive(),
      sessionToken: sessionField,
    }),
    response: z.object({ saved: z.boolean() }),
    async handler(ctx, args) {
      const profile = await requireSession(ctx, args.sessionToken);
      const db = ctx.db<typeof schema>();
      const table = args.kind === "creator" ? schema.creators
        : args.kind === "brand" ? schema.businesses : schema.briefs;
      const [exists] = await db.select({ id: table.id }).from(table)
        .where(eq(table.id, args.refId));
      if (!exists) throw new Error("That item no longer exists.");
      const [mine] = await db.select().from(schema.savedItems).where(and(
        eq(schema.savedItems.actor, profile.chamberId),
        eq(schema.savedItems.kind, args.kind),
        eq(schema.savedItems.refId, args.refId)));
      const legacy = args.kind === "creator"
        ? (await db.select().from(schema.shortlist)
            .where(eq(schema.shortlist.creatorId, args.refId)))
            .some((x) => x.actor === profile.chamberId || x.actor === "")
        : args.kind === "brand"
          ? (await db.select().from(schema.interests)
              .where(eq(schema.interests.businessId, args.refId)))
              .some((x) => x.actor === profile.chamberId || x.actor === "")
          : false;
      const currentlySaved = !!mine || legacy;
      if (currentlySaved) {
        await db.delete(schema.savedItems).where(and(
          eq(schema.savedItems.actor, profile.chamberId),
          eq(schema.savedItems.kind, args.kind),
          eq(schema.savedItems.refId, args.refId)));
        if (args.kind === "creator") {
          await db.delete(schema.shortlist).where(and(
            eq(schema.shortlist.creatorId, args.refId),
            eq(schema.shortlist.actor, profile.chamberId)));
          await db.delete(schema.shortlist).where(and(
            eq(schema.shortlist.creatorId, args.refId),
            eq(schema.shortlist.actor, "")));
        }
        if (args.kind === "brand") {
          await db.delete(schema.interests).where(and(
            eq(schema.interests.businessId, args.refId),
            eq(schema.interests.actor, profile.chamberId)));
          await db.delete(schema.interests).where(and(
            eq(schema.interests.businessId, args.refId),
            eq(schema.interests.actor, "")));
        }
      } else {
        if (args.kind === "creator") {
          const limit = PLAN_LIMITS[sidePlan(profile)].shortlist;
          const all = (await db.select().from(schema.shortlist))
            .filter((x) => x.actor === profile.chamberId || x.actor === "");
          if (all.length >= limit) {
            throw new Error(`Free shortlist limit reached (${limit} creators). Growth membership makes shortlist & compare unlimited — see Pricing.`);
          }
          await db.insert(schema.shortlist)
            .values({ creatorId: args.refId, actor: profile.chamberId })
            .onConflictDoNothing();
        }
        await db.insert(schema.savedItems).values({
          actor: profile.chamberId, kind: args.kind, refId: args.refId, createdAt: Date.now(),
        }).onConflictDoNothing();
      }
      ctx.invalidateQueries();
      return { saved: !currentlySaved };
    },
  }),

  requestConnect: defineAction({
    description: "Sends a peer connection/message request to another creator or brand (toggle to withdraw).",
    request: z.object({
      targetName: z.string().trim().min(1).max(80),
      targetKind: z.enum(["creator", "brand"]),
      sessionToken: sessionField,
    }),
    response: z.object({ requested: z.boolean() }),
    async handler(ctx, args) {
      const profile = await requireSession(ctx, args.sessionToken);
      if (args.targetName === profile.name) throw new Error("That's you.");
      const db = ctx.db<typeof schema>();
      const [mine] = await db.select().from(schema.connections).where(and(
        eq(schema.connections.actor, profile.chamberId),
        eq(schema.connections.targetName, args.targetName)));
      if (mine) {
        await db.delete(schema.connections).where(and(
          eq(schema.connections.actor, profile.chamberId),
          eq(schema.connections.targetName, args.targetName)));
      } else {
        await db.insert(schema.connections).values({
          actor: profile.chamberId, targetName: args.targetName,
          targetKind: args.targetKind, createdAt: Date.now(),
        }).onConflictDoNothing();
      }
      ctx.invalidateQueries();
      return { requested: !mine };
    },
  }),

  createExternalDeal: defineAction({
    description: "Tracks a deal with any client, even outside Chamber: amount, advance, balance, deadline.",
    request: z.object({
      clientName: z.string().trim().min(1).max(80),
      contact: z.string().trim().max(60).optional(),
      work: z.string().trim().min(1).max(120),
      amount: z.number().int().min(0).max(10000000),
      advance: z.number().int().min(0).max(10000000).optional(),
      deadline: z.string().max(20).optional(),
      notes: z.string().trim().max(300).optional(),
      sessionToken: sessionField,
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const profile = await requireSession(ctx, args.sessionToken);
      const db = ctx.db<typeof schema>();
      const [row] = await db.insert(schema.externalDeals).values({
        actor: profile.chamberId,
        clientName: args.clientName, contact: args.contact ?? "",
        work: args.work, amount: args.amount,
        advance: Math.min(args.advance ?? 0, args.amount),
        advancePaid: (args.advance ?? 0) > 0 ? 1 : 0,
        deadline: args.deadline ?? "", notes: args.notes ?? "",
        stage: (args.advance ?? 0) > 0 ? "advance" : "created",
        createdAt: Date.now(),
      }).returning({ id: schema.externalDeals.id });
      if (!row) throw new Error("Could not save the deal.");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  updateExternalDeal: defineAction({
    description: "Updates an external deal you tracked: details, stage, advance paid, balance paid.",
    request: z.object({
      dealId: z.number().int().positive(),
      clientName: z.string().trim().min(1).max(80).optional(),
      contact: z.string().trim().max(60).optional(),
      work: z.string().trim().min(1).max(120).optional(),
      amount: z.number().int().min(0).max(10000000).optional(),
      advance: z.number().int().min(0).max(10000000).optional(),
      deadline: z.string().max(20).optional(),
      notes: z.string().trim().max(300).optional(),
      stage: z.enum(["created", "invoiced", "advance", "delivered", "paid"]).optional(),
      advancePaid: z.boolean().optional(),
      balancePaid: z.boolean().optional(),
      sessionToken: sessionField,
    }),
    response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      const profile = await requireSession(ctx, args.sessionToken);
      const db = ctx.db<typeof schema>();
      const [deal] = await db.select().from(schema.externalDeals)
        .where(eq(schema.externalDeals.id, args.dealId));
      if (!deal || deal.actor !== profile.chamberId) throw new Error("Deal not found.");
      const nextAmount = args.amount ?? deal.amount;
      await db.update(schema.externalDeals).set({
        ...(args.clientName !== undefined ? { clientName: args.clientName } : {}),
        ...(args.contact !== undefined ? { contact: args.contact } : {}),
        ...(args.work !== undefined ? { work: args.work } : {}),
        ...(args.amount !== undefined ? { amount: args.amount } : {}),
        ...(args.advance !== undefined ? { advance: Math.min(args.advance, nextAmount) } : {}),
        ...(args.deadline !== undefined ? { deadline: args.deadline } : {}),
        ...(args.notes !== undefined ? { notes: args.notes } : {}),
        ...(args.stage ? { stage: args.stage } : {}),
        ...(args.advancePaid !== undefined ? { advancePaid: args.advancePaid ? 1 : 0 } : {}),
        ...(args.balancePaid !== undefined
          ? { balancePaid: args.balancePaid ? 1 : 0, ...(args.balancePaid ? { stage: "paid" as const } : {}) }
          : {}),
      }).where(eq(schema.externalDeals.id, args.dealId));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteExternalDeal: defineAction({
    description: "Deletes an external deal you tracked.",
    request: z.object({ dealId: z.number().int().positive(), sessionToken: sessionField }),
    response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      const profile = await requireSession(ctx, args.sessionToken);
      const db = ctx.db<typeof schema>();
      const [deal] = await db.select().from(schema.externalDeals)
        .where(eq(schema.externalDeals.id, args.dealId));
      if (!deal || deal.actor !== profile.chamberId) throw new Error("Deal not found.");
      await db.delete(schema.externalDeals).where(eq(schema.externalDeals.id, args.dealId));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  createDeal: defineAction({
    description: "Creates a deal from the Deal Builder and puts it at the Brief sent stage of the tracker.",
    request: z.object({
      creatorName: z.string().trim().min(1).max(80),
      businessName: z.string().trim().min(1).max(80),
      title: z.string().trim().min(1).max(120),
      amount: z.number().int().min(0).max(1000000),
      deadline: z.string().min(1).max(20),
      deliverables: z.string().trim().min(1).max(200),
      usageRights: z.string().trim().min(1).max(120),
      revisions: z.number().int().min(0).max(10),
      paymentDate: z.string().min(1).max(20),
      handover: z.string().trim().max(160).optional(),
      rawFiles: z.string().trim().max(160).optional(),
      /* Chamber ID of the creator party, verified server-side below. */
      creatorActor: z.string().trim().max(20).optional(),
      sessionToken: sessionField,
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const profile = await requireSession(ctx, args.sessionToken);
      if (profile.role !== "BR") {
        throw new Error("Switch to your Brand account to send a gig deal.");
      }
      const db = ctx.db<typeof schema>();
      const dealLimit = PLAN_LIMITS[sidePlan(profile)].dealSheets;
      if (Number.isFinite(dealLimit)) {
        const mine = (await db.select().from(schema.deals))
          .filter((d) => (isActor(d.creatorActor, profile) || isActor(d.businessActor, profile)) && withinMonth(d.createdAt));
        if (mine.length >= dealLimit) {
          throw new Error(`Free Deal Sheet limit reached (${dealLimit}/month). Growth membership makes Deal Sheets unlimited — see Pricing. Applying to gigs stays free.`);
        }
      }
      const { sessionToken: _st, businessName: _bn, creatorActor: _ca, ...dealArgs } = args;
      /* Immutable party ids, verified server-side: demo-directory
         creators get a demo- id (they can never accept in-app, so
         contact stays masked); an applicant to your gig keeps their
         account digits; free-text external names get no actor and
         cannot accept/unlock in-app. */
      const demoCreator = CREATORS.find(
        (c) => c.name.toLowerCase() === args.creatorName.trim().toLowerCase());
      let creatorActor = "";
      if (demoCreator) creatorActor = `demo-${demoCreator.chamberId}`;
      else if (args.creatorActor) {
        const digits = accountDigits(args.creatorActor);
        const apps = await db.select().from(schema.applications);
        const ownBriefs = new Set((await db.select().from(schema.briefs))
          .filter((b) => isActor(b.ownerActor, profile)).map((b) => b.id));
        if (apps.some((a) => accountDigits(a.actor) === digits && ownBriefs.has(a.briefId))) {
          creatorActor = digits;
        }
      }
      const [row] = await db.insert(schema.deals).values({
        ...dealArgs, businessName: profile.name, isDemo: 0,
        creatorActor, businessActor: accountDigits(profile.chamberId),
        status: "brief",
      }).returning({ id: schema.deals.id });
      if (!row) throw new Error("Could not create the deal.");
      await notify(ctx, "deal", "Deal created",
        `${profile.name} × ${args.creatorName} · ₹${args.amount.toLocaleString("en-IN")}`);
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  advanceDeal: defineAction({
    description: "Moves a deal one step forward in the pipeline: Brief sent, Accepted, Content submitted, Approved, Posted, Paid.",
    request: z.object({ dealId: z.number().int().positive() , sessionToken: sessionField }),
    response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      const profile = await requireSession(ctx, args.sessionToken);
      const db = ctx.db<typeof schema>();
      const [deal] = await db.select().from(schema.deals).where(eq(schema.deals.id, args.dealId));
      if (!deal || deal.isDemo === 1
        || (!isActor(deal.creatorActor, profile) && !isActor(deal.businessActor, profile))) {
        throw new Error("Deal not found.");
      }
      /* Barter Match: accepting the suggestion is one side's yes. The
         deal itself still needs the other party — nobody self-accepts
         into a contact unlock. */
      if (deal.isBarter === 1 && deal.status === "brief") {
        throw new Error(`Waiting for ${profile.role === "BR" ? deal.creatorName : deal.businessName} to accept the barter match. Contact unlocks only after both accept.`);
      }
      const order = ["brief", "accepted", "submitted", "approved", "posted", "paid"] as const;
      const idx = order.indexOf(deal.status);
      const next = order[Math.min(idx + 1, order.length - 1)] ?? "paid";
      /* Consent: each step belongs to one side only. A brand can never
         accept its own offer (that is what unlocks contact) — only the
         creator party accepts, submits and posts; only the brand party
         approves and pays. */
      const creatorSteps = ["accepted", "submitted", "posted"];
      const needCreator = creatorSteps.includes(next);
      const isCreatorParty = isActor(deal.creatorActor, profile);
      const isBrandParty = isActor(deal.businessActor, profile);
      if (next !== deal.status) {
        if (needCreator && !(profile.role === "CR" && isCreatorParty)) {
          throw new Error(next === "accepted"
            ? `Waiting for ${deal.creatorName} to accept. Contact unlocks only after they accept.`
            : `Only ${deal.creatorName} (creator) can do this step.`);
        }
        if (!needCreator && !(profile.role === "BR" && isBrandParty)) {
          throw new Error(next === "paid"
            ? `Only ${deal.businessName} (brand) can mark this deal paid.`
            : `Only ${deal.businessName} (brand) can approve this step.`);
        }
      }
      await db.update(schema.deals).set({ status: next }).where(eq(schema.deals.id, args.dealId));
      if (next !== deal.status) {
        const label: Record<string, string> = {
          accepted: "Deal accepted", submitted: "Work submitted",
          approved: "Work approved", posted: "Posted — balance due",
          paid: "Payment received ✓",
        };
        await notify(ctx, next === "paid" || next === "posted" ? "payment" : "deal",
          label[next] ?? "Deal updated",
          `${deal.businessName} × ${deal.creatorName} · ₹${deal.amount.toLocaleString("en-IN")}`);
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  acceptBarterMatch: defineAction({
    description: "Accepts this month's Monthly Barter Match suggestion (paid members, one per month) and creates the ₹0 barter deal, which still needs the other party's accept before contact unlocks.",
    request: z.object({
      counterpartId: z.number().int().positive(),
      sessionToken: sessionField,
    }),
    response: z.object({ dealId: z.number(), name: z.string() }),
    async handler(ctx, args) {
      const profile = await requireSession(ctx, args.sessionToken);
      if (!isPaidPlan(sidePlan(profile))) {
        throw new Error("Monthly Barter Match is a paid membership perk — upgrade to unlock one match every month.");
      }
      if (profile.collabPref === "paid-only") {
        throw new Error("You're set to Paid only. Switch to Paid + Barter in Profile to use your Monthly Barter Match.");
      }
      const db = ctx.db<typeof schema>();
      const monthKey = barterMonthKey();
      const [creators, businesses, rows] = await Promise.all([
        db.select().from(schema.creators),
        db.select().from(schema.businesses),
        db.select().from(schema.barterMatches)
          .where(and(eq(schema.barterMatches.actor, profile.chamberId),
            eq(schema.barterMatches.monthKey, monthKey))),
      ]);
      const plan = sidePlan(profile);
      const limit = plan === "Pro" || plan === "Pro Brand" ? 2 : 1;
      if (rows.filter((r) => r.status === "accepted").length >= limit) {
        throw new Error(limit === 2
          ? "Both of this month's Barter Matches are used. New matches unlock next month."
          : "This month's Barter Match is already used. A new match unlocks next month.");
      }
      const skippedIds = new Set(rows.map((r) => r.counterpartId));
      const match = rankBarterCandidates(profile, creators, businesses, skippedIds)
        .find((c) => c.id === args.counterpartId);
      if (!match) throw new Error("That match is no longer available — refresh for your best match.");
      const counterpartChamberId = profile.role === "BR"
        ? creators.find((c) => c.id === match.id)?.chamberId
        : businesses.find((b) => b.id === match.id)?.chamberId;
      const deadline = new Date(Date.now() + 14 * 24 * 3600 * 1000)
        .toISOString().slice(0, 10);
      const [deal] = await db.insert(schema.deals).values({
        creatorName: profile.role === "BR" ? match.name : profile.name,
        businessName: profile.role === "BR" ? profile.name : match.name,
        title: `Monthly Barter Match — ${match.name}`,
        amount: 0, status: "brief", deadline,
        deliverables: "1 barter collab — deliverables + product/service agreed in chat",
        usageRights: "Organic repost by brand, 30 days",
        revisions: 1, paymentDate: deadline,
        handover: "Barter — no cash payment", rawFiles: "",
        isDemo: 0, isBarter: 1,
        creatorActor: profile.role === "BR"
          ? `demo-${counterpartChamberId ?? ""}` : accountDigits(profile.chamberId),
        businessActor: profile.role === "BR"
          ? accountDigits(profile.chamberId) : `demo-${counterpartChamberId ?? ""}`,
      }).returning({ id: schema.deals.id });
      if (!deal) throw new Error("Could not create the barter deal.");
      await db.insert(schema.barterMatches).values({
        actor: profile.chamberId, monthKey,
        counterpartKind: match.kind, counterpartId: match.id,
        counterpartName: match.name, status: "accepted",
        dealId: deal.id, matchScore: match.matchScore, createdAt: Date.now(),
      });
      await notify(ctx, "deal", "Monthly Barter Match accepted",
        `${match.name} · barter deal created. Barter Trusted badge + ranking boost on. Contact unlocks when both accept.`);
      ctx.invalidateQueries();
      return { dealId: deal.id, name: match.name };
    },
  }),

  skipBarterMatch: defineAction({
    description: "Skips the current Monthly Barter Match suggestion so the next-best preference + Organic Score match is suggested; skipping never uses up the month's match.",
    request: z.object({
      counterpartId: z.number().int().positive(),
      sessionToken: sessionField,
    }),
    response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      const profile = await requireSession(ctx, args.sessionToken);
      if (!isPaidPlan(sidePlan(profile))) {
        throw new Error("Monthly Barter Match is a paid membership perk — upgrade to unlock one match every month.");
      }
      const db = ctx.db<typeof schema>();
      const monthKey = barterMonthKey();
      const [creators, businesses, rows] = await Promise.all([
        db.select().from(schema.creators),
        db.select().from(schema.businesses),
        db.select().from(schema.barterMatches)
          .where(and(eq(schema.barterMatches.actor, profile.chamberId),
            eq(schema.barterMatches.monthKey, monthKey))),
      ]);
      const skipPlan = sidePlan(profile);
      const skipLimit = skipPlan === "Pro" || skipPlan === "Pro Brand" ? 2 : 1;
      if (rows.filter((r) => r.status === "accepted").length >= skipLimit) {
        throw new Error("This month's Barter Matches are already used. New matches unlock next month.");
      }
      if (!rows.some((r) => r.counterpartId === args.counterpartId)) {
        const match = rankBarterCandidates(profile, creators, businesses, new Set())
          .find((c) => c.id === args.counterpartId);
        if (!match) throw new Error("That match is no longer available — refresh for your best match.");
        await db.insert(schema.barterMatches).values({
          actor: profile.chamberId, monthKey,
          counterpartKind: match.kind, counterpartId: match.id,
          counterpartName: match.name, status: "skipped",
          dealId: null, matchScore: match.matchScore, createdAt: Date.now(),
        });
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  createBrief: defineAction({
    description: "Posts a new open brief to the briefs board.",
    request: z.object({
      businessName: z.string().trim().min(1).max(80),
      title: z.string().trim().min(1).max(120),
      state: z.string().trim().min(1).max(40).optional(),
      city: z.string().min(1).max(40),
      category: z.string().min(1).max(40),
      language: z.string().min(1).max(40),
      budget: z.number().int().min(0).max(1000000),
      deadline: z.string().min(1).max(20),
      slots: z.number().int().min(1).max(50),
      description: z.string().trim().min(1).max(400),
      craft: z.string().trim().max(40).optional(),
      area: z.string().trim().max(40).optional(),
      featured: z.boolean().optional(),
      sessionToken: sessionField,
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const profile = await requireSession(ctx, args.sessionToken);
      if (profile.role !== "BR") {
        throw new Error("Switch to your Brand account to post a gig.");
      }
      const db = ctx.db<typeof schema>();
      const limits = PLAN_LIMITS[sidePlan(profile)];
      const mine = (await db.select().from(schema.briefs))
        .filter((b) => isActor(b.ownerActor, profile) && withinMonth(b.createdAt));
      if (mine.length >= limits.gigs) {
        throw new Error(`Gig limit reached (${limits.gigs}/month on ${sidePlan(profile)}). Upgrade in Pricing for more gigs.`);
      }
      if (args.featured) {
        const featuredMine = mine.filter((b) => b.featured === 1).length;
        if (featuredMine >= limits.featuredGigs) {
          throw new Error(limits.featuredGigs === 0
            ? "Featured gigs are a Growth membership benefit (2/month). Post standard free, or upgrade in Pricing."
            : `Featured gig limit reached (${limits.featuredGigs}/month on your membership). Post standard, or upgrade in Pricing.`);
        }
      }
      const { featured, sessionToken: _st, businessName: _bn, ...rest } = args;
      const [row] = await db.insert(schema.briefs)
        .values({ ...rest, businessName: profile.name,
          ownerActor: accountDigits(profile.chamberId),
          state: args.state ?? profile.state,
          featured: featured ? 1 : 0 }).returning({ id: schema.briefs.id });
      if (!row) throw new Error("Could not post the brief.");
      await notify(ctx, "gig", "Gig live ✓",
        `${args.title} · ₹${args.budget.toLocaleString("en-IN")} · free to apply`);
      /* Paid brand posts a gig → first Monthly Barter Match suggested
         straight away on Home. */
      if (isPaidPlan(sidePlan(profile)) && profile.collabPref !== "paid-only") {
        await notify(ctx, "deal", "Your first Barter Match is ready",
          "Best-fit creator suggested on Home by preference, Organic Score + activity. Accept or skip.");
      }
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  reservePilotSpot: defineAction({
    description: "Reserves a free Bengaluru pilot spot (name, WhatsApp number, role, city) and returns the waitlist counts; re-reserving with the same number updates the spot instead of duplicating it.",
    request: z.object({
      name: z.string().trim().min(2, "Please enter your name.").max(80),
      phone: z.string().trim().min(10, "Enter a valid WhatsApp number.").max(20),
      role: z.enum(["CR", "BR"]),
      city: z.string().trim().min(1).max(40),
    }),
    response: z.object({
      ok: z.literal(true), updated: z.boolean(),
      total: z.number(), creators: z.number(), brands: z.number(),
    }),
    async handler(ctx, args) {
      const digits = args.phone.replace(/\D/g, "");
      const phone = digits.length === 10 ? `91${digits}` : digits;
      if (phone.length < 10 || phone.length > 15) {
        throw new Error("Enter a valid 10-digit WhatsApp number.");
      }
      const db = ctx.db<typeof schema>();
      const [existing] = await db.select().from(schema.pilotReservations)
        .where(eq(schema.pilotReservations.phone, phone));
      if (existing) {
        await db.update(schema.pilotReservations)
          .set({ name: args.name, role: args.role, city: args.city })
          .where(eq(schema.pilotReservations.phone, phone));
      } else {
        await db.insert(schema.pilotReservations).values({
          name: args.name, phone, role: args.role, city: args.city,
        });
      }
      const all = await db.select({ role: schema.pilotReservations.role })
        .from(schema.pilotReservations);
      ctx.invalidateQueries();
      return {
        ok: true as const, updated: !!existing, total: all.length,
        creators: all.filter((r) => r.role === "CR").length,
        brands: all.filter((r) => r.role === "BR").length,
      };
    },
  }),

  saveProfile: defineAction({
    description: "Saves the signed-up demo profile (including optional gender and its visibility) with its generated 6-digit Chamber ID and C-Card settings.",
    request: z.object({
      role: z.enum(["CR", "BR"]),
      name: z.string().trim().min(1).max(80),
      state: z.string().trim().min(1).max(40).optional(),
      city: z.string().min(1).max(40),
      category: z.string().min(1).max(40),
      language: z.string().min(1).max(40),
      tagline: z.string().trim().max(120),
      template: z.number().int().min(0).max(14),
      showRate: z.boolean(),
      showScore: z.boolean(),
      gender: gender.nullable(),
      showGender: z.boolean(),
      // "keep" preserves a saved private selection the client never
      // receives (it is masked in getState); "set" stores args.gender
      // (null clears it).
      genderMode: z.enum(["set", "keep"]).optional(),
      handle: z.string().trim().toLowerCase().regex(/^[a-z0-9._]{3,30}$/, "Handle: 3–30 letters, numbers, dots or underscores.").optional(),
      upiId: z.string().trim().max(60).optional(),
      collabPref: z.enum(["paid-only", "barter-only", "paid-barter"]).optional(),
      ...craftFields,
      sessionToken: sessionField,
    }),
    response: z.object({ chamberId: z.string() }),
    async handler(ctx, args) {
      const sessionProfile = await requireSession(ctx, args.sessionToken);
      await assertNameNotDemo(ctx, args.name, sessionProfile.name);
      if (args.template >= 4 && !isPaidPlan(sidePlan(sessionProfile))) {
        throw new Error("That C-Card edition is a membership edition — pick a free edition or upgrade in Pricing.");
      }
      const db = ctx.db<typeof schema>();
      const [existing] = await db.select().from(schema.profile).where(eq(schema.profile.id, 1));
      /* Chamber number digits are the immutable account id: a role
         change only swaps the CR/BR prefix, never mints a new number
         (party ids on deals/gigs/applications key off the digits). */
      const chamberId = existing
        ? `${args.role}-${accountDigits(existing.chamberId)}`
        : `${args.role}-${String(Math.floor(100000 + Math.random() * 900000))}`;
      const keepGender = args.genderMode === "keep" && !!existing;
      const values = {
        id: 1, role: args.role, name: args.name, chamberId,
        state: args.state ?? existing?.state ?? "Karnataka", city: args.city,
        category: args.category, language: args.language, tagline: args.tagline,
        template: args.template, showRate: args.showRate ? 1 : 0, showScore: args.showScore ? 1 : 0,
        gender: keepGender ? existing.gender : args.gender,
        showGender: keepGender ? existing.showGender : (args.showGender ? 1 : 0),
        handle: args.handle ?? existing?.handle ?? null,
        upiId: args.upiId !== undefined ? (args.upiId || null) : (existing?.upiId ?? null),
        craft: args.craft ?? existing?.craft ?? "Social / Reels",
        services: args.services ? JSON.stringify(args.services.slice(0, 3)) : (existing?.services ?? "[]"),
        area: args.area ?? existing?.area ?? "",
        tools: args.tools ?? existing?.tools ?? "",
        serviceRates: args.serviceRates ? JSON.stringify(args.serviceRates) : (existing?.serviceRates ?? "[]"),
        portfolioSamples: args.portfolioSamples ? JSON.stringify(args.portfolioSamples) : (existing?.portfolioSamples ?? "[]"),
        collabPref: args.collabPref ?? existing?.collabPref ?? "paid-barter",
      };
      if (existing) {
        await db.update(schema.profile).set(values).where(eq(schema.profile.id, 1));
      } else {
        await db.insert(schema.profile).values(values);
      }
      ctx.invalidateQueries();
      return { chamberId };
    },
  }),
  switchAccountRole: defineAction({
    description: "Switches the signed-in account between its Creator and Brand side, keeping the same Chamber number with the matching CR/BR prefix.",
    request: z.object({
      role: z.enum(["CR", "BR"]),
      sessionToken: sessionField,
    }),
    response: z.object({ role: z.enum(["CR", "BR"]), chamberId: z.string() }),
    async handler(ctx, args) {
      const profile = await requireSession(ctx, args.sessionToken);
      const db = ctx.db<typeof schema>();
      const digits = profile.chamberId.replace(/^(CR|BR)-/, "");
      const chamberId = `${args.role}-${digits}`;
      /* Each side keeps its own membership and AI credits. Switching
         sides never carries a paid plan (or its limits) across. */
      const next = { ...profile, role: args.role };
      await db.update(schema.profile)
        .set({ role: args.role, chamberId,
          plan: sidePlan(next), planCycle: sidePlanCycle(next),
          creditsUsed: sideCreditsUsed(next) })
        .where(eq(schema.profile.id, 1));
      ctx.invalidateQueries();
      return { role: args.role, chamberId };
    },
  }),
  signUp: defineAction({
    description: "Creates the free Chamber account with email/phone + password login credentials; phone is verified once by a simulated SMS code at sign-up and email gets a free verification link (simulated), then returns the Chamber ID.",
    request: z.object({
      role: z.enum(["CR", "BR"]),
      name: z.string().trim().min(1, "Enter your name.").max(80),
      email: z.string().trim().toLowerCase().email("Enter a valid email.").max(120),
      phone: z.string().trim().min(10, "Enter a valid 10-digit phone number.").max(20),
      password: z.string().min(8, "Password needs at least 8 characters.").max(72),
      city: z.string().min(1).max(40),
      category: z.string().min(1).max(40),
      language: z.string().min(1).max(40),
      gender: gender.nullable(),
      showGender: z.boolean(),
      collabPref: z.enum(["paid-only", "barter-only", "paid-barter"]).optional(),
      handle: z.string().trim().toLowerCase().regex(/^[a-z0-9._]{3,30}$/).optional(),
      ...craftFields,
      phoneOtp: z.string().length(6),
      state: z.string().trim().min(1).max(40).optional(),
    }),
    response: z.object({ chamberId: z.string(), name: z.string(), role: z.enum(["CR", "BR"]), email: z.string(), sessionToken: z.string() }),
    async handler(ctx, args) {
      /* Validate + existing-account check BEFORE consuming the OTP,
         so a rejected sign-up does not burn the one-time code. */
      const phone = normPhone(args.phone);
      if (!/^(91)?[6-9]\d{9}$/.test(phone)) throw new Error("Enter a valid 10-digit phone number.");
      const db = ctx.db<typeof schema>();
      const [existing] = await db.select().from(schema.profile).where(eq(schema.profile.id, 1));
      if (hasAccountRow(existing)) {
        throw new Error(existing?.email === args.email
          ? "This email already has a Chamber account — Login instead."
          : "This device already has a Chamber account — Login, or delete it from Profile settings to start fresh.");
      }
      await assertNameNotDemo(ctx, args.name, existing?.name);
      if (args.handle) {
        const taken = await db.select({ handle: schema.creators.handle }).from(schema.creators);
        if (taken.some((c) => c.handle.replace(/^@/, "").toLowerCase() === args.handle)) {
          throw new Error("That handle is taken — try adding your city, e.g. name.blr.");
        }
      }
      await verifyOtp(ctx, phone, "signup-phone", args.phoneOtp);
      const salt = newSalt();
      const session = await issueSession();
      const chamberId = existing && existing.role === args.role
        ? existing.chamberId
        : `${args.role}-${String(Math.floor(100000 + Math.random() * 900000))}`;
      const values = {
        id: 1, role: args.role, name: args.name, chamberId,
        state: args.state ?? existing?.state ?? "Karnataka",
        city: args.city, category: args.category, language: args.language,
        tagline: existing?.tagline ?? (args.role === "CR"
          ? `${args.category} creator · ${args.city} · ${args.language}`
          : `${args.category} · ${args.city}`),
        template: existing?.template ?? 0,
        showRate: existing?.showRate ?? 1, showScore: existing?.showScore ?? 1,
        gender: args.gender, showGender: args.showGender ? 1 : 0,
        email: args.email, phone,
        passwordSalt: salt, passwordHash: await hashPassword(args.password, salt),
        plan: args.role === "BR" ? "Free Brand Pack" as const : "Free Creator Pack" as const, planCycle: null,
        creditsUsed: 0, creatorPlan: "Free Creator Pack", brandPlan: "Free Brand Pack",
        creatorPlanCycle: null, brandPlanCycle: null,
        creatorCreditsUsed: 0, brandCreditsUsed: 0,
        settings: existing?.settings ?? JSON.stringify(DEFAULT_SETTINGS),
        billingHistory: existing?.billingHistory ?? "[]",
        sessionTokenHash: session.hash,
        handle: args.handle ?? existing?.handle ?? null, upiId: existing?.upiId ?? null,
        accountCreatedAt: existing?.accountCreatedAt ?? Date.now(),
        craft: args.craft ?? existing?.craft ?? "Social / Reels",
        services: args.services ? JSON.stringify(args.services.slice(0, 3)) : (existing?.services ?? "[]"),
        area: args.area ?? existing?.area ?? "",
        tools: args.tools ?? existing?.tools ?? "",
        serviceRates: args.serviceRates ? JSON.stringify(args.serviceRates) : (existing?.serviceRates ?? "[]"),
        portfolioSamples: args.portfolioSamples ? JSON.stringify(args.portfolioSamples) : (existing?.portfolioSamples ?? "[]"),
        collabPref: args.collabPref ?? existing?.collabPref ?? "paid-barter",
      };
      if (existing) await db.update(schema.profile).set(values).where(eq(schema.profile.id, 1));
      else await db.insert(schema.profile).values(values);
      ctx.invalidateQueries();
      return { chamberId, name: args.name, role: args.role, email: args.email, sessionToken: session.token };
    },
  }),

  logIn: defineAction({
    description: "Logs a returning member in with email or phone plus password (simulated auth for the prototype). Social accounts use socialAuth.",
    request: z.object({
      identifier: z.string().trim().min(3, "Enter your email or phone number.").max(120),
      password: z.string().min(1, "Enter your password.").max(72),
    }),
    response: z.object({ chamberId: z.string(), name: z.string(), role: z.string(), email: z.string(), sessionToken: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [p] = await db.select().from(schema.profile).where(eq(schema.profile.id, 1));
      if (!hasAccountRow(p) || !p) {
        throw new Error("No account found yet — Sign up first.");
      }
      const id = args.identifier.toLowerCase().replace(/^@/, "");
      const matches = id === p.email || normPhone(args.identifier) === p.phone
        || id === p.authSubject || id === p.handle;
      if (!matches) throw new Error("That email/phone doesn't match an account. Check it, or Sign up.");
      if (!p.passwordHash || !p.passwordSalt) {
        throw new Error(`This account uses Continue with ${providerLabel(p.authProvider)} — use that button above.`);
      }
      const hash = await hashPassword(args.password, p.passwordSalt);
      if (hash !== p.passwordHash) throw new Error("Wrong password. Try again, or use Forgot password.");
      const session = await issueSession();
      await db.update(schema.profile).set({ sessionTokenHash: session.hash })
        .where(eq(schema.profile.id, 1));
      ctx.invalidateQueries();
      return { chamberId: p.chamberId, name: p.name, role: p.role, email: p.email ?? "", sessionToken: session.token };
    },
  }),

  socialAuth: defineAction({
    description: "Continue with Google or Instagram (simulated provider login for this prototype — no real Google/Instagram account is contacted, so an unverified email/handle alone never authenticates an existing account). New identities get needs-role, then a second call with role + consent creates the account and returns a one-time recovery code. Returning members get needs-verify and must prove ownership with their account password or that recovery code before a session is issued.",
    request: z.object({
      provider: z.enum(["google", "instagram"]),
      name: z.string().trim().max(80).optional(),
      email: z.string().trim().toLowerCase().email("Enter a valid email.").max(120).optional(),
      handle: z.string().trim().toLowerCase().regex(/^[a-z0-9._]{3,30}$/,
        "Instagram handle: 3–30 letters, numbers, dots or underscores.").optional(),
      role: z.enum(["CR", "BR"]).optional(),
      category: z.string().trim().min(1).max(40).optional(),
      consent: z.boolean().optional(),
      password: z.string().min(1).max(72).optional(),
      recoveryCode: z.string().trim().min(4).max(24).optional(),
      ...craftFields,
      collabPref: z.enum(["paid-only", "barter-only", "paid-barter"]).optional(),
    }),
    response: z.object({
      status: z.enum(["authed", "needs-role", "needs-verify"]),
      isNew: z.boolean(),
      verifyWith: z.enum(["password", "recovery", ""]),
      recoveryCode: z.string(),
      chamberId: z.string(), name: z.string(), role: z.string(),
      email: z.string(), sessionToken: z.string(),
    }),
    async handler(ctx, args) {
      if (args.provider === "google" && !args.email) {
        throw new Error("Enter the email on your Google account.");
      }
      if (args.provider === "instagram" && !args.handle) {
        throw new Error("Enter your Instagram handle.");
      }
      const subject = (args.provider === "google" ? args.email : args.handle) ?? "";
      const db = ctx.db<typeof schema>();
      const [existing] = await db.select().from(schema.profile).where(eq(schema.profile.id, 1));
      const settings = existing ? parseSettings(existing.settings) : DEFAULT_SETTINGS;
      const matches = !!existing && hasAccountRow(existing) && (
        (existing.authProvider === args.provider && existing.authSubject === subject)
        || (args.provider === "google" && existing.email === args.email)
        || (args.provider === "instagram" && settings.instagramConnected
          && settings.igHandle.toLowerCase() === args.handle));
      if (existing && hasAccountRow(existing) && !matches) {
        throw new Error("This device already has a Chamber account — Login with that account, or delete it from Profile settings to start fresh.");
      }
      if (existing && matches) {
        // Returning member: the simulated provider gives no proof of
        // ownership, so require the account password or the recovery
        // code issued at social Sign up before issuing a session.
        const verifyWith = existing.passwordHash && existing.passwordSalt
          ? "password" as const : "recovery" as const;
        if (!args.password && !args.recoveryCode) {
          return {
            status: "needs-verify" as const, isNew: false, verifyWith,
            recoveryCode: "", chamberId: "", name: "", role: "",
            email: "", sessionToken: "",
          };
        }
        if (verifyWith === "password") {
          if (!args.password || !existing.passwordSalt
            || await hashPassword(args.password, existing.passwordSalt) !== existing.passwordHash) {
            throw new Error("Wrong password — this account was not logged in.");
          }
        } else {
          const code = (args.recoveryCode ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
          if (!existing.recoveryCodeHash
            || await hashPassword(code, "recovery") !== existing.recoveryCodeHash) {
            throw new Error("Wrong recovery code — this account was not logged in.");
          }
        }
        const session = await issueSession();
        await db.update(schema.profile).set({
          sessionTokenHash: session.hash,
          authProvider: existing.authProvider ?? args.provider,
          authSubject: existing.authSubject ?? subject,
          email: existing.email ?? (args.provider === "google" ? args.email : null),
          /* Claiming a handle at sign-in never verifies it — linking
             (with consent) is the separate linkInstagram step. */
          settings: args.provider === "instagram" && !settings.instagramConnected
            ? JSON.stringify({ ...settings, igHandle: args.handle ?? "" })
            : existing.settings,
        }).where(eq(schema.profile.id, 1));
        ctx.invalidateQueries();
        return {
          status: "authed" as const, isNew: false, verifyWith: "" as const,
          recoveryCode: "",
          chamberId: existing.chamberId, name: existing.name, role: existing.role,
          email: existing.email ?? args.email ?? "", sessionToken: session.token,
        };
      }
      if (!args.role) {
        return {
          status: "needs-role" as const, isNew: true, verifyWith: "" as const,
          recoveryCode: "",
          chamberId: "", name: args.name ?? "", role: "",
          email: args.email ?? "", sessionToken: "",
        };
      }
      if (!args.consent) throw new Error("Accept Terms and Privacy to continue.");
      const fallbackName = args.handle
        ? args.handle.split(/[._]/).filter(Boolean)
            .map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ")
        : "Chamber member";
      const name = (args.name ?? "").trim() || fallbackName;
      await assertNameNotDemo(ctx, name, existing?.name);
      const session = await issueSession();
      const recoveryAlphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
      const recoveryRaw = [...crypto.getRandomValues(new Uint8Array(8))]
        .map((b) => recoveryAlphabet[b % recoveryAlphabet.length]).join("");
      const recoveryCode = `${recoveryRaw.slice(0, 4)}-${recoveryRaw.slice(4)}`;
      const chamberId = existing && existing.role === args.role
        ? existing.chamberId
        : `${args.role}-${String(Math.floor(100000 + Math.random() * 900000))}`;
      // Instagram sign-up claims the same Chamber handle when it's free.
      let handle = existing?.handle ?? null;
      if (args.provider === "instagram" && args.handle && !handle) {
        const taken = await db.select({ handle: schema.creators.handle }).from(schema.creators);
        if (!taken.some((c) => c.handle.replace(/^@/, "").toLowerCase() === args.handle)) {
          handle = args.handle;
        }
      }
      const values = {
        id: 1, role: args.role, name, chamberId,
        state: existing?.state ?? "Karnataka", city: existing?.city ?? "Bengaluru",
        category: args.category ?? existing?.category ?? "",
        language: existing?.language ?? "Kannada",
        tagline: existing?.tagline ?? "",
        template: existing?.template ?? 0,
        showRate: existing?.showRate ?? 1, showScore: existing?.showScore ?? 1,
        gender: existing?.gender ?? null, showGender: existing?.showGender ?? 0,
        email: args.provider === "google" ? (args.email ?? null) : (existing?.email ?? null),
        phone: existing?.phone ?? null,
        passwordSalt: null, passwordHash: null,
        plan: args.role === "BR" ? "Free Brand Pack" as const : "Free Creator Pack" as const, planCycle: null,
        creditsUsed: 0, creatorPlan: "Free Creator Pack", brandPlan: "Free Brand Pack",
        creatorPlanCycle: null, brandPlanCycle: null,
        creatorCreditsUsed: 0, brandCreditsUsed: 0,
        settings: JSON.stringify(args.provider === "instagram"
          ? { ...settings, instagramConnected: false, igHandle: args.handle ?? "", igScore: 0 }
          : settings),
        billingHistory: existing?.billingHistory ?? "[]",
        sessionTokenHash: session.hash,
        handle, upiId: existing?.upiId ?? null,
        authProvider: args.provider, authSubject: subject,
        recoveryCodeHash: await hashPassword(recoveryRaw, "recovery"),
        accountCreatedAt: existing?.accountCreatedAt ?? Date.now(),
        craft: args.craft ?? existing?.craft ?? "Social / Reels",
        services: args.services ? JSON.stringify(args.services.slice(0, 3)) : (existing?.services ?? "[]"),
        area: args.area ?? existing?.area ?? "",
        tools: args.tools ?? existing?.tools ?? "",
        serviceRates: args.serviceRates ? JSON.stringify(args.serviceRates) : (existing?.serviceRates ?? "[]"),
        portfolioSamples: args.portfolioSamples ? JSON.stringify(args.portfolioSamples) : (existing?.portfolioSamples ?? "[]"),
        collabPref: args.collabPref ?? existing?.collabPref ?? "paid-barter" as const,
      };
      if (existing) await db.update(schema.profile).set(values).where(eq(schema.profile.id, 1));
      else await db.insert(schema.profile).values(values);
      await db.insert(schema.notifications).values({
        actor: chamberId,
        kind: "welcome",
        title: "Welcome (simulated)",
        body: args.provider === "instagram"
          ? "Link Instagram in Profile to unlock your score. Apply free."
          : "Add phone or link Instagram. Apply free.",
        isRead: 0, createdAt: Date.now(),
      });
      ctx.invalidateQueries();
      return {
        status: "authed" as const, isNew: true, verifyWith: "" as const,
        recoveryCode,
        chamberId, name, role: args.role,
        email: values.email ?? "", sessionToken: session.token,
      };
    },
  }),

  resetPassword: defineAction({
    description: "Resets the account password after simulated OTP verification (forgot-password flow).",
    request: z.object({
      identifier: z.string().trim().min(3).max(120),
      newPassword: z.string().min(8, "Password needs at least 8 characters.").max(72),
      otp: z.string().length(6),
    }),
    response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      const db = ctx.db<typeof schema>();
      const [p] = await db.select().from(schema.profile).where(eq(schema.profile.id, 1));
      if (!hasAccountRow(p) || !p) throw new Error("No account found for that email/phone.");
      const id = args.identifier.toLowerCase();
      if (id !== p.email && normPhone(args.identifier) !== p.phone) {
        throw new Error("No account found for that email/phone.");
      }
      if (!p.passwordHash && p.authProvider) {
        throw new Error(`This account uses Continue with ${providerLabel(p.authProvider)} — no password to reset.`);
      }
      await verifyOtp(ctx, args.identifier.includes("@") ? args.identifier : normPhone(args.identifier), "reset", args.otp);
      const salt = newSalt();
      await db.update(schema.profile)
        .set({ passwordSalt: salt, passwordHash: await hashPassword(args.newPassword, salt), sessionTokenHash: null })
        .where(eq(schema.profile.id, 1));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  updateAccount: defineAction({
    description: "Changes account email, phone or password after confirming the current password (simulated).",
    request: z.object({
      currentPassword: z.string().min(1, "Enter your current password to confirm.").max(72),
      email: z.string().trim().toLowerCase().email("Enter a valid email.").max(120).optional(),
      phone: z.string().trim().min(10).max(20).optional(),
      newPassword: z.string().min(8, "New password needs at least 8 characters.").max(72).optional(),
      sessionToken: sessionField,
    }),
    response: z.object({ email: z.string() }),
    async handler(ctx, args) {
      await requireSession(ctx, args.sessionToken);
      const db = ctx.db<typeof schema>();
      const [p] = await db.select().from(schema.profile).where(eq(schema.profile.id, 1));
      if (!hasAccountRow(p) || !p) throw new Error("No account found — Sign up first.");
      // Social-only accounts have no password yet: the live session is the
      // confirmation, and setting a password here adds email/phone Login.
      if (p.passwordHash && p.passwordSalt
        && await hashPassword(args.currentPassword, p.passwordSalt) !== p.passwordHash) {
        throw new Error("Current password is wrong — nothing was changed.");
      }
      const patch: Partial<typeof p> = {};
      if (args.email) patch.email = args.email;
      if (args.phone) patch.phone = normPhone(args.phone);
      if (args.newPassword) {
        const salt = newSalt();
        patch.passwordSalt = salt;
        patch.passwordHash = await hashPassword(args.newPassword, salt);
      }
      await db.update(schema.profile).set(patch).where(eq(schema.profile.id, 1));
      ctx.invalidateQueries();
      return { email: patch.email ?? p.email ?? "" };
    },
  }),

  updateSettings: defineAction({
    description: "Saves notification, privacy, discoverability, blocked-user and theme settings for the account.",
    request: z.object({ settings: settingsSchema.partial(), sessionToken: sessionField }),
    response: z.object({ settings: settingsSchema }),
    async handler(ctx, args) {
      await requireSession(ctx, args.sessionToken);
      const db = ctx.db<typeof schema>();
      const [p] = await db.select().from(schema.profile).where(eq(schema.profile.id, 1));
      if (!p) throw new Error("Create your free account first.");
      const patch = { ...args.settings };
      for (const key of PROTECTED_SETTINGS) delete patch[key];
      const merged = { ...parseSettings(p.settings), ...patch };
      /* WhatsApp alerts are paid-only — free stays in-app. */
      if (!isPaidPlan(sidePlan(p))) merged.whatsappAlerts = false;
      await db.update(schema.profile)
        .set({ settings: JSON.stringify(merged) }).where(eq(schema.profile.id, 1));
      ctx.invalidateQueries();
      return { settings: merged };
    },
  }),

  setPlan: defineAction({
    description: "Activates or cancels the membership for the signed-in side only (Creator plans for creators, Brand plans for brands) after simulated checkout; the amount must match the plan price for the cycle. Resets that side's AI credits and records billing history.",
    request: z.object({
      plan: planName,
      cycle: z.enum(["monthly", "quarterly", "annual", "free"]),
      amount: z.number().int().min(0).max(100000),
      sessionToken: sessionField,
    }),
    response: z.object({ plan: planName, creditsLimit: z.number() }),
    async handler(ctx, args) {
      const profile = await requireSession(ctx, args.sessionToken);
      const allowed = profile.role === "BR" ? BRAND_PLANS : CREATOR_PLANS;
      if (!allowed.includes(args.plan)) {
        throw new Error(profile.role === "BR"
          ? "That is a Creator membership. Switch to your Creator account to buy it."
          : "That is a Brand membership. Switch to your Brand account to buy it.");
      }
      const monthly = PLAN_MONTHLY[args.plan];
      const perMonth = args.cycle === "quarterly" ? Math.round(monthly * 0.9)
        : args.cycle === "annual" ? Math.round(monthly * 0.8) : monthly;
      const months = args.cycle === "quarterly" ? 3 : args.cycle === "annual" ? 12 : 1;
      const expected = monthly === 0 ? 0
        : perMonth * months + Math.round(perMonth * months * 0.18);
      if (monthly === 0 && args.cycle !== "free") throw new Error("Free pack has no billing cycle.");
      if (monthly > 0 && args.cycle === "free") throw new Error("Pick a billing cycle for a paid membership.");
      if (args.amount !== expected) {
        throw new Error("Amount doesn't match this membership — reopen checkout and try again.");
      }
      const db = ctx.db<typeof schema>();
      const [p] = await db.select().from(schema.profile).where(eq(schema.profile.id, 1));
      if (!p) throw new Error("Create your free account first.");
      const history = parseBilling(p.billingHistory);
      history.unshift({
        date: new Date().toISOString().slice(0, 10),
        plan: args.plan, cycle: args.cycle, amount: args.amount,
        status: args.plan.startsWith("Free") ? "Cancelled — back to Free" : "Paid (simulated)",
      });
      await db.update(schema.profile).set({
        ...sidePatch(p, args.plan, args.plan.startsWith("Free") ? null : args.cycle, 0),
        billingHistory: JSON.stringify(history.slice(0, 24)),
      }).where(eq(schema.profile.id, 1));
      await notify(ctx, "plan",
        args.plan.startsWith("Free") ? "Back to Free" : `${args.plan} active ✓`,
        args.plan.startsWith("Free") ? "Applying stays free."
          : "Featured + higher limits on. Your Monthly Barter Match is ready on Home.");
      ctx.invalidateQueries();
      return { plan: args.plan, creditsLimit: creditsLimitFor(args.plan) };
    },
  }),

  useCredit: defineAction({
    description: "Spends one Chamber AI run from the signed-in account's monthly allowance.",
    request: z.object({ sessionToken: sessionField }),
    response: z.object({ creditsUsed: z.number(), creditsLimit: z.number() }),
    async handler(ctx, args) {
      await requireSession(ctx, args.sessionToken);
      const db = ctx.db<typeof schema>();
      const [p] = await db.select().from(schema.profile).where(eq(schema.profile.id, 1));
      if (!p) throw new Error("Create your free account first.");
      const plan = sidePlan(p);
      const limit = creditsLimitFor(plan);
      const used = Math.min(limit, sideCreditsUsed(p) + 1);
      await db.update(schema.profile)
        .set(sidePatch(p, plan, sidePlanCycle(p), used))
        .where(eq(schema.profile.id, 1));
      ctx.invalidateQueries();
      return { creditsUsed: used, creditsLimit: limit };
    },
  }),

  rateDeal: defineAction({
    description: "Records a 1–5 star rating after a deal is paid (brand rates creator, or creator rates brand).",
    request: z.object({
      dealId: z.number().int().positive(),
      rating: z.number().int().min(1).max(5),
      side: z.enum(["creator", "brand"]),
      sessionToken: sessionField,
    }),
    response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      const profile = await requireSession(ctx, args.sessionToken);
      const db = ctx.db<typeof schema>();
      const [deal] = await db.select().from(schema.deals)
        .where(eq(schema.deals.id, args.dealId));
      const isParty = !!deal && deal.isDemo !== 1
        && (args.side === "creator"
          ? isActor(deal.businessActor, profile) && profile.role === "BR"
          : isActor(deal.creatorActor, profile) && profile.role === "CR");
      if (!deal || !isParty) throw new Error("Deal not found.");
      if (deal.status !== "paid") throw new Error("Rating opens after payment.");
      await db.update(schema.deals)
        .set(args.side === "creator" ? { creatorRating: args.rating } : { brandRating: args.rating })
        .where(eq(schema.deals.id, args.dealId));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  exportData: defineAction({
    description: "Returns a JSON copy of the member's account data (no password) for download.",
    request: z.object({ sessionToken: sessionField }),
    response: z.object({ json: z.string() }),
    async handler(ctx, args) {
      await requireSession(ctx, args.sessionToken);
      const state = await loadState(ctx, args.sessionToken);
      return {
        json: JSON.stringify({
          exportedAt: new Date().toISOString(),
          note: "Chamber of Creators prototype data export (simulated account).",
          profile: state.profile,
          shortlistCreatorIds: state.shortlist,
          appliedBriefIds: state.applications,
          sharedInterestBusinessIds: state.interests,
          deals: state.deals.filter((d) => !d.isDemo),
        }, null, 2),
      };
    },
  }),

  deleteAccount: defineAction({
    description: "Deletes the account, profile and personal activity after password confirmation (simulated).",
    request: z.object({ password: z.string().min(1, "Enter your password to confirm deletion.").max(72), sessionToken: sessionField }),
    response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      await requireSession(ctx, args.sessionToken);
      const db = ctx.db<typeof schema>();
      const [p] = await db.select().from(schema.profile).where(eq(schema.profile.id, 1));
      if (!hasAccountRow(p) || !p) throw new Error("No account found.");
      if (p.passwordHash && p.passwordSalt) {
        if (await hashPassword(args.password, p.passwordSalt) !== p.passwordHash) {
          throw new Error("Password is wrong — your account was not deleted.");
        }
      } else if (args.password.trim().toLowerCase() !== providerLabel(p.authProvider).toLowerCase()) {
        throw new Error(`Type ${providerLabel(p.authProvider)} to confirm deletion.`);
      }
      await db.delete(schema.profile).where(eq(schema.profile.id, 1));
      await db.delete(schema.shortlist);
      await db.delete(schema.applications);
      await db.delete(schema.interests);
      await db.delete(schema.savedItems).where(eq(schema.savedItems.actor, p.chamberId));
      await db.delete(schema.connections).where(eq(schema.connections.actor, p.chamberId));
      await db.delete(schema.externalDeals).where(eq(schema.externalDeals.actor, p.chamberId));
      await db.delete(schema.notifications).where(eq(schema.notifications.actor, p.chamberId));
      await db.delete(schema.disputes).where(eq(schema.disputes.actor, p.chamberId));
      await db.delete(schema.reports).where(eq(schema.reports.actor, p.chamberId));
      await db.delete(schema.postSaves).where(eq(schema.postSaves.actor, p.chamberId));
      await db.delete(schema.postApplauds).where(eq(schema.postApplauds.actor, p.chamberId));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  requestOtp: defineAction({
    description: "Generates the one-time phone-verification SMS code for sign-up (single-use, expiring, rate-limited), returned labelled as simulated delivery for this prototype. Login never uses OTP.",
    request: z.object({
      identifier: z.string().trim().min(3).max(120),
      purpose: z.enum(["signup-phone"]),
    }),
    response: z.object({ demoCode: z.string(), expiresInSec: z.number() }),
    async handler(ctx, args) {
      const identifier = normPhone(args.identifier);
      if (!/^(91)?[6-9]\d{9}$/.test(identifier)) {
        throw new Error("Enter a valid 10-digit phone number.");
      }
      /* Simulated delivery is shown only when no account exists yet:
         never for an existing account, so it cannot impersonate one.
         Checking here (not after OTP entry) also stops the user
         wasting the SMS step only to be told to Login. */
      const db = ctx.db<typeof schema>();
      const [existing] = await db.select().from(schema.profile).where(eq(schema.profile.id, 1));
      if (hasAccountRow(existing)) {
        throw new Error(existing && identifier === existing.phone
          ? "Account exists — Login instead."
          : "This device already has a Chamber account — Login instead.");
      }
      const code = await issueOtp(ctx, identifier, args.purpose);
      return { demoCode: code, expiresInSec: 600 };
    },
  }),

  requestResetOtp: defineAction({
    description: "Issues a password-reset code (hashed, single-use, expiring, rate-limited). The code is never returned to the browser; delivery is by email/SMS in the live pilot (simulated in this prototype).",
    request: z.object({
      identifier: z.string().trim().min(3).max(120),
    }),
    response: z.object({ sent: z.literal(true), expiresInSec: z.number() }),
    async handler(ctx, args): Promise<{ sent: true; expiresInSec: number }> {
      const identifier = args.identifier.includes("@")
        ? args.identifier.toLowerCase() : normPhone(args.identifier);
      // Always issue, so the response never reveals whether an account
      // exists; the code itself is never returned to the browser.
      await issueOtp(ctx, identifier, "reset");
      return { sent: true, expiresInSec: 600 };
    },
  }),

  claimHandle: defineAction({
    description: "Claims a chamberofcreators.in/@handle for the signed-in member and saves it to their profile and C-Card.",
    request: z.object({
      handle: z.string().trim().toLowerCase()
        .regex(/^[a-z0-9._]{3,30}$/, "Handle: 3–30 letters, numbers, dots or underscores."),
      sessionToken: sessionField,
    }),
    response: z.object({ handle: z.string() }),
    async handler(ctx, args) {
      await requireSession(ctx, args.sessionToken);
      const db = ctx.db<typeof schema>();
      const taken = await db.select({ handle: schema.creators.handle }).from(schema.creators);
      if (taken.some((c) => c.handle.replace(/^@/, "").toLowerCase() === args.handle)) {
        throw new Error("That handle is taken — try adding your city, e.g. name.blr.");
      }
      await db.update(schema.profile).set({ handle: args.handle })
        .where(eq(schema.profile.id, 1));
      ctx.invalidateQueries();
      return { handle: args.handle };
    },
  }),

  updateUpi: defineAction({
    description: "Saves the member's UPI ID for direct 0%-commission payouts.",
    request: z.object({
      upiId: z.string().trim().max(60),
      sessionToken: sessionField,
    }),
    response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      await requireSession(ctx, args.sessionToken);
      if (args.upiId && !/^[\w.\-]{2,}@[a-zA-Z]{2,}$/.test(args.upiId)) {
        throw new Error("That UPI ID doesn't look right — it should look like name@okhdfcbank.");
      }
      const db = ctx.db<typeof schema>();
      await db.update(schema.profile).set({ upiId: args.upiId || null })
        .where(eq(schema.profile.id, 1));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  createPost: defineAction({
    description: "Publishes a Collab Hub post (achievement, collab brief or creator story).",
    request: z.object({
      kind: z.enum(["achievement", "collab", "story"]),
      title: z.string().trim().min(4, "Give your post a clear title.").max(140),
      body: z.string().trim().min(10, "Add a few details so people can reply.").max(1200),
      budget: z.string().trim().max(60),
      tag: z.string().trim().max(40),
      sessionToken: sessionField,
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const p = await requireSession(ctx, args.sessionToken);
      const db = ctx.db<typeof schema>();
      const [row] = await db.insert(schema.communityPosts).values({
        kind: args.kind, title: args.title, body: args.body,
        budget: args.budget, tag: args.tag,
        authorName: p.name,
        authorHandle: p.handle ?? p.chamberId.toLowerCase(),
        applauds: 0, createdAt: Date.now(),
      }).returning({ id: schema.communityPosts.id });
      if (!row) throw new Error("Could not publish your post.");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  applaudPost: defineAction({
    description: "Applauds a Collab Hub post, or removes the applause (toggle, one per member).",
    request: z.object({ postId: z.number().int().positive(), sessionToken: sessionField }),
    response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      const p = await requireSession(ctx, args.sessionToken);
      const db = ctx.db<typeof schema>();
      const [post] = await db.select().from(schema.communityPosts)
        .where(eq(schema.communityPosts.id, args.postId));
      if (!post) throw new Error("Post not found.");
      const [mine] = await db.select().from(schema.postApplauds)
        .where(and(eq(schema.postApplauds.postId, args.postId),
          eq(schema.postApplauds.actor, p.chamberId)));
      if (mine) {
        await db.delete(schema.postApplauds)
          .where(and(eq(schema.postApplauds.postId, args.postId),
            eq(schema.postApplauds.actor, p.chamberId)));
        await db.update(schema.communityPosts)
          .set({ applauds: Math.max(0, post.applauds - 1) })
          .where(eq(schema.communityPosts.id, args.postId));
      } else {
        await db.insert(schema.postApplauds)
          .values({ postId: args.postId, actor: p.chamberId });
        await db.update(schema.communityPosts)
          .set({ applauds: post.applauds + 1 })
          .where(eq(schema.communityPosts.id, args.postId));
        await notify(ctx, "community", "Post applauded",
          `${post.authorName} · “${post.title.slice(0, 60)}”`);
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  replyPost: defineAction({
    description: "Adds a reply or pitch to a Collab Hub post.",
    request: z.object({
      postId: z.number().int().positive(),
      body: z.string().trim().min(2, "Write a reply first.").max(600),
      sessionToken: sessionField,
    }),
    response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      const p = await requireSession(ctx, args.sessionToken);
      const db = ctx.db<typeof schema>();
      const [post] = await db.select()
        .from(schema.communityPosts).where(eq(schema.communityPosts.id, args.postId));
      if (!post) throw new Error("Post not found.");
      await db.insert(schema.postReplies).values({
        postId: args.postId, body: args.body, authorName: p.name,
        authorHandle: p.handle ?? p.chamberId.toLowerCase(), createdAt: Date.now(),
      });
      await notify(ctx, "community", "Reply posted",
        `${post.authorName} · “${post.title.slice(0, 60)}”`);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  ensureDailyTip: defineAction({
    description: "Publishes today's Tip of the Day (IST, date-seeded rotation) if missing, backfilling the previous six days for the archive. Idempotent; also run daily by schedule.",
    request: z.object({}),
    response: z.object({ date: z.string(), created: z.number() }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      let created = 0;
      for (let offset = 6; offset >= 0; offset--) {
        const date = istDateKey(offset);
        const [existing] = await db.select({ id: schema.communityPosts.id })
          .from(schema.communityPosts)
          .where(eq(schema.communityPosts.tipDate, date));
        if (existing) continue;
        const tip = tipForDate(date);
        await db.insert(schema.communityPosts).values({
          kind: "tip", title: tip.title, body: tip.body,
          budget: "", tag: tip.category, toolId: tip.toolId, tipDate: date,
          authorName: "Chamber of Creators", authorHandle: "chamber",
          applauds: 0, createdAt: tipTimestamp(date),
        }).onConflictDoNothing();
        created++;
        if (offset === 0) {
          await notify(ctx, "tip", "Tip of the Day", tip.title);
        }
      }
      if (created) ctx.invalidateQueries();
      return { date: istDateKey(0), created };
    },
  }),

  toggleSavePost: defineAction({
    description: "Saves a Community post or Tip of the Day to the member's saved list, or removes it (toggle).",
    request: z.object({ postId: z.number().int().positive(), sessionToken: sessionField }),
    response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      const p = await requireSession(ctx, args.sessionToken);
      const db = ctx.db<typeof schema>();
      const [post] = await db.select({ id: schema.communityPosts.id })
        .from(schema.communityPosts).where(eq(schema.communityPosts.id, args.postId));
      if (!post) throw new Error("Post not found.");
      const [mine] = await db.select().from(schema.postSaves)
        .where(and(eq(schema.postSaves.postId, args.postId),
          eq(schema.postSaves.actor, p.chamberId)));
      if (mine) {
        await db.delete(schema.postSaves)
          .where(and(eq(schema.postSaves.postId, args.postId),
            eq(schema.postSaves.actor, p.chamberId)));
      } else {
        await db.insert(schema.postSaves)
          .values({ postId: args.postId, actor: p.chamberId, createdAt: Date.now() });
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  markNotificationsRead: defineAction({
    description: "Marks all notifications as read.",
    request: z.object({ sessionToken: sessionField }),
    response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      const profile = await requireSession(ctx, args.sessionToken);
      const db = ctx.db<typeof schema>();
      await db.update(schema.notifications).set({ isRead: 1 })
        .where(eq(schema.notifications.actor, profile.chamberId));
      await db.update(schema.notifications).set({ isRead: 1 })
        .where(eq(schema.notifications.actor, ""));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  recordUpiReceipt: defineAction({
    description: "Records a simulated direct-UPI advance receipt (0% commission) as a notification.",
    request: z.object({
      clientName: z.string().trim().min(1).max(80),
      title: z.string().trim().min(1).max(120),
      amount: z.number().int().min(1).max(1000000),
      sessionToken: sessionField,
    }),
    response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      const profile = await requireSession(ctx, args.sessionToken);
      const db = ctx.db<typeof schema>();
      await db.insert(schema.notifications).values({
        actor: profile.chamberId,
        kind: "upi",
        title: `UPI advance received — ₹${args.amount.toLocaleString("en-IN")} (simulated)`,
        body: `${args.clientName} paid via UPI. Commission ₹0.`,
        isRead: 0, createdAt: Date.now(),
      });
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  joinDigest: defineAction({
    description: "Joins the Chamber Digest (weekly collab briefs and creator rate benchmarks).",
    request: z.object({ email: z.string().trim().toLowerCase().email("Enter a valid email.").max(120) }),
    response: z.object({ ok: z.literal(true), already: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [existing] = await db.select().from(schema.digestSignups)
        .where(eq(schema.digestSignups.email, args.email));
      if (!existing) {
        await db.insert(schema.digestSignups)
          .values({ email: args.email, createdAt: Date.now() });
      }
      return { ok: true as const, already: !!existing };
    },
  }),


  submitQuery: defineAction({
    description: "Saves a visitor query from the Home Query section (name, email-or-phone contact, creator/brand, question).",
    request: z.object({
      name: z.string().trim().min(1, "Enter your name.").max(80),
      contact: z.string().trim().min(5, "Enter your email or phone.").max(120),
      role: z.enum(["CR", "BR"]),
      question: z.string().trim().min(3, "Write your question.").max(1000),
    }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args) {
      const contact = args.contact.trim();
      const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact);
      const digits = contact.replace(/\D/g, "");
      if (!isEmail && digits.length < 10) {
        throw new Error("Enter a valid email or 10-digit phone.");
      }
      const db = ctx.db<typeof schema>();
      await db.insert(schema.visitorQueries).values({
        name: args.name.trim(),
        contact: isEmail ? contact.toLowerCase() : digits,
        role: args.role, question: args.question.trim(), createdAt: Date.now(),
      });
      return { ok: true as const };
    },
  }),

  submitFeedback: defineAction({
    description: "Saves member feedback (mood, category, message and the page it was sent from).",
    request: z.object({
      mood: z.enum(["loved", "okay", "needs-work"]),
      category: z.enum(["idea", "bug", "praise", "other"]),
      message: z.string().trim().min(1, "Tell us a little more.").max(1000),
      page: z.string().trim().max(40).default(""),
      sessionToken: z.string().min(1),
    }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args) {
      await requireSession(ctx, args.sessionToken);
      const db = ctx.db<typeof schema>();
      await db.insert(schema.feedback).values({
        mood: args.mood, category: args.category,
        message: args.message, page: args.page, createdAt: Date.now(),
      });
      return { ok: true as const };
    },
  }),

  quickSignUp: defineAction({
    description: "Quick sign-up (default path): name, phone verified once by simulated SMS, password for email/phone login, optional email (free verification link, simulated), craft/category and optional handle. Login never uses OTP.",
    request: z.object({
      role: z.enum(["CR", "BR"]),
      name: z.string().trim().min(1, "Enter your name.").max(80),
      phone: z.string().trim().min(10, "Enter a valid 10-digit phone number.").max(20),
      phoneOtp: z.string().length(6),
      password: z.string().min(8, "Password needs at least 8 characters.").max(72),
      email: z.string().trim().toLowerCase().email("Enter a valid email.").max(120).optional(),
      category: z.string().trim().min(1).max(40).optional(),
      handle: z.string().trim().toLowerCase().regex(/^[a-z0-9._]{3,30}$/).optional(),
      state: z.string().trim().min(1).max(40).optional(),
      city: z.string().trim().min(1).max(40).optional(),
      craft: z.string().trim().min(1).max(40).optional(),
      services: z.array(z.string().trim().min(1).max(40)).max(3).optional(),
      collabPref: z.enum(["paid-only", "barter-only", "paid-barter"]).optional(),
    }),
    response: z.object({ chamberId: z.string(), name: z.string(), role: z.enum(["CR", "BR"]), email: z.string(), sessionToken: z.string() }),
    async handler(ctx, args) {
      const phoneCheck = normPhone(args.phone);
      if (!/^(91)?[6-9]\d{9}$/.test(phoneCheck)) {
        throw new Error("Enter a valid 10-digit phone number.");
      }
      const db = ctx.db<typeof schema>();
      const [existing] = await db.select().from(schema.profile).where(eq(schema.profile.id, 1));
      if (hasAccountRow(existing)) {
        throw new Error("This device already has a Chamber account — Login instead.");
      }
      if (args.handle) {
        const taken = await db.select({ handle: schema.creators.handle }).from(schema.creators);
        if (taken.some((c) => c.handle.replace(/^@/, "").toLowerCase() === args.handle)) {
          throw new Error("That handle is taken — try adding your city, e.g. name.blr.");
        }
      }
      const phone = normPhone(args.phone);
      if (phone.length < 10 || phone.length > 15) throw new Error("Enter a valid 10-digit phone number.");
      await assertNameNotDemo(ctx, args.name, existing?.name);
      await verifyOtp(ctx, phoneCheck, "signup-phone", args.phoneOtp);
      const salt = newSalt();
      const session = await issueSession();
      const chamberId = existing && existing.role === args.role
        ? existing.chamberId
        : `${args.role}-${String(Math.floor(100000 + Math.random() * 900000))}`;
      const city = args.city ?? existing?.city ?? "Bengaluru";
      const values = {
        id: 1, role: args.role, name: args.name, chamberId,
        state: args.state ?? existing?.state ?? "Karnataka",
        city, category: args.category ?? existing?.category ?? "", language: existing?.language ?? "Kannada",
        tagline: existing?.tagline ?? "",
        template: existing?.template ?? 0,
        showRate: existing?.showRate ?? 1, showScore: existing?.showScore ?? 1,
        gender: existing?.gender ?? null, showGender: existing?.showGender ?? 0,
        email: args.email ?? existing?.email ?? null, phone,
        passwordSalt: salt,
        // Password set at quick sign-up so the account can always sign back in.
        passwordHash: await hashPassword(args.password, salt),
        plan: args.role === "BR" ? "Free Brand Pack" as const : "Free Creator Pack" as const, planCycle: null,
        creditsUsed: 0, creatorPlan: "Free Creator Pack", brandPlan: "Free Brand Pack",
        creatorPlanCycle: null, brandPlanCycle: null,
        creatorCreditsUsed: 0, brandCreditsUsed: 0,
        settings: existing?.settings ?? JSON.stringify(DEFAULT_SETTINGS),
        billingHistory: existing?.billingHistory ?? "[]",
        sessionTokenHash: session.hash,
        handle: args.handle ?? existing?.handle ?? null,
        upiId: existing?.upiId ?? null,
        accountCreatedAt: existing?.accountCreatedAt ?? Date.now(),
        craft: args.craft ?? existing?.craft ?? "Social / Reels",
        services: args.services ? JSON.stringify(args.services.slice(0, 3)) : (existing?.services ?? "[]"),
        collabPref: args.collabPref ?? existing?.collabPref ?? "paid-barter",
      };
      if (existing) await db.update(schema.profile).set(values).where(eq(schema.profile.id, 1));
      else await db.insert(schema.profile).values(values);
      await db.insert(schema.notifications).values({
        actor: chamberId,
        kind: "welcome",
        title: "Welcome (simulated)",
        body: "Link Instagram or add samples. Apply free.",
        isRead: 0, createdAt: Date.now(),
      });
      ctx.invalidateQueries();
      return { chamberId, name: args.name, role: args.role, email: values.email ?? "", sessionToken: session.token };
    },
  }),

  raiseDispute: defineAction({
    description: "Raises a dispute case on a deal (no-show, non-payment, quality or other); Chamber support reviews the deal sheet and decides within 48 hours. Payment itself stays direct between brand and creator.",
    request: z.object({
      dealId: z.number().int().positive(),
      reason: z.enum(["Creator did not post", "Shop did not pay", "Quality not as agreed", "Deadline missed", "Other"]),
      details: z.string().trim().max(500),
      sessionToken: sessionField,
    }),
    response: z.object({ id: z.number(), status: z.enum(["open", "reviewing", "resolved"]) }),
    async handler(ctx, args) {
      const profile = await requireSession(ctx, args.sessionToken);
      const db = ctx.db<typeof schema>();
      const [deal] = await db.select().from(schema.deals).where(eq(schema.deals.id, args.dealId));
      if (!deal || deal.isDemo === 1
        || (!isActor(deal.creatorActor, profile) && !isActor(deal.businessActor, profile))) {
        throw new Error("Deal not found.");
      }
      const [row] = await db.insert(schema.disputes).values({
        actor: profile.chamberId,
        dealId: args.dealId, reason: args.reason, details: args.details,
        status: "open", createdAt: Date.now(),
      }).returning({ id: schema.disputes.id });
      if (!row) throw new Error("Could not raise the dispute.");
      await db.insert(schema.notifications).values({
        actor: profile.chamberId,
        kind: "dispute",
        title: `Dispute case #${row.id} opened (simulated)`,
        body: `${args.reason} · ${deal.title}. Support decision in 48 hours.`,
        isRead: 0, createdAt: Date.now(),
      });
      ctx.invalidateQueries();
      return { id: row.id, status: "open" as const };
    },
  }),

  reportUser: defineAction({
    description: "Reports a member and blocks them immediately: they are added to the blocked list and hidden from discovery and chat prompts.",
    request: z.object({
      targetName: z.string().trim().min(1).max(80),
      reason: z.string().trim().min(1).max(200),
      sessionToken: sessionField,
    }),
    response: z.object({ ok: z.literal(true), blockedUsers: z.array(z.string()) }),
    async handler(ctx, args): Promise<{ ok: true; blockedUsers: string[] }> {
      const p = await requireSession(ctx, args.sessionToken);
      const db = ctx.db<typeof schema>();
      const settings = parseSettings(p.settings);
      const blockedUsers = settings.blockedUsers.includes(args.targetName)
        ? settings.blockedUsers : [...settings.blockedUsers, args.targetName].slice(0, 50);
      await db.insert(schema.reports).values({
        actor: p.chamberId,
        targetName: args.targetName, reason: args.reason, blocked: 1, createdAt: Date.now(),
      });
      await db.update(schema.profile)
        .set({ settings: JSON.stringify({ ...settings, blockedUsers }) })
        .where(eq(schema.profile.id, 1));
      ctx.invalidateQueries();
      return { ok: true, blockedUsers };
    },
  }),

  rebookDeal: defineAction({
    description: "One-tap repeat booking: creates a new deal with the same creator and shop for next weekend, or a monthly 4-reel content pack at a bundle price.",
    request: z.object({
      dealId: z.number().int().positive(),
      kind: z.enum(["weekend", "monthly-pack"]),
      sessionToken: sessionField,
    }),
    response: z.object({ id: z.number(), amount: z.number() }),
    async handler(ctx, args) {
      const profile = await requireSession(ctx, args.sessionToken);
      const db = ctx.db<typeof schema>();
      const [deal] = await db.select().from(schema.deals).where(eq(schema.deals.id, args.dealId));
      if (!deal || deal.isDemo === 1 || profile.role !== "BR"
        || !isActor(deal.businessActor, profile)) {
        throw new Error("Only the brand on this deal can rebook.");
      }
      const amount = args.kind === "monthly-pack" ? Math.round(deal.amount * 4 * 0.85) : deal.amount;
      const d = new Date(); d.setDate(d.getDate() + (args.kind === "monthly-pack" ? 30 : 7));
      const iso = d.toISOString().slice(0, 10);
      const [row] = await db.insert(schema.deals).values({
        creatorName: deal.creatorName, businessName: deal.businessName,
        title: args.kind === "monthly-pack"
          ? `Monthly content pack — 4 reels with ${deal.creatorName}`
          : `Repeat booking — ${deal.title}`,
        amount, status: "brief", deadline: iso,
        deliverables: args.kind === "monthly-pack" ? "4 reels over the month + 4 stories" : deal.deliverables,
        usageRights: deal.usageRights, revisions: deal.revisions,
        paymentDate: iso, isDemo: 0,
        creatorActor: deal.creatorActor, businessActor: deal.businessActor,
      }).returning({ id: schema.deals.id });
      if (!row) throw new Error("Could not create the repeat booking.");
      ctx.invalidateQueries();
      return { id: row.id, amount };
    },
  }),

  submitManualVerification: defineAction({
    description: "Manual Instagram-insights verification fallback: marks the account pending Chamber review of an uploaded insights screenshot (simulated upload).",
    request: z.object({ sessionToken: sessionField }),
    response: z.object({ status: z.enum(["pending", "verified"]), date: z.string() }),
    async handler(ctx, args) {
      const p = await requireSession(ctx, args.sessionToken);
      const db = ctx.db<typeof schema>();
      const settings = parseSettings(p.settings);
      const date = new Date().toISOString().slice(0, 10);
      await db.update(schema.profile).set({
        settings: JSON.stringify({ ...settings, manualVerify: "pending", manualVerifyDate: date }),
      }).where(eq(schema.profile.id, 1));
      ctx.invalidateQueries();
      return { status: "pending" as const, date };
    },
  }),

  linkInstagram: defineAction({
    description: "Links Instagram (simulated read-only consent in this prototype) and stores server-derived insights + Organic Score. The client can never supply its own score or verified status.",
    request: z.object({
      handle: z.string().trim().toLowerCase()
        .regex(/^@?[a-z0-9._]{2,30}$/, "Instagram handle: 2–30 letters, numbers, dots or underscores."),
      sessionToken: sessionField,
    }),
    response: z.object({ settings: settingsSchema }),
    async handler(ctx, args) {
      const p = await requireSession(ctx, args.sessionToken);
      const ins = deriveIgInsights(args.handle.replace(/^@/, ""), p.city);
      const settings: AccountSettings = {
        ...parseSettings(p.settings),
        instagramConnected: true, igSkipped: false,
        igHandle: ins.handle, igFollowers: ins.followers, igReach7d: ins.reach7d,
        igEngagement: ins.engagement, igAudienceCity: ins.audienceCity,
        igAudienceCityPct: ins.audienceCityPct,
        igAudienceLangPct: ins.audienceLangPct, igScore: ins.score,
        igSyncedAt: new Date().toISOString(),
      };
      const db = ctx.db<typeof schema>();
      await db.update(schema.profile).set({ settings: JSON.stringify(settings) })
        .where(eq(schema.profile.id, 1));
      ctx.invalidateQueries();
      return { settings };
    },
  }),

  unlinkInstagram: defineAction({
    description: "Disconnects Instagram and clears the stored insights and score.",
    request: z.object({ sessionToken: sessionField }),
    response: z.object({ settings: settingsSchema }),
    async handler(ctx, args) {
      const p = await requireSession(ctx, args.sessionToken);
      const settings: AccountSettings = {
        ...parseSettings(p.settings),
        instagramConnected: false, igHandle: "", igFollowers: 0, igReach7d: 0,
        igEngagement: 0, igAudienceCity: "", igAudienceCityPct: 0,
        igAudienceLangPct: 0, igScore: 0, igSyncedAt: "",
      };
      const db = ctx.db<typeof schema>();
      await db.update(schema.profile).set({ settings: JSON.stringify(settings) })
        .where(eq(schema.profile.id, 1));
      ctx.invalidateQueries();
      return { settings };
    },
  }),

  saveBrandKit: defineAction({
    description: "Saves the Brand Kit on the account (not just this device): custom logo/colours/font are paid-only on either side; free members may save a preset-palette mode. The logo image is stored as a blob.",
    request: z.object({
      kit: z.object({
        primary: z.string().trim().min(1).max(30),
        secondary: z.string().trim().min(1).max(30),
        font: z.string().trim().min(1).max(80),
        /* data: URL for a new logo, blob URL when unchanged, "" for none */
        logo: z.string().max(2200000),
        name: z.string().trim().max(80),
        handle: z.string().trim().max(40),
      }).nullable(),
      mode: z.string().trim().min(1).max(60),
      sessionToken: sessionField,
    }),
    response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      const profile = await requireSession(ctx, args.sessionToken);
      const paid = isPaidPlan(sidePlan(profile));
      if (args.mode === "kit" && !paid) {
        throw new Error("Saving a custom Brand Kit is a membership feature. Free keeps preset palettes.");
      }
      if (args.kit && !paid && args.mode === "kit") {
        throw new Error("Saving a custom Brand Kit is a membership feature.");
      }
      const db = ctx.db<typeof schema>();
      let logoKey = "";
      let kitOut: { primary: string; secondary: string; font: string; name: string; handle: string } | null = null;
      if (args.kit && paid) {
        const { logo, ...rest } = args.kit;
        kitOut = rest;
        if (logo.startsWith("data:")) {
          const match = /^data:(image\/(?:png|jpeg|svg\+xml));base64,(.+)$/.exec(logo);
          if (!match) throw new Error("Logo must be SVG, PNG or JPG.");
          const bytes = Uint8Array.from(atob(match[2] ?? ""), (c) => c.charCodeAt(0));
          if (bytes.length > 1500000) throw new Error("Logo under 1.5 MB, please.");
          logoKey = `brand-kit/${profile.chamberId}/logo`;
          await ctx.blobs.put(logoKey, bytes, { contentType: match[1] ?? "image/png" });
        } else if (logo) {
          /* Unchanged logo already stored as a blob on the account. */
          try {
            const prev = JSON.parse(profile.brandKit || "{}") as { logoKey?: string };
            logoKey = prev.logoKey ?? "";
          } catch { logoKey = ""; }
        }
      } else if (profile.brandKit) {
        /* Preset/none mode keeps any previously saved paid kit intact. */
        try {
          const prev = JSON.parse(profile.brandKit) as {
            kit?: typeof kitOut; logoKey?: string;
          };
          kitOut = prev.kit ?? null;
          logoKey = prev.logoKey ?? "";
        } catch { /* ignore */ }
      }
      await db.update(schema.profile).set({
        brandKit: JSON.stringify({ kit: kitOut, mode: args.mode, logoKey }),
      }).where(eq(schema.profile.id, 1));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  signOut: defineAction({
    description: "Revokes the current server session token.",
    request: z.object({ sessionToken: sessionField }),
    response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      const db = ctx.db<typeof schema>();
      const [p] = await db.select().from(schema.profile).where(eq(schema.profile.id, 1));
      if (p?.sessionTokenHash &&
          await hashPassword(args.sessionToken, "session") === p.sessionTokenHash) {
        await db.update(schema.profile).set({ sessionTokenHash: null })
          .where(eq(schema.profile.id, 1));
        ctx.invalidateQueries();
      }
      return { ok: true };
    },
  }),
} satisfies ActionsModule;
