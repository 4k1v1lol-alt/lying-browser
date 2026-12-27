"use strict";
// Streamer Mode inside websites: paints over emails, phone numbers, card numbers, street and IP addresses and the
// owner's own words, without changing the page. Runs only while Streamer Mode is on.
(() => {
  if (window.__lyHide) return;
  window.__lyHide = true;
  const RULES = [
    /[\w.+%-]+@[\w-]+(?:\.[\w-]+)+/g,
    /(?<![\w.$€£/-])(?:\+?\d{1,3}[ .-]?)?(?:\(\d{3}\)|\d{3})[ .-]?\d{3}[ .-]\d{4}(?!\w)/g,
    /(?<![\d-])(?:\d{4}[ -]?){3}\d{3,4}(?![\d-])/g,
    /(?<![\w.])(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)(?![\w.])/g,
    /\b\d{1,5}\s+(?:[NSEW]\.?\s+)?(?:[A-Z][a-z]+\s+){1,3}(?:Street|St|Avenue|Ave|Road|Rd|Drive|Dr|Lane|Ln|Court|Ct|Boulevard|Blvd|Place|Pl|Circle|Cir|Terrace|Parkway|Pkwy)\b\.?/g,
  ];
  const NAME = "ly-private", found = new Map(), roots = new Set();
  const highlight = new window.Highlight();
  let own = null;
  const drop = n => { const old = found.get(n); if (old) { for (const r of old) highlight.delete(r); found.delete(n); } };
  function text(n) {
    drop(n);
    const s = n.data;
    if (s.length < 2 || s.length > 200000) return;
    const list = [];
    for (const re of own ? [...RULES, own] : RULES) {
      re.lastIndex = 0;
      for (let m; (m = re.exec(s)); ) { const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length); list.push(r); highlight.add(r); }
    }
    if (list.length) found.set(n, list);
  }
  const field = i => i.toggleAttribute("data-ly-private", RULES.some(r => ((r.lastIndex = 0), r.test(i.value))) || (own ? ((own.lastIndex = 0), own.test(i.value)) : false));
  function walk(n) {
    if (n.nodeType === 3) return text(n);
    if (n.nodeType !== 1 && n.nodeType !== 11) return;
    const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, { acceptNode: x => (x.nodeType === 1 && /^(script|style|noscript)$/i.test(x.localName) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
    for (let x = n; x; x = w.nextNode()) {
      if (x.nodeType === 3) { text(x); continue; }
      if (x.localName === "input" || x.localName === "textarea") field(x);
      const s = x.openOrClosedShadowRoot;
      if (s && !roots.has(s)) { roots.add(s); see.observe(s, LOOK); walk(s); }
    }
  }
  const LOOK = { childList: true, characterData: true, subtree: true };
  // Runs before the browser paints, so new text is covered before it is ever seen
  const see = new MutationObserver(list => {
    for (const m of list) {
      if (m.type === "characterData") { text(m.target); continue; }
      for (const n of m.addedNodes) walk(n);
      if (found.size) for (const n of m.removedNodes) if (n.nodeType === 3) drop(n);
    }
    if (found.size > 400) for (const n of found.keys()) if (!n.isConnected) drop(n);
  });
  const typed = e => /^(input|textarea)$/.test(e.composedTarget?.localName ?? e.target.localName) && field(e.target);
  const use = s => {
    if (!s.on) { see.disconnect(); removeEventListener("input", typed, true); window.CSS.highlights.delete(NAME); found.clear(); window.__lyHide = false; return; }
    own = s.words.length ? new RegExp(s.words.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), "gi") : null;
    if (document.documentElement) walk(document.documentElement);
    for (const r of roots) walk(r);
  };
  window.CSS.highlights.set(NAME, highlight);
  see.observe(document, LOOK);
  if (document.documentElement) walk(document.documentElement);
  addEventListener("input", typed, true);
  addEventListener("pageshow", () => browser.runtime.sendMessage("stream").then(s => s && use(s)).catch(() => {}));
  browser.runtime.onMessage.addListener(m => { if (m?.stream) use(m.stream); });
  browser.runtime.sendMessage("stream").then(s => s && use(s)).catch(() => {});
})();
