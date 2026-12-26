"use strict";
(() => {
  if (window.top !== window) return;
  const root = document.documentElement, calm = matchMedia("(prefers-reduced-motion: reduce)");
  const CARDS = ".game-card-container, .wide-game-tile-container, .featured-game-container, .featured-grid-item-container, .grid-item-container, .item-card-container, .avatar-card-container, .game-tile-container, [class*='friends-carousel-tile']";
  const LINKS = ":is(a[href*='/games/'], a[href*='/catalog/'], a[href*='/bundles/'], a[href*='/users/'], a[href*='/communities/'])";
  const SKIP = "#header, .rbx-left-col, #navigation, .modal, [role='dialog'], .chat-container, #chat-container";
  let look = null;

  // ---- colors and switches ----
  const mix = (hex, a) => `rgb(${[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).join(" ")} / ${a})`;
  function use(l) {
    look = l;
    const flag = (k, on) => root.toggleAttribute(k, !!on);
    flag("ly-bg", l.on && l.seeThrough); flag("ly-dark", l.dark); flag("ly-fx", l.on && l.effects);
    const s = root.style;
    s.setProperty("--ly-veil", mix(l.bg, l.picture ? 0.4 : 0)); s.setProperty("--ly-glass", mix(l.bg, l.picture ? 0.55 : 0.25));
    s.setProperty("--ly-bar", mix(l.bg, 0.8)); s.setProperty("--ly-line", mix(l.text, 0.13)); s.setProperty("--ly-accent", l.accent);
    if (document.body) refresh();
  }
  // Start with the default look right away so Roblox's own colors never flash first.
  use({ on: true, seeThrough: true, effects: true, dark: true, picture: true, bg: "#0b0b0c", text: "#f4f4f4", accent: "#ffffff" });
  const ask = n => browser.runtime.sendMessage("look").then(l => l && use(l)).catch(() => n && setTimeout(ask, 400, n - 1));
  ask(8);
  browser.runtime.onMessage.addListener(l => { if (l?.bg) use(l); });

  // ---- cards and headings slide in the first time they come into view ----
  const row = new WeakMap(); // how many of its neighbours appeared at the same moment
  const seen = new IntersectionObserver(list => {
    const now = performance.now();
    for (const e of list) {
      if (!e.isIntersecting) continue;
      const el = e.target, p = el.closest("ul, .home-game-grid, .game-grid, section") || el.parentElement, r = row.get(p);
      const i = r && now - r.t < 120 ? ++r.i : (row.set(p, { t: now, i: 0 }), 0);
      if (r) r.t = now;
      seen.unobserve(el);
      if (calm.matches) continue;
      const kind = el.matches("h1, h2, h3") ? "data-ly-rise" : "data-ly-in";
      el.style.setProperty("--ly-i", Math.min(i, 12));
      el.setAttribute(kind, "");
      el.addEventListener("animationend", ev => ev.target === el && el.removeAttribute(kind));
    }
  }, { rootMargin: "60px" });

  function cardOf(t) {
    let c = t.closest?.(CARDS) || t.closest?.(LINKS);
    for (let up; (up = c?.parentElement?.closest(CARDS)); ) c = up; // the outermost one
    return c && !c.closest(SKIP) && (c.matches(CARDS) || c.querySelector("img")) ? c : null;
  }
  function refresh() {
    if (!look?.on) return;
    if (look.effects) {
      const found = new Set();
      for (const el of document.querySelectorAll(`${CARDS}, ${LINKS}`)) {
        if (el.hasAttribute("data-ly-card")) continue;
        const c = cardOf(el);
        if (c && !c.hasAttribute("data-ly-card") && !c.parentElement.closest("[data-ly-card]")) found.add(c);
      }
      for (const c of found) { c.setAttribute("data-ly-card", c.matches("[class*='friend'], .avatar-card-container, a[href*='/users/']") ? "face" : ""); seen.observe(c); }
      for (const h of document.querySelectorAll("#container-main :is(h1, h2, h3):not([data-ly-h])")) { h.setAttribute("data-ly-h", ""); if (!h.closest("[data-ly-card]")) seen.observe(h); }
    }
    if (look.seeThrough) clear();
  }
  // Roblox renames things often, so big solid panels are found by looking, not only by name.
  function clear() {
    const W = innerWidth, H = innerHeight, main = document.querySelector("#container-main") || document.body;
    const visit = (el, deep) => {
      for (const c of el.children) {
        if (c.matches(`script, style, img, video, canvas, iframe, ${CARDS}, ${SKIP}`)) continue;
        const r = c.getBoundingClientRect(), size = (r.width * r.height) / (W * H);
        if (size && size < 0.12) continue;
        if (!c.hasAttribute("data-ly-clear") && !c.hasAttribute("data-ly-glass") && size) {
          const m = getComputedStyle(c).backgroundColor.match(/[\d.]+/g);
          if (m && (m[3] ?? 1) > 0.9 && Math.max(m[0], m[1], m[2]) - Math.min(m[0], m[1], m[2]) < 14 && +m[0] < 70) c.setAttribute(size > 0.55 ? "data-ly-clear" : "data-ly-glass", "");
        }
        if (deep) visit(c, deep - 1);
      }
    };
    visit(main, 9);
  }
  let queued = false;
  const later = () => { if (!queued) { queued = true; setTimeout(() => { queued = false; refresh(); }, 150); } };

  // ---- cards lean toward the mouse, like the ones on lying.info ----
  let card = null, frame = 0;
  const state = new Map();
  function step() {
    frame = 0;
    for (const [el, s] of state) {
      const k = 0.16, on = el === card;
      for (const p of ["rx", "ry", "mx", "my", "lx", "ly"]) s[p] += ((on ? s.to[p] : p === "mx" || p === "my" ? s[p] : 0) - s[p]) * k;
      s.g += ((on ? 1 : 0) - s.g) * k;
      if (!on && s.g < 0.01) { state.delete(el); el.removeAttribute("data-ly-tilt"); for (const p of ["rx", "ry", "mx", "my", "lx", "ly", "g", "s"]) el.style.removeProperty("--ly-" + p); continue; }
      const st = el.style;
      st.setProperty("--ly-rx", s.rx.toFixed(2) + "deg"); st.setProperty("--ly-ry", s.ry.toFixed(2) + "deg");
      st.setProperty("--ly-mx", s.mx.toFixed(1) + "%"); st.setProperty("--ly-my", s.my.toFixed(1) + "%");
      st.setProperty("--ly-lx", s.lx.toFixed(1) + "px"); st.setProperty("--ly-ly", s.ly.toFixed(1) + "px");
      st.setProperty("--ly-g", s.g.toFixed(3)); st.setProperty("--ly-s", (1 + s.g * 0.035).toFixed(4));
    }
    if (state.size) frame = requestAnimationFrame(step);
  }
  addEventListener("pointermove", e => {
    const c = look?.on && look.effects && !calm.matches && e.pointerType === "mouse" ? cardOf(e.target)?.closest("[data-ly-card]") : null;
    if (c) {
      const box = state.get(c)?.box ?? c.getBoundingClientRect(); // measured before it leans
      const x = Math.max(0, Math.min(1, (e.clientX - box.left) / box.width)), y = Math.max(0, Math.min(1, (e.clientY - box.top) / box.height));
      if (!state.has(c)) { state.set(c, { rx: 0, ry: 0, mx: x * 100, my: y * 100, lx: 0, ly: 0, g: 0, box, to: {} }); c.setAttribute("data-ly-tilt", ""); }
      state.get(c).to = { rx: (0.5 - y) * 15, ry: (x - 0.5) * 17, mx: x * 100, my: y * 100, lx: (x - 0.5) * 34, ly: (y - 0.5) * 34 };
    }
    card = c;
    if (state.size && !frame) frame = requestAnimationFrame(step);
  }, { passive: true });
  const drop = () => { for (const s of state.values()) s.box = undefined; };
  addEventListener("scroll", drop, { passive: true, capture: true });
  document.addEventListener("pointerleave", () => { card = null; });

  // ---- scrollbar: a glowing drop that chases where you are ----
  function bar() {
    const el = document.createElement("ly-bar"), dot = document.createElement("i"), tail = document.createElement("b"), page = () => document.scrollingElement;
    el.append(tail, dot);
    root.append(el);
    let y = 0, v = 0, run = 0, hide = 0, grab = null;
    const sizes = () => { const s = page(), H = innerHeight, all = s.scrollHeight, h = Math.max(46, (H * H) / all); return { s, H, all, h, can: all > H + 4 }; };
    const move = () => {
      const { s, H, all, h, can } = sizes();
      root.toggleAttribute("ly-bar", can);
      const to = can ? (s.scrollTop / (all - H)) * (H - h) : 0;
      v = v * 0.72 + (to - y) * 0.13; y += v;
      dot.style.height = h + "px";
      dot.style.transform = `translateY(${y.toFixed(1)}px) scaleY(${(1 + Math.min(0.5, Math.abs(v) / 60)).toFixed(3)})`;
      tail.style.opacity = Math.min(0.8, Math.abs(v) / 14).toFixed(2);
      tail.style.transform = v > 0 ? `translateY(${y.toFixed(1)}px) scaleY(-${Math.min(1, v / 18).toFixed(2)})` : `translateY(${(y + h).toFixed(1)}px) scaleY(${Math.min(1, -v / 18).toFixed(2)})`;
      run = Math.abs(v) > 0.05 || Math.abs(to - y) > 0.3 ? requestAnimationFrame(move) : 0;
    };
    const wake = () => { if (!look?.effects) return; el.setAttribute("on", ""); clearTimeout(hide); hide = setTimeout(() => el.removeAttribute("on"), 1300); if (!run) run = requestAnimationFrame(move); };
    addEventListener("scroll", wake, { passive: true });
    addEventListener("resize", wake);
    new ResizeObserver(wake).observe(document.body);
    el.addEventListener("pointerdown", e => { const { s, H, all, h } = sizes(); e.preventDefault(); if (e.clientY < y || e.clientY > y + h) s.scrollTo({ top: ((e.clientY - h / 2) / (H - h)) * (all - H), behavior: "smooth" }); grab = { at: e.clientY, top: s.scrollTop }; el.setPointerCapture(e.pointerId); });
    el.addEventListener("pointermove", e => { if (!grab || !(e.buttons & 1)) return; const { H, all, h } = sizes(); if (Math.abs(e.clientY - grab.at) > 2) scrollTo({ top: grab.top + ((e.clientY - grab.at) / (H - h)) * (all - H), behavior: "instant" }); });
    el.addEventListener("pointerup", () => { grab = null; });
    wake();
  }

  addEventListener("DOMContentLoaded", () => {
    refresh();
    bar();
    new MutationObserver(later).observe(document.body, { childList: true, subtree: true });
    addEventListener("load", later);
  });
})();
