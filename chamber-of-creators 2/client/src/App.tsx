import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import {
  ArrowUp, BadgeCheck, Bell, Bookmark, Check, CalendarClock, ChevronLeft, ChevronRight, Compass, Crown, Download, Eye, Handshake,
  ChevronDown, Home, IdCard, Instagram, LayoutGrid, LifeBuoy, Lock, LogOut, MapPin, Menu, Moon, Palette, Pause, Play, Plus, Search, Settings as SettingsIcon, ShieldCheck, Sparkles, Sun, TrendingUp, UserRound, Wallet, X
} from "lucide-react";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api } from "./api";
import { BriefCard, BusinessCard, CreatorCard, DealCard, DemoChip, FeaturedBadge, IgStatusBadge, Stars, briefMeta } from "./cards";
import {
  AnimatedNumber, AvatarStack, BrandLogo, CategoryArt, DistantCCard, LayeredCCards, PairArtSet,
  PersonAvatar, PhysicalCCard, ProfileDP, SceneIllustration, ScoreRing, type CCardFace
} from "./visuals";
import {
  AgreementModal, AiStudio, ChambSheet, ChatPanel, InvoiceGenerator,
  MediaKitButton, shareMediaKit, type ChatPartner, type CheckoutPlan,
} from "./tools";
import type { Brief, Deal } from "./lib";
import {
  BriefForm, BusinessDetail, CreatorDetail, DealBuilder, Field, GenderPicker, Select, Sheet, useScrollLock,
  type BriefDraft, type DealDraft,
} from "./modals";
import {
  aiQuotaLabel, aiRunsLeft, BLR_AREAS, CARD_TEMPLATES, CATEGORIES, STATES, citiesForState, stateForCity, compact, CRAFTS, CRAFT_NAMES, hydrateBrandKit, readBrandKit, readBrandMode,
  craftSampleTypes, craftServices, fmtDate, FREE_CARD_EDITIONS, FREE_SHORTLIST_LIMIT, inr, isProPlan,
  LANGUAGES, lowestRate, profileChecklist, profilePending, shownGender, syncBrandApplied,
  type AccountSettings, type Business, type ChecklistItem, type Creator, type Gender, type PlanName,
} from "./lib";
import { STRINGS, type Lang } from "./i18n";
import { DemoGuide, PilotReserve, TrustSheet, type DemoView, type PilotDraft } from "./sharpen";
import { AuthSheet, type AuthResult } from "./auth";
import { UpgradeBanner, type UpgradeFeature } from "./paywall";
import { hasUnsavedCustom } from "./brandkit";
import { SettingsPanel, type SettingsPage } from "./settings";
import { PENDING_RED, PendingDot, PendingError, UsageMeter, pendingOutline } from "./ui";
import { InstagramLinkSheet, InstagramStepCard, igStatusFor, isIgLinked } from "./instagram";
import {
  CommunityPage, NotificationsDrawer, PricingPage, Studio,
  type StudioTab,
} from "./studio";
import {
  ChamberRecord, ReferralCard, copyText,
} from "./improve";
import {
  DealActions, DisputeRules, EarningsDashboard, FestivalTemplates, FunnelView,
  ManualVerification, PartnerKit, SafetyCentre, SupportChat,
  TimeToFirstDeal, WhatsAppPrefs, parseSmartQuery, type JobTemplate,
} from "./pilot";
import { FreeToolsStrip, type FreeToolId } from "./freetools";
import { ExternalDeals } from "./externaldeals";
import { LegalSheet, type LegalDoc } from "./legal";
import { ToolFlow, docUsesLeft, useDocCreation, ToolBack } from "./toolflow";

const FIELDS = actionFields<typeof Actions>();

type View = "home" | "find" | "briefs" | "deals" | "studio" | "compare" | "profile" | "about" | "community" | "pricing";
type Role = "CR" | "BR";

/* Hash deep links + device/browser back, inside the locked design:
   #/home #/find #/find/gigs #/deals #/tools #/community #/pricing
   #/profile #/about #/compare #/creator/<id> #/brand/<id> #/gig/<id>.
   Back closes a detail sheet first, then returns to the last view. */
type Route = { view: View; findTab?: "all" | "creators" | "brands" | "gigs";
  detailKind?: "creator" | "brand" | "gig"; detailId?: number };
