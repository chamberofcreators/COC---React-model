import { useMemo, useRef, useState, type FormEvent } from "react";
import {
BadgeCheck, Ban, Copy, Crown, Download, FileBadge, FileDown, Flag, Link2, Lock, Plus, Send, ShieldCheck, Sparkles, Trash2,
} from "lucide-react";
import { BRAND_CREDIT, aiQuotaLabel, brandHeader, cycleMonths, cyclePerMonth, fmtDate, inr, readAppliedBrand, withBrandCredit, type BillingCycle, type Deal } from "./lib";
import { TemplateFrame, readableOn, useAppliedBrand, useToolTemplate } from "./brandkit";
import { BrandLogo, Confetti, PersonAvatar, ProfileDP } from "./visuals";
import { Field, Select, Sheet } from "./modals";
import { downloadA4Pdf, jpegsToPdf } from "./pdf";
import { IgStatusBadge } from "./instagram";
import { ProOptions, ProToggle, ToolSectionLabel, readToolInputs, shareOrCopy, type FlowRef } from "./toolflow";

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch { ok = false; }
    ta.remove();
    return ok;
  }
}

export function downloadText(filename: string, text: string, type = "text/plain") {
  // Applied Brand Kit / template auto-applies to every export, plus the
  // small Chamber credit footer, format-safe.
  const kit = readAppliedBrand();
  const header = brandHeader(kit);
  let branded = text;
  if (kit && header && !text.includes(header.split("\n")[0] ?? header)) {
    if (type === "text/html" && text.includes("</body>")) {
      branded = text.replace(/<body[^>]*>/i, (m) => `${m}<div style="background:${kit.primary};color:${readableOn(kit.primary)};padding:14px 18px;font-family:${kit.font};border-bottom:6px solid ${kit.secondary}">${kit.logo ? `<img src="${kit.logo}" alt="" style="max-height:40px;max-width:160px;object-fit:contain;vertical-align:middle;margin-right:12px" />` : ""}<strong>${header.replace(/\n/g, " · ")}</strong></div>`);
    } else if (type !== "text/calendar" && !filename.endsWith(".ics") && type !== "application/json") {
      branded = `${header}\n${"=".repeat(28)}\n\n${text}`;
    }
  }
  if (!text.includes("Created with Chamber of Creators")) {
    if (type === "text/calendar" || filename.endsWith(".ics")) {
      branded = text
        .replace(/BEGIN:VEVENT/g, `BEGIN:VEVENT\r\nDESCRIPTION:${BRAND_CREDIT}`)
        .replace("END:VCALENDAR", `X-CREATED-WITH:Chamber of Creators - https://chamberofcreators.in\r\nEND:VCALENDAR`);
    } else if (type === "text/html") {
      branded = text.includes("</body>")
        ? text.replace("</body>", `<footer style="margin-top:36px;border-top:1px solid #e5e5e5;padding-top:10px;color:#525252;font-size:12px">${BRAND_CREDIT}</footer></body>`)
        : withBrandCredit(text);
    } else if (type === "application/json") {
      try {
        const parsed = JSON.parse(text) as Record<string, unknown>;
        branded = JSON.stringify({ ...parsed, createdWith: BRAND_CREDIT }, null, 2);
      } catch { branded = text; }
    } else {
      branded = withBrandCredit(text);
    }
  }
  const url = URL.createObjectURL(new Blob([branded], { type }));
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  // Revoking immediately can cancel the download in some browsers.
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/* ================= Chamb AI (simulated, credit-based) ================= */
export const AI_LANGUAGES = [
  "Kannada (ಕನ್ನಡ)", "Hindi (हिन्दी)", "Tamil (தமிழ்)",
  "Telugu (తెలుగు)", "Marathi (मराठी)", "English", "Bengali (বাংলা)",
  "Malayalam (മലയാളം)", "Gujarati (ગુજરાતી)", "Punjabi (ਪੰਜਾਬੀ)",
  "Odia (ଓଡ଼ିଆ)", "Assamese (অসমীয়া)", "Urdu (اردو)", "Hinglish",
];
const LANG_GREETING: Record<string, string> = {
  Kannada: "ನಮಸ್ಕಾರ Bengaluru!", Hindi: "नमस्ते दोस्तों!", Tamil: "வணக்கம் மக்களே!",
  Telugu: "నమస్తే అందరికీ!", Marathi: "नमस्कार मंडळी!", English: "Hey everyone!",
};
const langKey = (lang: string) => lang.split(" ")[0] ?? "English";

export function chambReply(prompt: string, lang: string, _context: string): string {
  const q = prompt.toLowerCase();
  const l = langKey(lang);
  const greet = LANG_GREETING[l] ?? LANG_GREETING.English;
  if (/designer|logo|menu design|branding/.test(q) && /pitch|price|rate|charge/.test(q)) {
    return `Designer pitch (demo):\n"Logos + menus for Indiranagar cafés. Source files, 2 revisions. Kit ₹15,000; menu ₹5,000. 50% UPI advance."`;
  }
  if (/photographer|photo shoot|product shoot|wedding photo/.test(q)) {
    return `Photographer pitch (demo):\n"Menu/product shoots. 25 edited photos in 5 days. Half-day ₹12,000; wedding ₹35,000. Usage agreed upfront."`;
  }
  if (/editor|reel edit|editing/.test(q) && /pitch|price|rate/.test(q)) {
    return `Editor pitch (demo):\n"12 reels/month · hooks, captions, covers · 48h delivery · ₹800/reel."`;
  }
  if (/bio|about me|profile line/.test(q)) {
    return `Bio:\n"Local creator. Verified reach, clear rates, available this weekend. Keep 100%."`;
  }
  if (/shoot|photo|pricing|price my/.test(q)) {
    return `Shoot benchmark (demo):\n• Half-day: ₹4,500–₹6,500\n• Reel + shoot: ₹6,000–₹8,500\n• Full day: ₹10,000–₹15,000\n50% advance. Usage separate.`;
  }
  if (/deal|scope|contract|terms/.test(q)) {
    return `Deal terms:\n1 reel + 2 stories · Sunday 7pm\n₹3,500 · 50% advance\nOrganic repost 30 days · 1 revision`;
  }
  if (/caption|hashtag|reel|audio|post/.test(q)) {
    return `${greet}\n"${prompt.replace(/\.$/, "")} — Indiranagar, this weekend!"\n#BengaluruCreators #NammaBengaluru #${l}Reels\nAudio: acoustic beat, hook in 2 seconds.`;
  }
  if (/price|rate|negotiat|charge|budget|quote/.test(q)) {
    return `Reply:\n"Rate is on my C-Card: 1 revision + 30-day repost included. Tight budget? Try a bundle or part-barter."`;
  }
  if (/brief|hire|creator|brand|campaign/.test(q)) {
    return `Gig brief:\nWeekend launch reel · 3 creators\n1 reel + 2 stories · Sunday 7pm\n₹3,500 + meal each · local audience`;
  }
  if (/invoice|gst|tds|tax|payment/.test(q)) {
    return `GST/TDS:\n• GST 18% if registered\n• TDS 1% or 10%\n• Net = base + GST − TDS\nNot tax advice.`;
  }
  if (/tip|close|more|grow|collab/.test(q)) {
    return `This week:\n1. Add rates + availability\n2. Apply to 2 gigs\n3. Share 48-hour results`;
  }
  return `${greet}\nLead with verified numbers, rate and deadline. Payment direct by UPI, 0% commission.`;
}

export function ChambSheet({ context, prefill, creditsUsed, creditsLimit, onUseCredit, onClose, onUpgrade }: {
  context: string; prefill: string;
  creditsUsed: number; creditsLimit: number;
  onUseCredit: () => boolean; onClose: () => void;
  onUpgrade?: () => void;
}) {
  const [prompt, setPrompt] = useState(prefill);
  const [lang, setLang] = useState(AI_LANGUAGES[0] ?? "Kannada (ಕನ್ನಡ)");
  const [reply, setReply] = useState("");
  const [thinking, setThinking] = useState(false);
  const [copied, setCopied] = useState(false);
  const suggestions = [
    "Draft a reel deal",
    "Price my shoot",
    "Write my bio",
    "Kannada café caption",
  ];
  const ask = (text: string) => {
    const q = text.trim() || "Tip to close collabs";
    if (!onUseCredit()) {
      setReply(`AI limit reached (${creditsUsed}/${creditsLimit}). Membership raises it.`);
      return;
    }
    setThinking(true); setReply("");
    window.setTimeout(() => { setReply(chambReply(q, lang, context)); setThinking(false); }, 650);
  };
  return (
    <Sheet title="Chamber AI" onClose={onClose}>
      <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
        <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-1" style={{ color: "var(--accent)" }}>
          Context: {context}
        </span>
        <span className="rounded-full px-2.5 py-1" style={{ background: "var(--green-soft)", color: "var(--green)" }}>
          {aiQuotaLabel(creditsUsed, creditsLimit)}
        </span>
        <span className="text-[var(--dim)]">Simulated · Free: 3 AI runs/month</span>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-[var(--surface2)]" role="progressbar"
        aria-valuenow={creditsUsed} aria-valuemin={0} aria-valuemax={creditsLimit} aria-label="Chamber AI runs used">
        <div className="bar-animated h-full rounded-full" style={{ width: `${Math.min(100, (creditsUsed / Math.max(1, creditsLimit)) * 100)}%`, background: "var(--green)" }} />
      </div>
      {onUpgrade && creditsLimit - creditsUsed <= 2 && (
        <button type="button" onClick={onUpgrade}
          className="rise mt-3 flex w-full items-center gap-2.5 rounded-2xl px-3.5 py-3 text-left text-sm font-bold"
          style={{ background: "var(--gold-soft)", color: "var(--gold)" }}>
          <Crown size={18} className="shrink-0" />
          <span className="flex-1">
            {creditsUsed >= creditsLimit
              ? "AI runs used up."
              : `${creditsLimit - creditsUsed} AI run${creditsLimit - creditsUsed === 1 ? "" : "s"} left.`}
            <span className="block text-[13px] font-semibold opacity-90">Membership raises your AI limit.</span>
          </span>
          <span aria-hidden>→</span>
        </button>
      )}
      <div className="mt-4 flex flex-wrap gap-1.5">
        {suggestions.map((s) => (
          <button key={s} type="button" onClick={() => { setPrompt(s); ask(s); }}
            className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold">
            {s}
          </button>
        ))}
      </div>
      <form className="mt-4 space-y-3" onSubmit={(e: FormEvent) => { e.preventDefault(); ask(prompt); }}>
        <Select label="Reply language" value={lang} onChange={setLang} options={AI_LANGUAGES} />
        <Field label="Ask Chamber AI">
          <textarea aria-label="Ask Chamber AI" rows={3} value={prompt} onChange={(e) => setPrompt(e.target.value)}
            placeholder="Deal, price, bio or caption…"
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm text-[var(--text)]" />
        </Field>
        <button type="submit" disabled={thinking}
          className="flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold disabled:opacity-60"
          style={{ background: "var(--accent)", color: "var(--on-accent)" }}>
          <Sparkles size={16} /> {thinking ? "Thinking…" : "Ask AI · −1"}
        </button>
      </form>
      {thinking && (
        <div className="mt-4 space-y-2" aria-label="Chamber AI is thinking">
          <div className="skeleton h-4 w-3/4 rounded-full" />
          <div className="skeleton h-4 w-1/2 rounded-full" />
          <div className="skeleton h-4 w-2/3 rounded-full" />
        </div>
      )}
      {reply && (
        <div className="rise mt-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-[var(--text)]">{reply}</p>
          <button type="button"
            onClick={async () => setCopied(await copyText(reply))}
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs font-bold">
            <Copy size={13} /> {copied ? "Copied ✓" : "Copy reply"}
          </button>
        </div>
      )}
    </Sheet>
  );
}

type AiInputs = { lang: string; prompt: string; mode: "caption" | "bio" | "hashtags"; out: string; tone?: string; length?: string; emoji?: boolean; tagCount?: number };

export function AiStudio({ creditsUsed, creditsLimit, onUseCredit, onNotice, onUpgrade, onGateCopy, flowRef, isPro = false }: {
  creditsUsed: number; creditsLimit: number; isPro?: boolean;
  onUseCredit: () => boolean; onNotice: (msg: string) => void;
  onUpgrade?: () => void;
  /** Free-tools funnel: copying/sharing the result prompts free signup. */
  onGateCopy?: (action: () => void) => void;
  /** Deals-menu instance: create→save→view with saved versions. */
  flowRef?: FlowRef;
}) {
  const [restored] = useState(() => flowRef ? readToolInputs<AiInputs>("ai") : null);
  const [lang, setLang] = useState(restored?.lang ?? AI_LANGUAGES[0] ?? "Kannada (ಕನ್ನಡ)");
  const [prompt, setPrompt] = useState(restored?.prompt ?? "");
  const [mode, setMode] = useState<"caption" | "bio" | "hashtags">(restored?.mode ?? "caption");
  const [run, setRun] = useState(0);
  const [out, setOut] = useState(restored?.out ?? "");
  const [busy, setBusy] = useState(false);
  const [tone, setTone] = useState(restored?.tone ?? "Friendly");
  const [length, setLength] = useState(restored?.length ?? "Standard");
  const [emoji, setEmoji] = useState(restored?.emoji ?? true);
  const [tagCount, setTagCount] = useState(restored?.tagCount ?? 4);
  const generate = () => {
    if (!onUseCredit()) {
      setOut(`AI limit reached (${creditsUsed}/${creditsLimit}). Membership raises it.`);
      return;
    }
    setBusy(true); setOut("");
    const topic = prompt.trim() || "cold brew launch at an Indiranagar café";
    const hooks = ["price reveal in 7 seconds", "behind-the-counter first look", "customer reaction hook", "before/after transformation"];
    const hook = hooks[run % hooks.length];
    setRun((n) => n + 1);
    window.setTimeout(() => {
      const tags = ["#Indiranagar", "#Koramangala", "#NammaBengaluru", "#BengaluruCreators", "#SupportLocal", "#ChamberOfCreators"]
        .slice(0, tagCount).join(" ");
      let text = mode === "bio"
        ? chambReply(`bio for a creator who does ${topic}`, lang, "AI Studio")
        : mode === "hashtags"
          ? `${chambReply(`caption for ${topic}`, lang, "AI Studio")}${tags ? `\n\n${tags}` : ""}`
          : `${chambReply(`caption for ${topic}`, lang, "AI Studio")}\n\nHook: ${hook}.`;
      if (tone === "Funny") text += "\nWallet said yes. Calendar said book it. 😄";
      else if (tone === "Premium") text = text.replace(/!+/g, ".");
      if (length === "Short") text = text.split("\n").slice(0, 2).join("\n");
      else if (length === "Long") text += "\nSave this, share with your person, and tell us your pick in comments.";
      if (emoji && !text.startsWith("✨")) text = `✨ ${text}`;
      setOut(text);
      setBusy(false);
    }, 650);
  };
  if (flowRef) {
    const body = out && !out.startsWith("AI limit reached") ? out : "";
    flowRef.current = {
      title: "Chamber AI Studio",
      summary: `${mode} · ${prompt.trim() || "AI result"}`,
      body,
      validate: () => {
        if (!body) { onNotice("Generate first, then save."); return false; }
        return true;
      },
      download: () => { downloadText("chamber-ai.txt", body); onNotice("Downloaded."); },
      share: () => { void shareOrCopy("Chamber AI Studio", body, onNotice); },
      downloadReady: !!restored?.out,
      inputs: { lang, prompt, mode, out, tone, length, emoji, tagCount } satisfies AiInputs,
    };
  }
  return (
    <section className="rise rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5" aria-label="Chamber AI Studio">
      <ToolSectionLabel>Editor</ToolSectionLabel>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <h3 className="font-display text-lg font-bold">Chamber AI Studio</h3>
        <span className="ml-auto rounded-full px-2.5 py-1 text-xs font-bold" style={{ background: "var(--green-soft)", color: "var(--green)" }}>
          {aiQuotaLabel(creditsUsed, creditsLimit)}
        </span>
      </div>
      <p className="mt-1 text-sm text-[var(--dim)]">
        Captions, bios, hashtags. Simulated.
      </p>
      <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="AI helper mode">
        {([["caption", "Caption"], ["bio", "Bio"], ["hashtags", "Hashtags"]] as const).map(([m, label]) => (
          <button key={m} type="button" onClick={() => setMode(m)} aria-pressed={mode === m}
            className="rounded-full px-3.5 py-2 text-sm font-extrabold"
            style={mode === m
              ? { background: "var(--text)", color: "var(--bg)" }
              : { background: "var(--surface)", color: "var(--dim)", border: "1px solid var(--border)" }}>
            {label}
          </button>
        ))}
      </div>
      {onUpgrade && creditsLimit - creditsUsed <= 2 && (
        <button type="button" onClick={onUpgrade}
          className="rise mt-3 flex w-full items-center gap-2.5 rounded-2xl px-3.5 py-3 text-left text-sm font-bold"
          style={{ background: "var(--gold-soft)", color: "var(--gold)" }}>
          <Crown size={18} className="shrink-0" />
          <span className="flex-1">
            {creditsUsed >= creditsLimit ? "AI runs used up." : `${creditsLimit - creditsUsed} AI runs left.`}
            <span className="block text-[13px] font-semibold opacity-90">Membership raises your limit.</span>
          </span>
          <span aria-hidden>→</span>
        </button>
      )}
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Select label="Language" value={lang} onChange={setLang} options={AI_LANGUAGES} />
        <Field label={mode === "bio" ? "Your craft & area" : "Reel topic"}>
          <input aria-label={mode === "bio" ? "Your craft and area" : "Reel topic"} value={prompt} onChange={(e) => setPrompt(e.target.value)}
            placeholder={mode === "bio" ? "e.g. food photographer, Indiranagar" : "e.g. cold brew launch at an Indiranagar café"}
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm text-[var(--text)]" />
        </Field>
      </div>
      <ProOptions hint="voice & length">
        <Select label="Tone" value={tone} onChange={setTone}
          options={["Friendly", "Funny", "Premium"]} />
        <Select label="Length" value={length} onChange={setLength}
          options={["Short", "Standard", "Long"]} />
        <Field label="Hashtags (tags mode)">
          <input aria-label="AI hashtag count" type="number"
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm text-[var(--text)]"
            value={tagCount} onChange={(e) => setTagCount(Math.min(6, Math.max(0, Number(e.target.value) || 0)))} />
        </Field>
        <ProToggle label="Emoji opener" hint="✨ at the start"
          checked={emoji} onChange={setEmoji} />
      </ProOptions>
      <button type="button" onClick={generate} disabled={busy}
        className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold disabled:opacity-60"
        style={{ background: "var(--accent)", color: "var(--on-accent)" }}>
        <Sparkles size={16} /> {busy ? "Generating…" : mode === "bio" ? "Generate bio · −1" : mode === "hashtags" ? "Generate tags · −1" : "Generate caption · −1"}
      </button>
      {busy && <div className="mt-4 space-y-2"><div className="skeleton h-4 w-3/4 rounded-full" /><div className="skeleton h-4 w-1/2 rounded-full" /></div>}
      {out && out.startsWith("AI limit reached") && (
        <p role="alert" className="mt-4 text-sm font-bold" style={{ color: "var(--rose)" }}>{out}</p>
      )}
      {out && !out.startsWith("AI limit reached") && (
        <TemplateFrame toolKey="ai" label="Chamber AI Studio" isPro={isPro}
          onUpgrade={onUpgrade} onNotice={onNotice}>
        <div data-tool-result aria-live="polite" aria-label={`Live preview — AI ${mode}`} className="output-preview rise">
          <p className="output-preview-bar">Preview · AI {mode} · {lang.split(" ")[0]}<span className="output-live">Live</span></p>
          <div className="output-paper">
          <p className="whitespace-pre-wrap leading-relaxed">{out}</p>
          <p className="output-foot"><span>Simulated AI · edit before posting</span><span>Created with Chamber of Creators</span></p>
          <button type="button" onClick={() => {
            const copy = async () => onNotice(await copyText(out) ? "Copied." : "Couldn’t copy.");
            if (onGateCopy) onGateCopy(() => { void copy(); }); else void copy();
          }}
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-bold">
            <Copy size={13} /> Copy output
          </button>
          </div>
        </div>
        </TemplateFrame>
      )}
    </section>
  );
}

/* ================= Safe chat & direct payment ================= */
export type ChatPartner = { creatorName: string; businessName: string; status: Deal["status"]; amount: number };

export function DirectPaymentSteps({ status, amount }: { status: Deal["status"]; amount: number }) {
  const stage = status === "paid" ? 3 : status === "brief" || status === "accepted" ? 1 : 2;
  const labels = ["Agreed", "Delivered", "Paid direct"];
  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <p className="font-display text-sm font-bold">Direct payment</p>
        <span className="rounded-full px-2.5 py-0.5 text-xs font-extrabold"
          style={stage === 3
            ? { background: "var(--green-soft)", color: "var(--green)" }
            : { background: "var(--gold-soft)", color: "var(--gold)" }}>
          {stage === 3 ? "Paid ✓" : stage === 2 ? "Due" : "Agreed"}
        </span>
      </div>
      <ol className="mt-2.5 grid grid-cols-3 gap-1.5 text-center text-xs font-bold" aria-label={`Direct payment stage: ${labels[stage - 1]}`}>
        {labels.map((l, i) => (
          <li key={l} className="rounded-lg px-1 py-2 transition-colors duration-500"
            style={i < stage
              ? { background: "var(--green-soft)", color: "var(--green)" }
              : { background: "var(--surface2)", color: "var(--dim)" }}>
            {i < stage ? "✓ " : ""}{l}
          </li>
        ))}
      </ol>
      <p className="mt-2 text-xs text-[var(--dim)]">
        {stage === 3
          ? `${inr(amount)} paid direct by UPI · 0% commission.`
          : `${inr(amount)} paid direct by UPI on delivery · 0% commission.`}
      </p>
    </div>
  );
}

