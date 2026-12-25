import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, Download, Pencil, Plus, Share2, SlidersHorizontal, Trash2 } from "lucide-react";
import { BRAND_CREDIT, withBrandCredit } from "./lib";
import { downloadA4Pdf } from "./pdf";

/* Dedicated tool page flow, shared by every tool (C-Card, Deal
   agreement, UPI QR, Brand Kit, all Free Tools, Deals-menu invoice/AI,
   Poster & Menu, QR posters): Back → Editor → Preview.
   - Opening a tool always lands in the editor (saved inputs restored),
     with the live preview after it and a Save button.
   - After Save: only the saved result shows, with small download /
     share / edit / create-new icons.
   - Edit mode returns only when the edit icon is tapped; create-new
     starts a fresh creation.
   - Each tool keeps saved versions per plan: Free 3,
     Pro Lite / Growth 5, Pro / Pro Brand 10.
   Snapshots persist on this device; tools that register their inputs
   also restore them per version, so download/share/edit after a
   reload act on the saved thing, not on defaults. */

/* Saved creations per tool, by membership plan. */
export function versionCapForPlan(planName: string | undefined): number {
  if (planName === "Pro" || planName === "Pro Brand") return 10;
  if (planName === "Pro Lite" || planName === "Growth") return 5;
  return 3; // Free Creator / Free Brand / guest
}

export type ToolSnapshot = {
  id: string;
  title: string;
  summary: string;
  body: string;
  html?: string;
  inputs?: unknown;
  at: number;
};

export type ToolRegistration = {
  title?: string;
  summary?: string;
  body?: string;
  validate?: () => boolean;
  download?: () => void;
  downloadLabel?: string;
  share?: () => void;
  shareLabel?: string;
  /* True when the tool restored its saved inputs on mount, so its
     download/share closures already describe the saved result. */
  downloadReady?: boolean;
  inputs?: unknown;
};

export type FlowRef = {
  current: ToolRegistration | null;
  /* Set by ToolFlow: hub gate() calls this after a successful
     save/download/share inside the tool, switching it to view mode. */
  requestView?: () => void;
};
export const newFlowRef = (): FlowRef => ({ current: null });

const lsGet = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };

type VersionStore = Record<string, ToolSnapshot[]>;
function readStore(): VersionStore {
  try {
    const raw = JSON.parse(lsGet("coc-tool-views") ?? "{}") as Record<string, unknown>;
    const out: VersionStore = {};
    for (const [key, value] of Object.entries(raw)) {
      if (Array.isArray(value)) out[key] = value as ToolSnapshot[];
      else if (value && typeof value === "object") {
        const snap = value as ToolSnapshot;
        out[key] = [{ ...snap, id: snap.id ?? `v-${snap.at ?? 0}` }];
      }
    }
    return out;
  } catch { return {}; }
}
export function readToolVersions(key: string): ToolSnapshot[] {
  return (readStore()[key] ?? []).filter((s) => s && s.body);
}
export function writeToolVersions(key: string, versions: ToolSnapshot[]) {
  const all = readStore();
  if (versions.length) all[key] = versions;
  else delete all[key];
  lsSet("coc-tool-views", JSON.stringify(all));
}
export function readToolInputs<T>(key: string): T | null {
  try {
    const raw = lsGet(`coc-tool-inputs-${key}`);
    return raw ? JSON.parse(raw) as T : null;
  } catch { return null; }
}
export function writeToolInputs(key: string, inputs: unknown) {
  if (inputs === undefined) {
    try { localStorage.removeItem(`coc-tool-inputs-${key}`); } catch { /* private mode */ }
    return;
  }
  lsSet(`coc-tool-inputs-${key}`, JSON.stringify(inputs));
}

/* Saved-version cap per tool (Free 3 · Pro Lite/Growth 5 ·
   Pro/Pro Brand 10). Returns false (and prompts the upgrade) when a
   new version would pass the cap. Editing an existing version never
   counts against it. */
export function checkVersionCap(
  planName: string | undefined, count: number,
  onUpgrade: (() => void) | undefined, onNotice: (m: string) => void,
): boolean {
  const cap = versionCapForPlan(planName);
  if (count < cap) return true;
  onNotice(cap >= 10
    ? `${cap} saved versions — delete one to save another.`
    : `${cap} saved versions on ${planName && !planName.startsWith("Free") ? planName : "Free"} — upgrade to save more, or delete one.`);
  if (cap < 10) onUpgrade?.();
  return false;
}

