/* Viewport-aware tooltips for every icon `title=` in the app.
   Native title tooltips can't be positioned and get cut at card/viewport
   edges, so on first hover/focus the title moves to data-tip and a single
   fixed-position tooltip (escapes all card overflow, high z-index) shows
   it — centred on the icon, clamped inside the viewport, flipping below
   when there is no room above. */
export function installTooltips() {
  if (typeof document === "undefined") return;
  const tip = document.createElement("div");
  tip.setAttribute("role", "tooltip");
  tip.style.cssText = [
    "position:fixed", "z-index:9999", "pointer-events:none",
    "max-width:min(240px,calc(100vw - 16px))", "padding:6px 10px",
    "border-radius:10px", "background:#111111", "color:#ffffff",
    "font:600 12px/1.35 var(--font-body,system-ui,sans-serif)",
    "text-align:center", "box-shadow:0 10px 24px -8px rgba(17,17,17,.45)",
    "opacity:0", "transition:opacity .15s ease", "visibility:hidden",
  ].join(";");
  document.body.appendChild(tip);

  let current: Element | null = null;
  let currentText = "";
  let timer: number | undefined;

  const hide = () => {
    window.clearTimeout(timer);
    current = null;
    currentText = "";
    tip.style.opacity = "0";
    tip.style.visibility = "hidden";
  };

  const show = (el: Element, text: string) => {
    if (!el.isConnected) return;
    tip.textContent = text;
    tip.style.visibility = "hidden";
    tip.style.opacity = "0";
    tip.style.left = "0px";
    tip.style.top = "0px";
    const r = el.getBoundingClientRect();
    const w = tip.offsetWidth;
    const h = tip.offsetHeight;
    const margin = 8;
    const left = Math.min(
      Math.max(margin, r.left + r.width / 2 - w / 2),
      Math.max(margin, window.innerWidth - w - margin),
    );
    let top = r.top - h - margin;
    if (top < margin) top = Math.min(r.bottom + margin, window.innerHeight - h - margin);
    tip.style.left = `${left}px`;
    tip.style.top = `${Math.max(margin, top)}px`;
    tip.style.visibility = "visible";
    tip.style.opacity = "1";
  };

  const targetOf = (e: Event): { el: Element; text: string } | null => {
    const node = e.target as Element | null;
    const el = node?.closest?.("[title],[data-tip]");
    if (!el) return null;
    const title = el.getAttribute("title");
    if (title) {
      el.setAttribute("data-tip", title);
      el.removeAttribute("title"); // suppress the native tooltip
    }
    const text = el.getAttribute("data-tip")?.trim();
    return text ? { el, text } : null;
  };

  document.addEventListener("pointerover", (e) => {
    if ((e as PointerEvent).pointerType === "touch") return;
    const found = targetOf(e);
    if (!found) { if (current) hide(); return; }
    if (found.el === current) return;
    hide();
    current = found.el;
    currentText = found.text;
    timer = window.setTimeout(() => show(found.el, found.text), 250);
  }, true);
  document.addEventListener("pointerout", (e) => {
    const node = e.target as Element | null;
    if (current && node?.closest?.("[data-tip]") === current &&
        !(e as PointerEvent).relatedTarget) hide();
    else if (current && node && !current.contains(node)) hide();
    else if (current && (e as PointerEvent).relatedTarget instanceof Node &&
        !current.contains((e as PointerEvent).relatedTarget as Node) &&
        node && current.contains(node)) hide();
  }, true);
  document.addEventListener("focusin", (e) => {
    const found = targetOf(e);
    if (!found) return;
    hide();
    current = found.el;
    currentText = found.text;
    show(found.el, found.text);
  }, true);
  document.addEventListener("focusout", hide, true);
  document.addEventListener("pointerdown", hide, true);
  document.addEventListener("scroll", () => {
    if (!current) return;
    const el = current;
    const text = currentText;
    tip.style.opacity = "0";
    tip.style.visibility = "hidden";
    window.clearTimeout(timer);
    timer = window.setTimeout(() => { if (current === el) show(el, text); }, 180);
  }, true);
  window.addEventListener("resize", hide);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") hide(); }, true);
}