type Msg = { from: "you" | "them"; text: string; time: string };

export function ChatPanel({ deals, partner, onNotice, ownName, ownKind = "person", igLookup }: {
  deals: Deal[]; partner: ChatPartner | null; onNotice: (msg: string) => void;
  ownName?: string; ownKind?: "person" | "brand";
  igLookup?: (name: string, kind: "person" | "brand") => { linked: boolean; handle?: string } | undefined;
}) {
  const options: ChatPartner[] = useMemo(() => {
    const fromDeals = deals.map((d) => ({
      creatorName: d.creatorName, businessName: d.businessName, status: d.status, amount: d.amount,
    }));
    if (partner && !fromDeals.some((d) => d.creatorName === partner.creatorName && d.businessName === partner.businessName)) {
      return [partner, ...fromDeals];
    }
    return fromDeals;
  }, [deals, partner]);
  const [sel, setSel] = useState(0);
  const current = options[Math.min(sel, Math.max(0, options.length - 1))];
  const [threads, setThreads] = useState<Record<string, Msg[]>>({});
  const [draft, setDraft] = useState("");
  const [blocked, setBlocked] = useState<Record<string, boolean>>({});
  const timer = useRef<number | undefined>(undefined);

  if (!current) {
    return <p className="rounded-[var(--radius)] border border-dashed border-[var(--border)] bg-[var(--surface)] p-6 text-center text-sm text-[var(--dim)]">
      No deals yet — the calm before the UPI pings.
    </p>;
  }
  const key = `${current.businessName}×${current.creatorName}`;
  const seed: Msg[] = [
    { from: "them", text: `Namaskara! Shoot Saturday morning?`, time: "10:24 am" },
    { from: "you", text: "Works. Post Sunday 7pm. Advance by UPI?", time: "10:31 am" },
    { from: "them", text: "Done — advance sent direct by UPI. Menu + pin here.", time: "10:33 am" },
  ];
  const messages = threads[key] ?? seed;
  const isBlocked = !!blocked[key];
  const accepted = current.status !== "brief";

  const send = (e: FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || isBlocked) return;
    setDraft("");
    setThreads((t) => ({ ...t, [key]: [...(t[key] ?? seed), { from: "you" as const, text, time: "now" }] }));
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      setThreads((t) => ({
        ...t,
        [key]: [...(t[key] ?? seed), {
          from: "them" as const, time: "now",
          text: "Noted. See you there!",
        }],
      }));
    }, 1100);
  };

  return (
    <div className="grid gap-3 lg:grid-cols-[1fr_1.5fr]">
      <section className="rise h-fit rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5" aria-label="Direct payment status">
        <DirectPaymentSteps status={current.status} amount={current.amount} />
        <div className="mt-4 border-t border-[var(--border)] pt-4">
          <Field label="Deal conversation">
            <select aria-label="Deal conversation" value={sel} onChange={(e) => setSel(Number(e.target.value))}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm">
              {options.map((o, i) => (
                <option key={o.businessName + o.creatorName} value={i}>{o.businessName} × {o.creatorName}</option>
              ))}
            </select>
          </Field>
        </div>
      </section>

      <section className="rise rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5" aria-label="Safe in-app chat">
        <div className="flex flex-wrap items-start gap-3">
          <span className="relative shrink-0">
            <PersonAvatar name={current.creatorName} size={44} />
            <span className="absolute -bottom-1 -right-2 rounded-lg bg-[var(--surface)] p-[2px]">
              <BrandLogo name={current.businessName} category="Lifestyle" size={22} />
            </span>
          </span>
          <div className="min-w-[180px] flex-1">
            <h3 className="flex flex-wrap items-center gap-1.5 font-display font-bold leading-snug">
              <span>Chat · {current.businessName}</span>
              {igLookup?.(current.businessName, "brand") && <IgStatusBadge {...igLookup(current.businessName, "brand")!} size={17} />}
              <span>× {current.creatorName}</span>
              {igLookup?.(current.creatorName, "person") && <IgStatusBadge {...igLookup(current.creatorName, "person")!} size={17} />}
            </h3>
            <p className="mt-0.5 flex items-start gap-1.5 text-xs font-semibold leading-snug" style={{ color: accepted ? "var(--green)" : "var(--gold)" }}>
              <Lock size={12} />
              {accepted
                ? "Deal confirmed · contact shared"
                : "Contact hidden until confirmation"}
            </p>
          </div>
          <div className="flex shrink-0 gap-1.5">
            <button type="button" onClick={() => onNotice("Report logged.")}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 py-1.5 text-xs font-bold">
              <Flag size={12} /> Report
            </button>
            <button type="button" aria-pressed={isBlocked}
              onClick={() => {
                setBlocked((b) => ({ ...b, [key]: !b[key] }));
                onNotice(isBlocked ? "Unblocked." : "Blocked.");
              }}
              className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-bold"
              style={isBlocked ? { background: "var(--rose)", color: "#fff", borderColor: "var(--rose)" } : { borderColor: "var(--border)" }}>
              <Ban size={12} /> {isBlocked ? "Blocked" : "Block"}
            </button>
          </div>
        </div>

        <div className="mt-4 max-h-80 space-y-2.5 overflow-y-auto rounded-2xl bg-[var(--surface2)] p-3.5" aria-live="polite">
          <p className="mx-auto w-fit rounded-full bg-[var(--surface)] px-3 py-1 text-xs font-bold text-[var(--dim)]">
            <ShieldCheck size={11} className="mr-1 inline" /> Terms in writing. Payment direct by UPI.
          </p>
          {messages.map((m, i) => (
            <div key={i} className={`ticker-item flex items-end gap-2 ${m.from === "you" ? "justify-end" : "justify-start"}`}>
              {m.from === "them" && <ProfileDP name={current.creatorName} size={28} />}
              <div className="max-w-[78%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed"
                style={m.from === "you"
                  ? { background: "var(--accent)", color: "var(--on-accent)", borderBottomRightRadius: 6 }
                  : { background: "var(--surface)", color: "var(--text)", borderBottomLeftRadius: 6 }}>
                <p>{m.text}</p>
                <p className="mt-0.5 text-right text-xs opacity-70">{m.time}</p>
              </div>
              {m.from === "you" && <ProfileDP name={ownName ?? "You"} kind={ownKind} size={28} />}
            </div>
          ))}
          {isBlocked && <p className="text-center text-xs font-bold" style={{ color: "var(--rose)" }}>You blocked this conversation.</p>}
        </div>

        <form onSubmit={send} className="mt-3 flex gap-2">
          <input aria-label="Chat safely inside Chamber" value={draft} disabled={isBlocked}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={isBlocked ? "Blocked" : "Message…"}
            className="min-w-0 flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm disabled:opacity-50" />
          <button type="submit" disabled={isBlocked || !draft.trim()}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-bold disabled:opacity-50"
            style={{ background: "var(--accent)", color: "var(--on-accent)" }}>
            <Send size={15} /> Send
          </button>
        </form>
      </section>
    </div>
  );
}

