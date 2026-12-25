import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Download, FileDown, Plus, Trash2 } from "lucide-react";
import { inr } from "./lib";
import { CrownBadge, readableOn, useToolTemplate } from "./brandkit";
import { Field } from "./modals";
import { ProOptions, ProToggle, ToolSectionLabel, readToolInputs, shareOrCopy, type FlowRef } from "./toolflow";
import { jpegsToPdf } from "./pdf";

export { jpegsToPdf, jpegToPdf } from "./pdf";

const inputCls = "w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm";
const rowCls = "rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm";
const btnGhost = "rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-sm font-extrabold";

type Item = { name: string; price: string; category: string };
function wrap(g: CanvasRenderingContext2D, text: string, max: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    if (g.measureText(`${line} ${w}`.trim()).width > max && line) { lines.push(line); line = w; }
    else line = `${line} ${w}`.trim();
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}

type PosterInputs = {
  shop: string; offer: string; kind: "poster" | "menu"; tpl: number;
  items: Item[]; kitPaused: boolean;
  footerText?: string; showPrices?: boolean; showOffer?: boolean;
};

/* Menu: A4 at 300 dpi. Offer poster: true poster size, 12×18 in
   (305×457 mm) at 300 dpi — the standard shop poster print size,
   not an A4 page. Layout is drawn in A4-width logical units and
   scaled up, so type stays crisp and undistorted. */
const PAGE_W = 2480;
const PAGE_H = 3508;
const POSTER_W = 3600;
const POSTER_H = 5400;
const POSTER_PT = { w: 864, h: 1296 }; // 12×18 in in PDF points

