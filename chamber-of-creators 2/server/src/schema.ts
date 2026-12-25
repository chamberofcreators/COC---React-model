import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const creators = sqliteTable("creators", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  chamberId: text("chamber_id").notNull(),
  name: text("name").notNull(),
  handle: text("handle").notNull(),
  state: text("state").notNull().default("Karnataka"),
  city: text("city").notNull(),
  category: text("category").notNull(),
  language: text("language").notNull(),
  bio: text("bio").notNull(),
  followers: integer("followers").notNull(),
  reach7d: integer("reach_7d").notNull(),
  engagement: real("engagement").notNull(),
  organicScore: integer("organic_score").notNull(),
  reelPrice: integer("reel_price").notNull(),
  storyPrice: integer("story_price").notNull(),
  barter: integer("barter").notNull(),
  travelKm: integer("travel_km").notNull(),
  availability: text("availability").notNull(),
  available: integer("available").notNull(),
  rating: real("rating").notNull(),
  collabs: integer("collabs").notNull(),
  responseHrs: real("response_hrs").notNull(),
  audienceCity: text("audience_city").notNull(),
  audienceCityPct: integer("audience_city_pct").notNull(),
  audienceLangPct: integer("audience_lang_pct").notNull(),
  ageSplit: text("age_split").notNull(),
  portfolio: text("portfolio").notNull(), // JSON [{title, views}]
  // Optional, self-selected. Only ever shown/filtered when showGender is 1;
  // "prefer-not-to-say" is never displayed publicly.
  gender: text("gender", { enum: ["female", "male", "non-binary", "prefer-not-to-say"] }),
  showGender: integer("show_gender").notNull().default(1),
  // Every individual creator, not only influencers: primary craft, up to 3
  // services (JSON string[]), Bengaluru area, optional tools/gear, per-service
  // rate card (JSON [{label, price, unit}]) and how proof is verified.
  craft: text("craft").notNull().default("Social / Reels"),
  services: text("services").notNull().default("[]"),
  area: text("area").notNull().default(""),
  tools: text("tools").notNull().default(""),
  serviceRates: text("service_rates").notNull().default("[]"),
  verifiedKind: text("verified_kind", { enum: ["instagram", "portfolio"] }).notNull().default("instagram"),
  // Private contact — only ever sent to a signed-in viewer who has a
  // confirmed (accepted or later) deal with this creator; masked otherwise.
  contactPhone: text("contact_phone").notNull().default(""),
  contactEmail: text("contact_email").notNull().default(""),
  collabPref: text("collab_pref", { enum: ["paid-only", "barter-only", "paid-barter"] }).notNull().default("paid-barter"),
});

export const businesses = sqliteTable("businesses", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  chamberId: text("chamber_id").notNull(),
  name: text("name").notNull(),
  state: text("state").notNull().default("Karnataka"),
  city: text("city").notNull(),
  category: text("category").notNull(),
  language: text("language").notNull(),
  bio: text("bio").notNull(),
  rating: real("rating").notNull(),
  collabs: integer("collabs").notNull(),
  budgetRange: text("budget_range").notNull(),
  responseHrs: real("response_hrs").notNull(),
  area: text("area").notNull().default(""),
  // Private contact — masked until a deal with this brand is confirmed.
  contactPhone: text("contact_phone").notNull().default(""),
  contactEmail: text("contact_email").notNull().default(""),
  igLinked: integer("ig_linked").notNull().default(1),
});

