// Runs inside Firefox and gives it the Lying look, home page and tab sleeping.
import { Lock } from "chrome://lying/content/lock.sys.mjs";
import { Pins } from "chrome://lying/content/pins.sys.mjs";
import { Stream } from "chrome://lying/content/stream.sys.mjs";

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
  Blossom: { bg: "#0b0b0c", text: "#f4f4f4", accent: "#ffffff", wall: "blossom", dim: 24 },
  Void: { bg: "#000000", text: "#e8e8e8", accent: "#ffffff", wall: "none", dim: 0 },
  Ash: { bg: "#e4e3e1", text: "#161616", accent: "#161616", wall: "none", dim: 0 },
  Sinner: { bg: "#2a1e09", text: "#f6ead2", accent: "#d9a441", wall: "none", dim: 0 },
  Blood: { bg: "#160506", text: "#f7e4e4", accent: "#e0303c", wall: "none", dim: 0 },
  Bruise: { bg: "#120e1d", text: "#ece6f7", accent: "#a689e8", wall: "none", dim: 0 },
  Frost: { bg: "#0b1620", text: "#e3eff7", accent: "#6cc3ee", wall: "none", dim: 0 },
};
export const FONTS = { Klee: "klee-one", Caveat: "caveat", Serif: "instrument-serif", Grotesk: "hanken-grotesk", Mono: "jetbrains-mono", Pixel: "silkscreen", Gothic: "pirata-one", System: "" };
export const DEFAULTS = {
  ...PRESETS.Blossom, wallFile: "", motion: true, everywhere: true, savePower: true, font: "Klee", titleFont: "Caveat", tabs: "pill", round: 12, corners: 16, center: true,
  title: "lying", intro: true, clock: false, petals: false, showLinks: true, links: [{ name: "DuckDuckGo", url: "https://duckduckgo.com/" }, { name: "YouTube", url: "https://www.youtube.com/" }, { name: "Discord", url: "https://discord.com/app" }, { name: "lying.info", url: "https://www.lying.info/" }],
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
      else if (k === "round" || k === "dim" || k === "corners") { if (Number.isFinite(+v)) o[k] = Math.max(0, Math.min(k === "dim" ? 90 : 24, +v)); }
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
    if (l.wall === "blossom" && l.motion) { const f = Services.dirsvc.get("GreD", Ci.nsIFile); f.append("lying"); f.append("blossom.webm"); return PathUtils.toFileURI(f.path); }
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
      "--ly-round": `${l.round}px`, "--ly-corner": `${l.corners}px`, "--ly-font": FONTS[l.font] ? `"Lying ${l.font}", system-ui` : "system-ui",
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
    if (!win._lyShade) { win._lyShade = true; win.gBrowser?.tabContainer.addEventListener("TabSelect", () => root.toggleAttribute("ly-shade", this.themed() && this.onRoblox(win.gBrowser.selectedBrowser))); }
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
  // ---- rounded window: four small dark pieces on top of everything, so any website is rounded too ----
  // Windows 11 rounds a window by itself unless it is maximized.
  corners(win) {
    const doc = win.document, box = doc.createElementNS("http://www.w3.org/1999/xhtml", "div");
    box.id = "lying-corners";
    for (let i = 0; i < 4; i++) box.append(doc.createElementNS("http://www.w3.org/1999/xhtml", "i"));
    doc.body.append(box);
    if (Services.appinfo.OS === "WINNT" && Number(Services.sysinfo.getProperty("build", "0")) >= 22000) doc.documentElement.setAttribute("ly-own-corners", "");
  },

  // ---- opening animation: once, when the browser starts on the home page ----
  introAt: 0,
  prepareIntro(win) {
    if (this.introAt) return;
    this.introAt = Date.now();
    const asked = win.arguments?.[0], P = Services.prefs;
    // not when it opens a link, brings tabs back after a restart, or starts on some other page
    if (!this.look.intro || !this.themed() || (typeof asked === "string" && asked !== HOME) || P.getBoolPref("browser.sessionstore.resume_session_once", false) || P.getIntPref("browser.startup.page", 1) !== 1 || P.getStringPref("browser.startup.homepage", "") !== HOME) return;
    if (Lock.locked) { // writes itself out after the password instead
      Lock.after = () => { const page = win.closed ? null : win.gBrowser.selectedBrowser.contentWindow; if (page?.playIntro) { this.curtain(win, true); page.playIntro(); } };
      return;
    }
    this.curtain(win, true);
  },
  // Down: only the dark background color shows. Up: everything fades in. It can never stay down.
  curtain(win, down) {
    const root = win.document.documentElement, turn = (win._lyCurtain = (win._lyCurtain ?? 0) + 1), mine = () => !win.closed && win._lyCurtain === turn;
    if (down) {
      root.setAttribute("ly-intro", "down");
      lazy.setTimeout(() => mine() && this.curtain(win, false), 5000);
    } else if (root.hasAttribute("ly-intro")) {
      root.setAttribute("ly-intro", "up");
      lazy.setTimeout(() => mine() && root.removeAttribute("ly-intro"), 1500);
    }
  },
  // ---- moving background: one video behind the whole window, paused whenever it can't be seen ----
  backdrop(win) {
    const url = this.themed() ? this.videoUrl() : "", doc = win.document;
    let back = doc.getElementById("lying-back");
    if (this.resting) return;
    if (!url) return void (back && this.retire(back));
    if (back?.dataset.url !== url) {
      if (back) this.retire(back);
      back = doc.createElementNS("http://www.w3.org/1999/xhtml", "div");
      back.id = "lying-back";
      back.dataset.url = url;
      // Its own process: whatever video playback leaves behind goes away with it, and it can't hold up the browser.
      const b = doc.createXULElement("browser"), page = Services.dirsvc.get("GreD", Ci.nsIFile);
      for (const s of ["lying", "backdrop.html"]) page.append(s);
      for (const [k, v] of Object.entries({ type: "content", remote: "true", remoteType: "file", maychangeremoteness: "false", disableglobalhistory: "true", disablecontextmenu: "true", tabindex: "-1", "aria-hidden": "true", messagemanagergroup: "lying-back", transparent: "true" })) b.setAttribute(k, v);
      b.addEventListener("oop-browser-crashed", () => { b._lyBeat = 0; lazy.setTimeout(() => this.watchVideo(), 50); }); // don't wait to notice
      back.append(b);
      doc.body.prepend(back);
      b._lyPage = PathUtils.toFileURI(page.path) + "#" + encodeURIComponent(url); // play() below opens it
      if (!win._lyPlay) {
        win._lyPlay = () => this.play(win);
        win.gBrowser?.tabContainer.addEventListener("TabSelect", win._lyPlay);
        for (const e of ["activate", "deactivate", "sizemodechange", "occlusionstatechange", "MozDOMFullscreen:Entered", "MozDOMFullscreen:Exited"]) win.addEventListener(e, win._lyPlay);
      }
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
    const on = (this.onRoblox(b) || !!b.currentURI?.spec.startsWith(HOME)) && this.themed();
    if (on || b._lyClear) { b.toggleAttribute("transparent", on); b._lyClear = on; }
  },
  watchRoblox(win) {
    // see-through from the first moment, or a new tab shows up dark before the background does
    win.gBrowser.tabContainer.addEventListener("TabBrowserInserted", e => this.themed() && e.target.linkedBrowser.setAttribute("transparent", "true"));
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
    // On Roblox the whole window gets a little darker, toolbar included, so there is no line where the page starts
    win.document.documentElement.toggleAttribute("ly-shade", this.themed() && this.onRoblox(win.gBrowser?.selectedBrowser));
    const b = win.document.querySelector("#lying-back > browser");
    if (!b) return;
    const l = this.look, saving = l.savePower && this.onBattery; // not in another app: the owner wants it moving whenever it can be seen
    const home = win.gBrowser?.selectedBrowser.currentURI?.spec.startsWith(HOME);
    const hidden = win.windowState === win.STATE_MINIMIZED || win.isFullyOccluded || win.document.documentElement.hasAttribute("inDOMFullscreen"); // a full-screen video covers it
    const on = l.motion && (home || l.everywhere || this.onRoblox(win.gBrowser?.selectedBrowser)) && !hidden && !saving;
    if (b.hasAttribute("moving") === on && b._lySet) return;
    b._lySet = true;
    b.toggleAttribute("moving", on);
    b._lyBeat = Date.now();
    b.fixupAndLoadURIString(b._lyPage + (this.light() ? "|light" : "") + (on ? "" : "|still"), { triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal(), loadFlags: Ci.nsIWebNavigation.LOAD_FLAGS_REPLACE_HISTORY });
  },

  // The lighter copy of the background: chosen when this PC dropped frames or memory was tight, tried again after three days
  light() { return Date.now() / 1000 < Services.prefs.getIntPref("lying.lightUntil", 0); },
  useLight() {
    if (this.light()) return false;
    Services.prefs.setIntPref("lying.lightUntil", Math.floor(Date.now() / 1000) + 3 * 86400);
    for (const w of this.windows()) { const b = w.document.querySelector("#lying-back > browser"); if (b) { b._lySet = false; this.play(w); } }
    return true;
  },
  // Every few seconds: should it move, and does it? The page counts up in its title while the picture really changes.
  videoLog: [],
  watchVideo() {
    const now = Date.now(), slept = now - (this._looked ?? now) > 15000; // the PC was asleep
    this._looked = now;
    if (this.resting) return;
    for (const w of this.windows()) {
      const b = w.document.querySelector("#lying-back > browser");
      if (!b) { this.backdrop(w); continue; }
      this.play(w);
      let title = ""; try { title = b.contentTitle; } catch {}
      if (/ light$/.test(title) && !this.light()) Services.prefs.setIntPref("lying.lightUntil", Math.floor(now / 1000) + 3 * 86400);
      if (slept || !b.hasAttribute("moving") || (title && title !== b._lyTitle)) {
        if (parseInt(title) > 5) this._tries = 0; // really going again
        b._lyBeat = now; b._lyTitle = title; continue;
      }
      // If starting over didn't help, wait 5 minutes, then half an hour: trying all the time would be a glitch of its own
      if (now - b._lyBeat < 9000 || now - (this._repaired ?? 0) < [0, 300000, 1800000][Math.min(this._tries ?? 0, 2)]) continue;
      this._repaired = now; this._tries = (this._tries ?? 0) + 1;
      this.videoLog = [...this.videoLog, `${new Date(now).toLocaleTimeString()} (${title || "gone"})`].slice(-5);
      this.freshVideo().catch(e => console.error("Lying background", e));
      return;
    }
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
  sleepTabs(now = Date.now(), mins = Services.prefs.getIntPref("lying.sleepMinutes", 15), most = Infinity) {
    let n = 0;
    if (!mins) return n;
    for (const win of this.windows()) {
      const idle = win.gBrowser.tabs.filter(t => t.linkedPanel && !t.selected && !t.multiselected && !t.pinned && !t.soundPlaying && !t.hasAttribute("sharing") && !t.pictureinpicture
        && !t.hasAttribute("busy") && now - t.lastAccessed > mins * 60000 && /^https?:/.test(t.linkedBrowser.currentURI.spec)).sort((a, b) => a.lastAccessed - b.lastAccessed).slice(0, most - n);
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
  // ---- memory guard: every 30 s, look at what each part uses and step in before it gets out of hand ----
  resting: false, restarts: [], memory: { total: 0, parts: [], peak: null }, warned: new Map(),
  limit() { // MB: an eighth of the PC's memory, between 1.5 and 3 GB
    return Services.prefs.getIntPref("lying.memoryLimit", 0) || Math.max(1500, Math.min(3000, Services.sysinfo.getProperty("memsize") / 1048576 / 8));
  },
  // Firefox drops "strict" when it only comes from our defaults (it did until 5.0), so choose it like a person would, once.
  // Picking something else in Settings later is respected.
  protect() {
    const P = Services.prefs;
    if (P.getBoolPref("lying.strict", false)) return;
    P.setBoolPref("lying.strict", true);
    P.setStringPref("browser.contentblocking.category", "strict");
  },
  async blocked(days = 7) { // trackers, ads, cookies and so on
    const db = Cc["@mozilla.org/tracking-db-service;1"].getService(Ci.nsITrackingDBService).wrappedJSObject ?? Cc["@mozilla.org/tracking-db-service;1"].getService(Ci.nsITrackingDBService);
    return (await db.getEventsByDateRange(Date.now() - days * DAY, Date.now())).reduce((n, r) => n + r.getResultByName("count"), 0);
  },
  async nosyAddons() { // add-ons that can read every website
    return (await lazy.AddonManager.getAddonsByTypes(["extension"])).filter(a => a.isActive && !a.isBuiltin && !a.isSystem && a.userPermissions?.origins?.some(o => /^(<all_urls>|(\*|https?):\/\/\*\/)/.test(o))).map(a => a.name);
  },
  async measure() {
    const info = await ChromeUtils.requestProcInfo(), ram = Services.sysinfo.getProperty("memsize"), mb = b => (b > 0 && b < ram * 2 ? Math.round(b / 1048576) : 0), KIND = { gpu: "graphics", rdd: "video", extension: "add-ons", socket: "network", file: "moving background", utility: "sound and helpers" };
    const site = c => { for (const w of c.windows ?? []) { try { if (w.isProcessRoot && /^https?/.test(w.documentURI?.scheme)) return w.documentURI.host; } catch {} } return ""; };
    const parts = [{ name: "Lying itself", kind: "browser", mb: mb(info.memory) }, ...info.children.map(c => ({ name: KIND[c.type] ?? (site(c) || (/^web/i.test(c.type) ? "a page" : c.type)), kind: c.type, mb: mb(c.memory) }))].sort((a, b) => b.mb - a.mb);
    const total = parts.reduce((n, p) => n + p.mb, 0);
    this.memory = { total, parts, peak: this.memory.peak?.total > total ? this.memory.peak : { total, at: Date.now(), parts: parts.slice(0, 6) } };
    return this.memory;
  },
  async guardMemory() {
    const { total, parts } = await this.measure(), limit = this.limit(), size = k => parts.find(p => p.kind === k)?.mb ?? 0;
    const did = [], note = () => { if (did.length) Services.prefs.setStringPref("lying.memoryLog", JSON.stringify([...this.memoryLog(), { at: Date.now(), total, top: parts.slice(0, 4).map(p => `${p.name} ${p.mb}`), did }].slice(-6))); return did.join(", "); };
    // Never stop the background for good: the owner wants it moving. Start it over at most twice an hour.
    if (size("file") > Services.prefs.getIntPref("lying.backgroundLimit", 700) && !this.restarts.some(r => Date.now() - r < 1800000)) {
      this.restarts = [Date.now()]; await this.freshVideo(); did.push(`restarted the moving background (${size("file")} MB)`);
    }
    if (total < limit) return note();
    // up to three tabs you haven't looked at for a while, oldest first, whatever the sleep setting says
    const n = this.sleepTabs(Date.now(), 2, 3);
    if (n) did.push(`put ${n} tabs to sleep`);
    if ((size("browser") > limit * 0.4 || size("gpu") > limit * 0.3) && this.useLight()) did.push("used the lighter background");
    const big = parts.find(p => /^web/i.test(p.kind) && p.mb > limit * 0.5);
    if (big && Date.now() - (this.warned.get(big.name) ?? 0) > 1800000) { this.warned.set(big.name, Date.now()); this.tellBig(big); did.push(`pointed out ${big.name}`); }
    return note();
  },
  memoryLog() { try { return JSON.parse(Services.prefs.getStringPref("lying.memoryLog", "[]")); } catch { return []; } },
  tellBig(p) {
    const win = Services.wm.getMostRecentWindow("navigator:browser"), box = win?.gNotificationBox, tab = win?.gBrowser.tabs.find(t => { try { return t.linkedBrowser.currentURI.host === p.name; } catch { return false; } });
    if (!box || !tab) return;
    box.appendNotification("lying-memory", { label: `${p.name} is using ${(p.mb / 1024).toFixed(1)} GB of memory. Reloading it usually frees that.`, priority: box.PRIORITY_WARNING_MEDIUM }, [{ label: "Reload it", callback: () => { if (tab.linkedBrowser) win.gBrowser.reloadTab(tab); } }]);
  },
  // Lets the video stop by itself before its process goes, or Windows can leave it hanging around
  async retire(back) {
    back.removeAttribute("id");
    back.style.display = "none";
    const b = back.querySelector("browser"), wait = ms => new Promise(r => lazy.setTimeout(r, ms));
    try {
      b.docShellIsActive = false;
      await wait(400);
      b.fixupAndLoadURIString("about:blank", { triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal() });
      await wait(1500);
    } catch {} // the window is already gone
    back.remove();
  },
  // Start the background over in a new process, which gives back everything the old one held
  async freshVideo() {
    const old = [...this.windows()].map(w => w.document.getElementById("lying-back")).filter(Boolean);
    this.resting = true; // no new one until every old one is gone, or they'd share a process
    try { await Promise.all(old.map(b => this.retire(b))); } finally { this.resting = false; }
    for (const w of this.windows()) this.applyWindow(w);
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
      Services.prefs.setStringPref("lying.freezes", JSON.stringify([...this.freezes(), { at: now, ms: stood, tabs: w?.gBrowser?.tabs.length ?? 0, video: !!w?.document.querySelector("#lying-back > browser[moving]") }].slice(-10)));
    }, 1000);
  },
  speedReport() {
    const f = this.times.map((t, i) => `${i + 1}. waiting ${t.waiting ?? "?"}, lookup ${t.lookup ?? "?"}, connect ${t.connect ?? "?"}, answer ${t.answer ?? "?"}, finished ${t.finished} ms`);
    return [`Lying ${this.version}, Firefox ${this.engine.mine}, ${Services.appinfo.OS}, lookups: ${this.dns.name || "this PC"} ${this.dns.ms} ms`, ...(f.length ? f : ["No pages opened yet."]), `Memory now ${this.memory.total} MB, limit ${Math.round(this.limit())}: ${this.memory.parts.slice(0, 7).map(p => `${/^web/i.test(p.kind) ? "a site" : p.name} ${p.mb}`).join(", ")}`,
      ...(this.memory.peak ? [`Most so far ${this.memory.peak.total} MB: ${this.memory.peak.parts.map(p => `${/^web/i.test(p.kind) ? "a site" : p.name} ${p.mb}`).join(", ")}`] : []), ...this.memoryLog().map(m => `${new Date(m.at).toLocaleString()}: ${m.total} MB, ${m.did.map(d => d.replace(/^pointed out .*/, "pointed out a big site")).join(", ")}`), `Add-ons: ${this.addons || "?"}`, Pins.report(), `Background: ${this.light() ? "lighter copy" : "full HD"}${this.videoLog.length ? `, repaired at ${this.videoLog.join(", ")}` : ""}`, `Private popups: ${Stream.detail || "not opened yet"}`, ...this.freezes().map(z => `Froze for ${(z.ms / 1000).toFixed(1)} s on ${new Date(z.at).toLocaleString()}, ${z.tabs} tabs, background ${z.video ? "moving" : "still"}`)].join("\n");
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
    Lock.start();
    Stream.start();
    try { Pins.start(); } catch (e) { console.error("Lying pins", e); }
    // the sharper picture (4.5) needs less darkening; only change it for someone who never moved the slider
    if (!Services.prefs.getBoolPref("lying.sharp", false)) {
      Services.prefs.setBoolPref("lying.sharp", true);
      if (Services.prefs.prefHasUserValue("lying.look") && this.look.wall === "blossom" && this.look.dim === 42) { this.set({ dim: 24 }); this.read(); }
    }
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
        this.corners(subject);
        Lock.guard(subject);
        Stream.watch(subject);
        if (Lock.locked) Lock.cover(subject);
        this.prepareIntro(subject);
      } else if (topic === "final-ui-startup") {
        lazy.AboutNewTab.newTabURL = HOME;
        try { this.takeOverDefaultButton(); } catch (e) { console.error("Lying default", e); }
        try {
          lazy.CustomizableUI.createWidget({ id: "lying-customize", label: "Customize Lying", tooltiptext: "Customize Lying", defaultArea: lazy.CustomizableUI.AREA_NAVBAR, onCommand: e => this.openCustomize(e.target.ownerDocument.defaultView) });
          lazy.CustomizableUI.createWidget({ id: "lying-stream", label: "Streamer Mode", tooltiptext: "Streamer Mode: hide personal info (F8)", defaultArea: lazy.CustomizableUI.AREA_NAVBAR, onCommand: () => Stream.toggle(), onCreated: n => { n.toggleAttribute("checked", Stream.on); } });
        } catch (e) { console.error("Lying button", e); }
        try { Pins.watch(); } catch (e) { console.error("Lying pins", e); }
      } else if (topic === "sessionstore-windows-restored") {
        if (lazy.CustomizableUI.getPlacementOfWidget("import-button")) lazy.CustomizableUI.removeWidgetFromArea("import-button");
        if (!Services.prefs.getBoolPref("lying.setUp", false)) { // once, so you can still add it back
          lazy.CustomizableUI.removeWidgetFromArea("firefox-view-button");
          Services.prefs.setBoolPref("lying.setUp", true);
        }
        this.apply();
        this.protect();
        this.afterImport().catch(e => console.error("Lying import", e)).then(() => this.bookmarksBar()).catch(e => console.error("Lying bookmarks", e));
        this.watchFreezes();
        lazy.setInterval(() => { try { this.watchVideo(); } catch (e) { console.error("Lying background", e); } }, 3000);
        lazy.setInterval(() => this.guardMemory().catch(e => console.error("Lying memory", e)), 30000);
        lazy.setTimeout(async () => { await this.measure().catch(() => {}); this.addons = (await lazy.AddonManager.getAddonsByTypes(["extension"])).filter(a => a.isActive && !a.isBuiltin && !a.isSystem).map(a => a.name).join(", ") || "none"; }, 9000);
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
