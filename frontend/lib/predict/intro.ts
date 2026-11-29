// 011: the intro on `/` (DS 12.1). The constants shared by the gate script and the client component, the gate script
// itself, and the pure geometry the exit uses. Every duration comes from a --ds-d-intro-* token in globals.css.

/** The <style> the gate adds to <head>: it shows the overlay and hides the page until the intro hands over. */
export const INTRO_GATE_ID = "intro-gate";
/** sessionStorage key: the intro has played in this tab (FR-001). */
export const INTRO_SEEN_KEY = "seabed-lens-intro";
/** Window flag the client component sets when it takes over from the gate; the failsafe checks it (FR-007). */
export const INTRO_CLAIM = "__seabedIntro";
/** Used only when the failsafe token can't be read. */
const FAILSAFE_FALLBACK = 6000;

export type Box = { left: number; top: number; right: number; bottom: number };

/** A CSS time ("420ms", "1.2s") in milliseconds; `fallback` when it isn't one. */
export function parseDuration(value: string, fallback = 0): number {
  const m = /^(-?\d*\.?\d+)(ms|s)$/.exec(value.trim());
  if (!m) return fallback;
  const n = Number.parseFloat(m[1]!);
  return m[2] === "s" ? n * 1000 : n;
}

/** The translate and scale (origin top left) that move the intro title's box onto the sidebar h1's box. */
export function glide(from: Box, to: Box): { dx: number; dy: number; s: number } {
  return { dx: to.left - from.left, dy: to.top - from.top, s: (to.bottom - to.top) / (from.bottom - from.top) };
}

/**
 * The navy box the wipe ends on. On wide screens the head and the aside are one column (the aside starts where the
 * head ends), so the box is both. On a phone the work area sits between them, so it is the head alone.
 */
export function sideBox(head: Box, aside: Box | null): Box {
  const stacked = aside && Math.abs(aside.left - head.left) < 1 && Math.abs(aside.top - head.bottom) < 1;
  if (!stacked) return head;
  return { left: head.left, top: head.top, right: Math.max(head.right, aside.right), bottom: aside.bottom };
}

/** The clip-path that leaves only `box` of a full-viewport layer showing. Edges beyond the viewport clamp to 0. */
export function clipInset(box: Box, width: number, height: number): string {
  const px = (n: number) => `${Math.max(0, Math.round(n))}px`;
  return `inset(${px(box.top)} ${px(width - box.right)} ${px(height - box.bottom)} ${px(box.left)})`;
}

/**
 * The inline script that runs before the page paints (plan 4.1). It plays the intro only when motion is allowed, the
 * tab hasn't seen it and the browser isn't automated (FR-001, FR-009); otherwise it does nothing and the page shows at
 * once. If the client component hasn't claimed the intro by --ds-d-intro-failsafe, it removes the gate (FR-007).
 */
export function introGateScript(): string {
  return `(function(){try{
var d=document,w=window;
if(navigator.webdriver||w.matchMedia("(prefers-reduced-motion: reduce)").matches)return;
try{if(w.sessionStorage.getItem(${JSON.stringify(INTRO_SEEN_KEY)})==="1")return}catch(e){}
var s=d.createElement("style");s.id=${JSON.stringify(INTRO_GATE_ID)};
s.textContent="[data-intro-overlay]{display:block!important}[data-intro-page]{visibility:hidden}";
d.head.appendChild(s);
var v=getComputedStyle(d.documentElement).getPropertyValue("--ds-d-intro-failsafe").trim();
var m=/^(\\d*\\.?\\d+)(ms|s)$/.exec(v);
var t=m?parseFloat(m[1])*(m[2]==="s"?1000:1):${FAILSAFE_FALLBACK};
setTimeout(function(){if(!w[${JSON.stringify(INTRO_CLAIM)}]&&s.parentNode)s.parentNode.removeChild(s)},t);
}catch(e){}})();`;
}