export const briefs = sqliteTable("briefs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  businessName: text("business_name").notNull(),
  title: text("title").notNull(),
  state: text("state").notNull().default("Karnataka"),
  city: text("city").notNull(),
  category: text("category").notNull(),
  language: text("language").notNull(),
  budget: integer("budget").notNull(),
  deadline: text("deadline").notNull(),
  slots: integer("slots").notNull(),
  description: text("description").notNull(),
  featured: integer("featured").notNull().default(0),
  // Craft/service needed (Design, Photography, Editing…) + Bengaluru area.
  craft: text("craft").notNull().default(""),
  area: text("area").notNull().default(""),
  /* Immutable owner account id (Chamber number digits; "demo" for
     seeded gigs). Authorization uses this, never the editable name. */
  ownerActor: text("owner_actor").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const deals = sqliteTable("deals", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  creatorName: text("creator_name").notNull(),
  businessName: text("business_name").notNull(),
  title: text("title").notNull(),
  amount: integer("amount").notNull(),
  status: text("status", { enum: ["brief", "accepted", "submitted", "approved", "posted", "paid"] }).notNull(),
  deadline: text("deadline").notNull(),
  deliverables: text("deliverables").notNull(),
  usageRights: text("usage_rights").notNull(),
  revisions: integer("revisions").notNull(),
  paymentDate: text("payment_date").notNull(),
  // Service-gig terms: how files are handed over + raw/source files.
  handover: text("handover").notNull().default(""),
  rawFiles: text("raw_files").notNull().default(""),
  creatorRating: real("creator_rating"),
  brandRating: real("brand_rating"),
  // Seeded demo deals are labelled and read-only; real deals are party-only.
  isDemo: integer("is_demo").notNull().default(0),
  /* Immutable party account ids (Chamber number digits; "demo" for
     seeded/demo-directory parties). Consent/contact authorization
     uses these, never editable display names. */
  creatorActor: text("creator_actor").notNull().default(""),
  businessActor: text("business_actor").notNull().default(""),
  /* Monthly Barter Match deal: amount 0, barter terms, and neither side
     can self-accept — contact unlocks only when the other party accepts. */
  isBarter: integer("is_barter").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

/* Monthly Barter Match (paid membership perk): one best-fit barter
   suggestion per paid month per side. actor = full Chamber ID of the
   side (CR-… / BR-…), monthKey = IST YYYY-MM. Skips are recorded so the
   next-best suggestion shows; one accepted row uses that month's match. */
export const barterMatches = sqliteTable("barter_matches", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  actor: text("actor").notNull(),
  monthKey: text("month_key").notNull(),
  counterpartKind: text("counterpart_kind", { enum: ["creator", "brand"] }).notNull(),
  counterpartId: integer("counterpart_id").notNull(),
  counterpartName: text("counterpart_name").notNull(),
  status: text("status", { enum: ["accepted", "skipped"] }).notNull(),
  dealId: integer("deal_id"),
  matchScore: integer("match_score").notNull().default(0),
  createdAt: integer("created_at").notNull(),
});

/* Per-account rows: actor = Chamber ID. Legacy rows carry actor ""
   and are claimed by the existing account on its next sign-in state
   load (they were created by that single prototype account). */
export const shortlist = sqliteTable("shortlist", {
  creatorId: integer("creator_id").notNull(),
  actor: text("actor").notNull().default(""),
});

export const applications = sqliteTable("applications", {
  briefId: integer("brief_id").notNull(),
  actor: text("actor").notNull().default(""),
  /* Applicant snapshot taken server-side at apply time, so the brand
     who posted the gig can actually see who applied (name, craft,
     city, language, score) and shortlist / send a deal. */
  applicantName: text("applicant_name").notNull().default(""),
  applicantHandle: text("applicant_handle").notNull().default(""),
  craft: text("craft").notNull().default(""),
  city: text("city").notNull().default(""),
  language: text("language").notNull().default(""),
  score: integer("score").notNull().default(0),
  status: text("status", { enum: ["applied", "shortlisted", "rejected"] }).notNull().default("applied"),
  createdAt: integer("created_at").notNull().default(0),
});

export const interests = sqliteTable("interests", {
  businessId: integer("business_id").notNull(),
  actor: text("actor").notNull().default(""),
});

export const pilotReservations = sqliteTable("pilot_reservations", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  // Stored normalized (digits, with country code when supplied). Never sent
  // back to clients — only aggregate counts leave the server.
  phone: text("phone").notNull().unique(),
  role: text("role", { enum: ["CR", "BR"] }).notNull(),
  city: text("city").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const profile = sqliteTable("profile", {
  id: integer("id").primaryKey(),
  role: text("role").notNull(),
  name: text("name").notNull(),
  chamberId: text("chamber_id").notNull(),
  state: text("state").notNull().default("Karnataka"),
  city: text("city").notNull(),
  category: text("category").notNull(),
  language: text("language").notNull(),
  tagline: text("tagline").notNull(),
  template: integer("template").notNull(),
  showRate: integer("show_rate").notNull(),
  showScore: integer("show_score").notNull(),
  // For CR this is the creator's gender; for BR, the contact person's.
  // Optional and private unless showGender is 1.
  gender: text("gender", { enum: ["female", "male", "non-binary", "prefer-not-to-say"] }),
  showGender: integer("show_gender").notNull().default(0),
  // Account credentials (simulated auth for the prototype). Password is
  // stored only as a salted SHA-256 hash; email/phone are masked in
  // getState and never shown to other members.
  email: text("email"),
  phone: text("phone"),
  passwordHash: text("password_hash"),
  passwordSalt: text("password_salt"),
  plan: text("plan").notNull().default("Starter Free"),
  planCycle: text("plan_cycle"),
  creditsUsed: integer("credits_used").notNull().default(0),
  settings: text("settings").notNull().default("{}"), // JSON AccountSettings
  billingHistory: text("billing_history").notNull().default("[]"), // JSON entries
  // Hash of the current server-issued session token (rotated on login).
  sessionTokenHash: text("session_token_hash"),
  handle: text("handle"),
  upiId: text("upi_id"),
  // Social login (simulated in this prototype): provider + stable subject
  // (Google email / Instagram handle). A social-only account may have no
  // email, phone or password, so account existence checks include these.
  authProvider: text("auth_provider", { enum: ["google", "instagram"] }),
  authSubject: text("auth_subject"),
  // Hash of the one-time recovery code shown at social Sign up. Returning
  // social Login must prove ownership with the account password or this
  // code — never with the email/handle alone (simulated provider).
  recoveryCodeHash: text("recovery_code_hash"),
  // Account creation instant (ms) — drives the 10-run first-month AI taste.
  accountCreatedAt: integer("account_created_at"),
  // Creator craft profile (see creators table). portfolioSamples is
  // JSON [{title, type}] — reels/photos/design/video/art samples.
  craft: text("craft").notNull().default("Social / Reels"),
  services: text("services").notNull().default("[]"),
  area: text("area").notNull().default(""),
  tools: text("tools").notNull().default(""),
  serviceRates: text("service_rates").notNull().default("[]"),
  portfolioSamples: text("portfolio_samples").notNull().default("[]"),
  collabPref: text("collab_pref", { enum: ["paid-only", "barter-only", "paid-barter"] }).notNull().default("paid-barter"),
  // Membership is per side: a Creator plan never leaks into the Brand
  // side (or back). plan/planCycle/creditsUsed mirror the active side
  // for older reads; these columns are the source of truth.
  creatorPlan: text("creator_plan").notNull().default("Free Creator Pack"),
  brandPlan: text("brand_plan").notNull().default("Free Brand Pack"),
  creatorPlanCycle: text("creator_plan_cycle"),
  brandPlanCycle: text("brand_plan_cycle"),
  creatorCreditsUsed: integer("creator_credits_used").notNull().default(0),
  brandCreditsUsed: integer("brand_credits_used").notNull().default(0),
  // Brand Kit saved on the account (JSON {kit, mode, logoKey}); the logo
  // bytes live in blobs, only the key is stored here.
  brandKit: text("brand_kit").notNull().default(""),
});

export const otpChallenges = sqliteTable("otp_challenges", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  identifier: text("identifier").notNull(),
  purpose: text("purpose", { enum: ["signup-email", "signup-phone", "reset"] }).notNull(),
  codeHash: text("code_hash").notNull(),
  attempts: integer("attempts").notNull().default(0),
  used: integer("used").notNull().default(0),
  expiresAt: integer("expires_at").notNull(),
  createdAt: integer("created_at").notNull(),
});

export const communityPosts = sqliteTable("community_posts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  kind: text("kind", { enum: ["achievement", "collab", "story", "tip"] }).notNull(),
  authorName: text("author_name").notNull(),
  authorHandle: text("author_handle").notNull(),
  title: text("title").notNull(),
  body: text("body").notNull(),
  budget: text("budget").notNull().default(""),
  tag: text("tag").notNull().default(""),
  applauds: integer("applauds").notNull().default(0),
  // Tip of the Day: IST date key (YYYY-MM-DD, unique) + free tool to try.
  tipDate: text("tip_date"),
  toolId: text("tool_id").notNull().default(""),
  createdAt: integer("created_at").notNull(),
});