/* ================= Invoice generator ================= */
type InvoiceInputs = {
  party: string; lines: { desc: string; qty: number; rate: number }[];
  gstOn: boolean; tdsRate: number; brandedOff: boolean;
  invoiceDate?: string; dueDays?: number; discountPct?: number;
  upiId?: string; clientGstin?: string;
};

export function InvoiceGenerator({ defaultParty, defaultAmount, onNotice, isPro = false, brandName = "", chamberId = "", onUpgrade, onGateDownload, flowRef }: {
  defaultParty: string; defaultAmount: number; onNotice: (msg: string) => void;
  isPro?: boolean; brandName?: string; chamberId?: string; onUpgrade?: () => void;
  /** Free-tools funnel: guest download prompts free signup, then resumes. */
  onGateDownload?: (action: () => void) => void;
  flowRef?: FlowRef;
}) {
  const gated = (action: () => void) => onGateDownload ? onGateDownload(action) : action();
  const [restored] = useState(() => readToolInputs<InvoiceInputs>("invoice"));
  const [party, setParty] = useState(restored?.party ?? defaultParty);
  const [lines, setLines] = useState<{ desc: string; qty: number; rate: number }[]>(restored?.lines ?? [
    { desc: "1 Reel + 2 Stories — Weekend Café Launch", qty: 1, rate: defaultAmount },
  ]);
  const base = lines.reduce((n, l) => n + l.qty * l.rate, 0);
  const [gstOn, setGstOn] = useState(restored?.gstOn ?? true);
  const [tdsRate, setTdsRate] = useState(restored?.tdsRate ?? 1);
  const brandKit = useAppliedBrand(isPro);
  const [brandedOff, setBrandedOff] = useState(restored?.brandedOff ?? false);
  const branded = !!brandKit && !brandedOff;
  const useKit = branded;
  /* Three best invoice templates + Custom beside the preview.
     Brand Kit (its own place) only lends name/logo to the header. */
  const tpl = useToolTemplate({
    toolKey: "invoice", label: "Invoice Generator",
    isPro, onUpgrade, onNotice,
  });
  const [invoiceDate, setInvoiceDate] = useState(restored?.invoiceDate ?? new Date().toISOString().slice(0, 10));
  const [dueDays, setDueDays] = useState(restored?.dueDays ?? 7);
  const [discountPct, setDiscountPct] = useState(restored?.discountPct ?? 0);
  const [upiId, setUpiId] = useState(restored?.upiId ?? "");
  const [clientGstin, setClientGstin] = useState(restored?.clientGstin ?? "");
  const discount = Math.round(base * discountPct / 100);
  const taxable = base - discount;
  const gst = gstOn ? Math.round(taxable * 0.18) : 0;
  const tds = Math.round(taxable * (tdsRate / 100));
  const net = taxable + gst - tds;
  const invNo = useMemo(() => `INV-${new Date().getFullYear()}-${String(1000 + (Math.abs(base * 7 + party.length * 131) % 9000))}`, [base, party]);
  const today = invoiceDate ? new Date(`${invoiceDate}T00:00:00`) : new Date();
  const due = new Date(today.getTime() + dueDays * 86400000);
  const fmt = (d: Date) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  const text = [
    branded && (brandKit?.name || brandName)
      ? `${(brandKit?.name || brandName).toUpperCase()}${brandKit?.handle ? ` · chamberofcreators.in/@${brandKit.handle}` : chamberId ? ` · ${chamberId}` : ""} — INVOICE`
      : "CHAMBER OF CREATORS — INVOICE (demo)",
    `Invoice No: ${invNo}`,
    `Date: ${fmt(today)} · Due: ${fmt(due)} (${dueDays} days)`,
    `Bill To: ${party.trim() || "—"}${clientGstin.trim() ? ` · GSTIN ${clientGstin.trim()}` : ""}`,
    ...lines.filter((l) => l.desc.trim()).map((l) =>
      `${l.desc} × ${l.qty} @ ${inr(l.rate)} = ${inr(l.qty * l.rate)}`),
    `Base Fee: ${inr(base)}`,
    ...(discount > 0 ? [`Discount (${discountPct}%): -${inr(discount)}`] : []),
    `GST (18%): ${gstOn ? inr(gst) : "Not applicable (not GST-registered)"}`,
    `TDS Deducted (${tdsRate}% of base): -${inr(tds)}`,
    `Net Receivable: ${inr(net)}`,
    upiId.trim() ? `Payment: direct UPI to ${upiId.trim()} (0% commission).`
      : "Payment: direct UPI from brand to creator (0% commission).",
    BRAND_CREDIT,
  ].join("\n");
  const valid = () => {
    if (!party.trim()) { onNotice("Add bill-to name."); return false; }
    if (!lines.some((l) => l.desc.trim())) { onNotice("Add a line item."); return false; }
    if (!(base > 0)) { onNotice("Add amount."); return false; }
    return true;
  };
  const inputCls = "w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm text-[var(--text)]";
  const rowCls = "rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm";
  /* Print PDF renders the same invoice document as the preview:
     A4 at 300 dpi, table + totals, extra pages for long line lists. */
  const downloadPdf = async () => {
    const W = 2480, H = 3508, M = 240;
    const accent = tpl.theme.primary;
    const font = tpl.theme.font;
    const display = tpl.theme.font;
    let logo: HTMLImageElement | null = null;
    if (useKit && brandKit?.logo) {
      logo = await new Promise((resolve) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = brandKit.logo;
      });
    }
    const wrapText = (g: CanvasRenderingContext2D, text: string, max: number) => {
      const words = text.split(/\s+/).filter(Boolean);
      const out: string[] = []; let line = "";
      for (const w of words) {
        if (g.measureText(`${line} ${w}`.trim()).width > max && line) { out.push(line); line = w; }
        else line = `${line} ${w}`.trim();
      }
      if (line) out.push(line);
      return out.length ? out : [""];
    };
    const rows = lines.filter((l) => l.desc.trim());
    const pages: HTMLCanvasElement[] = [];
    let rowIdx = 0; let pageNo = 0;
    do {
      pageNo += 1;
      const canvas = document.createElement("canvas");
      canvas.width = W; canvas.height = H;
      const g = canvas.getContext("2d");
      if (!g) { onNotice("Couldn't render PDF."); return; }
      g.fillStyle = "#ffffff"; g.fillRect(0, 0, W, H);
      g.fillStyle = accent; g.fillRect(0, 0, W, 30);
      g.fillStyle = tpl.theme.secondary; g.fillRect(0, 30, W, 14);
      g.fillStyle = "#111111"; g.textAlign = "left";
      let y = 300;
      if (pageNo === 1 && logo) {
        const scale = Math.min(520 / logo.width, 240 / logo.height, 1);
        g.drawImage(logo, M, 170, logo.width * scale, logo.height * scale);
        y = 230 + logo.height * scale;
      }
      g.fillStyle = accent;
      g.font = `700 52px ${font}`;
      g.fillText((branded && (brandKit?.name || brandName) ? (brandKit?.name || brandName) : "CHAMBER OF CREATORS").toUpperCase(), M, y);
      g.fillStyle = "#111111";
      g.font = `800 170px ${display}`;
      g.fillText(pageNo > 1 ? "Invoice · continued" : "Invoice", M, y + 190);
      g.textAlign = "right";
      g.font = `600 58px ${font}`;
      g.fillStyle = "#525252";
      g.fillText(`No. ${invNo}`, W - M, y + 40);
      g.fillText(`Date ${fmt(today)}`, W - M, y + 130);
      g.fillText(`Due ${fmt(due)}`, W - M, y + 220);
      g.textAlign = "left"; g.fillStyle = "#111111";
      y += 300;
      g.fillStyle = accent; g.fillRect(M, y, W - M * 2, 10);
      g.fillStyle = "#111111";
      y += 130;
      g.font = `800 50px ${font}`; g.fillStyle = "#737373";
      g.fillText("BILL TO", M, y);
      g.fillStyle = "#111111"; g.font = `800 84px ${display}`;
      for (const line of wrapText(g, party.trim() || "—", W - M * 2)) { y += 100; g.fillText(line, M, y); }
      y += 130;
      // Table header
      g.font = `800 48px ${font}`; g.fillStyle = "#737373";
      g.fillText("WORK", M, y);
      g.textAlign = "right";
      g.fillText("QTY", W - M - 760, y);
      g.fillText("RATE", W - M - 380, y);
      g.fillText("AMOUNT", W - M, y);
      g.textAlign = "left";
      y += 34; g.fillStyle = "#111111"; g.fillRect(M, y, W - M * 2, 6); y += 30;
      const bottom = H - 760; // room for totals + footer
      while (rowIdx < rows.length) {
        const l = rows[rowIdx]!;
        g.font = `600 66px ${font}`;
        const descLines = wrapText(g, l.desc, W - M * 2 - 860);
        const need = descLines.length * 84 + 56;
        if (y + need > bottom && rowIdx > 0) break;
        y += 84;
        descLines.forEach((line, li) => g.fillText(line, M, y + li * 84));
        g.textAlign = "right"; g.font = `600 66px ${font}`;
        g.fillText(String(l.qty), W - M - 760, y);
        g.fillText(inr(l.rate), W - M - 380, y);
        g.font = `800 66px ${font}`;
        g.fillText(inr(l.qty * l.rate), W - M, y);
        g.textAlign = "left";
        y += (descLines.length - 1) * 84 + 52;
        g.strokeStyle = "#e5e5e5"; g.lineWidth = 3; g.setLineDash([10, 10]);
        g.beginPath(); g.moveTo(M, y); g.lineTo(W - M, y); g.stroke(); g.setLineDash([]);
        y += 26;
        rowIdx += 1;
      }
      if (rowIdx >= rows.length) {
        // Totals block, right aligned like the preview
        const tx = W - M - 880;
        y += 90;
        const totalRow = (label: string, value: string, colour = "#111111") => {
          g.font = `600 62px ${font}`; g.fillStyle = "#525252"; g.textAlign = "left";
          g.fillText(label, tx, y);
          g.font = `800 62px ${font}`; g.fillStyle = colour; g.textAlign = "right";
          g.fillText(value, W - M, y);
          g.textAlign = "left"; g.fillStyle = "#111111";
          y += 92;
        };
        totalRow("Base fee", inr(base));
        if (discount > 0) totalRow(`Discount (${discountPct}%)`, `-${inr(discount)}`, "#b91c1c");
        totalRow("GST (18%)", gstOn ? inr(gst) : "—");
        totalRow(`TDS deducted (${tdsRate}%)`, `-${inr(tds)}`, "#b91c1c");
        y += 16;
        g.fillStyle = accent;
        g.beginPath(); g.roundRect(tx - 36, y - 84, 880 + 72, 150, 36); g.fill();
        g.fillStyle = "#ffffff";
        g.font = `800 70px ${display}`; g.textAlign = "left";
        g.fillText("Net receivable", tx, y + 14);
        g.textAlign = "right"; g.font = `800 76px ${font}`;
        g.fillText(inr(net), W - M, y + 14);
        g.textAlign = "left";
      }
      g.fillStyle = "#737373"; g.font = `600 46px ${font}`; g.textAlign = "center";
      g.fillText(
        `Direct UPI${upiId.trim() ? ` ${upiId.trim()}` : ""} · 0% commission · due in ${dueDays} days${pages.length || rowIdx < rows.length ? ` · Page ${pageNo}` : ""}`,
        W / 2, H - 260);
      g.fillText("Created with Chamber of Creators · chamberofcreators.in", W / 2, H - 180);
      pages.push(canvas);
    } while (rowIdx < rows.length && pages.length < 12);
    const rendered = await Promise.all(pages.map(async (canvas) => ({
      jpeg: await new Promise<Uint8Array>((resolve) => {
        canvas.toBlob(async (blob) => resolve(blob ? new Uint8Array(await blob.arrayBuffer()) : new Uint8Array()), "image/jpeg", 0.95);
      }),
      w: canvas.width, h: canvas.height,
    })));
    const a = document.createElement("a");
    a.href = URL.createObjectURL(jpegsToPdf(rendered));
    a.download = `${invNo}.pdf`;
    document.body.appendChild(a); a.click(); a.remove();
    window.setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    onNotice(`Invoice A4 PDF downloaded${pages.length > 1 ? ` · ${pages.length} pages` : ""}.`);
  };
  if (flowRef) {
    flowRef.current = {
      title: "Invoice Generator",
      summary: `${invNo} · ${party.trim() || "Invoice"} · net ${inr(net)}`,
      body: text,
      validate: valid,
      download: () => { void downloadPdf(); },
      downloadLabel: "Download invoice PDF",
      share: () => { void shareOrCopy(`Invoice ${invNo}`, text, onNotice); },
      downloadReady: !!restored,
      inputs: { party, lines, gstOn, tdsRate, brandedOff, invoiceDate, dueDays, discountPct, upiId, clientGstin } satisfies InvoiceInputs,
    };
  }
  return (
    <section className="rise rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5" aria-label="GST and TDS invoice generator">
      <ToolSectionLabel>Editor</ToolSectionLabel>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <h3 className="font-display text-lg font-bold">Invoice Generator</h3>
        <span className="font-mono2 ml-auto rounded-full bg-[var(--surface2)] px-2.5 py-1 text-xs font-bold">{invNo}</span>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Field label="Bill to (brand / creator)">
          <input aria-label="Bill to" className={inputCls} value={party} onChange={(e) => setParty(e.target.value)} placeholder="e.g. Café Aroma (BR-715304)" />
        </Field>
        <div className="sm:col-span-2">
          <p className="mb-1 text-xs font-bold uppercase tracking-wide text-[var(--dim)]">Line items — any client</p>
          <ul className="space-y-2">
            {lines.map((l, i) => (
              <li key={i} className="flex flex-wrap items-center gap-2">
                <input aria-label={`Line ${i + 1} description`} className={`${rowCls} min-w-0 flex-1 basis-40`}
                  value={l.desc} placeholder="Work"
                  onChange={(e) => setLines(lines.map((x, j) => j === i ? { ...x, desc: e.target.value } : x))} />
                <input aria-label={`Line ${i + 1} quantity`} type="number" min={1} className={`${rowCls} w-20 shrink-0`}
                  value={l.qty}
                  onChange={(e) => setLines(lines.map((x, j) => j === i ? { ...x, qty: Math.max(1, Number(e.target.value) || 1) } : x))} />
                <input aria-label={`Line ${i + 1} rate in rupees`} type="number" min={0} className={`${rowCls} w-28 shrink-0`}
                  value={l.rate} placeholder="₹ rate"
                  onChange={(e) => setLines(lines.map((x, j) => j === i ? { ...x, rate: Math.max(0, Number(e.target.value) || 0) } : x))} />
                <span className="font-mono2 w-24 text-right text-sm font-bold">{inr(l.qty * l.rate)}</span>
                <button type="button" aria-label={`Remove line ${i + 1}`}
                  onClick={() => setLines(lines.filter((_, j) => j !== i))}
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border)]"
                  style={{ color: "var(--rose)" }}><Trash2 size={15} /></button>
              </li>
            ))}
          </ul>
          <button type="button" onClick={() => setLines([...lines, { desc: "", qty: 1, rate: 0 }])}
            className="mt-2 rounded-full border border-[var(--border)] px-4 py-2 text-[13px] font-extrabold">
            <Plus size={14} className="mr-1 inline" /> Add line
          </button>
        </div>
        <Field label="TDS rate">
          <select aria-label="TDS rate" className={inputCls} value={tdsRate} onChange={(e) => setTdsRate(Number(e.target.value))}>
            <option value={0}>0% (None)</option>
            <option value={1}>1% (194C · Individual)</option>
            <option value={2}>2% (194C · Company)</option>
            <option value={10}>10% (194J · Professional)</option>
          </select>
        </Field>
      </div>
      <label className="mt-3 flex cursor-pointer items-center gap-2.5 text-sm font-semibold">
        <input type="checkbox" checked={gstOn} onChange={(e) => setGstOn(e.target.checked)} className="h-5 w-5" aria-label="Add 18 percent GST" />
        Add 18% GST {gstOn ? "" : "(only if GST-registered)"}
      </label>
      <button type="button" aria-pressed={branded}
        onClick={() => { if (!brandKit) { onUpgrade?.(); return; } setBrandedOff(!brandedOff); }}
        className="mt-3 flex w-full items-center gap-2.5 rounded-2xl border border-[var(--border)] px-3.5 py-3 text-left text-sm font-bold">
        <FileBadge size={18} style={{ color: "var(--accent)" }} />
        <span className="flex-1">
          {branded ? `Header: ${brandKit?.name || brandName || "your brand"}` : "Brand header"}
          <span className="block text-[13px] font-semibold text-[var(--dim)]">
            {brandKit ? "Your name + logo on the header — template below sets colours + font"
              : "Header name from your Brand Kit — templates below are free"}
          </span>
        </span>
        {!brandKit && <Crown size={17} style={{ color: "var(--gold)" }} />}
        {brandKit && <span className="text-xs font-extrabold" style={{ color: branded ? "var(--green)" : "var(--dim)" }}>{branded ? "ON" : "OFF"}</span>}
      </button>
      {useKit && brandKit && (
        <div className="mt-3 flex items-center gap-3 rounded-2xl border border-black/10 px-4 py-3"
          style={{ background: tpl.theme.primary, color: readableOn(tpl.theme.primary), fontFamily: tpl.theme.font }}>
          {brandKit.logo && <img src={brandKit.logo} alt="" className="max-h-9 max-w-20 object-contain" />}
          <p className="min-w-0 flex-1 truncate font-display font-extrabold">{brandKit.name || brandName || "Your brand"}</p>
          <span className="h-2.5 w-14 shrink-0 rounded-full" style={{ background: tpl.theme.secondary }} aria-hidden />
        </div>
      )}
      <ProOptions hint="dates, discount, payment">
        <Field label="Invoice date">
          <input aria-label="Invoice date" type="date" className={inputCls}
            value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} />
        </Field>
        <Field label="Due in (days)">
          <input aria-label="Invoice due in days" type="number" className={inputCls}
            value={dueDays} onChange={(e) => setDueDays(Math.min(90, Math.max(0, Number(e.target.value) || 0)))} />
        </Field>
        <Field label="Discount %">
          <input aria-label="Invoice discount percentage" type="number" className={inputCls}
            value={discountPct} onChange={(e) => setDiscountPct(Math.min(90, Math.max(0, Number(e.target.value) || 0)))} />
        </Field>
        <Field label="Your UPI ID">
          <input aria-label="Your UPI ID for invoice" className={`${inputCls} font-mono2`} value={upiId}
            onChange={(e) => setUpiId(e.target.value)} placeholder="name@upi" />
        </Field>
        <Field label="Client GSTIN (optional)">
          <input aria-label="Client GSTIN" className={`${inputCls} font-mono2`} value={clientGstin}
            onChange={(e) => setClientGstin(e.target.value)} placeholder="29ABCDE1234F1Z5" />
        </Field>
      </ProOptions>
      {tpl.picker}
      <div className="tool-tpl" style={tpl.style}>
      <div data-tool-result aria-live="polite" aria-label="Live invoice preview" className="output-preview">
        <p className="output-preview-bar">Preview · Invoice · A4<span className="output-live">Live</span></p>
        <div className="output-paper" style={{ background: "#ffffff", color: "#111111" }}>
          <div className="flex flex-wrap items-start justify-between gap-3 border-b-4 pb-4" style={{ borderColor: tpl.theme.primary }}>
            <div className="min-w-0">
              <p className="font-mono2 text-[11px] font-bold uppercase tracking-[.18em]" style={{ color: tpl.theme.primary }}>
                {branded && (brandKit?.name || brandName) ? (brandKit?.name || brandName) : "Chamber of Creators"}
              </p>
              <p className="font-display text-3xl font-extrabold tracking-tight">Invoice</p>
              <p className="mt-0.5 text-xs font-semibold text-neutral-500">
                {brandKit?.handle ? `chamberofcreators.in/@${brandKit.handle}` : chamberId || "chamberofcreators.in"}
              </p>
            </div>
            <dl className="text-right text-sm">
              <div><dt className="inline font-semibold text-neutral-500">No. </dt><dd className="font-mono2 inline font-extrabold">{invNo}</dd></div>
              <div><dt className="inline font-semibold text-neutral-500">Date </dt><dd className="inline font-bold">{fmt(today)}</dd></div>
              <div><dt className="inline font-semibold text-neutral-500">Due </dt><dd className="inline font-bold">{fmt(due)}</dd></div>
            </dl>
          </div>
          <p className="mt-4 text-xs font-extrabold uppercase tracking-wide text-neutral-500">Bill to</p>
          <p className="font-display text-lg font-extrabold">{party.trim() || "—"}</p>
          {clientGstin.trim() && <p className="font-mono2 text-xs font-semibold text-neutral-500">GSTIN {clientGstin.trim()}</p>}
          <table className="mt-3 w-full border-collapse text-sm">
            <thead>
              <tr className="border-b-2 border-neutral-900 text-left text-xs uppercase tracking-wide text-neutral-500">
                <th className="py-2 pr-2 font-extrabold">Work</th>
                <th className="py-2 px-2 text-right font-extrabold">Qty</th>
                <th className="py-2 px-2 text-right font-extrabold">Rate</th>
                <th className="py-2 pl-2 text-right font-extrabold">Amount</th>
              </tr>
            </thead>
            <tbody>
              {lines.filter((l) => l.desc.trim()).map((l, i) => (
                <tr key={i} className="border-b border-dashed border-neutral-200">
                  <td className="py-2.5 pr-2 font-semibold">{l.desc}</td>
                  <td className="py-2.5 px-2 text-right font-mono2">{l.qty}</td>
                  <td className="py-2.5 px-2 text-right font-mono2">{inr(l.rate)}</td>
                  <td className="py-2.5 pl-2 text-right font-mono2 font-extrabold">{inr(l.qty * l.rate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <dl className="ml-auto mt-4 w-full max-w-72 space-y-1.5 text-sm">
            <div className="flex justify-between"><dt className="text-neutral-500">Base fee</dt><dd className="font-mono2 font-bold">{inr(base)}</dd></div>
            {discount > 0 && <div className="flex justify-between"><dt className="text-neutral-500">Discount ({discountPct}%)</dt><dd className="font-mono2 font-bold text-red-700">−{inr(discount)}</dd></div>}
            <div className="flex justify-between"><dt className="text-neutral-500">GST (18%)</dt><dd className="font-mono2 font-bold">{gstOn ? inr(gst) : "—"}</dd></div>
            <div className="flex justify-between"><dt className="text-neutral-500">TDS deducted ({tdsRate}%)</dt><dd className="font-mono2 font-bold text-red-700">−{inr(tds)}</dd></div>
            <div className="flex justify-between rounded-xl border border-black/10 px-3 py-2.5 text-base" style={{ background: tpl.theme.primary, color: readableOn(tpl.theme.primary) }}>
              <dt className="font-display font-extrabold">Net receivable</dt>
              <dd className="font-mono2 font-extrabold">{inr(net)}</dd>
            </div>
          </dl>
          <p className="output-foot" style={{ borderColor: "#e5e5e5", color: "#737373" }}>
            <span>Direct UPI{upiId.trim() ? ` ${upiId.trim()}` : ""} · 0% commission · due in {dueDays} days</span>
            <span>Created with Chamber of Creators · chamberofcreators.in</span>
          </p>
        </div>
      </div>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-[var(--dim)]">
        GST/TDS after discount. Net = base − discount + GST − TDS. Not tax advice.
      </p>
      <div className="mt-4 grid grid-cols-3 gap-2">
        <button type="button" onClick={() => { if (valid()) gated(async () => onNotice(await copyText(text) ? "Invoice copied." : "Couldn’t copy.")); }}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-sm font-bold"
          style={{ background: "var(--accent)", color: "var(--on-accent)" }}>
          <Copy size={15} /> Copy
        </button>
        <button type="button" onClick={() => { if (valid()) gated(() => { downloadText(`${invNo}.txt`, text); onNotice("Invoice downloaded."); }); }}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] px-3 py-2.5 text-sm font-bold">
          <Download size={15} /> .txt
        </button>
        <button type="button"
          onClick={() => { if (valid()) gated(() => { void downloadPdf(); }); }}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] px-3 py-2.5 text-sm font-bold">
          <FileDown size={15} /> PDF
        </button>
      </div>
    </section>
  );
}

/* ================= Agreement & checkout & media kit ================= */
export function agreementText(deal: Deal): string {
  return [
    "CHAMBER OF CREATORS — DIGITAL AGREEMENT (demo)",
    `Deal: ${deal.title}`,
    `Brand: ${deal.businessName}`,
    `Creator: ${deal.creatorName}`,
    `Fee: ${inr(deal.amount)} · direct UPI, 0% commission`,
    `Deliverables: ${deal.deliverables}`,
    `Content deadline: ${fmtDate(deal.deadline)}`,
    `Usage rights: ${deal.usageRights}`,
    `Revisions included: ${deal.revisions}`,
    ...(deal.handover ? [`File handover: ${deal.handover}`] : []),
    ...(deal.rawFiles ? [`Raw / source files: ${deal.rawFiles}`] : []),
    `Payment date: ${fmtDate(deal.paymentDate)}`,
    "",
    "Payment goes direct from brand to creator by UPI.",
    BRAND_CREDIT,
  ].join("\n");
}

export function AgreementModal({ deal, onClose, onNotice, isPro = false, onUpgrade }: {
  deal: Deal; onClose: () => void; onNotice: (msg: string) => void;
  isPro?: boolean; onUpgrade?: () => void;
}) {
  const text = agreementText(deal);
  return (
    <Sheet title="Digital agreement" onClose={onClose}>
      <TemplateFrame toolKey="agreement-modal" label="Digital agreement" isPro={isPro}
        onUpgrade={onUpgrade} onNotice={onNotice}>
      <div aria-live="polite" aria-label="Live preview — Digital agreement" className="output-preview">
        <p className="output-preview-bar">Agreement · A4<span className="output-live">Live</span></p>
        <div className="output-paper" style={{ background: "#ffffff", color: "#111111" }}>
          <p className="font-mono2 text-[11px] font-bold uppercase tracking-[.18em]" style={{ color: "var(--accent)" }}>
            Chamber of Creators · Digital agreement
          </p>
          <p className="mt-1 font-display text-2xl font-extrabold leading-snug">{deal.title}</p>
          <div className="output-stat-grid mt-3">
            <p className="output-stat" style={{ background: "#fafafa", borderColor: "#e5e5e5" }}><span>Brand</span><b className="text-[15px]">{deal.businessName}</b></p>
            <p className="output-stat" style={{ background: "#fafafa", borderColor: "#e5e5e5" }}><span>Creator</span><b className="text-[15px]">{deal.creatorName}</b></p>
            <p className="output-stat" style={{ background: "#fafafa", borderColor: "#e5e5e5" }}><span>Fee · direct UPI</span><b>{inr(deal.amount)}</b></p>
          </div>
          <div className="mt-3">
            {([
              ["Deliverables", deal.deliverables],
              ["Content deadline", fmtDate(deal.deadline)],
              ["Usage rights", deal.usageRights],
              ["Revisions", `${deal.revisions} included`],
              ...(deal.handover ? [["File handover", deal.handover] as [string, string]] : []),
              ...(deal.rawFiles ? [["Raw / source files", deal.rawFiles] as [string, string]] : []),
              ["Payment date", fmtDate(deal.paymentDate)],
            ] as [string, string][]).map(([label, value]) => (
              <p key={label} className="output-row" style={{ borderColor: "#e5e5e5" }}>
                <span className="shrink-0 text-neutral-500">{label}</span>
                <span className="output-leader" aria-hidden />
                <span className="max-w-[60%] text-right font-bold">{value}</span>
              </p>
            ))}
          </div>
          <p className="output-foot" style={{ borderColor: "#e5e5e5", color: "#737373" }}>
            <span>Payment direct by UPI · 0% commission</span>
            <span>Created with Chamber of Creators · chamberofcreators.in</span>
          </p>
        </div>
      </div>
      </TemplateFrame>
      <div className="mt-4 grid grid-cols-2 gap-2 pb-2">
        <button type="button"
          onClick={() => { void downloadA4Pdf(`Agreement-${deal.businessName.replace(/\W+/g, "-")}.pdf`, "Digital Agreement", text); onNotice("Agreement A4 PDF downloaded."); }}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-sm font-bold"
          style={{ background: "var(--accent)", color: "var(--on-accent)" }}>
          <Download size={15} /> Download
        </button>
        <button type="button" onClick={async () => onNotice(await copyText(text) ? "Agreement copied." : "Couldn't copy the agreement.")}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] px-3 py-2.5 text-sm font-bold">
          <Copy size={15} /> Copy
        </button>
      </div>
    </Sheet>
  );
}

