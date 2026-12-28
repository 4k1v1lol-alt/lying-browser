// Streamer Mode: hides personal things while the screen is shared. Three parts:
// 1. chrome.css hides tab names, bookmarks, addresses, suggestions and menus through the "ly-hide" attribute
// 2. hide-pages.css + roblox/hide.js cover emails, phone numbers, your own words... inside websites
// 3. "Invisible" asks Windows to leave Lying's windows out of every capture
const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, { setTimeout: "resource://gre/modules/Timer.sys.mjs", ctypes: "resource://gre/modules/ctypes.sys.mjs" });
const P = Services.prefs, SHEET = "chrome://lying/content/hide-pages.css";
// Turned off meanwhile, put back exactly as they were after
const QUIET = ["browser.urlbar.autoFill", "signon.autofillForms"];
const windows = () => [...Services.wm.getEnumerator("navigator:browser")].filter(w => !w.closed);

export const Stream = {
  ready: false, listeners: new Set(), broken: "",
  get on() { return P.getBoolPref("lying.stream", false); },
  get words() { return P.getStringPref("lying.stream.words", "").split(",").map(w => w.trim()).filter(w => w.length > 1); },
  get invisible() { return P.getBoolPref("lying.invisible", false); },
  state() { return { on: this.on, words: this.words }; },

  start() {
    this.sheet();
    P.addObserver("lying.stream", () => this.change());
    P.addObserver("lying.stream.words", () => this.tell());
    P.addObserver("lying.invisible", () => this.capture());
  },
  toggle() { P.setBoolPref("lying.stream", !this.on); },
  tell() { for (const f of this.listeners) try { f(); } catch { this.listeners.delete(f); } },
  sheet() {
    const s = Cc["@mozilla.org/content/style-sheet-service;1"].getService(Ci.nsIStyleSheetService), u = Services.io.newURI(SHEET), has = s.sheetRegistered(u, s.USER_SHEET);
    if (this.on && !has) s.loadAndRegisterSheet(u, s.USER_SHEET); else if (!this.on && has) s.unregisterSheet(u, s.USER_SHEET);
  },
  change() {
    const saved = P.getStringPref("lying.stream.saved", "");
    if (this.on && !saved) {
      P.setStringPref("lying.stream.saved", JSON.stringify(QUIET.map(n => [n, P.prefHasUserValue(n) ? P.getBoolPref(n) : null])));
      for (const n of QUIET) P.setBoolPref(n, false);
    } else if (!this.on && saved) {
      try { for (const [n, v] of JSON.parse(saved)) if (QUIET.includes(n)) v === null ? P.clearUserPref(n) : P.setBoolPref(n, v); } catch (e) { console.error("Lying stream", e); }
      P.clearUserPref("lying.stream.saved");
    }
    this.sheet();
    this.ready = false;
    for (const w of windows()) { const a = w.document.activeElement; if (a && a === w.gBrowser?.selectedBrowser) w._lyFocus = a; this.apply(w); }
    this.tell();
    const turn = (this._turn = (this._turn ?? 0) + 1);
    lazy.setTimeout(() => this._turn === turn && this.pagesReady(), 4000); // never leave the browser unusable
  },
  // Websites stay hidden until the part that covers things inside them says it is running
  pagesReady() {
    this.ready = true;
    for (const w of windows()) {
      this.apply(w);
      const b = w._lyFocus; w._lyFocus = null; // hiding the page took the keyboard away from it
      if (b?.isConnected && b === w.gBrowser.selectedBrowser && [null, w.document.body, w.document.documentElement].includes(w.document.activeElement)) { w.document.documentElement.getBoundingClientRect(); b.focus(); }
    }
  },
  apply(win) {
    const root = win.document.documentElement, b = win.gBrowser;
    if (this.on) root.setAttribute("ly-hide", this.ready ? "" : "wait"); else root.removeAttribute("ly-hide");
    const button = win.document.getElementById("lying-stream");
    if (button) { button.toggleAttribute("checked", this.on); button.setAttribute("tooltiptext", this.on ? "Streamer Mode is on (F8)" : "Streamer Mode: hide personal info (F8)"); }
    if (!b) return;
    if (!win._lyTitle && b.getWindowTitleForBrowser) { // the taskbar, Alt+Tab and Discord's window list show this
      win._lyTitle = b.getWindowTitleForBrowser;
      b.getWindowTitleForBrowser = (...a) => (this.on ? "Lying" : win._lyTitle.apply(b, a));
    }
    b.updateTitlebar?.();
  },
  watch(win) {
    this.apply(win);
    win.addEventListener("keydown", e => { if (e.key === "F8" && !e.ctrlKey && !e.altKey && !e.shiftKey && e.isTrusted) { e.preventDefault(); e.stopPropagation(); if (!e.repeat) this.toggle(); } }, true);
    this.watchPopups(win);
    if (Services.appinfo.OS !== "WINNT") return;
    win.addEventListener("popupshown", () => this.invisible && this.capture(), true);
    if (this.invisible) lazy.setTimeout(() => this.capture(), 0);
  },

  // Windows 10 (2004) and newer can leave a window out of screenshots and screen shares. Menus are windows too.
  // Calls each(set, get, main, box) for every visible window of ours; main = it is a browser window, not a popup.
  eachWindow(each) {
    const { ctypes } = lazy;
    let user, kernel;
    try {
      user = ctypes.open("user32.dll"); kernel = ctypes.open("kernel32.dll");
      const W = ctypes.winapi_abi, ptr = ctypes.voidptr_t, u32 = ctypes.uint32_t;
      const next = user.declare("FindWindowExW", W, ptr, ptr, ptr, ptr, ptr), owner = user.declare("GetWindowThreadProcessId", W, u32, ptr, u32.ptr), visible = user.declare("IsWindowVisible", W, ctypes.int, ptr);
      const set = user.declare("SetWindowDisplayAffinity", W, ctypes.int, ptr, u32), get = user.declare("GetWindowDisplayAffinity", W, ctypes.int, ptr, u32.ptr), Rect = new ctypes.StructType("RECT", [{ left: ctypes.int32_t }, { top: ctypes.int32_t }, { right: ctypes.int32_t }, { bottom: ctypes.int32_t }]), rect = user.declare("GetWindowRect", W, ctypes.int, ptr, Rect.ptr), style = user.declare("GetWindowLongW", W, ctypes.int32_t, ptr, ctypes.int), me = kernel.declare("GetCurrentProcessId", W, u32)();
      const number = h => ctypes.cast(h, ctypes.uintptr_t).value.toString();
      const mains = new Set([...Services.wm.getEnumerator(null)].map(w => { try { return BigInt(w.docShell.treeOwner.QueryInterface(Ci.nsIInterfaceRequestor).getInterface(Ci.nsIBaseWindow).nativeHandle).toString(); } catch { return ""; } }));
      const none = ptr(0), pid = u32(0);
      for (let h = next(none, none, none, none), i = 0; !h.isNull() && i < 5000; h = next(none, h, none, none), i++) {
        owner(h, pid.address());
        if (pid.value !== me || !visible(h)) continue;
        const r = Rect(); rect(h, r.address());
        each(v => { const ok = !!set(h, v); if (!ok) this.error = ctypes.winLastError; return ok; }, () => { const v = u32(0); return get(h, v.address()) ? v.value : -1; }, mains.has(number(h)), { width: r.right - r.left, height: r.bottom - r.top, layered: !!(style(h, -20) & 0x80000) });
      }
    } finally { user?.close(); kernel?.close(); }
  },
  capture() {
    if (Services.appinfo.OS !== "WINNT") return 0;
    const want = this.invisible ? 0x11 : 0;
    let done = 0, failed = 0;
    try {
      this.eachWindow(set => { if (set(want) || (want && set(1))) done++; else failed++; }); // 1 = older Windows: shows up as a black box instead
      this.broken = failed && !done ? "Your Windows didn't allow this." : "";
    } catch (e) { console.error("Lying capture", e); this.broken = "This doesn't work on your Windows."; }
    return done;
  },

  // ---- always on: only you can see saved logins and what you typed before ----
  // The popup stays blank (chrome.css) until Windows confirms that it is left out of captures.
  // If Windows can't do that, it shows shortened to "3•••••3": enough for the owner to pick from, nothing for anyone watching.
  popups: "", detail: "", // "" not tried yet, "yes", "no"
  protectPopups(popup) {
    const all = [];
    this.error = 0;
    try { this.eachWindow((set, get, main, box) => { if (!main) all.push({ box, safe: (set(0x11) || set(1)) && get() > 0 }); }); } catch (e) { console.error("Lying popups", e); this.error = String(e).slice(0, 80); }
    // Other small windows (tooltips, the keyboard's) don't matter, so look for the one with the popup's size
    const s = popup?.getOuterScreenRect?.(), k = popup?.ownerDocument.defaultView.devicePixelRatio ?? 1, near = (a, b) => Math.abs(a - b * k) <= 6 || Math.abs(a - b) <= 6;
    const mine = s ? all.filter(w => w.box && near(w.box.width, s.width) && near(w.box.height, s.height)) : [], judge = mine.length ? mine : all;
    this.popups = judge.length && judge.every(w => w.safe) ? "yes" : "no";
    this.detail = `${this.popups}, ${all.length} windows, ${mine.length} matching, layered ${judge.map(w => +!!w.box?.layered).join("") || "-"}, error ${this.error}, Windows build ${Services.sysinfo.getProperty("build", "?")}`;
    return this.popups === "yes";
  },
  short: s => (s.length > 3 ? `${s[0]}•••••${s.at(-1)}` : `${s[0] ?? ""}•••`),
  mask(popup) {
    const seen = new WeakSet(), look = new popup.ownerDocument.defaultView.MutationObserver(() => all());
    const all = () => {
      for (const row of popup.querySelectorAll("richlistitem > *")) {
        const root = row.shadowRoot; // the list items draw their text in here
        if (!root) continue;
        if (!seen.has(root)) { seen.add(root); look.observe(root, { childList: true, subtree: true, characterData: true }); }
        for (const l of root.querySelectorAll(".label, .description")) { const m = this.short(l.textContent.trim()); if (l.getAttribute("ly-mask") !== m) l.setAttribute("ly-mask", m); }
      }
    };
    look.observe(popup, { childList: true, subtree: true });
    all();
    popup._lyUnmask = () => { look.disconnect(); popup._lyUnmask = null; for (const row of popup.querySelectorAll("richlistitem > *")) for (const l of row.shadowRoot?.querySelectorAll("[ly-mask]") ?? []) l.removeAttribute("ly-mask"); };
    popup.setAttribute("ly-masked", "");
  },
  watchPopups(win) {
    const doc = win.document, windows = Services.appinfo.OS === "WINNT" || this.pretend;
    if (!windows) return;
    doc.documentElement.setAttribute("ly-win", "");
    const personal = p => p.id === "PopupAutoComplete" || (p.id === "notification-popup" && !!p.querySelector("#password-notification:not([hidden])"));
    const forget = p => { p.removeAttribute("ly-safe"); p.removeAttribute("ly-masked"); p._lyUnmask?.(); };
    win.addEventListener("popupshowing", e => personal(e.target) && forget(e.target), true);
    win.addEventListener("popupshown", async e => {
      const p = e.target;
      if (!personal(p)) return;
      for (const wait of [0, 40, 120]) { // the window can need a moment before Windows accepts it
        if (wait) await new Promise(r => lazy.setTimeout(r, wait));
        if (p.state === "closed" || p.state === "hiding") return; // still "showing" the first time
        try { if (this.protectPopups(p)) return p.setAttribute("ly-safe", ""); } catch (x) { console.error("Lying popups", x); this.popups = "no"; this.detail = String(x).slice(0, 120); }
      }
      if (p.id === "PopupAutoComplete") this.mask(p); // the "save password?" question keeps the login blanked out
    }, true);
    win.addEventListener("popuphidden", e => personal(e.target) && forget(e.target), true);
  },
};
