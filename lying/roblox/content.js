"use strict";
(() => {
  if (window.top !== window) return;
  const root = document.documentElement, calm = matchMedia("(prefers-reduced-motion: reduce)");
  const CARDS = ".game-card-container, .wide-game-tile-container, .featured-game-container, .featured-grid-item-container, .grid-item-container, .item-card-container, .avatar-card-container, .game-tile-container, [class*='friends-carousel-tile']";
  const LINKS = ":is(a[href*='/games/'], a[href*='/catalog/'], a[href*='/bundles/'], a[href*='/users/'], a[href*='/communities/'])";
  const SKIP = "#header, .rbx-left-col, .left-nav, [data-ly-side], #navigation, .modal, [role='dialog'], .chat-container, #chat-container";
  let look = null;

  // ---- colors and switches ----
  const mix = (hex, a) => `rgb(${[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).join(" ")} / ${a})`;
  function use(l) {
    look = l;
    const flag = (k, on) => root.toggleAttribute(k, !!on);
    flag("ly-bg", l.on && l.seeThrough); flag("ly-dark", l.dark); flag("ly-fx", l.on && l.effects);
    const s = root.style;
    s.setProperty("--ly-veil", mix(l.bg, l.picture ? 0.42 : 0)); s.setProperty("--ly-glass", mix(l.bg, l.picture ? 0.55 : 0.25));
    s.setProperty("--ly-bar", mix(l.bg, 0.8)); s.setProperty("--ly-line", mix(l.text, 0.13)); s.setProperty("--ly-accent", l.accent);
    const bright = [1, 3, 5].reduce((n, i, k) => n + parseInt(l.accent.slice(i, i + 2), 16) * [0.3, 0.59, 0.11][k], 0) > 140;
    s.setProperty("--ly-on", bright ? "#0b0b0c" : "#fff"); s.setProperty("--ly-flip", bright ? 0 : 1);
    if (document.body) refresh();
  }
  // Start with the default look right away so Roblox's own colors never flash first.
  use({ on: true, seeThrough: true, effects: true, dark: true, picture: true, bg: "#0b0b0c", text: "#f4f4f4", accent: "#ffffff" });
  const ask = n => browser.runtime.sendMessage("look").then(l => l && use(l)).catch(() => n && setTimeout(ask, 400, n - 1));
  ask(8);
  browser.runtime.onMessage.addListener(l => { if (l?.bg) use(l); });

  // ---- cards and headings slide in the first time they come into view ----
  let down = false; // scrolled away from the top
  const moved = new WeakSet(), row = new WeakMap(); // how many of its neighbours appeared at the same moment
  const seen = new IntersectionObserver(list => {
    const now = performance.now();
    for (const e of list) {
      if (!e.isIntersecting) continue;
      const el = e.target, p = el.closest("ul, .home-game-grid, .game-grid, section") || el.parentElement, r = row.get(p);
      const i = r && now - r.t < 120 ? ++r.i : (row.set(p, { t: now, i: 0 }), 0);
      if (r) r.t = now;
      seen.unobserve(el);
      if (calm.matches) continue;
      if (down) { // further down the page, a whole row moves as one: far less work while scrolling
        let line = p;
        while (line.offsetWidth > innerWidth && line.parentElement) line = line.parentElement;
        if (moved.has(line) || el.matches("h1, h2, h3")) continue;
        moved.add(line);
        line.style.setProperty("--ly-i", 0);
        line.setAttribute("data-ly-in", "");
        line.addEventListener("animationend", ev => ev.target === line && line.removeAttribute("data-ly-in"));
        continue;
      }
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
  function scan(scope) {
    if (!look.effects) return;
    const found = new Set(), some = scope.matches?.(`${CARDS}, ${LINKS}`) ? [scope] : [];
    for (const el of [...some, ...scope.querySelectorAll(`${CARDS}, ${LINKS}`)]) {
      if (el.hasAttribute("data-ly-card")) continue;
      const c = cardOf(el);
      if (c && !c.hasAttribute("data-ly-card") && !c.parentElement.closest("[data-ly-card]")) found.add(c);
    }
    for (const c of found) { c.setAttribute("data-ly-card", c.matches("[class*='friend'], .avatar-card-container, a[href*='/users/']") ? "face" : ""); seen.observe(c); }
    for (const h of scope.querySelectorAll(":is(h1, h2, h3):not([data-ly-h])")) if (h.closest("#container-main")) { h.setAttribute("data-ly-h", ""); if (!h.closest("[data-ly-card]")) seen.observe(h); }
  }
  function refresh() {
    if (!look?.on) return;
    scan(document.body);
    if (look.seeThrough) { clear(); frameOf(); }
    if (look.effects) blues();
  }
  const rgb = el => { const m = getComputedStyle(el).backgroundColor.match(/[\d.]+/g)?.map(Number); return m && { r: m[0], g: m[1], b: m[2], a: m[3] ?? 1 }; };
  // The menu and the bar on top, found by where they are on the screen: whatever sits there and is solid dark goes.
  function frameOf() {
    const main = document.querySelector("#container-main"), W = innerWidth, H = innerHeight, marks = [];
    if (!main || [...document.querySelectorAll("[role='dialog'], .modal.in, dialog[open]")].some(d => { const b = d.getBoundingClientRect(); return b.width * b.height > W * H * 0.08 && d.checkVisibility({ visibilityProperty: true, opacityProperty: true }); })) return;
    const edge = main.getBoundingClientRect().left + parseFloat(getComputedStyle(main).paddingLeft);
    for (const [x, y] of [[12, H * 0.35], [12, H * 0.9], [W * 0.45, 5]]) for (const el of document.elementsFromPoint(x, y)) {
      if (el === root || el === document.body || main.contains(el) || el.contains(main) || el.matches("img, video, canvas, ly-bar")) continue;
      const b = el.getBoundingClientRect(), side = y > 5 && b.left < 13 && b.width > 120 && b.width < W * 0.4 && b.height > H * 0.5, top = y === 5 && b.width > W * 0.7 && b.height < 130;
      if (!side && !top) continue;
      const c = rgb(el), solid = c && c.a > 0.5 && Math.max(c.r, c.g, c.b) < 70;
      marks.push([el, side, solid && (side && b.right > edge + 10 ? "data-ly-over" : "data-ly-clear")]);
    }
    for (const [el, side, a] of marks) { if (side) el.setAttribute("data-ly-side", ""); if (a) el.setAttribute(a, ""); }
    const menu = marks.find(m => m[1])?.[0];
    if (!menu) return;
    const here = location.pathname.replace(/^\/[a-z]{2}(?=\/)/, "").replace(/\/$/, "");
    const links = [...menu.querySelectorAll("a[href]")].map(a => [a, a.getBoundingClientRect()]);
    for (const [a, b] of links) {
      a.toggleAttribute("data-ly-here", b.height > 20 && b.height < 60 && a.pathname.replace(/^\/[a-z]{2}(?=\/)/, "").replace(/\/$/, "") === here);
      if (b.width > 120 && b.height > 90 && a.querySelector("img")) a.setAttribute("data-ly-gone", "");
    }
  }
  // Blue buttons and number badges
  function blues() {
    const list = [...document.querySelectorAll("button, a[class*='btn'], a[class*='bg-'], [class*='badge' i], [class*='notification' i], [data-ly-side] a span, [data-ly-side] a div")].filter(e => !e.hasAttribute("data-ly-blue") && !e.closest("[data-ly-card]")).slice(0, 400);
    for (const e of list.filter(e => { const c = rgb(e); return c && c.a > 0.8 && c.b > 170 && c.b - c.r > 80 && c.b - c.g > 40; })) e.setAttribute("data-ly-blue", "");
  }
  // Roblox renames things often, so big solid panels are found by looking, not only by name.
  // Reads everything first and changes it after, so the browser lays the page out only once.
  function clear() {
    const W = innerWidth, H = innerHeight, main = document.querySelector("#container-main") || document.body, marks = [];
    const visit = (el, deep) => {
      for (const c of el.children) {
        if (c.matches(`script, style, img, video, canvas, iframe, ul, ${CARDS}, ${SKIP}`)) continue;
        const b = c.getBoundingClientRect(), size = (b.width * b.height) / (W * H);
        if (size && size < 0.12) continue;
        if (size && !c.hasAttribute("data-ly-clear") && !c.hasAttribute("data-ly-glass")) {
          const m = getComputedStyle(c).backgroundColor.match(/[\d.]+/g);
          if (m && (m[3] ?? 1) > 0.9 && Math.max(m[0], m[1], m[2]) - Math.min(m[0], m[1], m[2]) < 14 && +m[0] < 70) marks.push([c, size > 0.55 ? "data-ly-clear" : "data-ly-glass"]);
        }
        if (deep) visit(c, deep - 1);
      }
    };
    visit(main, 9);
    for (const [c, a] of marks) c.setAttribute(a, "");
  }
  let fresh = [], queued = false, cleared = 0, framed = 0;
  const later = list => {
    for (const m of list) for (const n of m.addedNodes) if (n.nodeType === 1 && n.localName !== "ly-bar") fresh.push(n);
    if (queued || !fresh.length) return;
    queued = true;
    requestIdleCallback(() => {
      queued = false;
      const now = fresh.filter(n => n.isConnected);
      fresh = [];
      if (!look?.on || !now.length) return;
      if (now.length > 60) scan(document.body); else for (const n of now) scan(n);
      if (performance.now() - framed > 900 && now.some(n => n.childElementCount)) { framed = performance.now(); if (look.seeThrough) frameOf(); if (look.effects) blues(); }
      // big panels only matter when something big arrived
      if (look.seeThrough && performance.now() - cleared > 700 && now.some(n => n.childElementCount && n.closest("#container-main") && !n.closest("ul"))) { cleared = performance.now(); clear(); }
    }, { timeout: 400 });
  };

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
    let y = 0, v = 0, run = 0, hide = 0, grab = null, size = { H: 1, all: 1, h: 46, can: false }, top = 0, shown = false;
    const sizes = () => ({ s: page(), ...size });
    const measure = () => {
      const H = innerHeight, all = page().scrollHeight, h = Math.round(Math.max(46, (H * H) / all));
      if (h !== size.h || !dot.style.height) dot.style.height = h + "px";
      size = { H, all, h, can: all > H + 4 };
      root.toggleAttribute("ly-bar", size.can);
    };
    const move = () => {
      const { H, all, h, can } = size, to = can ? (top / (all - H)) * (H - h) : 0;
      v = v * 0.72 + (to - y) * 0.13; y += v;
      const fast = Math.abs(v);
      dot.style.transform = `translateY(${y.toFixed(1)}px)`;
      if (fast > 1.5 || shown) { shown = fast > 1.5; tail.style.opacity = shown ? Math.min(0.8, fast / 14).toFixed(2) : 0; if (shown) tail.style.transform = v > 0 ? `translateY(${y.toFixed(1)}px) scaleY(-${Math.min(1, v / 18).toFixed(2)})` : `translateY(${(y + h).toFixed(1)}px) scaleY(${Math.min(1, -v / 18).toFixed(2)})`; }
      run = fast > 0.05 || Math.abs(to - y) > 0.3 ? requestAnimationFrame(move) : 0;
    };
    const wake = () => {
      top = scrollY;
      if (top > 8 !== down) { down = top > 8; root.toggleAttribute("ly-scrolled", down); }
      if (!look?.effects) return;
      if (!hide) el.setAttribute("on", "");
      clearTimeout(hide); hide = setTimeout(() => { hide = 0; el.removeAttribute("on"); }, 1300);
      if (!run) run = requestAnimationFrame(move);
    };
    addEventListener("scroll", wake, { passive: true });
    new ResizeObserver(() => { measure(); wake(); }).observe(document.body);
    addEventListener("resize", measure);
    el.addEventListener("pointerdown", e => { const { s, H, all, h } = sizes(); e.preventDefault(); if (e.clientY < y || e.clientY > y + h) s.scrollTo({ top: ((e.clientY - h / 2) / (H - h)) * (all - H), behavior: "smooth" }); grab = { at: e.clientY, top: s.scrollTop }; el.setPointerCapture(e.pointerId); });
    el.addEventListener("pointermove", e => { if (!grab || !(e.buttons & 1)) return; const { H, all, h } = sizes(); if (Math.abs(e.clientY - grab.at) > 2) scrollTo({ top: grab.top + ((e.clientY - grab.at) / (H - h)) * (all - H), behavior: "instant" }); });
    el.addEventListener("pointerup", () => { grab = null; });
    measure(); wake();
  }

  addEventListener("DOMContentLoaded", () => {
    refresh();
    bar();
    new MutationObserver(later).observe(document.body, { childList: true, subtree: true });
    for (const ms of [800, 2500, 6000]) setTimeout(refresh, ms);
  });
})();
