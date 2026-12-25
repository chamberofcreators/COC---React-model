import {
  BarChart3, Bookmark, Check, Crown, Eye, FileBadge, Filter, Megaphone,
  Sparkles, TrendingUp, X, Zap, type LucideIcon,
} from "lucide-react";
import { PLAN_INFO, inr } from "./lib";

/* Upgrade gates are inline banners only — never a popup, never blocking
   free applying/discovery. Shown where the limit is felt; dismissible. */

export type UpgradeFeature =
  | "credits" | "insights" | "shortlist" | "filters" | "featured"
  | "invoice" | "viewers" | "analytics" | "priority" | "general" | "brandkit";

const FEATURE_COPY: Record<UpgradeFeature, { icon: LucideIcon; title: string; body: string }> = {
  credits: {
    icon: Sparkles, title: "AI limit reached",
    body: "Free: 3 runs/month. Membership raises the cap.",
  },
  insights: {
    icon: TrendingUp, title: "Full 30-day trend",
    body: "Free keeps 7-day insights.",
  },
  shortlist: {
    icon: Bookmark, title: "Shortlist full (10)",
    body: "Growth makes shortlist unlimited.",
  },
  filters: {
    icon: Filter, title: "Audience filters",
    body: "Filter by audience, language and age.",
  },
  featured: {
    icon: Megaphone, title: "Featured gigs",
    body: "Growth: 2/month. Posting stays free.",
  },
  invoice: {
    icon: FileBadge, title: "Brand header",
    body: "Three templates free. Custom colours + font with membership.",
  },
  viewers: {
    icon: Eye, title: "Viewer names",
    body: "Free shows the count only.",
  },
  analytics: {
    icon: BarChart3, title: "Analytics",
    body: "Reply time and deal conversion.",
  },
  priority: {
    icon: Zap, title: "Priority placement",
    body: "Get seen first. Applying stays free.",
  },
  brandkit: {
    icon: Crown, title: "Save your custom Brand Kit",
    body: "Free: three templates on every tool. Membership: save custom logo, colours & font.",
  },
  general: {
    icon: Crown, title: "Chamber Membership",
    body: "More AI, Brand Kit, WhatsApp alerts, visibility. Core stays free.",
  },
};

export function UpgradeBanner({ feature, role, onClose, onSeePlans }: {
  feature: UpgradeFeature; role: "CR" | "BR";
  onClose: () => void; onSeePlans: () => void;
}) {
  const info = PLAN_INFO[role];
  const copy = FEATURE_COPY[feature];
  const Icon = copy.icon;
  return (
    <div role="complementary" aria-label="Upgrade"
      className="rise relative mb-5 flex flex-wrap items-center gap-3 overflow-hidden rounded-[var(--radius)] border border-[var(--border)] p-4 sm:p-5"
      style={{ background: "var(--accent-soft)" }}>
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--surface)]"
        style={{ color: "var(--accent)" }}>
        <Icon size={21} strokeWidth={2.1} />
      </span>
      <div className="min-w-0 flex-1 basis-56">
        <p className="font-display text-base font-extrabold leading-snug">{copy.title}</p>
        <p className="mt-0.5 text-sm font-semibold text-[var(--dim)]">
          {copy.body}{" "}
          <span className="font-extrabold text-[var(--text)]">
            {info.proName} {inr(info.monthly)}/mo
          </span>
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <button type="button" onClick={onSeePlans}
          className="cta-gradient inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 text-sm font-extrabold">
          <Crown size={15} /> See plans
        </button>
        <button type="button" onClick={onClose}
          className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-sm font-extrabold">
          <Check size={14} /> Continue free
        </button>
        <button type="button" aria-label="Dismiss upgrade banner" onClick={onClose}
          className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--dim)]">
          <X size={16} aria-hidden />
        </button>
      </div>
    </div>
  );
}