/* Document / menu / poster creation tools (invoice, agreement/deal
   sheet, media kit, QR posters, poster & menu): Free gets 5 uses a
   day in total across them; any paid plan is unlimited. This is
   separate from the saved-versions cap above. A use = creating /
   saving / downloading / sharing the document. */
export const DOC_FREE_USES_PER_DAY = 5;
const docDayKey = () => new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD local
export function docUsesToday(): number {
  try {
    const raw = JSON.parse(lsGet("coc-doc-uses") ?? "{}") as { date?: string; count?: number };
    return raw.date === docDayKey() ? raw.count ?? 0 : 0;
  } catch { return 0; }
}
export function docUsesLeft(isPro: boolean): number {
  return isPro ? Infinity : Math.max(0, DOC_FREE_USES_PER_DAY - docUsesToday());
}
/* Check + count one document creation use. False = blocked, upgrade
   prompted. Paid plans always pass and are not counted. */
export function useDocCreation(
  isPro: boolean,
  onUpgrade: (() => void) | undefined, onNotice: (m: string) => void,
): boolean {
  if (isPro) return true;
  const used = docUsesToday();
  if (used >= DOC_FREE_USES_PER_DAY) {
    onNotice(`${DOC_FREE_USES_PER_DAY} free document creations used today — membership is unlimited.`);
    onUpgrade?.();
    return false;
  }
  lsSet("coc-doc-uses", JSON.stringify({ date: docDayKey(), count: used + 1 }));
  return true;
}

