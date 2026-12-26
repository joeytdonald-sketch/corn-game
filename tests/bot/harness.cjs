// Light Node harness: runs the real game scripts on a stub page (no browser).
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
require("events").setMaxListeners(0);
function makeDom(html) {
  const ids = new Map();
  class CL { constructor() { this.s = new Set(); } add(...a) { a.forEach((x) => this.s.add(x)); } remove(...a) { a.forEach((x) => this.s.delete(x)); } contains(x) { return this.s.has(x); } toggle(x, f) { const on = f === undefined ? !this.s.has(x) : !!f; on ? this.s.add(x) : this.s.delete(x); return on; } replace() {} [Symbol.iterator]() { return this.s[Symbol.iterator](); } }
  class N extends EventTarget {
    constructor(tag) { super(); this.tagName = this.nodeName = String(tag || "div").toUpperCase(); this.childNodes = []; this.children = []; this.classList = new CL(); this.dataset = {}; this.attrs = {}; this.value = ""; this.textContent = ""; this._html = ""; this.parentNode = null; this.options = []; this.nodeType = 1; this.scrollTop = 0; this.checked = false;
      this.style = new Proxy({ setProperty() {}, removeProperty() {}, getPropertyValue() { return ""; } }, { get: (t, k) => (k in t ? t[k] : "") }); }
    get id() { return this.attrs.id || ""; } set id(v) { this.attrs.id = v; ids.set(v, this); }
    get className() { return [...this.classList.s].join(" "); } set className(v) { this.classList.s = new Set(String(v).split(/\s+/).filter(Boolean)); }
    get innerHTML() { return this._html; } set innerHTML(v) { this._html = String(v); this.children = []; this.childNodes = []; this._q = null; if (this._html.includes('id=')) for (const m of this._html.matchAll(/\bid="([^"$]+)"/g)) { const e = new N('div'); e.id = m[1]; this.appendChild(e); } }
    get innerText() { return this.textContent; } set innerText(v) { this.textContent = v; }
    get parentElement() { return this.parentNode; } get isConnected() { return true; }
    get firstChild() { return this.childNodes[0] || null; } get lastChild() { return this.childNodes.at(-1) || null; } get firstElementChild() { return this.children[0] || null; } get lastElementChild() { return this.children.at(-1) || null; }
    get nextSibling() { return null; } get previousSibling() { return null; } get nextElementSibling() { return null; } get previousElementSibling() { return null; }
    get ownerDocument() { return document; } get content() { return this; }
    appendChild(c) { if (c && typeof c === "object") { c.parentNode = this; this.childNodes.push(c); this.children.push(c); } return c; }
    append(...c) { c.forEach((x) => this.appendChild(x)); } prepend(...c) { this.append(...c); } replaceChildren(...c) { this.children = []; this.childNodes = []; this.append(...c); }
    replaceChild(c) { return this.appendChild(c); } insertBefore(c) { return this.appendChild(c); } removeChild(c) { this.children = this.children.filter((x) => x !== c); this.childNodes = this.childNodes.filter((x) => x !== c); return c; } replaceWith() {} before() {} after() {} remove() { this.parentNode?.removeChild?.(this); }
    insertAdjacentHTML() {} insertAdjacentElement(_, e) { return e; } setAttribute(k, v) { this.attrs[k] = String(v); if (k === "id") ids.set(v, this); } setAttributeNS(_, k, v) { this.setAttribute(k, v); } getAttribute(k) { return this.attrs[k] ?? null; } hasAttribute(k) { return k in this.attrs; } removeAttribute(k) { delete this.attrs[k]; } toggleAttribute() {}
    querySelector(sel) { const last = String(sel).split(",")[0].trim().split(/[\s>]+/).pop(); const id = /^#([\w-]+)$/.exec(last); if (id) return ids.get(id[1]) || null;
      const tok = /\.([\w-]+)/.exec(last)?.[1] || /\[([\w-]+(="[^"]*")?)\]/.exec(last)?.[1] || (/^[a-z]+$/.test(last) ? "<" + last : null); if (!tok || !this._html.includes(tok)) return null; const c = (this._q ||= new Map()); if (!c.has(last)) { const e = new N("div"); e.parentNode = this; c.set(last, e); } return c.get(last); }
    querySelectorAll() { return []; } getElementsByTagName() { return []; } getElementsByClassName() { return []; } closest() { return null; } matches() { return false; } contains() { return false; }
    getBoundingClientRect() { return { x: 0, y: 0, left: 0, top: 0, right: 100, bottom: 100, width: 100, height: 100 }; } getBBox() { return { x: 0, y: 0, width: 10, height: 10 }; } get offsetWidth() { return 100; } get offsetHeight() { return 100; } get clientWidth() { return 100; } get clientHeight() { return 100; }
    focus() {} blur() {} click() {} scrollIntoView() {} scrollTo() {} cloneNode() { return new N(this.tagName); } animate() { return { finished: Promise.resolve(), cancel() {}, addEventListener() {}, onfinish: null }; } getContext() { return new Proxy({}, { get: () => () => ({ addColorStop() {}, data: [] }), set: () => true }); } play() { return Promise.resolve(); } pause() {} load() {} showModal() {} close() {} createSVGPoint() { return { x: 0, y: 0, matrixTransform() { return { x: 0, y: 0 }; } }; } getScreenCTM() { return null; } normalize() {} getTotalLength() { return 1; } getPointAtLength() { return { x: 0, y: 0 }; } attachShadow() { return new N("shadow"); } releasePointerCapture() {} setPointerCapture() {} add(o) { this.options.push(o); }
  }
  const document = new N("#document"); document.nodeType = 9;
  for (const m of html.matchAll(/\bid="([^"]+)"/g)) { const e = new N("div"); e.id = m[1]; }
  Object.assign(document, { head: new N("head"), body: new N("body"), documentElement: new N("html"), readyState: "complete", hidden: false, visibilityState: "visible", cookie: "", fonts: { ready: Promise.resolve(), load: () => Promise.resolve([]), add() {} }, activeElement: null, currentScript: null, title: "" });
  document.createElement = (t) => new N(t); document.createElementNS = (_, t) => new N(t); document.createTextNode = (t) => { const n = new N("#text"); n.textContent = t; return n; }; document.createDocumentFragment = () => new N("frag"); document.createComment = () => new N("c");
  document.getElementById = (i) => ids.get(i) || null; document.importNode = (n) => n; document.elementFromPoint = () => null; document.elementsFromPoint = () => []; document.execCommand = () => false; document.createRange = () => ({ selectNodeContents() {}, setStart() {}, setEnd() {} });
  document._html = html;
  for (const e of ids.values()) document.body.appendChild(e);
  return { document, N, ids };
}
// fast: loads the game into Node itself rather than into a separate context, whose global variables are slow to read:
// the same games, about three times as fast. Once per process, because the game's globals then are Node's.
let taken = false;
function boot(root, { extra = [], quiet = true, fast = false } = {}) {
  if (fast && taken) throw new Error("only one fast game per process");
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const { document, N } = makeDom(html);
  const store = new Map();
  const storage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k), clear: () => store.clear(), key: () => null, length: 0 };
  const win = new EventTarget();
  const errors = [];
  const noop = () => {};
  const g = { document, localStorage: storage, sessionStorage: storage, navigator: { userAgent: "node", platform: "", maxTouchPoints: 0, clipboard: {}, language: "en", serviceWorker: undefined, vibrate: noop }, location: { href: "http://127.0.0.1/", search: "", hash: "", origin: "http://127.0.0.1", hostname: "127.0.0.1", host: "127.0.0.1", protocol: "http:", pathname: "/", reload: noop, replace: noop }, history: { replaceState: noop, pushState: noop, state: null },
    console: quiet ? { log: noop, warn: noop, info: noop, debug: noop, error: noop, table: noop } : console, performance, structuredClone, setTimeout: () => 0, clearTimeout: noop, setInterval: () => 0, clearInterval: noop, requestAnimationFrame: () => 0, cancelAnimationFrame: noop, queueMicrotask, requestIdleCallback: () => 0,
    fetch: () => new Promise(noop), URL, URLSearchParams, TextEncoder, TextDecoder, Blob, AbortController, Event, EventTarget, CustomEvent: globalThis.CustomEvent || Event, MessageChannel, WebSocket: class { addEventListener() {} send() {} close() {} }, crypto: globalThis.crypto, matchMedia: () => ({ matches: false, addEventListener: noop, removeEventListener: noop, addListener: noop }), getComputedStyle: () => new Proxy({}, { get: (_, k) => (k === "getPropertyValue" ? () => "" : "") }),
    HTMLElement: N, Element: N, Node: N, SVGElement: N, HTMLSelectElement: class {}, HTMLInputElement: class {}, HTMLImageElement: N, Image: N, Option: N, Audio: N, AudioContext: undefined, MutationObserver: class { observe() {} disconnect() {} takeRecords() { return []; } }, ResizeObserver: class { observe() {} disconnect() {} unobserve() {} }, IntersectionObserver: class { observe() {} disconnect() {} unobserve() {} }, DOMParser: class { parseFromString() { return document; } }, XMLSerializer: class { serializeToString() { return ""; } }, FileReader: class {}, CSS: { escape: (s) => s, supports: () => false }, KeyboardEvent: Event, MouseEvent: Event, PointerEvent: Event, innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1, scrollTo: noop, scrollX: 0, scrollY: 0, open: noop, print: noop, alert: noop, confirm: () => true, prompt: () => null, btoa, atob, screen: { width: 1280, height: 800, orientation: {} }, getSelection: () => null, speechSynthesis: undefined, name: "" };
  Object.assign(g, { addEventListener: win.addEventListener.bind(win), removeEventListener: win.removeEventListener.bind(win), dispatchEvent: win.dispatchEvent.bind(win) });
  let ctx, evaluate;
  if (fast) {
    taken = true; ctx = globalThis;
    const { console: hush, ...rest } = g, loud = console;
    for (const k in rest) Object.defineProperty(globalThis, k, { value: rest[k], writable: true, configurable: true, enumerable: true });
    for (const k of ["window", "self", "top", "parent"]) Object.defineProperty(globalThis, k, { value: globalThis, writable: true, configurable: true, enumerable: true });
    // The game's messages are hushed, the test's own are not.
    evaluate = (code, opts) => { globalThis.console = hush; try { return vm.runInThisContext(code, opts); } finally { globalThis.console = loud; } };
  } else {
    ctx = vm.createContext(g); g.window = g.self = g.globalThis = g.top = g.parent = ctx;
    evaluate = (code, opts) => vm.runInContext(code, ctx, opts);
  }
  const parts = [];
  for (const m of html.matchAll(/<script(?:\s+src="([^"]+)")?[^>]*>([\s\S]*?)<\/script>/g)) parts.push(m[1] ? { f: m[1].split("?")[0] } : { f: "(inline)", code: m[2] });
  for (const x of extra) parts.push({ f: x });
  for (const p of parts) {
    if (/^https?:/.test(p.f)) continue;
    const code = p.code ?? fs.readFileSync(path.isAbsolute(p.f) ? p.f : path.join(root, p.f), "utf8");
    try { evaluate(code, { filename: p.f, timeout: 8000 }); } catch (e) { errors.push(`${p.f}: ${String(e.stack).split("\n").slice(0, 4).join(" | ")}`); }
  }
  return { ctx, errors, run: (code) => evaluate(code) };
}
module.exports = { boot };
if (require.main === module) {
  const t = Date.now(); const b = boot(process.argv[2]);
  console.log("boot", Date.now() - t, "ms; errors:", b.errors.length); b.errors.forEach((e) => console.log(" -", e.slice(0, 400)));
  process.exit(0);
}