export type CheckoutPlan = { name: string; monthly: number; quarterly: number; annual: number; credits: number };

export function CheckoutModal({ plan, onClose, onPaid }: {
  plan: CheckoutPlan; onClose: () => void;
  onPaid: (plan: CheckoutPlan, cycle: BillingCycle, total: number) => void;
}) {
  const [cycle, setCycle] = useState<BillingCycle>("monthly");
  const [method, setMethod] = useState<"UPI" | "Card" | "Net Banking">("UPI");
  const [paid, setPaid] = useState(false);
  const perMonth = cyclePerMonth(plan.monthly, cycle);
  const months = cycleMonths(cycle);
  const subtotal = perMonth * months;
  const gst = Math.round(subtotal * 0.18);
  const total = subtotal + gst;
  return (
    <Sheet title="Plans" onClose={onClose}>
      {paid ? (
        <div className="relative overflow-hidden pb-2 pt-2 text-center">
          <Confetti pieces={32} />
          <span className="pop mx-auto flex h-16 w-16 items-center justify-center rounded-full" style={{ background: "var(--green-soft)", color: "var(--green)" }}>
            <BadgeCheck size={32} />
          </span>
          <h3 className="mt-3 font-display text-xl font-bold">{plan.name} is active</h3>
          <p className="mx-auto mt-1 max-w-xs text-sm text-[var(--dim)]">
            Benefits on. Keep 100%. Simulated payment.
          </p>
          <button type="button" onClick={onClose}
            className="cta-gradient mt-5 w-full rounded-full px-4 py-3 text-sm font-bold">
            Done
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2" role="group" aria-label="Billing cycle">
            {(["monthly", "quarterly", "annual"] as BillingCycle[]).map((c) => (
              <button key={c} type="button" onClick={() => setCycle(c)} aria-pressed={cycle === c}
                className="rounded-2xl border px-2 py-2.5 text-sm font-bold capitalize"
                style={cycle === c
                  ? { background: "var(--accent-soft)", color: "var(--accent)", borderColor: "var(--accent)" }
                  : { borderColor: "var(--border)" }}>
                {c}
                <span className="block text-xs font-semibold text-[var(--dim)]">
                  {inr(cyclePerMonth(plan.monthly, c))}/mo{c === "quarterly" ? " · Save 10%" : c === "annual" ? " · Save 20%" : ""}
                </span>
              </button>
            ))}
          </div>
          <dl className="mt-4 space-y-1.5 rounded-2xl bg-[var(--surface2)] p-4 text-sm">
            <div className="flex justify-between"><dt className="font-display font-bold">{plan.name} ({cycle})</dt><dd className="font-mono2 font-bold">{inr(perMonth)}/mo</dd></div>
            <div className="flex justify-between"><dt className="text-[var(--dim)]">{inr(perMonth)} × {months} month{months === 1 ? "" : "s"}</dt><dd className="font-mono2">{inr(subtotal)}</dd></div>
            <div className="flex justify-between"><dt className="text-[var(--dim)]">GST (18%)</dt><dd className="font-mono2">{inr(gst)}</dd></div>
            <div className="flex justify-between"><dt className="text-[var(--dim)]">Commission</dt><dd className="font-mono2 font-bold" style={{ color: "var(--green)" }}>0% · ₹0</dd></div>
            <div className="flex justify-between border-t border-[var(--border)] pt-2 text-base">
              <dt className="font-display font-bold">Total payable</dt>
              <dd className="font-mono2 font-extrabold" style={{ color: "var(--accent)" }}>{inr(total)}</dd>
            </div>
          </dl>
          <fieldset className="mt-4">
            <legend className="text-sm font-bold">Payment method</legend>
            <div className="mt-2 grid grid-cols-3 gap-2" role="group" aria-label="Payment method">
              {(["UPI", "Card", "Net Banking"] as const).map((m) => (
                <button key={m} type="button" onClick={() => setMethod(m)} aria-pressed={method === m}
                  className="rounded-full border px-2 py-2 text-[13px] font-bold"
                  style={method === m
                    ? { background: "var(--text)", color: "var(--bg)", borderColor: "var(--text)" }
                    : { borderColor: "var(--border)" }}>
                  {m}
                </button>
              ))}
            </div>
          </fieldset>
          <p className="mt-3 flex items-start gap-1.5 text-xs leading-relaxed text-[var(--dim)]">
            <ShieldCheck size={14} className="mt-0.5 shrink-0" style={{ color: "var(--green)" }} />
            Cancel anytime. No deal guarantee. Simulated checkout.
          </p>
          <button type="button" onClick={() => { setPaid(true); onPaid(plan, cycle, total); }}
            className="cta-gradient mt-4 w-full rounded-full px-4 py-3.5 text-sm font-extrabold">
            Pay {inr(total)} with {method} (demo)
          </button>
        </>
      )}
    </Sheet>
  );
}

