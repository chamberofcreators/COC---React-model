import { useMemo } from "react";
import qrcode from "qrcode-generator";

/* Real, scannable QR codes (qrcode-generator, MIT). Every QR shown in the
   product encodes a real payload: the brand's own review link, a creator's
   portfolio/C-Card link, or a upi://pay URI. No decorative fake QRs. */

// Encode non-ASCII (₹, Kannada notes…) as UTF-8 instead of truncating.
if (qrcode.stringToBytesFuncs["UTF-8"]) {
  qrcode.stringToBytes = qrcode.stringToBytesFuncs["UTF-8"];
}

export type QrMatrix = { count: number; dark: (row: number, col: number) => boolean };

export function qrMatrix(value: string): QrMatrix | null {
  if (!value) return null;
  try {
    const qr = qrcode(0, "M");
    qr.addData(value, "Byte");
    qr.make();
    return { count: qr.getModuleCount(), dark: (r, c) => qr.isDark(r, c) };
  } catch {
    return null; // payload too long for a QR code
  }
}

export function RealQr({ value, size = 160, label }: {
  value: string; size?: number; label?: string;
}) {
  const matrix = useMemo(() => qrMatrix(value), [value]);
  if (!matrix) {
    return (
      <div role="img" aria-label="QR code unavailable — link too long"
        className="flex items-center justify-center rounded-xl bg-white p-3 text-center text-xs font-bold text-neutral-700"
        style={{ width: size, height: size, border: "1px solid var(--border)" }}>
        Link too long for a QR code — use a shorter link.
      </div>
    );
  }
  const quiet = 4;
  const total = matrix.count + quiet * 2;
  let d = "";
  for (let r = 0; r < matrix.count; r++) {
    for (let c = 0; c < matrix.count; c++) {
      if (matrix.dark(r, c)) d += `M${c + quiet} ${r + quiet}h1v1h-1z`;
    }
  }
  return (
    <svg width={size} height={size} viewBox={`0 0 ${total} ${total}`}
      role="img" aria-label={label ?? `QR code for ${value}`}
      className="rounded-xl bg-white" style={{ border: "1px solid var(--border)" }}
      shapeRendering="crispEdges">
      <rect width={total} height={total} fill="#ffffff" />
      <path d={d} fill="#111111" />
    </svg>
  );
}

/** Draw a real QR (with quiet zone) onto a canvas for poster downloads. */
export function drawQrToCanvas(
  g: CanvasRenderingContext2D, value: string,
  x: number, y: number, size: number,
): boolean {
  const matrix = qrMatrix(value);
  if (!matrix) return false;
  const quiet = 4;
  const total = matrix.count + quiet * 2;
  const cell = size / total;
  g.fillStyle = "#ffffff";
  g.fillRect(x, y, size, size);
  g.fillStyle = "#111111";
  for (let r = 0; r < matrix.count; r++) {
    for (let c = 0; c < matrix.count; c++) {
      if (matrix.dark(r, c)) {
        g.fillRect(x + (c + quiet) * cell, y + (r + quiet) * cell, Math.ceil(cell), Math.ceil(cell));
      }
    }
  }
  return true;
}

/**
 * Normalise a user-pasted link: trims, adds https:// when the scheme is
 * missing (g.page/…, maps.app.goo.gl/…, instagram.com/…), and rejects
 * anything that isn't a plausible http(s) URL. Returns null when invalid.
 */
export function normalizeUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || /\s/.test(trimmed)) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (!url.hostname.includes(".")) return null;
    return url.toString();
  } catch {
    return null;
  }
}
