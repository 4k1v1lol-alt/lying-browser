// The password screen. It covers every Lying window and swallows all input until the password is typed.
// It keeps people out of the open browser. It does not encrypt the files on disk.
const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, { setInterval: "resource://gre/modules/Timer.sys.mjs", setTimeout: "resource://gre/modules/Timer.sys.mjs" });
const P = Services.prefs, HTML = "http://www.w3.org/1999/xhtml", ROUNDS = 400000;
const hex = b => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, "0")).join("");
const browsers = () => [...Services.wm.getEnumerator("navigator:browser")].filter(w => !w.closed);

export const Lock = {
  locked: false, last: Date.now(), after: null,
  saved() { try { return JSON.parse(P.getStringPref("lying.lock.hash", "null")); } catch { return { broken: true }; } }, // unreadable = stay locked
  get on() { return !!this.saved(); },
  get minutes() { return Math.max(1, P.getIntPref("lying.lock.minutes", 10)); },

  async derive(pw, salt, rounds) {
    const s = browsers()[0].crypto.subtle, key = await s.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveBits"]);
    return hex(await s.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: Uint8Array.from(salt.match(/../g), h => parseInt(h, 16)), iterations: rounds }, key, 256));
  },
  async set(pw) {
    const salt = hex(browsers()[0].crypto.getRandomValues(new Uint8Array(16)));
    P.setStringPref("lying.lock.hash", JSON.stringify({ salt, rounds: ROUNDS, hash: await this.derive(pw, salt, ROUNDS) }));
    this.used(); this.remember(); P.savePrefFile(null);
  },
  clear() { P.clearUserPref("lying.lock.hash"); P.clearUserPref("lying.lock.wrong"); P.savePrefFile(null); },
  waitLeft() { const [n, at] = P.getStringPref("lying.lock.wrong", "0,0").split(",").map(Number); return n < 5 ? 0 : Math.max(0, at + Math.min(600, 30 * 2 ** (n - 5)) - Math.floor(Date.now() / 1000)); },
  async check(pw) {
    const s = this.saved();
    if (!s?.hash || this.waitLeft()) return false;
    const right = (await this.derive(pw, s.salt, s.rounds)) === s.hash;
    if (right) P.clearUserPref("lying.lock.wrong");
    else P.setStringPref("lying.lock.wrong", `${Number(P.getStringPref("lying.lock.wrong", "0,0").split(",")[0]) + 1},${Math.floor(Date.now() / 1000)}`);
    return right;
  },

  // ---- when to lock ----
  used() { this.last = Date.now(); },
  boot() { return Math.round((Date.now() - Services.telemetry.msSystemNow()) / 1000); }, // when the PC started
  // Windows "Fast Startup" doesn't count a shutdown as one, but it does empty this key at every sign-in
  signIn(mark) {
    if (Services.appinfo.OS !== "WINNT") return true;
    const k = Cc["@mozilla.org/windows-registry-key;1"].createInstance(Ci.nsIWindowsRegKey);
    try {
      k.open(k.ROOT_KEY_CURRENT_USER, "Volatile Environment", mark ? k.ACCESS_WRITE : k.ACCESS_READ);
      if (mark) k.writeStringValue("LYING_OPENED", "1");
      return mark || k.hasValue("LYING_OPENED");
    } catch { return false; } finally { k.close(); }
  },
  remember() { P.setStringPref("lying.lock.last", `${Math.floor(this.last / 1000)},${this.boot()}`); },
  // Asked again unless Lying was used in the last few minutes since the PC was started
  needed() {
    const [last, boot] = P.getStringPref("lying.lock.last", "0,0").split(",").map(Number), now = Date.now() / 1000;
    return this.on && !(this.signIn() && now >= last && now - last < this.minutes * 60 && Math.abs(boot - this.boot()) < 120);
  },
  // Anything full screen (a movie, F11) never locks, and neither does a video with sound in a window you can see.
  // It doesn't matter whether Lying is the active window: people chat or use another screen while they watch.
  watching() {
    return browsers().some(w => {
      if (w.windowState === w.STATE_MINIMIZED) return false;
      if (w.fullScreen || w.document.documentElement.hasAttribute("inDOMFullscreen")) return true;
      return !w.isFullyOccluded && !!w.gBrowser?.selectedTab.soundPlaying;
    });
  },
  tick() {
    if (!this.on || this.locked) return;
    if (this.watching()) this.used();
    if (Date.now() - this.last > this.minutes * 60000) this.lock(); else this.remember();
  },
  start() {
    this.locked = this.needed();
    this.last = Date.now();
    if (!this.locked) this.signIn(true);
    lazy.setInterval(() => this.tick(), 10000);
    Services.obs.addObserver({ observe: () => this.on && !this.locked && this.remember() }, "quit-application-granted");
  },

  // ---- the screen ----
  lock() {
    if (!this.on || this.locked) return;
    this.locked = true;
    P.setStringPref("lying.lock.last", "0,0"); // closing and opening Lying doesn't get around it
    P.savePrefFile(null);
    for (const w of [...Services.wm.getEnumerator(null)]) if (!w.gBrowser && w.location.href !== "chrome://extensions/content/dummy.xhtml") w.close(); // bookmarks library, developer tools...
    for (const w of browsers()) this.cover(w);
  },
  guard(win) { // once per window
    const root = win.windowRoot, box = () => win.document.getElementById("ly-lock-pw");
    const input = e => {
      if (!this.locked) return void (e.isTrusted && this.used());
      if (e.type.startsWith("mouse") && e.target.closest?.("#ly-lock, .titlebar-buttonbox-container")) return;
      if (e.type.startsWith("key") && e.target === box()) {
        const c = e.ctrlKey || e.metaKey;
        if (!e.altKey && !/^F\d+$/.test(e.key) && (!c || /^[acvxz]$/i.test(e.key) || /^(Backspace|Delete|Arrow.*)$/.test(e.key))) return;
      }
      e.preventDefault(); e.stopImmediatePropagation();
      if (e.type === "keydown") box()?.focus();
    };
    for (const t of ["keydown", "keypress", "keyup", "mousedown", "mouseup", "wheel", "contextmenu", "dragover", "drop"]) root.addEventListener(t, input, true);
    root.addEventListener("mousemove", e => !this.locked && e.isTrusted && this.used(), true);
    win.addEventListener("activate", () => (this.tick(), this.locked && box()?.focus()));
    win.addEventListener("focusin", e => this.locked && e.target !== box() && !e.target.closest?.("#ly-lock") && box()?.focus(), true);
  },
  cover(win) {
    const d = win.document, el = (t, p = {}, ...k) => { const e = Object.assign(d.createElementNS(HTML, t), p); e.append(...k); return e; };
    d.documentElement.setAttribute("ly-locked", "");
    for (const p of d.querySelectorAll("panel, menupopup")) if (p.state === "open" || p.state === "showing") p.hidePopup();
    if (d.fullscreenElement) d.exitFullscreen();
    d.getElementById("ly-lock")?.remove();
    const pw = el("input", { id: "ly-lock-pw", type: "password", placeholder: "Password", autocomplete: "off" }), msg = el("p", { id: "ly-lock-msg" }), go = el("button", { type: "submit", textContent: "Unlock" });
    pw.setAttribute("aria-label", "Password"); msg.setAttribute("role", "alert");
    const form = el("form", {}, el("h1", { textContent: "lying" }), el("div", {}, pw, go), msg);
    const wait = () => { const n = this.waitLeft(); pw.disabled = go.disabled = n > 0; if (n) { msg.textContent = `Too many tries. Wait ${n >= 60 ? `${Math.ceil(n / 60)} min` : `${n} s`}.`; lazy.setTimeout(() => !win.closed && form.isConnected && wait(), 1000); } else if (/^Too many/.test(msg.textContent)) { msg.textContent = ""; pw.focus(); } };
    form.addEventListener("submit", async e => {
      e.preventDefault();
      if (!pw.value || go.disabled) return;
      go.disabled = true; msg.textContent = "";
      const ok = await this.check(pw.value).catch(x => (console.error("Lying lock", x), false));
      go.disabled = false; pw.value = "";
      if (ok) return this.unlock();
      msg.textContent = "Wrong password."; form.classList.remove("no"); void form.offsetWidth; form.classList.add("no"); pw.focus(); wait();
    });
    d.body.append(el("div", { id: "ly-lock" }, form));
    wait();
    lazy.setTimeout(() => !win.closed && pw.focus(), 50);
  },
  unlock() {
    this.locked = false; this.used(); this.remember(); this.signIn(true);
    for (const w of browsers()) {
      w.document.documentElement.removeAttribute("ly-locked");
      const c = w.document.getElementById("ly-lock");
      c?.classList.add("bye"); lazy.setTimeout(() => c?.remove(), 450);
      w.gBrowser?.selectedBrowser.focus();
    }
    this.after?.(); this.after = null;
  },
};