export async function shareMediaKit(chamberId: string, name: string, genderLabel?: string | null, handle?: string | null): Promise<string> {
  const link = handle ? `https://chamberofcreators.in/@${handle}` : `https://chamberofcreators.in/kit/${chamberId}`;
  const nav = navigator as Navigator & { share?: (d: { title: string; text: string; url: string }) => Promise<void> };
  if (nav.share) {
    try {
      await nav.share({
        title: `${name} — Chamber media kit`,
        // Gender is included only when the creator chose to show it.
        text: `C-Card${genderLabel ? ` · ${genderLabel}` : ""}: ${link}\n${BRAND_CREDIT}`,
        url: link,
      });
      return "Shared.";
    } catch { /* user cancelled — fall through to copy */ }
  }
  return (await copyText(`${link}\n${BRAND_CREDIT}`)) ? `Link copied: ${link}` : `Link: ${link}`;
}

export function MediaKitButton({ chamberId, name, genderLabel, handle, onNotice, className = "" }: {
  chamberId: string; name: string; genderLabel?: string | null; handle?: string | null;
  onNotice: (msg: string) => void; className?: string;
}) {
  return (
    <button type="button" onClick={async () => onNotice(await shareMediaKit(chamberId, name, genderLabel, handle))}
      className={`inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-sm font-bold ${className}`}>
      <Link2 size={16} /> Share media kit
    </button>
  );
}
