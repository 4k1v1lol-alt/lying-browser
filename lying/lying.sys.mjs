// Runs inside Firefox and gives it the Lying look, home page and tab sleeping.
const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  AboutNewTab: "resource:///modules/AboutNewTab.sys.mjs",
  AddonManager: "resource://gre/modules/AddonManager.sys.mjs",
  CustomizableUI: "moz-src:///browser/components/customizableui/CustomizableUI.sys.mjs",
  FileUtils: "resource://gre/modules/FileUtils.sys.mjs",
  NetUtil: "resource://gre/modules/NetUtil.sys.mjs",
  PlacesUtils: "resource://gre/modules/PlacesUtils.sys.mjs",
  LightweightThemeManager: "resource://gre/modules/LightweightThemeManager.sys.mjs",
  ShellService: "moz-src:///browser/components/shell/ShellService.sys.mjs",
  SearchService: "moz-src:///toolkit/components/search/SearchService.sys.mjs",
  setTimeout: "resource://gre/modules/Timer.sys.mjs",
  setInterval: "resource://gre/modules/Timer.sys.mjs",
});
const UPDATES = "https://raw.githubusercontent.com/4k1v1lol-alt/lying-browser/main/updates/";
const LATEST = "https://api.github.com/repos/4k1v1lol-alt/lying-browser/contents/updates/latest.json?ref=main";
const ENGINE = "https://product-details.mozilla.org/1.0/firefox_versions.json", DAY = 86400000;
const HOME = "chrome://lying/content/home.html", DEFAULT_THEME = "default-theme@mozilla.org", APP_ID = "Lying.Browser";

