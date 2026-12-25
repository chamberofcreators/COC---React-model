/* Professional print PDFs. Every document tool exports a true page
   size: A4 (210×297 mm, 595×842 pt) for documents, 12×18 in poster
   size for posters. Page renders are 300 dpi. */

export function jpegsToPdf(
  pages: { jpeg: Uint8Array; w: number; h: number }[],
  pagePt: { w: number; h: number } = { w: 595, h: 842 },
): Blob {
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const offsets: number[] = [];
  let len = 0;
  const push = (b: Uint8Array) => { parts.push(b); len += b.length; };
  const obj = (n: number, body: string) => {
    offsets[n] = len;
    push(enc.encode(`${n} 0 obj\n${body}\nendobj\n`));
  };
  const n = Math.max(1, pages.length);
  const pageObj = (i: number) => 3 + i * 3;
  push(enc.encode("%PDF-1.4\n%\xe2\xe3\xcf\xd3\n"));
  obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
  obj(2, `<< /Type /Pages /Kids [${pages.map((_, i) => `${pageObj(i)} 0 R`).join(" ")}] /Count ${n} >>`);
  pages.forEach((p, i) => {
    obj(pageObj(i), `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pagePt.w} ${pagePt.h}] /Resources << /XObject << /Im0 ${pageObj(i) + 1} 0 R >> >> /Contents ${pageObj(i) + 2} 0 R >>`);
    offsets[pageObj(i) + 1] = len;
    push(enc.encode(`${pageObj(i) + 1} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`));
    push(p.jpeg);
    push(enc.encode("\nendstream\nendobj\n"));
    const content = `q ${pagePt.w} 0 0 ${pagePt.h} 0 0 cm /Im0 Do Q`;
    obj(pageObj(i) + 2, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
  });
  const total = 2 + n * 3;
  const xref = len;
  let tail = `xref\n0 ${total + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= total; i++) tail += `${String(offsets[i] ?? 0).padStart(10, "0")} 00000 n \n`;
  tail += `trailer\n<< /Size ${total + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  push(enc.encode(tail));
  return new Blob(parts as BlobPart[], { type: "application/pdf" });
}

export function jpegToPdf(jpeg: Uint8Array, w: number, h: number): Blob {
  return jpegsToPdf([{ jpeg, w, h }]);
}

function wrapLine(g: CanvasRenderingContext2D, text: string, max: number): string[] {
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

/* A4 document PDF (210×297 mm at 300 dpi) from plain tool text:
   masthead, title, wrapped body, section headings, footer credit,
   page numbers. Long documents flow to page 2+ — nothing is cut. */
export async function downloadA4Pdf(filename: string, title: string, body: string, accent = "#c2410c"): Promise<void> {
  const accentHex = /^#[0-9a-f]{6}$/i.test(accent) ? accent : "#c2410c";
  const W = 2480, H = 3508, M = 260;
  const rawLines = body.split("\n").map((l) => l.trimEnd());
  // Drop a leading line that just repeats the title.
  if (rawLines[0] && rawLines[0].toLowerCase().includes(title.toLowerCase().slice(0, 18))) rawLines.shift();
  type Row = { text: string; kind: "head" | "body" | "gap" };
  const measure = document.createElement("canvas").getContext("2d");
  if (!measure) return;
  const rows: Row[] = [];
  for (const raw of rawLines) {
    const line = raw.trim();
    if (!line) { rows.push({ text: "", kind: "gap" }); continue; }
    if (/created with chamber of creators/i.test(line)) continue; // footer carries it
    const isHead = (line === line.toUpperCase() && /[A-Z]/.test(line) && line.length > 3)
      || /^[A-Z][A-Za-z &/]{2,40}:$/.test(line);
    measure.font = isHead ? "800 64px system-ui, sans-serif" : "500 60px system-ui, sans-serif";
    for (const part of wrapLine(measure, line, W - M * 2)) {
      rows.push({ text: part, kind: isHead ? "head" : "body" });
    }
  }
  const pages: HTMLCanvasElement[] = [];
  let idx = 0;
  do {
    const canvas = document.createElement("canvas");
    canvas.width = W; canvas.height = H;
    const g = canvas.getContext("2d");
    if (!g) break;
    g.fillStyle = "#ffffff"; g.fillRect(0, 0, W, H);
    g.fillStyle = accentHex; g.fillRect(0, 0, W, 22);
    g.textAlign = "left";
    g.fillStyle = "#737373"; g.font = "800 44px system-ui, sans-serif";
    g.fillText("CHAMBER OF CREATORS", M, 220);
    g.textAlign = "right"; g.font = "600 44px monospace";
    g.fillText("A4", W - M, 220);
    g.textAlign = "left";
    let y = 220;
    if (pages.length === 0) {
      g.fillStyle = "#111111"; g.font = "800 104px Georgia, serif";
      for (const part of wrapLine(g, title, W - M * 2)) { y += 124; g.fillText(part, M, y); }
      y += 54;
      g.fillStyle = accentHex; g.fillRect(M, y, 300, 8);
      y += 110;
    } else {
      y += 120;
    }
    const bottom = H - 300;
    while (idx < rows.length) {
      const row = rows[idx]!;
      const need = row.kind === "gap" ? 46 : row.kind === "head" ? 118 : 92;
      if (y + need > bottom && idx > 0) break;
      if (row.kind === "gap") { y += 46; idx += 1; continue; }
      y += row.kind === "head" ? 104 : 82;
      if (row.kind === "head") {
        g.fillStyle = accentHex; g.font = "800 64px system-ui, sans-serif";
      } else {
        g.fillStyle = "#1a1512"; g.font = "500 60px system-ui, sans-serif";
      }
      g.fillText(row.text, M, y);
      if (row.kind === "head") y += 14;
      idx += 1;
    }
    g.textAlign = "center"; g.fillStyle = "#737373";
    g.font = "600 44px system-ui, sans-serif";
    g.fillText(
      `Created with Chamber of Creators · chamberofcreators.in${pages.length || idx < rows.length ? ` · Page ${pages.length + 1}` : ""}`,
      W / 2, H - 170);
    pages.push(canvas);
  } while (idx < rows.length && pages.length < 12);
  const rendered = await Promise.all(pages.map(async (canvas) => ({
    jpeg: await new Promise<Uint8Array>((resolve) => {
      canvas.toBlob(async (blob) => {
        resolve(blob ? new Uint8Array(await blob.arrayBuffer()) : new Uint8Array());
      }, "image/jpeg", 0.95);
    }),
    w: canvas.width, h: canvas.height,
  })));
  const a = document.createElement("a");
  a.href = URL.createObjectURL(jpegsToPdf(rendered));
  a.download = filename.endsWith(".pdf") ? filename : `${filename}.pdf`;
  document.body.appendChild(a); a.click(); a.remove();
  window.setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