export function PosterMakerPro({ isPro, onUpgrade, onNotice, gate, flowRef }: {
  isPro: boolean;
  onUpgrade?: () => void;
  onNotice: (m: string) => void;
  gate: (title: string, summary: string, action: () => void) => void;
  flowRef?: FlowRef;
}) {
  const [restored] = useState(() => readToolInputs<PosterInputs>("poster"));
  const [shop, setShop] = useState(restored?.shop ?? "Café Aroma, Indiranagar");
  const [offer, setOffer] = useState(restored?.offer ?? "Weekend breakfast — buy 1 get 1 free");
  const [kind, setKind] = useState<"poster" | "menu">(restored?.kind ?? "menu");
  const [tpl] = useState(restored?.tpl ?? 0);
  const [footerText, setFooterText] = useState(restored?.footerText ?? "Visit us today");
  const [showPrices, setShowPrices] = useState(restored?.showPrices ?? true);
  const [showOffer, setShowOffer] = useState(restored?.showOffer ?? true);
  const [items, setItems] = useState<Item[]>(restored?.items ?? [
    { name: "Masala dosa", price: "120", category: "Breakfast" },
    { name: "Cold brew", price: "180", category: "Coffee" },
    { name: "Breakfast combo", price: "299", category: "Breakfast" },
  ]);
  /* Three best poster templates + Custom beside them — no Brand Kit
     panel on this tool. tpl/kitPaused stay in saved inputs for
     compatibility with older versions. */
  void tpl;
  const tplState = useToolTemplate({
    toolKey: "poster", label: "Poster & Menu Maker",
    isPro, onUpgrade, onNotice,
  });
  const template = { name: tplState.theme.name };
  const colours = {
    bg: tplState.theme.primary, accent: tplState.theme.secondary,
    fg: readableOn(tplState.theme.primary),
    font: tplState.theme.font, display: tplState.theme.font,
  };

  const named = items.filter((it) => it.name.trim());
  const grouped = useMemo(() => {
    const map = new Map<string, Item[]>();
    for (const it of named) {
      const cat = it.category.trim() || "Menu";
      map.set(cat, [...(map.get(cat) ?? []), it]);
    }
    return [...map.entries()];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items]);

  /* Preview type shrinks as the menu grows, so the fixed A4 page
     always shows the whole first page like the PDF. */
  const density = named.length <= 6 ? 1 : named.length <= 10 ? 0.86 : named.length <= 16 ? 0.72 : 0.6;
  const pageCount = kind === "poster" ? 1 : Math.max(1, Math.ceil(named.length / 18));

  const loadLogo = async (): Promise<HTMLImageElement | null> => null;

  /* Render every page (menu A4 / poster 12×18 in) exactly as the
     fixed preview lays it out:
     double frame, centred masthead, category rules, dotted price
     leaders, footer credit. Long menus flow to page 2+. */
  const renderPages = async (): Promise<HTMLCanvasElement[]> => {
    const logo = await loadLogo();
    const pages: HTMLCanvasElement[] = [];
    type Row = { type: "cat"; label: string } | { type: "item"; item: Item };
    const rows: Row[] = kind === "menu"
      ? grouped.flatMap(([cat, list]) => [
          { type: "cat" as const, label: cat },
          ...list.map((item) => ({ type: "item" as const, item })),
        ])
      : [];
    let rowIdx = 0;
    let pageNo = 0;
    do {
      pageNo += 1;
      const canvas = document.createElement("canvas");
      canvas.width = kind === "poster" ? POSTER_W : PAGE_W;
      canvas.height = kind === "poster" ? POSTER_H : PAGE_H;
      const g = canvas.getContext("2d");
      if (!g) break;
      const scale = canvas.width / PAGE_W;
      g.scale(scale, scale);
      const LH = canvas.height / scale; // logical height (poster is taller)
      const M = 240; // page margin
      g.fillStyle = colours.bg; g.fillRect(0, 0, PAGE_W, LH);
      g.fillStyle = colours.accent;
      g.fillRect(0, 0, PAGE_W, 26); g.fillRect(0, LH - 26, PAGE_W, 26);
      // Double frame
      g.strokeStyle = colours.fg; g.globalAlpha = 0.38; g.lineWidth = 4;
      g.strokeRect(84, 84, PAGE_W - 168, LH - 168);
      g.globalAlpha = 0.22; g.lineWidth = 2;
      g.strokeRect(112, 112, PAGE_W - 224, LH - 224);
      g.globalAlpha = 1;
      g.fillStyle = colours.fg; g.textAlign = "center";
      let y = 300;
      if (pageNo === 1 && logo) {
        const scale = Math.min(560 / logo.width, 300 / logo.height, 1);
        g.drawImage(logo, PAGE_W / 2 - (logo.width * scale) / 2, y - 90, logo.width * scale, logo.height * scale);
        y += logo.height * scale - 10;
      }
      // Eyebrow with rules
      const eyebrow = kind === "menu"
        ? (pageNo > 1 ? "MENU · CONTINUED" : "MENU")
        : "SPECIAL OFFER";
      g.font = `700 58px ${colours.font}`;
      const ew = g.measureText(eyebrow).width;
      g.globalAlpha = 0.85;
      // letter-spacing is not in canvas widely; draw plain, centred.
      g.fillText(eyebrow, PAGE_W / 2, y);
      g.fillStyle = colours.accent;
      g.fillRect(PAGE_W / 2 - ew / 2 - 190, y - 20, 130, 5);
      g.fillRect(PAGE_W / 2 + ew / 2 + 60, y - 20, 130, 5);
      g.fillStyle = colours.fg; g.globalAlpha = 1;
      y += 56;
      // Shop name (smaller on continuation pages)
      g.font = `800 ${pageNo === 1 ? (kind === "poster" ? 205 : 168) : 104}px ${colours.display}`;
      for (const line of wrap(g, shop.trim() || "Your shop", PAGE_W - M * 2)) {
        y += pageNo === 1 ? (kind === "poster" ? 222 : 182) : 118;
        g.fillText(line, PAGE_W / 2, y);
      }
      // Ornament: rule — diamond — rule
      y += 74;
      g.fillStyle = colours.accent;
      g.fillRect(PAGE_W / 2 - 330, y, 260, 6);
      g.fillRect(PAGE_W / 2 + 70, y, 260, 6);
      g.save();
      g.translate(PAGE_W / 2, y + 3); g.rotate(Math.PI / 4);
      g.fillRect(-17, -17, 34, 34);
      g.restore();
      g.fillStyle = colours.fg;
      y += 108;
      if (showOffer && offer.trim()) {
        const offerSize = kind === "poster" ? 132 : 86;
        g.font = `italic 700 ${offerSize}px ${colours.display}`;
        for (const line of wrap(g, offer.trim(), PAGE_W - M * 2 - 120)) {
          g.fillText(line, PAGE_W / 2, y); y += offerSize + 30;
        }
        y += 36;
      }
      if (kind === "poster") {
        // Poster: offer is the hero — big centred block + footer note.
        g.globalAlpha = 0.8;
        g.font = `600 76px ${colours.font}`;
        if (footerText.trim()) g.fillText(footerText.trim(), PAGE_W / 2, LH - 460);
        g.globalAlpha = 1;
      } else {
        const bottom = LH - 330;
        while (rowIdx < rows.length) {
          const row = rows[rowIdx]!;
          if (row.type === "cat") {
            if (y + 230 > bottom && pageNo >= 1 && rowIdx > 0) break;
            y += 54;
            g.textAlign = "left";
            g.fillStyle = colours.accent;
            g.font = `800 66px ${colours.font}`;
            const label = row.label.toUpperCase();
            g.fillText(label, M, y);
            const lw = g.measureText(label).width;
            g.globalAlpha = 0.55;
            g.fillRect(M + lw + 44, y - 22, PAGE_W - M - (M + lw + 44), 4);
            g.globalAlpha = 1;
            g.fillStyle = colours.fg;
            y += 44;
          } else {
            const it = row.item;
            g.font = `600 78px ${colours.font}`;
            const price = showPrices && it.price ? inr(Number(it.price) || 0) : "";
            const priceW = price ? g.measureText(price).width : 0;
            const nameLines = wrap(g, it.name.trim(), PAGE_W - M * 2 - priceW - 220);
            const need = nameLines.length * 98 + 34;
            if (y + need > bottom) break;
            y += 92;
            g.textAlign = "left";
            nameLines.forEach((line, li) => {
              g.fillText(line, M, y + li * 98);
            });
            if (price) {
              g.textAlign = "right";
              g.font = `800 78px ${colours.font}`;
              g.fillText(price, PAGE_W - M, y);
              // Dotted leader between name and price
              g.font = `600 78px ${colours.font}`;
              const nameW = g.measureText(nameLines[0] ?? "").width;
              g.globalAlpha = 0.45;
              g.fillStyle = colours.fg;
              for (let x = M + nameW + 42; x < PAGE_W - M - priceW - 42; x += 34) {
                g.beginPath(); g.arc(x, y - 8, 5, 0, Math.PI * 2); g.fill();
              }
              g.globalAlpha = 1;
            }
            y += (nameLines.length - 1) * 98 + 40;
          }
          rowIdx += 1;
        }
        if (!named.length) {
          g.textAlign = "center"; g.globalAlpha = 0.75;
          g.font = `600 72px ${colours.font}`;
          g.fillText("Add items in the editor — they appear here.", PAGE_W / 2, y + 160);
          g.globalAlpha = 1;
        }
      }
      // Footer
      g.textAlign = "center";
      g.globalAlpha = 0.72;
      g.font = `600 46px ${colours.font}`;
      if (kind === "menu" && footerText.trim() && !(pageCount > 1 || rowIdx < rows.length)) {
        g.globalAlpha = 0.85;
        g.font = `700 56px ${colours.font}`;
        g.fillText(footerText.trim(), PAGE_W / 2, LH - 300);
        g.globalAlpha = 0.72;
        g.font = `600 46px ${colours.font}`;
      }
      g.fillText(
        pageCount > 1 || rowIdx < rows.length
          ? `Created with Chamber of Creators · chamberofcreators.in · Page ${pageNo}`
          : "Created with Chamber of Creators · chamberofcreators.in",
        PAGE_W / 2, LH - 190);
      g.globalAlpha = 1;
      pages.push(canvas);
    } while (rowIdx < rows.length && pages.length < 12);
    return pages;
  };

  const valid = () => {
    if (!shop.trim()) { onNotice("Add shop name."); return false; }
    if (kind === "menu" && !named.length) { onNotice("Add at least one menu item."); return false; }
    if (kind === "poster" && !offer.trim()) { onNotice("Add headline / offer."); return false; }
    return true;
  };

  const fileBase = `${kind}-${shop.replace(/\W+/g, "-").toLowerCase().replace(/^-|-$/g, "") || "chamber"}`;
  const downloadFile = async (format: "png" | "pdf") => {
    if (!valid()) return;
    const pages = await renderPages();
    if (!pages.length) { onNotice("Couldn't render — try again."); return; }
    if (format === "pdf") {
      const rendered = await Promise.all(pages.map(async (canvas) => ({
        jpeg: await new Promise<Uint8Array>((resolve) => {
          canvas.toBlob(async (blob) => {
            resolve(blob ? new Uint8Array(await blob.arrayBuffer()) : new Uint8Array());
          }, "image/jpeg", 0.95);
        }),
        w: canvas.width, h: canvas.height,
      })));
      const a = document.createElement("a");
      a.href = URL.createObjectURL(jpegsToPdf(rendered, kind === "poster" ? POSTER_PT : undefined));
      a.download = `${fileBase}.pdf`;
      document.body.appendChild(a); a.click(); a.remove();
      window.setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      onNotice(kind === "poster" ? "Poster PDF downloaded · 12×18 in poster size." : `A4 PDF downloaded${pages.length > 1 ? ` · ${pages.length} pages` : ""}.`);
    } else {
      pages.forEach((canvas, i) => {
        window.setTimeout(() => {
          const a = document.createElement("a");
          a.href = canvas.toDataURL("image/png");
          a.download = pages.length > 1 ? `${fileBase}-page-${i + 1}.png` : `${fileBase}.png`;
          document.body.appendChild(a); a.click(); a.remove();
        }, i * 400);
      });
      onNotice(kind === "poster" ? "Poster PNG downloaded · 12×18 in · 3600×5400." : `PNG downloaded${pages.length > 1 ? ` · ${pages.length} pages` : ""}.`);
    }
  };
  const download = (format: "png" | "pdf") => {
    if (!valid()) return;
    gate("Poster & Menu Maker", `${kind} for ${shop}`, () => { void downloadFile(format); });
  };

  const bodyText = [
    `${kind === "menu" ? "MENU" : "SPECIAL OFFER"} — ${shop}`,
    ...(showOffer && offer.trim() ? [offer] : []),
    ...(kind === "menu"
      ? grouped.flatMap(([cat, list]) => [
          cat.toUpperCase(),
          ...list.map((it) => `${it.name}${showPrices && it.price ? ` — ${inr(Number(it.price) || 0)}` : ""}`),
        ])
      : []),
    ...(footerText.trim() ? [footerText.trim()] : []),
    `Template: ${template.name}`,
  ].join("\n");

  const shareFile = async () => {
    if (!valid()) return;
    const pages = await renderPages();
    const canvas = pages[0];
    const nav = navigator as Navigator & {
      canShare?: (d: { files: File[] }) => boolean;
      share?: (d: { title: string; text: string; files?: File[] }) => Promise<void>;
    };
    if (canvas && nav.share && nav.canShare) {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
      if (blob) {
        const file = new File([blob], `${fileBase}.png`, { type: "image/png" });
        if (nav.canShare({ files: [file] })) {
          try {
            await nav.share({ title: `${shop} — ${kind}`, text: bodyText, files: [file] });
            onNotice("Shared.");
            return;
          } catch { /* cancelled — fall through */ }
        }
      }
    }
    await shareOrCopy(`${shop} — ${kind}`, bodyText, onNotice);
  };

  if (flowRef) {
    flowRef.current = {
      title: "Poster & Menu Maker",
      summary: `${kind === "menu" ? "Menu" : "Poster"} for ${shop} · ${template.name}`,
      body: bodyText,
      validate: valid,
      download: () => { void downloadFile("pdf"); },
      downloadLabel: kind === "menu" ? "Download menu PDF" : "Download poster PDF",
      share: () => { void shareFile(); },
      downloadReady: !!restored,
      inputs: { shop, offer, kind, tpl: 0, items, kitPaused: false, footerText, showPrices, showOffer } satisfies PosterInputs,
    };
  }

  const move = (i: number, dir: -1 | 1) => setItems((list) => {
    const next = [...list];
    const j = i + dir;
    if (j < 0 || j >= next.length) return list;
    [next[i], next[j]] = [next[j]!, next[i]!];
    return next;
  });

  return (
    <section aria-label="Poster and Menu Maker" className="rise premium-surface rounded-3xl p-5 sm:p-6">
      <ToolSectionLabel>Editor</ToolSectionLabel>
      <h3 className="mt-1 font-display text-2xl font-semibold leading-tight">Poster & Menu Maker</h3>
      <p className="mt-1 flex flex-wrap items-center gap-1.5 text-sm text-[var(--dim)]">
        For any shop — three templates free, custom colours + font
        {!isPro && <CrownBadge />}
      </p>

      <div className="mt-4 flex flex-wrap gap-1.5" role="group" aria-label="Poster type">
        {([["menu", "Menu / price list"], ["poster", "Offer poster"]] as const).map(([key, label]) => (
          <button key={key} type="button" onClick={() => setKind(key)} aria-pressed={kind === key}
            className="rounded-full px-4 py-2 text-sm font-extrabold"
            style={kind === key
              ? { background: "var(--accent)", color: "var(--on-accent)" }
              : { background: "var(--surface2)", color: "var(--dim)" }}>
            {label}
          </button>
        ))}
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Field label="Shop name"><input aria-label="Shop name" className={inputCls} value={shop} onChange={(e) => setShop(e.target.value)} /></Field>
        <Field label="Headline / offer"><input aria-label="Headline or offer" className={inputCls} value={offer} onChange={(e) => setOffer(e.target.value)} /></Field>
      </div>

      <ProOptions hint="print-ready finishing">
        <Field label="Footer line">
          <input aria-label="Poster footer line" className={inputCls} value={footerText}
            onChange={(e) => setFooterText(e.target.value)} placeholder="Visit us today · 9am–9pm" />
        </Field>
        <ProToggle label="Show prices" hint="Menu price column"
          checked={showPrices} onChange={setShowPrices} />
        <ProToggle label="Show headline / offer" hint="Under the shop name"
          checked={showOffer} onChange={setShowOffer} />
      </ProOptions>

      {kind === "menu" && (
        <div className="mt-5">
          <p className="text-xs font-extrabold uppercase tracking-wide text-[var(--dim)]">
            Items · {named.length} on menu{pageCount > 1 ? ` · PDF ${pageCount} pages` : ""}
          </p>
          <ul className="mt-2 space-y-2">
            {items.map((it, i) => (
              <li key={i} className="flex flex-wrap items-center gap-2">
                <input aria-label={`Item ${i + 1} name`} className={`${rowCls} min-w-0 flex-1 basis-36`}
                  value={it.name} placeholder="Item"
                  onChange={(e) => setItems(items.map((x, j) => j === i ? { ...x, name: e.target.value } : x))} />
                <input aria-label={`Item ${i + 1} category`} className={`${rowCls} w-32 shrink-0`}
                  value={it.category} placeholder="Category"
                  onChange={(e) => setItems(items.map((x, j) => j === i ? { ...x, category: e.target.value } : x))} />
                <input aria-label={`Item ${i + 1} price`} type="number" min={0} className={`${rowCls} w-24 shrink-0`}
                  value={it.price} placeholder="₹"
                  onChange={(e) => setItems(items.map((x, j) => j === i ? { ...x, price: e.target.value } : x))} />
                <button type="button" aria-label={`Move ${it.name || "item"} up`} onClick={() => move(i, -1)}
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border)]"><ArrowUp size={15} /></button>
                <button type="button" aria-label={`Move ${it.name || "item"} down`} onClick={() => move(i, 1)}
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border)]"><ArrowDown size={15} /></button>
                <button type="button" aria-label={`Remove ${it.name || "item"}`}
                  onClick={() => setItems(items.filter((_, j) => j !== i))}
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border)]"
                  style={{ color: "var(--rose)" }}><Trash2 size={15} /></button>
              </li>
            ))}
          </ul>
          <button type="button" onClick={() => setItems([...items, { name: "", price: "", category: items[items.length - 1]?.category ?? "" }])}
            className={`${btnGhost} mt-2`}>
            <Plus size={14} className="mr-1 inline" /> Add item
          </button>
        </div>
      )}

      {tplState.picker}

      {/* Fixed output preview — menu A4, poster true 12×18 in poster
          proportions; same layout and frame as the print PDF. */}
      <p className="mt-5 text-center text-xs font-extrabold uppercase tracking-wide text-[var(--dim)]" role="status">
        Preview · {kind === "poster" ? "Poster · 12×18 in poster size" : "A4"} · {template.name}
        {pageCount > 1 ? ` · PDF flows to ${pageCount} pages` : " · print-ready PDF"}
      </p>
      <div data-tool-result aria-live="polite"
        aria-label={`Live ${kind} preview, ${template.name} template`}
        className="a4-preview mt-2 max-w-[430px]"
        style={{
          background: colours.bg, color: colours.fg, fontFamily: colours.font,
          ...(kind === "poster" ? { aspectRatio: "12 / 18" } : {}),
        }}>
        <span aria-hidden className="absolute inset-x-0 top-0" style={{ height: "1.1cqw", background: colours.accent }} />
        <span aria-hidden className="absolute inset-x-0 bottom-0" style={{ height: "1.1cqw", background: colours.accent }} />
        <span aria-hidden className="a4-frame" />
        <div className="a4-preview-inner text-center">
          <p className="flex items-center justify-center" style={{ gap: "3cqw" }}>
            <span aria-hidden style={{ width: "9cqw", height: 2, background: colours.accent }} />
            <span style={{ fontSize: "3.4cqw", fontWeight: 800, letterSpacing: ".32em", textTransform: "uppercase" }}>
              {kind === "menu" ? "Menu" : "Special offer"}
            </span>
            <span aria-hidden style={{ width: "9cqw", height: 2, background: colours.accent }} />
          </p>
          <p style={{
            fontFamily: colours.display, fontSize: kind === "poster" ? "11cqw" : "9.2cqw", fontWeight: 800,
            lineHeight: 1.08, marginTop: "3.5cqw", overflowWrap: "anywhere",
          }}>
            {shop.trim() || "Your shop"}
          </p>
          <p aria-hidden className="flex items-center justify-center" style={{ gap: "2.5cqw", marginTop: "4cqw" }}>
            <span style={{ width: "15cqw", height: 2, background: colours.accent }} />
            <span style={{ width: "2cqw", height: "2cqw", background: colours.accent, transform: "rotate(45deg)" }} />
            <span style={{ width: "15cqw", height: 2, background: colours.accent }} />
          </p>
          {showOffer && offer.trim() && (
            <p style={{
              fontFamily: colours.display, fontStyle: "italic", fontWeight: 700,
              fontSize: kind === "poster" ? "7.4cqw" : `${5 * density + 0.6}cqw`, lineHeight: 1.25, marginTop: kind === "poster" ? "7cqw" : "4cqw",
            }}>
              {offer.trim()}
            </p>
          )}
          {kind === "menu" ? (
            <div className="text-left" style={{ marginTop: "4.5cqw" }}>
              {grouped.length === 0 && (
                <p className="text-center" style={{ fontSize: "4.2cqw", opacity: 0.75 }}>
                  Add items in the editor — they appear here.
                </p>
              )}
              {grouped.map(([cat, list]) => (
                <div key={cat} style={{ marginTop: "3.6cqw" }}>
                  <p className="flex items-center" style={{ gap: "3cqw" }}>
                    <span style={{
                      color: colours.accent, fontSize: `${3.9 * density + 0.4}cqw`,
                      fontWeight: 800, letterSpacing: ".18em", textTransform: "uppercase",
                    }}>{cat}</span>
                    <span aria-hidden className="flex-1" style={{ height: 1, background: colours.accent, opacity: 0.55 }} />
                  </p>
                  {list.map((it, i) => (
                    <p key={i} className="flex items-baseline" style={{
                      gap: "2.5cqw", marginTop: `${1.7 * density}cqw`,
                      fontSize: `${4.6 * density + 0.3}cqw`, lineHeight: 1.3,
                    }}>
                      <span className="min-w-0" style={{ overflowWrap: "anywhere" }}>{it.name}</span>
                      <span aria-hidden className="flex-1" style={{
                        borderBottom: "2px dotted currentColor", opacity: 0.4,
                        transform: "translateY(-1cqw)", minWidth: "6cqw",
                      }} />
                      <span className="shrink-0" style={{ fontWeight: 800 }}>
                        {showPrices && it.price ? inr(Number(it.price) || 0) : ""}
                      </span>
                    </p>
                  ))}
                </div>
              ))}
            </div>
          ) : footerText.trim() ? (
            <p style={{ marginTop: "auto", fontSize: "4.6cqw", fontWeight: 600, opacity: 0.85 }}>
              {footerText.trim()}
            </p>
          ) : (
            <span style={{ marginTop: "auto" }} />
          )}
          {kind === "menu" && footerText.trim() && (
            <p style={{ marginTop: "auto", paddingTop: "3cqw", fontSize: "3.6cqw", fontWeight: 700, opacity: 0.85 }}>
              {footerText.trim()}
            </p>
          )}
          <p style={{
            marginTop: kind === "menu" && footerText.trim() ? "1.5cqw" : "auto", paddingTop: "4cqw", fontSize: "2.9cqw",
            fontWeight: 600, opacity: 0.72,
          }}>
            Created with Chamber of Creators · chamberofcreators.in
            {pageCount > 1 ? " · Page 1" : ""}
          </p>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => download("pdf")} className="cta-gradient inline-flex items-center gap-1.5 rounded-full px-5 py-3 text-sm font-extrabold">
          <FileDown size={15} /> Download {kind === "menu" ? "menu" : "poster"} PDF
        </button>
        <button type="button" onClick={() => download("png")} className={`${btnGhost} inline-flex items-center gap-1.5 px-5 py-3`}>
          <Download size={15} /> Download PNG
        </button>
        <span className="text-xs font-semibold text-[var(--dim)]">
          {kind === "poster"
            ? "12×18 in poster · 300 dpi · print-ready"
            : `A4 · 300 dpi · ${pageCount} page${pageCount === 1 ? "" : "s"} · print-ready`}
        </span>
      </div>
    </section>
  );
}