export const postSaves = sqliteTable("post_saves", {
  postId: integer("post_id").notNull(),
  actor: text("actor").notNull(),
  createdAt: integer("created_at").notNull(),
});

/* Saved items per account: creators, brands, gigs (bookmark icons). */
export const savedItems = sqliteTable("saved_items", {
  actor: text("actor").notNull(),
  kind: text("kind", { enum: ["creator", "brand", "gig"] }).notNull(),
  refId: integer("ref_id").notNull(),
  createdAt: integer("created_at").notNull(),
});

/* Peer connection requests (creator→creator, brand→brand). */
export const connections = sqliteTable("connections", {
  actor: text("actor").notNull(),
  targetName: text("target_name").notNull(),
  targetKind: text("target_kind", { enum: ["creator", "brand"] }).notNull(),
  createdAt: integer("created_at").notNull(),
});

export const postReplies = sqliteTable("post_replies", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  postId: integer("post_id").notNull(),
  authorName: text("author_name").notNull(),
  authorHandle: text("author_handle").notNull(),
  body: text("body").notNull(),
  createdAt: integer("created_at").notNull(),
});

export const postApplauds = sqliteTable("post_applauds", {
  postId: integer("post_id").notNull(),
  actor: text("actor").notNull(),
});

export const notifications = sqliteTable("notifications", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  // actor = Chamber ID of the owner; "demo" for seeded demo rows.
  actor: text("actor").notNull().default(""),
  kind: text("kind").notNull(),
  title: text("title").notNull(),
  body: text("body").notNull(),
  isRead: integer("is_read").notNull().default(0),
  createdAt: integer("created_at").notNull(),
});