function routeFromHash(hash: string): Route | null {
  const parts = hash.replace(/^#\//, "").split("/").filter(Boolean);
  if (!hash.startsWith("#/") || parts.length === 0) return null;
  const [head = "", sub = ""] = parts;
  if (head === "creator" || head === "brand" || head === "gig") {
    const id = Number(sub);
    return Number.isFinite(id) && id > 0
      ? { view: "find", detailKind: head, detailId: id } : { view: "find" };
  }
  if (head === "find") {
    const tab = sub === "creators" || sub === "brands" || sub === "gigs" ? sub : "all";
    return { view: "find", findTab: tab };
  }
  const map: Record<string, View> = {
    home: "home", deals: "deals", tools: "studio", studio: "studio",
    community: "community", pricing: "pricing", profile: "profile",
    about: "about", compare: "compare", gigs: "find",
  };
  const view = map[head];
  return view ? { view, findTab: head === "gigs" ? "gigs" : undefined } : null;
}
function hashForRoute(view: View, findTab: string,
  detail: Creator | null, business: Business | null, brief: Brief | null): string {
  if (detail) return `#/creator/${detail.id}`;
  if (business) return `#/brand/${business.id}`;
  if (brief) return `#/gig/${brief.id}`;
  if (view === "find" || view === "briefs") return findTab === "all" ? "#/find" : `#/find/${findTab}`;
  if (view === "studio") return "#/tools";
  return `#/${view}`;
}
type ThemePref = AccountSettings["theme"];

/* Theme lives on the device first (localStorage), so the toggle works for
   guests — including before any profile exists — switches instantly, and
   survives reloads and data refetches. When signed in it is also saved to
   the account settings so header, menu drawer and Settings stay in sync.
   (Previously the theme was derived only from the server profile: guests
   with no profile got a dead toggle, and everyone else's choice was wiped
   by the next refetch/reload.) */
function readStoredTheme(): ThemePref | null {
  try {
    const v = localStorage.getItem("coc-theme");
    return v === "light" || v === "dark" || v === "system" ? v : null;
  } catch { return null; }
}

export function App() {
  const queryClient = useQueryClient();
  const [session, setSession] = useState<string | null>(() => {
    try { return localStorage.getItem("coc-session"); } catch { return null; }
  });
  const seededRef = useRef(false);
  const state = useQuery({
    queryKey: ["state", session],
    queryFn: () => api.getState(session ? { sessionToken: session } : {}),
  });
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["state"] });
  useEffect(() => {
    if (seededRef.current) return;
    seededRef.current = true;
    api.seedDemo({}).then((r) => { if (r.seeded) invalidate(); }).catch(() => { /* already seeded */ });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [view, setView] = useState<View>(() =>
    (typeof window !== "undefined" ? routeFromHash(window.location.hash)?.view : undefined) ?? "home");
  const [findPreset, setFindPreset] = useState<{ city: string; category: string; craft: string; area: string }>({ city: "", category: "", craft: "", area: "" });
  const [freeTool, setFreeTool] = useState<FreeToolId | null>(null);
  const [role, setRoleState] = useState<Role>(() => {
    try { return localStorage.getItem("coc-role") === "BR" ? "BR" : "CR"; } catch { return "CR"; }
  });
  const setRole = (r: Role) => {
    setRoleState(r);
    try { localStorage.setItem("coc-role", r); } catch { /* private mode */ }
  };
  const [lang, setLang] = useState<Lang>(() => {
    const saved = typeof localStorage !== "undefined" ? localStorage.getItem("coc-lang") : null;
    return saved === "kn" || saved === "hi" ? saved : "en";
  });
  const t = STRINGS[lang];
  const [trustOpen, setTrustOpen] = useState(false);
  const [igOpen, setIgOpen] = useState(false);
  const [demo, setDemo] = useState<{ role: Role; step: number } | null>(null);
  const [demoResume, setDemoResume] = useState<{ role: Role; step: number } | null>(() => {
    try {
      const raw = typeof localStorage !== "undefined" ? localStorage.getItem("coc-demo") : null;
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { role?: string; step?: number };
      return (parsed.role === "CR" || parsed.role === "BR") && typeof parsed.step === "number"
        ? { role: parsed.role, step: parsed.step } : null;
    } catch { return null; }
  });
  const startDemo = (resume = false) => {
    const next = resume && demoResume ? demoResume : { role, step: 0 };
    setRole(next.role);
    setDemo(next);
  };
  const skipDemo = () => {
    if (demo) {
      setDemoResume(demo);
      try { localStorage.setItem("coc-demo", JSON.stringify(demo)); } catch { /* private mode */ }
    }
    setDemo(null);
    setNotice("Demo paused — resume it anytime from Home.");
  };
  const finishDemo = () => {
    setDemo(null);
    setDemoResume(null);
    try { localStorage.removeItem("coc-demo"); } catch { /* private mode */ }
    if (session) { setView("home"); return; }
    setView("about");
    window.setTimeout(() => {
      document.getElementById("pilot-reserve")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 150);
  };
  const goReserve = () => {
    if (session) {
      setView("home");
      window.setTimeout(() => document.getElementById("member-start")
        ?.scrollIntoView({ behavior: "smooth", block: "start" }), 150);
      return;
    }
    setView("about");
    window.setTimeout(() => {
      document.getElementById("pilot-reserve")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 150);
  };
  const [systemDark, setSystemDark] = useState(() =>
    typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, []);
  /* New users start in light mode; only a saved choice changes that. */
  const [themePref, setThemePrefState] = useState<ThemePref>(() => readStoredTheme() ?? "light");
  const setLocalTheme = (next: ThemePref) => {
    setThemePrefState(next);
    try { localStorage.setItem("coc-theme", next); } catch { /* private mode */ }
  };
  const [auth, setAuth] = useState<{ mode: "login" | "signup"; reason?: string } | null>(null);
  const [paywall, setPaywall] = useState<UpgradeFeature | null>(null);
  const pendingAction = useRef<(() => void) | null>(null);
  const [notice, setNotice] = useState("");
  const [detail, setDetail] = useState<Creator | null>(null);
  const [businessDetail, setBusinessDetail] = useState<Business | null>(null);
  const [briefDetail, setBriefDetail] = useState<Brief | null>(null);
  const [dealFor, setDealFor] = useState<Creator | null>(null);
  const openAuth = (mode: "login" | "signup", reason?: string) => setAuth({ mode, reason });
  const [showBriefForm, setShowBriefForm] = useState(false);
  const [chamb, setChamb] = useState<{ prefill: string } | null>(null);
  const [guestCreditsUsed, setGuestCreditsUsed] = useState(0);
  const [checkoutPlan, setCheckoutPlan] = useState<CheckoutPlan | null>(null);
  const [studioTab, setStudioTab] = useState<StudioTab>("free");
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [webMenu, setWebMenu] = useState<"find" | "tools" | "how" | null>(null);
  const [accountOpen, setAccountOpen] = useState(false);
  const accountRef = useRef<HTMLDivElement>(null);
  const [settingsTarget, setSettingsTarget] = useState<{ page: SettingsPage | null; nonce: number }>({ page: null, nonce: 0 });
  const [savedNonce, setSavedNonce] = useState(0);
  const [spyKey, setSpyKey] = useState("home");
  const [findTab, setFindTab] = useState<"all" | "creators" | "brands" | "gigs">(() =>
    (typeof window !== "undefined" ? routeFromHash(window.location.hash)?.findTab : undefined) ?? "all");
  /* Free-user upgrade banner: inline strip, never a popup. Shows only
     after 3 meaningful actions, snoozes 3 days on Later/×, never
     blocks the core flow. Stronger when a limit is hit. */
  const [actionCount, setActionCount] = useState(() => {
    try { return Number(localStorage.getItem("coc-actions") ?? 0) || 0; } catch { return 0; }
  });
  const [upgradeSnooze, setUpgradeSnooze] = useState(() => {
    try { return Number(localStorage.getItem("coc-upgrade-snooze") ?? 0) || 0; } catch { return 0; }
  });
  const bumpAction = () => setActionCount((n) => {
    const next = n + 1;
    try { localStorage.setItem("coc-actions", String(next)); } catch { /* private mode */ }
    return next;
  });
  const snoozeUpgrade = () => {
    const until = Date.now() + 3 * 24 * 60 * 60 * 1000;
    setUpgradeSnooze(until);
    try { localStorage.setItem("coc-upgrade-snooze", String(until)); } catch { /* private mode */ }
  };
  const [upiPrefill, setUpiPrefill] = useState<{ client: string; title: string; amount: number } | null>(null);
  const pendingHandle = useRef<string | null>(null);
  const [agreement, setAgreement] = useState<Deal | null>(null);
  const [dealsTab, setDealsTab] = useState<"tracker" | "chat" | "invoice" | "ai">("tracker");
  const [dealSource, setDealSource] = useState<"all" | "chamber" | "external">("all");
  const [chatPartner, setChatPartner] = useState<ChatPartner | null>(null);
  const data = state.data;
  const profile = data?.profile ?? null;
  const signedIn = !!data?.signedIn;
  /* A saved session on this device is restoring until getState answers:
     header shows the avatar placeholder, never Sign up / Login. */
  const restoringSession = !!session && !data;
  /* Stale token (rotated by login elsewhere, reset, or sign-out):
     clear it once so the header settles on Login, not a dead session. */
  const staleClearedRef = useRef("");
  useEffect(() => {
    if (!data || !session || data.signedIn) return;
    if (staleClearedRef.current === session) return;
    staleClearedRef.current = session;
    try { localStorage.removeItem("coc-session"); } catch { /* private mode */ }
    setSession(null);
    if (data.hasAccount) setNotice("Session expired — Login again.");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, session]);
  const token = session ?? "";
  // Latest session token for callbacks captured before sign-up (e.g. a
  // free-tool "post this gig" action gated behind phone OTP): the pending
  // action runs after auth with a stale closure, so mutations must read
  // the current token, not the one from the render that created them.
  const tokenRef = useRef(token);
  tokenRef.current = token;
  const isPro = signedIn && isProPlan(profile?.plan);
  const plan = signedIn && profile
    ? { name: profile.plan as string, credits: profile.creditsLimit }
    : { name: "Free Creator Pack", credits: 3 };
  const creditsUsed = signedIn && profile ? profile.creditsUsed : guestCreditsUsed;
  /* Custom Brand Kit applies only on paid plans — re-sync on plan change
     so a downgrade immediately falls back to preset palettes. */
  useEffect(() => { syncBrandApplied(isPro); }, [isPro]);
  /* Pending profile items drive the red dot on the profile DP, the
     bottom-nav Profile tab and each unfinished item inside Profile.
     Brand Kit lives on-device, so re-check when it changes. */
  const [, setBrandTick] = useState(0);
  useEffect(() => {
    const on = () => setBrandTick((n) => n + 1);
    window.addEventListener("coc-brand-changed", on);
    return () => window.removeEventListener("coc-brand-changed", on);
  }, []);
  /* --- Hash routing --- */
  const applyingHashRef = useRef(false);
  const pendingDetailRef = useRef<Route | null>(
    typeof window !== "undefined" ? routeFromHash(window.location.hash) : null);
  const applyRoute = (route: Route) => {
    applyingHashRef.current = true;
    setView(route.view);
    if (route.findTab) setFindTab(route.findTab);
    if (route.detailKind && route.detailId && data) {
      if (route.detailKind === "creator") {
        setDetail(data.creators.find((c) => c.id === route.detailId) ?? null);
        setBusinessDetail(null); setBriefDetail(null);
      } else if (route.detailKind === "brand") {
        setBusinessDetail(data.businesses.find((b) => b.id === route.detailId) ?? null);
        setDetail(null); setBriefDetail(null);
      } else {
        setBriefDetail(data.briefs.find((b) => b.id === route.detailId) ?? null);
        setDetail(null); setBusinessDetail(null);
      }
      pendingDetailRef.current = null;
    } else {
      setDetail(null); setBusinessDetail(null); setBriefDetail(null);
      pendingDetailRef.current = route.detailKind ? route : null;
    }
    window.setTimeout(() => { applyingHashRef.current = false; }, 0);
  };
  useEffect(() => {
    const onHash = () => {
      const route = routeFromHash(window.location.hash);
      if (route) { applyRoute(route); window.scrollTo({ top: 0 }); }
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);
  /* Resolve a deep-linked detail once data arrives. */
  useEffect(() => {
    const pending = pendingDetailRef.current;
    if (data && pending?.detailKind) applyRoute(pending);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);
  /* Keep the hash in sync so back/forward walk views + sheets. */
  useEffect(() => {
    if (applyingHashRef.current) return;
    const target = hashForRoute(view, findTab, detail, businessDetail, briefDetail);
    if (window.location.hash === target) return;
    if (!window.location.hash) window.history.replaceState(null, "", target);
    else window.history.pushState(null, "", target);
  }, [view, findTab, detail, businessDetail, briefDetail]);
  /* Brand Kit: account copy hydrates this device on sign-in, and every
     save/mode change persists back to the account. */
  useEffect(() => {
    if (signedIn && profile) hydrateBrandKit(profile.brandKit, isPro);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedIn, profile?.chamberId, profile?.brandKit?.mode,
    profile?.brandKit?.kit?.name, profile?.brandKit?.kit?.logo, isPro]);
  useEffect(() => {
    const onSave = () => {
      const tk = tokenRef.current;
      if (!tk) return;
      api.saveBrandKit({ kit: readBrandKit(), mode: readBrandMode(), sessionToken: tk })
        .catch(() => setNotice("Brand Kit saved on this device — account save failed. Try again."));
    };
    window.addEventListener("coc-brand-save", onSave);
    return () => window.removeEventListener("coc-brand-save", onSave);
  }, []);
  const pendingItems = signedIn && profile ? profilePending(profile, isPro) : [];
  const pendingKeys = new Set(pendingItems.map((x) => x.key));
  const hasPending = pendingItems.length > 0;
  // Signed in, the account's role drives hero, greeting, buttons and
  // next step — the guest toggle can never contradict the account.
  useEffect(() => {
    if (signedIn && profile) setRoleState(profile.role === "BR" ? "BR" : "CR");
  }, [signedIn, profile?.role]); // eslint-disable-line react-hooks/exhaustive-deps
  const dark = themePref === "dark" || (themePref === "system" && systemDark);

  const requireAuth = (reason: string, action: () => void) => {
    if (signedIn) { bumpAction(); action(); return; }
    pendingAction.current = action;
    openAuth(data?.hasAccount ? "login" : "signup", reason);
  };
  const handleAuthed = (r: AuthResult, isNew: boolean, next: "continue" | "home" | "profile" | "find" | "briefs") => {
    try { localStorage.setItem("coc-session", r.sessionToken); localStorage.setItem("coc-returning", "1"); } catch { /* private mode */ }
    tokenRef.current = r.sessionToken;
    setSession(r.sessionToken);
    setRole(r.role === "BR" ? "BR" : "CR");
    setAuth(null);
    invalidate();
    setNotice(isNew
      ? `Welcome to the Chamber, ${r.name.split(" ")[0]} — ${r.chamberId} is yours.`
      : `Welcome back, ${r.name.split(" ")[0]}.`);
    const pending = pendingAction.current;
    pendingAction.current = null;
    if (!isNew && !pending && next === "continue") setView("profile");
    const handleToClaim = pendingHandle.current;
    pendingHandle.current = null;
    if (handleToClaim) {
      api.claimHandle({ handle: handleToClaim, sessionToken: r.sessionToken })
        .then(() => {
          invalidate();
          setNotice(`chamberofcreators.in/@${handleToClaim} claimed.`);
          setStudioTab("ccard"); setView("studio");
        })
        .catch(() => setNotice("Account ready. Pick another handle."));
    }
    if (next === "home") {
      setView("home");
      window.setTimeout(() => document.getElementById("member-start")
        ?.scrollIntoView({ behavior: "smooth", block: "start" }), 250);
    }
    else if (next === "profile") setView("profile");
    else if (next === "find") setView("find");
    else if (next === "briefs") { setFindTab("gigs"); setView("find"); }
    else if (pending) window.setTimeout(pending, 60);
  };
  const signOut = () => {
    setAccountOpen(false);
    if (session) api.signOut({ sessionToken: session }).catch(() => { /* already revoked */ });
    try { localStorage.removeItem("coc-session"); } catch { /* private mode */ }
    tokenRef.current = "";
    setSession(null);
    setView("home");
    setNotice("Logged out.");
  };
  const updateSettings = (patch: Partial<AccountSettings>) => {
    // Theme applies on this device immediately, signed in or not; the
    // account copy below is only for syncing the saved preference.
    if (patch.theme) setLocalTheme(patch.theme);
    if (!signedIn) return;
    queryClient.setQueryData(["state", session], (old: typeof data) =>
      old?.profile
        ? { ...old, profile: { ...old.profile, settings: { ...old.profile.settings, ...patch } } }
        : old);
    /* Trust fields go through dedicated server actions — the server
       derives insights/score and ignores client-supplied trust data. */
    const save = patch.instagramConnected === true && patch.igHandle
      ? api.linkInstagram({ handle: patch.igHandle, sessionToken: tokenRef.current })
      : patch.instagramConnected === false
        ? api.unlinkInstagram({ sessionToken: tokenRef.current })
        : api.updateSettings({ settings: patch, sessionToken: tokenRef.current });
    save.then(invalidate)
      .catch(() => { invalidate(); setNotice("Couldn't save that setting. Try again."); });
  };
  /* Reconcile device and account theme once per sign-in: a theme chosen on
     this device (e.g. as a guest) is kept and saved to the account; with
     no device choice yet, the account's saved theme is adopted. Rendering
     never waits on the server, so a failed save can't flip the theme back. */
  const themeSyncRef = useRef("");
  useEffect(() => {
    if (!signedIn || !profile) return;
    const stored = readStoredTheme();
    const accountTheme = profile.settings.theme;
    if (stored === accountTheme) return;
    const key = `${session ?? ""}:${stored ?? "adopt"}:${accountTheme}`;
    if (themeSyncRef.current === key) return;
    themeSyncRef.current = key;
    if (stored) updateSettings({ theme: stored });
    else setLocalTheme(accountTheme);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedIn, profile?.settings.theme, session]);
  /* Inline upgrade banner only — never a popup. */
  const openUpgrade = (feature: UpgradeFeature) => {
    setPaywall(feature);
    window.setTimeout(() => document.getElementById("upgrade-banner")
      ?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
  };
  const [pricingSection, setPricingSection] = useState<"plans" | "myplan">("plans");
  const goPricing = (section: "plans" | "myplan" = "plans") => {
    setPricingSection(section); setWebMenu(null); setMenuOpen(false); setView("pricing");
    window.setTimeout(() => window.scrollTo({ top: 0, behavior: "smooth" }), 60);
  };
  const handleCheckout = (p: CheckoutPlan) => {
    // Membership is per side: a Creator plan never buys on the Brand
    // side (or back). Guests carry the chosen side into sign-up.
    const planSide: Role = ["Growth", "Pro Brand", "Free Brand Pack"].includes(p.name) ? "BR" : "CR";
    if (signedIn && profile && (profile.role === "BR" ? "BR" : "CR") !== planSide) {
      setNotice(`Switch to your ${planSide === "BR" ? "Brand" : "Creator"} account for this plan.`);
      goPricing("plans");
      return;
    }
    if (!signedIn) selectSide(planSide);
    setCheckoutPlan(p);
    setPricingSection("plans");
    setView("pricing");
  };
  const openStudio = (tab: StudioTab) => { setStudioTab(tab); setView("studio"); setMenuOpen(false); };
  /* Account avatar menu: click toggles (all widths); closes on outside
     click or Escape. Settings/Help land on the matching Profile section. */
  useEffect(() => {
    if (!accountOpen) return;
    const onDown = (e: MouseEvent) => {
      if (accountRef.current && !accountRef.current.contains(e.target as Node)) setAccountOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setAccountOpen(false); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [accountOpen]);
  const goSettings = (page: SettingsPage | null) => {
    setAccountOpen(false);
    setSettingsTarget({ page, nonce: Date.now() });
    setView("profile");
    window.setTimeout(() => document.getElementById("account-settings")
      ?.scrollIntoView({ behavior: "smooth", block: "start" }), 180);
  };
  const openFreeTool = (tool: FreeToolId | null) => { if (signedIn) bumpAction(); setFreeTool(tool); openStudio("free"); };
  const findCraft = (craft: string) => { setFindPreset({ city: "", category: "", craft, area: "" }); goFind("creators"); };
  // Landing personalization: side + interest, remembered for the session.
  const [side, setSide] = useState<Role | null>(() => {
    try { const v = sessionStorage.getItem("coc-side"); return v === "CR" || v === "BR" ? v : null; }
    catch { return null; }
  });
  const [interestCraft, setInterestCraft] = useState("Design");
  const [bizType, setBizType] = useState("Café / restaurant");
  const [needCraft, setNeedCraft] = useState("Social / Reels");
  const [briefPrefill, setBriefPrefill] = useState<{ craft: string; category: string; title: string } | null>(null);
  const selectSide = (r: Role, scroll = false) => {
    setSide(r); setRole(r);
    try { sessionStorage.setItem("coc-side", r); } catch { /* private mode */ }
    if (scroll) window.setTimeout(() =>
      document.getElementById("interest-path")?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
  };
  /* Sidebar account switch: guests flip the side they are browsing as;
     signed in, the account itself switches Creator ⇄ Brand (same
     Chamber number, CR/BR prefix follows) and every role-driven
     surface follows. */
  const switchAccount = (r: Role) => {
    if (r === role) return;
    selectSide(r);
    if (!signedIn) return;
    queryClient.setQueryData(["state", session], (old: typeof data) =>
      old?.profile
        ? { ...old, profile: { ...old.profile, role: r,
            chamberId: `${r}-${old.profile.chamberId.replace(/^(CR|BR)-/, "")}` } }
        : old);
    api.switchAccountRole({ role: r, sessionToken: tokenRef.current })
      .then(() => { invalidate(); setNotice(`Switched to your ${r === "BR" ? "Brand" : "Creator"} account.`); })
      .catch(() => { invalidate(); setNotice("Couldn't switch account. Try again."); });
  };
  const BIZ_CATEGORY: Record<string, string> = {
    "Café / restaurant": "Food", "Salon / spa": "Beauty", "Boutique / fashion": "Fashion",
    "Electronics": "Tech", "Fitness": "Fitness", "Real estate": "Lifestyle",
    "Wedding / events": "Lifestyle", "Startup / other": "Lifestyle",
  };
  const postJobPrefill = () => {
    setBriefPrefill({
      craft: needCraft, category: BIZ_CATEGORY[bizType] ?? "Lifestyle",
      title: `${bizType} needs ${needCraft.toLowerCase()} help`,
    });
    guardedBriefForm();
  };
  const claimHandle = (raw: string) => {
    const handle = raw.trim().toLowerCase().replace(/^@/, "");
    if (!/^[a-z0-9._]{3,30}$/.test(handle)) {
      setNotice("Use 3–30 letters, numbers, . or _.");
      return;
    }
    if (signedIn) {
      api.claimHandle({ handle, sessionToken: tokenRef.current })
        .then(() => {
          invalidate();
          setNotice(`chamberofcreators.in/@${handle} claimed.`);
          openStudio("ccard");
        })
        .catch(() => setNotice("Couldn't claim that handle. Try another."));
    } else {
      pendingHandle.current = handle;
      openAuth(data?.hasAccount ? "login" : "signup",
        `Claim chamberofcreators.in/@${handle} with your Free Creator Pack — free forever, 0% UPI commission.`);
    }
  };
  const handlePaid = async (pl: CheckoutPlan, cycle: "monthly" | "quarterly" | "annual", total: number) => {
    await api.setPlan({
      plan: pl.name as PlanName, cycle, amount: total, sessionToken: tokenRef.current,
    });
    invalidate();
  };
  const markNotificationsRead = () => {
    if (!signedIn) {
      setNotice("Login to keep your notification read state.");
      return;
    }
    api.markNotificationsRead({ sessionToken: tokenRef.current })
      .then(invalidate)
      .catch(() => setNotice("Couldn't mark notifications read."));
  };

  const useCredit = () => {
    if (creditsUsed >= plan.credits) return false;
    if (signedIn) {
      queryClient.setQueryData(["state", session], (old: typeof data) =>
        old?.profile ? { ...old, profile: { ...old.profile, creditsUsed: old.profile.creditsUsed + 1 } } : old);
      api.useCredit({ sessionToken: tokenRef.current }).then(invalidate).catch(invalidate);
    } else {
      setGuestCreditsUsed((c) => c + 1);
    }
    return true;
  };
  const openTool = (tab: "tracker" | "chat" | "invoice" | "ai") => { setDealsTab(tab); setView("deals"); };

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    document.documentElement.style.colorScheme = dark ? "dark" : "light";
  }, [dark]);
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [view, studioTab]);
  /* Scrollspy: on the long home page the menu underline follows the
     section in view (Home → Find → How it works → Free Tools → …). */
  useEffect(() => {
    if (view !== "home") return;
    setSpyKey("home");
    const els = Array.from(document.querySelectorAll<HTMLElement>("[data-spy]"));
    if (!els.length) return;
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting) setSpyKey((e.target as HTMLElement).dataset.spy ?? "home");
      }
    }, { rootMargin: "-28% 0px -58% 0px" });
    els.forEach((el) => io.observe(el));
    const onScroll = () => { if (window.scrollY < 160) setSpyKey("home"); };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { io.disconnect(); window.removeEventListener("scroll", onScroll); };
  }, [view, data?.signedIn]);
  const toggleDark = () => {
    // updateSettings applies the theme on this device instantly and, when
    // signed in, also saves it to the account. Works for guests too.
    updateSettings({ theme: dark ? "light" : "dark" });
  };

  useEffect(() => {
    document.documentElement.lang = lang;
    try { localStorage.setItem("coc-lang", lang); } catch { /* private mode */ }
  }, [lang]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(""), 4200);
    return () => clearTimeout(t);
  }, [notice]);

  const fail = (msg: string) => ({ onError: () => setNotice(msg) });
  const toggleShortlist = useMutation({
    mutationFn: (creatorId: number) => api.toggleShortlist({ creatorId, sessionToken: tokenRef.current }),
    onSettled: invalidate, ...fail("Couldn't update your saved creators."),
  });
  const applyBrief = useMutation({
    mutationFn: (briefId: number) => api.applyBrief({ briefId, sessionToken: tokenRef.current }),
    onSuccess: (_d, briefId) => {
      const applied = state.data?.applications.includes(briefId);
      setNotice(applied ? "Application withdrawn." : "Applied free — track it in Deals → My applications. The brand sees your C-Card.");
    },
    onSettled: invalidate, ...fail("Couldn't update your application."),
  });
  const toggleSavedItem = useMutation({
    mutationFn: (args: { kind: "creator" | "brand" | "gig"; refId: number }) =>
      api.toggleSavedItem({ ...args, sessionToken: tokenRef.current }),
    onSuccess: (r) => setNotice(r.saved ? "Saved to your profile." : "Removed from saved."),
    onSettled: invalidate, ...fail("Couldn't update saved items."),
  });
  const shareInterest = useMutation({
    mutationFn: (businessId: number) => api.shareInterest({ businessId, sessionToken: tokenRef.current }),
    onSuccess: (_d, businessId) => {
      const shared = state.data?.interests.includes(businessId);
      setNotice(shared ? "Interest withdrawn." : "C-Card shared.");
    },
    onSettled: invalidate, ...fail("Couldn't share interest."),
  });
  const advanceDeal = useMutation({
    mutationFn: (dealId: number) => api.advanceDeal({ dealId, sessionToken: tokenRef.current }),
    onSettled: invalidate,
    onError: (e) => setNotice(e instanceof Error ? e.message : "Couldn't update the deal."),
  });
  const acceptBarter = useMutation({
    mutationFn: (counterpartId: number) =>
      api.acceptBarterMatch({ counterpartId, sessionToken: tokenRef.current }),
    onSuccess: (r) => {
      setView("deals");
      setNotice(`Barter match accepted — deal with ${r.name} created. Barter Trusted badge + ranking boost on. Contact unlocks when both accept.`);
    },
    onSettled: invalidate,
    onError: (e) => setNotice(e instanceof Error ? e.message : "Couldn't accept that match."),
  });
  const skipBarter = useMutation({
    mutationFn: (counterpartId: number) =>
      api.skipBarterMatch({ counterpartId, sessionToken: tokenRef.current }),
    onSuccess: () => setNotice("Skipped. Here's your next-best match — skipping never uses up the month."),
    onSettled: invalidate,
    onError: (e) => setNotice(e instanceof Error ? e.message : "Couldn't skip that match."),
  });
  const setApplicantStatus = useMutation({
    mutationFn: (args: { briefId: number; actor: string; status: "applied" | "shortlisted" | "rejected" }) =>
      api.setApplicantStatus({ ...args, sessionToken: tokenRef.current }),
    onSuccess: (_d, args) => setNotice(args.status === "shortlisted"
      ? "Applicant shortlisted — send them a deal when ready."
      : args.status === "rejected" ? "Applicant passed. They see the status."
      : "Applicant back to applied."),
    onSettled: invalidate,
    onError: (e) => setNotice(e instanceof Error ? e.message : "Couldn't update applicant."),
  });
  const createDeal = useMutation({
    mutationFn: (d: DealDraft) => api.createDeal({ ...d, sessionToken: tokenRef.current }),
    onSuccess: () => {
      setDealFor(null); setDetail(null); setView("deals");
      setNotice("Gig sent. See Deals.");
    },
    onSettled: invalidate,
  });
  const createBrief = useMutation({
    mutationFn: (b: BriefDraft) => api.createBrief({ ...b, sessionToken: tokenRef.current }),
    onSuccess: () => {
      setShowBriefForm(false);
      if (isPro && profile?.role === "BR") {
        setView("home");
        setNotice("Gig posted ✓ Your first Monthly Barter Match is suggested below — accept or skip.");
      } else {
        setNotice("Open brief posted — creators can now apply free.");
      }
    },
    onSettled: invalidate,
  });
  const saveProfile = useMutation({
    mutationFn: (args: Omit<Parameters<typeof api.saveProfile>[0], "sessionToken">) => api.saveProfile({ ...args, sessionToken: tokenRef.current }),
    onSettled: invalidate,
  });
  const reservePilot = useMutation({
    mutationFn: (d: PilotDraft) => api.reservePilotSpot(d),
    onSettled: invalidate,
  });
  const rateDeal = useMutation({
    mutationFn: (args: { dealId: number; rating: number; side: "creator" | "brand" }) => api.rateDeal({ ...args, sessionToken: tokenRef.current }),
    onSuccess: () => setNotice("Rating saved — it builds trust for the next deal."),
    onSettled: invalidate, ...fail("Couldn't save your rating."),
  });

  const reportUser = useMutation({
    mutationFn: (args: { targetName: string; reason: string }) =>
      api.reportUser({ ...args, sessionToken: tokenRef.current }),
    onSuccess: (_d, args) => setNotice(`${args.targetName} reported + blocked. Review in 24h (simulated).`),
    onSettled: invalidate, ...fail("Couldn't report and block. Try again."),
  });
  const raiseDispute = useMutation({
    mutationFn: (args: { dealId: number; reason: "Creator did not post" | "Shop did not pay" | "Quality not as agreed" | "Deadline missed" | "Other"; details: string }) =>
      api.raiseDispute({ ...args, sessionToken: tokenRef.current }),
    onSuccess: (r) => setNotice(`Dispute #${r.id} opened. Support decision in 48h.`),
    onSettled: invalidate, ...fail("Couldn't open the dispute case."),
  });
  const rebookDeal = useMutation({
    mutationFn: (args: { dealId: number; kind: "weekend" | "monthly-pack" }) =>
      api.rebookDeal({ ...args, sessionToken: tokenRef.current }),
    onSuccess: (r, args) => setNotice(args.kind === "monthly-pack"
      ? `Monthly 4-reel pack created at ${inr(r.amount)} — it's in your tracker as a new brief.`
      : "Repeat booking created."),
    onSettled: invalidate, ...fail("Couldn't create the repeat booking."),
  });
  const manualVerify = useMutation({
    mutationFn: () => api.submitManualVerification({ sessionToken: tokenRef.current }),
    onSuccess: () => setNotice("Screenshot sent for Chamber review (simulated)."),
    onSettled: invalidate, ...fail("Couldn't update verification."),
  });
  const guardedReport = (targetName: string, reason: string) => requireAuth(
    "Sign up to report or block.",
    () => reportUser.mutate({ targetName, reason }));
  const guardedDispute = (dealId: number, reason: string, details: string) => requireAuth(
    "Sign up with phone OTP to open a dispute case on your deal.",
    () => raiseDispute.mutate({
      dealId, details,
      reason: (["Creator did not post", "Shop did not pay", "Quality not as agreed", "Deadline missed", "Other"].includes(reason)
        ? reason : "Other") as "Creator did not post" | "Shop did not pay" | "Quality not as agreed" | "Deadline missed" | "Other",
    }));
  const guardedRebook = (dealId: number, kind: "weekend" | "monthly-pack") => requireAuth(
    "Sign up as a brand to rebook a creator in one tap.",
    () => rebookDeal.mutate({ dealId, kind }));
  const useTemplate = (t: JobTemplate) => requireAuth(
    "Sign up as a brand to post.",
    () => {
      if (profile?.role !== "BR") { setNotice("Switch to your Brand account to post a gig."); return; }
      const d = new Date(); d.setDate(d.getDate() + t.days);
      const iso = d.toISOString().slice(0, 10);
      createBrief.mutate({
        businessName: profile?.name || "",
        title: t.title, state: profile?.state || "Karnataka", city: profile?.city || "Bengaluru", category: t.category,
        language: profile?.language || "Kannada", budget: t.budget, deadline: iso,
        slots: 2, description: `${t.description} Deliverables: ${t.deliverables}.`,
      }, { onSuccess: () => setNotice(`${t.name} gig posted.`) });
    });

  /* Guest browsing is free; identity actions prompt sign-up at the
     moment of intent, then resume what the user was doing. */
  const guardedShortlist = (creatorId: number) => requireAuth(
    "Sign up to save creators.",
    () => {
      const saved = data?.shortlist.includes(creatorId);
      if (!saved && !isPro && (data?.shortlist.length ?? 0) >= FREE_SHORTLIST_LIMIT) {
        openUpgrade("shortlist");
        return;
      }
      toggleShortlist.mutate(creatorId);
    });
  const guardedSave = (kind: "creator" | "brand" | "gig", refId: number) => requireAuth(
    "Sign up to save.",
    () => {
      if (kind === "creator") { guardedShortlist(refId); return; }
      toggleSavedItem.mutate({ kind, refId });
    });
  const goSaved = () => {
    setAccountOpen(false);
    setSavedNonce(Date.now());
    setView("profile");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const goFind = (tab: "all" | "creators" | "brands" | "gigs" = "all") => {
    setWebMenu(null); setMenuOpen(false); setFindTab(tab); setView("find");
    window.setTimeout(() => window.scrollTo({ top: 0, behavior: "smooth" }), 60);
  };
  const goGigs = () => goFind("gigs");
  const requestConnect = useMutation({
    mutationFn: (args: { targetName: string; targetKind: "creator" | "brand" }) =>
      api.requestConnect({ ...args, sessionToken: tokenRef.current }),
    onSuccess: (r, args) => setNotice(r.requested
      ? `Connection request sent to ${args.targetName}.`
      : `Request to ${args.targetName} withdrawn.`),
    onSettled: invalidate, ...fail("Couldn't send request."),
  });
  const guardedConnect = (targetName: string, targetKind: "creator" | "brand") => requireAuth(
    "Sign up to connect.",
    () => requestConnect.mutate({ targetName, targetKind }));
  const guardedApply = (briefId: number) => requireAuth(
    "Sign up to apply.",
    () => {
      if (profile?.role !== "CR") { setNotice("Switch to your Creator account to apply."); return; }
      const brief = data?.briefs.find((b) => b.id === briefId);
      if (brief && brief.budget === 0 && profile?.collabPref === "paid-only") {
        setNotice("This is a barter gig — your preference is Paid only. Change it in Profile to apply.");
        return;
      }
      applyBrief.mutate(briefId);
    });
  const guardedShare = (businessId: number) => requireAuth(
    "Create your free creator account to share your C-Card with this brand.",
    () => {
      if (profile?.role !== "CR") { setNotice("Switch to your Creator account to share your C-Card."); return; }
      shareInterest.mutate(businessId);
    });
  const guardedDeal = (c: Creator) => requireAuth(
    "Sign up as a brand to send gigs.",
    () => {
      if (profile?.role !== "BR") { setNotice("Switch to your Brand account to send a gig."); return; }
      if (c.collabPref === "barter-only") setNotice(`${c.name} is barter-only — offer products/services, not cash.`);
      else if (c.collabPref === "paid-only") setNotice(`${c.name} is paid-only — no barter offers.`);
      setDealFor(c);
    });
  const guardedBriefForm = () => requireAuth(
    "Sign up as a brand to post.",
    () => {
      if (profile?.role !== "BR") { setNotice("Switch to your Brand account to post a gig."); return; }
      setShowBriefForm(true);
    });
  const guardedChat = (partner: ChatPartner) => requireAuth(
    "Sign up to chat safely.",
    () => { setChatPartner(partner); openTool("chat"); });

  const defaultBusiness = signedIn && profile?.role === "BR" ? profile.name : "";

  const nav: { key: View; label: string; icon: typeof Compass; badge?: number; dot?: boolean }[] = [
    { key: "home", label: t.home, icon: Home },
    { key: "find", label: t.find, icon: Compass },
    { key: "community", label: "Community", icon: LayoutGrid },
    // My Deals is logged-in only; guests get Pricing instead.
    signedIn
      ? { key: "deals" as View, label: t.myDeals, icon: Handshake, badge: data?.deals.filter((d) => !d.isDemo && d.status !== "paid").length }
      : { key: "pricing" as View, label: "Pricing", icon: Crown },
    { key: "profile", label: t.profile, icon: UserRound, dot: hasPending },
  ];

  /* Menu items (Home … About) keep clear gaps at every laptop width —
     the signed-in bar carries only theme, notifications and the avatar
     on the right, so nothing crowds. Deals lives in the avatar menu. */
  const webLinkCls = "nav-underline relative whitespace-nowrap rounded-full px-2 py-2 text-[13px] font-bold xl:px-3 xl:text-sm min-[1440px]:px-3.5";
  const webLinkStyle = (active: boolean) => active
    ? { color: "var(--accent)" }
    : { color: "var(--dim)" };
  /* Underline follows the page, and on Home the scrolled section. */
  const limitHit = signedIn && !isPro && creditsUsed >= plan.credits;
  const showUpgrade = signedIn && !isPro
    && (limitHit || actionCount >= 3)
    && Date.now() > upgradeSnooze;
  const upgradeBanner = showUpgrade ? (
    <div className="rise relative mb-5 overflow-hidden rounded-[var(--radius)] border p-4 sm:p-5"
      style={limitHit
        ? { background: "var(--ink-card)", color: "#ffffff", borderColor: "transparent" }
        : { background: "var(--accent-soft)", borderColor: "var(--border)" }}
      role="complementary" aria-label="Upgrade">
      <button type="button" aria-label="Dismiss upgrade banner" onClick={snoozeUpgrade}
        className="absolute right-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-full"
        style={{ color: limitHit ? "#ffffff" : "var(--dim)" }}>
        <X size={16} aria-hidden />
      </button>
      <p className="pr-8 font-display text-base font-extrabold sm:text-lg">
        {limitHit
          ? (role === "BR" ? "AI limit reached — Growth ₹499 unlocks 50 runs" : "AI limit reached — Pro Lite ₹149 unlocks 30 runs")
          : (role === "BR" ? "Unlock more with Growth ₹499" : "Unlock more with Pro Lite ₹149")}
      </p>
      <p className="mt-1 text-sm font-semibold" style={{ color: limitHit ? "#f3d9c8" : "var(--dim)" }}>
        {role === "BR"
          ? "10 gigs/month · 50 AI runs · featured gigs"
          : "30 AI runs · unlimited deal sheets · all C-Card editions"}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={() => goPricing("plans")}
          className="cta-gradient rounded-full px-5 py-2.5 text-sm font-extrabold">
          Upgrade
        </button>
        <button type="button" onClick={snoozeUpgrade}
          className="rounded-full border px-5 py-2.5 text-sm font-extrabold"
          style={limitHit
            ? { borderColor: "rgba(253,243,231,.45)", color: "#ffffff" }
            : { borderColor: "var(--border)", background: "var(--surface)" }}>
          Later
        </button>
      </div>
    </div>
  ) : null;
  const navActive = (key: string) => view === "home"
    ? spyKey === key || (key === "find" && spyKey === "gigs")
    : key === view
      || (key === "find" && view === "briefs")
      || (key === "tools" && view === "studio");
  const goSection = (id: string) => {
    setWebMenu(null); setMenuOpen(false); setView("home");
    window.setTimeout(() => document.getElementById(id)
      ?.scrollIntoView({ behavior: "smooth", block: "start" }), 120);
  };
  const goHow = () => goSection(signedIn ? "member-start" : "how-it-works");
  /* Home is an explicit menu option (not only the logo): it returns to
     the top of the landing — the signed-in home for members. */
  const goHome = () => {
    setWebMenu(null); setMenuOpen(false); setView("home");
    window.setTimeout(() => window.scrollTo({ top: 0, behavior: "smooth" }), 60);
  };
  const goCommunity = () => {
    setWebMenu(null); setMenuOpen(false); setView("community");
    window.setTimeout(() => window.scrollTo({ top: 0, behavior: "smooth" }), 60);
  };
  const goAbout = () => {
    setWebMenu(null); setMenuOpen(false); setView("about");
    window.setTimeout(() => window.scrollTo({ top: 0, behavior: "smooth" }), 60);
  };

  const studioProps = data ? {
    data, tab: studioTab, onTab: setStudioTab,
    signedIn, isPro, token,
    planName: plan.name, creditsUsed, creditsLimit: plan.credits,
    onUseCredit: useCredit, requireAuth,
    onNotice: setNotice, onUpgrade: () => openUpgrade("general"),
    onCheckout: handleCheckout, checkoutPlan,
    onPaid: handlePaid,
    onOpenProfile: () => setView("profile"),
    onOpenCreator: setDetail, onOpenBusiness: setBusinessDetail,
    onOpenDeals: () => openTool("tracker"),
    invalidate,
    upiPrefill, onUpiPrefill: setUpiPrefill,
    freeTool, role, lang,
    onPostBriefDraft: (draft: BriefDraft) => createBrief.mutate(draft, {
      onSuccess: () => { setNotice("Your gig is live in Find › Gigs — creators can apply free."); goGigs(); },
      onError: () => setNotice("Couldn’t post gig."),
    }),
    onCompare: () => setView("compare"), onFind: () => setView("find"), onFreeTool: openFreeTool,
    onSwitchAccount: switchAccount,
    defaultCraft: side === "BR" ? needCraft : interestCraft, defaultBizType: bizType,
  } : null;

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />

      <header className="sticky top-0 z-40 px-3 pt-safe sm:px-4 md:px-0">
        <div className="glass-bar relative mx-auto mt-3 flex w-full min-w-0 items-center gap-2 rounded-full border border-[var(--border)] px-3 py-2 shadow-[var(--elev-2)] md:mt-0 md:rounded-none md:border-x-0 md:border-t-0 md:px-5 md:py-3 lg:px-6 xl:px-[clamp(24px,3.5vw,64px)]">
          <button type="button" onClick={goHome} aria-label="Chamber of Creators — home"
            className="flex shrink-0 items-center gap-1.5 min-[560px]:gap-2">
            <span aria-hidden className="cta-gradient flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] font-display text-base font-extrabold min-[560px]:h-10 min-[560px]:w-10 min-[560px]:rounded-[13px] min-[560px]:text-lg">C</span>
            {/* Wordmark always fully visible in the single-row top bar —
                one compact line at every width (see .brand-wordmark). */}
            <span className="brand-wordmark font-display font-extrabold">
              Chamber of Creators
            </span>
          </button>

          {/* Tablet: condensed top nav, kept on the right (no bottom bar).
              Home is explicit here too; About lives in the menu drawer
              and footer at this width. */}
          <nav className="ml-auto hidden min-w-0 items-center gap-0.5 md:flex lg:hidden" aria-label="Main">
            {/* Profile lives on the DP / Sign up + menu at this width —
                keeping it out of the bar stops any overlap. */}
            {nav.filter((n) => n.key !== "profile").map((n) => (
              <button key={n.key} type="button" onClick={() => (n.key === "home" ? goHome() : setView(n.key))}
                aria-pressed={navActive(n.key)}
                className="nav-underline whitespace-nowrap rounded-full px-1.5 py-2 text-[13px] font-bold min-[900px]:px-2.5 min-[900px]:text-sm"
                style={webLinkStyle(navActive(n.key))}>
                {n.label}
              </button>
            ))}
            <button type="button" onClick={() => openStudio("free")} aria-pressed={navActive("tools")}
              className="nav-underline whitespace-nowrap rounded-full px-1.5 py-2 text-[13px] font-bold min-[900px]:px-2.5 min-[900px]:text-sm"
              style={webLinkStyle(navActive("tools"))}>
              {t.tools}
            </button>
          </nav>

          {/* Web menu bar (laptop/desktop): logo left, menu kept on the
              right side with the account actions — Home, Find, Gigs,
              Free Tools, How it works, Pricing, Community, About.
              No search icon or language option here — search lives on
              Find/Gigs, language in Profile settings. */}
          <nav className="ml-auto hidden items-center justify-end gap-1 xl:gap-1.5 lg:flex"
            aria-label="Main"
            onKeyDown={(e) => { if (e.key === "Escape") setWebMenu(null); }}>
            <button type="button" onClick={goHome} aria-pressed={navActive("home")}
              className={webLinkCls} style={webLinkStyle(navActive("home"))}>
              Home
            </button>
            <div className="relative" onMouseEnter={() => setWebMenu("find")} onMouseLeave={() => setWebMenu(null)}>
              <button type="button" aria-haspopup="true" aria-expanded={webMenu === "find"}
                aria-pressed={navActive("find")}
                onClick={() => setWebMenu(webMenu === "find" ? null : "find")}
                className={`${webLinkCls} inline-flex items-center gap-1`} style={webLinkStyle(navActive("find"))}>
                Find <ChevronDown size={14} aria-hidden />
              </button>
              {webMenu === "find" && (
                <div className="absolute right-0 top-full z-50 pt-3">
                  <div className="premium-surface w-[540px] rounded-[1.75rem] p-5 text-left shadow-[var(--elev-3)]">
                    <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-[var(--dim)]">
                      {signedIn && role === "CR" ? "Creators by craft" : "Hire by craft"}
                    </p>
                    <div className="mt-3 grid grid-cols-2 gap-1">
                      {CRAFTS.map((c) => (
                        <button key={c.name} type="button"
                          onClick={() => { setWebMenu(null); findCraft(c.name); }}
                          className="row-press rounded-2xl px-3 py-2.5 text-left">
                          <span className="block text-sm font-extrabold">{c.short}</span>
                          <span className="block text-xs font-semibold text-[var(--dim)]">{c.name} creators near you</span>
                        </button>
                      ))}
                    </div>
                    <div className="mt-3 flex gap-2 border-t border-[var(--border)] pt-3">
                      <button type="button"
                        onClick={() => { setFindPreset({ city: "", category: "", craft: "", area: "" }); goFind("creators"); }}
                        className="cta-gradient rounded-full px-4 py-2.5 text-sm font-extrabold">
                        All creators →
                      </button>
                      <button type="button"
                        onClick={() => { setFindPreset({ city: "", category: "", craft: "", area: "" }); goFind("brands"); }}
                        className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-sm font-extrabold">
                        Find brands
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
            <div className="relative" onMouseEnter={() => setWebMenu("tools")} onMouseLeave={() => setWebMenu(null)}>
              <button type="button" aria-haspopup="true" aria-expanded={webMenu === "tools"}
                aria-pressed={navActive("tools")}
                onClick={() => setWebMenu(webMenu === "tools" ? null : "tools")}
                className={`${webLinkCls} inline-flex items-center gap-1`}
                style={webLinkStyle(navActive("tools"))}>
                Free Tools <ChevronDown size={14} aria-hidden />
              </button>
              {webMenu === "tools" && (
                <div className="absolute right-0 top-full z-50 pt-3">
                  <div className={`premium-surface ${signedIn ? "w-[300px]" : "w-[580px]"} rounded-[1.75rem] p-5 text-left shadow-[var(--elev-3)]`}>
                    <div className={`grid gap-5 ${signedIn ? "grid-cols-1" : "grid-cols-2"}`}>
                      {([
                        ["For creators", [["rate", "Rate Calculator", "Price your work"],
                          ["invoice", "Invoice Generator", "GST-ready"],
                          ["pitch", "Pitch Generator", "English / Kannada / Hindi"],
                          ["portfolio", "Portfolio Link", "One work link"],
                          ["mediakit", "Media Kit / C-Card", "Claim chamberofcreators.in/@you"],
                          ["agreement", "Agreement Maker", "Terms in writing"]]],
                        ["For brands & shops", [["briefgen", "Brief Generator", "Clear gig brief"],
                          ["budget", "Budget Calculator", "Local prices"],
                          ["poster", "Poster & Menu Maker", "Offers and menus"],
                          ["roi", "ROI Estimator", "Reach estimate"],
                          ["reviewqr", "Review QR Stand", "For your counter"],
                          ["whatsapp", "WhatsApp Templates", "Ready messages"]]],
                      ] as [string, [FreeToolId, string, string][]][])
                        .filter(([head]) => !signedIn || (role === "BR" ? head.startsWith("For brands") : head === "For creators"))
                        .map(([head, items]) => (
                        <div key={head}>
                          <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-[var(--dim)]">{head}</p>
                          <div className="mt-2 grid gap-0.5">
                            {items.map(([id, title, sub]) => (
                              <button key={id} type="button"
                                onClick={() => { setWebMenu(null); openFreeTool(id); }}
                                className="row-press rounded-2xl px-3 py-2 text-left">
                                <span className="block text-sm font-extrabold">{title}</span>
                                <span className="block text-xs font-semibold text-[var(--dim)]">{sub}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                    <span className="mt-3 flex flex-wrap gap-x-5 gap-y-1">
                      <button type="button" onClick={() => { setWebMenu(null); openFreeTool(null); }}
                        className="text-sm font-extrabold underline underline-offset-4" style={{ color: "var(--accent)" }}>
                        See all tools →
                      </button>
                      <button type="button" onClick={() => { setWebMenu(null); openStudio("brandkit"); }}
                        className="text-sm font-extrabold underline underline-offset-4" style={{ color: "var(--accent)" }}>
                        Brand Kit{!isPro && <> <Crown size={14} className="inline align-[-2px]" style={{ color: "var(--gold)" }} aria-label="Membership" /></>} →
                      </button>
                    </span>
                  </div>
                </div>
              )}
            </div>
            {!signedIn && !restoringSession && (
            <div className="relative hidden xl:block" onMouseEnter={() => setWebMenu("how")} onMouseLeave={() => setWebMenu(null)}>
              <button type="button" aria-haspopup="true" aria-expanded={webMenu === "how"}
                aria-pressed={navActive("how")}
                onClick={() => setWebMenu(webMenu === "how" ? null : "how")}
                className={`${webLinkCls} inline-flex items-center gap-1`} style={webLinkStyle(navActive("how"))}>
                How it works <ChevronDown size={14} aria-hidden />
              </button>
              {webMenu === "how" && (
                <div className="absolute right-0 top-full z-50 pt-3">
                  <div className="premium-surface w-[340px] rounded-[1.75rem] p-3 text-left shadow-[var(--elev-3)]">
                    {([
                      ["How it works", "Five steps", goHow],
                      ["About Us", "Our story", goAbout],
                      ["Safety & trust", "Contact, payment, disputes",
                        () => { setWebMenu(null); setTrustOpen(true); }],
                    ] as [string, string, () => void][]).map(([title, sub, run]) => (
                      <button key={title} type="button" onClick={run}
                        className="row-press block w-full rounded-2xl px-3.5 py-3 text-left">
                        <span className="block text-sm font-extrabold">{title}</span>
                        <span className="block text-xs font-semibold text-[var(--dim)]">{sub}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
            )}
            <button type="button" onClick={() => goPricing("plans")}
              aria-pressed={navActive("pricing")}
              className={webLinkCls} style={webLinkStyle(navActive("pricing"))}>
              Pricing
            </button>
            <button type="button" onClick={goCommunity}
              aria-pressed={navActive("community")}
              className={webLinkCls}
              style={webLinkStyle(navActive("community"))}>
              Community
            </button>
            {signedIn && (
              <button type="button" onClick={() => { setWebMenu(null); setView("deals"); }}
                aria-pressed={navActive("deals")}
                className={webLinkCls}
                style={webLinkStyle(navActive("deals"))}>
                My Deals
              </button>
            )}
          </nav>

          <span className="min-w-0 flex-1 md:hidden" />
          {/* No Creator/Brand toggle in the top bar — it lives only at
              the bottom of the sidebar menu, so the bar never overlaps. */}
          {signedIn && (
            <button type="button" onClick={() => setNotificationsOpen((o) => !o)} aria-haspopup="dialog" aria-expanded={notificationsOpen}
              aria-label={`Notifications${data?.notifications.some((n) => !n.read) ? `, ${data.notifications.filter((n) => !n.read).length} unread` : ""}`}
              className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)]">
              <Bell size={18} />
              {!!data?.notifications.some((n) => !n.read) && (
                <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-xs font-extrabold text-white"
                  style={{ background: "var(--accent)" }}>
                  {data.notifications.filter((n) => !n.read).length}
                </span>
              )}
            </button>
          )}
          {signedIn && profile ? (
            <div className="relative shrink-0" ref={accountRef}>
              {/* Profile DP only — no Instagram/crown overlay. A small
                  red dot appears when profile items are pending. */}
              <button type="button" aria-haspopup="menu" aria-expanded={accountOpen}
                onClick={() => { setWebMenu(null); setAccountOpen((o) => !o); }}
                className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
                aria-label={`Account menu — ${profile.name}${profile.handle ? `, @${profile.handle}` : ""}, ${plan.name}${hasPending ? `. Pending: ${pendingItems.map((x) => x.label).join(", ")}` : ""}`}>
                <ProfileDP name={profile.name} kind={profile.role === "BR" ? "brand" : "person"}
                  category={profile.category} size={44} gender={profile.gender} />
                {hasPending && (
                  <span aria-hidden className="absolute right-0 top-0 h-2.5 w-2.5 rounded-full border-2 border-[var(--surface)]"
                    style={{ background: "#dc2626" }} />
                )}
              </button>
              {accountOpen && (
                <div className="absolute right-0 top-full z-50 pt-3">
                  <div role="menu" aria-label="Account"
                    className="premium-surface sheet-enter max-h-[calc(100dvh-6rem)] w-72 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-[1.5rem] p-2 text-left shadow-[var(--elev-3)]">
                    <div className="flex items-center gap-3 px-3 pb-3 pt-2">
                      <ProfileDP name={profile.name} kind={profile.role === "BR" ? "brand" : "person"}
                        category={profile.category} size={44} gender={profile.gender} ring />
                      <div className="min-w-0 flex-1">
                        <p className="min-w-0 truncate font-display text-[15px] font-extrabold leading-tight">
                          {profile.name}
                        </p>
                        <p className="font-mono2 truncate text-xs font-semibold text-[var(--dim)]">
                          {profile.handle ? `@${profile.handle} · ` : ""}{profile.chamberId}
                        </p>
                        <span className="mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-extrabold"
                          style={isPro
                            ? { background: "var(--gold-soft)", color: "var(--gold)" }
                            : { background: "var(--accent-soft)", color: "var(--accent)" }}>
                          {isPro && <Crown size={11} />}{plan.name}
                        </span>
                      </div>
                    </div>
                    <div className="border-t border-[var(--border)] pt-1.5">
                      {([
                        [UserRound, "My Profile", () => setView("profile"), pendingKeys.has("profile")],
                        ...(pendingKeys.has("instagram")
                          ? [[Instagram, "Link Instagram", () => setIgOpen(true), true] as [typeof UserRound, string, () => void, boolean]]
                          : []),
                        [IdCard, "My C-Card", () => openStudio("ccard"), pendingKeys.has("ccard")],
                        [Palette, "Brand Kit", () => goSettings("brandkit"), pendingKeys.has("brandkit")],
                        [Handshake, "My Gigs & Deals", () => setView("deals"), false],
                        [Bookmark, "Saved", goSaved, false],
                        [Bell, "Notifications", () => setNotificationsOpen(true), false],
                        [Crown, "My Plan", () => goPricing("myplan"), false],
                        [SettingsIcon, "Settings", () => goSettings(null), pendingKeys.has("account")],
                        [LifeBuoy, "Help", () => goSettings("help"), false],
                      ] as [typeof UserRound, string, () => void, boolean][]).map(([Icon, label, run, pending]) => (
                        <button key={label} type="button" role="menuitem"
                          onClick={() => { setAccountOpen(false); run(); }}
                          className="row-press flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-sm font-bold">
                          <Icon size={17} aria-hidden style={{ color: "var(--dim)" }} />
                          <span className="flex flex-1 items-center gap-1.5">
                            {label}{pending && <PendingDot label={`${label} — pending`} />}
                          </span>
                          {label === "Notifications" && !!data && data.notifications.some((n) => !n.read) && (
                            <span className="rounded-full px-2 py-0.5 text-xs font-extrabold"
                              style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
                              {data.notifications.filter((n) => !n.read).length}
                            </span>
                          )}
                          {label === "Saved" && !!data && (data.savedItems.creators.length + data.savedItems.brands.length + data.savedItems.gigs.length) > 0 && (
                            <span className="rounded-full px-2 py-0.5 text-xs font-extrabold"
                              style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
                              {data.savedItems.creators.length + data.savedItems.brands.length + data.savedItems.gigs.length}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                    <div className="mt-1.5 border-t border-[var(--border)] pt-1.5">
                      <button type="button" role="menuitemcheckbox" aria-checked={dark}
                        aria-label="Dark mode"
                        onClick={toggleDark}
                        className="row-press flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-sm font-bold">
                        <Moon size={17} aria-hidden style={{ color: "var(--dim)" }} />
                        <span className="flex-1">Dark mode</span>
                        <span aria-hidden className="relative h-6 w-11 shrink-0 rounded-full transition-colors"
                          style={{ background: dark ? "var(--accent)" : "var(--surface2)" }}>
                          <span className="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all"
                            style={{ left: dark ? 22 : 2 }} />
                        </span>
                      </button>
                      <button type="button" role="menuitem" onClick={signOut}
                        className="row-press flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-sm font-bold"
                        style={{ color: "var(--rose)" }}>
                        <LogOut size={17} aria-hidden /> Log out
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : restoringSession ? (
            <span role="status" aria-label="Restoring your session"
              className="skeleton flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--border)]">
              <UserRound size={18} aria-hidden style={{ color: "var(--dim)" }} />
            </span>
          ) : (
            <>
              <button type="button" onClick={() => openAuth("login")}
                className="hidden shrink-0 rounded-full px-3.5 py-2.5 text-sm font-extrabold lg:inline-flex"
                style={{ color: "var(--text)" }}>
                Login
              </button>
              <button type="button" aria-label="Sign up — choose creator or brand"
                onClick={() => openAuth("signup")}
                className="cta-gradient inline-flex min-h-11 shrink-0 items-center rounded-full px-4 py-2.5 text-sm font-extrabold lg:hidden">
                {t.joinFree}
              </button>
              <button type="button" onClick={() => openAuth("signup")}
                className="cta-gradient hidden shrink-0 rounded-full px-5 py-2.5 text-sm font-extrabold lg:inline-flex">
                {t.joinFree}
              </button>
            </>
          )}
          <button type="button" onClick={() => setMenuOpen(true)} aria-label="Open menu"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full lg:hidden"
            style={{ background: "var(--text)", color: "var(--bg)" }}>
            <Menu size={19} />
          </button>
        </div>
      </header>

      <main key={view} className={`view-enter mx-auto w-full max-w-[1920px] px-4 pb-32 pt-3 sm:px-6 md:px-[clamp(24px,3.5vw,64px)] md:pb-14 ${view === "home" || view === "about" ? "md:pt-0" : "lg:pt-10"}`}>
        {paywall && !isPro && (
          <div id="upgrade-banner" className="scroll-mt-24 pt-3">
            <UpgradeBanner feature={paywall}
              role={signedIn && profile ? (profile.role === "BR" ? "BR" : "CR") : role}
              onClose={() => setPaywall(null)}
              onSeePlans={() => { setPaywall(null); goPricing("plans"); }} />
          </div>
        )}
        {state.isPending && (
          <div aria-label="Opening the Chamber" className="view-enter">
            <div className="skeleton h-64 rounded-3xl" />
            <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {[0,1,2,3,4,5,6,7].map((i) => (
                <div key={i} className="overflow-hidden rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)]">
                  <div className="skeleton h-[74px]" />
                  <div className="space-y-2.5 p-4">
                    <div className="skeleton h-12 w-12 rounded-full" />
                    <div className="skeleton h-4 w-2/3 rounded-full" />
                    <div className="skeleton h-3 w-1/2 rounded-full" />
                    <div className="skeleton h-10 rounded-xl" />
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-4 text-center text-sm text-[var(--dim)]">Opening the Chamber…</p>
          </div>
        )}
        {state.error && (
          <div className="py-16 text-center">
            <p className="font-semibold">Couldn't load the prototype data.</p>
            <button type="button" onClick={() => state.refetch()}
              className="mt-3 rounded-xl px-4 py-2 text-sm font-bold"
              style={{ background: "var(--accent)", color: "var(--on-accent)" }}>Try again</button>
          </div>
        )}
        {data && (view === "home" || view === "find" || view === "briefs") && (<>
          <Discover mode={view === "home" ? "home" : "find"} findTab={view === "briefs" ? "gigs" : findTab} onFindTab={setFindTab} preset={findPreset} role={role} data={data} lang={lang}
            onTrust={() => setTrustOpen(true)}
            onDemo={() => startDemo(false)}
            demoResume={demoResume ? () => startDemo(true) : null}
            onReserve={goReserve}
            onReserveSubmit={(d) => reservePilot.mutateAsync(d)}
            reserveSaving={reservePilot.isPending}
            onOpen={setDetail} onOpenBusiness={setBusinessDetail}
            onDeal={guardedDeal}
            onToggleShortlist={guardedShortlist}
            onShare={guardedShare} onToggleSave={guardedSave}
            signedIn={signedIn} isPro={isPro} onUpgrade={openUpgrade}
            onBriefs={goGigs}
            onDeals={() => openTool("tracker")}
            onNotice={setNotice}
            onFindWith={(city, category) => { setFindPreset({ city, category, craft: "", area: "" }); setView("find"); }}
            onFreeTool={openFreeTool} onCraftFind={findCraft} onApplyBrief={guardedApply} onViewBrief={setBriefDetail} onPricing={() => goPricing("plans")}
            side={side} onSelectSide={selectSide}
            interestCraft={interestCraft} onInterestCraft={setInterestCraft}
            bizType={bizType} onBizType={setBizType}
            needCraft={needCraft} onNeedCraft={setNeedCraft}
            onPostJobPrefill={postJobPrefill}
            onStudio={openStudio}
            onClaim={claimHandle}
            onJoinRole={(r) => { setRole(r); openAuth("signup"); }}
            onPostBrief={guardedBriefForm}
            onSwitchRole={setRole}
            onBrandFind={() => { setRole("BR"); setFindPreset({ city: "", category: "", craft: "", area: "" }); setView("find"); }}
            onLinkInstagram={() => requireAuth("Sign up first. Instagram is step 2.", () => setIgOpen(true))}
            onCompare={() => setView("compare")}
            onConnect={guardedConnect}
            viewerRole={signedIn && profile ? (profile.role === "BR" ? "BR" : "CR") : role}
            onUseTemplate={useTemplate} templateBusy={createBrief.isPending}
            onBarterAccept={(id) => acceptBarter.mutate(id)}
            onBarterSkip={(id) => skipBarter.mutate(id)}
            barterBusy={acceptBarter.isPending || skipBarter.isPending}
            onOpenProfile={() => setView("profile")} />
          {view === "home" && upgradeBanner}
        </>)}
        {data && view === "deals" && (
          <section>
            {(dealsTab === "invoice" || dealsTab === "ai") ? (
              <ToolBack label="Back to deals" onBack={() => { setDealsTab("tracker"); window.scrollTo({ top: 0 }); }} />
            ) : (<>
            <h1 className="font-display text-4xl font-extrabold leading-[1.02] sm:text-5xl">{t.dealsTitle}</h1>
            <p className="mt-1 max-w-2xl text-sm text-[var(--dim)]">
              {t.dealsSub}{" "}
              <button type="button" onClick={() => setTrustOpen(true)}
                className="font-bold underline underline-offset-2" style={{ color: "var(--accent)" }}>
                {t.trustTitle}
              </button>
            </p>
            <p className="mt-3 inline-flex flex-wrap items-center gap-x-2 gap-y-1 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-[13px] font-bold">
              Track any deal — even outside Chamber.
              <span className="text-[var(--dim)]">Create deal → invoice → advance → follow up balance.</span>
            </p>
            {!signedIn && (
              <div className="mt-4 flex flex-wrap items-center gap-3 rounded-3xl border border-[var(--border)] px-5 py-4"
                style={{ background: "var(--gold-soft)" }} role="note">
                <p className="min-w-0 flex-1 text-sm font-semibold leading-relaxed">
                  <strong>Demo deals.</strong> Login to see yours.
                </p>
                <button type="button" onClick={() => openAuth("signup")}
                  className="cta-gradient shrink-0 rounded-full px-5 py-3 text-sm font-extrabold">
                  {t.joinFree}
                </button>
              </div>
            )}
            <div className="mt-4 flex flex-wrap gap-1.5" role="group" aria-label="My deals sections">
              {([
                ["tracker", t.dealTracker], ["chat", t.chatPayment],
                ["invoice", t.makeInvoice], ["ai", t.aiHelp],
              ] as ["tracker" | "chat" | "invoice" | "ai", string][]).map(([key, label]) => (
                <button key={key} type="button" onClick={() => setDealsTab(key)} aria-pressed={dealsTab === key}
                  className="rounded-full px-4 py-2 text-sm font-bold"
                  style={dealsTab === key
                    ? { background: "var(--accent)", color: "var(--on-accent)" }
                    : { background: "var(--surface)", color: "var(--dim)", border: "1px solid var(--border)" }}>
                  {label}
                </button>
              ))}
            </div>
            </>)}
            {dealsTab === "chat" && (
              <div className="mt-5"><ChatPanel deals={data.deals} partner={chatPartner} onNotice={setNotice} ownName={signedIn ? profile?.name : undefined} ownKind={profile?.role === "BR" ? "brand" : "person"}
                igLookup={(name) => igStatusFor(name, data)} /></div>
            )}
            {dealsTab === "invoice" && (
              <div>
                <p className="mb-2 text-xs font-bold text-[var(--dim)]" role="status">
                  {isPro ? "Document creations: unlimited on your plan."
                    : `Document creations today: ${docUsesLeft(false)}/5 free left · unlimited with membership.`}
                </p>
                <ToolFlow flowKey="invoice" title="Invoice Generator"
                  planName={plan.name} onUpgrade={() => openUpgrade("invoice")}
                  onNotice={setNotice}
                  gateSave={(_title, _summary, action) => {
                    if (hasUnsavedCustom("invoice")) {
                      setNotice("Custom colours & font — save them with membership, or pick a template.");
                      openUpgrade("invoice"); return;
                    }
                    if (!isPro && docUsesLeft(false) <= 0) {
                      useDocCreation(false, () => openUpgrade("invoice"), setNotice); return;
                    }
                    requireAuth("Create your free account to save your invoice.", () => {
                      if (useDocCreation(isPro, () => openUpgrade("invoice"), setNotice)) action();
                    });
                  }}>
                  {(flowRef) => (
                    <InvoiceGenerator
                      defaultParty={data.deals[0] ? `${data.deals[0].businessName}` : "Café Aroma"}
                      defaultAmount={data.deals[0]?.amount ?? 2500}
                      isPro={isPro} brandName={signedIn ? profile?.name ?? "" : ""}
                      chamberId={signedIn ? profile?.chamberId ?? "" : ""}
                      flowRef={flowRef}
                      onGateDownload={(action) => {
                        if (!isPro && docUsesLeft(false) <= 0) {
                          useDocCreation(false, () => openUpgrade("invoice"), setNotice); return;
                        }
                        requireAuth("Create your free account to save your invoice.", () => {
                          if (!useDocCreation(isPro, () => openUpgrade("invoice"), setNotice)) return;
                          action(); flowRef.requestView?.();
                        });
                      }}
                      onUpgrade={() => openUpgrade("invoice")}
                      onNotice={setNotice} />
                  )}
                </ToolFlow>
              </div>
            )}
            {dealsTab === "ai" && (
              <div>
                <ToolFlow flowKey="ai" title="Chamber AI Studio"
                  planName={plan.name}
                  onUpgrade={isPro ? undefined : () => openUpgrade("credits")}
                  onNotice={setNotice}
                  gateSave={(_title, _summary, action) => requireAuth(
                    "Create your free account to save your AI result.", action)}>
                  {(flowRef) => (
                    <AiStudio creditsUsed={creditsUsed} creditsLimit={plan.credits} isPro={isPro}
                      onUseCredit={useCredit} onNotice={setNotice} flowRef={flowRef}
                      onGateCopy={(action) => requireAuth(
                        "Create your free account to save your AI result.",
                        () => { action(); flowRef.requestView?.(); })}
                      onUpgrade={isPro ? undefined : () => openUpgrade("credits")} />
                  )}
                </ToolFlow>
              </div>
            )}
            {dealsTab === "tracker" && (<>
            <div className="mt-4 flex flex-wrap gap-1.5" role="group" aria-label="Deal source">
              {([["all", "All deals"], ["chamber", "Chamber deals"], ["external", `External deals${data.externalDeals.length ? ` (${data.externalDeals.length})` : ""}`]] as const).map(([key, label]) => (
                <button key={key} type="button" onClick={() => setDealSource(key)}
                  aria-pressed={dealSource === key}
                  className="nav-underline rounded-full px-4 py-2 text-sm font-extrabold"
                  style={dealSource === key ? { color: "var(--accent)" } : { color: "var(--dim)" }}>
                  {label}
                </button>
              ))}
            </div>
            {dealSource !== "chamber" && (
              <ExternalDeals data={data} signedIn={signedIn} token={token}
                ownName={profile?.name ?? ""} upiId={profile?.upiId ?? ""}
                invalidate={invalidate} onNotice={setNotice} requireAuth={requireAuth} />
            )}
            {signedIn && profile?.role === "BR" && (
              <section aria-label="Gig applicants" className="mt-6">
                <h2 className="font-display text-xl font-extrabold">Applicants to your gigs</h2>
                {data.gigApplicants.length === 0 ? (
                  <p className="mt-2 rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-4 text-sm text-[var(--dim)]">
                    No applicants yet. Post a gig in Find → Gigs; creators who apply appear here with their C-Card details.
                  </p>
                ) : (
                  <div className="mt-3 grid gap-3 lg:grid-cols-2">
                    {data.gigApplicants.map((a) => {
                      const gig = data.briefs.find((b) => b.id === a.briefId);
                      return (
                        <article key={`${a.briefId}-${a.actor}`} className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
                          <div className="flex items-start gap-3">
                            <PersonAvatar name={a.name} size={42} />
                            <div className="min-w-0 flex-1">
                              <p className="font-display font-extrabold leading-tight">{a.name}</p>
                              <p className="text-[13px] font-semibold text-[var(--dim)]">
                                {[a.craft, a.city, a.language].filter(Boolean).join(" · ")}
                                {a.handle ? ` · @${a.handle.replace(/^@/, "")}` : ""}
                              </p>
                              <p className="mt-0.5 text-[13px] text-[var(--dim)]">
                                Applied to: <strong className="text-[var(--text)]">{gig?.title ?? "your gig"}</strong>
                                {a.score ? ` · Score ${a.score}` : " · Score not linked"}
                              </p>
                            </div>
                            <span className="shrink-0 rounded-full px-2.5 py-1 text-xs font-extrabold"
                              style={a.status === "shortlisted"
                                ? { background: "var(--green-soft)", color: "var(--green)" }
                                : a.status === "rejected"
                                  ? { background: "var(--surface2)", color: "var(--dim)" }
                                  : { background: "var(--gold-soft)", color: "var(--gold)" }}>
                              {a.status === "shortlisted" ? "Shortlisted" : a.status === "rejected" ? "Passed" : "Applied"}
                            </span>
                          </div>
                          <div className="mt-3 flex flex-wrap gap-2">
                            {a.status !== "shortlisted" && (
                              <button type="button" disabled={setApplicantStatus.isPending}
                                onClick={() => setApplicantStatus.mutate({ briefId: a.briefId, actor: a.actor, status: "shortlisted" })}
                                className="rounded-full border border-[var(--border)] px-4 py-2 text-sm font-extrabold disabled:opacity-60">
                                Shortlist
                              </button>
                            )}
                            <button type="button"
                              onClick={() => setDealFor({
                                id: -2, chamberId: a.actor, name: a.name,
                                handle: a.handle ? `@${a.handle.replace(/^@/, "")}` : "",
                                state: profile.state, city: a.city || profile.city,
                                category: gig?.category ?? profile.category,
                                language: a.language || profile.language, bio: "",
                                followers: 0, reach7d: 0, engagement: 0,
                                organicScore: a.score, reelPrice: gig?.budget ?? 0, storyPrice: 0,
                                barter: true, collabPref: "paid-barter", travelKm: 0,
                                availability: "Available", available: true, rating: 0,
                                collabs: 0, responseHrs: 0, audienceCity: a.city,
                                audienceCityPct: 0, audienceLangPct: 0, ageSplit: "",
                                portfolio: [], gender: null, showGender: false,
                                craft: a.craft || "Social / Reels", services: [],
                                area: "", tools: "", serviceRates: [],
                                verifiedKind: "portfolio",
                                contact: { phoneMasked: "", emailMasked: "", unlocked: false, phone: null, email: null },
                                isDemo: false, featured: false,
                              })}
                              className="cta-gradient rounded-full px-4 py-2 text-sm font-extrabold">
                              Send deal
                            </button>
                            {a.status !== "rejected" && (
                              <button type="button" disabled={setApplicantStatus.isPending}
                                onClick={() => setApplicantStatus.mutate({ briefId: a.briefId, actor: a.actor, status: "rejected" })}
                                className="rounded-full px-4 py-2 text-sm font-bold text-[var(--dim)] disabled:opacity-60">
                                Pass
                              </button>
                            )}
                          </div>
                          <p className="mt-2 text-xs font-semibold text-[var(--dim)]">
                            Contact unlocks only after {a.name} accepts your deal.
                          </p>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            )}
            {signedIn && profile?.role === "CR" && (
              <section aria-label="My applications" className="mt-6">
                <h2 className="font-display text-xl font-extrabold">My applications</h2>
                {data.myApplications.length === 0 ? (
                  <p className="mt-2 rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-4 text-sm text-[var(--dim)]">
                    No applications yet. Apply free in Find → Gigs; status updates appear here.
                  </p>
                ) : (
                  <div className="mt-3 grid gap-3 lg:grid-cols-2">
                    {data.myApplications.map((a) => {
                      const gig = data.briefs.find((b) => b.id === a.briefId);
                      if (!gig) return null;
                      return (
                        <article key={a.briefId} className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
                          <p className="font-display font-extrabold leading-tight">{gig.title}</p>
                          <p className="mt-0.5 text-[13px] font-semibold text-[var(--dim)]">
                            {gig.businessName} · {inr(gig.budget)} · deadline {fmtDate(gig.deadline)}
                          </p>
                          <p className="mt-2 text-sm font-bold" role="status"
                            style={{ color: a.status === "shortlisted" ? "var(--green)" : a.status === "rejected" ? "var(--dim)" : "var(--gold)" }}>
                            {a.status === "shortlisted"
                              ? "Shortlisted — watch for a deal to accept here."
                              : a.status === "rejected"
                                ? "Brand passed this time. Keep applying — it's free."
                                : "Applied — brand is reviewing applicants."}
                          </p>
                          <div className="mt-3 flex flex-wrap gap-2">
                            <button type="button" onClick={() => setBriefDetail(gig)}
                              className="rounded-full border border-[var(--border)] px-4 py-2 text-sm font-extrabold">
                              View gig
                            </button>
                            <button type="button" onClick={() => guardedApply(gig.id)}
                              className="rounded-full px-4 py-2 text-sm font-bold text-[var(--dim)]">
                              Withdraw
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            )}
            {dealSource !== "external" && (<>
            <h2 className="mt-7 font-display text-xl font-extrabold">Chamber deals</h2>
            <div className="rise mt-3 grid grid-cols-3 gap-3 pr-14 sm:pr-24 lg:pr-0">
              {([
                [inr(data.deals.filter((d) => d.status !== "paid").reduce((n, d) => n + d.amount, 0)), "in active deals"],
                [String(data.deals.filter((d) => d.status !== "paid").length), "deals in progress"],
                [String(data.deals.filter((d) => d.status === "paid").length), signedIn ? "deals paid out" : "demo deals paid"],
              ] as [string, string][]).map(([v, l]) => (
                <div key={l} className="min-w-0 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-2.5 py-3 sm:px-3.5">
                  <p className="whitespace-nowrap font-display text-base font-extrabold sm:text-xl">{v}</p>
                  <p className="text-xs font-semibold text-[var(--dim)]">{l}</p>
                </div>
              ))}
            </div>
            <div className="mt-5 grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
              {data.deals.map((d, i) => (
                <DealCard key={d.id} deal={d} index={i} onTrust={() => setTrustOpen(true)}
                  businessIgLinked={igStatusFor(d.businessName, data)?.linked}
                  creatorIg={igStatusFor(d.creatorName, data)}
                  viewerRole={signedIn && profile ? (profile.role === "BR" ? "BR" : "CR") : role}
                  onRate={(rating, side) => requireAuth(
                    "Sign up to rate deals.",
                    () => rateDeal.mutate({ dealId: d.id, rating, side }))}
                  advancing={advanceDeal.isPending && advanceDeal.variables === d.id}
                  onAdvance={() => requireAuth(
                    "Sign up to update deals.",
                    () => advanceDeal.mutate(d.id))}
                  onAgreement={() => setAgreement(d)}
                  onChat={() => guardedChat({ creatorName: d.creatorName, businessName: d.businessName, status: d.status, amount: d.amount })} />
              ))}
            </div>
            </>)}
            <EarningsDashboard data={data} signedIn={signedIn} />
            <DisputeRules />
            <section aria-label="Deal help: disputes and repeat booking" className="mt-4">
              <h2 className="font-display text-xl font-semibold">Deal help</h2>
              <p className="mt-1 text-sm text-[var(--dim)]">
                Rebook in one tap. Disputes: support decision in 48 hours.
                {(() => {
                  const paidNames = data.deals.filter((d) => d.status === "paid").map((d) => d.creatorName);
                  const repeats = [...new Set(paidNames.filter((n, i) => paidNames.indexOf(n) !== i))];
                  return repeats.length ? ` Repeat-client badge: ${repeats.join(", ")}.` : "";
                })()}
              </p>
              <div className="mt-3 grid gap-2.5 lg:grid-cols-2">
                {data.deals.map((d) => (
                  <DealActions key={d.id} deal={d} disputes={data.disputes} signedIn={signedIn}
                    busy={raiseDispute.isPending || rebookDeal.isPending}
                    onDispute={guardedDispute} onRebook={guardedRebook} />
                ))}
              </div>
            </section>
            {data.deals.length === 0 && (
              <div className="rise mt-6 rounded-[var(--radius)] border border-dashed border-[var(--border)] bg-[var(--surface)] p-8 text-center">
                <SceneIllustration variant="deal" className="mx-auto h-28 w-44" />
                <p className="mt-2 font-display font-bold">No deals yet — the calm before the UPI pings</p>
                <p className="mt-1 text-sm text-[var(--dim)]">Send or accept a gig to start.</p>
                <button type="button" onClick={() => setView("find")}
                  className="mt-3 rounded-xl px-4 py-2.5 text-sm font-bold"
                  style={{ background: "var(--accent)", color: "var(--on-accent)" }}>
                  {role === "BR" ? t.findCreators : t.findBrands} →
                </button>
              </div>
            )}
            </>)}
          </section>
        )}
        {data && view === "studio" && studioProps && (
          <Studio {...studioProps} />
        )}
        {data && view === "community" && studioProps && (
          <CommunityPage {...studioProps} onJoin={() => openAuth("signup")} />
        )}
        {data && view === "pricing" && studioProps && (
          <PricingPage {...studioProps} section={pricingSection} onSection={setPricingSection}
            onOpenCard={() => openStudio("ccard")}
            onCancelPlan={async () => {
              await api.setPlan({ plan: profile?.role === "BR" ? "Free Brand Pack" : "Free Creator Pack", cycle: "free", amount: 0, sessionToken: tokenRef.current });
              invalidate();
              setNotice(`Back on ${profile?.role === "BR" ? "Free Brand Pack" : "Free Creator Pack"}.`);
            }} />
        )}
        {data && view === "compare" && (
          <Compare data={data} isPro={isPro} onUpgrade={() => openUpgrade("shortlist")}
            onRemove={(id) => toggleShortlist.mutate(id)}
            onOpen={setDetail}
            onDeal={guardedDeal}
            onDiscover={() => setView("find")} />
        )}
        {data && view === "profile" && (<>
          <Profile data={data} role={role} lang={lang} onLang={setLang} themePref={themePref}
            signedIn={signedIn} isPro={isPro} onUpgrade={openUpgrade}
            creditsUsed={creditsUsed} plan={plan} onCheckout={handleCheckout}
            onNotice={setNotice} onTool={openTool}
            onAuth={openAuth} onSignOut={signOut}
            onUpdateSettings={updateSettings}
            onUpdateAccount={async (args) => {
              await api.updateAccount({ ...args, sessionToken: tokenRef.current });
              invalidate();
            }}
            onCancelPlan={async () => {
              await api.setPlan({ plan: profile?.role === "BR" ? "Free Brand Pack" : "Free Creator Pack", cycle: "free", amount: 0, sessionToken: tokenRef.current });
              invalidate();
              setNotice(`Back on ${profile?.role === "BR" ? "Free Brand Pack" : "Free Creator Pack"}.`);
            }}
            onExport={async () => (await api.exportData({ sessionToken: tokenRef.current })).json}
            onDelete={async (password) => {
              await api.deleteAccount({ password, sessionToken: tokenRef.current });
              try { localStorage.removeItem("coc-session"); } catch { /* private mode */ }
              setSession(null);
              invalidate();
              setView("home");
            }}
            onJoin={() => openAuth("signup")}
            onReport={guardedReport} reporting={reportUser.isPending}
            onManualVerify={() => requireAuth(
              "Sign up to verify insights.",
              () => manualVerify.mutate())}
            manualBusy={manualVerify.isPending}
            onGoDeals={() => openTool("tracker")}
            onStudio={openStudio} onCommunity={goCommunity} onPricing={() => goPricing("myplan")} onReserve={goReserve} onTrust={() => setTrustOpen(true)}
            onLinkInstagram={() => setIgOpen(true)}
            onBriefs={goGigs} onAskChamb={(prefill) => setChamb({ prefill })}
            settingsTarget={settingsTarget} savedNonce={savedNonce}
            savedActions={{
              onOpenCreator: setDetail, onDealCreator: guardedDeal,
              onOpenBusiness: setBusinessDetail, onShareBrand: guardedShare,
              onToggleSave: guardedSave, onViewBrief: setBriefDetail,
              onApplyBrief: guardedApply, onCompare: () => setView("compare"),
              onExplore: (kind) => { setFindPreset({ city: "", category: "", craft: "", area: "" }); goFind(kind); },
              onConnect: guardedConnect,
            }}
            onSave={async (args) => {
              try {
                await saveProfile.mutateAsync(args);
                setNotice("Profile & C-Card saved.");
              } catch (err) {
                setNotice("Couldn’t save profile.");
                throw err;
              }
            }}
            saving={saveProfile.isPending} />
        </>)}
        {data && view === "about" && (<>
          <AboutChamber signedIn={signedIn} role={profile?.role === "BR" ? "BR" : "CR"}
            onJoinRole={(r) => { setRole(r); openAuth("signup"); }}
            onFind={() => { setFindPreset({ city: "", category: "", craft: "", area: "" }); setView("find"); }}
            onBriefs={goGigs}
            onPricing={() => goPricing("plans")}
            onFreeTools={() => openFreeTool(null)}
            onTrust={() => setTrustOpen(true)} />
          {!signedIn && (
          <div className="mt-12">
            <PilotReserve t={t} pilot={data.pilot} initialRole={role}
              onSubmit={(d) => reservePilot.mutateAsync(d)} saving={reservePilot.isPending} />
          </div>
          )}
        </>)}
      </main>

      {data && (
        <SiteFooter
          onNavigate={(v) => { if (v === "briefs") { goGigs(); return; } setView(v); window.scrollTo({ top: 0, behavior: "smooth" }); }}
          onStudio={openStudio} onPricing={goPricing}
          onAbout={goAbout} onHow={goHow}
          onTrust={() => setTrustOpen(true)}
          onNotice={setNotice} dark={dark} onToggleDark={toggleDark}
          showExtras={view !== "home"}
          showQuery={view === "home" && !signedIn}
          signedIn={signedIn}
          onFeedback={() => {
            if (signedIn) { goSettings("help"); return; }
            if (view !== "home") setView("home");
            window.setTimeout(() => document.getElementById("ask-query")
              ?.scrollIntoView({ behavior: "smooth", block: "start" }), view === "home" ? 0 : 160);
          }} />
      )}

      {menuOpen && (
        <MenuDrawer
          view={view} spyKey={spyKey}
          role={role} signedIn={signedIn} planName={plan.name}
          profileName={profile?.name ?? ""} chamberId={profile?.chamberId ?? ""}
          handle={profile?.handle ?? null}
          hasPending={hasPending}
          postCount={data?.posts.filter((p) => p.kind !== "tip").length ?? 0}
          onSwitchAccount={switchAccount}
          dark={dark} onToggleDark={toggleDark}
          onClose={() => setMenuOpen(false)}
          onNavigate={(v) => { setView(v); setMenuOpen(false); window.scrollTo({ top: 0, behavior: "smooth" }); }}
          onStudio={openStudio} onPricing={goPricing} onAuth={openAuth} onAbout={goAbout}
          onGigs={goGigs} onHow={goHow} onTrust={() => setTrustOpen(true)} />
      )}
      {notificationsOpen && data && signedIn && (
        <NotificationsDrawer data={data} signedIn={signedIn}
          onClose={() => setNotificationsOpen(false)}
          onMarkAll={markNotificationsRead}
          onOpenCommunity={goCommunity}
          onCta={(kind) => {
            if (kind === "brief" || kind === "gig" || kind === "gig-applied") goGigs();
            else if (kind === "deal" || kind === "payment" || kind === "upi" || kind === "dispute") setView("deals");
            else if (kind === "ai") openUpgrade("credits");
            else if (kind === "plan") goPricing("myplan");
            else if (kind === "profile" || kind === "welcome") setView("profile");
            else goCommunity();
          }} />
      )}

      <nav className="fixed inset-x-3 bottom-safe-offset-3 z-40 md:hidden" aria-label="Main">
        <div className="glass-bar bottom-nav-bar grid grid-cols-5 overflow-hidden rounded-[1.9rem] border border-[var(--border)] px-1.5 py-0.5 shadow-[var(--elev-3)]">
          {nav.map((n) => (
            <button key={n.key} type="button" onClick={() => (n.key === "home" ? goHome() : setView(n.key))} aria-pressed={view === n.key}
              aria-label={n.dot ? `${n.label} — pending profile items` : undefined}
              className="bottom-nav-btn relative flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-full px-0.5 py-1.5 text-center text-xs font-bold leading-tight"
              style={{ color: navActive(n.key) ? "var(--accent)" : "var(--dim)" }}>
              {navActive(n.key) && <span aria-hidden className="nav-active-underline" />}
              <span className="relative inline-flex">
                <n.icon size={20} className="relative" strokeWidth={view === n.key ? 2.4 : 2} />
                {n.dot && (
                  <span aria-hidden className="absolute -right-1.5 -top-1 h-2 w-2 rounded-full border border-[var(--surface)]"
                    style={{ background: "#dc2626" }} />
                )}
              </span>
              <span className="relative max-w-full truncate text-[11px]">{n.label}</span>
              {!!n.badge && (
                <span className="absolute right-[18%] top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-xs font-bold"
                  style={{ background: "var(--accent)", color: "var(--on-accent)" }}>{n.badge}</span>
              )}
            </button>
          ))}
        </div>
      </nav>

      {notice && (
        <p role="status" className="toast-enter fixed inset-x-4 bottom-safe-offset-24 z-50 mx-auto max-w-md rounded-2xl px-4 py-3 text-center text-sm font-semibold shadow-lg md:bottom-6"
          style={{ background: "var(--text)", color: "var(--bg)" }}>
          {notice}
        </p>
      )}

      {!demo && (
      <button type="button" onClick={() => setChamb({ prefill: "" })}
        aria-label="Open Chamber AI help"
        className="fixed right-4 z-40 hidden h-12 min-w-12 items-center justify-center gap-1.5 rounded-full px-3 text-sm font-extrabold shadow-xl bottom-safe-offset-20 sm:px-4 md:bottom-6 md:inline-flex"
        style={{ background: "var(--grad)", color: "#fff" }}>
        <Sparkles size={17} /> <span className="hidden min-[420px]:inline">Chamber AI</span>
        <span className="hidden rounded-full bg-white/25 px-1.5 py-0.5 text-xs font-extrabold sm:inline-block">
          {aiRunsLeft(creditsUsed, plan.credits)}
        </span>
      </button>
      )}

      {demo && (
        <DemoGuide role={demo.role} step={demo.step}
          onStep={(step) => setDemo({ ...demo, step })}
          onNavigate={(v: DemoView) => { if (v === "briefs") { setFindTab("gigs"); setView("find"); } else if (v !== view) setView(v); }}
          onSkip={skipDemo} onFinish={finishDemo} />
      )}
      {!notice && !demo && <BackToTop />}
      {trustOpen && <TrustSheet t={t} onClose={() => setTrustOpen(false)} />}
      {igOpen && data?.profile && (
        <InstagramLinkSheet
          name={data.profile.name}
          role={data.profile.role === "BR" ? "BR" : "CR"}
          city={data.profile.city} language={data.profile.language}
          defaultHandle={data.profile.settings.igHandle || data.profile.handle || ""}
          onClose={() => setIgOpen(false)}
          onSkip={() => {
            updateSettings({ igSkipped: true });
            setIgOpen(false);
            setNotice("Skipped. Link anytime in Profile.");
          }}
          onLinked={(patch, ins) => {
            updateSettings(patch);
            setNotice(`Instagram linked · score ${ins.score}.`);
          }} />
      )}

      {chamb && (
        <ChambSheet context={view === "home" ? "Home" : view === "find" ? "Find" : view === "briefs" ? "Gig briefs" : view === "deals" ? "My deals" : view === "studio" ? "Tools" : view === "community" ? "Community" : view === "pricing" ? "Pricing" : view === "compare" ? "Compare" : "Profile"}
          prefill={chamb.prefill} creditsUsed={creditsUsed} creditsLimit={plan.credits}
          onUseCredit={useCredit} onClose={() => setChamb(null)}
          onUpgrade={isPro ? undefined : () => { setChamb(null); openUpgrade("credits"); }} />
      )}
      {auth && (
        <AuthSheet initialMode={auth.mode} initialRole={role} reason={auth.reason}
          presetCraft={interestCraft} presetCategory={BIZ_CATEGORY[bizType] ?? "Food"}
          hasPending={!!pendingAction.current}
          onClose={() => { setAuth(null); pendingAction.current = null; }}
          onQuickSignUp={async (d) => { const r = await api.quickSignUp(d); invalidate(); return r; }}
          onCompleteProfile={async (d, sessionToken) => {
            await api.saveProfile({
              role: d.role, name: d.name, state: d.state, city: d.city,
              category: d.category || "Food", language: d.language,
              tagline: "", template: 0, showRate: true, showScore: true,
              gender: null, showGender: false, genderMode: "keep",
              craft: d.craft, services: d.services, collabPref: d.collabPref,
              ...(d.handle ? { handle: d.handle } : {}),
              sessionToken,
            });
            invalidate();
          }}
          onSocial={async (d) => { const r = await api.socialAuth(d); invalidate(); return r; }}
          onLogIn={async (identifier, password) => api.logIn({ identifier, password })}
          onReset={async (identifier, newPassword, otp) => { await api.resetPassword({ identifier, newPassword, otp }); }}
          onRequestOtp={async (identifier, purpose) => purpose === "reset"
            ? (await api.requestResetOtp({ identifier }), "")
            : (await api.requestOtp({ identifier, purpose })).demoCode}
          onAuthed={handleAuthed} />
      )}
      {agreement && (
        <AgreementModal deal={agreement} onClose={() => setAgreement(null)} onNotice={setNotice}
          isPro={isPro} onUpgrade={() => openUpgrade("brandkit")} />
      )}

      {detail && data && (
        <CreatorDetail creator={data.creators.find((c) => c.id === detail.id) ?? detail} onTrust={() => setTrustOpen(true)}
          viewerIgLinked={!!profile && isIgLinked(profile.settings)}
          onLinkInstagram={() => requireAuth("Sign up first. Instagram is step 2.", () => setIgOpen(true))}
          saved={data.shortlist.includes(detail.id)}
          onToggleShortlist={() => guardedShortlist(detail.id)}
          actionLabel={(signedIn ? profile?.role === "BR" : role === "BR") ? undefined
            : data.connections.includes(detail.name) ? "Requested ✓" : "Connect"}
          onDeal={() => (signedIn ? profile?.role === "BR" : role === "BR")
            ? guardedDeal(detail) : guardedConnect(detail.name, "creator")}
          onChat={() => {
            const partner = {
              creatorName: detail.name,
              businessName: signedIn && profile?.role === "BR" ? profile.name : "Your brand",
              status: "brief" as const, amount: detail.reelPrice,
            };
            setDetail(null);
            guardedChat(partner);
          }}
          onMediaKit={async () => setNotice(await shareMediaKit(detail.chamberId, detail.name, shownGender(detail.gender, detail.showGender), detail.handle.replace(/^@/, "")))}
          onClose={() => setDetail(null)} />
      )}
      {businessDetail && data && (
        <BusinessDetail
          business={data.businesses.find((b) => b.id === businessDetail.id) ?? businessDetail}
          interested={data.interests.includes(businessDetail.id)}
          actionLabel={(signedIn ? profile?.role !== "BR" : role === "CR") ? undefined
            : data.connections.includes(businessDetail.name) ? "Requested ✓" : "Connect"}
          onShare={() => (signedIn ? profile?.role !== "BR" : role === "CR")
            ? guardedShare(businessDetail.id) : guardedConnect(businessDetail.name, "brand")}
          onTrust={() => setTrustOpen(true)}
          viewerIgLinked={!!profile && isIgLinked(profile.settings)}
          onLinkInstagram={() => requireAuth("Sign up first. Instagram is step 2.", () => setIgOpen(true))}
          onClose={() => setBusinessDetail(null)} />
      )}
      {briefDetail && data && (() => {
        const b = data.briefs.find((x) => x.id === briefDetail.id) ?? briefDetail;
        const meta = briefMeta(b);
        const applied = data.applications.includes(b.id);
        return (
          <Sheet title="Gig details" onClose={() => setBriefDetail(null)} wide>
            <p className="eyebrow">{b.craft ? `${b.craft} needed` : b.category}</p>
            <h3 className="mt-2 font-display text-2xl font-extrabold leading-snug">{b.title}</h3>
            <p className="mt-1 flex flex-wrap items-center gap-1.5 text-sm font-semibold text-[var(--dim)]">
              <span>{b.businessName}</span>
              {(() => { const st = igStatusFor(b.businessName, data); return st ? <IgStatusBadge linked={st.linked} handle={st.handle} size={17} /> : null; })()}
              <span>· {b.area ? `${b.area}, ${b.city}` : b.city} · {b.language}</span>
              {b.isDemo && <DemoChip />}
              {b.featured && <FeaturedBadge />}
            </p>
            <div className="mt-4 grid grid-cols-3 gap-2 text-center">
              {([[inr(b.budget), "per creator"], [fmtDate(b.deadline), "deadline"],
                 [String(b.slots), "slots"]] as [string, string][]).map(([big, small]) => (
                <div key={small} className="rounded-2xl bg-[var(--surface2)] px-2 py-3">
                  <p className="font-display text-base font-extrabold">{big}</p>
                  <p className="text-xs font-bold text-[var(--dim)]">{small}</p>
                </div>
              ))}
            </div>
            <p className="mt-4 text-sm leading-relaxed">{b.description}</p>
            <p className="mt-3 text-sm font-semibold text-[var(--dim)]">
              {meta.applicants} applied · {b.slots} slot{b.slots === 1 ? "" : "s"} · contact after the creator accepts a deal.
            </p>
            {applied && (() => {
              const mine = data.myApplications.find((a) => a.briefId === b.id);
              return (
                <p className="mt-2 rounded-2xl px-4 py-3 text-sm font-bold" role="status"
                  style={{ background: "var(--green-soft)", color: "var(--green)" }}>
                  {mine?.status === "shortlisted"
                    ? "You're shortlisted — the deal to accept appears in Deals."
                    : mine?.status === "rejected"
                      ? "Brand passed this time."
                      : "Applied ✓ — track status in Deals → My applications."}
                </p>
              );
            })()}
            {signedIn && profile?.role === "BR" && b.businessName === profile.name && (
              <div className="mt-3 rounded-2xl border border-[var(--border)] p-4">
                <p className="font-display font-extrabold">Applicants ({data.gigApplicants.filter((a) => a.briefId === b.id).length})</p>
                {data.gigApplicants.filter((a) => a.briefId === b.id).length === 0 ? (
                  <p className="mt-1 text-sm text-[var(--dim)]">No applicants yet — they appear here and in Deals.</p>
                ) : data.gigApplicants.filter((a) => a.briefId === b.id).map((a) => (
                  <p key={a.actor} className="mt-1.5 text-sm font-semibold">
                    {a.name} <span className="text-[var(--dim)]">· {[a.craft, a.city, a.language].filter(Boolean).join(" · ")} · {a.status}</span>
                  </p>
                ))}
                <button type="button" onClick={() => { setBriefDetail(null); openTool("tracker"); }}
                  className="mt-3 rounded-full border border-[var(--border)] px-4 py-2 text-sm font-extrabold">
                  Review in Deals →
                </button>
              </div>
            )}
            <div className="mt-5 flex flex-wrap gap-2">
              {role === "CR" && (
                <button type="button" onClick={() => guardedApply(b.id)} aria-pressed={applied}
                  className="cta-gradient flex-1 rounded-full px-5 py-3 text-sm font-extrabold">
                  {applied ? "Applied ✓" : "Apply free"}
                </button>
              )}
              <button type="button"
                onClick={async () => setNotice(await copyText(
                  `Gig: ${b.title} · ${inr(b.budget)} · Apply free: https://chamberofcreators.in\nCreated with Chamber of Creators`
                ) ? "Message copied." : "Couldn’t copy.")}
                className="flex-1 rounded-full border border-[var(--border)] px-5 py-3 text-sm font-extrabold">
                Copy share text
              </button>
            </div>
          </Sheet>
        );
      })()}
      {dealFor && (
        <DealBuilder creator={dealFor} defaultBusiness={defaultBusiness}
          saving={createDeal.isPending}
          error={createDeal.error ? (createDeal.error instanceof Error ? createDeal.error.message : "Couldn’t send gig.") : ""}
          onSubmit={(d) => createDeal.mutate(d)}
          onClose={() => setDealFor(null)} />
      )}
      {showBriefForm && (
        <BriefForm defaultBusiness={defaultBusiness} isPro={isPro}
          defaultCraft={briefPrefill?.craft} defaultCategory={briefPrefill?.category}
          defaultTitle={briefPrefill?.title}
          onUpgrade={() => { setShowBriefForm(false); openUpgrade("featured"); }}
          saving={createBrief.isPending}
          error={createBrief.error ? (createBrief.error instanceof Error ? createBrief.error.message : "Couldn’t post gig.") : ""}
          onSubmit={(b) => createBrief.mutate(b)}
          onClose={() => setShowBriefForm(false)} />
      )}
    </div>
  );
}

/* ---------- Netlify-aligned home: hero, workspace, footer, drawer ---------- */

function CreatorHero({ role, data, lang, signedIn, onClaim, onStudio, onDemo, demoResume, onBriefs, onTrust: _onTrust, onBrandFind, onPostBrief, onSwitchRole: _onSwitchRole, onJoinRole, onFreeTool, onCraftFind: _onCraftFind, side, onSelectSide }: {
  role: Role; data: import("./lib").State; lang: Lang; signedIn: boolean;
  onClaim: (handle: string) => void; onStudio: (t: StudioTab) => void;
  onDemo: () => void; demoResume: (() => void) | null;
  onBriefs: () => void; onTrust: () => void; onBrandFind: () => void;
  onPostBrief: () => void; onSwitchRole: (r: Role) => void;
  onJoinRole: (r: Role) => void; onFreeTool: (tool: FreeToolId | null) => void;
  onCraftFind: (craft: string) => void;
  side: Role | null; onSelectSide: (r: Role) => void;
}) {
  const t = STRINGS[lang];
  const p = signedIn ? data.profile : null;
  const isBrand = role === "BR";
  const [handle, setHandle] = useState(p?.handle ?? "");
  const [previewName, setPreviewName] = useState(p?.name ?? "");
  const [previewCraft, setPreviewCraft] = useState(p?.craft ?? "Social / Reels");
  const [error, setError] = useState("");
  const cleanHandle = handle.trim().toLowerCase().replace(/^@/, "");
  const handleValid = /^[a-z0-9._]{3,30}$/.test(cleanHandle);
  const handleTaken = handleValid && cleanHandle !== (p?.handle ?? "") &&
    (["admin", "chamber", "support", "official"].includes(cleanHandle) ||
     data.creators.some((c) => c.handle.replace(/^@/, "").toLowerCase() === cleanHandle));
  const claim = () => {
    if (!handleValid) {
      setError("Pick a handle with 3–30 letters, numbers, dots or underscores.");
      document.getElementById("handle-input")?.focus();
      return;
    }
    if (handleTaken) {
      setError("Handle taken. Try name.design.");
      return;
    }
    setError("");
    onClaim(cleanHandle);
  };
  return (
    <div id="demo-hero" data-spy="home" className="dark-panel full-bleed full-bleed-pad hero-full scroll-mt-24 rounded-[2rem] px-5 pb-28 pt-4 sm:rounded-[2.75rem] sm:px-10 sm:py-10 lg:py-12">
      {/* Desktop side floaters — visible from lg (1024px laptops up),
          hidden on mobile/tablet so the locked layout stays untouched. */}
      <span aria-hidden className="hero-floater floaty glass-bar pointer-events-none absolute left-[max(1.5rem,3vw)] top-[37%] z-20 hidden w-fit items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--border)] px-3 py-2 text-[12px] font-bold shadow-lg lg:inline-flex xl:px-3.5 xl:text-[13px]" style={{ position: "absolute" }}>
        <Wallet size={14} style={{ color: "var(--accent)" }} /> 0% commission — keep 100%
      </span>
      <span aria-hidden className="hero-floater floaty glass-bar pointer-events-none absolute right-[max(1.5rem,3vw)] top-[33%] z-20 hidden w-fit items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--border)] px-3 py-2 text-[12px] font-bold shadow-lg lg:inline-flex xl:px-3.5 xl:text-[13px]" style={{ position: "absolute", animationDelay: ".8s" }}>
        <Check size={14} style={{ color: "var(--accent)" }} /> Free to apply, always
      </span>
      <span aria-hidden className="hero-floater floaty glass-bar pointer-events-none absolute right-[max(1.5rem,3vw)] top-[42%] z-20 hidden w-fit items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--border)] px-3 py-2 text-[12px] font-bold shadow-lg lg:inline-flex xl:px-3.5 xl:text-[13px]" style={{ position: "absolute", animationDelay: "1.6s" }}>
        <BadgeCheck size={14} style={{ color: "var(--accent)" }} /> Profiles &amp; portfolios, proof upfront
      </span>
      {/* No illustrations in the first hero — clean headline only.
          The card section below keeps its distant half C-Cards. */}
      {/* Distant half C-Cards around the card preview (web only): same
          card, far away — small, faded, blurred — half-clipped by the
          hero edges, hanging on dashed strings or floating loose. */}
      <span aria-hidden className="distant-card pointer-events-none absolute left-0 top-[59%] z-0 w-[clamp(170px,16vw,232px)] opacity-55 blur-[1px]"
        style={{ position: "absolute", transform: "translateX(-46%)" }}>
        <span className="hang-sway block" style={{ ["--tilt" as string]: "-11deg" }}>
          <DistantCCard hanging label="Photography" meta="Creator · Bengaluru" chamberId="CR-••••••" />
        </span>
      </span>
      <span aria-hidden className="distant-card pointer-events-none absolute right-0 top-[66%] z-0 w-[clamp(170px,16vw,232px)] opacity-50 blur-[1px]"
        style={{ position: "absolute", transform: "translateX(46%)" }}>
        <span className="hang-sway block" style={{ ["--tilt" as string]: "10deg", animationDelay: "1.8s" }}>
          <DistantCCard hanging label="Café brand" meta="Brand · Bengaluru" chamberId="BR-••••••" />
        </span>
      </span>
      <span aria-hidden className="distant-card pointer-events-none absolute left-[5vw] top-[51%] z-0 w-[clamp(104px,9vw,134px)] opacity-[0.34] blur-[2px]"
        style={{ position: "absolute" }}>
        <span className="gentle-float block" style={{ ["--tilt" as string]: "7deg", animationDelay: ".7s" }}>
          <DistantCCard wordmark={false} label="Editing" meta="Bengaluru" chamberId="CR-••••••" />
        </span>
      </span>
      <span aria-hidden className="distant-card pointer-events-none absolute right-[5.5vw] top-[55%] z-0 w-[clamp(104px,9vw,134px)] opacity-30 blur-[2px]"
        style={{ position: "absolute" }}>
        <span className="gentle-float block" style={{ ["--tilt" as string]: "-8deg", animationDelay: "1.3s" }}>
          <DistantCCard wordmark={false} label="Makeup" meta="Bengaluru" chamberId="CR-••••••" />
        </span>
      </span>
      <span aria-hidden className="distant-card pointer-events-none absolute bottom-[5%] left-[3.5vw] z-0 w-[clamp(132px,11vw,164px)] opacity-[0.42] blur-[1px]"
        style={{ position: "absolute" }}>
        <span className="gentle-float block" style={{ ["--tilt" as string]: "-6deg", animationDelay: "2.1s" }}>
          <DistantCCard wordmark={false} label="Design" meta="Bengaluru" chamberId="CR-••••••" />
        </span>
      </span>
      <span aria-hidden className="distant-card pointer-events-none absolute bottom-[8%] right-[3.5vw] z-0 w-[clamp(132px,11vw,164px)] opacity-40 blur-[1px]"
        style={{ position: "absolute" }}>
        <span className="gentle-float block" style={{ ["--tilt" as string]: "6deg", animationDelay: ".4s" }}>
          <DistantCCard wordmark={false} label="Bakery" meta="Brand · Bengaluru" chamberId="BR-••••••" />
        </span>
      </span>
      <div className="page-inner">
      <span aria-hidden className="ghost-word left-1/2 top-2 -translate-x-1/2 text-[7.5rem] sm:text-[11rem] lg:text-[13rem]">CHAMBER</span>
      <div className="w-full text-center">
        <div className="rise">
          <p className="eyebrow">
            {p ? `Namaste, ${p.name.split(" ")[0]} · ${p.chamberId}` : t.pilotLive}
          </p>
          <h1 className="mt-2 font-display text-[2.75rem] font-extrabold leading-[0.96] sm:text-7xl lg:text-[5rem] xl:text-[5.6rem]">
            {!signedIn && lang === "en" ? (
              <>Every creator.<br />Every brand.<br /><span className="serif-accent grad-text text-[1.12em]">One chamber.</span></>
            ) : (signedIn ? (isBrand ? t.heroBrandPlain : t.heroCreatorPlain) : t.heroCreator)}
          </h1>
          <p className="mx-auto mt-3 max-w-3xl text-[15px] sm:text-base font-medium leading-relaxed text-[var(--dim)] sm:text-lg">
            {signedIn ? (isBrand ? t.heroBrandSubPlain : t.heroCreatorSubPlain) : t.heroCreatorSub}
          </p>
        </div>
          {/* One primary action, visible on the first phone screen. */}
          <div className="mx-auto mt-3 flex w-full max-w-6xl flex-wrap items-center justify-center gap-2.5 sm:mt-4">
            {!signedIn ? (
              <div id="side-picker" className="w-full scroll-mt-28">
                <div className="mx-auto grid max-w-md grid-cols-2 rounded-full border border-[var(--border)] bg-[var(--surface)] p-1" role="group" aria-label="I am a creator or a brand">
                  {([["CR", "I'm a Creator"], ["BR", "I'm a Brand"]] as [Role, string][]).map(([r, label]) => (
                    <button key={r} type="button" onClick={() => onSelectSide(r)} aria-pressed={(side ?? role) === r}
                      className="rounded-full px-4 py-2.5 text-sm font-extrabold"
                      style={(side ?? role) === r
                        ? { background: "var(--text)", color: "var(--bg)" }
                        : { color: "var(--dim)" }}>
                      {label}
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-sm font-semibold text-[var(--dim)]">
                  {(side ?? role) === "CR"
                    ? "Get hired nearby. Keep 100% — yes, even the last ₹10."
                    : "Hire verified creators direct. Agency bill? Never met her."}
                </p>
                <button type="button" onClick={() => onJoinRole(side ?? role)}
                  className="cta-gradient mt-2 w-full max-w-md rounded-full px-6 py-3 text-base font-extrabold sm:mt-2.5 sm:py-3.5">
                  {(side ?? role) === "CR" ? "Sign up & get hired →" : "Post a gig — free →"}
                </button>
                <div>
                  <button type="button" onClick={() => onFreeTool(null)}
                    className="rounded-full px-4 py-1.5 text-sm font-extrabold underline underline-offset-4 sm:py-2"
                    style={{ color: "var(--accent)" }}>
                    {t.tryFreeTools}
                  </button>
                </div>
              </div>
            ) : isBrand ? (
              <>
                <button type="button" onClick={() => onFreeTool(null)}
                  className="cta-gradient rounded-full px-6 py-3.5 text-base font-extrabold">
                  Try tools →
                </button>
                <button type="button" onClick={onPostBrief}
                  className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-5 py-3.5 text-sm font-extrabold">
                  Post a gig
                </button>
                <button type="button" onClick={onBrandFind}
                  className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-5 py-3.5 text-sm font-extrabold">
                  {t.findCreatorsCta}
                </button>
              </>
            ) : (
              <>
                <button type="button" onClick={() => onFreeTool(null)}
                  className="cta-gradient rounded-full px-6 py-3.5 text-base font-extrabold">
                  Try tools →
                </button>
                <button type="button" onClick={onBriefs}
                  className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-5 py-3.5 text-sm font-extrabold">
                  Find gigs ({data.briefs.length})
                </button>
                <button type="button" onClick={() => onStudio("ccard")}
                  className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-5 py-3.5 text-sm font-extrabold">
                  {p?.handle ? "My C-Card" : "Complete C-Card"}
                </button>
              </>
            )}
            {!signedIn && (
            <>
            <button type="button" onClick={demoResume ?? onDemo}
              className="inline-flex items-center gap-1.5 rounded-full px-2 py-2 text-sm font-bold underline underline-offset-4 sm:py-3">
              <Sparkles size={15} style={{ color: "var(--accent)" }} />
              {demoResume ? t.resumeDemo : t.seeHow}
            </button>
            </>
            )}
          </div>

        <div id="card-preview" className="phone-hero-preview relative mx-auto mt-7 w-full max-w-[680px] scroll-mt-28 sm:mt-10 lg:max-w-[780px]" aria-label="C-Card previews">
          {(() => {
            const faces: CCardFace[] = (isBrand
              ? data.businesses.slice(0, 3).map((b) => ({
                  name: b.name, handle: b.name.toLowerCase().replace(/[^a-z0-9]+/g, ".").replace(/^\.|\.$/g, ""),
                  meta: `${b.category} · ${b.city} · ${b.language}`,
                  bio: b.bio, contactMasked: b.contact.phoneMasked,
                  chamberId: b.chamberId, seal: "Verified shop",
                  igLinked: b.igLinked,
                }))
              : ["Design", "Photography", "Social / Reels"]
                  .map((craft) => data.creators.find((c) => c.craft === craft))
                  .filter((c) => c !== undefined)
                  .map((c) => ({
                    name: c.name, handle: c.handle.replace(/^@/, ""),
                    meta: `${c.craft} · ${c.category} · ${c.area || c.city} · ${c.language}`,
                    bio: c.bio, contactMasked: c.contact.phoneMasked,
                    chamberId: c.chamberId,
                    gender: c.showGender ? c.gender : null,
                    seal: c.verifiedKind === "instagram" ? "IG linked · demo" : "Portfolio · demo",
                    igLinked: c.verifiedKind === "instagram", igHandle: c.handle,
                    collabLabel: c.collabPref === "paid-only" ? "Paid only" : c.collabPref === "barter-only" ? "Barter only" : "Paid + Barter",
                  })));
            if (p) {
              faces.unshift({
                name: p.name,
                handle: p.handle ?? p.name.toLowerCase().replace(/[^a-z0-9]+/g, ".").replace(/^\.|\.$/g, ""),
                meta: isBrand
                  ? `${p.category} · ${p.city} · ${p.language}`
                  : `${p.craft} · ${p.category} · ${p.area || p.city} · ${p.language}`,
                bio: p.tagline, contactMasked: p.phoneMasked ?? undefined,
                chamberId: p.chamberId,
                seal: isIgLinked(p.settings) ? `IG @${p.settings.igHandle}` : "Your card",
                igLinked: isIgLinked(p.settings), igHandle: p.settings.igHandle,
                ...(!isBrand ? { collabLabel: p.collabPref === "paid-only" ? "Paid only" : p.collabPref === "barter-only" ? "Barter only" : "Paid + Barter" } : {}),
              });
              faces.length = 3;
            }
            while (faces.length < 3) faces.push(faces[0] ?? {
              name: "Your Name", handle: "yourhandle", meta: "Creator · your city",
              chamberId: "CR-••••••", seal: "Keep 100%",
            });
            return <LayeredCCards faces={[faces[0]!, faces[1]!, faces[2]!]} />;
          })()}
          <div className="phone-hero-floater floaty glass-bar absolute -bottom-3 left-0 flex items-center gap-2.5 rounded-2xl border border-[var(--border)] px-3.5 py-2.5 shadow-lg" style={{ animationDelay: ".6s" }}>
            <Wallet size={18} style={{ color: "var(--green)" }} />
            <p className="text-sm font-extrabold leading-tight">₹1,250 UPI advance<br />
              <span className="text-xs font-semibold text-[var(--dim)]">0% commission · keep 100%</span></p>
          </div>
          <div className="phone-hero-floater floaty glass-bar absolute right-0 top-0 flex items-center gap-2 rounded-2xl border border-[var(--border)] px-3.5 py-2.5 shadow-lg" style={{ animationDelay: "1.4s" }}>
            <span className="availability-dot h-2 w-2 rounded-full" style={{ background: "var(--green)" }} />
            <p className="text-sm font-extrabold leading-tight">
              {signedIn
                ? isBrand
                  ? <>{data.creators.filter((c) => c.available && !c.isDemo).length || data.creators.filter((c) => c.available).length} {data.creators.some((c) => c.available && !c.isDemo) ? "creators" : "demo creators"} available<br />
                    <span className="text-xs font-semibold text-[var(--dim)]">Proof upfront</span></>
                  : <>{data.briefs.filter((b) => !b.isDemo).length || data.briefs.length} {data.briefs.some((b) => !b.isDemo) ? "gigs" : "demo gigs"} open<br />
                    <span className="text-xs font-semibold text-[var(--dim)]">Apply free</span></>
                : <>{data.creators.filter((c) => c.available).length} demo creators available<br />
                  <span className="text-xs font-semibold text-[var(--dim)]">Bengaluru pilot</span></>}
            </p>
          </div>
        </div>

        {!signedIn && (
          <div className="mt-10 flex justify-center sm:mt-12">
            <button type="button" onClick={() => onJoinRole(side ?? role)}
              className="inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-extrabold shadow-lg"
              style={{
                color: "var(--accent)",
                background: "color-mix(in srgb, var(--surface) 52%, transparent)",
                border: "1px solid color-mix(in srgb, var(--accent) 45%, transparent)",
                backdropFilter: "blur(14px) saturate(1.5)",
                WebkitBackdropFilter: "blur(14px) saturate(1.5)",
                boxShadow: "0 12px 32px rgba(228,87,46,.18), inset 0 1px 0 rgba(255,255,255,.55)",
              }}>
              <IdCard size={16} /> Claim your card →
            </button>
          </div>
        )}
      </div>
      {signedIn && !isBrand && !p?.handle && (
      <div className="mx-auto mt-8 max-w-2xl">
        {!isBrand && (
          <div id="handle-preview" className="premium-surface scroll-mt-28 rounded-[1.75rem] p-5 lg:p-6">
            <p className="text-sm font-extrabold">Preview your C-Card</p>
            <label className="mt-3 block">
              <span className="text-xs font-extrabold text-[var(--dim)]">What do you create?</span>
              <select aria-label="What do you create" value={previewCraft}
                onChange={(e) => setPreviewCraft(e.target.value)}
                className="mt-1 w-full rounded-2xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-sm font-bold outline-none">
                {CRAFT_NAMES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
              <label className="block">
                <span className="text-xs font-extrabold text-[var(--dim)]">Your name</span>
                <input id="preview-name" aria-label="Your name for card preview" value={previewName}
                  onChange={(e) => setPreviewName(e.target.value.slice(0, 40))}
                  placeholder="e.g. Divya S."
                  className="mt-1 w-full rounded-2xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-sm font-bold outline-none" />
              </label>
              <label className="block">
                <span className="text-xs font-extrabold text-[var(--dim)]">Your link — chamberofcreators.in/@</span>
                <input id="handle-input" aria-label="Claim your chamberofcreators.in handle" value={handle}
                  onChange={(e) => setHandle(e.target.value.replace(/[^a-zA-Z0-9._]/g, "").toLowerCase())}
                  placeholder="yourname"
                  className="font-mono2 mt-1 w-full rounded-2xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-sm font-bold outline-none" />
              </label>
            </div>
            <div className="relative mt-3 lg:max-w-[520px]" aria-live="polite" aria-label="Live card preview">
              <div className="ccard-tilt">
                <PhysicalCCard compact face={{
                  name: previewName.trim() || "Your Name",
                  handle: cleanHandle || "yourhandle",
                  meta: p ? `${p.craft} · ${p.category} · ${p.area || p.city} · ${p.language}` : `${previewCraft} · your city · your language`,
                  bio: p?.tagline, contactMasked: p?.phoneMasked ?? undefined,
                  chamberId: p?.chamberId ?? "CR-••••••",
                  seal: p && isIgLinked(p.settings) ? `IG @${p.settings.igHandle}` : handleTaken ? "Handle taken" : handleValid ? "Available" : "Keep 100%",
                  ...(p ? { igLinked: isIgLinked(p.settings), igHandle: p.settings.igHandle,
                    collabLabel: p.collabPref === "paid-only" ? "Paid only" : p.collabPref === "barter-only" ? "Barter only" : "Paid + Barter" } : {}),
                }} />
              </div>
            </div>
            {error && <p role="alert" className="mt-2 text-sm font-semibold" style={{ color: "var(--rose)" }}>{error}</p>}
            {p?.handle ? (
              <p className="mt-2 text-sm font-semibold" style={{ color: "var(--green)" }}>
                ✓ chamberofcreators.in/@{p.handle} is yours.
              </p>
            ) : (
              <button type="button" onClick={claim}
                className="cta-gradient mt-3 w-full rounded-full px-5 py-3.5 text-sm font-extrabold sm:w-auto">
                Claim handle free →
              </button>
            )}
          </div>
        )}
      </div>
      )}
      </div>
    </div>
  );
}


/* ---------- landing (guest) sections: 5-second clarity ---------- */
function CraftTicker() {
  const items = ["Logo for a café", "Wedding film", "Menu shoot", "Reel pack", "Mural for a store",
    "Product photos", "Jingle for a shop", "Bridal makeup", "Explainer animation", "Caption pack",
    "Event coverage", "Brand copy", "Dance reel", "Podcast cover", "Menu design", "Reel editing"];
  const row = [...items, ...items];
  return (
    <div className="craft-marquee full-bleed mt-8 md:mt-10" aria-label="Gigs creators get hired for">
      <div className="craft-marquee-track">
        {row.map((item, i) => (
          <span key={i} aria-hidden={i >= items.length}
            className="shrink-0 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-[13px] font-extrabold">
            {item} <span style={{ color: "var(--accent)" }}>•</span>
          </span>
        ))}
      </div>
    </div>
  );
}

/* Trust strip: the brands already in the pilot — demo-labelled,
   no borrowed press logos or invented claims. */

function InterestPath({ lang, data, side, onSelectSide: _onSelectSide, interestCraft, onInterestCraft,
  bizType, onBizType, needCraft, onNeedCraft, onJoinRole, onFreeTool, onPostJobPrefill,
  onOpen, onDeal, onToggleShortlist, onBriefs, onApplyBrief, onViewBrief, onToggleSave }: {
  lang: Lang; data: import("./lib").State; side: Role | null;
  onSelectSide: (r: Role) => void;
  interestCraft: string; onInterestCraft: (c: string) => void;
  bizType: string; onBizType: (b: string) => void;
  needCraft: string; onNeedCraft: (c: string) => void;
  onJoinRole: (r: Role) => void; onFreeTool: (tool: FreeToolId | null) => void;
  onPostJobPrefill: () => void;
  onOpen: (c: Creator) => void; onDeal: (c: Creator) => void;
  onToggleShortlist: (id: number) => void; onBriefs: () => void;
  onApplyBrief: (briefId: number) => void;
  onViewBrief: (b: Brief) => void;
  onToggleSave: (kind: "creator" | "brand" | "gig", refId: number) => void;
}) {
  const t = STRINGS[lang];
  const chip = (on: boolean) => on
    ? { background: "var(--accent)", color: "#fff", borderColor: "var(--accent)" }
    : { borderColor: "var(--border)", color: "var(--dim)", background: "var(--surface)" };
  if (!side) return null;
  if (side === "CR") {
    const gigs = data.briefs.filter((b) => b.craft === interestCraft);
    const shownJobs = (gigs.length ? gigs : data.briefs).slice(0, 4);
    const peers = data.creators.filter((c) => c.craft === interestCraft);
    const rates = peers.flatMap((c) => c.serviceRates).slice(0, 4);
    return (
      <section id="interest-path" data-spy="find" className="pair-host mt-12 scroll-mt-24" aria-label="Your creator path">
        <PairArtSet pair={8} top="-34px" />
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="eyebrow">{t.whatCreate}</p>
            <h2 className="mt-2 font-display text-4xl font-extrabold leading-[1.02] sm:text-5xl">
              {interestCraft} gigs
            </h2>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-1.5" role="group" aria-label={t.whatCreate}>
          {CRAFTS.map((c) => (
            <button key={c.name} type="button" aria-pressed={interestCraft === c.name}
              onClick={() => onInterestCraft(c.name)}
              className="rounded-full border px-3.5 py-2.5 text-[13px] font-extrabold" style={chip(interestCraft === c.name)}>
              {c.short}
            </button>
          ))}
        </div>
        <div className="mt-5 grid gap-3 lg:grid-cols-[1.5fr_1fr]">
          <div>
            <h3 className="font-display text-xl font-semibold">
              {gigs.length ? `Open ${interestCraft} gigs` : "Open gigs"}
            </h3>
            <div className="mt-3 grid grid-cols-2 gap-3">
              {shownJobs.map((b, i) => (
                <BriefCard key={b.id} brief={b} index={i} lang={lang} businessIgLinked={igStatusFor(b.businessName, data)?.linked} viewerCollabPref={data.profile?.role === "CR" ? data.profile.collabPref : undefined}
                  applied={data.applications.includes(b.id)} canApply
                  saved={data.savedItems.gigs.includes(b.id)}
                  onToggleSave={() => onToggleSave("gig", b.id)}
                  onView={() => onViewBrief(b)}
                  onApply={() => onApplyBrief(b.id)} />
              ))}
            </div>
            <button type="button" onClick={onBriefs}
              className="mt-3 text-sm font-extrabold underline underline-offset-4" style={{ color: "var(--accent)" }}>
              See all {data.briefs.length} gigs →
            </button>
          </div>
          <article className="premium-surface h-fit rounded-3xl p-5">
            <h3 className="font-display text-xl font-semibold">What {interestCraft} work pays</h3>
            {rates.length ? (
              <ul className="mt-3 space-y-2">
                {rates.map((r, i) => (
                  <li key={i} className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="font-semibold text-[var(--dim)]">{r.label}</span>
                    <span className="font-display text-lg font-semibold">{inr(r.price)}<span className="text-xs font-bold text-[var(--dim)]"> /{r.unit}</span></span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">
                Be first here. Set your rates.
              </p>
            )}
            <button type="button" onClick={() => onFreeTool("rate")}
              className="mt-3 w-full rounded-full border border-[var(--border)] bg-[var(--surface)] px-5 py-3 text-sm font-extrabold">
              Price my work
            </button>
            <button type="button" onClick={() => onJoinRole("CR")}
              className="cta-gradient mt-2 w-full rounded-full px-5 py-3.5 text-sm font-extrabold">
              Claim handle →
            </button>
            <p className="mt-2 text-center text-xs font-semibold text-[var(--dim)]">
              {interestCraft === "Social / Reels"
                ? "Next: link Instagram."
                : "Portfolio proof works too."}
            </p>
          </article>
        </div>
      </section>
    );
  }
  const creators = data.creators.filter((c) => c.craft === needCraft);
  const shownCreators = (creators.length ? creators : data.creators).slice(0, 4);
  const budgets = shownCreators.map((c) => lowestRate(c));
  return (
    <section id="interest-path" data-spy="find" className="pair-host mt-12 scroll-mt-24" aria-label="Your brand path">
      <PairArtSet pair={8} top="-34px" />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">{t.whatNeed}</p>
          <h2 className="mt-2 font-display text-4xl font-extrabold leading-[1.02] sm:text-5xl">
            {needCraft} for {bizType}
          </h2>
        </div>
      </div>
      <p className="mt-4 text-sm font-extrabold">Your business</p>
      <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Your business type">
        {["Café / restaurant", "Salon / spa", "Boutique / fashion", "Electronics", "Fitness",
          "Real estate", "Wedding / events", "Startup / other"].map((b) => (
          <button key={b} type="button" aria-pressed={bizType === b} onClick={() => onBizType(b)}
            className="rounded-full border px-3.5 py-2.5 text-[13px] font-extrabold" style={chip(bizType === b)}>
            {b}
          </button>
        ))}
      </div>
      <p className="mt-4 text-sm font-extrabold">What you need</p>
      <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="What you need">
        {CRAFTS.map((c) => (
          <button key={c.name} type="button" aria-pressed={needCraft === c.name}
            onClick={() => onNeedCraft(c.name)}
            className="rounded-full border px-3.5 py-2.5 text-[13px] font-extrabold" style={chip(needCraft === c.name)}>
            {c.short}
          </button>
        ))}
      </div>
      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {shownCreators.map((c, i) => (
          <CreatorCard key={c.id} creator={c} index={i} lang={lang}
            saved={data.savedItems.creators.includes(c.id) || data.shortlist.includes(c.id)}
            onToggleShortlist={() => onToggleShortlist(c.id)}
            onOpen={() => onOpen(c)} onDeal={() => onDeal(c)} />
        ))}
      </div>
      <div className="premium-surface mt-4 flex flex-wrap items-center gap-3 rounded-3xl p-5">
        <div className="min-w-0 flex-1">
          <p className="font-display text-xl font-semibold">
            Budget: {inr(Math.min(...budgets))}–{inr(Math.max(...budgets))}
          </p>
          <p className="mt-0.5 text-sm font-semibold text-[var(--dim)]">
            Bengaluru rates. 0% commission.
          </p>
        </div>
        <button type="button" onClick={() => onFreeTool("briefgen")}
          className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-5 py-3 text-sm font-extrabold">
          Write brief free
        </button>
        <button type="button" onClick={onPostJobPrefill}
          className="cta-gradient rounded-full px-6 py-3.5 text-sm font-extrabold">
          Post gig free →
        </button>
      </div>
    </section>
  );
}


function ProofSection({ data, lang, onOpen, onDeal, onToggleShortlist, onBriefs, onApply, onViewBrief, canApply, onToggleSave }: {
  data: import("./lib").State; lang: Lang;
  onOpen: (c: Creator) => void; onDeal: (c: Creator) => void;
  onToggleShortlist: (id: number) => void; onBriefs: () => void;
  onApply: (briefId: number) => void; onViewBrief: (b: Brief) => void; canApply: boolean;
  onToggleSave: (kind: "creator" | "brand" | "gig", refId: number) => void;
}) {
  const picks = ["Design", "Photography", "Editing", "Social / Reels"]
    .map((craft) => data.creators.find((c) => c.craft === craft))
    .filter((c) => c !== undefined);
  const gigs = data.briefs.filter((b) => b.craft && b.craft !== "Social / Reels").slice(0, 4);
  return (
    <section data-spy="find" className="dark-panel full-bleed full-bleed-pad mt-16 rounded-[2rem] px-5 py-9 sm:rounded-[2.75rem] sm:px-8 sm:py-12 lg:py-16" aria-label="Creators and open gigs">
      <PairArtSet pair={2} top="20px" right="max(1rem, 2.5vw)" />
      <div className="page-inner">
      <p className="eyebrow">Every craft</p>
      <h2 className="mt-2 font-display text-4xl font-extrabold leading-[1.02] sm:text-5xl">Good creators, <span className="serif-accent grad-text">close to home</span></h2>
      <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[var(--dim)]">
        Bengaluru demo. Proof and prices upfront. Organic Score: verified reach + engagement + completed work (0–100).
      </p>
      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {picks.map((c, i) => (
          <CreatorCard key={c.id} creator={c} index={i} lang={lang}
            saved={data.savedItems.creators.includes(c.id) || data.shortlist.includes(c.id)}
            onToggleShortlist={() => onToggleShortlist(c.id)}
            onOpen={() => onOpen(c)} onDeal={() => onDeal(c)} />
        ))}
      </div>
      <div className="mt-8 flex flex-wrap items-end justify-between gap-2">
        <h3 className="font-display text-2xl font-semibold">Gigs looking for a hero</h3>
        <button type="button" onClick={onBriefs}
          className="text-sm font-extrabold underline underline-offset-4" style={{ color: "var(--accent)" }}>
          See all {data.briefs.length} gigs →
        </button>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {gigs.map((b, i) => (
          <BriefCard key={b.id} brief={b} index={i} lang={lang} businessIgLinked={igStatusFor(b.businessName, data)?.linked} viewerCollabPref={data.profile?.role === "CR" ? data.profile.collabPref : undefined}
            applied={data.applications.includes(b.id)} canApply={canApply}
            saved={data.savedItems.gigs.includes(b.id)}
            onToggleSave={() => onToggleSave("gig", b.id)}
            onView={() => onViewBrief(b)}
            onApply={() => onApply(b.id)} />
        ))}
      </div>
      <div className="phone-secondary mt-6 grid grid-cols-2 gap-3 text-center lg:grid-cols-4">
        {([
          [data.creators.filter((c) => c.isDemo).length, "demo creators"],
          [data.businesses.filter((b) => b.isDemo).length, "demo brands"],
          [data.briefs.filter((b) => b.isDemo).length, "demo gigs"],
          [null, "commission on UPI"],
        ] as [number | null, string][]).map(([n, label]) => (
          <div key={label} className="premium-surface rounded-3xl px-3 py-4">
            <p className="font-display text-4xl font-extrabold sm:text-5xl">
              {n === null ? <span className="grad-text">0%</span> : <AnimatedNumber value={n} />}
            </p>
            <p className="mt-0.5 text-xs font-extrabold uppercase tracking-wide text-[var(--dim)]">{label}</p>
          </div>
        ))}
      </div>
      </div>
    </section>
  );
}

function FinalCta({ lang, onJoinRole, onFreeTool }: {
  lang: Lang; onJoinRole: (r: Role) => void; onFreeTool: (tool: FreeToolId | null) => void;
}) {
  const t = STRINGS[lang];
  return (
    <section className="dark-panel full-bleed full-bleed-pad mt-16 px-5 py-12 text-center sm:px-10 sm:py-16 lg:py-24" aria-label="Join Chamber">
      <PairArtSet pair={3} layout="wings" top="16%" />
      <div className="relative z-[2]">
        <h2 className="mx-auto max-w-5xl font-display text-4xl font-extrabold leading-[1.02] sm:text-6xl lg:text-7xl">
          Your next client is closer than your chai stall.
        </h2>
        <p className="mx-auto mt-2 max-w-lg text-sm font-semibold leading-relaxed opacity-90">
          {t.trustLine}.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2.5">
          <button type="button" onClick={() => onJoinRole("CR")}
            className="cta-gradient rounded-full px-6 py-3.5 text-sm font-extrabold">{t.ctaCreator} →</button>
          <button type="button" onClick={() => onJoinRole("BR")}
            className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-6 py-3.5 text-sm font-extrabold text-[var(--text)]">{t.ctaBrand}</button>
          <button type="button" onClick={() => onFreeTool(null)}
            className="rounded-full border border-[var(--border)] px-6 py-3.5 text-sm font-extrabold text-[var(--text)]">{t.tryFreeTools}</button>
        </div>
      </div>
    </section>
  );
}


/* Back-to-top: small round icon button after a short scroll — bottom-right
   above the mobile bottom nav (bottom-left on desktop, clear of Chamber
   AI). Quiet surface style so it never competes with page CTAs or covers
   Save buttons. A sentinel at the top drives visibility. */
function BackToTop() {
  const [showTop, setShowTop] = useState(false);
  const sentinel = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const check = () => setShowTop(el.getBoundingClientRect().bottom < 0);
    const io = new IntersectionObserver(check, { threshold: 0 });
    io.observe(el);
    const timer = window.setInterval(check, 250);
    check();
    return () => { io.disconnect(); window.clearInterval(timer); };
  }, []);
  const goTop = () => {
    sentinel.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    window.scrollTo({ top: 0, behavior: "smooth" });
    document.querySelectorAll<HTMLElement>("*").forEach((el) => {
      if (el.scrollTop > 0) el.scrollTo({ top: 0, behavior: "smooth" });
    });
  };
  return (
    <>
      <span ref={sentinel} aria-hidden="true"
        className="pointer-events-none absolute left-0 top-0 h-[321px] w-px" />
      {showTop && (
        <button type="button" aria-label="Back to top" title="Back to top"
          onClick={goTop}
          style={{ background: "var(--surface)", color: "var(--accent)" }}
          className="pop fixed right-4 z-40 flex h-11 w-11 items-center justify-center rounded-full border border-[var(--border)] shadow-lg bottom-safe-offset-24 md:bottom-6 md:left-6 md:right-auto">
          <ArrowUp size={19} strokeWidth={2.6} />
        </button>
      )}
    </>
  );
}

/* Visitor Query — Home only, for people not signed in. Logged-in
   members give feedback inside Profile → Help & support instead. */
function QueryForm({ onNotice }: { onNotice: (msg: string) => void }) {
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [role, setRole] = useState<Role>("CR");
  const [question, setQuestion] = useState("");
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const submit = useMutation({
    mutationFn: () => api.submitQuery({
      name: name.trim(), contact: contact.trim(), role, question: question.trim(),
    }),
    onSuccess: () => {
      setSent(true); setQuestion("");
      onNotice("Query sent. We'll reply on your email/phone.");
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Couldn't send. Try again."),
  });
  const inputCls = "w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-sm text-[var(--text)]";
  if (sent) {
    return (
      <p role="status" className="rounded-3xl px-5 py-4 text-sm font-extrabold"
        style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
        ✓ Query sent. We&rsquo;ll reply on your email/phone.
        <button type="button" onClick={() => setSent(false)}
          className="ml-3 underline underline-offset-4">Ask another</button>
      </p>
    );
  }
  const send = () => {
    if (!name.trim()) { setError("Enter your name."); return; }
    const c = contact.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c) && c.replace(/\D/g, "").length < 10) {
      setError("Enter a valid email or 10-digit phone."); return;
    }
    if (question.trim().length < 3) { setError("Write your question."); return; }
    setError("");
    submit.mutate();
  };
  return (
    <form onSubmit={(e) => { e.preventDefault(); send(); }} aria-label="Ask a query">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-sm font-extrabold">Your name</span>
          <input {...FIELDS.submitQuery.name} value={name} autoComplete="name"
            onChange={(e) => { setName(e.target.value); setError(""); }}
            placeholder="e.g. Priya Sharma" aria-label="Your name" className={inputCls} />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-extrabold">Email or phone</span>
          <input {...FIELDS.submitQuery.contact} value={contact} autoComplete="email"
            onChange={(e) => { setContact(e.target.value); setError(""); }}
            placeholder="you@email.com or 98765 43210" aria-label="Email or phone" className={inputCls} />
        </label>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label="I am a creator or a brand">
        <span className="text-sm font-extrabold">I am a</span>
        {(["CR", "BR"] as Role[]).map((r) => (
          <button key={r} type="button" aria-pressed={role === r} onClick={() => setRole(r)}
            className={`rounded-full px-4 py-2.5 text-sm font-extrabold ${role === r ? "" : "border border-[var(--border)] bg-[var(--surface)]"}`}
            style={role === r ? { background: "var(--accent)", color: "#fff" } : { color: "var(--dim)" }}>
            {r === "CR" ? "Creator" : "Brand"}
          </button>
        ))}
      </div>
      <label className="mt-3 block">
        <span className="mb-1.5 block text-sm font-extrabold">Your question</span>
        <textarea {...FIELDS.submitQuery.question} value={question} rows={3}
          onChange={(e) => { setQuestion(e.target.value); setError(""); }}
          placeholder="Ask anything — joining, pricing, gigs, payments…"
          aria-label="Your question"
          className={`${inputCls} leading-relaxed`} />
      </label>
      {error && <p role="alert" className="mt-2 text-sm font-semibold" style={{ color: "var(--rose)" }}>{error}</p>}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="submit" disabled={submit.isPending}
          className="cta-gradient rounded-full px-6 py-3.5 text-sm font-extrabold disabled:opacity-60">
          {submit.isPending ? "Sending…" : "Submit query →"}
        </button>
        <span className="text-xs font-semibold text-[var(--dim)]">No account needed. We reply on your email/phone.</span>
      </div>
    </form>
  );
}

function SiteFooter({ onNavigate, onStudio, onPricing, onAbout, onHow, onTrust, onNotice, dark, onToggleDark, showExtras = true, showQuery = false, signedIn = false, onFeedback }: {
  dark: boolean; onToggleDark: () => void; showExtras?: boolean; showQuery?: boolean; signedIn?: boolean; onFeedback?: () => void;
  onNavigate: (v: View) => void; onStudio: (t: StudioTab) => void;
  onPricing: (s: "plans" | "myplan") => void;
  onAbout: () => void; onHow: () => void; onTrust: () => void;
  onNotice: (msg: string) => void;
}) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [joined, setJoined] = useState(false);
  const [legal, setLegal] = useState<LegalDoc | null>(null);
  const join = async () => {
    const value = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      setError("Enter a valid email for the Chamber Digest.");
      return;
    }
    setError("");
    try {
      const r = await api.joinDigest({ email: value });
      setJoined(true);
      onNotice(r.already ? "You're already on the Chamber Digest list." : "Welcome to the Chamber Digest — weekly briefs & rate benchmarks.");
    } catch {
      setError("Couldn't join the digest. Try again.");
    }
  };
  /* One type scale for the whole footer (see .site-footer in theme.css):
     11px heads, 13.5px links, 13px tagline, 12px bottom line — all Sora. */
  const linkCls = "footer-link block text-left";
  const headCls = "footer-head";
  /* One link, one place: Company / Product / Legal / Help, no repeats. */
  return (
    <>
      {/* Query — Home only, visitors only (not signed in), right before
          the footer. Members use Profile → Help for feedback. */}
      {showQuery && (
      <section id="ask-query" aria-label="Ask a query"
        className="mx-auto w-full max-w-[1920px] scroll-mt-28 px-4 pb-8 pt-10 sm:px-6 md:px-[clamp(24px,3.5vw,64px)] lg:pb-10 lg:pt-12">
        <div className="grid items-start gap-5 lg:grid-cols-[0.8fr_1.2fr] lg:gap-12">
          <div>
            <p className="eyebrow">Query</p>
            <p className="mt-2 font-display text-2xl font-extrabold sm:text-3xl">Have a question?</p>
            <p className="mt-1 max-w-xl text-sm font-semibold leading-relaxed text-[var(--dim)]">
              Ask before you join. We reply on your email or phone.
            </p>
          </div>
          <div className="w-full">
            <QueryForm onNotice={onNotice} />
          </div>
        </div>
      </section>
      )}
    <footer className="site-footer w-full px-4 pb-36 pt-0 sm:px-6 md:px-0 md:pb-0">
      <div className="dark-panel full-bleed-pad rounded-[1.75rem] px-5 py-6 sm:rounded-[2rem] sm:px-7 md:rounded-none lg:py-9">
      <div className="page-inner">
      <div className="grid grid-cols-2 gap-x-5 gap-y-6 md:grid-cols-4 lg:grid-cols-[1.6fr_0.7fr_0.7fr_0.85fr_0.7fr] lg:gap-x-8">
        <div className="col-span-2 md:col-span-4 lg:col-span-1">
          <p className="flex items-center gap-2">
            <span aria-hidden className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] font-display text-sm font-bold"
              style={{ background: "var(--grad)", color: "#fff" }}>C</span>
            <span className="footer-brand">Chamber of Creators</span>
          </p>
          <p className="footer-tagline mt-2 max-w-xs">
            Every creator. Every brand. One chamber, zero middlemen.
          </p>
          <a href="mailto:hello@chamberofcreators.in" className="footer-link footer-email mt-1.5 inline-block">hello@chamberofcreators.in</a>
          {showExtras && !signedIn && (
          <div className="mt-4 max-w-sm">
            <p className={headCls}>Chamber Digest</p>
            <p className="footer-tagline mt-1">Weekly gigs and rates. Short, useful, no spam.</p>
            {joined ? (
              <p role="status" className="footer-tagline mt-2.5 rounded-xl px-3.5 py-2.5 font-bold"
                style={{ background: "var(--green-soft)", color: "var(--green)" }}>
                ✓ You’re in.
              </p>
            ) : (
              <form className="mt-1.5 flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); void join(); }}>
                <label className="min-w-0 flex-1">
                  <span className="sr-only">Email for Chamber Digest</span>
                  <input {...FIELDS.joinDigest.email} aria-label="Email for Chamber Digest" value={email}
                    onChange={(e) => setEmail(e.target.value)} placeholder="you@studio.in"
                    className="footer-input w-full border-b border-[var(--border)] bg-transparent px-1 py-2 outline-none" />
                </label>
                <button type="submit" className="footer-join shrink-0 rounded-full px-3.5 py-2"
                  style={{ background: "var(--text)", color: "var(--bg)" }}>Join</button>
              </form>
            )}
            {error && <p role="alert" className="footer-tagline mt-1.5 font-semibold" style={{ color: "var(--rose)" }}>{error}</p>}
          </div>
          )}
        </div>
        <nav aria-label="Company">
          <p className={headCls}>Company</p>
          <div className="mt-1.5">
            <button type="button" className={linkCls} onClick={onAbout}>About Us</button>
            <button type="button" className={linkCls} onClick={onHow}>How it works</button>
            <button type="button" className={linkCls} onClick={() => onNavigate("community")}>Community</button>
            <button type="button" className={linkCls} onClick={() => onPricing("plans")}>Pricing</button>
          </div>
        </nav>
        <nav aria-label="Product">
          <p className={headCls}>Product</p>
          <div className="mt-1.5">
            <button type="button" className={linkCls} onClick={() => onNavigate("find")}>Find</button>
            <button type="button" className={linkCls} onClick={() => onNavigate("briefs")}>Gigs</button>
            <button type="button" className={linkCls} onClick={() => onStudio("free")}>Free tools</button>
            <button type="button" className={linkCls} onClick={() => onStudio("brandkit")}>Brand Kit</button>
            <button type="button" className={linkCls} onClick={() => onStudio("ccard")}>My C-Card</button>
            <button type="button" className={linkCls} onClick={() => onNavigate("deals")}>Deals</button>
          </div>
        </nav>
        <nav aria-label="Legal">
          <p className={headCls}>Legal</p>
          <div className="mt-1.5">
            <button type="button" className={linkCls} onClick={() => setLegal("privacy")}>Privacy Policy</button>
            <button type="button" className={linkCls} onClick={() => setLegal("terms")}>Terms of Service</button>
            <button type="button" className={linkCls} onClick={() => setLegal("guidelines")}>Community Guidelines</button>
          </div>
        </nav>
        <nav aria-label="Help">
          <p className={headCls}>Help</p>
          <div className="mt-1.5">
            <button type="button" className={linkCls} onClick={onTrust}>Safety &amp; trust</button>
            <button type="button" className={linkCls} onClick={() => onFeedback?.()}>{signedIn ? "Feedback" : "Ask a query"}</button>
            <button type="button" className={linkCls} onClick={onToggleDark} aria-pressed={dark}
              aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}>
              {dark ? <Sun size={14} className="mr-1.5 inline" aria-hidden /> : <Moon size={14} className="mr-1.5 inline" aria-hidden />}
              {dark ? "Light mode" : "Dark mode"}
            </button>
          </div>
        </nav>
      </div>
      <div className="footer-bottom mt-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-[var(--border)] pt-3.5">
        <p>© 2026 Chamber of Creators</p>
        <a href="https://chamberofcreators.in" target="_blank" rel="noreferrer">chamberofcreators.in</a>
      </div>
      </div>
      </div>
      {legal && <LegalSheet doc={legal} onClose={() => setLegal(null)} />}
    </footer>
    </>
  );
}

function MenuDrawer({ view, spyKey, role, signedIn, planName, profileName, chamberId, handle, hasPending, postCount, onSwitchAccount, dark, onToggleDark, onClose, onNavigate, onStudio, onPricing, onAuth, onAbout, onGigs, onHow, onTrust }: {
  dark: boolean; onToggleDark: () => void;
  view: View; spyKey: string;
  role: Role; signedIn: boolean; planName: string;
  profileName: string; chamberId: string; handle: string | null; hasPending?: boolean;
  postCount: number;
  onSwitchAccount: (r: Role) => void;
  onClose: () => void; onNavigate: (v: View) => void; onStudio: (t: StudioTab) => void;
  onPricing: (s: "plans" | "myplan") => void;
  onAuth: (m: "login" | "signup") => void; onAbout: () => void;
  onGigs: () => void; onHow: () => void; onTrust: () => void;
}) {
  const row = "flex w-full items-center gap-3 rounded-2xl px-3.5 py-3 text-left text-sm font-bold row-press";
  const active = (key: string) => view === "home" ? spyKey === key
    : key === view || (key === "tools" && view === "studio");
  useScrollLock();
  const rowCls = (key: string) => active(key) ? `${row} drawer-active` : row;
  const badge = (n: number) => n > 0 ? (
    <span className="ml-auto rounded-full px-2 py-0.5 text-xs font-extrabold"
      style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>{n}</span>
  ) : null;
  return (
    <div className="backdrop-enter fixed inset-0 z-50 bg-[#111111]/60 backdrop-blur-md" role="dialog" aria-modal="true" aria-label="Menu">
      <button type="button" aria-label="Close menu" onClick={onClose} className="absolute inset-0 h-full w-full cursor-default" />
      <aside className="drawer-enter absolute right-0 top-0 flex h-full w-full max-w-sm flex-col overflow-y-auto bg-[var(--bg)] shadow-2xl">
        <div className="flex items-center gap-2 border-b border-[var(--border)] px-5 py-4 pt-safe">
          {signedIn && profileName
            ? (
              <span className="relative inline-flex shrink-0">
                <ProfileDP name={profileName} kind={role === "BR" ? "brand" : "person"} size={40} ring />
                {hasPending && (
                  <span aria-hidden className="absolute right-0 top-0 h-2.5 w-2.5 rounded-full border-2 border-[var(--surface)]"
                    style={{ background: "#dc2626" }} />
                )}
              </span>
            )
            : <span aria-hidden className="flex h-9 w-9 items-center justify-center rounded-[10px] font-display text-lg font-bold"
                style={{ background: "var(--text)", color: "var(--bg)" }}>C</span>}
          <div className="min-w-0">
            <p className="font-display font-semibold leading-tight">Chamber of Creators</p>
            <p className="truncate text-xs font-semibold text-[var(--dim)]">
              {signedIn
                ? `${profileName} · ${handle ? `chamberofcreators.in/@${handle}` : chamberId} · ${planName}`
                : "Free Creator Pack · keep 100%"}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close"
            className="ml-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--surface2)]">
            <X size={18} />
          </button>
        </div>
        <nav className="px-2 pb-2 pt-2" aria-label="Menu">
          <button type="button" className={rowCls("home")} onClick={() => onNavigate("home")}><Home size={18} /> Home</button>
          <button type="button" className={rowCls("find")} onClick={() => onNavigate("find")}>
            <Compass size={18} /> Find
          </button>
          <button type="button" className={rowCls("gigs")} onClick={onGigs}>
            <Handshake size={18} /> Gigs
          </button>
          <button type="button" className={rowCls("tools")} onClick={() => onStudio("free")}>
            <Sparkles size={18} /> Free Tools
            <span className="ml-auto rounded-full px-2 py-0.5 text-xs font-extrabold"
              style={{ background: "var(--green-soft)", color: "var(--green)" }}>Free</span>
          </button>
          <button type="button" className={rowCls("pricing")} onClick={() => onPricing("plans")}>
            <Crown size={18} /> Pricing
          </button>
          <button type="button" className={rowCls("community")} onClick={() => onNavigate("community")}>
            <LayoutGrid size={18} /> Community {badge(postCount)}
          </button>
          <button type="button" className={rowCls("profile")} onClick={() => onNavigate("profile")}>
            <UserRound size={18} /> {signedIn ? "My Profile" : "Profile"}
            {hasPending && <span aria-hidden className="ml-auto h-2.5 w-2.5 rounded-full" style={{ background: "#dc2626" }} />}
          </button>
          {signedIn && (
            <button type="button" className={rowCls("deals")} onClick={() => onNavigate("deals")}>
              <Handshake size={18} /> My Deals
            </button>
          )}
          <button type="button" className={rowCls("about")} onClick={onAbout}>
            <BadgeCheck size={18} /> About Us
          </button>
          <button type="button" className={row} onClick={onHow}>
            <LifeBuoy size={18} /> How it works
          </button>
          <button type="button" className={row} onClick={() => { onClose(); onTrust(); }}>
            <ShieldCheck size={18} /> Safety &amp; trust
          </button>
        </nav>
        {!signedIn && (
          <div className="mt-auto grid grid-cols-2 gap-2 px-5 pb-4 pt-2">
            <button type="button" onClick={() => { onClose(); onAuth("login"); }}
              className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-sm font-extrabold">
              Login
            </button>
            <button type="button" onClick={() => { onClose(); onAuth("signup"); }}
              className="cta-gradient rounded-full px-4 py-3 text-sm font-extrabold">
              Sign up free
            </button>
          </div>
        )}
        {/* Sidebar bottom — tiny, minimal: small round Creator/Brand
            pill + animated sun/moon icon switch. No big blocks. */}
        <div className="drawer-toggles flex items-center justify-between gap-3 border-t border-[var(--border)] px-5 pb-[92px] pt-3.5 md:pb-4">
          <div className="relative flex h-7 w-[138px] shrink-0 rounded-full border border-[var(--border)] bg-[var(--surface2)] p-[2px]"
            role="group" aria-label="Switch account — creator or brand">
            <span aria-hidden className="absolute bottom-[2px] left-[2px] top-[2px] w-[calc(50%-2px)] rounded-full shadow-sm transition-transform duration-300 ease-out"
              style={{ background: "var(--surface)", transform: role === "BR" ? "translateX(100%)" : "translateX(0)" }} />
            {(["CR", "BR"] as Role[]).map((r) => (
              <button key={r} type="button" onClick={() => onSwitchAccount(r)} aria-pressed={role === r}
                className="relative z-10 h-full flex-1 rounded-full text-[11px] font-bold leading-none transition-colors duration-300"
                style={{ color: role === r ? "var(--text)" : "var(--dim)" }}>
                {r === "CR" ? "Creator" : "Brand"}
              </button>
            ))}
          </div>
          <button type="button" role="switch" aria-checked={dark}
            aria-label={dark ? "Dark mode on — switch to light mode" : "Light mode on — switch to dark mode"}
            title={dark ? "Switch to light mode" : "Switch to dark mode"}
            onClick={onToggleDark}
            className="relative h-7 w-[52px] shrink-0 rounded-full border border-[var(--border)] transition-colors duration-300"
            style={{ background: dark ? "var(--surface2)" : "var(--surface)" }}>
            <span aria-hidden
              className="absolute top-1/2 flex h-[22px] w-[22px] items-center justify-center rounded-full shadow-sm transition-all duration-300 ease-out"
              style={{
                left: dark ? 26 : 2,
                background: "var(--surface)",
                border: "1px solid var(--border)",
                color: "var(--text)",
                transform: `translateY(-50%) rotate(${dark ? 360 : 0}deg)`,
              }}>
              {dark
                ? <Moon size={13} aria-hidden />
                : <Sun size={13} aria-hidden />}
            </span>
          </button>
        </div>
      </aside>
    </div>
  );
}

/* Signed-in home start: no sign-up content — tools first, then the
   role's core action. Creator: try tools / find gigs / complete
   C-Card. Brand: try tools / post a gig / find creators. */
function MemberStart({ role, data, isPro, onFreeTool, onBriefs, onPostBrief, onBrandFind, onStudio, onPricing, onDeals, onBarterAccept, onBarterSkip, barterBusy, onOpenProfile }: {
  role: Role; data: import("./lib").State; isPro: boolean;
  onFreeTool: (tool: FreeToolId | null) => void;
  onBriefs: () => void; onPostBrief: () => void; onBrandFind: () => void;
  onStudio: (t: StudioTab) => void; onPricing: () => void; onDeals: () => void;
  onBarterAccept: (id: number) => void; onBarterSkip: (id: number) => void;
  barterBusy: boolean; onOpenProfile: () => void;
}) {
  const p = data.profile;
  const isBrand = role === "BR";
  const craft = p?.craft ?? "Social / Reels";
  const matching = data.briefs.filter((b) => b.craft === craft);
  const matchingReal = matching.filter((b) => !b.isDemo).length;
  const matchingGigs = matchingReal || matching.length;
  const matchingDemo = matchingReal === 0 && matching.length > 0;
  const allRealGigs = data.briefs.filter((b) => !b.isDemo).length;
  const availableReal = data.creators.filter((c) => c.available && !c.isDemo).length;
  const availableCreators = availableReal || data.creators.filter((c) => c.available).length;
  const creatorsDemo = availableReal === 0;
  const cardMissing = p
    ? profileChecklist(p, isPro).filter((x) => !x.optional && x.group !== "account" && x.group !== "brandkit")
    : [];
  const tools: { id: FreeToolId; label: string }[] = isBrand
    ? [
        { id: "briefgen", label: "Brief Generator" },
        { id: "budget", label: "Budget Calculator" },
        { id: "poster", label: "Poster & Menu Maker" },
      ]
    : [
        { id: "rate", label: "Rate Calculator" },
        { id: "invoice", label: "Invoice Generator" },
        { id: "pitch", label: "Pitch Generator" },
      ];
  const cardCls = "card-lift premium-surface flex h-full flex-col rounded-[1.75rem] p-5 lg:p-6";
  const iconCls = "flex h-12 w-12 items-center justify-center rounded-2xl text-white shadow-[var(--elev-1)]";
  const ctaCls = "cta-gradient mt-auto inline-flex min-h-11 items-center self-start rounded-full px-5 py-3 text-sm font-extrabold";
  return (
    <section id="member-start" data-spy="tools" className="mt-10 scroll-mt-28 lg:mt-14" aria-label="Start here">
      <p className="eyebrow">Start here · {isBrand ? "Brand" : "Creator"}</p>
      <h2 className="mt-1 font-display text-4xl font-extrabold leading-[1.02] sm:text-5xl">
        {isBrand
          ? <>Use Chamber for <span className="serif-accent grad-text">{p?.category ?? "your brand"}</span></>
          : <>Use Chamber like a <span className="serif-accent grad-text">{craft}</span> creator</>}
      </h2>
      <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[var(--dim)]">
        {isBrand
          ? "Tools first. Then post, shortlist, deal — direct."
          : "Tools first. Then gigs, deals, UPI — keep 100%."}
      </p>
      <div className="mt-6 grid gap-3 md:grid-cols-3">
        <article className={cardCls}>
          <span className={iconCls} style={{ background: "var(--grad)" }}><Sparkles size={21} /></span>
          <h3 className="mt-3 font-display text-[22px] font-extrabold">1 · Try tools</h3>
          <p className="mt-1.5 text-sm leading-relaxed text-[var(--dim)]">
            {isBrand
              ? "Brief, budget, poster — ready before your first gig."
              : "Price it, pitch it, invoice it — for any client."}
          </p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {tools.map((tool) => (
              <button key={tool.id} type="button" onClick={() => onFreeTool(tool.id)}
                aria-label={`Try tool: ${tool.label}`}
                className="inline-flex min-h-11 items-center rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-[13px] font-extrabold">
                {tool.label}
              </button>
            ))}
          </div>
          <span aria-hidden className="min-h-4 flex-1" />
          <button type="button" onClick={() => onFreeTool(null)} className={`${ctaCls} mt-4`}>
            Open all tools →
          </button>
        </article>
        {isBrand ? (
          <>
            <article className={cardCls}>
              <span className={iconCls} style={{ background: "var(--grad)" }}><Plus size={21} /></span>
              <h3 className="mt-3 font-display text-[22px] font-extrabold">2 · Post a gig</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--dim)]">
                Budget, deadline, craft needed. Creators apply free.
              </p>
              <span aria-hidden className="min-h-4 flex-1" />
              <button type="button" onClick={onPostBrief} className={`${ctaCls} mt-4`}>
                Post a gig →
              </button>
            </article>
            <article className={cardCls}>
              <span className={iconCls} style={{ background: "var(--grad)" }}><Search size={21} /></span>
              <h3 className="mt-3 font-display text-[22px] font-extrabold">3 · Find creators</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--dim)]">
                {availableCreators} {creatorsDemo ? "demo creators" : "creators"} available. Proof upfront.
              </p>
              <span aria-hidden className="min-h-4 flex-1" />
              <button type="button" onClick={onBrandFind} className={`${ctaCls} mt-4`}>
                Find creators →
              </button>
            </article>
          </>
        ) : (
          <>
            <article className={cardCls}>
              <span className={iconCls} style={{ background: "var(--grad)" }}><Compass size={21} /></span>
              <h3 className="mt-3 font-display text-[22px] font-extrabold">2 · Find gigs</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--dim)]">
                {matchingGigs
                  ? `${matchingGigs} ${matchingDemo ? "demo " : ""}${craft} gig${matchingGigs === 1 ? "" : "s"} open. Applying is free.`
                  : `${allRealGigs || data.briefs.length} ${allRealGigs ? "" : "demo "}gigs open. Applying is free.`}
              </p>
              <span aria-hidden className="min-h-4 flex-1" />
              <button type="button" onClick={onBriefs} className={`${ctaCls} mt-4`}>
                Find gigs →
              </button>
            </article>
            <article className={cardCls}>
              <span className={iconCls} style={{ background: "var(--grad)" }}><IdCard size={21} /></span>
              <h3 className="mt-3 font-display text-[22px] font-extrabold">3 · Complete C-Card</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--dim)]">
                {cardMissing.length
                  ? `Next: ${cardMissing[0]?.label}. Complete cards get replies.`
                  : "C-Card ready. Share it anywhere."}
              </p>
              <span aria-hidden className="min-h-4 flex-1" />
              <button type="button" onClick={() => onStudio("ccard")} className={`${ctaCls} mt-4`}>
                {cardMissing.length ? "Complete C-Card →" : "My C-Card →"}
              </button>
            </article>
          </>
        )}
      </div>
      <BarterMatchCard data={data} isBrand={isBrand} busy={barterBusy}
        onAccept={onBarterAccept} onSkip={onBarterSkip}
        onPricing={onPricing} onDeals={onDeals} onOpenProfile={onOpenProfile} />
    </section>
  );
}

/* Monthly Barter Match — paid perk, both sides. Best suggestion by
   preference + Organic Score + activity. Accept creates the barter
   deal (both must accept before contact unlocks) and earns the
   Barter Trusted badge + ranking boost. Skip shows the next best. */
function BarterMatchCard({ data, isBrand, busy, onAccept, onSkip, onPricing, onDeals, onOpenProfile }: {
  data: import("./lib").State; isBrand: boolean; busy: boolean;
  onAccept: (id: number) => void; onSkip: (id: number) => void;
  onPricing: () => void; onDeals: () => void; onOpenProfile: () => void;
}) {
  const bm = data.barterMatch;
  const s = bm.suggestion;
  const chip = "inline-flex items-center rounded-full px-2.5 py-1 text-xs font-extrabold";
  return (
    <article className="premium-surface mt-3 rounded-[1.75rem] p-5 lg:p-6"
      aria-label="Monthly Barter Match">
      <div className="flex flex-wrap items-start gap-3">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white shadow-[var(--elev-1)]"
          style={{ background: "var(--grad)" }}>
          <Handshake size={21} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-[22px] font-extrabold leading-tight">
            Monthly Barter Match
            <span className="ml-2 align-middle text-sm font-extrabold" style={{ color: "var(--accent)" }}>
              {bm.monthLabel}
            </span>
          </h3>
          <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
            {bm.status === "free"
              ? `Paid members get 1 best-fit barter ${isBrand ? "creator" : "brand"} every month — Pro gets 2, priority. Accept matches, earn trust, get better deals. ₹0 cash.`
              : bm.status === "paid-only"
                ? "You're set to Paid only. Switch to Paid + Barter to unlock this month's match."
                : bm.status === "accepted"
                  ? `Used — waiting for ${bm.accepted?.name ?? "your match"} to accept. Contact unlocks when both accept. No-show? Open a dispute from the deal. Review after completion builds your trust. New match${bm.limit === 2 ? "es" : ""} next month.`
                  : bm.status === "none"
                    ? "No more matches this month. A fresh match unlocks next month."
                    : `${bm.remaining} of ${bm.limit} left${bm.priority ? " · priority matching" : ""}${bm.carryPriority ? " · carried priority from last month" : ""}. Best match by preference, Organic Score + activity. Expires ${bm.monthLabel} end — unused priority carries to next month.`}
          </p>
          {bm.trustBadge && (
            <p className="mt-2 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-extrabold"
              style={{ background: "var(--green-soft)", color: "var(--green)" }}>
              <BadgeCheck size={14} aria-hidden /> Barter Trusted · ranking boost on
            </p>
          )}
        </div>
      </div>

      {bm.status === "ready" && s && (
        <div className="mt-4 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="flex flex-wrap items-center gap-3">
            {s.kind === "creator"
              ? <PersonAvatar name={s.name} size={52} />
              : <BrandLogo name={s.name} category={s.category} size={52} />}
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2 font-display text-lg font-extrabold leading-tight">
                {s.name}
                {s.isDemo && <DemoChip />}
                {(bm.priority || bm.carryPriority) && (
                  <span className={chip} style={{ background: "var(--gold-soft)", color: "var(--gold)" }}>
                    {bm.carryPriority && !bm.priority ? "Carried priority" : "Priority match"}
                  </span>
                )}
              </p>
              <p className="text-[13px] font-semibold text-[var(--dim)]">
                {[s.craft, s.category, s.area, s.city, s.language].filter(Boolean).join(" · ")}
              </p>
            </div>
            <div className="flex shrink-0 gap-2 text-center">
              <span className="rounded-2xl bg-[var(--surface2)] px-3 py-2">
                <span className="block font-display text-lg font-extrabold leading-none">{s.organicScore}</span>
                <span className="text-[11px] font-bold text-[var(--dim)]">Organic Score</span>
              </span>
              <span className="rounded-2xl bg-[var(--surface2)] px-3 py-2">
                <span className="block font-display text-lg font-extrabold leading-none">{s.activityScore}</span>
                <span className="text-[11px] font-bold text-[var(--dim)]">Activity</span>
              </span>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5" aria-label="Why this match">
            {s.reasons.map((r) => (
              <span key={r} className={chip}
                style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>{r}</span>
            ))}
          </div>
          <p className="mt-3 text-[13px] font-semibold text-[var(--dim)]">
            Accept and the barter deal is created. Both sides accept → contact unlocks.
            Members who accept get better deals next — Barter Trusted badge + ranking boost included.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={() => onAccept(s.id)}
              aria-label={`Accept barter match with ${s.name}`}
              className="cta-gradient inline-flex min-h-11 items-center rounded-full px-6 py-3 text-sm font-extrabold disabled:opacity-60">
              {busy ? "Working…" : "Accept match →"}
            </button>
            <button type="button" disabled={busy} onClick={() => onSkip(s.id)}
              aria-label={`Skip ${s.name}, show next best match`}
              className="inline-flex min-h-11 items-center rounded-full border border-[var(--border)] bg-[var(--surface)] px-6 py-3 text-sm font-extrabold disabled:opacity-60">
              Skip · next best
            </button>
          </div>
        </div>
      )}

      {bm.status === "free" && (
        <>
          {bm.lockedSuggestions.length > 0 && (
            <ul className="mt-4 grid gap-2 sm:grid-cols-3" aria-label="Locked barter match suggestions">
              {bm.lockedSuggestions.map((l, i) => (
                <li key={i} className="relative overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4">
                  <p className="flex items-center gap-2 font-display text-base font-extrabold">
                    <span aria-hidden className="select-none blur-[5px]">Match {i + 1} name</span>
                    <Lock size={15} aria-label="Locked — upgrade to reveal" style={{ color: "var(--accent)" }} />
                  </p>
                  <p className="mt-1 text-[13px] font-semibold text-[var(--dim)]">
                    {[l.craft, l.category, l.area, l.city, l.language].filter(Boolean).join(" · ")}
                  </p>
                  <p className="mt-2 flex flex-wrap gap-1.5">
                    <span className={chip} style={{ background: "var(--gold-soft)", color: "var(--gold)" }}>
                      Organic Score {l.organicScore}
                    </span>
                    <span className={chip} style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
                      Activity {l.activityScore}
                    </span>
                  </p>
                  <p className="mt-2 text-xs font-semibold text-[var(--dim)]">
                    {l.reasons.slice(0, 2).join(" · ")}
                  </p>
                </li>
              ))}
            </ul>
          )}
          <button type="button" onClick={onPricing}
            className="cta-gradient mt-4 inline-flex min-h-11 items-center rounded-full px-6 py-3 text-sm font-extrabold">
            Upgrade to unlock your match →
          </button>
        </>
      )}
      {bm.status === "paid-only" && (
        <button type="button" onClick={onOpenProfile}
          className="cta-gradient mt-4 inline-flex min-h-11 items-center rounded-full px-6 py-3 text-sm font-extrabold">
          Change preference in Profile →
        </button>
      )}
      {bm.status === "accepted" && (
        <button type="button" onClick={onDeals}
          className="cta-gradient mt-4 inline-flex min-h-11 items-center rounded-full px-6 py-3 text-sm font-extrabold">
          View barter deal →
        </button>
      )}
    </article>
  );
}

function Discover({ mode, preset, role, data, lang, onTrust, onDemo, demoResume, onReserve, onReserveSubmit: _onReserveSubmit, reserveSaving: _reserveSaving, onOpen, onOpenBusiness, onDeal, onToggleShortlist, onShare, onCompare, onBriefs, onDeals, onNotice, signedIn, isPro, onUpgrade, onStudio, onClaim, onJoinRole, onPostBrief, onBrandFind, onSwitchRole, onLinkInstagram: _onLinkInstagram, onFreeTool, onCraftFind, onApplyBrief, onViewBrief, onPricing, side, onSelectSide, interestCraft, onInterestCraft, bizType, onBizType, needCraft, onNeedCraft, onPostJobPrefill, onToggleSave, findTab, onFindTab, onConnect, viewerRole, onUseTemplate, templateBusy, onBarterAccept, onBarterSkip, barterBusy, onOpenProfile }: {
  mode: "home" | "find";
  findTab: "all" | "creators" | "brands" | "gigs";
  onFindTab: (t: "all" | "creators" | "brands" | "gigs") => void;
  onConnect: (name: string, kind: "creator" | "brand") => void;
  viewerRole: Role;
  onUseTemplate?: (t: JobTemplate) => void; templateBusy?: boolean; preset: { city: string; category: string; craft: string; area: string };
  onFreeTool: (tool: FreeToolId | null) => void; onCraftFind: (craft: string) => void;
  onApplyBrief: (briefId: number) => void;
  side: Role | null; onSelectSide: (r: Role) => void;
  interestCraft: string; onInterestCraft: (c: string) => void;
  bizType: string; onBizType: (b: string) => void;
  needCraft: string; onNeedCraft: (c: string) => void;
  onPostJobPrefill: () => void;
  onFindWith: (city: string, category: string) => void;
  onPricing: () => void;
  onViewBrief: (b: Brief) => void;
  role: Role; lang: Lang;
  onTrust: () => void; onDemo: () => void; demoResume: (() => void) | null;
  onReserve: () => void;
  onReserveSubmit: (d: PilotDraft) => Promise<{ updated: boolean; total: number; creators: number; brands: number }>;
  reserveSaving: boolean;
  data: import("./lib").State;
  onOpen: (c: Creator) => void; onOpenBusiness: (b: Business) => void;
  onDeal: (c: Creator) => void;
  onToggleShortlist: (id: number) => void; onShare: (id: number) => void;
  onToggleSave: (kind: "creator" | "brand" | "gig", refId: number) => void;
  onCompare: () => void; onBriefs: () => void; onDeals: () => void;
  onNotice: (msg: string) => void;
  signedIn: boolean; isPro: boolean; onUpgrade: (f: UpgradeFeature) => void;
  onStudio: (t: StudioTab) => void; onClaim: (handle: string) => void;
  onJoinRole: (r: Role) => void;
  onPostBrief: () => void; onBrandFind: () => void; onSwitchRole: (r: Role) => void;
  onLinkInstagram: () => void;
  onBarterAccept: (id: number) => void; onBarterSkip: (id: number) => void;
  barterBusy: boolean; onOpenProfile: () => void;
}) {
  const t = STRINGS[lang];
  const [query, setQuery] = useState("");
  const [city, setCity] = useState(preset.city);
  const [category, setCategory] = useState(preset.category);
  const [craft, setCraft] = useState(preset.craft);
  const [area, setArea] = useState(preset.area);
  useEffect(() => {
    setCity(preset.city); setCategory(preset.category);
    setCraft(preset.craft); setArea(preset.area);
    if (preset.city) setGeoState(stateForCity(preset.city));
  }, [preset]);
  const [language, setLanguage] = useState("");
  const [gender, setGender] = useState("");
  const [minScore, setMinScore] = useState(0);
  const [maxBudget, setMaxBudget] = useState(0);
  const [followerRange, setFollowerRange] = useState("");
  const [availableOnly, setAvailableOnly] = useState(false);
  const [sort, setSort] = useState("score");
  const [geoState, setGeoState] = useState("All India");
  const [truth, setTruth] = useState<string[]>([]);
  const [collabFilter, setCollabFilter] = useState("");
  const [moreOpen, setMoreOpen] = useState(false);
  const [smartChips, setSmartChips] = useState<{ key: string; label: string }[]>([]);
  /* One search bar does both jobs: typing filters live, and pressing
     Search understands plain words ("photographer in Indiranagar")
     and turns them into filter chips. */
  const applySmart = () => {
    const parsed = parseSmartQuery(query);
    if (!parsed.chips.length) {
      if (!query.trim()) onNotice("Try: “logo designer in Indiranagar”.");
      return;
    }
    if (parsed.language) setLanguage(parsed.language);
    if (parsed.category) setCategory(parsed.category);
    if (parsed.budget) setMaxBudget(parsed.budget);
    if (parsed.gender) setGender(parsed.gender);
    if (parsed.city) { setCity(parsed.city); setGeoState(stateForCity(parsed.city)); }
    if (parsed.craft) setCraft(parsed.craft);
    if (parsed.area) { setArea(parsed.area); setCity("Bengaluru"); setGeoState("Karnataka"); }
    if (parsed.chips.some((c) => c.key === "available")) setAvailableOnly(true);
    setSmartChips(parsed.chips);
    setQuery("");
    onNotice(`Understood: ${parsed.chips.map((c) => c.label).join(" · ")}. Remove any chip to widen.`);
  };
  const removeChip = (key: string) => {
    setSmartChips((cur) => cur.filter((c) => c.key !== key));
    if (key === "language") setLanguage("");
    if (key === "category") setCategory("");
    if (key === "budget") setMaxBudget(0);
    if (key === "gender") setGender("");
    if (key === "city") setCity("");
    if (key === "craft") setCraft("");
    if (key === "area") setArea("");
    if (key === "available") setAvailableOnly(false);
  };
  const [savedSearch, setSavedSearch] = useState<string>(() => {
    try { return localStorage.getItem("coc-saved-search") ?? ""; } catch { return ""; }
  });
  const activeFilterCount =
    [query.trim(), city, category, craft, area, language, gender, followerRange].filter(Boolean).length +
    (minScore ? 1 : 0) + (maxBudget ? 1 : 0) + (availableOnly ? 1 : 0) +
    truth.length + (geoState !== "All India" ? 1 : 0);
  const clearFilters = () => {
    setQuery(""); setCity(""); setCategory(""); setCraft(""); setArea(""); setLanguage(""); setGender("");
    setMinScore(0); setMaxBudget(0); setFollowerRange(""); setAvailableOnly(false);
    setGeoState("All India"); setTruth([]); setSort("score"); setSmartChips([]);
  };
  const saveSearch = () => {
    const label = [
      craft || "All crafts", area || city || "All cities", category || "All categories", language || "All languages",
      maxBudget ? `≤ ${inr(maxBudget)}` : "", availableOnly ? "available now" : "",
    ].filter(Boolean).join(" · ");
    setSavedSearch(label);
    try { localStorage.setItem("coc-saved-search", label); } catch { /* private mode */ }
    onNotice(`Search saved: ${label}.`);
  };
  const toggleTruth = (t: string) => {
    if (!isPro) { onUpgrade("filters"); return; }
    setTruth((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t]));
  };
  const inPilot = geoState === "Karnataka" || geoState === "All India";
  const useMyLocation = () => {
    const cityCoords: [string, number, number][] = [
      ["Hospete", 15.27, 76.39], ["Hubballi", 15.36, 75.12],
      ["Mysuru", 12.30, 76.64], ["Bengaluru", 12.97, 77.59],
    ];
    if (!navigator.geolocation) {
      setGeoState("Karnataka"); setCity("Bengaluru");
      onNotice("Showing Bengaluru pilot.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        const nearest = [...cityCoords].sort((a, b) =>
          ((a[1] - latitude) ** 2 + (a[2] - longitude) ** 2) -
          ((b[1] - latitude) ** 2 + (b[2] - longitude) ** 2))[0];
        setGeoState("Karnataka");
        if (nearest) { setCity(nearest[0]); onNotice(`Showing near ${nearest[0]}.`); }
      },
      () => {
        setGeoState("Karnataka"); setCity("Bengaluru");
        onNotice("Showing Bengaluru pilot.");
      },
      { timeout: 6000 },
    );
  };

  const advancedCount =
    (category ? 1 : 0) + (gender ? 1 : 0) + (minScore ? 1 : 0) +
    (followerRange ? 1 : 0) + truth.length + (geoState !== "All India" ? 1 : 0);
  const advancedFilters = (
    <div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 [&_select]:rounded-full [&_select]:py-2 [&_select]:text-[13px]">
        <Select label={t.state} value={geoState}
          onChange={(st) => { setGeoState(st); setCity(""); setArea(""); }}
          options={["All India", ...STATES]} />
        <Select label={t.category} value={category} onChange={setCategory} options={CATEGORIES} allLabel={t.allCategories} />
        {role === "BR" && (
          <>
            <Select label={t.creatorGender} value={gender} onChange={setGender}
              options={["Female", "Male", "Non-binary"]} allLabel={t.allGenders} />
            <Field label={t.minScore}>
              <select aria-label={t.minScore} value={minScore}
                onChange={(e) => setMinScore(Number(e.target.value))}
                className="w-full rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-[13px]">
                <option value={0}>{t.anyScore}</option>
                <option value={80}>80+</option>
                <option value={85}>85+</option>
                <option value={90}>90+</option>
              </select>
            </Field>
            <Field label={t.followers}>
              <select aria-label={t.followers} value={followerRange}
                onChange={(e) => setFollowerRange(e.target.value)}
                className="w-full rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-[13px]">
                <option value="">{t.anyFollowers}</option>
                <option value="u10">{t.under10k}</option>
                <option value="10-25">{t.range10to25}</option>
                <option value="25-50">{t.range25to50}</option>
                <option value="50+">{t.over50k}</option>
              </select>
            </Field>
          </>
        )}
      </div>
      {(findTab === "creators" || findTab === "all") && (
        <>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wide text-[var(--dim)]">Collab preference</span>
            {([["", "Any"], ["paid-only", "Paid only"], ["barter-only", "Barter only"], ["paid-barter", "Paid + Barter"]] as const).map(([key, label]) => (
              <button key={key} type="button" onClick={() => setCollabFilter(key)}
                aria-pressed={collabFilter === key}
                className="rounded-full border px-3 py-1.5 text-xs font-bold"
                style={collabFilter === key
                  ? { background: "var(--accent-soft)", color: "var(--accent)", borderColor: "var(--accent)" }
                  : { borderColor: "var(--border)", color: "var(--dim)" }}>
                {label}
              </button>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 text-xs font-extrabold uppercase tracking-wide text-[var(--dim)]">
              Audience truth
              {!isPro && <span className="inline-flex items-center gap-0.5 rounded-full px-1.5 py-px text-xs font-extrabold normal-case tracking-normal" style={{ background: "var(--gold-soft)", color: "var(--gold)" }}><Crown size={10} /> Pro</span>}
            </span>
            {([
              ["local", "55%+ local audience"],
              ["lang", "70%+ language match"],
              ["young", "18–24 audience"],
              ["barter", "Barter friendly"],
            ] as [string, string][]).map(([key, label]) => (
              <button key={key} type="button" onClick={() => toggleTruth(key)} aria-pressed={truth.includes(key)}
                className="rounded-full border px-3 py-1.5 text-xs font-bold"
                style={truth.includes(key)
                  ? { background: "var(--accent-soft)", color: "var(--accent)", borderColor: "var(--accent)" }
                  : { borderColor: "var(--border)", color: "var(--dim)" }}>
                {truth.includes(key) ? "✓ " : ""}{label}
                {!isPro && <Lock size={11} className="ml-1 inline" />}
              </button>
            ))}
          </div>
          <p className="mt-3 text-xs leading-relaxed text-[var(--dim)]">
            Only creators who show gender appear here.
          </p>
        </>
      )}
    </div>
  );

  const blockedNames = data.profile?.settings.blockedUsers ?? [];
  /* Your own listing is part of Find — Pro featured badge + top
     rotation must be visible where brands actually search. */
  const ownProfile = signedIn ? data.profile : null;
  const ownCreator: Creator | null = ownProfile && ownProfile.role === "CR" ? {
    id: -1, chamberId: ownProfile.chamberId, name: ownProfile.name,
    handle: ownProfile.settings.igHandle ? `@${ownProfile.settings.igHandle}` : ownProfile.handle ? `@${ownProfile.handle}` : "",
    state: ownProfile.state, city: ownProfile.city, category: ownProfile.category,
    language: ownProfile.language, bio: ownProfile.tagline,
    followers: ownProfile.settings.igFollowers, reach7d: ownProfile.settings.igReach7d,
    engagement: ownProfile.settings.igEngagement,
    organicScore: ownProfile.settings.instagramConnected ? ownProfile.settings.igScore : 0,
    reelPrice: ownProfile.serviceRates[0]?.price ?? 0, storyPrice: 0,
    barter: ownProfile.collabPref !== "paid-only", collabPref: ownProfile.collabPref,
    travelKm: 0, availability: "Available", available: true,
    rating: 0, collabs: 0, responseHrs: 0,
    audienceCity: ownProfile.settings.igAudienceCity || ownProfile.city,
    audienceCityPct: ownProfile.settings.igAudienceCityPct,
    audienceLangPct: ownProfile.settings.igAudienceLangPct,
    ageSplit: "", portfolio: [], gender: ownProfile.gender,
    showGender: ownProfile.showGender, craft: ownProfile.craft,
    services: ownProfile.services, area: ownProfile.area, tools: ownProfile.tools,
    serviceRates: ownProfile.serviceRates,
    verifiedKind: ownProfile.settings.instagramConnected ? "instagram" : "portfolio",
    contact: { phoneMasked: "", emailMasked: "", unlocked: false, phone: null, email: null },
    isDemo: false, featured: ownProfile.featured,
  } : null;
  const ownBusiness: Business | null = ownProfile && ownProfile.role === "BR" ? {
    id: -1, chamberId: ownProfile.chamberId, name: ownProfile.name,
    state: ownProfile.state, city: ownProfile.city, category: ownProfile.category,
    language: ownProfile.language, bio: ownProfile.tagline, rating: 0, collabs: 0,
    budgetRange: "Your gigs", responseHrs: 0, area: ownProfile.area,
    igLinked: ownProfile.settings.instagramConnected,
    contact: { phoneMasked: "", emailMasked: "", unlocked: false, phone: null, email: null },
    isDemo: false, featured: ownProfile.featured,
  } : null;
  const creators = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = [...(ownCreator ? [ownCreator] : []), ...data.creators].filter((c) =>
      !blockedNames.includes(c.name) &&
      (geoState === "All India" || c.state === geoState) &&
      (!truth.includes("local") || c.audienceCityPct >= 55) &&
      (!truth.includes("lang") || c.audienceLangPct >= 70) &&
      (!truth.includes("young") || c.ageSplit.includes("18–24")) &&
      (!truth.includes("barter") || c.collabPref !== "paid-only") &&
      (!collabFilter || c.collabPref === collabFilter) &&
      (!q || `${c.name} ${c.handle} ${c.chamberId} ${c.bio} ${c.craft} ${c.services.join(" ")} ${c.area} ${c.city} ${c.category} ${c.language}`.toLowerCase().includes(q)) &&
      (!craft || c.craft === craft) &&
      (!area || c.area === area) &&
      (!city || c.city === city) &&
      (!category || c.category === category) &&
      (!language || c.language === language) &&
      // Gender filtering only ever matches creators who chose to show it.
      (!gender || (c.showGender && c.gender === gender.toLowerCase())) &&
      c.organicScore >= minScore &&
      (!maxBudget || lowestRate(c) <= maxBudget) &&
      (!followerRange ||
        (followerRange === "u10" ? c.followers < 10000
        : followerRange === "10-25" ? c.followers >= 10000 && c.followers < 25000
        : followerRange === "25-50" ? c.followers >= 25000 && c.followers < 50000
        : c.followers >= 50000)) &&
      (!availableOnly || c.available));
    return [...list].sort((a, b) =>
      (b.featured ? 1 : 0) - (a.featured ? 1 : 0) ||
      (sort === "rate" ? lowestRate(a) - lowestRate(b)
      : sort === "collabs" ? b.collabs - a.collabs || b.rating - a.rating
      : sort === "response" ? a.responseHrs - b.responseHrs || b.organicScore - a.organicScore
      : sort === "rating" ? b.rating - a.rating || b.collabs - a.collabs
      : sort === "reach" ? b.reach7d - a.reach7d
      : b.organicScore - a.organicScore));
  }, [data.creators, ownCreator, blockedNames, query, city, category, craft, area, language, gender, minScore, maxBudget, followerRange, availableOnly, sort, geoState, truth, collabFilter]);

  const businesses = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...(ownBusiness ? [ownBusiness] : []), ...data.businesses].filter((b) =>
      !blockedNames.includes(b.name) &&
      (geoState === "All India" || b.state === geoState) &&
      (!q || `${b.name} ${b.chamberId} ${b.bio} ${b.area} ${b.city} ${b.category} ${b.language}`.toLowerCase().includes(q)) &&
      (!area || b.area === area) &&
      (!city || b.city === city) &&
      (!category || b.category === category) &&
      (!language || b.language === language))
      .sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0));
  }, [data.businesses, ownBusiness, blockedNames, query, city, category, area, language, geoState]);

  const gigs = [...data.briefs]
    .sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0) || b.createdAt - a.createdAt)
    .filter((b) => {
    const q = query.trim().toLowerCase();
    return (geoState === "All India" || b.state === geoState) &&
      (!q || `${b.title} ${b.businessName} ${b.craft} ${b.category} ${b.area} ${b.city} ${b.language} ${b.description}`.toLowerCase().includes(q)) &&
      (!craft || b.craft === craft) &&
      (!area || b.area === area) &&
      (!city || b.city === city) &&
      (!category || b.category === category) &&
      (!language || b.language === language);
  });
  /* Actions adapt to who is looking: brand→creator Send gig,
     creator→brand Share C-Card, peer→peer Connect. */
  const creatorAction = (c: Creator) => viewerRole === "BR"
    ? { label: undefined as string | undefined, run: () => onDeal(c) }
    : { label: data.connections.includes(c.name) ? "Requested ✓" : "Connect", run: () => onConnect(c.name, "creator") };
  const brandAction = (b: Business) => viewerRole === "CR"
    ? { label: undefined as string | undefined, run: () => onShare(b.id) }
    : { label: data.connections.includes(b.name) ? "Requested ✓" : "Connect", run: () => onConnect(b.name, "brand") };
  const creatorCard = (c: Creator, i: number) => c.id === -1 ? (
    <CreatorCard key="you" creator={c} index={i} lang={lang} onTrust={onTrust}
      saved={false}
      onToggleShortlist={() => onNotice("That's your listing.")}
      onOpen={() => onStudio("ccard")}
      actionLabel={c.featured ? "You · Featured" : "You"}
      onDeal={() => onStudio("ccard")} />
  ) : (
    <CreatorCard key={c.id} creator={c} index={i} lang={lang} onTrust={onTrust}
      saved={data.savedItems.creators.includes(c.id) || data.shortlist.includes(c.id)}
      onToggleShortlist={() => onToggleShortlist(c.id)}
      onOpen={() => onOpen(c)}
      actionLabel={creatorAction(c).label}
      onDeal={creatorAction(c).run} />
  );
  const brandCard = (b: Business, i: number) => b.id === -1 ? (
    <BusinessCard key="you" business={b} index={i} lang={lang} onTrust={onTrust}
      interested={false} saved={false}
      onToggleSave={() => onNotice("That's your listing.")}
      onOpen={() => onStudio("ccard")}
      actionLabel={b.featured ? "You · Featured" : "You"}
      onShare={() => onStudio("ccard")} />
  ) : (
    <BusinessCard key={b.id} business={b} index={i} lang={lang} onTrust={onTrust}
      interested={data.interests.includes(b.id)}
      saved={data.savedItems.brands.includes(b.id)}
      onToggleSave={() => onToggleSave("brand", b.id)}
      onOpen={() => onOpenBusiness(b)}
      actionLabel={brandAction(b).label}
      onShare={brandAction(b).run} />
  );
  const gigCard = (b: Brief, i: number) => (
    <BriefCard key={b.id} brief={b} index={i} lang={lang} businessIgLinked={igStatusFor(b.businessName, data)?.linked} viewerCollabPref={data.profile?.role === "CR" ? data.profile.collabPref : undefined}
      applied={data.applications.includes(b.id)}
      canApply={viewerRole === "CR"}
      saved={data.savedItems.gigs.includes(b.id)}
      onToggleSave={() => onToggleSave("gig", b.id)}
      onView={() => onViewBrief(b)}
      onApply={() => onApplyBrief(b.id)} />
  );

  return (
    <section>
      {mode === "home" && (<>
      <CreatorHero role={role} data={data} lang={lang} signedIn={signedIn}
        onClaim={onClaim} onStudio={onStudio} onDemo={onDemo} demoResume={demoResume}
        onBriefs={onBriefs} onTrust={onTrust}
        onBrandFind={onBrandFind} onPostBrief={onPostBrief} onSwitchRole={onSwitchRole}
        onJoinRole={onJoinRole} onFreeTool={onFreeTool} onCraftFind={onCraftFind}
        side={side} onSelectSide={onSelectSide} />

      {signedIn ? (
        <>
          <MemberStart role={role} data={data} isPro={isPro}
            onFreeTool={onFreeTool} onBriefs={onBriefs}
            onPostBrief={onPostBrief} onBrandFind={onBrandFind}
            onStudio={onStudio} onPricing={onPricing} onDeals={onDeals}
            onBarterAccept={onBarterAccept} onBarterSkip={onBarterSkip}
            barterBusy={barterBusy} onOpenProfile={onOpenProfile} />
          <FreeToolsStrip role={role} lang={lang} signedIn onOpen={onFreeTool} />
        </>
      ) : (
        <>
          <CraftTicker />
          <InterestPath lang={lang} data={data} side={side} onSelectSide={onSelectSide}
            interestCraft={interestCraft} onInterestCraft={onInterestCraft}
            bizType={bizType} onBizType={onBizType}
            needCraft={needCraft} onNeedCraft={onNeedCraft}
            onJoinRole={onJoinRole} onFreeTool={onFreeTool} onPostJobPrefill={onPostJobPrefill}
            onOpen={onOpen} onDeal={onDeal} onToggleShortlist={onToggleShortlist}
            onBriefs={onBriefs} onApplyBrief={onApplyBrief} onViewBrief={onViewBrief}
            onToggleSave={onToggleSave} />
          <HowItWorks role={role} lang={lang} />
          <FreeToolsStrip role={role} lang={lang} onOpen={onFreeTool}
            tools={["rate", "invoice", "poster"]} />
          <ProofSection data={data} lang={lang} onOpen={onOpen} onDeal={onDeal}
            onToggleShortlist={onToggleShortlist} onBriefs={onBriefs}
            onApply={onApplyBrief} onViewBrief={onViewBrief} canApply={role === "CR"}
            onToggleSave={onToggleSave} />
        </>
      )}

      <FounderVision />
      {!signedIn && <FinalCta lang={lang} onJoinRole={onJoinRole} onFreeTool={onFreeTool} />}
      </>)}

      {mode === "find" && (<>
      <header className="find-head pair-host">
        <PairArtSet pair={7} top="-22px" />
        <h1 className="font-display text-4xl font-extrabold leading-[1.02] sm:text-5xl">Find</h1>
        <p className="find-desc mt-1.5 max-w-2xl text-sm leading-relaxed text-[var(--dim)]">
          Creators, brands and gigs — everyone worth meeting, minus the DM maze.
        </p>
        <div className="find-tabs mt-4 flex flex-wrap gap-1.5" role="tablist" aria-label="Find tabs">
          {([["all", "All"], ["creators", "Creators"], ["brands", "Brands"], ["gigs", `Gigs (${data.briefs.length})`]] as const).map(([key, label]) => (
            <button key={key} type="button" role="tab" aria-selected={findTab === key}
              aria-pressed={findTab === key}
              onClick={() => onFindTab(key)}
              className="nav-underline rounded-full px-4 py-2 text-sm font-extrabold"
              style={findTab === key ? { color: "var(--accent)" } : { color: "var(--dim)" }}>
              {label}
            </button>
          ))}
          {findTab === "gigs" && viewerRole === "BR" && (
            <button type="button" onClick={onPostBrief}
              className="cta-gradient ml-auto inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-extrabold">
              <Plus size={15} /> Post a gig
            </button>
          )}
        </div>
        {/* Symbols legend — hover (or tap/focus) any symbol to see what
            it means. Last symbol = profile completed. */}
        <div className="find-symbols mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs font-semibold text-[var(--dim)]">
          <span role="img" tabIndex={0} title="Featured member" aria-label="Featured member"
            className="inline-flex h-6 w-6 cursor-help items-center justify-center rounded-full bg-[var(--surface2)]">
            <Sparkles size={12} aria-hidden />
          </span>
          <span role="img" tabIndex={0} title="Instagram linked" aria-label="Instagram linked"
            className="inline-flex h-6 w-6 cursor-help items-center justify-center rounded-full bg-[var(--surface2)]">
            <Instagram size={12} aria-hidden />
          </span>
          <span role="img" tabIndex={0} title="Profile completed" aria-label="Profile completed"
            className="inline-flex h-6 w-6 cursor-help items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface2)]">
            <BadgeCheck size={13} aria-hidden />
          </span>
          <span>Profile completed</span>
          <span tabIndex={0} title="Organic Score: verified reach + engagement + completed work (0–100)"
            className="cursor-help">
            Organic Score (0–100)
          </span>
          <button type="button" onClick={onTrust}
            className="py-1 font-bold underline underline-offset-2">
            What symbols mean
          </button>
        </div>
        {data.shortlist.length > 0 && (
          <button type="button" onClick={onCompare}
            className="mt-3 flex w-full items-center justify-between gap-3 rounded-xl px-4 py-3 text-left text-sm font-bold shadow-sm"
            style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
            <span>{data.shortlist.length} saved — compare now</span>
            <span aria-hidden>→</span>
          </button>
        )}
      </header>
      {/* Compact Find: ONE simple search bar on top, minimal
          Use-my-location row directly below it, one slim filter bar,
          advanced filters under More filters (sheet on mobile).
          Results get the full width. */}
      <div className="find-panel mt-5 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4">
        <form onSubmit={(e) => { e.preventDefault(); applySmart(); }} className="min-w-0">
          <span className="flex gap-2">
            <span className="relative min-w-0 flex-1">
              <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--dim)]" />
              <input value={query} onChange={(e) => setQuery(e.target.value)}
                aria-label="Search creators, brands and gigs"
                placeholder="Search creators, brands, gigs…"
                className="w-full rounded-full border border-[var(--border)] bg-[var(--bg)] py-3 pl-10 pr-3 text-sm" />
            </span>
            <button type="submit" className="cta-gradient shrink-0 rounded-full px-5 py-3 text-sm font-extrabold">
              Search
            </button>
          </span>
        </form>
        {smartChips.length > 0 && (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5" role="group" aria-label="Understood filters">
            <span className="text-xs font-bold text-[var(--dim)]">Understood:</span>
            {smartChips.map((c) => (
              <button key={c.key} type="button" onClick={() => removeChip(c.key)}
                aria-label={`Remove filter ${c.label}`}
                className="rounded-full px-3 py-1.5 text-xs font-extrabold"
                style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
                {c.label} ✕
              </button>
            ))}
          </div>
        )}
        {/* Minimal location row, directly below search */}
        <div className="find-location mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <button type="button" onClick={useMyLocation}
            className="inline-flex items-center gap-1.5 py-1 text-sm font-extrabold"
            style={{ color: "var(--accent)" }}>
            <MapPin size={16} /> Use my location
          </button>
          <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold"
            style={{ background: "var(--green-soft)", color: "var(--green)" }}>
            <span aria-hidden className="availability-dot h-1.5 w-1.5 rounded-full" style={{ background: "var(--green)" }} />
            {city ? `${city}${area ? ` · ${area}` : ""}` : geoState === "All India" ? "All India" : geoState}
          </span>
          <span className="find-gps-note text-xs font-semibold text-[var(--dim)]">
            GPS optional.
          </span>
          {!inPilot && (
            <span className="text-xs font-semibold" style={{ color: "var(--gold)" }}>
              {geoState} coming soon.{" "}
              {!signedIn && (
                <button type="button" onClick={onReserve} className="font-extrabold underline underline-offset-2">
                  Reserve spot
                </button>
              )}
            </span>
          )}
        </div>
        {/* Slim filter bar. On phones the filters take the full width
            (two per row) and More filters sits below them — sharing
            the row squeezed every select to ~90px with truncated
            values and wrapped labels. */}
        <div className="find-filterbar mt-3 flex flex-col gap-2 border-t border-[var(--border)] pt-3 sm:flex-row sm:flex-wrap sm:items-end">
          <div className="flex w-full min-w-0 flex-wrap items-end gap-2 sm:w-auto sm:flex-1 [&_select]:rounded-full [&_select]:py-2 [&_select]:text-[13px]">
            {findTab !== "brands" && (
              <div className="w-[calc(50%-4px)] shrink-0 sm:w-40">
                <Select label="Craft" value={craft} onChange={setCraft} options={CRAFT_NAMES} allLabel="All crafts" />
              </div>
            )}
            <div className="w-[calc(50%-4px)] shrink-0 sm:w-40">
              <Select label="Area (optional)" value={area} onChange={setArea}
                options={city === "Bengaluru" || (!city && (geoState === "All India" || geoState === "Karnataka")) ? BLR_AREAS : []}
                allLabel="All areas" />
            </div>
            <div className="w-[calc(50%-4px)] shrink-0 sm:w-36">
              <Select label={t.city} value={city}
                onChange={(ct) => { setCity(ct); if (ct) setGeoState(stateForCity(ct)); if (ct !== "Bengaluru") setArea(""); }}
                options={geoState === "All India" ? [...new Set(STATES.flatMap((st) => citiesForState(st)))] : citiesForState(geoState)}
                allLabel={t.allCities} />
            </div>
            {(findTab === "creators" || findTab === "all") && (
              <div className="w-[calc(50%-4px)] shrink-0 sm:w-36">
                <Field label={t.maxBudget}>
                  <select aria-label={t.maxBudget} value={maxBudget}
                    onChange={(e) => setMaxBudget(Number(e.target.value))}
                    className="w-full rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-[13px]">
                    <option value={0}>{t.anyBudget}</option>
                    {[1500, 2500, 4000, 6000, 15000, 45000].map((b) => (
                      <option key={b} value={b}>{t.upTo} {inr(b)}</option>
                    ))}
                  </select>
                </Field>
              </div>
            )}
            <div className="w-[calc(50%-4px)] shrink-0 sm:w-36">
              <Select label={t.languageLabel} value={language} onChange={setLanguage} options={LANGUAGES} allLabel={t.allLanguages} />
            </div>
            {(findTab === "creators" || findTab === "all") && (
              <>
                <button type="button" onClick={() => setAvailableOnly(!availableOnly)} aria-pressed={availableOnly}
                  className="mb-0.5 w-[calc(50%-4px)] shrink-0 truncate rounded-full border px-3.5 py-2 text-[13px] font-extrabold sm:w-auto"
                  style={availableOnly
                    ? { background: "var(--green-soft)", color: "var(--green)", borderColor: "var(--green)" }
                    : { borderColor: "var(--border)", color: "var(--dim)" }}>
                  {availableOnly ? "✓ " : ""}{t.availableOnly}
                </button>
                <div className="min-w-0 flex-1 sm:w-40 sm:flex-none">
                  <Field label={t.sortBy}>
                    <select aria-label={t.sortBy} value={sort} onChange={(e) => setSort(e.target.value)}
                      className="w-full rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-[13px]">
                      <option value="score">{t.sortScore}</option>
                      <option value="rate">{t.sortRate}</option>
                      <option value="collabs">{t.sortCollabs}</option>
                      <option value="response">{t.sortResponse}</option>
                      <option value="rating">{t.sortRating}</option>
                      <option value="reach">{t.sortReach}</option>
                    </select>
                  </Field>
                </div>
              </>
            )}
          </div>
          <button type="button" onClick={() => setMoreOpen(!moreOpen)} aria-expanded={moreOpen}
            className="mb-0.5 w-full shrink-0 rounded-full border px-4 py-2 text-[13px] font-extrabold sm:w-auto"
            style={moreOpen
              ? { background: "var(--text)", color: "var(--bg)", borderColor: "var(--text)" }
              : { borderColor: "var(--border)" }}>
            More filters{advancedCount ? ` (${advancedCount})` : ""} {moreOpen ? "↑" : "↓"}
          </button>
        </div>
        <div className="find-filter-status mt-2 flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-[var(--dim)]" role="status">
            {activeFilterCount
              ? `${activeFilterCount} filter${activeFilterCount === 1 ? "" : "s"} on`
              : "No filters"}
          </span>
          {activeFilterCount > 0 && (
            <button type="button" onClick={clearFilters}
              className="rounded-full px-3 py-1.5 text-xs font-extrabold"
              style={{ background: "var(--rose)", color: "#fff" }}>
              ✕ {t.clearFilters}
            </button>
          )}
          <button type="button" onClick={saveSearch}
            className="rounded-full border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-xs font-extrabold">
            <Bookmark size={13} className="mr-1 inline" />Save search
          </button>
          {savedSearch && (
            <span className="text-xs font-semibold text-[var(--dim)]">Saved: {savedSearch}</span>
          )}
        </div>
        {moreOpen && (
          <div className="rise mt-3 hidden border-t border-[var(--border)] pt-4 sm:block">
            {advancedFilters}
          </div>
        )}
      </div>
      {moreOpen && (
        <div className="sm:hidden">
          <Sheet title="More filters" onClose={() => setMoreOpen(false)}>
            {advancedFilters}
            <button type="button" onClick={() => setMoreOpen(false)}
              className="cta-gradient mt-5 w-full rounded-full px-4 py-3 text-sm font-extrabold">
              Show results
            </button>
          </Sheet>
        </div>
      )}

      <div className="min-w-0">
      <p id="discover-results" className="mt-3 scroll-mt-32 text-sm font-semibold text-[var(--dim)] sm:mt-5" role="status">
        {findTab === "all"
          ? `${creators.length} creators · ${businesses.length} brands · ${gigs.length} gigs`
          : findTab === "creators" ? `${creators.length} ${creators.length === 1 ? t.creatorFound : t.creatorsFound}`
          : findTab === "brands" ? `${businesses.length} ${businesses.length === 1 ? t.businessFound : t.businessesFound}`
          : `${gigs.length} open gig${gigs.length === 1 ? "" : "s"} · apply free`}
        {activeFilterCount > 0 && (
          <button type="button" onClick={clearFilters}
            className="ml-2 font-extrabold underline underline-offset-2" style={{ color: "var(--accent)" }}>
            {t.clearFilters}
          </button>
        )}
      </p>

      {findTab === "all" && (
        <div className="mt-3 space-y-7">
          {creators.length > 0 && (
            <div>
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display text-lg font-extrabold">Creators</h2>
                <button type="button" onClick={() => onFindTab("creators")}
                  className="text-sm font-extrabold" style={{ color: "var(--accent)" }}>See all →</button>
              </div>
              <div className="mt-2.5 grid grid-cols-2 gap-3 lg:grid-cols-4">
                {creators.slice(0, 8).map(creatorCard)}
              </div>
            </div>
          )}
          {businesses.length > 0 && (
            <div>
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display text-lg font-extrabold">Brands</h2>
                <button type="button" onClick={() => onFindTab("brands")}
                  className="text-sm font-extrabold" style={{ color: "var(--accent)" }}>See all →</button>
              </div>
              <div className="mt-2.5 grid grid-cols-2 gap-3 lg:grid-cols-4">
                {businesses.slice(0, 8).map(brandCard)}
              </div>
            </div>
          )}
          {gigs.length > 0 && (
            <div>
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display text-lg font-extrabold">Gigs</h2>
                <button type="button" onClick={() => onFindTab("gigs")}
                  className="text-sm font-extrabold" style={{ color: "var(--accent)" }}>See all →</button>
              </div>
              <div className="mt-2.5 grid grid-cols-2 gap-3 lg:grid-cols-4">
                {gigs.slice(0, 8).map(gigCard)}
              </div>
            </div>
          )}
          {!creators.length && !businesses.length && !gigs.length && (
            <EmptyFilters onReset={clearFilters} onReserve={signedIn ? undefined : onReserve} />
          )}
        </div>
      )}
      {findTab === "creators" && (creators.length ? (
        <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">{creators.map(creatorCard)}</div>
      ) : <EmptyFilters onReset={clearFilters}
          widen={[
            ...(craft ? [{ label: "Show all crafts", run: () => setCraft("") }] : []),
            ...(area ? [{ label: "Show all areas", run: () => setArea("") }] : []),
            ...(maxBudget ? [{ label: "Remove budget cap", run: () => setMaxBudget(0) }] : []),
            ...(city ? [{ label: "Show all cities", run: () => setCity("") }] : []),
            ...(availableOnly ? [{ label: "Include booked creators", run: () => setAvailableOnly(false) }] : []),
          ]}
          onReserve={signedIn ? undefined : onReserve} />)}
      {findTab === "brands" && (businesses.length ? (
        <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">{businesses.map(brandCard)}</div>
      ) : <EmptyFilters onReset={clearFilters}
          widen={[
            ...(city ? [{ label: "Show all cities", run: () => setCity("") }] : []),
            ...(category ? [{ label: "Show all categories", run: () => setCategory("") }] : []),
          ]}
          onReserve={signedIn ? undefined : onReserve} />)}
      {findTab === "gigs" && (
        <>
          {onUseTemplate && <FestivalTemplates onUse={onUseTemplate} busy={templateBusy ?? false}
            role={viewerRole}
            onPitch={async (t) => {
              const text = `Namaskara! I can create this for your brand: ${t.title}. ${t.description} Package: ${t.deliverables} at ${inr(t.budget)}, delivered in ${t.days} days. My C-Card has samples + rates. Shall I share a plan?`;
              try { await navigator.clipboard.writeText(text); onNotice("Pitch copied — send it to a brand."); }
              catch { onNotice(text); }
            }} />}
          {gigs.length ? (
            <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">{gigs.map(gigCard)}</div>
          ) : <EmptyFilters onReset={clearFilters} onReserve={signedIn ? undefined : onReserve} />}
          <Scenarios data={data} role={viewerRole}
            onPick={(c, cat) => { setCity(c); setCategory(cat); onFindTab("creators"); }}
            onBriefs={() => onFindTab("gigs")} onDeals={onDeals} />
        </>
      )}
      </div>

      </>)}
    </section>
  );
}

function EmptyFilters({ onReset, widen = [], onReserve }: {
  onReset: () => void;
  widen?: { label: string; run: () => void }[];
  onReserve?: () => void;
}) {
  return (
    <div className="rise mt-3 rounded-[var(--radius)] border border-dashed border-[var(--border)] bg-[var(--surface)] p-8 text-center">
      <SceneIllustration variant="search" className="mx-auto h-28 w-44" />
      <p className="mt-2 font-display font-bold">No matches</p>
      <p className="mx-auto mt-1 max-w-md text-sm text-[var(--dim)]">
        Try fewer filters.
      </p>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        {widen.map((w) => (
          <button key={w.label} type="button" onClick={w.run}
            className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-2.5 text-sm font-bold">
            {w.label}
          </button>
        ))}
        <button type="button" onClick={onReset}
          className="rounded-xl px-4 py-2.5 text-sm font-extrabold"
          style={{ background: "var(--accent)", color: "var(--on-accent)" }}>Clear all filters</button>
        {onReserve && (
          <button type="button" onClick={onReserve}
            className="rounded-xl px-4 py-2.5 text-sm font-bold"
            style={{ background: "var(--green-soft)", color: "var(--green)" }}>
            Reserve pilot spot
          </button>
        )}
      </div>
    </div>
  );
}

/* ---------- home dashboard (from Raghuveer's mobile preview) ---------- */
function HomeDashboard({ role, data, lang, signedIn, onBriefs, onTool, onAskChamb, onJoin }: {
  role: Role; data: import("./lib").State; lang: Lang; signedIn: boolean;
  onBriefs: () => void;
  onTool: (tab: "tracker" | "chat" | "invoice" | "ai") => void;
  onAskChamb: (prefill: string) => void; onJoin: () => void;
}) {
  const t = STRINGS[lang];
  const p = signedIn ? data.profile : null;
  const activeDeals = data.deals.filter((d) => d.status !== "paid");
  const activeTotal = activeDeals.reduce((n, d) => n + d.amount, 0);
  const kpis: [string, string][] = role === "BR"
    ? [[String(data.shortlist.length), "Saved creators"], [String(data.briefs.length), "Open gigs"], [inr(activeTotal), "In active deals"]]
    : [[String(data.applications.length), "Gigs applied"], [String(data.interests.length), "C-Cards shared"], [inr(activeTotal), "In active deals"]];
  const reminders = [
    ...activeDeals.slice(0, 2).map((d) => ({
      title: `${d.title} · ${inr(d.amount)} · direct UPI`,
      sub: `${d.businessName} × ${d.creatorName} · deadline ${fmtDate(d.deadline)}`,
      go: () => onTool("tracker"),
    })),
    ...(data.briefs[0] ? [{
      title: data.briefs[0].title,
      sub: `${data.briefs[0].businessName} · ${inr(data.briefs[0].budget)} per creator · apply free`,
      go: onBriefs,
    }] : []),
  ];
  const quick: { label: string; sub: string; go: () => void }[] = [
    { label: t.jobBriefs, sub: t.freeApplyBadge, go: onBriefs },
    { label: t.myDeals, sub: "Track every step", go: () => onTool("tracker") },
    { label: t.chatPayment, sub: "Contact masked", go: () => onTool("chat") },
    { label: t.makeInvoice, sub: "GST / TDS ready", go: () => onTool("invoice") },
  ];
  return (
    <section className="rise rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5" aria-label="Home dashboard">
      <div className="flex flex-wrap items-start gap-3">
        <div className="flex min-w-0 items-center gap-3">
          {p
            ? (p.role === "CR" ? <PersonAvatar name={p.name} size={48} gender={p.gender} /> : <BrandLogo name={p.name} category={p.category} size={48} />)
            : <PersonAvatar name="Chamber Member" size={48} />}
          <div className="min-w-0">
            <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-[var(--dim)]">Dashboard</p>
            <h2 className="font-display text-xl font-extrabold leading-tight">
              {p ? `Hi ${p.name.split(" ")[0]} · ${p.chamberId}` : "Namaste"}
            </h2>
            {!p && <p className="text-xs font-semibold text-[var(--dim)]">Sign up to personalise.</p>}
          </div>
        </div>
        <span className="ml-auto inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold"
          style={{ background: "var(--green-soft)", color: "var(--green)" }}>
          <span className="availability-dot h-1.5 w-1.5 rounded-full" style={{ background: "currentColor" }} />
          {role === "CR" ? "Available this weekend" : "Hiring this weekend"}
        </span>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-[var(--surface2)] px-3.5 py-2 text-[13px] font-semibold">
        <span>{activeDeals.length} active deals · {data.creators.length} verified creators · {data.businesses.length} brands</span>
        <span className="ml-auto inline-flex items-center gap-1" style={{ color: "var(--green)" }}>
          <ShieldCheck size={14} /> Direct payment · 0%
        </span>
      </div>

      <div className="mt-4 grid gap-3 lg:grid-cols-[1.3fr_1fr]">
        <div className="flex flex-col gap-3 rounded-2xl border border-[var(--border)] p-4 sm:flex-row sm:items-center">
          <span className="floaty flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl"
            style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
            <Sparkles size={20} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-extrabold uppercase tracking-wide text-[var(--dim)]">Chamber AI tip</p>
            <p className="mt-0.5 text-sm font-medium leading-snug">
              {role === "CR"
                ? "Add rates to your C-Card."
                : "Check local audience, not just followers."}
            </p>
          </div>
          <button type="button"
            onClick={() => onAskChamb("Give me a quick tip to close more paid collabs in Bengaluru this week")}
            className="w-full shrink-0 rounded-xl px-3.5 py-2.5 text-sm font-bold sm:w-auto"
            style={{ background: "var(--accent)", color: "var(--on-accent)" }}>
            Ask Chamber AI
          </button>
        </div>
        <dl className="grid grid-cols-3 gap-3 pr-14 sm:pr-24 lg:pr-0">
          {kpis.map(([v, l]) => (
            <div key={l} className="min-w-0 rounded-2xl border border-[var(--border)] px-1.5 py-3 text-center sm:px-3">
              <dd className="whitespace-nowrap font-display text-base font-extrabold sm:text-lg">{v}</dd>
              <dt className="text-xs font-semibold text-[var(--dim)]">{l}</dt>
            </div>
          ))}
        </dl>
      </div>

      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-[var(--dim)]">Quick actions</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {quick.map((q) => (
              <button key={q.label} type="button" onClick={q.go}
                className="card-lift rounded-2xl border border-[var(--border)] p-3.5 text-left">
                <span className="block font-display text-sm font-bold">{q.label}</span>
                <span className="mt-0.5 block text-xs text-[var(--dim)]">{q.sub}</span>
              </button>
            ))}
          </div>
          {!p && (
            <button type="button" onClick={onJoin}
              className="mt-2 w-full rounded-2xl px-4 py-3 text-sm font-bold"
              style={{ background: "var(--accent)", color: "var(--on-accent)" }}>
              Sign up
            </button>
          )}
        </div>
        <div>
          <p className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.16em] text-[var(--dim)]">
            Reminders
            <span className="rounded-full px-2 py-0.5 text-xs font-extrabold normal-case tracking-normal"
              style={{ background: "var(--green-soft)", color: "var(--green)" }}>Direct UPI</span>
          </p>
          <ul className="mt-2 space-y-2">
            {reminders.map((r, i) => (
              <li key={r.title} className="ticker-item" style={{ animationDelay: `${i * 80}ms` }}>
                <button type="button" onClick={r.go}
                  className="card-lift w-full rounded-2xl border border-[var(--border)] p-3.5 text-left">
                  <span className="block text-sm font-bold leading-snug">{r.title}</span>
                  <span className="mt-0.5 block text-xs text-[var(--dim)]">{r.sub}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

/* ---------- realistic business scenarios happening in the Chamber ---------- */
type Scenario = {
  brand: string; category: string; city: string; title: string; story: string;
  budget: string; when: string; filled: number; slots: number; outcome: string;
  cta: string; action: "briefs" | "pick" | "deals"; pickCity?: string; pickCategory?: string;
};
const SCENARIOS: Scenario[] = [
  {
    brand: "Café Aroma", category: "Food", city: "Bengaluru",
    title: "Weekend breakfast launch — 3 food creators",
    story: "Saturday shoot. Reel Sunday 10am. Meal included.",
    budget: "₹3,500 + meal", when: "Post by Sun 10am", filled: 2, slots: 3,
    outcome: "Last launch reel: 74k views, 40+ walk-ins before noon",
    cta: "View the brief", action: "briefs",
  },
  {
    brand: "ByteKart Electronics", category: "Tech", city: "Bengaluru",
    title: "Sub-₹15k phone launch — honest demo reels",
    story: "Unbox + honest 48-hour review.",
    budget: "₹4,500 / reel", when: "Closes tomorrow", filled: 2, slots: 3,
    outcome: "Previous gadget reel drove 112 WhatsApp enquiries",
    cta: "Find tech creators", action: "pick", pickCity: "", pickCategory: "Tech",
  },
  {
    brand: "Namma Weaves Studio", category: "Fashion", city: "Bengaluru",
    title: "Sankranti saree drop — festive styling reels",
    story: "Style one saree. Catalogue story.",
    budget: "₹3,000 / reel", when: "Shoot this week", filled: 2, slots: 4,
    outcome: "Dasara series sold out 3 designs in 4 days",
    cta: "View the brief", action: "briefs",
  },
  {
    brand: "GlowNest Salon", category: "Beauty", city: "Bengaluru",
    title: "Bridal trial offer — salon honesty reels",
    story: "Bridal trial + paid reel.",
    budget: "₹1,800 + trial", when: "Weekday slots", filled: 3, slots: 5,
    outcome: "Bridal bookings up 30% after the last trial reel",
    cta: "Find beauty creators", action: "pick", pickCity: "Bengaluru", pickCategory: "Beauty",
  },
  {
    brand: "Tungabhadra Stays", category: "Travel", city: "Bengaluru",
    title: "Weekend stay — barter + cash",
    story: "Stay for two + ₹2,000.",
    budget: "Stay + ₹2,000", when: "Pick your date", filled: 1, slots: 2,
    outcome: "Weekend rooms now book out 2 weeks ahead",
    cta: "View the brief", action: "briefs",
  },
  {
    brand: "City Mall Events", category: "Lifestyle", city: "Bengaluru",
    title: "Christmas activation — giant Santa reel",
    story: "Mall walkthrough. Post by 7pm.",
    budget: "₹3,500 / reel", when: "Event day · 7pm post", filled: 4, slots: 5,
    outcome: "Trial reel crossed 60k views in the first evening",
    cta: "See it in the tracker", action: "deals",
  },
];

/* ---------------- Activation checklist: path to first deal ---------------- */
function Scenarios({ data, role, onPick, onBriefs, onDeals }: {
  data: import("./lib").State; role: Role;
  onPick: (city: string, category: string) => void; onBriefs: () => void; onDeals: () => void;
}) {
  return (
    <section className="pair-host mt-10" aria-label="Business scenarios in the Chamber">
      <PairArtSet pair={11} top="-62px" right="230px" />
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="font-display text-2xl font-bold">Gigs this week</h2>
          <p className="mt-1 max-w-2xl text-sm text-[var(--dim)]">
            Budgets, deadlines, outcomes.
          </p>
        </div>
        <button type="button" onClick={onBriefs}
          className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-sm font-bold">
          All gigs →
        </button>
      </div>
      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {SCENARIOS.map((sc, i) => {
          const faces = data.creators
            .filter((c) => c.category === sc.category || c.city === sc.city)
            .slice(0, 4).map((c) => c.name);
          const pct = Math.round((sc.filled / sc.slots) * 100);
          return (
            <article key={sc.title} className="card-lift rise flex flex-col overflow-hidden rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)]"
              style={{ animationDelay: `${i * 70}ms` }}>
              <div className="relative">
                <CategoryArt category={sc.category} seed={sc.brand} className="h-[68px] w-full" iconSize={32} />
                <span className="absolute bottom-2 left-3 inline-flex items-center gap-1 rounded-full bg-black/45 px-2 py-0.5 text-xs font-bold text-white backdrop-blur-sm">
                  <MapPin size={11} /> {sc.city}
                </span>
                <span className="absolute bottom-2 right-3 inline-flex items-center gap-1 rounded-full bg-black/45 px-2 py-0.5 text-xs font-bold text-white backdrop-blur-sm">
                  <CalendarClock size={11} /> {sc.when}
                </span>
              </div>
              <div className="flex flex-1 flex-col gap-2 p-4">
                <div className="flex items-center gap-2.5">
                  <BrandLogo name={sc.brand} category={sc.category} size={38} />
                  <div className="min-w-0">
                    <h3 className="font-display text-[15px] font-bold leading-tight">{sc.brand}</h3>
                    <p className="text-xs font-semibold text-[var(--dim)]">{sc.category} · {sc.city}</p>
                  </div>
                  <span className="font-mono2 ml-auto shrink-0 text-sm font-bold" style={{ color: "var(--accent)" }}>{sc.budget}</span>
                </div>
                <h4 className="font-display font-bold leading-snug">{sc.title}</h4>
                <p className="text-sm leading-relaxed text-[var(--dim)]">{sc.story}</p>
                <p className="inline-flex items-start gap-1.5 rounded-xl px-3 py-2 text-[13px] font-semibold"
                  style={{ background: "var(--green-soft)", color: "var(--green)" }}>
                  <TrendingUp size={15} className="mt-0.5 shrink-0" /> {sc.outcome}
                </p>
                <div className="mt-auto pt-1">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span>{sc.filled} of {sc.slots} slots filled</span>
                    <span className="text-[var(--dim)]">{sc.slots - sc.filled} left</span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[var(--surface2)]">
                    <div className="bar-animated h-full rounded-full"
                      style={{ width: `${pct}%`, background: sc.slots - sc.filled <= 1 ? "var(--rose)" : "var(--green)" }} />
                  </div>
                  <div className="mt-3 flex items-center gap-2.5">
                    <AvatarStack names={faces} size={28} />
                    <button type="button"
                      onClick={() => sc.action === "briefs" ? onBriefs()
                        : sc.action === "deals" ? onDeals()
                        : onPick(sc.pickCity ?? "", sc.pickCategory ?? "")}
                      className="ml-auto rounded-xl px-3.5 py-2 text-sm font-bold"
                      style={{ background: "var(--accent)", color: "var(--on-accent)" }}>
                      {role === "CR" && sc.action === "briefs" ? "Apply — free" : sc.cta}
                    </button>
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}


/* Founder vision — no card, just the selected vision, set large.
   Professional statement block: eyebrow, vision, attribution. */
function FounderVision() {
  return (
    <section className="mt-14 lg:mt-20" aria-label="Founder vision">
      <div className="rise mx-auto max-w-4xl px-2 py-4 text-center lg:py-6">
        <p className="eyebrow founder-vision-eyebrow">Founder vision</p>
        <blockquote className="mt-5">
          <h2 className="founder-vision-text font-display font-extrabold [text-wrap:balance]">
            One chamber. Every creator. Every brand.{" "}
            <span className="serif-accent grad-text">Growing together.</span>
          </h2>
          <footer className="mt-7 flex items-center justify-center gap-3 sm:gap-3.5">
            <span aria-hidden className="h-px w-6 shrink-0 sm:w-10" style={{ background: "var(--border)" }} />
            <p className="whitespace-nowrap text-[13px] font-extrabold sm:text-sm">
              Raghuveer{" "}
              <span className="font-semibold text-[var(--dim)]">· Founder, Chamber of Creators</span>
            </p>
            <span aria-hidden className="h-px w-6 shrink-0 sm:w-10" style={{ background: "var(--border)" }} />
          </footer>
        </blockquote>
      </div>
    </section>
  );
}

/* Account safety — honest version of the reference pattern: Instagram
   linking is optional and permission-based, Chamber never asks for or
   stores a password, and prototype linking is labelled simulated. */

/* About Us — dedicated page in the locked design language (dark hero
   panel, premium cards, honest-model panel, founder note, trust strip,
   final CTA). Reached from the web menu, the How-it-works dropdown,
   the footer Company column and the mobile drawer. */
function AboutChamber({ signedIn, role, onJoinRole, onFind, onBriefs, onPricing, onFreeTools, onTrust }: {
  signedIn: boolean; role: Role; onJoinRole: (r: Role) => void;
  onFind: () => void; onBriefs: () => void; onPricing: () => void;
  onFreeTools: () => void; onTrust: () => void;
}) {
  const why = [
    { icon: Search, title: "Finding talent was guesswork",
      text: "Proof and prices hid in DMs." },
    { icon: Wallet, title: "Middlemen took the margin",
      text: "Creators got less. Brands paid more. Nobody smiled." },
    { icon: MapPin, title: "Talent is everywhere",
      text: "Your best creator may live two streets away." },
  ];
  const trust = [
    { icon: Lock, title: "Contact stays masked", text: "Hidden until deal confirmation." },
    { icon: BadgeCheck, title: "Proof, upfront", text: "Reach or portfolio, rates upfront." },
    { icon: Wallet, title: "Pay direct", text: "Brand to creator by UPI. 0% commission." },
    { icon: Handshake, title: "Deals in writing", text: "Terms agreed before work starts." },
  ];
  return (
    <div id="about-chamber">
      <section className="dark-panel full-bleed full-bleed-pad scroll-mt-24 rounded-[2rem] px-5 py-10 sm:rounded-[2.75rem] sm:px-10 sm:py-14 lg:py-16" aria-label="About Chamber of Creators">
        <div className="page-inner">
          <span aria-hidden className="ghost-word -right-4 top-2 text-[7.5rem] sm:text-[11rem] lg:text-[13rem]">ABOUT</span>
          <div className="grid items-center gap-8 lg:grid-cols-[1.15fr_0.85fr] lg:gap-12">
          <div className="rise">
            <p className="eyebrow">About Chamber of Creators</p>
            <h1 className="mt-3 font-display text-[2.6rem] font-extrabold leading-[0.98] sm:text-6xl lg:text-[4.35rem]">
              Local talent deserves<br /><span className="serif-accent grad-text text-[1.12em]">local clients.</span>
            </h1>
            <p className="mt-4 max-w-2xl text-base font-medium leading-relaxed text-[var(--dim)] sm:text-lg">
              Every creator. Every brand. Nobody in the middle taking a cut.
            </p>
            <div className="mt-6 flex flex-wrap gap-2.5">
              {signedIn ? (
                <>
                  <button type="button" onClick={onFreeTools}
                    className="cta-gradient w-full rounded-full px-6 py-3.5 text-sm font-extrabold sm:w-auto">Try tools →</button>
                  <button type="button" onClick={role === "BR" ? onFind : onBriefs}
                    className="w-full rounded-full border border-[var(--border)] bg-[var(--surface)] px-6 py-3.5 text-sm font-extrabold sm:w-auto">
                    {role === "BR" ? "Find creators" : "Find gigs"}
                  </button>
                </>
              ) : (
                <>
                  <button type="button" onClick={() => onJoinRole("CR")}
                    className="cta-gradient w-full rounded-full px-6 py-3.5 text-sm font-extrabold sm:w-auto">Sign up & get hired →</button>
                  <button type="button" onClick={() => onJoinRole("BR")}
                    className="w-full rounded-full border border-[var(--border)] bg-[var(--surface)] px-6 py-3.5 text-sm font-extrabold sm:w-auto">Post a gig — free</button>
                </>
              )}
            </div>
          </div>
          <aside className="premium-surface rise rounded-[1.75rem] p-5 lg:p-6" aria-label="The Chamber promise" style={{ animationDelay: "120ms" }}>
            <p className="eyebrow">The Chamber promise</p>
            <div className="mt-2 divide-y divide-[var(--border)]">
              {([
                { icon: Wallet, title: "Free core — ₹0", text: "Apply and post — free." },
                { icon: Handshake, title: "0% commission", text: "Creators keep 100%." },
                { icon: Lock, title: "Contact stays masked", text: "Unlocks after deal confirmation." },
              ]).map((row) => (
                <div key={row.title} className="flex items-start gap-3.5 py-4">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl"
                    style={{ background: "var(--green-soft)", color: "var(--green)" }}>
                    <row.icon size={20} />
                  </span>
                  <div className="min-w-0">
                    <p className="font-display text-base font-extrabold">{row.title}</p>
                    <p className="mt-0.5 text-sm leading-relaxed text-[var(--dim)]">{row.text}</p>
                  </div>
                </div>
              ))}
            </div>
          </aside>
          </div>
        </div>
      </section>

      <section className="pair-host mt-12 lg:mt-16" aria-label="Who we are">
        <PairArtSet pair={1} top="-72px" />
        <div className="grid items-start gap-6 lg:grid-cols-[1.1fr_0.9fr] lg:gap-12">
          <div className="rise">
            <p className="eyebrow">Who we are</p>
            <h2 className="mt-2 font-display text-4xl font-extrabold leading-[1.02] sm:text-5xl">
              India&rsquo;s chamber for creators <span className="serif-accent grad-text">&amp; brands.</span>
            </h2>
            <p className="mt-3 max-w-2xl text-base leading-relaxed text-[var(--dim)]">
              We bring individual creators — designers, photographers, videographers,
              editors, artists and reel creators — together with shops, cafés,
              salons, boutiques and startups. One trusted place to find work, hire
              talent and grow together — like neighbours, not strangers in DMs.
            </p>
            <p className="mt-3 font-display text-base font-extrabold">
              Our vision: <span className="serif-accent grad-text text-[1.15em]">building India&rsquo;s biggest creator community.</span>
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-1">
            {([
              { icon: ShieldCheck, title: "Trust first", text: "Proof upfront. Contact masked." },
              { icon: Wallet, title: "0% commission", text: "Creators keep 100%." },
              { icon: Handshake, title: "Growing together", text: "One community, both sides." },
            ]).map((row, i) => (
              <article key={row.title} className="rise flex items-start gap-3.5 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4"
                style={{ animationDelay: `${i * 90}ms` }}>
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl"
                  style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
                  <row.icon size={20} />
                </span>
                <div className="min-w-0">
                  <h3 className="font-display text-base font-extrabold">{row.title}</h3>
                  <p className="mt-0.5 text-sm leading-relaxed text-[var(--dim)]">{row.text}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="pair-host mt-12 lg:mt-16" aria-label="Why Chamber exists">
        <PairArtSet pair={5} top="-16px" />
        <p className="eyebrow">Why we exist</p>
        <h2 className="mt-2 font-display text-4xl font-extrabold leading-[1.02] sm:text-5xl">
          Lost in DMs
        </h2>
        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          {why.map((w, i) => (
            <article key={w.title} className="rise rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5"
              style={{ animationDelay: `${i * 90}ms` }}>
              <div className="flex items-start justify-between">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl"
                  style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
                  <w.icon size={21} />
                </span>
                <span aria-hidden className="step-numeral text-5xl">0{i + 1}</span>
              </div>
              <h3 className="mt-3 font-display text-lg font-bold">{w.title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">{w.text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="pair-host mt-12 lg:mt-16" aria-label="Who Chamber is for">
        <PairArtSet pair={10} top="-16px" />
        <p className="eyebrow">Who it's for</p>
        <h2 className="mt-2 font-display text-4xl font-extrabold leading-[1.02] sm:text-5xl">
          Both sides of the counter
        </h2>
        <div className="mt-5 grid gap-3 lg:grid-cols-2">
          {([
            { r: "CR" as Role, title: "For creators", cta: "Sign up & get hired",
              points: [
                "Every craft welcome",
                "One C-Card link",
                "Apply free. Keep 100%.",
              ] },
            { r: "BR" as Role, title: "For brands", cta: "Post a gig — free",
              points: [
                "Any business",
                "Post free. Shortlist fast.",
                "Proof upfront. Contact masked.",
              ] },
          ]).map((card) => (
            <article key={card.r} className="premium-surface card-lift flex flex-col rounded-[1.75rem] p-5 lg:p-6">
              <h3 className="font-display text-[22px] font-extrabold">{card.title}</h3>
              <ul className="mt-3 space-y-2">
                {card.points.map((point) => (
                  <li key={point} className="flex gap-2 text-sm font-semibold leading-relaxed text-[var(--dim)]">
                    <Check size={16} className="mt-0.5 shrink-0" style={{ color: "var(--green)" }} />{point}
                  </li>
                ))}
              </ul>
              <span aria-hidden className="min-h-4 flex-1" />
              <button type="button" onClick={() => (signedIn ? (card.r === "CR" ? onBriefs() : onFind()) : onJoinRole(card.r))}
                className="cta-gradient mt-4 w-full rounded-full px-5 py-3.5 text-sm font-extrabold sm:w-auto">
                {signedIn ? (card.r === "CR" ? "See open gigs →" : "Find creators →") : `${card.cta} →`}
              </button>
            </article>
          ))}
        </div>
      </section>

      <section className="dark-panel full-bleed full-bleed-pad mt-16 rounded-[2rem] px-5 py-9 sm:rounded-[2.75rem] sm:px-8 sm:py-12 lg:py-16" aria-label="How Chamber makes money">
        <div className="page-inner">
          <p className="eyebrow">The honest model</p>
          <h2 className="mt-2 font-display text-4xl font-extrabold leading-[1.02] sm:text-5xl">
            Free core. <span className="serif-accent grad-text">0% commission.</span>
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--dim)]">
            Membership if you grow. Commission? Never.
          </p>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            {([
              ["Free core — ₹0", "C-Card, gigs, deal sheets, tools."],
              ["0% commission", "Direct UPI, brand to creator."],
              ["Membership, when you grow", "Optional. Full details on the Pricing page."],
            ] as [string, string][]).map(([title, text]) => (
              <article key={title} className="premium-surface rounded-[1.75rem] p-5">
                <h3 className="font-display text-lg font-bold">{title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">{text}</p>
              </article>
            ))}
          </div>
          <button type="button" onClick={onPricing}
            className="mt-5 text-sm font-extrabold underline underline-offset-4" style={{ color: "var(--accent)" }}>
            See pricing →
          </button>
        </div>
      </section>

      <FounderVision />

      <section className="mt-12 lg:mt-16" aria-label="Trust and safety">
        <p className="eyebrow">Trust &amp; safety</p>
        <h2 className="mt-2 font-display text-4xl font-extrabold leading-[1.02] sm:text-5xl">
          Safe for both sides
        </h2>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {trust.map((item, i) => (
            <article key={item.title} className="rise rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5"
              style={{ animationDelay: `${i * 90}ms` }}>
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl"
                style={{ background: "var(--green-soft)", color: "var(--green)" }}>
                <item.icon size={21} />
              </span>
              <h3 className="mt-3 font-display text-lg font-bold">{item.title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">{item.text}</p>
            </article>
          ))}
        </div>
        <p className="mt-4 flex flex-wrap items-center gap-3 rounded-3xl px-5 py-4 text-sm font-semibold leading-relaxed"
          style={{ background: "var(--green-soft)", color: "var(--text)" }}>
          <ShieldCheck size={18} className="shrink-0" style={{ color: "var(--green)" }} />
          <span className="min-w-0 flex-1">Report, block and dispute rules built in.</span>
          <button type="button" onClick={onTrust}
            className="shrink-0 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-sm font-extrabold">
            How trust works
          </button>
        </p>
      </section>

      <section className="dark-panel full-bleed full-bleed-pad mt-16 px-5 py-12 text-center sm:px-10 sm:py-16 lg:py-24" aria-label={signedIn ? "Start using Chamber" : "Join Chamber"}>
        <div className="relative z-[2]">
          <h2 className="mx-auto max-w-5xl font-display text-4xl font-extrabold leading-[1.02] sm:text-6xl lg:text-7xl">
            Your next client is closer than your chai stall.
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-sm font-semibold leading-relaxed opacity-90">
            {signedIn
              ? "Keep 100%. Bring your talent — we’ll bring the introductions."
              : "Sign up free. Keep 100%. Bring your talent — we’ll bring the introductions."}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            {signedIn ? (
              <>
                <button type="button" onClick={role === "BR" ? onFind : onBriefs}
                  className="cta-gradient rounded-full px-6 py-3.5 text-sm font-extrabold">
                  {role === "BR" ? "Find creators →" : "Find gigs →"}
                </button>
              </>
            ) : (
              <>
                <button type="button" onClick={() => onJoinRole("CR")}
                  className="cta-gradient rounded-full px-6 py-3.5 text-sm font-extrabold">Sign up & get hired →</button>
                <button type="button" onClick={() => onJoinRole("BR")}
                  className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-6 py-3.5 text-sm font-extrabold text-[var(--text)]">Post a gig — free</button>
              </>
            )}
            <button type="button" onClick={onFreeTools}
              className="rounded-full border border-[var(--border)] px-6 py-3.5 text-sm font-extrabold text-[var(--text)]">Try free tools</button>
          </div>
        </div>
      </section>
    </div>
  );
}

function HowStepPreview({ side, index }: { side: Role; index: number }) {
  const cr = side === "CR";
  const screenLabel = ["Sign up", "Verify", "Find", "Deal sheet", cr ? "Get paid" : "Pay direct"][index] ?? "Chamber";
  const rowCls = "flex items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-3";
  const chip = (text: string, green = false) => (
    <span className="shrink-0 rounded-full px-2.5 py-1 text-[11px] font-extrabold"
      style={green
        ? { background: "var(--green-soft)", color: "var(--green)" }
        : { background: "var(--accent-soft)", color: "var(--accent)" }}>{text}</span>
  );
  const avatar = (initial: string, tone: string) => (
    <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-display text-sm font-extrabold text-white"
      style={{ background: tone }}>{initial}</span>
  );
  return (
    <div aria-hidden className="relative mx-auto h-[464px] w-full max-w-[520px] sm:h-[460px]">
      <div className="flex h-full flex-col rounded-[1.9rem] border border-[var(--border)] bg-[var(--surface)] p-3 shadow-[var(--elev-2)] sm:p-4">
        <div className="flex items-center gap-2.5 px-1 pb-3">
          <span className="cta-gradient flex h-8 w-8 items-center justify-center rounded-[10px] font-display text-base font-extrabold">C</span>
          <span className="min-w-0 flex-1 truncate font-display text-sm font-extrabold">Chamber of Creators</span>
          {chip(screenLabel)}
        </div>
        <div key={`${side}-${index}`} className="view-enter flex min-h-0 flex-1 flex-col gap-2.5 overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4">
          {index === 0 && (<>
            <p className="font-display text-xl font-extrabold">{cr ? "Sign up as creator" : "Sign up as brand"}</p>
            <p className="-mt-1 text-[13px] font-semibold text-[var(--dim)]">Phone verified once by SMS. Login with password. Free forever.</p>
            <div className={rowCls}>
              <span className="text-sm font-extrabold">+91</span>
              <span className="flex-1 tracking-[0.18em] text-[var(--dim)]">••••• •••••</span>
              {chip("SMS once")}
            </div>
            <div className="flex gap-2">
              {["•", "•", "•", "•"].map((d, i) => (
                <span key={i} className="flex h-12 flex-1 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--bg)] font-display text-lg font-extrabold"
                  style={i === 0 ? { borderColor: "var(--accent)", color: "var(--accent)" } : undefined}>{d}</span>
              ))}
            </div>
            <div className={rowCls}>
              <IdCard size={18} style={{ color: "var(--accent)" }} />
              <span className="min-w-0 flex-1 whitespace-nowrap text-[11.5px] font-bold">chamberofcreators.in/@{cr ? "yourhandle" : "yourbrand"}</span>
              <Check size={17} style={{ color: "var(--green)" }} />
            </div>
            <span aria-hidden className="min-h-2 flex-1" />
            <span className="cta-gradient flex items-center justify-center rounded-full px-5 py-3.5 text-sm font-extrabold">Sign up →</span>
          </>)}
          {index === 1 && (<>
            <p className="font-display text-xl font-extrabold">Show your proof</p>
            <p className="-mt-1 text-[13px] font-semibold text-[var(--dim)]">Trust before the first deal.</p>
            <div className={rowCls}>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
                <Instagram size={19} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-extrabold">Instagram linked</span>
                <span className="block truncate text-xs font-semibold text-[var(--dim)]">@{cr ? "yourhandle" : "yourbrand"} · verified insights</span>
              </span>
              <BadgeCheck size={20} style={{ color: "var(--green)" }} />
            </div>
            <div className="grid grid-cols-3 gap-2">
              {["linear-gradient(140deg,#ea580c,#f97316)", "linear-gradient(140deg,#262626,#ea580c)", "linear-gradient(140deg,#404040,#a3a3a3)"].map((bg, i) => (
                <span key={i} className="flex h-16 items-end rounded-2xl p-2 text-[11px] font-extrabold text-white" style={{ background: bg }}>
                  {cr ? ["Reel", "Shoot", "Design"][i] : ["Store", "Menu", "Offer"][i]}
                </span>
              ))}
            </div>
            <div className={rowCls}>
              <ShieldCheck size={19} style={{ color: "var(--green)" }} />
              <span className="flex-1 text-sm font-extrabold">{cr ? "Portfolio-verified" : "Brand verified"}</span>
              {chip("Trusted", true)}
            </div>
            <span aria-hidden className="min-h-2 flex-1" />
            <p className="flex items-center gap-2 text-[13px] font-semibold text-[var(--dim)]">
              <Lock size={15} /> Contact stays masked until deal confirmation.
            </p>
          </>)}
          {index === 2 && (<>
            <div className="flex items-center gap-2.5 rounded-full border border-[var(--border)] bg-[var(--bg)] px-4 py-3">
              <Search size={17} style={{ color: "var(--accent)" }} />
              <span className="flex-1 truncate text-[13px] font-semibold text-[var(--dim)]">
                {cr ? "Search gigs — craft, area, budget" : "Search creators — craft, area, language"}
              </span>
            </div>
            {(cr
              ? [
                  { a: "C", tone: "linear-gradient(140deg,#ea580c,#f97316)", title: "Weekend café reel", sub: "Café · Indiranagar", meta: "₹3,500" },
                  { a: "B", tone: "linear-gradient(140deg,#262626,#ea580c)", title: "Festive lookbook shoot", sub: "Boutique · Jayanagar", meta: "₹8,000" },
                  { a: "S", tone: "linear-gradient(140deg,#404040,#a3a3a3)", title: "Salon offer poster", sub: "Salon · Koramangala", meta: "₹2,500" },
                ]
              : [
                  { a: "D", tone: "linear-gradient(140deg,#262626,#ea580c)", title: "Designer · Indiranagar", sub: "Logo, menu, brand kit", meta: "★ 5.0" },
                  { a: "P", tone: "linear-gradient(140deg,#404040,#a3a3a3)", title: "Photographer · Koramangala", sub: "Food & product shoots", meta: "★ 4.9" },
                  { a: "R", tone: "linear-gradient(140deg,#ea580c,#f97316)", title: "Reel creator · HSR Layout", sub: "Kannada · local audience", meta: "★ 4.8" },
                ]).map((card) => (
              <div key={card.title} className={rowCls}>
                {avatar(card.a, card.tone)}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-extrabold">{card.title}</span>
                  <span className="block truncate text-xs font-semibold text-[var(--dim)]">{card.sub}</span>
                </span>
                {chip(card.meta)}
                <Bookmark size={17} className="shrink-0 text-[var(--dim)]" />
              </div>
            ))}
            <span aria-hidden className="min-h-2 flex-1" />
            <p className="flex items-center gap-2 text-[13px] font-semibold text-[var(--dim)]">
              <MapPin size={15} style={{ color: "var(--accent)" }} /> Nearby first. Proof and prices upfront.
            </p>
          </>)}
          {index === 3 && (<>
            <div className="flex items-center justify-between gap-3">
              <p className="font-display text-xl font-extrabold">Deal sheet</p>
              {chip("In writing", true)}
            </div>
            {([
              ["Work", cr ? "1 reel + 2 stories" : "Menu shoot + 10 photos"],
              ["Deadline", "Saturday, 6 pm"],
              ["Amount", cr ? "₹3,500" : "₹8,000"],
              ["Revisions", "2 rounds included"],
            ] as [string, string][]).map(([label, value]) => (
              <div key={label} className="flex items-center justify-between gap-3 border-b border-[var(--border)] px-1 py-2.5 last:border-0">
                <span className="text-[13px] font-semibold text-[var(--dim)]">{label}</span>
                <span className="text-right text-sm font-extrabold">{value}</span>
              </div>
            ))}
            <div className={rowCls}>
              <Lock size={17} style={{ color: "var(--green)" }} />
              <span className="flex-1 text-[13px] font-bold">Contact unlocks on confirmation</span>
              <span className="tracking-[0.14em] text-[var(--dim)]">+91 •••••</span>
            </div>
            <span aria-hidden className="min-h-2 flex-1" />
            <span className="cta-gradient flex items-center justify-center rounded-full px-5 py-3.5 text-sm font-extrabold">Confirm deal →</span>
          </>)}
          {index === 4 && (<>
            <p className="font-display text-xl font-extrabold">{cr ? "Payment received" : "Pay direct"}</p>
            <p className="-mt-1 text-[13px] font-semibold text-[var(--dim)]">
              {cr ? "Straight to your UPI. No cut." : "Straight to the creator. No markup."}
            </p>
            <div className="rounded-3xl px-5 py-5 text-center" style={{ background: "var(--green-soft)" }}>
              <p className="font-mono2 text-4xl font-bold">{cr ? "₹3,500" : "₹8,000"}</p>
              <p className="mt-1 text-[13px] font-extrabold" style={{ color: "var(--green)" }}>0% commission · {cr ? "you keep 100%" : "creator keeps 100%"}</p>
            </div>
            <div className={rowCls}>
              <Wallet size={19} style={{ color: "var(--accent)" }} />
              <span className="flex-1 text-sm font-extrabold">UPI · {cr ? "yourname@upi" : "creator@upi"}</span>
              {chip(cr ? "Paid ✓" : "Direct", true)}
            </div>
            <div className={rowCls}>
              <ShieldCheck size={19} style={{ color: "var(--green)" }} />
              <span className="flex-1 text-[13px] font-bold">First deal? Agree a 50% advance.</span>
            </div>
            <span aria-hidden className="min-h-2 flex-1" />
            <span className="cta-gradient flex items-center justify-center rounded-full px-5 py-3.5 text-sm font-extrabold">
              {cr ? "Done — keep 100% ✓" : "Pay by UPI →"}
            </span>
          </>)}
        </div>
      </div>
    </div>
  );
}

function HowItWorks({ role, lang }: { role: Role; lang: Lang }) {
  const t = STRINGS[lang];
  const [side, setSide] = useState<Role>(role);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [holding, setHolding] = useState(false);
  const [reduced] = useState(() =>
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const swipeStart = useRef<{ x: number; onButton: boolean } | null>(null);
  useEffect(() => { setSide(role); setIndex(0); }, [role]);
  const steps = side === "CR"
    ? [
        { icon: IdCard, title: "Sign up", text: "Phone verified once by SMS, password set, handle claimed. Done before your chai cools." },
        { icon: BadgeCheck, title: "Verify your proof", text: "Link Instagram or show your best work. Proof beats promises." },
        { icon: Compass, title: "Find nearby gigs", text: "Clear budgets, nearby gigs. Applying is free — always." },
        { icon: Handshake, title: "Confirm the deal", text: "Work, deadline and price — in writing." },
        { icon: Wallet, title: "Get paid direct", text: "Straight to your UPI. 0% cut, 100% yours." },
      ]
    : [
        { icon: IdCard, title: "Sign up", text: "Phone verified once by SMS, password set, brand ready. Done before your chai cools." },
        { icon: BadgeCheck, title: "Verify your brand", text: "Link Instagram, so creators know you’re real." },
        { icon: Compass, title: "Find local creators", text: "Proof, prices and area upfront. No agency bill." },
        { icon: Handshake, title: "Confirm the deal", text: "Work, deadline and price — in writing." },
        { icon: Wallet, title: "Pay direct", text: "Straight to the creator by UPI. 0% commission." },
      ];
  const step = steps[index] ?? { icon: IdCard, title: "Sign up", text: "Phone verified once. Free forever." };
  const go = (next: number, manual = true) => {
    setIndex(((next % steps.length) + steps.length) % steps.length);
    if (manual) setPaused(true);
  };
  useEffect(() => {
    if (paused || holding || reduced) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) setIndex((i) => (i + 1) % steps.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [paused, holding, reduced, steps.length]);
  return (
    <section id="how-it-works" data-spy="how" className="pair-host mt-12 scroll-mt-28 lg:mt-20" aria-label={t.howTitle}>
      <PairArtSet pair={4} top="-18px" right="248px" />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Simple, both sides</p>
          <h2 className="mt-2 font-display text-4xl font-extrabold leading-[1.02] sm:text-5xl">{t.howTitle}</h2>
        </div>
        <div className="flex rounded-full border border-[var(--border)] bg-[var(--surface)] p-1" role="group" aria-label="How it works for">
          {(["CR", "BR"] as Role[]).map((r) => (
            <button key={r} type="button" aria-pressed={side === r}
              onClick={() => { setSide(r); setIndex(0); setPaused(true); }}
              className="rounded-full px-4 py-2.5 text-sm font-extrabold"
              style={side === r ? { background: "var(--accent)", color: "#fff" } : { color: "var(--dim)" }}>
              {r === "CR" ? t.creator : t.brand}
            </button>
          ))}
        </div>
      </div>

      <div role="region" aria-roledescription="carousel" aria-label={`${t.howTitle} — ${side === "CR" ? t.creator : t.brand} steps`}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") { e.preventDefault(); go(index + 1); }
          else if (e.key === "ArrowLeft") { e.preventDefault(); go(index - 1); }
          else if (e.key === "Home") { e.preventDefault(); go(0); }
          else if (e.key === "End") { e.preventDefault(); go(steps.length - 1); }
        }}
        onMouseEnter={() => setHolding(true)}
        onMouseLeave={() => setHolding(false)}
        onFocus={() => setHolding(true)}
        onBlur={() => setHolding(false)}
        onPointerDown={(e) => {
          setHolding(true);
          swipeStart.current = { x: e.clientX, onButton: !!(e.target as HTMLElement).closest("button") };
        }}
        onPointerCancel={() => { swipeStart.current = null; setHolding(false); }}
        onPointerUp={(e) => {
          setHolding(false);
          const start = swipeStart.current;
          swipeStart.current = null;
          if (!start || start.onButton) return;
          const dx = e.clientX - start.x;
          if (dx <= -48) go(index + 1);
          else if (dx >= 48) go(index - 1);
        }}
        className="premium-surface mt-5 touch-pan-y select-none rounded-[2rem] p-4 sm:p-6 lg:p-8">
        <div className="grid items-center gap-6 lg:grid-cols-2 lg:gap-10">
          <HowStepPreview side={side} index={index} />
          <div className="flex h-[324px] flex-col overflow-hidden sm:h-[300px] lg:h-[460px]">
            <div key={`${side}-${index}`} className="view-enter" aria-live="polite" aria-atomic="true">
              <p className="font-mono2 text-[13px] font-bold uppercase tracking-[0.18em]" style={{ color: "var(--accent)" }}>
                Step {index + 1} <span className="text-[var(--dim)]">of {steps.length}</span>
              </p>
              <span className="mt-4 flex h-12 w-12 items-center justify-center rounded-2xl"
                style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
                <step.icon size={23} />
              </span>
              <h3 className="mt-3 font-display text-3xl font-extrabold leading-[1.05] sm:text-4xl">{step.title}</h3>
              <p className="mt-2 max-w-md text-base leading-relaxed text-[var(--dim)]">{step.text}</p>
            </div>
            <span aria-hidden className="min-h-6 flex-1" />
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center" role="group" aria-label="Choose step">
                {steps.map((s, i) => (
                  <button key={s.title} type="button" onClick={() => go(i)}
                    aria-label={`Go to step ${i + 1}: ${s.title}`}
                    aria-current={i === index ? "step" : undefined}
                    className="flex items-center px-1">
                    <span aria-hidden className="block h-2.5 rounded-full transition-all duration-300"
                      style={i === index
                        ? { width: 32, background: "var(--grad)" }
                        : { width: 10, background: "var(--border)" }} />
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setPaused((p) => !p)}
                  aria-label={paused ? "Resume automatic steps" : "Pause automatic steps"}
                  aria-pressed={paused}
                  className="flex h-11 w-11 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)]">
                  {paused ? <Play size={17} /> : <Pause size={17} />}
                </button>
                <button type="button" onClick={() => go(index - 1)} aria-label="Previous step"
                  className="flex h-11 w-11 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)]">
                  <ChevronLeft size={19} />
                </button>
                <button type="button" onClick={() => go(index + 1)} aria-label="Next step"
                  className="cta-gradient flex h-11 w-11 items-center justify-center rounded-full">
                  <ChevronRight size={19} />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
      <p className="phone-secondary mt-4 flex items-start gap-2 rounded-3xl px-5 py-4 text-sm font-semibold leading-relaxed"
        style={{ background: "var(--green-soft)", color: "var(--text)" }}>
        <ShieldCheck size={18} className="mt-0.5 shrink-0" style={{ color: "var(--green)" }} />
        {t.paymentPlain}
      </p>
    </section>
  );
}

function Compare({ data, onRemove, onOpen, onDeal, onDiscover, isPro = false, onUpgrade }: {
  data: import("./lib").State; isPro?: boolean; onUpgrade?: () => void;
  onRemove: (id: number) => void; onOpen: (c: Creator) => void;
  onDeal: (c: Creator) => void; onDiscover: () => void;
}) {
  const list = data.creators.filter((c) => data.shortlist.includes(c.id));
  if (!list.length) {
    return (
      <section className="py-10 text-center">
        <SceneIllustration variant="search" className="mx-auto h-32 w-52" />
        <h1 className="mt-2 font-display text-2xl font-bold">Compare saved creators</h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-[var(--dim)]">
          Save creators to compare them here.
        </p>
        <button type="button" onClick={onDiscover}
          className="mt-4 rounded-xl px-4 py-2.5 text-sm font-bold"
          style={{ background: "var(--accent)", color: "var(--on-accent)" }}>Browse creators</button>
      </section>
    );
  }
  const rows: { label: string; value: (c: Creator) => string; best?: (cs: Creator[]) => number }[] = [
    { label: "Craft", value: (c) => c.craft },
    { label: "Services", value: (c) => c.services.join(", ") || "—" },
    { label: "Proof", value: (c) => c.verifiedKind === "instagram" ? "Instagram-linked" : "Portfolio-verified" },
    { label: "Score", value: (c) => String(c.organicScore), best: (cs) => Math.max(...cs.map((c) => c.organicScore)) },
    { label: "Starting rate", value: (c) => inr(lowestRate(c)), best: (cs) => Math.min(...cs.map((c) => lowestRate(c))) },
    { label: "Rate card", value: (c) => c.serviceRates.map((r) => `${r.label} ${inr(r.price)}`).join(" · ") || inr(c.reelPrice) },
    { label: "Area", value: (c) => c.area ? `${c.area}, ${c.city}` : c.city },
    { label: "Barter", value: (c) => (c.barter ? "Yes" : "No") },
    { label: "Followers", value: (c) => c.verifiedKind === "instagram" ? compact(c.followers) : "Portfolio proof" },
    { label: "7-day reach", value: (c) => compact(c.reach7d), best: (cs) => Math.max(...cs.map((c) => c.reach7d)) },
    { label: "Engagement", value: (c) => `${c.engagement}%` },
    { label: "Rating", value: (c) => `${c.rating.toFixed(1)} ★`, best: (cs) => Math.max(...cs.map((c) => c.rating)) },
    { label: "Gigs completed", value: (c) => String(c.collabs) },
    { label: "Response time", value: (c) => `~${c.responseHrs}h`, best: (cs) => Math.min(...cs.map((c) => c.responseHrs)) },
    { label: "Availability", value: (c) => c.availability },
    { label: "Audience", value: (c) => `${c.audienceCityPct}% in ${c.audienceCity}` },
    { label: "Gender", value: (c) => shownGender(c.gender, c.showGender) ?? "Not shown" },
  ];
  const numeric = (label: string, c: Creator) =>
    label === "Score" ? c.organicScore
    : label === "Starting rate" ? lowestRate(c)
    : label === "7-day reach" ? c.reach7d
    : label === "Rating" ? c.rating
    : label === "Response time" ? c.responseHrs : NaN;

  return (
    <section>
      <h1 className="font-display text-2xl font-bold">Compare saved creators</h1>
      <p className="mt-1 text-sm text-[var(--dim)]">Best value in each row is highlighted.</p>
      {!isPro && list.length >= FREE_SHORTLIST_LIMIT && onUpgrade && (
        <button type="button" onClick={onUpgrade}
          className="rise mt-3 flex w-full items-center gap-2.5 rounded-2xl px-4 py-3 text-left text-sm font-bold"
          style={{ background: "var(--gold-soft)", color: "var(--gold)" }}>
          <Crown size={18} className="shrink-0" />
          <span className="flex-1">Free limit: {FREE_SHORTLIST_LIMIT} creators.
            <span className="block text-[13px] font-semibold opacity-90">Growth removes the cap.</span>
          </span>
          <span aria-hidden>→</span>
        </button>
      )}
      <div className="mt-5 overflow-x-auto rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)]">
        <table className="w-full table-fixed border-collapse text-[13px] sm:text-sm"
          style={{ minWidth: 190 + list.length * 190 }}>
          <thead>
            <tr className="border-b border-[var(--border)]">
              <th className="w-[27%] p-2.5 text-left font-semibold text-[var(--dim)] sm:p-3">Creator</th>
              {list.map((c) => (
                <th key={c.id} className="p-2.5 text-left align-top sm:p-3">
                  <button type="button" onClick={() => onOpen(c)} className="text-left">
                    <PersonAvatar name={c.name} size={44} gender={c.showGender ? c.gender : null} />
                    <span className="mt-1.5 flex items-center gap-1.5 font-display font-bold text-[var(--text)]">
                      <span className="min-w-0 truncate">{c.name}</span>
                      <IgStatusBadge linked={c.verifiedKind === "instagram"} handle={c.handle} size={17} />
                    </span>
                    <span className="block text-xs font-semibold text-[var(--dim)]">{c.craft} · {c.area || c.city} · {c.language}</span>
                  </button>
                  <span className="mt-2 flex gap-1.5">
                    <button type="button" onClick={() => onDeal(c)}
                      className="rounded-lg px-2.5 py-1.5 text-xs font-bold"
                      style={{ background: "var(--accent)", color: "var(--on-accent)" }}>Send gig</button>
                    <button type="button" onClick={() => onRemove(c.id)} aria-label={`Remove ${c.name} from saved`}
                      className="rounded-lg border border-[var(--border)] px-2.5 py-1.5 text-xs font-bold">Remove</button>
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label} className="border-b border-[var(--border)] last:border-0">
                <th className="p-2.5 text-left font-semibold text-[var(--dim)] sm:p-3">{row.label}</th>
                {list.map((c) => {
                  const isBest = row.best && list.length > 1 && numeric(row.label, c) === row.best(list);
                  return (
                    <td key={c.id} className="break-words p-2.5 font-semibold sm:p-3"
                      style={isBest ? { color: "var(--green)" } : { color: "var(--text)" }}>
                      {row.value(c)}{isBest ? " ●" : ""}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function SavedItems({ data, lang, role, actions }: {
  data: import("./lib").State; lang: Lang; role: Role;
  actions: {
    onOpenCreator: (c: Creator) => void; onDealCreator: (c: Creator) => void;
    onOpenBusiness: (b: Business) => void; onShareBrand: (id: number) => void;
    onToggleSave: (kind: "creator" | "brand" | "gig", refId: number) => void;
    onViewBrief: (b: Brief) => void; onApplyBrief: (id: number) => void;
    onCompare: () => void;
    onExplore: (kind: "creators" | "brands" | "gigs") => void;
    onConnect: (name: string, kind: "creator" | "brand") => void;
  };
}) {
  const [tab, setTab] = useState<"creators" | "brands" | "gigs">("creators");
  const creators = data.creators.filter((c) => data.savedItems.creators.includes(c.id));
  const brands = data.businesses.filter((b) => data.savedItems.brands.includes(b.id));
  const gigs = data.briefs.filter((b) => data.savedItems.gigs.includes(b.id));
  const tabs = [
    ["creators", "Creators", creators.length, "Explore creators"],
    ["brands", "Brands", brands.length, "Explore brands"],
    ["gigs", "Gigs", gigs.length, "Explore gigs"],
  ] as const;
  const empty = (kind: "creators" | "brands" | "gigs", label: string) => (
    <div className="py-14 text-center">
      <Bookmark size={28} className="mx-auto text-[var(--dim)]" aria-hidden />
      <p className="mt-3 font-display text-lg font-extrabold">Nothing saved yet — your shortlist is on a diet.</p>
      <p className="mt-1 text-sm text-[var(--dim)]">Tap the bookmark on anyone you like. Future-you says thanks.</p>
      <button type="button" onClick={() => actions.onExplore(kind)}
        className="cta-gradient mt-4 rounded-full px-5 py-2.5 text-sm font-extrabold">
        {label}
      </button>
    </div>
  );
  return (
    <div className="mt-5">
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Saved items">
        {tabs.map(([key, label, count]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key}
            onClick={() => setTab(key)}
            className="nav-underline rounded-full px-4 py-2.5 text-sm font-extrabold"
            aria-pressed={tab === key}
            style={tab === key ? { color: "var(--accent)" } : { color: "var(--dim)" }}>
            {label} <span className="font-mono2 text-xs">({count})</span>
          </button>
        ))}
        {tab === "creators" && creators.length > 1 && (
          <button type="button" onClick={actions.onCompare}
            className="ml-auto rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-sm font-extrabold">
            Compare
          </button>
        )}
      </div>
      <div className="mt-4">
        {tab === "creators" && (creators.length ? (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {creators.map((c, i) => (
              <CreatorCard key={c.id} creator={c} index={i} lang={lang} saved
                onToggleShortlist={() => actions.onToggleSave("creator", c.id)}
                onOpen={() => actions.onOpenCreator(c)}
                actionLabel={role === "BR" ? undefined : data.connections.includes(c.name) ? "Requested ✓" : "Connect"}
                onDeal={() => role === "BR" ? actions.onDealCreator(c) : actions.onConnect(c.name, "creator")} />
            ))}
          </div>
        ) : empty("creators", "Explore creators"))}
        {tab === "brands" && (brands.length ? (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {brands.map((b, i) => (
              <BusinessCard key={b.id} business={b} index={i} lang={lang} saved
                interested={data.interests.includes(b.id)}
                onToggleSave={() => actions.onToggleSave("brand", b.id)}
                onOpen={() => actions.onOpenBusiness(b)}
                actionLabel={role === "CR" ? undefined : data.connections.includes(b.name) ? "Requested ✓" : "Connect"}
                onShare={() => role === "CR" ? actions.onShareBrand(b.id) : actions.onConnect(b.name, "brand")} />
            ))}
          </div>
        ) : empty("brands", "Explore brands"))}
        {tab === "gigs" && (gigs.length ? (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {gigs.map((b, i) => (
              <BriefCard key={b.id} brief={b} index={i} lang={lang} businessIgLinked={igStatusFor(b.businessName, data)?.linked} viewerCollabPref={data.profile?.role === "CR" ? data.profile.collabPref : undefined} saved
                applied={data.applications.includes(b.id)} canApply={role === "CR"}
                onToggleSave={() => actions.onToggleSave("gig", b.id)}
                onView={() => actions.onViewBrief(b)}
                onApply={() => actions.onApplyBrief(b.id)} />
            ))}
          </div>
        ) : empty("gigs", "Explore gigs"))}
      </div>
    </div>
  );
}

function Profile({ data, role, lang, onLang, themePref, signedIn, isPro, onUpgrade, onJoin, onSave, saving,
  creditsUsed, plan, onCheckout: _onCheckout, onNotice, onTool, onAuth, onSignOut,
  onReport, reporting, onManualVerify, manualBusy, onGoDeals,
  onStudio, onCommunity, onPricing, onReserve: _onReserve, onTrust: _onTrust, onBriefs, onAskChamb,
  onUpdateSettings, onUpdateAccount, onCancelPlan, onExport, onDelete, onLinkInstagram, settingsTarget, savedNonce, savedActions }: {
  data: import("./lib").State; role: Role; lang: Lang; onLang: (l: Lang) => void;
  themePref: ThemePref;
  signedIn: boolean; isPro: boolean; onUpgrade: (f: UpgradeFeature) => void;
  creditsUsed: number; plan: { name: string; credits: number };
  onCheckout: (p: CheckoutPlan) => void; onNotice: (msg: string) => void;
  onTool: (tab: "tracker" | "chat" | "invoice" | "ai") => void;
  onJoin: () => void;
  onStudio: (t: StudioTab) => void; onCommunity: () => void; onPricing: () => void; onReserve: () => void; onTrust: () => void;
  onBriefs: () => void; onAskChamb: (prefill: string) => void;
  onAuth: (mode: "login" | "signup") => void;
  onSignOut: () => void;
  onReport: (target: string, reason: string) => void; reporting: boolean;
  onManualVerify: () => void; manualBusy: boolean;
  onGoDeals: () => void;
  onUpdateSettings: (patch: Partial<AccountSettings>) => void;
  onUpdateAccount: (args: { currentPassword: string; email?: string; phone?: string; newPassword?: string }) => Promise<void>;
  onCancelPlan: () => Promise<void>;
  onExport: () => Promise<string>;
  onDelete: (password: string) => Promise<void>;
  onSave: (args: Omit<Parameters<typeof api.saveProfile>[0], "sessionToken">) => Promise<void>;
  saving: boolean; onLinkInstagram: () => void;
  settingsTarget: { page: SettingsPage | null; nonce: number };
  savedNonce: number;
  savedActions: {
    onOpenCreator: (c: Creator) => void; onDealCreator: (c: Creator) => void;
    onOpenBusiness: (b: Business) => void; onShareBrand: (id: number) => void;
    onToggleSave: (kind: "creator" | "brand" | "gig", refId: number) => void;
    onViewBrief: (b: Brief) => void; onApplyBrief: (id: number) => void;
    onCompare: () => void;
    onExplore: (kind: "creators" | "brands" | "gigs") => void;
    onConnect: (name: string, kind: "creator" | "brand") => void;
  };
}) {
  const p = data.profile;
  const [template, setTemplate] = useState(p?.template ?? 0);
  const [tagline, setTagline] = useState(p?.tagline ?? "");
  const [showRate, setShowRate] = useState(p?.showRate ?? true);
  const [showScore, setShowScore] = useState(p?.showScore ?? true);
  const [name, setName] = useState(p?.name ?? "");
  const [state, setState] = useState(p?.state ?? "Karnataka");
  const [city, setCity] = useState(p?.city ?? "Bengaluru");
  const [category, setCategory] = useState(p?.category ?? "Food");
  const [language, setLanguage] = useState(p?.language ?? "Kannada");
  const [gender, setGender] = useState<Gender | null>(p?.gender ?? null);
  const [genderTouched, setGenderTouched] = useState(false);
  const [showGender, setShowGender] = useState(p?.showGender ?? false);
  const [editError, setEditError] = useState("");
  const [handle, setHandle] = useState(p?.handle ?? "");
  const [upiId, setUpiId] = useState(p?.upiId ?? "");
  const [collabPref, setCollabPref] = useState<"paid-only" | "barter-only" | "paid-barter">(p?.collabPref ?? "paid-barter");
  const [craft, setCraft] = useState(p?.craft ?? "Social / Reels");
  const [services, setServices] = useState<string[]>(p?.services ?? []);
  const [area, setArea] = useState(p?.area ?? "");
  const [tools, setTools] = useState(p?.tools ?? "");
  const [serviceRates, setServiceRates] = useState<{ label: string; price: number; unit: string }[]>(p?.serviceRates ?? []);
  const [samples, setSamples] = useState<{ title: string; type: string }[]>(p?.portfolioSamples ?? []);
  const [sampleTitle, setSampleTitle] = useState("");
  const [section, setSection] = useState<"overview" | "edit" | "saved">("overview");
  /* Checklist tap-to-fix: remember which exact field to land on, and a
     local settings deep-link for email/phone (parent target wins when
     it changes). */
  const [focusField, setFocusField] = useState<string | null>(null);
  const [settingsOverride, setSettingsOverride] =
    useState<{ page: SettingsPage; nonce: number } | null>(null);
  useEffect(() => {
    if (settingsTarget.nonce) { setSection("overview"); setSettingsOverride(null); }
  }, [settingsTarget.nonce]);
  useEffect(() => {
    if (!focusField) return;
    const t = window.setTimeout(() => {
      const el = document.getElementById(focusField);
      if (!el) return;
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      const target = el.matches("input, select, textarea, button")
        ? el
        : el.querySelector<HTMLElement>("input, select, textarea, button");
      target?.focus({ preventScroll: true });
      setFocusField(null);
    }, 90);
    return () => window.clearTimeout(t);
  }, [focusField, section]);
  const goFix = (item: ChecklistItem) => {
    if (item.key === "instagram") { onLinkInstagram(); return; }
    if (item.key === "brandkit") { onStudio("brandkit"); return; }
    if (item.key === "email" || item.key === "phone") {
      setSettingsOverride({ page: "account", nonce: Date.now() });
      setFocusField(item.key === "email" ? "pf-email" : "pf-phone");
      return;
    }
    setSection("edit");
    setFocusField(`pf-${item.key}`);
  };
  useEffect(() => {
    if (savedNonce) setSection("saved");
  }, [savedNonce]);
  const [insightRange, setInsightRange] = useState<7 | 30>(7);

  useEffect(() => {
    if (p) {
      setTemplate(p.template); setTagline(p.tagline); setShowRate(p.showRate); setShowScore(p.showScore);
      setName(p.name); setState(p.state); setCity(p.city); setCategory(p.category); setLanguage(p.language);
      setGender(p.gender); setShowGender(p.showGender); setGenderTouched(false);
      setHandle(p.handle ?? ""); setUpiId(p.upiId ?? "");
      setCraft(p.craft); setServices(p.services); setArea(p.area);
      setTools(p.tools); setServiceRates(p.serviceRates); setSamples(p.portfolioSamples);
    }
  }, [p?.chamberId, p?.name, p?.gender, p?.showGender]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!p || !signedIn) {
    const returning = (() => { try { return localStorage.getItem("coc-returning") === "1" || !!localStorage.getItem("coc-session"); } catch { return false; } })();
    const legacy = false;
    return (
      <section className="py-8">
        <div className="rise mx-auto max-w-md text-center">
          <SceneIllustration variant="card" className="mx-auto h-32 w-52" />
          <h1 className="mt-2 font-display text-2xl font-extrabold">
            {returning ? "Welcome back" : "Your profile"}
          </h1>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[var(--dim)]">
            {returning
              ? "Login to continue."
              : legacy
                ? "Claim your demo Chamber ID free."
                : "Your work, prices and availability in one link."}
          </p>
          <div className="mt-5 grid gap-2">
            {returning ? (
              <>
                <button type="button" onClick={() => onAuth("login")}
                  className="rounded-xl px-4 py-3.5 text-sm font-extrabold shadow-md"
                  style={{ background: "var(--accent)", color: "var(--on-accent)" }}>
                  Login
                </button>
                <button type="button" onClick={() => onAuth("signup")}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-sm font-bold">
                  Sign up
                </button>
              </>
            ) : (
              <>
                <button type="button" onClick={onJoin}
                  className="rounded-xl px-4 py-3.5 text-sm font-extrabold shadow-md"
                  style={{ background: "var(--accent)", color: "var(--on-accent)" }}>
                  Sign up as {role === "CR" ? "Creator" : "Brand"}
                </button>
                <button type="button" onClick={() => onAuth("login")}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-sm font-bold">
                  Login
                </button>
              </>
            )}
          </div>
          <button type="button" onClick={() => onStudio("free")}
            className="mt-4 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-sm font-extrabold">
            Try free tools →
          </button>
          <ul className="mx-auto mt-6 max-w-sm space-y-1.5 text-left text-sm text-[var(--dim)]">
            {["Free core, always",
              "Verified Chamber ID",
              "Privacy controls included",
            ].map((line, i) => (
              <li key={line} className="rise flex gap-2" style={{ animationDelay: `${i * 90}ms` }}>
                <Check size={16} className="mt-0.5 shrink-0" style={{ color: "var(--green)" }} />{line}
              </li>
            ))}
          </ul>
        </div>
        <div className="mx-auto max-w-2xl">
          <SafetyCentre data={data} lang={lang} signedIn={signedIn} onNotice={onNotice}
            onReport={onReport} reporting={reporting} />
          <SupportChat onNotice={onNotice} onDisputeHelp={onGoDeals} />
        </div>
        <p className="mt-8 text-center">
          <button type="button" onClick={onPricing}
            className="text-sm font-extrabold underline underline-offset-4" style={{ color: "var(--accent)" }}>
            See membership pricing →
          </button>
        </p>
      </section>
    );
  }

  const t = CARD_TEMPLATES[template] ?? CARD_TEMPLATES[0]!;
  const myDeals = data.deals.filter((d) => d.creatorName === p.name || d.businessName === p.name);
  /* Live pending state for the edit form — red outline + error line on
     the exact field, clearing the moment it's filled (saved state
     drives the checklist/dots, so they clear on Save). */
  const pend = {
    tagline: !tagline.trim(),
    services: p.role === "CR" && services.length === 0,
    samples: p.role === "CR" && samples.length === 0,
    handle: !handle.trim(),
  };
  /* Rate card + UPI are optional — a quiet suggestion when empty,
     never a red pending error. */
  const suggest = {
    rates: p.role === "CR" && !serviceRates.some((r) => r.label.trim() && r.price > 0),
    upi: p.role === "CR" && !upiId.trim(),
  };

  const downloadVcf = () => {
    const vcf = [
      "BEGIN:VCARD", "VERSION:3.0", `FN:${name.trim() || p.name}`,
      `TITLE:${tagline || `${category} · ${city}`}`,
      `NOTE:Chamber of Creators ID ${p.chamberId}${handle.trim() ? ` · chamberofcreators.in/@${handle.trim().toLowerCase()}` : ""} · ${city} · ${language}${shownGender(gender, showGender) ? ` · ${shownGender(gender, showGender)}` : ""} · 0% UPI · Created with Chamber of Creators`,
      `URL:https://chamberofcreators.in${handle.trim() ? `/@${handle.trim().toLowerCase()}` : ""}`,
      "END:VCARD",
    ].join("\n");
    const url = URL.createObjectURL(new Blob([vcf], { type: "text/vcard" }));
    const a = document.createElement("a");
    a.href = url; a.download = `${p.chamberId}-c-card.vcf`; a.click();
    URL.revokeObjectURL(url);
  };

  if (section === "saved") {
    return (
      <section className="mx-auto max-w-5xl">
        <button type="button" onClick={() => setSection("overview")}
          className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-sm font-bold">
          <ChevronLeft size={16} /> Profile
        </button>
        <h1 className="font-display text-4xl font-extrabold leading-[1.02] sm:text-5xl">Saved for later</h1>
        <p className="mt-1.5 text-sm leading-relaxed text-[var(--dim)]">Your shortlist, safe from the scroll abyss.</p>
        <SavedItems data={data} lang={lang} role={p.role === "BR" ? "BR" : "CR"} actions={savedActions} />
      </section>
    );
  }

  if (section === "overview") {
    const pendingKeys = new Set(profilePending(p, isPro).map((x) => x.key));
    const checklist = profileChecklist(p, isPro);
    const requiredCount = checklist.filter((x) => !x.optional).length;
    return (
      <section className="mx-auto max-w-2xl">
        {checklist.length > 0 && (
          <div className="rise mb-4 rounded-3xl border bg-[var(--surface)] p-4"
            style={requiredCount > 0
              ? { borderColor: PENDING_RED, boxShadow: `0 0 0 1px ${PENDING_RED}` }
              : { borderColor: "var(--border)" }}
            aria-label="What to do next">
            <div className="flex items-center gap-2">
              {requiredCount > 0 && <PendingDot label="Pending" />}
              <h2 className="font-display text-lg font-extrabold leading-tight">
                {requiredCount > 0 ? "Do this next" : "Nice to have"}
              </h2>
              {requiredCount > 0 ? (
                <span className="ml-auto rounded-full px-2.5 py-1 text-xs font-extrabold text-white"
                  style={{ background: PENDING_RED }}>
                  {requiredCount} pending
                </span>
              ) : (
                <span className="ml-auto rounded-full px-2.5 py-1 text-xs font-extrabold"
                  style={{ background: "var(--surface2)", color: "var(--dim)" }}>
                  Optional
                </span>
              )}
            </div>
            <p className="mt-1 text-[13px] font-semibold text-[var(--dim)]">
              Tap any item — it takes you straight to the fix.
            </p>
            <div className="mt-3 grid gap-2">
              {checklist.map((item, i) => (
                <button key={item.key} type="button" onClick={() => goFix(item)}
                  aria-label={`${item.label}. ${item.action}`}
                  className="flex w-full items-center gap-2.5 rounded-2xl border px-3.5 py-3 text-left"
                  style={item.optional
                    ? { borderColor: "var(--border)", background: "var(--surface)" }
                    : {
                        borderColor: PENDING_RED,
                        background: `color-mix(in srgb, ${PENDING_RED} 6%, var(--surface))`,
                      }}>
                  {item.optional ? (
                    <span aria-hidden className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-sm font-extrabold"
                      style={{ background: "var(--surface2)", color: "var(--dim)" }}>+</span>
                  ) : (
                    <span aria-hidden className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-extrabold text-white"
                      style={{ background: PENDING_RED }}>{i + 1}</span>
                  )}
                  <span className="min-w-0 flex-1 text-sm font-extrabold"
                    style={{ color: item.optional ? "var(--text)" : PENDING_RED }}>
                    {item.label}
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-0.5 text-sm font-extrabold">
                    {item.action}<ChevronRight size={16} aria-hidden />
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="hero-mesh rise overflow-hidden rounded-3xl border border-[var(--border)] p-5">
          <div className="flex flex-wrap items-center gap-3.5">
            {p.role === "CR"
              ? <PersonAvatar name={p.name} size={64} ring gender={p.gender} />
              : <BrandLogo name={p.name} category={p.category} size={64} />}
            <div className="min-w-0 flex-1">
              <h1 className="flex flex-wrap items-center gap-1.5 font-display text-xl font-extrabold leading-tight">
                <span className="min-w-0 truncate">{p.name}</span>
                <IgStatusBadge linked={isIgLinked(p.settings)} handle={p.settings.igHandle} />
                {isIgLinked(p.settings) && <BadgeCheck size={19} style={{ color: "var(--accent)" }} aria-label="Instagram linked" />}
                {p.featured && <FeaturedBadge />}
              </h1>
              <p className="font-mono2 text-sm font-bold" style={{ color: "var(--accent)" }}>
                {p.chamberId}{p.handle ? ` · chamberofcreators.in/@${p.handle}` : ""}
              </p>
              {p.upiId && <p className="font-mono2 text-xs font-semibold text-[var(--dim)]">UPI {p.upiId} · 0% commission</p>}
              <p className="mt-0.5 text-[13px] font-semibold text-[var(--dim)]">
                {p.city}, {p.state} · {p.category} · {p.language}
                {shownGender(p.gender, p.showGender) ? ` · ${shownGender(p.gender, p.showGender)}` : ""}
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-extrabold"
              style={isPro
                ? { background: "var(--gold-soft)", color: "var(--gold)" }
                : { background: "var(--green-soft)", color: "var(--green)" }}>
              {isPro ? <Crown size={14} /> : <Check size={14} />} {plan.name}
            </span>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2 text-center">
            {([
              [String(data.applications.length), p.role === "CR" ? "Gigs applied (free)" : "Briefs live"],
              [String(myDeals.length), "Deals in tracker"],
              [String(data.savedItems.creators.length + data.savedItems.brands.length + data.savedItems.gigs.length), "Saved by you"],
            ] as [string, string][]).map(([v, l]) => (
              <div key={l} className="rounded-2xl bg-[var(--surface)]/80 px-2 py-2.5 shadow-sm">
                <p className="font-display text-lg font-extrabold">{v}</p>
                <p className="text-xs font-semibold text-[var(--dim)]">{l}</p>
              </div>
            ))}
          </div>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            <button type="button" onClick={() => setSection("edit")}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-4 py-3 text-sm font-extrabold shadow-md"
              style={{ background: "var(--accent)", color: "var(--on-accent)" }}>
              Edit profile & card
              {pendingKeys.has("profile") && (
                <span className="rounded-full border-2 border-white/90 leading-none">
                  <PendingDot label="Complete your profile — pending" />
                </span>
              )}
            </button>
            <button type="button" onClick={() => setSection("saved")}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-sm font-extrabold">
              <Bookmark size={16} style={{ color: "var(--accent)" }} />
              Saved · {data.savedItems.creators.length + data.savedItems.brands.length + data.savedItems.gigs.length}
            </button>
          </div>
        </div>

        <div className="rise mt-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4" style={{ animationDelay: "70ms" }}>
          <h2 className="font-display font-bold">{isPro ? "Your membership at work" : "Your free pack at work"}</h2>
          <div className="mt-3 space-y-4">
            <UsageMeter label="Chamber AI runs this month" used={plan.credits > 9000 ? 0 : creditsUsed} limit={plan.credits > 9000 ? 1 : plan.credits}
              hint={isPro ? "Included." : "3 runs/mo free."} />
            <UsageMeter label={p.role === "CR" ? "Applications this month" : "Creators saved to compare"}
              used={p.role === "CR" ? data.applications.length : data.shortlist.length}
              limit={p.role === "CR" ? Math.max(10, data.applications.length) : FREE_SHORTLIST_LIMIT}
              hint={p.role === "CR"
                ? "Unlimited and free."
                : isPro ? "Unlimited." : `Free limit: ${FREE_SHORTLIST_LIMIT}.`} />
          </div>
          {!isPro && (
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              <button type="button" onClick={() => onUpgrade("viewers")}
                className="flex items-center gap-2.5 rounded-2xl border border-[var(--border)] px-3.5 py-3 text-left text-sm font-bold">
                <Eye size={18} style={{ color: "var(--accent)" }} />
                <span className="flex-1">Who viewed my card?
                  <span className="block text-[13px] font-semibold text-[var(--dim)]">See who saved your card</span>
                </span>
                <Lock size={15} className="text-[var(--dim)]" />
              </button>
              <button type="button" onClick={() => onUpgrade("analytics")}
                className="flex items-center gap-2.5 rounded-2xl border border-[var(--border)] px-3.5 py-3 text-left text-sm font-bold">
                <TrendingUp size={18} style={{ color: "var(--accent)" }} />
                <span className="flex-1">Response analytics
                  <span className="block text-[13px] font-semibold text-[var(--dim)]">Reply and conversion stats</span>
                </span>
                <Lock size={15} className="text-[var(--dim)]" />
              </button>
            </div>
          )}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3" aria-label="Your tools">
          <button type="button" onClick={onCommunity}
            className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3.5 text-left text-sm font-extrabold">
            Community →
          </button>
          {([
            ["Brand Kit", "brandkit", pendingKeys.has("brandkit")],
            ["My C-Card", "ccard", pendingKeys.has("ccard")],
            ["Deal agreement", "deal", false], ["UPI payment", "upi", pendingKeys.has("upi")],
            ["Free tools", "free", false],
          ] as [string, StudioTab, boolean][]).map(([label, tab, pending]) => (
            <button key={tab} type="button" onClick={() => onStudio(tab)}
              className="flex items-center gap-1.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3.5 text-left text-sm font-extrabold">
              {label}{pending && <PendingDot label={`${label} — pending`} />} →
            </button>
          ))}
        </div>
        <div className="mt-4">
          <HomeDashboard role={p.role === "BR" ? "BR" : "CR"} data={data} lang={lang} signedIn={signedIn}
            onBriefs={onBriefs} onTool={onTool} onAskChamb={onAskChamb} onJoin={onJoin} />
        </div>
        <TimeToFirstDeal data={data} role={p.role === "BR" ? "BR" : "CR"}
          onBriefs={onBriefs} onPostBrief={onBriefs}
          onProfile={() => setSection("edit")} onLinkInstagram={onLinkInstagram} />
        <EarningsDashboard data={data} signedIn={signedIn} />
        <SafetyCentre data={data} lang={lang} signedIn={signedIn} onNotice={onNotice}
          onReport={onReport} reporting={reporting} />
        <InstagramStepCard settings={p.settings} role={p.role === "BR" ? "BR" : "CR"}
          signedIn={signedIn} onLink={onLinkInstagram}
          onUpdate={onUpdateSettings} onNotice={onNotice} />
        <ManualVerification settings={p.settings} signedIn={signedIn}
          onSubmit={onManualVerify}
          busy={manualBusy} onLinkInstagram={onLinkInstagram} />
        <WhatsAppPrefs settings={p.settings} signedIn={signedIn} isPro={isPro}
          onUpdate={onUpdateSettings} onNotice={onNotice} />
        <SupportChat onNotice={onNotice} onDisputeHelp={onGoDeals} />
        <PartnerKit data={data} onNotice={onNotice} onStudio={() => onStudio("ccard")} />
        <FunnelView data={data} />
        <ChamberRecord data={data} signedIn={signedIn} />
        <ReferralCard name={p.name} handle={p.handle} pilot={data.pilot} onNotice={onNotice} />
        <div className="mt-4 scroll-mt-28" id="account-settings">
          <SettingsPanel profile={p} openPage={settingsOverride?.page ?? settingsTarget.page} openNonce={settingsOverride?.nonce ?? settingsTarget.nonce} lang={lang} onLang={onLang} themePref={themePref}
            onUpdateSettings={onUpdateSettings}
            onUpdateAccount={onUpdateAccount}
            onCancelPlan={async () => { await onCancelPlan(); }}
            onUpgrade={onUpgrade} onPricing={onPricing} onExport={onExport} onDelete={onDelete}
            onSignOut={onSignOut} onNotice={onNotice}
            onEditProfile={() => setSection("edit")}
            blockableNames={[...data.creators.map((c) => c.name), ...data.businesses.map((b) => b.name)]
              .filter((n) => n !== p.name).slice(0, 24)} />
        </div>
        <p className="mt-8 text-center">
          <button type="button" onClick={onPricing}
            className="text-sm font-extrabold underline underline-offset-4" style={{ color: "var(--accent)" }}>
            Membership &amp; pricing →
          </button>
        </p>
      </section>
    );
  }

  return (
    <section>
      <button type="button" onClick={() => setSection("overview")}
        className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-sm font-bold">
        <ChevronLeft size={16} /> Profile & settings
      </button>
      <h1 className="font-display text-4xl font-extrabold leading-[1.02] sm:text-5xl">{STRINGS[lang].profileTitle}{p.role === "BR" ? " · Brand Card" : ""}</h1>
      <p className="mt-1 text-sm text-[var(--dim)]">
        {p.name} · {p.city} · {p.category} · {p.language}
        {shownGender(p.gender, p.showGender) ? ` · ${shownGender(p.gender, p.showGender)}` : ""}
        {" "}· verified (simulated).
      </p>
      <button type="button"
        onClick={() => document.getElementById("profile-edit")?.scrollIntoView({ behavior: "smooth", block: "start" })}
        className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-sm font-bold">
        Edit details
      </button>
      {Object.values(pend).some(Boolean) && (
        <p className="mt-3 flex items-center gap-1.5 text-sm font-extrabold" style={{ color: PENDING_RED }}>
          <PendingDot />
          {Object.values(pend).filter(Boolean).length} pending — marked in red below. Fill, then Save profile.
        </p>
      )}

      <div className="mt-5 grid gap-6 lg:grid-cols-2">
        <div>
          {/* Same card as the home-page demo (PhysicalCCard). Edition 0
              "Chamber Ink" is the default and passes no palette, so the
              saved card matches home exactly; other editions recolour. */}
          <div aria-live="polite" aria-label={`Your card preview, ${t.name} edition${template === 0 ? " — same as the home page card" : ""}`}
            className="ccard-tilt mx-auto w-full max-w-[440px] lg:mx-0">
            <PhysicalCCard
              palette={template === 0 ? undefined : t}
              face={{
                name: name.trim() || p.name,
                handle: (handle.trim() || p.handle || "yourhandle").toLowerCase(),
                meta: (p.role === "BR"
                  ? [category, city, language]
                  : [craft, category, area || city, language]
                ).filter(Boolean).join(" \u00b7 "),
                bio: tagline.trim() || undefined,
                contactMasked: p.phoneMasked ?? undefined,
                chamberId: p.chamberId,
                gender,
                seal: p.role === "CR" && showScore
                  ? "Organic Score 81"
                  : isIgLinked(p.settings) ? `IG @${p.settings.igHandle}` : "Your card",
                igLinked: isIgLinked(p.settings), igHandle: p.settings.igHandle,
                ...(p.role === "CR"
                  ? { collabLabel: collabPref === "paid-only" ? "Paid only" : collabPref === "barter-only" ? "Barter only" : "Paid + Barter" }
                  : {}),
              }} />
          </div>

<h3 className="mt-5 font-display font-bold">Card colour <span className="text-sm font-semibold text-[var(--dim)]">(Chamber Ink default · 4 free, 11 Pro)</span></h3>
          <p className="mt-1 text-xs font-bold" style={{ color: "var(--green)" }} role="status">Previewing: {t.name}{template === 0 ? " — same as the home page card" : ""}. Tap a colour, card above updates live.</p>
          <div className="mt-3 grid grid-cols-5 gap-2" role="group" aria-label="C-Card template">
            {CARD_TEMPLATES.map((tpl, i) => (
              <button key={tpl.name} type="button"
                onClick={() => { if (i >= FREE_CARD_EDITIONS && !isPro) { onUpgrade("general"); return; } setTemplate(i); }}
                aria-pressed={template === i}
                aria-label={`Edition ${tpl.name}${i >= FREE_CARD_EDITIONS && !isPro ? " (Pro)" : ""}`}
                className="flex aspect-[4/3] flex-col justify-between rounded-xl p-2 text-left"
                style={{
                  background: tpl.bg, color: tpl.fg,
                  outline: template === i ? "3px solid var(--accent)" : "1px solid var(--border)",
                }}>
                <span className="text-xs font-bold uppercase tracking-wider" style={{ color: tpl.accent }}>{i === 0 ? "Default" : "CoC"}</span>
                <span className="text-xs font-bold leading-tight">{tpl.name}{i >= FREE_CARD_EDITIONS && !isPro ? " 🔒" : ""}</span>
              </button>
            ))}
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <MediaKitButton chamberId={p.chamberId} name={name.trim() || p.name} genderLabel={shownGender(gender, showGender)} handle={handle.trim().toLowerCase() || p.handle} onNotice={onNotice} className="flex-1" />
            <button type="button" onClick={downloadVcf}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold"
              style={{ background: "var(--accent)", color: "var(--on-accent)" }}>
              <Download size={16} /> Download contact
            </button>
            <button type="button" onClick={() => setSection("overview")}
              className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-sm font-bold">
              Account settings
            </button>
          </div>

          {p.role === "CR" && (
            <div className="mt-6 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display font-bold">Instagram insights <span className="text-xs font-semibold text-[var(--dim)]">(simulated)</span></h3>
                <span className="ml-auto flex rounded-full border border-[var(--border)] p-0.5" role="group" aria-label="Insights range">
                  <button type="button" aria-pressed={insightRange === 7} onClick={() => setInsightRange(7)}
                    className="rounded-full px-3 py-1.5 text-xs font-extrabold"
                    style={insightRange === 7 ? { background: "var(--accent)", color: "var(--on-accent)" } : { color: "var(--dim)" }}>
                    7 days · Free
                  </button>
                  <button type="button" aria-pressed={insightRange === 30}
                    onClick={() => { if (!isPro) { onUpgrade("insights"); return; } setInsightRange(30); }}
                    className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-extrabold"
                    style={insightRange === 30 ? { background: "var(--accent)", color: "var(--on-accent)" } : { color: "var(--dim)" }}>
                    30 days {!isPro && <Crown size={11} style={{ color: "var(--gold)" }} />}
                  </button>
                </span>
              </div>
              <div className="mt-3 grid grid-cols-4 gap-2 text-center">
                {[["9.8k", "7-day reach"], ["8.4%", "Engagement"], ["81", "Organic Score"], ["+212", "New followers"]].map(([v, l]) => (
                  <div key={l} className="rounded-xl bg-[var(--surface2)] px-1 py-2.5">
                    <p className="font-display text-base font-bold">{v}</p>
                    <p className="text-xs text-[var(--dim)]">{l}</p>
                  </div>
                ))}
              </div>
              <div className="mt-4 flex h-20 items-end gap-1" role="img"
                aria-label={`Reach trend over the last ${insightRange} days, rising`}>
                {(insightRange === 7
                  ? [52, 61, 58, 72, 79, 88, 95]
                  : [22, 28, 25, 34, 31, 40, 38, 46, 43, 52, 49, 58, 55, 63, 60, 68, 65, 74, 71, 79, 76, 84, 81, 88, 85, 91, 89, 94, 92, 98]
                ).map((v, i, arr) => (
                  <span key={`${insightRange}-${i}`} className="bar-animated flex-1 rounded-t-md"
                    style={{ height: `${v}%`, background: i === arr.length - 1 ? "var(--gold)" : "var(--accent)", opacity: 0.35 + (i / arr.length) * 0.65, animationDelay: `${i * 30}ms` }} />
                ))}
              </div>
              <p className="mt-1.5 flex justify-between text-xs font-semibold text-[var(--dim)]">
                <span>{insightRange} days ago</span>
                <span>Today · {insightRange === 7 ? "9.8k reach" : "38.4k reach · +212 followers"}</span>
              </p>
              {!isPro && (
                <button type="button" onClick={() => onUpgrade("insights")}
                  className="mt-2.5 flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-[13px] font-bold"
                  style={{ background: "var(--gold-soft)", color: "var(--gold)" }}>
                  <Crown size={15} className="shrink-0" />
                  Unlock 30 days · ₹149/mo
                </button>
              )}
              <p className="mt-2 text-xs text-[var(--dim)]">
                Engagement + reach + verification.
              </p>
            </div>
          )}

          <div className="mt-6 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-extrabold uppercase tracking-wide text-[var(--dim)]">Active plan</p>
                <h3 className="mt-0.5 font-display font-bold">{plan.name}</h3>
              </div>
              <span className="rounded-full px-2.5 py-1 text-xs font-extrabold" style={{ background: "var(--green-soft)", color: "var(--green)" }}>Active</span>
            </div>
            <div className="mt-3 flex justify-between text-sm">
              <span className="text-[var(--dim)]">Chamber AI runs</span>
              <span className="font-bold">{aiQuotaLabel(creditsUsed, plan.credits)}</span>
            </div>
            <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-[var(--surface2)]" role="progressbar"
              aria-valuenow={creditsUsed} aria-valuemin={0} aria-valuemax={plan.credits} aria-label="Chamber AI runs used">
              <div className="bar-animated h-full rounded-full" style={{ width: `${Math.min(100, (creditsUsed / Math.max(1, plan.credits)) * 100)}%`, background: "var(--green)" }} />
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button type="button" onClick={() => onTool("ai")}
                className="rounded-xl border border-[var(--border)] px-3 py-2.5 text-sm font-bold">Chamber AI Studio</button>
              <button type="button" onClick={() => onTool("invoice")}
                className="rounded-xl border border-[var(--border)] px-3 py-2.5 text-sm font-bold">Invoice generator</button>
            </div>
          </div>

          <div className="mt-6 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
            <h3 className="font-display font-bold">My activity</h3>
            <ul className="mt-2 space-y-1.5 text-sm text-[var(--dim)]">
              <li>{data.shortlist.length} creator{data.shortlist.length === 1 ? "" : "s"} saved</li>
              <li>{data.applications.length} brief application{data.applications.length === 1 ? "" : "s"} sent (free)</li>
              <li>{data.interests.length} C-Card interest{data.interests.length === 1 ? "" : "s"} shared with brands</li>
              <li>{myDeals.length} deal{myDeals.length === 1 ? "" : "s"} in the tracker under your name</li>
            </ul>
          </div>
        </div>

        <div id="profile-edit" className="scroll-mt-36">
          <h3 className="font-display font-bold">Your details</h3>
          <p className="mt-1 text-sm text-[var(--dim)]">
            Shown on your card.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <Field label={p.role === "CR" ? "Your name" : "Business name"}>
                <input {...FIELDS.saveProfile.name} aria-label={p.role === "CR" ? "Your name" : "Business name"}
                  value={name} onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm" />
              </Field>
            </div>
            <Select label="State" value={state} options={STATES}
              onChange={(st) => { setState(st); setCity(citiesForState(st)[0] ?? ""); setArea(""); }} />
            <Select label="City" value={city} onChange={setCity} options={citiesForState(state)} />
            <Select label={p.role === "CR" ? "Niche" : "Category"} value={category} onChange={setCategory} options={CATEGORIES} />
            <div className="col-span-2 sm:col-span-1">
              <Select label="Primary language" value={language} onChange={setLanguage} options={LANGUAGES} />
            </div>
            {p.role === "BR" && (
              <Select label="Area (optional)" value={area} onChange={setArea}
                options={BLR_AREAS} allLabel="Choose area (optional)" id="pf-area" />
            )}
            {p.role === "CR" && (
              <>
                <Select label="What do you create? (craft)" value={craft}
                  onChange={(c) => { setCraft(c); setServices(craftServices(c).slice(0, 3)); }}
                  options={CRAFT_NAMES} />
                <Select label="Area (optional)" value={area} onChange={setArea}
                  options={BLR_AREAS} allLabel="Choose area (optional)" id="pf-area" />
                <div id="pf-services" className={`col-span-2 scroll-mt-36 ${pend.services ? "rounded-2xl border p-3" : ""}`}
                  style={pend.services ? pendingOutline : undefined}>
                  <p className="flex items-center gap-1.5 text-sm font-extrabold">Your services <span className="font-semibold text-[var(--dim)]">(pick up to 3)</span>{pend.services && <PendingDot label="No services picked — pending" />}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Your services">
                    {craftServices(craft).map((svc) => {
                      const on = services.includes(svc);
                      return (
                        <button key={svc} type="button" aria-pressed={on}
                          onClick={() => setServices((cur) => on ? cur.filter((x) => x !== svc)
                            : cur.length >= 3 ? cur : [...cur, svc])}
                          className="rounded-full border px-3.5 py-2.5 text-[13px] font-extrabold"
                          style={on
                            ? { background: "var(--accent)", color: "#fff", borderColor: "var(--accent)" }
                            : { borderColor: "var(--border)", color: "var(--dim)" }}>
                          {on ? "✓ " : ""}{svc}
                        </button>
                      );
                    })}
                  </div>
                  {pend.services && <PendingError>No services picked — tap at least one.</PendingError>}
                </div>
                <div className="col-span-2">
                  <Field label="Tools / gear (optional)">
                    <input {...FIELDS.saveProfile.tools} aria-label="Tools or gear" value={tools}
                      onChange={(e) => setTools(e.target.value.slice(0, 120))}
                      placeholder="e.g. Figma · Illustrator — or Sony A7III · 24-70mm"
                      className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm" />
                  </Field>
                </div>
                <div id="pf-rates" className="col-span-2 scroll-mt-36">
                  <p className="flex items-center gap-1.5 text-sm font-extrabold">Rate card <span className="font-semibold text-[var(--dim)]">(optional · price per service)</span></p>
                  <div className="mt-2 space-y-2">
                    {serviceRates.map((r, i) => (
                      <div key={i} className="grid grid-cols-[1fr_110px_auto] gap-2">
                        <input aria-label={`Rate ${i + 1} service`} value={r.label}
                          onChange={(e) => setServiceRates((cur) => cur.map((x, j) => j === i ? { ...x, label: e.target.value } : x))}
                          placeholder="e.g. Logo kit" className="min-w-0 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm" />
                        <input aria-label={`Rate ${i + 1} price in rupees`} type="number" min={0} value={r.price || ""}
                          onChange={(e) => setServiceRates((cur) => cur.map((x, j) => j === i ? { ...x, price: Number(e.target.value) || 0 } : x))}
                          placeholder="₹" className="min-w-0 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm" />
                        <button type="button" aria-label={`Remove rate ${r.label || i + 1}`}
                          onClick={() => setServiceRates((cur) => cur.filter((_, j) => j !== i))}
                          className="rounded-xl border border-[var(--border)] px-3 text-sm font-extrabold">✕</button>
                      </div>
                    ))}
                    {serviceRates.length < 6 && (
                      <button type="button"
                        onClick={() => setServiceRates((cur) => [...cur, { label: services[cur.length] ?? "", price: 0, unit: "project" }])}
                        className="rounded-xl border border-dashed border-[var(--border)] px-4 py-2.5 text-sm font-extrabold"
                        style={{ color: "var(--accent)" }}>+ Add a rate</button>
                    )}
                  </div>
                  {suggest.rates && (
                    <p className="mt-1.5 text-xs font-semibold text-[var(--dim)]">
                      Optional — a rate card helps brands see your price upfront.
                    </p>
                  )}
                </div>
                <div id="pf-samples" className={`col-span-2 scroll-mt-36 ${pend.samples ? "rounded-2xl border p-3" : ""}`}
                  style={pend.samples ? pendingOutline : undefined}>
                  <p className="flex items-center gap-1.5 text-sm font-extrabold">Portfolio samples <span className="font-semibold text-[var(--dim)]">({craftSampleTypes(craft).join(" · ")})</span>{pend.samples && <PendingDot label="No portfolio samples — pending" />}</p>
                  {samples.length > 0 && (
                    <ul className="mt-2 space-y-1.5">
                      {samples.map((sm, i) => (
                        <li key={i} className="flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm font-semibold">
                          <span className="min-w-0 flex-1 truncate">{sm.title}</span>
                          <span className="text-xs font-extrabold uppercase tracking-wide text-[var(--dim)]">{sm.type}</span>
                          <button type="button" aria-label={`Remove sample ${sm.title}`}
                            onClick={() => setSamples((cur) => cur.filter((_, j) => j !== i))}
                            className="font-extrabold">✕</button>
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="mt-2 flex gap-2">
                    <input aria-label="New portfolio sample title" value={sampleTitle}
                      onChange={(e) => setSampleTitle(e.target.value.slice(0, 80))}
                      placeholder="e.g. Café menu design — Indiranagar"
                      className="min-w-0 flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm" />
                    <button type="button"
                      onClick={() => {
                        if (!sampleTitle.trim()) { setEditError("Give your sample a title first."); return; }
                        setEditError("");
                        setSamples((cur) => [...cur, { title: sampleTitle.trim(), type: craftSampleTypes(craft)[0] ?? "Sample" }].slice(0, 12));
                        setSampleTitle("");
                      }}
                      className="shrink-0 rounded-xl px-4 py-2.5 text-sm font-extrabold"
                      style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>Add sample</button>
                  </div>
                  {pend.samples
                    ? <PendingError>No portfolio samples — add your best work.</PendingError>
                    : <p className="mt-1.5 text-xs font-semibold text-[var(--dim)]">Shown on your C-Card.</p>}
                </div>
              </>
            )}
            <div className="col-span-2">
              <GenderPicker role={p.role === "BR" ? "BR" : "CR"} value={gender}
                onChange={(g) => { setGender(g); setGenderTouched(true); }}
                show={showGender} onShowChange={(s) => { setShowGender(s); setGenderTouched(true); }}
                savedPrivate={p.genderSaved && !p.gender} />
            </div>
          </div>

          <div className="mt-5 space-y-3">
            <div id="pf-tagline" className="scroll-mt-36">
            <Field label="Card tagline" pending={pend.tagline} error="Tagline missing — one line about you.">
              <input {...FIELDS.saveProfile.tagline} aria-label="Card tagline" value={tagline}
                aria-invalid={pend.tagline || undefined}
                onChange={(e) => setTagline(e.target.value)}
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm"
                style={pend.tagline ? pendingOutline : undefined}
                placeholder="Food creator · Bengaluru · Kannada" />
            </Field>
            </div>
            <div id="pf-handle" className="scroll-mt-36">
            <Field label="Handle — chamberofcreators.in/@" pending={pend.handle} error="Handle not claimed — pick your link name.">
              <input aria-label="Chamber handle" value={handle}
                aria-invalid={pend.handle || undefined}
                onChange={(e) => setHandle(e.target.value.replace(/[^a-zA-Z0-9._]/g, "").toLowerCase())}
                className="font-mono2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm"
                style={pend.handle ? pendingOutline : undefined}
                placeholder="yourname" />
            </Field>
            </div>
            <div id="pf-upi" className="scroll-mt-36">
            <Field label="UPI ID for payouts (optional · 0% commission)">
              <input {...FIELDS.saveProfile.upiId} aria-label="UPI ID for payouts (optional)" value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                className="font-mono2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm"
                placeholder="yourname@okhdfcbank" />
            </Field>
            {suggest.upi && (
              <p className="text-xs font-semibold text-[var(--dim)]">
                Optional — add it when you want brands to pay you by UPI.
              </p>
            )}
            </div>
            {p.role !== "BR" && (
              <Field label="Collab preference">
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Collab preference">
                  {([["paid-only", "Paid only"], ["barter-only", "Barter only"], ["paid-barter", "Paid + Barter"]] as const).map(([key, label]) => (
                    <button key={key} type="button" onClick={() => setCollabPref(key)}
                      aria-pressed={collabPref === key}
                      className="rounded-full border px-3.5 py-2 text-[13px] font-extrabold"
                      style={collabPref === key
                        ? { background: "var(--accent-soft)", color: "var(--accent)", borderColor: "var(--accent)" }
                        : { borderColor: "var(--border)", color: "var(--dim)" }}>
                      {label}
                    </button>
                  ))}
                </div>
              </Field>
            )}
            <label className="flex cursor-pointer items-center gap-2.5 text-sm font-semibold">
              <input type="checkbox" checked={showScore} onChange={(e) => setShowScore(e.target.checked)}
                className="h-5 w-5" aria-label="Show Organic Score on card" />
              Show Organic Score on card
            </label>
            {editError && <p role="alert" className="text-sm font-semibold" style={{ color: "var(--rose)" }}>{editError}</p>}
            <button type="button" disabled={saving}
              onClick={async () => {
                if (!name.trim()) { setEditError("Your name can't be empty."); return; }
                setEditError("");
                try {
                  await onSave({
                  role: p.role === "BR" ? "BR" : "CR", name: name.trim(), state, city,
                  category, language, tagline,
                  template, showRate, showScore, gender, showGender,
                  genderMode: genderTouched || !p.genderSaved ? "set" : "keep",
                  ...(handle.trim() ? { handle: handle.trim().toLowerCase() } : {}),
                  upiId: upiId.trim(),
                  craft, services, area, tools: tools.trim(),
                  serviceRates: serviceRates.filter((r) => r.label.trim() && r.price > 0),
                    portfolioSamples: samples, collabPref,
                  });
                  setSection("overview");
                } catch {
                  setEditError("Couldn’t save profile — check the fields and try again.");
                }
              }}
              className="w-full rounded-xl px-4 py-3 text-sm font-bold disabled:opacity-60"
              style={{ background: "var(--accent)", color: "var(--on-accent)" }}>
              {saving ? "Saving…" : "Save profile"}
            </button>
          </div>

          <div className="mt-6 flex items-center gap-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
            <Stars rating={5} />
            <p className="text-sm text-[var(--dim)]">
              Complete a deal to earn ratings.
            </p>
            <span className="ml-auto shrink-0"><ScoreRing score={81} size={58} /></span>
          </div>
        </div>
      </div>

    </section>
  );
}