export async function copyPlain(text: string): Promise<boolean> {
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

export async function shareOrCopy(title: string, text: string, onNotice: (m: string) => void) {
  const nav = navigator as Navigator & {
    share?: (d: { title: string; text: string }) => Promise<void>;
  };
  if (nav.share) {
    try {
      await nav.share({ title, text: withBrandCredit(text) });
      onNotice("Shared.");
      return;
    } catch { /* cancelled — fall through to copy */ }
  }
  onNotice(await copyPlain(withBrandCredit(text)) ? "Copied — paste it anywhere." : text);
}

export function downloadPlain(filename: string, text: string) {
  const url = URL.createObjectURL(new Blob([withBrandCredit(text)], { type: "text/plain" }));
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

const iconBtn = "flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] shadow-sm";

/* Top of every dedicated tool page: one clear way back to the
   tools list, before the editor. */
export function ToolBack({ label = "Back to all tools", onBack }: {
  label?: string; onBack: () => void;
}) {
  return (
    <button type="button" onClick={onBack} aria-label={label}
      className="mb-4 inline-flex min-h-11 items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-sm font-extrabold shadow-sm">
      <ArrowLeft size={17} aria-hidden /> {label}
    </button>
  );
}

/* Section label inside a tool editor ("Editor", "Preview"). */
export function ToolSectionLabel({ children, hint }: { children: ReactNode; hint?: string }) {
  return (
    <p className="flex flex-wrap items-baseline gap-x-2 text-xs font-extrabold uppercase tracking-wide text-[var(--dim)]">
      {children}
      {hint && <span className="font-semibold normal-case tracking-normal">{hint}</span>}
    </p>
  );
}

/* Professional editing options: the fine controls of a tool, grouped
   under one consistent heading inside the editor, before the preview.
   Every control here is wired to the preview / export. */
export function ProOptions({ children, hint }: { children: ReactNode; hint?: string }) {
  return (
    <fieldset className="mt-5 rounded-2xl border border-[var(--border)] bg-[var(--surface2)] p-4">
      <legend className="flex items-center gap-1.5 px-1 text-xs font-extrabold uppercase tracking-wide text-[var(--dim)]">
        <SlidersHorizontal size={14} aria-hidden style={{ color: "var(--accent)" }} />
        Professional options
        {hint && <span className="hidden font-semibold normal-case tracking-normal sm:inline">· {hint}</span>}
      </legend>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{children}</div>
    </fieldset>
  );
}

/* On/off professional option with a plain-language label. */
export function ProToggle({ label, hint, checked, onChange }: {
  label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm font-bold">
      <input type="checkbox" checked={checked} aria-label={label}
        onChange={(e) => onChange(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0" />
      <span className="min-w-0">
        {label}
        {hint && <span className="block text-xs font-semibold text-[var(--dim)]">{hint}</span>}
      </span>
    </label>
  );
}

/* Small download / share / edit / create-new icons on a saved result. */
export function ViewActions({ title, onDownload, onShare, onEdit, onCreateNew, downloadLabel, shareLabel, extra }: {
  title: string;
  onDownload?: () => void;
  onShare?: () => void;
  onEdit: () => void;
  onCreateNew?: () => void;
  downloadLabel?: string;
  shareLabel?: string;
  extra?: ReactNode;
}) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5">
      {extra}
      {onDownload && (
        <button type="button" onClick={onDownload} className={iconBtn}
          aria-label={downloadLabel ?? `Download ${title}`} title={downloadLabel ?? `Download ${title}`}>
          <Download size={17} aria-hidden />
        </button>
      )}
      {onShare && (
        <button type="button" onClick={onShare} className={iconBtn}
          aria-label={shareLabel ?? `Share ${title}`} title={shareLabel ?? `Share ${title}`}>
          <Share2 size={17} aria-hidden />
        </button>
      )}
      <button type="button" onClick={onEdit} className={iconBtn}
        aria-label={`Edit ${title}`} title={`Edit ${title}`}
        style={{ color: "var(--accent)", borderColor: "var(--accent)" }}>
        <Pencil size={17} aria-hidden />
      </button>
      {onCreateNew && (
        <button type="button" onClick={onCreateNew} className={iconBtn}
          aria-label={`Create new ${title}`} title={`Create new ${title}`}
          style={{ background: "var(--accent)", color: "var(--on-accent)", borderColor: "var(--accent)" }}>
          <Plus size={18} aria-hidden />
        </button>
      )}
    </span>
  );
}

/* Saved-version picker: 1..n chips + free-cap count. */
export function VersionChips({ title, versions, selectedId, planName, onSelect, onDelete }: {
  title: string;
  versions: ToolSnapshot[];
  selectedId: string | null;
  planName?: string;
  onSelect: (snap: ToolSnapshot) => void;
  onDelete?: (snap: ToolSnapshot) => void;
}) {
  if (!versions.length) return null;
  const selected = versions.find((v) => v.id === selectedId) ?? versions[versions.length - 1]!;
  return (
    <div className="flex flex-wrap items-center gap-1.5" aria-label={`Saved ${title} versions`}>
      <span className="text-xs font-extrabold uppercase tracking-wide text-[var(--dim)]">
        Saved {versions.length}/{versionCapForPlan(planName)}
      </span>
      {versions.map((v, i) => (
        <button key={v.id} type="button" onClick={() => onSelect(v)}
          aria-pressed={v.id === selected.id}
          aria-label={`Version ${i + 1} of ${title}, saved ${new Date(v.at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`}
          className="flex h-8 min-w-8 items-center justify-center rounded-full px-2 text-[13px] font-extrabold"
          style={v.id === selected.id
            ? { background: "var(--accent)", color: "var(--on-accent)" }
            : { background: "var(--surface2)", color: "var(--dim)" }}>
          {i + 1}
        </button>
      ))}
      {onDelete && (
        <button type="button" onClick={() => onDelete(selected)}
          aria-label={`Delete this saved ${title} version`} title="Delete this version"
          className="flex h-8 w-8 items-center justify-center rounded-full"
          style={{ color: "var(--rose)" }}>
          <Trash2 size={15} aria-hidden />
        </button>
      )}
    </div>
  );
}

/* View-only shell: title + icons, then the saved result and nothing
   else (no form fields). */
export function ToolViewShell({ title, subtitle, onEdit, onDownload, onShare, onCreateNew, downloadLabel, shareLabel, extra, versionsBar, children }: {
  title: string;
  subtitle?: string;
  onEdit: () => void;
  onDownload?: () => void;
  onShare?: () => void;
  onCreateNew?: () => void;
  downloadLabel?: string;
  shareLabel?: string;
  extra?: ReactNode;
  versionsBar?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-label={`${title} — saved`} className="rise premium-surface rounded-3xl p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-2xl font-semibold leading-tight">{title}</h3>
          {subtitle && <p className="mt-0.5 truncate text-sm font-semibold text-[var(--dim)]">{subtitle}</p>}
        </div>
        <ViewActions title={title} onEdit={onEdit} onDownload={onDownload} onShare={onShare}
          onCreateNew={onCreateNew}
          downloadLabel={downloadLabel} shareLabel={shareLabel} extra={extra} />
      </div>
      {versionsBar && <div className="mt-3">{versionsBar}</div>}
      <div className="mt-4">{children}</div>
      <div className="mt-4 flex flex-wrap gap-2 border-t border-[var(--border)] pt-4">
        <button type="button" onClick={onEdit} aria-label={`Edit ${title}`}
          className="cta-gradient inline-flex min-h-11 items-center gap-1.5 rounded-full px-5 py-2.5 text-sm font-extrabold">
          <Pencil size={15} aria-hidden /> Edit
        </button>
        {onCreateNew && (
          <button type="button" onClick={onCreateNew} aria-label={`Create new ${title}`}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-5 py-2.5 text-sm font-extrabold">
            <Plus size={15} aria-hidden /> Create new
          </button>
        )}
      </div>
    </section>
  );
}

/* Create/edit footer: Save is the way out of edit mode. When a saved
   version exists, a quiet way back to it without saving. */
export function SaveBar({ label = "Save", onSave, onBackToSaved, saving = false, hint }: {
  label?: string;
  onSave: () => void;
  onBackToSaved?: () => void;
  saving?: boolean;
  hint?: string;
}) {
  return (
    <div className="mt-6 flex flex-wrap items-center gap-2.5 border-t border-[var(--border)] pt-4">
      <button type="button" onClick={onSave} disabled={saving}
        className="cta-gradient inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full px-6 py-3 text-sm font-extrabold disabled:opacity-60">
        {saving ? "Saving…" : label}
      </button>
      {onBackToSaved && (
        <button type="button" onClick={onBackToSaved}
          className="inline-flex min-h-11 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-sm font-extrabold">
          Back to saved
        </button>
      )}
      {hint && <p className="w-full text-xs font-semibold text-[var(--dim)]">{hint}</p>}
    </div>
  );
}

/* Saved-version state for tools with their own rich view (C-Card,
   Deal agreement, UPI QR, Brand Kit): same caps and create/edit
   semantics as ToolFlow, without the snapshot-HTML rendering. */
export function useToolVersions(
  key: string, planName: string | undefined,
  onUpgrade: (() => void) | undefined, onNotice: (m: string) => void,
  initiallyView: boolean,
) {
  void initiallyView; // dedicated pages always open in the editor
  const [versions, setVersions] = useState<ToolSnapshot[]>(() => readToolVersions(key));
  const [selectedId, setSelectedId] = useState<string | null>(
    () => readToolVersions(key).at(-1)?.id ?? null);
  const [editingId, setEditingId] = useState<string | null>(
    () => readToolVersions(key).at(-1)?.id ?? null);
  const [mode, setMode] = useState<"view" | "edit">("edit");
  const selected = versions.find((v) => v.id === selectedId) ?? versions.at(-1) ?? null;

  const commit = (snap: Omit<ToolSnapshot, "id" | "at">): boolean => {
    const isNew = !editingId || !versions.some((v) => v.id === editingId);
    if (isNew && !checkVersionCap(planName, versions.length, onUpgrade, onNotice)) return false;
    const full: ToolSnapshot = { ...snap, id: isNew ? `v-${Date.now()}` : editingId!, at: Date.now() };
    const next = isNew ? [...versions, full] : versions.map((v) => v.id === full.id ? full : v);
    writeToolVersions(key, next);
    setVersions(next);
    setSelectedId(full.id);
    setEditingId(full.id);
    setMode("view");
    return true;
  };
  const select = (snap: ToolSnapshot, apply?: (inputs: unknown) => void) => {
    setSelectedId(snap.id);
    setEditingId(snap.id);
    if (snap.inputs !== undefined) apply?.(snap.inputs);
    setMode("view");
  };
  const remove = (snap: ToolSnapshot, apply?: (inputs: unknown) => void, onEmpty?: () => void) => {
    const next = versions.filter((v) => v.id !== snap.id);
    writeToolVersions(key, next);
    setVersions(next);
    onNotice("Version deleted.");
    if (next.length) select(next.at(-1)!, apply);
    else {
      setSelectedId(null);
      setEditingId(null);
      onEmpty?.();
      setMode("edit");
    }
  };
  const createNew = (reset: () => void): boolean => {
    if (!checkVersionCap(planName, versions.length, onUpgrade, onNotice)) return false;
    reset();
    setEditingId(null);
    setMode("edit");
    return true;
  };
  const edit = () => { setEditingId(selected?.id ?? null); setMode("edit"); };
  return {
    versions, selected, editingId, setEditingId, mode, setMode,
    commit, select, remove, createNew, edit,
    cap: versionCapForPlan(planName),
  };
}

/* Wrapper for tools whose result can be snapshotted (registered body
   and/or a [data-tool-result] preview node). The tool stays mounted
   (hidden) in view mode, so tapping edit returns to the exact state
   the user saved in this session; create-new remounts it fresh. */
export function ToolFlow({ flowKey, title, flowRef: flowRefProp, gateSave, onNotice, planName, onUpgrade, saveLabel, emptyHint, children }: {
  flowKey: string;
  title: string;
  flowRef?: FlowRef;
  /* Auth gate for saving (free account). Runs the action when allowed. */
  gateSave: (title: string, summary: string, action: () => void) => void;
  onNotice: (m: string) => void;
  planName?: string;
  onUpgrade?: () => void;
  saveLabel?: string;
  emptyHint?: string;
  children: ReactNode | ((flowRef: FlowRef) => ReactNode);
}) {
  const ownRef = useRef<FlowRef>(newFlowRef());
  const flowRef = flowRefProp ?? ownRef.current;
  const boxRef = useRef<HTMLDivElement>(null);
  /* True while the mounted tool state matches the selected version
     (edited it this session, or just saved it). */
  const editedSelected = useRef(false);
  const [versions, setVersions] = useState<ToolSnapshot[]>(() => readToolVersions(flowKey));
  const [selectedId, setSelectedId] = useState<string | null>(
    () => readToolVersions(flowKey).at(-1)?.id ?? null);
  const [mode, setMode] = useState<"view" | "edit">("edit");
  /* null = creating a new version; id = editing that saved version.
     Opening a tool edits its latest saved version in place. */
  const [editingId, setEditingId] = useState<string | null>(
    () => readToolVersions(flowKey).at(-1)?.id ?? null);
  const editingIdRef = useRef<string | null>(null);
  const setEditing = (id: string | null) => { editingIdRef.current = id; setEditingId(id); };
  const [mountNonce, setMountNonce] = useState(0);
  const [, setTick] = useState(0);

  const snapshot = versions.find((v) => v.id === selectedId) ?? versions.at(-1) ?? null;

  /* Switching tools: mode follows that tool's saved versions. */
  useEffect(() => {
    const list = readToolVersions(flowKey);
    setVersions(list);
    setSelectedId(list.at(-1)?.id ?? null);
    setMode("edit");
    setEditing(list.at(-1)?.id ?? null);
    editedSelected.current = list.length > 0;
    flowRef.current = null;
    setTick((n) => n + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flowKey]);
  /* Registration happens during the child's render, after this body
     runs — tick after remounts so view labels pick it up. */
  useEffect(() => { setTick((n) => n + 1); }, [mountNonce]);

  const capture = (): ToolSnapshot | null => {
    const reg = flowRef.current;
    const nodes = boxRef.current
      ? Array.from(boxRef.current.querySelectorAll<HTMLElement>("[data-tool-result]"))
      : [];
    const domText = nodes.map((n) => n.innerText.trim()).filter(Boolean).join("\n\n");
    const body = (reg?.body ?? "").trim() || domText;
    if (!body) return null;
    let html: string | undefined;
    if (nodes.length) {
      html = nodes.map((n) => {
        const clone = n.cloneNode(true) as HTMLElement;
        clone.querySelectorAll("button").forEach((b) => b.remove());
        clone.querySelectorAll("[id]").forEach((el) => el.removeAttribute("id"));
        clone.removeAttribute("id");
        clone.classList.remove("sticky", "top-24", "z-10");
        return clone.outerHTML;
      }).join("");
    }
    return {
      id: editingIdRef.current ?? `v-${Date.now()}`,
      title: reg?.title ?? title,
      summary: reg?.summary ?? body.split("\n")[0]?.slice(0, 90) ?? title,
      body,
      ...(html ? { html } : {}),
      ...(reg?.inputs !== undefined ? { inputs: reg.inputs } : {}),
      at: Date.now(),
    };
  };

  const commit = (snap: ToolSnapshot): boolean => {
    const isNew = !versions.some((v) => v.id === snap.id);
    if (isNew && !checkVersionCap(planName, versions.length, onUpgrade, onNotice)) return false;
    const next = isNew
      ? [...versions, snap]
      : versions.map((v) => v.id === snap.id ? snap : v);
    writeToolVersions(flowKey, next);
    writeToolInputs(flowKey, snap.inputs);
    setVersions(next);
    setSelectedId(snap.id);
    setEditing(snap.id);
    editedSelected.current = true;
    setMode("view");
    return true;
  };

  /* Internal save/download/share buttons already passed the auth gate
     in the hub; capture + switch to view right after they run. */
  useEffect(() => {
    flowRef.requestView = () => {
      const snap = capture();
      if (snap) commit(snap);
    };
    return () => { flowRef.requestView = undefined; };
  });

  const save = () => {
    const reg = flowRef.current;
    if (reg?.validate && !reg.validate()) return;
    const snap = capture();
    if (!snap) {
      onNotice(emptyHint ?? "Create your result first, then save.");
      return;
    }
    /* Cap check before the auth gate, so a free user at 5 versions
       gets the upgrade prompt instead of a sign-up detour. */
    const isNew = !versions.some((v) => v.id === snap.id);
    if (isNew && !checkVersionCap(planName, versions.length, onUpgrade, onNotice)) return;
    gateSave(snap.title, snap.summary, () => { commit(snap); });
  };

  const selectVersion = (snap: ToolSnapshot) => {
    setSelectedId(snap.id);
    setEditing(snap.id);
    editedSelected.current = false;
    writeToolInputs(flowKey, snap.inputs);
    setMountNonce((n) => n + 1); // remount tool with this version's inputs
    setMode("view");
  };

  const deleteVersion = (snap: ToolSnapshot) => {
    const next = versions.filter((v) => v.id !== snap.id);
    writeToolVersions(flowKey, next);
    setVersions(next);
    onNotice("Version deleted.");
    if (!next.length) {
      writeToolInputs(flowKey, undefined);
      setSelectedId(null);
      setEditing(null);
      editedSelected.current = false;
      setMountNonce((n) => n + 1);
      setMode("edit");
    } else {
      selectVersion(next.at(-1)!);
    }
  };

  const createNew = () => {
    if (!checkVersionCap(planName, versions.length, onUpgrade, onNotice)) return;
    writeToolInputs(flowKey, { __fresh: true });
    setEditing(null);
    editedSelected.current = false;
    setMountNonce((n) => n + 1); // fresh tool state
    setMode("edit");
  };

  const backToSaved = () => {
    if (snapshot) selectVersion(snapshot);
  };

  const reg = flowRef.current;
  const viewDownload = () => {
    const r = flowRef.current;
    if (r?.download && (r.downloadReady || editedSelected.current)) { r.download(); return; }
    if (snapshot) {
      void downloadA4Pdf(`${title.replace(/\W+/g, "-").toLowerCase()}.pdf`, snapshot.title, snapshot.body);
      onNotice(`${title} A4 PDF downloaded.`);
    }
  };
  const viewShare = () => {
    const r = flowRef.current;
    if (r?.share && (r.downloadReady || editedSelected.current)) { r.share(); return; }
    if (snapshot) void shareOrCopy(snapshot.title, snapshot.body, onNotice);
  };

  return (
    <div>
      {mode === "view" && snapshot && (
        <ToolViewShell title={snapshot.title} subtitle={snapshot.summary}
          onEdit={() => { setEditing(snapshot.id); editedSelected.current = true; setMode("edit"); }}
          onCreateNew={createNew}
          onDownload={viewDownload} onShare={viewShare}
          downloadLabel={reg?.downloadLabel} shareLabel={reg?.shareLabel}
          versionsBar={(
            <VersionChips title={title} versions={versions} selectedId={snapshot.id}
              planName={planName} onSelect={selectVersion} onDelete={deleteVersion} />
          )}>
          {snapshot.html
            ? <div aria-label={`${snapshot.title} preview`}
                dangerouslySetInnerHTML={{ __html: snapshot.html }} />
            : (
              <div className="rounded-2xl bg-[var(--surface2)] p-4">
                <pre className="whitespace-pre-wrap font-mono2 text-[13px] leading-relaxed">{snapshot.body}</pre>
                <p className="mt-3 border-t border-[var(--border)] pt-2.5 text-[11px] font-semibold text-[var(--dim)]">
                  {BRAND_CREDIT}
                </p>
              </div>
            )}
        </ToolViewShell>
      )}
      <div ref={boxRef} key={mountNonce}
        className={mode === "view" ? "hidden" : undefined} aria-hidden={mode === "view" || undefined}>
        {typeof children === "function" ? children(flowRef) : children}
        {mode === "edit" && (
          <SaveBar
            label={saveLabel ?? (editingId ? `Save changes` : `Save ${title}`)}
            onSave={save}
            onBackToSaved={snapshot ? backToSaved : undefined}
            hint={`Saved ${versions.length}/${versionCapForPlan(planName)} versions per tool`} />
        )}
      </div>
    </div>
  );
}