export const PRESETS = {
  Blossom: { bg: "#0b0b0c", text: "#f4f4f4", accent: "#ffffff", wall: "blossom", dim: 42 },
  Void: { bg: "#000000", text: "#e8e8e8", accent: "#ffffff", wall: "none", dim: 0 },
  Ash: { bg: "#e4e3e1", text: "#161616", accent: "#161616", wall: "none", dim: 0 },
  Sinner: { bg: "#2a1e09", text: "#f6ead2", accent: "#d9a441", wall: "none", dim: 0 },
  Blood: { bg: "#160506", text: "#f7e4e4", accent: "#e0303c", wall: "none", dim: 0 },
  Bruise: { bg: "#120e1d", text: "#ece6f7", accent: "#a689e8", wall: "none", dim: 0 },
  Frost: { bg: "#0b1620", text: "#e3eff7", accent: "#6cc3ee", wall: "none", dim: 0 },
};
export const FONTS = { Klee: "klee-one", Caveat: "caveat", Serif: "instrument-serif", Grotesk: "hanken-grotesk", Mono: "jetbrains-mono", Pixel: "silkscreen", Gothic: "pirata-one", System: "" };
export const DEFAULTS = {
  ...PRESETS.Blossom, wallFile: "", motion: true, everywhere: true, savePower: true, font: "Klee", titleFont: "Caveat", tabs: "pill", round: 12, center: true,
  title: "lying", clock: false, petals: false, showLinks: true, links: [{ name: "DuckDuckGo", url: "https://duckduckgo.com/" }, { name: "YouTube", url: "https://www.youtube.com/" }, { name: "Discord", url: "https://discord.com/app" }, { name: "lying.info", url: "https://www.lying.info/" }],
  css: "",
};
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => { const [x, y] = [rgb(a), rgb(b)]; return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(", ")})`; };
const alpha = (h, a) => `rgba(${rgb(h).join(", ")}, ${a})`;
const isDark = h => { const [r, g, b] = rgb(h); return 0.2125 * r + 0.7154 * g + 0.0721 * b < 128; };
const VIDEO = /\.(mp4|webm|m4v|mov|ogv)$/i;
const HEX = /^#[0-9a-f]{6}$/i;

export const Lying = {
  HOME, look: null, listeners: new Set(),

  // Accept only known settings with sane values: a pasted look may come from anyone.
  clean(raw) {
    const o = { ...DEFAULTS };
    for (const [k, v] of Object.entries(raw || {})) {
      if (["bg", "text", "accent"].includes(k)) { if (HEX.test(v)) o[k] = v; }
      else if (k === "font" || k === "titleFont") { if (Object.hasOwn(FONTS, v)) o[k] = v; }
      else if (k === "tabs") { if (["pill", "block", "line"].includes(v)) o[k] = v; }
      else if (k === "wall") { if (["none", "blossom", "file"].includes(v)) o[k] = v; }
      else if (k === "links") { if (Array.isArray(v)) o[k] = v.filter(l => /^https?:\/\//i.test(l?.url)).slice(0, 24).map(l => ({ name: String(l.name).slice(0, 40), url: String(l.url) })); }
      else if (k === "wallFile") { if (/^wallpaper-\d+\.[a-z0-9]+$/.test(v)) o[k] = v; }
      else if (k === "round" || k === "dim") { if (Number.isFinite(+v)) o[k] = Math.max(0, Math.min(k === "dim" ? 90 : 24, +v)); }
      else if (Object.hasOwn(DEFAULTS, k) && typeof v === typeof DEFAULTS[k]) o[k] = v;
    }
    return o;
  },
  read() { try { this.look = this.clean(JSON.parse(Services.prefs.getStringPref("lying.look", "{}"))); } catch { this.look = this.clean({}); } return this.look; },
  set(patch) { Services.prefs.setStringPref("lying.look", JSON.stringify(this.clean({ ...this.look, ...patch }))); },
  reset() { Services.prefs.clearUserPref("lying.look"); },

  wallUrl() {
    const l = this.look;
    if (l.wall === "blossom") return "chrome://lying/content/blossom.jpg";
    if (l.wall === "file" && l.wallFile && !VIDEO.test(l.wallFile)) return PathUtils.toFileURI(PathUtils.join(PathUtils.profileDir, l.wallFile));
    return "";
  },
  videoUrl() {
    const l = this.look;
    if (l.wall === "blossom" && l.motion) return "chrome://lying/content/blossom.webm";
    if (l.wall === "file" && VIDEO.test(l.wallFile)) return PathUtils.toFileURI(PathUtils.join(PathUtils.profileDir, l.wallFile));
    return "";
  },
  async useImage(path) {
    const ext = (path.match(/\.([a-z0-9]+)$/i)?.[1] || "png").toLowerCase();
    const name = `wallpaper-${Date.now()}.${ext}`, old = this.look.wallFile;
    await IOUtils.copy(path, PathUtils.join(PathUtils.profileDir, name));
    this.set({ wall: "file", wallFile: name });
    if (old) await IOUtils.remove(PathUtils.join(PathUtils.profileDir, old), { ignoreAbsent: true });
  },
  vars() {
    const l = this.look, still = this.wallUrl(), url = still || this.videoUrl(), dark = isDark(l.bg);
    return {
      "--ly-bg": l.bg, "--ly-text": l.text, "--ly-accent": l.accent, "--ly-on-accent": isDark(l.accent) ? "#ffffff" : "#0b0b0c",
      "--ly-soft": alpha(l.text, 0.68), "--ly-line": alpha(l.text, 0.16), "--ly-hover": alpha(l.text, 0.1), "--ly-on": alpha(l.text, 0.17),
      "--ly-panel": mix(l.bg, dark ? "#ffffff" : "#ffffff", dark ? 0.06 : 0.45), "--ly-glass": alpha(l.bg, url ? 0.55 : 0.0), "--ly-field": url ? alpha(l.bg, 0.5) : alpha(l.text, 0.08),
      "--ly-dim": alpha(l.bg, l.dim / 100),
      "--ly-wall": still ? `linear-gradient(${alpha(l.bg, l.dim / 100)}, ${alpha(l.bg, l.dim / 100)}), url("${still}")` : "none",
      "--ly-round": `${l.round}px`, "--ly-font": FONTS[l.font] ? `"Lying ${l.font}", system-ui` : "system-ui",
      "--ly-title-font": FONTS[l.titleFont] ? `"Lying ${l.titleFont}", system-ui` : "system-ui",
      "color-scheme": dark ? "dark" : "light",
    };
  },

  // ---- colors go through Firefox's own theme engine, so menus and panels match ----
  themed() { return Services.prefs.getStringPref("extensions.activeThemeID", DEFAULT_THEME) === DEFAULT_THEME; },
  applyTheme() {
    if (!this.themed()) return;
    const l = this.look, m = lazy.LightweightThemeManager, dark = isDark(l.bg), panel = this.vars()["--ly-panel"];
    const data = m.themeDataFrom({
      colors: {
        frame: l.bg, tab_background_text: l.text, toolbar: "rgba(0, 0, 0, 0)", toolbar_text: l.text, icons: l.text, icons_attention: l.accent,
        tab_selected: alpha(l.text, 0.17), tab_text: l.text, tab_line: "transparent", tab_loading: l.accent, tab_background_separator: "transparent",
        toolbar_field: this.vars()["--ly-field"], toolbar_field_text: l.text, toolbar_field_border: "transparent", toolbar_field_focus: panel, toolbar_field_text_focus: l.text, toolbar_field_border_focus: alpha(l.accent, 0.55),
        toolbar_top_separator: "transparent", toolbar_bottom_separator: "transparent", toolbar_vertical_separator: alpha(l.text, 0.16),
        button_background_hover: alpha(l.text, 0.1), button_background_active: alpha(l.text, 0.18),
        popup: panel, popup_text: l.text, popup_border: alpha(l.text, 0.16), popup_highlight: alpha(l.text, 0.14), popup_highlight_text: l.text,
        sidebar: l.bg, sidebar_text: l.text, sidebar_border: "transparent", sidebar_highlight: alpha(l.text, 0.16), sidebar_highlight_text: l.text,
        ntp_background: l.bg, ntp_text: l.text,
      },
      properties: { color_scheme: dark ? "dark" : "light", content_color_scheme: dark ? "dark" : "light" },
    }, null, undefined, Services.io.newURI("chrome://lying/content/"), "look@lying", "1", null);
    m.fallbackThemeData = data;
    Services.obs.notifyObservers({ wrappedJSObject: data }, "lightweight-theme-styling-update");
  },
  applyWindow(win) {
    const root = win.document.documentElement, l = this.look, on = this.themed();
    for (const [k, v] of Object.entries(this.vars())) if (k.startsWith("--")) root.style.setProperty(k, v);
    root.toggleAttribute("lying", on);
    root.setAttribute("ly-tabs", l.tabs);
    root.toggleAttribute("ly-center", l.center);
    root.toggleAttribute("ly-wall", on && !!(this.wallUrl() || this.videoUrl()));
    this.backdrop(win);
    const css = l.css ? "data:text/css;charset=utf-8," + encodeURIComponent(l.css) : "";
    if (win._lyCss !== css) {
      const u = win.windowUtils;
      if (win._lyCss) u.removeSheetUsingURIString(win._lyCss, u.USER_SHEET);
      if (css) u.loadSheetUsingURIString(css, u.USER_SHEET);
      win._lyCss = css;
    }
  },
  // ---- moving background: one video behind the whole window, paused whenever it can't be seen ----
  backdrop(win) {
    const url = this.themed() ? this.videoUrl() : "", doc = win.document;
    let back = doc.getElementById("lying-back");
    if (!url) return void back?.remove();
    if (!back) {
      back = doc.createElementNS("http://www.w3.org/1999/xhtml", "div");
      back.id = "lying-back";
      doc.body.prepend(back);
      if (!win._lyPlay) {
        win._lyPlay = () => this.play(win);
        win.gBrowser?.tabContainer.addEventListener("TabSelect", win._lyPlay);
        for (const e of ["activate", "deactivate", "sizemodechange", "occlusionstatechange", "MozDOMFullscreen:Entered", "MozDOMFullscreen:Exited"]) win.addEventListener(e, win._lyPlay);
      }
    }
    if (back.dataset.url !== url) {
      const v = doc.createElementNS("http://www.w3.org/1999/xhtml", "video");
      Object.assign(v, { muted: true, loop: true, preload: "auto", disableRemotePlayback: true, src: url });
      v.addEventListener("loadeddata", () => v.setAttribute("ready", ""), { once: true });
      back.replaceChildren(v);
      back.dataset.url = url;
    }
    this.play(win);
  },
  // ---- Roblox: the page is see-through so this same background shows; lying/roblox does the rest ----
  onRoblox(b) { return Services.prefs.getBoolPref("lying.roblox", true) && /^https:\/\/(www|web)\.roblox\.com(:\d+)?\//.test(b?.currentURI?.spec ?? ""); },
  robloxLook() {
    const l = this.look, P = Services.prefs;
    return { on: P.getBoolPref("lying.roblox", true), effects: P.getBoolPref("lying.robloxEffects", true), seeThrough: this.themed(), dark: isDark(l.bg), picture: !!(this.wallUrl() || this.videoUrl()), bg: l.bg, text: l.text, accent: l.accent };
  },
  seeThroughTab(b) {
    const on = this.onRoblox(b) && this.themed();
    if (on || b._lyClear) { b.toggleAttribute("transparent", on); b._lyClear = on; }
  },
  watchRoblox(win) {
    win.gBrowser.addTabsProgressListener({ onLocationChange: (b, progress) => { if (progress.isTopLevel) { this.seeThroughTab(b); this.play(win); } } });
  },
  async installRoblox() {
    const { version } = await (await fetch("resource://lying-roblox/manifest.json")).json();
    await lazy.AddonManager.maybeInstallBuiltinAddon("roblox@lying", version, "resource://lying-roblox/");
  },
  onBattery: false,
  async watchBattery(win) {
    const b = await win.navigator.getBattery?.();
    if (!b) return;
    const look = () => { this.onBattery = !b.charging; for (const w of this.windows()) this.play(w); };
    b.addEventListener("chargingchange", look);
    this.battery = b;
    look();
  },
  play(win) {
    const v = win.document.querySelector("#lying-back > video");
    if (!v) return;
    const l = this.look, saving = l.savePower && (this.onBattery || Services.focus.activeWindow === null); // on battery, or in another app
    const home = win.gBrowser?.selectedBrowser.currentURI?.spec.startsWith(HOME);
    const hidden = win.windowState === win.STATE_MINIMIZED || win.isFullyOccluded || win.document.documentElement.hasAttribute("inDOMFullscreen"); // a full-screen video covers it
    if (l.motion && (home || l.everywhere || this.onRoblox(win.gBrowser?.selectedBrowser)) && !hidden && !saving) v.play().catch(() => {});
    else v.pause();
  },

  *windows() { for (const w of Services.wm.getEnumerator("navigator:browser")) if (w.gBrowser && !w.closed) yield w; },
  apply() {
    this.read();
    this.applyTheme();
    for (const w of this.windows()) { this.applyWindow(w); for (const b of w.gBrowser.browsers) this.seeThroughTab(b); }
    for (const f of this.listeners) try { f(); } catch { this.listeners.delete(f); }
  },
  openCustomize(win) {
    const tab = win.gBrowser.tabs.find(t => t.linkedBrowser.currentURI?.spec.startsWith(HOME));
    if (tab) { win.gBrowser.selectedTab = tab; tab.linkedBrowser.contentWindow?.openDrawer?.(); }
    else win.openTrustedLinkIn(HOME + "#customize", "tab");
  },

  // ---- memory: tabs you haven't looked at for a while are put to sleep ----
  sleepTabs(now = Date.now()) {
    const mins = Services.prefs.getIntPref("lying.sleepMinutes", 30);
    let n = 0;
    if (!mins) return n;
    for (const win of this.windows()) {
      const idle = win.gBrowser.tabs.filter(t => t.linkedPanel && !t.selected && !t.multiselected && !t.pinned && !t.soundPlaying && !t.hasAttribute("sharing") && !t.pictureinpicture
        && !t.hasAttribute("busy") && now - t.lastAccessed > mins * 60000 && /^https?:/.test(t.linkedBrowser.currentURI.spec));
      for (const t of idle) win.gBrowser.prepareDiscardBrowser(t).then(() => win.gBrowser.discardBrowser(t)).catch(() => {});
      n += idle.length;
    }
    return n;
  },

  async onlyDuckDuckGo() {
    const s = lazy.SearchService;
    await s.init();
    const all = await s.getEngines(), ddg = all.find(e => /duckduckgo/i.test(e.name));
    if (!ddg) return;
    ddg.hidden = false;
    const why = s.CHANGE_REASON?.UNKNOWN;
    if (s.defaultEngine !== ddg) await s.setDefault(ddg, why);
    if (s.defaultPrivateEngine !== ddg) await s.setDefaultPrivate(ddg, why);
    for (const e of all) if (e !== ddg) e.hidden = true;
  },

  // ---- updates ----
  version: "", update: null, updateState: "",
  say(state) { this.updateState = state; for (const f of this.listeners) try { f(); } catch { this.listeners.delete(f); } },
  async get(name) {
    const r = await fetch(Services.prefs.getStringPref("lying.updateUrl", UPDATES) + name, { cache: "no-store", credentials: "omit" });
    if (!r.ok) throw new Error(`${name}: ${r.status}`);
    return r;
  },
  // The plain file link can be 5 minutes behind after a release; GitHub's API is about 1.
  async latest() {
    try {
      const r = await fetch(Services.prefs.getStringPref("lying.latestUrl", LATEST), { headers: { accept: "application/vnd.github.raw+json" }, cache: "no-store", credentials: "omit" });
      const u = r.ok && (await r.json());
      if (u?.version) return u;
    } catch (e) { console.warn("Lying update check", e); }
    return (await this.get("latest.json")).json();
  },
  async checkUpdate() {
    if (this.updating) return;
    this.say("Checking...");
    try {
      this.version ||= (await (await fetch("chrome://lying/content/version.txt")).text()).trim();
      const u = await this.latest();
      if (!/^\d+(\.\d+){1,3}$/.test(u.version) || !/^[0-9a-f]{64}$/.test(u.sha256)) throw new Error("bad update info");
      this.update = Services.vc.compare(u.version, this.version) > 0 ? { version: u.version, sha256: u.sha256, notes: String(u.notes || "").slice(0, 500) } : null;
      this.say(this.update ? "" : "You have the newest version.");
    } catch (e) { console.warn("Lying update check", e); this.say("Couldn't check for updates."); }
  },
  // ---- Firefox underneath updates itself; speak up if that ever stops ----
  engine: { mine: Services.appinfo.version, latest: "", behind: false },
  async checkEngine(now = Date.now()) {
    try {
      const r = await fetch(Services.prefs.getStringPref("lying.engineUrl", ENGINE), { cache: "no-store", credentials: "omit" });
      const latest = (await r.json()).LATEST_FIREFOX_VERSION;
      if (!/^\d+(\.\d+){1,3}$/.test(latest)) throw new Error("bad version");
      this.engine.latest = latest;
      if (Services.vc.compare(latest, this.engine.mine) <= 0) { Services.prefs.clearUserPref("lying.engineBehindSince"); this.engine.behind = false; }
      else {
        let since = Services.prefs.getIntPref("lying.engineBehindSince", 0);
        if (!since) Services.prefs.setIntPref("lying.engineBehindSince", since = Math.floor(now / 1000));
        this.engine.behind = now - since * 1000 > 3 * DAY; // give the automatic update a few days first
      }
    } catch (e) { console.warn("Lying engine check", e); }
    this.say(this.updateState);
  },
  // ---- speed: encrypted website lookups through whichever service answers fastest from here ----
  dns: { name: "", ms: 0 },
  async pickDns() {
    const all = JSON.parse(Services.prefs.getStringPref("lying.dnsServices", "null")) ?? { Cloudflare: "https://mozilla.cloudflare-dns.com/dns-query", Quad9: "https://dns.quad9.net/dns-query" };
    const ask = async uri => { // looks up example.com
      const t = ChromeUtils.now();
      const r = await Promise.race([fetch(uri + "?dns=AAABAAABAAAAAAAAB2V4YW1wbGUDY29tAAABAAE", { headers: { accept: "application/dns-message" }, cache: "no-store", credentials: "omit" }), new Promise((_, no) => lazy.setTimeout(() => no(new Error("too slow")), 2000))]);
      if (!r.ok) throw new Error(String(r.status));
      await r.arrayBuffer();
      return ChromeUtils.now() - t;
    };
    const tried = [];
    for (const [name, uri] of Object.entries(all)) {
      try {
        await ask(uri); // the first one includes connecting, so it doesn't count
        const ms = [await ask(uri), await ask(uri), await ask(uri)].sort((a, b) => a - b)[1];
        tried.push({ name, uri, ms: Math.round(ms) });
      } catch (e) { console.warn("Lying lookup", name, e); }
    }
    const best = tried.sort((a, b) => a.ms - b.ms)[0], d = Services.prefs.getDefaultBranch("");
    // Defaults only: anything chosen in Settings still wins. With no usable service, use the PC's own.
    if (best && best.ms <= 300) { d.setStringPref("network.trr.uri", best.uri); d.setIntPref("network.trr.mode", 2); this.dns = best; }
    else { d.setIntPref("network.trr.mode", 5); this.dns = { name: "", ms: best?.ms ?? 0 }; }
    this.say(this.updateState);
  },
  // Timings of the last pages, kept in memory and without their names, to find out what is slow
  times: [],
  watched: new WeakSet(),
  watchSpeed(win) {
    if (this.watched.has(win)) return;
    this.watched.add(win);
    this.watchRoblox(win);
    const start = new WeakMap(), STOP = Ci.nsIWebProgressListener.STATE_STOP, START = Ci.nsIWebProgressListener.STATE_START, NET = Ci.nsIWebProgressListener.STATE_IS_NETWORK;
    win.gBrowser.addTabsProgressListener({ onStateChange: (b, progress, request, flags) => {
      if (!progress.isTopLevel || !(flags & NET)) return;
      if (flags & START) return void start.set(b, { t: ChromeUtils.now(), prev: this.lastDoc });
      const s = start.get(b);
      if (!(flags & STOP) || !s || !/^https?:/.test(b.currentURI?.spec)) return;
      start.delete(b);
      const doc = this.lastDoc !== s.prev ? this.lastDoc : null;
      this.times.push({ ...doc, finished: Math.round(ChromeUtils.now() - s.t) });
      if (this.times.length > 15) this.times.shift();
    } });
  },
  lastDoc: null,
  timeDocument(channel) {
    try {
      const c = channel.QueryInterface(Ci.nsIHttpChannel);
      if (!c.isMainDocumentChannel) return;
      const t = channel.QueryInterface(Ci.nsITimedChannel), ms = (a, b) => a && b ? Math.round((b - a) / 1000) : 0;
      this.lastDoc = { waiting: ms(t.asyncOpenTime, t.domainLookupStartTime || t.connectStartTime || t.requestStartTime), lookup: ms(t.domainLookupStartTime, t.domainLookupEndTime), connect: ms(t.connectStartTime, t.connectEndTime), answer: ms(t.requestStartTime, t.responseStartTime) };
    } catch {}
  },
  // Notices when the whole browser stood still, for the speed report. Kept across restarts.
  freezes() { try { return JSON.parse(Services.prefs.getStringPref("lying.freezes", "[]")); } catch { return []; } },
  watchFreezes() {
    let last = Date.now();
    lazy.setInterval(() => {
      const now = Date.now(), stood = now - last - 1000;
      last = now;
      if (stood < 1500 || stood > 600000) return; // much longer means the PC was asleep
      const w = Services.wm.getMostRecentWindow("navigator:browser");
      Services.prefs.setStringPref("lying.freezes", JSON.stringify([...this.freezes(), { at: now, ms: stood, tabs: w?.gBrowser?.tabs.length ?? 0, video: !!w?.document.querySelector("#lying-back > video:not([paused])") && !w.document.querySelector("#lying-back > video").paused }].slice(-10)));
    }, 1000);
  },
  speedReport() {
    const f = this.times.map((t, i) => `${i + 1}. waiting ${t.waiting ?? "?"}, lookup ${t.lookup ?? "?"}, connect ${t.connect ?? "?"}, answer ${t.answer ?? "?"}, finished ${t.finished} ms`);
    return [`Lying ${this.version}, Firefox ${this.engine.mine}, ${Services.appinfo.OS}, lookups: ${this.dns.name || "this PC"} ${this.dns.ms} ms`, ...(f.length ? f : ["No pages opened yet."]), ...this.freezes().map(z => `Froze for ${(z.ms / 1000).toFixed(1)} s on ${new Date(z.at).toLocaleString()}, ${z.tabs} tabs, background ${z.video ? "moving" : "still"}`)].join("\n");
  },
  // Harder to recognize: sites get the same made-up details from everyone who uses this Firefox feature
  blendIn(on) {
    if (on) { Services.prefs.setBoolPref("privacy.resistFingerprinting", true); Services.prefs.setBoolPref("webgl.disabled", true); Services.prefs.setIntPref("network.http.referer.XOriginPolicy", 1); }
    else for (const p of ["privacy.resistFingerprinting", "webgl.disabled", "network.http.referer.XOriginPolicy"]) Services.prefs.clearUserPref(p);
  },
  async installUpdate(win) {
    const u = this.update;
    if (!u || this.updating) return;
    this.updating = true;
    this.say("Downloading...");
    try {
      const bytes = new Uint8Array(await (await this.get(`Lying-${u.version}.zip`)).arrayBuffer());
      const h = Cc["@mozilla.org/security/hash;1"].createInstance(Ci.nsICryptoHash);
      h.init(Ci.nsICryptoHash.SHA256);
      h.update(bytes, bytes.length);
      const got = Array.from(h.finish(false), c => c.charCodeAt(0).toString(16).padStart(2, "0")).join("");
      if (got !== u.sha256) throw new Error("The download was damaged.");
      await this.unpackUpdate(bytes);
      Services.prefs.setBoolPref("browser.sessionstore.resume_session_once", true); // same tabs after the restart
      Services.appinfo.invalidateCachesOnRestart();
      this.updating = false;
      this.say("Restarting...");
      Services.startup.quit(Ci.nsIAppStartup.eAttemptQuit | Ci.nsIAppStartup.eRestart);
    } catch (e) { console.error("Lying update", e); this.updating = false; this.say("The update didn't download. Try again later."); }
  },
  // Puts the new files next to the old ones in firefox/lying-new. mozilla.cfg swaps the folders at the
  // next start, before anything has them open. Only Lying's own files can ever be written.
  async unpackUpdate(bytes) {
    const base = Services.dirsvc.get("GreD", Ci.nsIFile).path, fresh = PathUtils.join(base, "lying-new"), tmp = PathUtils.join(PathUtils.profileDir, "lying-update.zip");
    const CONFIG = ["firefox/mozilla.cfg", "firefox/distribution/policies.json", "firefox/defaults/pref/lying-prefs.js"];
    const zip = Cc["@mozilla.org/libjar/zip-reader;1"].createInstance(Ci.nsIZipReader), file = p => new lazy.FileUtils.File(p);
    await IOUtils.remove(fresh, { recursive: true, ignoreAbsent: true });
    await IOUtils.write(tmp, bytes);
    try {
      zip.open(file(tmp));
      const names = [...zip.findEntries(null)].filter(n => !n.endsWith("/"));
      for (const n of names) if (!CONFIG.includes(n) && !(/^firefox\/lying\/[\w@.\/-]+$/.test(n) && !n.split("/").some(s => !s || /^\.+$/.test(s)))) throw new Error("Unexpected file in the update: " + n);
      for (const n of [...CONFIG, "firefox/lying/lying.sys.mjs", "firefox/lying/version.txt", "firefox/lying/chrome.manifest"]) if (!names.includes(n)) throw new Error("The update is missing " + n);
      const place = async (n, path) => { await IOUtils.makeDirectory(PathUtils.parent(path)); zip.extract(n, file(path)); };
      for (const n of names) if (n.startsWith("firefox/lying/")) await place(n, PathUtils.join(fresh, ...n.split("/").slice(2)));
      for (const n of CONFIG) await place(n, PathUtils.join(base, ...n.split("/").slice(1)) + ".new");
      for (const n of CONFIG) { const to = PathUtils.join(base, ...n.split("/").slice(1)); await IOUtils.move(to + ".new", to); }
      await IOUtils.writeUTF8(PathUtils.join(fresh, "ready"), ""); // last, so a half-finished update is never used
    } finally { try { zip.close(); } catch {} await IOUtils.remove(tmp, { ignoreAbsent: true }); }
  },
  // ---- default browser: Windows' page for Lying, not Firefox's button, which would skip our data folder ----
  makeDefault() {
    this.registerBrowser();
    const p = Cc["@mozilla.org/process/util;1"].createInstance(Ci.nsIProcess), exe = Services.dirsvc.get("WinD", Ci.nsIFile);
    exe.append("explorer.exe");
    p.init(exe);
    p.runw(false, ["ms-settings:defaultapps?registeredAppUser=Lying"], 1); // Windows only lets the person choose
  },
  paths() {
    const exe = Services.dirsvc.get("XREExeF", Ci.nsIFile), icon = Services.dirsvc.get("GreD", Ci.nsIFile);
    for (const s of ["lying", "brand", "lying.ico"]) icon.append(s);
    return { exe, icon, data: PathUtils.profileDir };
  },
  // Lists Lying as a browser for this Windows user. Only touches Lying's own entries.
  registerBrowser() {
    if (Services.appinfo.OS !== "WINNT") return;
    const { exe, icon, data } = this.paths(), start = `"${exe.path}" -profile "${data}"`, ico = icon.path + ",0", ID = "LyingHTML", C = "Software\\Clients\\StartMenuInternet\\Lying", K = "Software\\Classes\\" + ID;
    const files = Object.fromEntries([".htm", ".html", ".shtml", ".xht", ".xhtml", ".svg", ".webp", ".avif", ".pdf"].map(e => [e, ID])), app = { ApplicationName: "Lying", ApplicationDescription: "A private web browser", ApplicationIcon: ico };
    for (const [path, values] of Object.entries({
      [K]: { "": "Lying", FriendlyTypeName: "Lying", "URL Protocol": "" }, [K + "\\Application"]: { ...app, ApplicationCompany: "Lying", AppUserModelId: APP_ID }, [K + "\\DefaultIcon"]: { "": ico }, [K + "\\shell\\open\\command"]: { "": start + ' -url "%1"' },
      [C]: { "": "Lying" }, [C + "\\DefaultIcon"]: { "": ico }, [C + "\\shell\\open\\command"]: { "": start }, [C + "\\Capabilities"]: app, [C + "\\Capabilities\\Startmenu"]: { StartMenuInternet: "Lying" },
      [C + "\\Capabilities\\URLAssociations"]: { http: ID, https: ID }, [C + "\\Capabilities\\FileAssociations"]: files, "Software\\RegisteredApplications": { Lying: C + "\\Capabilities" },
    })) {
      const k = Cc["@mozilla.org/windows-registry-key;1"].createInstance(Ci.nsIWindowsRegKey);
      k.create(k.ROOT_KEY_CURRENT_USER, path, k.ACCESS_READ | k.ACCESS_WRITE);
      try { for (const [n, v] of Object.entries(values)) if (!k.hasValue(n) || k.readStringValue(n) !== v) k.writeStringValue(n, v); } finally { k.close(); }
    }
  },
  isDefault() {
    if (Services.appinfo.OS !== "WINNT") return false;
    const read = path => {
      const k = Cc["@mozilla.org/windows-registry-key;1"].createInstance(Ci.nsIWindowsRegKey);
      try { k.open(k.ROOT_KEY_CURRENT_USER, "Software\\Microsoft\\Windows\\Shell\\Associations\\UrlAssociations\\https\\" + path, k.ACCESS_READ); return k.readStringValue("ProgId"); } catch { return ""; } finally { k.close(); }
    };
    return (read("UserChoiceLatest\\ProgId") || read("UserChoice")) === "LyingHTML";
  },
  takeOverDefaultButton() {
    if (Services.appinfo.OS !== "WINNT") return;
    const s = lazy.ShellService;
    s.setDefaultBrowser = s.setAsDefault = async () => this.makeDefault();
    s.isDefaultBrowser = () => this.isDefault();
    s.isDefaultBrowserAsync = async () => this.isDefault();
  },
  // Bookmarks saved in "Bookmarks Menu" don't show on the bar by themselves, so give them a button there.
  async bookmarksBar() {
    if (Services.prefs.getBoolPref("lying.barSetUp", false)) return; // once, so you can still move or remove it
    Services.prefs.setStringPref("browser.toolbars.bookmarks.visibility", "always");
    Services.prefs.setBoolPref("browser.toolbars.bookmarks.showOtherBookmarks", true);
    const menu = await lazy.PlacesUtils.promiseBookmarksTree(lazy.PlacesUtils.bookmarks.menuGuid);
    if (menu?.children?.length && !lazy.CustomizableUI.getPlacementOfWidget("bookmarks-menu-button")) lazy.CustomizableUI.addWidgetToArea("bookmarks-menu-button", lazy.CustomizableUI.AREA_BOOKMARKS, 0);
    Services.prefs.setBoolPref("lying.barSetUp", true);
  },
  async afterImport() {
    if (!Services.prefs.getBoolPref("lying.justImported", false)) return;
    Services.prefs.clearUserPref("lying.justImported");
    Services.prefs.clearUserPref("lying.barSetUp");
    await (await lazy.AddonManager.getAddonByID(DEFAULT_THEME))?.enable(); // keep the Lying look
  },

  // Own icon and own taskbar button on Windows. Runs before a window is shown, and without waiting
  // for anything, or Firefox's icon would flash first.
  icon: null,
  brandWindow(win) {
    if (Services.appinfo.OS !== "WINNT") return;
    try {
      Cc["@mozilla.org/windows-taskbar;1"].getService(Ci.nsIWinTaskbar).setGroupIdForWindow(win, APP_ID);
      this.icon ||= this.readIcon();
      Cc["@mozilla.org/windows-ui-utils;1"].getService(Ci.nsIWindowsUIUtils).setWindowIcon(win, this.icon, this.icon);
    } catch (e) { console.error("Lying icon", e); }
  },
  readIcon() {
    const s = lazy.NetUtil.newChannel({ uri: "chrome://lying-brand/content/256.png", loadUsingSystemPrincipal: true }).open();
    const b = Cc["@mozilla.org/binaryinputstream;1"].createInstance(Ci.nsIBinaryInputStream);
    b.setInputStream(s);
    const data = new ArrayBuffer(s.available());
    b.readArrayBuffer(data.byteLength, data);
    b.close();
    return Cc["@mozilla.org/image/tools;1"].getService(Ci.imgITools).decodeImageFromArrayBuffer(data, "image/png");
  },
  // A Start menu entry with the same id as our windows: Windows takes the name, the icon and what to
  // open for a pinned button from it. Made again if the Lying folder moves.
  async startMenu() {
    if (Services.appinfo.OS !== "WINNT") return;
    const { exe, icon, data } = this.paths(), mark = exe.path + "|" + data + "|2", same = Services.prefs.getStringPref("lying.shortcut", "") === mark;
    for (const [key, where] of [["Progs", "Programs"], ["Desk", "Desktop"]]) {
      const link = Services.dirsvc.get(key, Ci.nsIFile);
      link.append("Lying.lnk");
      if (same && (link.exists() || where === "Desktop")) continue; // a deleted desktop icon stays deleted
      if (link.exists()) link.remove(false);
      await Cc["@mozilla.org/browser/shell-service;1"].getService(Ci.nsIWindowsShellService).createShortcut(exe, ["-profile", data], "Lying", icon, 0, APP_ID, where, "Lying.lnk");
    }
    Services.prefs.setStringPref("lying.shortcut", mark);
  },
  // Lying.exe used to start and update the browser. Antivirus programs took it for a password stealer.
  async removeOldLauncher() {
    const top = PathUtils.parent(Services.dirsvc.get("GreD", Ci.nsIFile).path), data = PathUtils.profileDir;
    for (const p of [PathUtils.join(top, "Lying.exe"), PathUtils.join(data, "update-work"), PathUtils.join(data, "update"), PathUtils.join(data, "import.lock"), PathUtils.join(data, "lying-version")]) await IOUtils.remove(p, { recursive: true, ignoreAbsent: true }).catch(e => console.warn("Lying cleanup", e));
  },

  start() {
    this.read();
    try { L10nRegistry.getInstance().registerSources([new L10nFileSource("lying", "app", ["en-US"], "chrome://lying/content/l10n/{locale}/")]); } catch (e) { console.error("Lying brand", e); }
    const sheets = Cc["@mozilla.org/content/style-sheet-service;1"].getService(Ci.nsIStyleSheetService);
    sheets.loadAndRegisterSheet(Services.io.newURI("chrome://lying/content/pages.css"), sheets.USER_SHEET);
    const again = () => lazy.setTimeout(() => this.apply(), 0);
    Services.prefs.addObserver("lying.look", () => this.apply());
    Services.prefs.addObserver("extensions.activeThemeID", again);
    for (const p of ["lying.roblox", "lying.robloxEffects"]) Services.prefs.addObserver(p, again);
    this._obs = (subject, topic) => {
      if (topic === "domwindowopened") {
        subject.addEventListener("load", () => { if (/^chrome:/.test(subject.location.href)) this.brandWindow(subject); }, { once: true });
      } else if (topic === "browser-window-before-show") {
        const u = subject.windowUtils;
        u.loadSheetUsingURIString("chrome://lying/content/chrome.css", u.USER_SHEET);
        this.brandWindow(subject);
        this.applyWindow(subject);
      } else if (topic === "final-ui-startup") {
        lazy.AboutNewTab.newTabURL = HOME;
        try { this.takeOverDefaultButton(); } catch (e) { console.error("Lying default", e); }
        try {
          lazy.CustomizableUI.createWidget({ id: "lying-customize", label: "Customize Lying", tooltiptext: "Customize Lying", defaultArea: lazy.CustomizableUI.AREA_NAVBAR, onCommand: e => this.openCustomize(e.target.ownerGlobal) });
        } catch (e) { console.error("Lying button", e); }
      } else if (topic === "sessionstore-windows-restored") {
        if (lazy.CustomizableUI.getPlacementOfWidget("import-button")) lazy.CustomizableUI.removeWidgetFromArea("import-button");
        if (!Services.prefs.getBoolPref("lying.setUp", false)) { // once, so you can still add it back
          lazy.CustomizableUI.removeWidgetFromArea("firefox-view-button");
          Services.prefs.setBoolPref("lying.setUp", true);
        }
        this.apply();
        this.afterImport().catch(e => console.error("Lying import", e)).then(() => this.bookmarksBar()).catch(e => console.error("Lying bookmarks", e));
        this.watchFreezes();
        this.installRoblox().catch(e => console.error("Lying Roblox", e));
        try { this.registerBrowser(); } catch (e) { console.error("Lying default", e); }
        this.removeOldLauncher();
        this.startMenu().catch(e => console.error("Lying shortcut", e));
        this.onlyDuckDuckGo().catch(e => console.error("Lying search", e));
        lazy.AddonManager.addAddonListener({ onEnabled: a => a.type === "theme" && again() });
        lazy.setInterval(() => this.sleepTabs(), 60000);
        lazy.setTimeout(() => this.checkUpdate(), 5000);
        lazy.setInterval(() => this.checkUpdate(), 6 * 3600000);
        lazy.setTimeout(() => this.checkEngine(), 8000);
        lazy.setTimeout(() => this.pickDns().catch(e => console.error("Lying lookup", e)), 3000);
        lazy.setInterval(() => this.pickDns().catch(() => {}), DAY / 4);
        Services.obs.addObserver({ observe: c => this.timeDocument(c) }, "http-on-stop-request");
        for (const w of this.windows()) this.watchSpeed(w);
        Services.obs.addObserver({ observe: w => this.watchSpeed(w) }, "browser-delayed-startup-finished");
        lazy.setInterval(() => this.checkEngine(), DAY / 2);
        for (const w of this.windows()) { this.watchBattery(w).catch(e => console.error("Lying battery", e)); break; }
      }
    };
    Services.ww.registerNotification({ observe: this._obs });
    for (const t of ["browser-window-before-show", "final-ui-startup", "sessionstore-windows-restored"]) Services.obs.addObserver(this._obs, t);
  },
};