export const digestSignups = sqliteTable("digest_signups", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  email: text("email").notNull().unique(),
  createdAt: integer("created_at").notNull(),
});

/* Member feedback from the floating tab / footer. Anonymous by design. */
export const feedback = sqliteTable("feedback", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  mood: text("mood", { enum: ["loved", "okay", "needs-work"] }).notNull(),
  category: text("category", { enum: ["idea", "bug", "praise", "other"] }).notNull(),
  message: text("message").notNull(),
  page: text("page").notNull().default(""),
  createdAt: integer("created_at").notNull(),
});

export const disputes = sqliteTable("disputes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  actor: text("actor").notNull().default(""),
  dealId: integer("deal_id").notNull(),
  reason: text("reason").notNull(),
  details: text("details").notNull().default(""),
  status: text("status", { enum: ["open", "reviewing", "resolved"] }).notNull().default("open"),
  createdAt: integer("created_at").notNull(),
});

export const reports = sqliteTable("reports", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  actor: text("actor").notNull().default(""),
  targetName: text("target_name").notNull(),
  reason: text("reason").notNull(),
  blocked: integer("blocked").notNull().default(1),
  createdAt: integer("created_at").notNull(),
});

/* Deals tracked outside Chamber (any client): invoice, advance,
   balance follow-up. Per account (actor = Chamber ID). */
export const externalDeals = sqliteTable("external_deals", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  actor: text("actor").notNull(),
  clientName: text("client_name").notNull(),
  contact: text("contact").notNull().default(""),
  work: text("work").notNull(),
  amount: integer("amount").notNull(),
  advance: integer("advance").notNull().default(0),
  advancePaid: integer("advance_paid").notNull().default(0),
  balancePaid: integer("balance_paid").notNull().default(0),
  deadline: text("deadline").notNull().default(""),
  notes: text("notes").notNull().default(""),
  stage: text("stage", { enum: ["created", "invoiced", "advance", "delivered", "paid"] }).notNull().default("created"),
  createdAt: integer("created_at").notNull(),
});

/* Visitor queries from the Home Query section (not signed in):
   name, email-or-phone contact, creator/brand, question.
   Contact is never sent back to clients. */
export const visitorQueries = sqliteTable("visitor_queries", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  contact: text("contact").notNull(),
  role: text("role", { enum: ["CR", "BR"] }).notNull(),
  question: text("question").notNull(),
  createdAt: integer("created_at").notNull(),
});
