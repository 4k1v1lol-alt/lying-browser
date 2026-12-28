const { Lying, PRESETS, FONTS } = ChromeUtils.importESModule("chrome://lying/content/lying.sys.mjs");
const { Stream } = ChromeUtils.importESModule("chrome://lying/content/stream.sys.mjs");
const $ = id => document.getElementById(id), chrome = window.browsingContext.topChromeWindow, P = Services.prefs;
const el = (tag, props = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) k.startsWith("--") ? e.style.setProperty(k, v) : k in e ? (e[k] = v) : e.setAttribute(k, v);
  e.append(...kids);
  return e;
};
const same = (a, b) => ["bg", "text", "accent", "wall"].every(k => a[k] === b[k]);
let clock;

// See-through page: the picture or video behind the whole window shows here too.
function seeThrough() {
  const on = Lying.themed(), b = window.browsingContext.embedderElement;
  b?.toggleAttribute("transparent", on);
  document.documentElement.toggleAttribute("see-through", on);
  Lying.play(chrome);
}

function tick() { if ($("title").classList.contains("writing")) return; $("title").textContent = Lying.look.clock ? new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : Lying.look.title; }
function drawUpdate() {
  const u = Lying.update;
  $("update").hidden = !u;
  if (u) { $("update").textContent = Lying.updateState || `Update to ${u.version}`; $("update").title = u.notes; }
  const e = Lying.engine;
  $("engine").hidden = !e.behind;
  $("engine").title = `Firefox ${e.latest} is out and Lying is still on ${e.mine}`;
  if ($("engine-status")) $("engine-status").textContent = `Built on Firefox ${e.mine}` + (!e.latest ? "" : e.latest === e.mine || !e.behind && Services.vc.compare(e.latest, e.mine) <= 0 ? ", which is up to date." : `. ${e.latest} is out and should install by itself.`);
  if ($("dns-status")) $("dns-status").textContent = Lying.dns.name ? `Website lookups: ${Lying.dns.name}, encrypted, ${Lying.dns.ms} ms` : "Website lookups: this PC's own";
  const s = $("update-status");
  if (s) s.textContent = Lying.updateState || (u ? `Version ${u.version} is ready. ${u.notes}` : "");
  if ($("update-button")) $("update-button").textContent = u ? "Update now" : "Check for updates";
}
const update = () => Lying.update ? Lying.installUpdate(window) : Lying.checkUpdate();
function draw() {
  drawUpdate();
  const l = Lying.look;
  for (const [k, v] of Object.entries(Lying.vars())) document.documentElement.style.setProperty(k, v);
  seeThrough(); tick();
  clearInterval(clock); if (l.clock) clock = setInterval(tick, 5000);
  $("links").hidden = !l.showLinks || Stream.on;
  Lying.blocked().then(n => { $("shield").hidden = !n; $("shield").textContent = `${n.toLocaleString()} trackers blocked this week`; }).catch(() => {});
  $("links").replaceChildren(...l.links.map(k => el("a", { href: k.url, title: k.url }, el("b", {}, el("img", { src: "page-icon:" + k.url, alt: "" })), el("span", { textContent: k.name }))));
  if (!l.petals) $("petals").replaceChildren();
  else if (!$("petals").childElementCount) $("petals").append(...Array.from({ length: 16 }, () => {
    const r = Math.random, d = 9 + r() * 11;
    const p = el("i", { "--x": `${r() * 260 - 60}px`, "--r": `${r() * 900}deg` });
    Object.assign(p.style, { left: `${r() * 100}%`, animationDuration: `${d}s`, animationDelay: `${-r() * d}s`, scale: String(0.6 + r()) });
    return p;
  }));
  if (!$("drawer").hidden && !$("drawer").contains(document.activeElement?.closest("input[type=text],input[type=range],input[type=color],textarea"))) drawer();
}

$("links").onclick = e => { const a = e.target.closest("a"); if (!a) return; e.preventDefault(); chrome.openTrustedLinkIn(a.href, e.ctrlKey || e.metaKey ? "tab" : "current"); };
$("links").onauxclick = e => { const a = e.target.closest("a"); if (a && e.button === 1) { e.preventDefault(); chrome.openTrustedLinkIn(a.href, "tab"); } };
// Hand the text to the real address bar, so typing here works exactly like typing there.
$("search").onsubmit = e => {
  e.preventDefault();
  const v = $("q").value.trim();
  if (!v) return;
  chrome.gURLBar.value = v;
  chrome.gURLBar.handleNavigation({});
};

// ---- customize ----
const set = (k, v) => Lying.set({ [k]: v });
const row = (name, input, note, kind = "") => el("label", { className: "r " + kind }, el("span", {}, name, ...(note ? [el("small", { textContent: note })] : [])), input);
const btn = (textContent, onclick) => el("button", { className: "b", type: "button", textContent, onclick });
const color = (k, n) => row(n, el("input", { type: "color", value: Lying.look[k], oninput: e => set(k, e.target.value) }));
const range = (k, n, max) => row(n, el("input", { type: "range", min: 0, max, value: Lying.look[k], oninput: e => set(k, +e.target.value) }));
const check = (n, on, fn, note) => row(n, el("input", { type: "checkbox", checked: on, onchange: e => fn(e.target.checked) }), note);
const seg = (n, now, opts, fn) => el("div", { className: "r" }, el("span", { textContent: n }), el("div", { className: "seg", role: "group", ariaLabel: n }, ...opts.map(([v, t]) => el("button", { type: "button", textContent: t, ariaPressed: String(v === now), onclick: () => { fn(v); drawer(); } }))));
const pick = (n, now, opts, fn, note) => row(n, el("select", { onchange: e => fn(e.target.value) }, ...opts.map(([v, t]) => el("option", { value: v, textContent: t, selected: String(v) === String(now) }))), note);

function chooseImage() {
  const fp = Cc["@mozilla.org/filepicker;1"].createInstance(Ci.nsIFilePicker);
  fp.init(window.browsingContext, "Choose a background", Ci.nsIFilePicker.modeOpen);
  fp.appendFilter("Pictures, GIFs and videos", "*.jpg; *.jpeg; *.png; *.webp; *.avif; *.gif; *.bmp; *.mp4; *.webm; *.m4v; *.mov; *.ogv");
  fp.open(r => { if (r === Ci.nsIFilePicker.returnOK) Lying.useImage(fp.file.path); });
}
function saveLinks() { set("links", [...document.querySelectorAll(".link")].map(d => { const [n, u] = d.querySelectorAll("input"); let url = u.value.trim(); if (url && !/^https?:/i.test(url)) url = "https://" + url; return { name: n.value || url, url }; })); }
const linkRow = k => { const d = el("div", { className: "link" }, el("input", { type: "text", value: k.name, placeholder: "Name", ariaLabel: "Name", onchange: saveLinks }), el("input", { type: "text", value: k.url, placeholder: "Website", ariaLabel: "Website", onchange: saveLinks }), btn("Remove", () => { d.remove(); saveLinks(); })); return d; };

function drawer() {
  const l = Lying.look, d = $("drawer"), y = d.scrollTop, side = P.getBoolPref("sidebar.verticalTabs", false);
  const list = el("div", {}, ...l.links.map(linkRow));
  const paste = el("textarea", { placeholder: "Paste a look here", ariaLabel: "Paste a look", hidden: true, oninput: e => { try { const o = JSON.parse(e.target.value); delete o.css; Lying.set(o); drawer(); } catch {} } });
  const speed = btn("Copy speed report", async () => { await Lying.measure(); navigator.clipboard.writeText(Lying.speedReport()); speed.textContent = "Copied"; });
  const memory = el("p", { className: "foot", textContent: "Checking memory..." });
  Lying.measure().then(m => { const gb = n => (n >= 1000 ? `${(n / 1024).toFixed(1)} GB` : `${n} MB`); memory.textContent = `Memory: ${gb(m.total)}. Biggest: ${m.parts.slice(0, 4).map(p => `${p.name} ${gb(p.mb)}`).join(", ")}.${Lying.still ? " The moving background is paused to save memory until you reopen Lying." : ""}`; });
  const nosy = el("p", { className: "foot", textContent: "" });
  Lying.nosyAddons().then(n => { nosy.textContent = n.length ? `Add-ons that can read every site you visit: ${n.join(", ")}. Remove any you don't need.` : "None of your add-ons can read every site."; }).catch(() => nosy.remove());
  const copy = btn("Copy my look", () => { const { wallFile, css, ...o } = l; navigator.clipboard.writeText(JSON.stringify(o)); copy.textContent = "Copied"; });
  d.replaceChildren(
    el("div", { className: "top" }, el("header", {}, el("h2", { textContent: "Customize" }), btn("Done", closeDrawer)), el("nav", { id: "jump", ariaLabel: "Sections" })),
    ...(Lying.themed() ? [] : [el("p", { className: "foot", textContent: "You have an add-on theme on, so the toolbar follows that theme." }), btn("Use the Lying look instead", async () => { const { AddonManager } = ChromeUtils.importESModule("resource://gre/modules/AddonManager.sys.mjs"); await (await AddonManager.getAddonByID("default-theme@mozilla.org")).enable(); drawer(); })]),
    el("div", { className: "presets" }, ...Object.entries(PRESETS).map(([n, p]) => { const b = el("button", { type: "button", textContent: n, ariaPressed: String(same(p, l)), "--a": p.accent, onclick: () => { Lying.set(p); drawer(); } }); b.style.backgroundColor = p.bg; b.style.color = p.text; if (p.wall === "blossom") b.style.backgroundImage = `linear-gradient(#0008,#0008),url("chrome://lying/content/blossom.jpg")`; return b; })),
    color("bg", "Background"), color("text", "Text"), color("accent", "Accent"),
    el("h3", { textContent: "Picture" }),
    el("div", { className: "wrap" }, btn("Choose my own", chooseImage), btn("Blossom", () => { set("wall", "blossom"); }), btn("None", () => { set("wall", "none"); })),
    ...(l.wall === "none" ? [] : [range("dim", "Darken it", 90)]),
    ...(l.wall === "blossom" || Lying.videoUrl() ? [check("Make it move", l.motion, v => { set("motion", v); drawer(); }), ...(l.motion ? [check("Keep moving on websites", l.everywhere, v => set("everywhere", v)), check("Save power", l.savePower, v => set("savePower", v), "Stops moving on battery or while you're in another app")] : [])] : []),
    el("h3", { textContent: "Shape" }),
    seg("Tabs", l.tabs, [["pill", "Pill"], ["block", "Block"], ["line", "Line"]], v => set("tabs", v)),
    seg("Tab position", side, [[false, "Top"], [true, "Side"]], v => { P.setBoolPref("sidebar.revamp", v); P.setBoolPref("sidebar.verticalTabs", v); }),
    seg("Size", P.getIntPref("browser.uidensity", 0), [[1, "Small"], [0, "Normal"], [2, "Big"]], v => P.setIntPref("browser.uidensity", v)),
    range("round", "Roundness", 24),
    range("corners", "Window corners", 24),
    pick("Font", l.font, Object.keys(FONTS).map(f => [f, f]), v => set("font", v)),
    check("Center the address bar", l.center, v => set("center", v)),
    pick("Bookmarks bar", P.getStringPref("browser.toolbars.bookmarks.visibility", "always"), [["never", "Hidden"], ["newtab", "New tab only"], ["always", "Always"]], v => P.setStringPref("browser.toolbars.bookmarks.visibility", v)),
    el("div", { className: "wrap" }, btn("Move toolbar buttons", () => chrome.gCustomizeMode.enter()), btn("Themes", () => chrome.BrowserAddonUI.openAddonsMgr("addons://list/theme")), btn("Add-ons", () => chrome.BrowserAddonUI.openAddonsMgr("addons://list/extension"))),
    el("h3", { textContent: "Home page" }),
    row("Big text", el("input", { type: "text", value: l.title, maxLength: 60, oninput: e => set("title", e.target.value) })),
    pick("Big text font", l.titleFont, Object.keys(FONTS).map(f => [f, f]), v => set("titleFont", v)),
    check("Show a clock instead", l.clock, v => set("clock", v)),
    row("Opening animation", el("span", { className: "two" }, btn("Play", () => { closeDrawer(); Lying.curtain(chrome, true); intro(); }), el("input", { type: "checkbox", checked: l.intro, ariaLabel: "Opening animation", onchange: e => set("intro", e.target.checked) }))),
    check("Falling petals", l.petals, v => set("petals", v), "Uses a little more power"),
    check("Shortcuts", l.showLinks, v => set("showLinks", v)),
    ...(l.showLinks ? [list, btn("Add a shortcut", () => { const r = linkRow({ name: "", url: "" }); list.append(r); r.querySelector("input").focus(); })] : []),
    el("h3", { textContent: "Roblox" }),
    check("Use my background on Roblox", P.getBoolPref("lying.roblox", true), v => { P.setBoolPref("lying.roblox", v); drawer(); }),
    ...(P.getBoolPref("lying.roblox", true) ? [check("Animations and effects", P.getBoolPref("lying.robloxEffects", true), v => P.setBoolPref("lying.robloxEffects", v))] : []),
    el("h3", { textContent: "Password" }),
    ...(Lock.on ? [
      pick("Ask again after", Lock.minutes, [[1, "1 min"], [5, "5 min"], [10, "10 min"], [30, "30 min"], [60, "1 hour"]], v => P.setIntPref("lying.lock.minutes", +v), "Without using Lying. Never while something is full screen or a video is playing."),
      el("div", { className: "wrap" }, btn("Lock now", () => Lock.lock()), btn("Change password", () => askPassword("change")), btn("Turn off", () => askPassword("off"))),
    ] : [el("p", { className: "foot", textContent: "Lying opens for anyone on this PC right now." }), btn("Set a password", () => askPassword("new"))]),
    el("h3", { textContent: "Streamer Mode" }),
    check("Hide my personal info", Stream.on, v => { P.setBoolPref("lying.stream", v); drawer(); }, "For screen sharing. F8 or the eye button does the same."),
    row("Also hide these words", el("input", { type: Stream.on ? "password" : "text", value: P.getStringPref("lying.stream.words", ""), placeholder: "Separate with commas", ariaLabel: "Words to hide", onchange: e => P.setStringPref("lying.stream.words", e.target.value) }), "Your name, your town... On websites. Put commas between them.", "tall"),
    ...(Services.appinfo.OS === "WINNT" ? [el("p", { className: "foot", textContent: { yes: "Saved logins and things you typed before: only you can see that popup. Windows confirmed it.", no: "Saved logins and things you typed before show shortened, like 3•••••3, because your Windows can't hide that popup from screen shares.", "": "Saved logins and things you typed before are always hidden from screen shares. Open one once to check that your Windows allows it." }[Stream.popups] }), check("Invisible in screen shares", Stream.invisible, v => { P.setBoolPref("lying.invisible", v); drawer(); }, Stream.broken || "Others see right through Lying. Try it with a friend before you count on it.")] : []),
    el("h3", { textContent: "Privacy" }),
    nosy,
    check("Erase everything when I close it", P.getBoolPref("privacy.sanitize.sanitizeOnShutdown"), v => P.setBoolPref("privacy.sanitize.sanitizeOnShutdown", v), "Turn off to stay logged in to sites"),
    check("Hide my time zone", P.getStringPref("privacy.fingerprintingProtection.overrides", "").includes("JSDateTimeUTC"), v => P.setStringPref("privacy.fingerprintingProtection.overrides", v ? "+JSDateTimeUTC" : ""), "Times on some sites will look wrong"),
    check("Harder to recognize", P.getBoolPref("privacy.resistFingerprinting", false), v => Lying.blendIn(v), "Sites can't tell your PC apart as easily. Can break some sites, games and maps"),
    el("h3", { textContent: "Memory and speed" }),
    pick("Put unused tabs to sleep", P.getIntPref("lying.sleepMinutes", 15), [[5, "After 5 min"], [15, "After 15 min"], [30, "After 30 min"], [60, "After 1 hour"], [0, "Never"]], v => P.setIntPref("lying.sleepMinutes", +v), "Frees memory. They reload when clicked."),
    el("div", { className: "wrap" }, ...(Lying.isDefault() ? [] : [btn("Make Lying my default browser", () => Lying.makeDefault())]), btn("Bring over my data", () => { closeDrawer(); bring(); }), btn("All settings", () => chrome.openPreferences())),
    el("div", { className: "r" }, el("span", {}, el("small", { id: "dns-status" })), speed),
    memory,
    el("h3", { textContent: "Updates" }),
    el("div", { className: "r" }, el("span", { textContent: `Lying ${Lying.version}` }), el("button", { className: "b", type: "button", id: "update-button", onclick: update })),
    el("p", { className: "foot", id: "update-status", role: "status" }),
    el("div", { className: "r" }, el("span", {}, el("small", { id: "engine-status" })), btn("Check", () => chrome.openAboutDialog())),
    el("h3", { textContent: "Share or go deeper" }),
    el("div", { className: "wrap" }, copy, btn("Paste a look", () => { paste.hidden = false; paste.focus(); }), btn("Reset the look", () => { Lying.reset(); drawer(); })), paste,
    el("p", { className: "foot", textContent: "Your own CSS for the browser window:" }),
    el("textarea", { value: l.css, spellcheck: false, ariaLabel: "Your own CSS", placeholder: "#nav-bar { opacity: .8 }", onchange: e => set("css", e.target.value) }));
  // each heading and what follows it becomes a card, and gets a jump button on top
  const jump = $("jump");
  let card = el("section", { className: "card" });
  d.querySelector(".top").after(card);
  for (let n = card.nextSibling; n; ) {
    const next = n.nextSibling;
    if (n.localName === "h3") { const c = el("section", { className: "card" }), name = n.textContent; d.append(c); card = c; jump.append(el("button", { type: "button", textContent: { "Privacy and memory": "Privacy", "Memory and speed": "Speed", "Home page": "Home", "Streamer Mode": "Streamer", "Share or go deeper": "Share" }[name] ?? name, onclick: () => c.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth" }) })); }
    if (n.className !== "card") card.append(n);
    n = next?.className === "card" ? null : next;
  }
  drawUpdate();
  d.scrollTop = y;
}
// ---- opening animation ----
const { write } = ChromeUtils.importESModule("chrome://lying/content/intro.sys.mjs");
async function intro() {
  const c = document.documentElement.classList, l = Lying.look;
  if (c.contains("intro")) return;
  c.add("intro");
  const h1 = $("title"), skip = new AbortController(), skipped = new Promise(r => { for (const e of ["keydown", "pointerdown"]) for (const w of [window, chrome]) w.addEventListener(e, r, { once: true, signal: skip.signal, capture: true }); });
  h1.style.visibility = "hidden";
  await Promise.race([document.fonts.load('80px "Lying Caveat"').catch(() => {}), new Promise(r => setTimeout(r, 700))]);
  h1.style.visibility = "";
  // any key or click shows everything at once
  await Promise.race([write(h1, { exact: !l.clock && l.title === "lying" && l.titleFont === "Caveat" }), skipped]);
  skip.abort();
  h1.querySelector(".ink")?.remove(); h1.classList.remove("writing", "sweep");
  Lying.curtain(chrome, false);
  c.replace("intro", "intro-end");
  setTimeout(() => c.remove("intro-end"), 1400);
}
window.playIntro = intro;
if (chrome.document.documentElement.getAttribute("ly-intro") === "down") intro();

// ---- password ----
const { Lock } = ChromeUtils.importESModule("chrome://lying/content/lock.sys.mjs");
// what: "new", "change" or "off"
function askPassword(what) {
  const d = $("lock"), field = (id, name) => el("input", { type: "password", id, placeholder: name, ariaLabel: name, autocomplete: "off" }), err = el("p", { className: "err", role: "alert" });
  const old = what === "new" ? null : field("pw0", "Your password now"), a = what === "off" ? null : field("pw1", what === "new" ? "New password" : "New password"), b = what === "off" ? null : field("pw2", "Same password again");
  const save = el("button", { className: "b", textContent: what === "off" ? "Turn off" : "Save" });
  const form = el("form", { onsubmit: async e => {
    e.preventDefault();
    if (a && a.value.length < 4) return (err.textContent = "Use at least 4 characters."), a.focus();
    if (a && a.value !== b.value) return (err.textContent = "Those two don't match."), b.focus();
    save.disabled = true;
    try {
      if (old && !(await Lock.check(old.value))) { err.textContent = Lock.waitLeft() ? `Too many tries. Wait ${Lock.waitLeft()} s.` : "That isn't your password now."; return void old.focus(); }
      if (a) await Lock.set(a.value); else Lock.clear();
      P.setBoolPref("lying.lock.asked", true);
      d.close(); if (!$("drawer").hidden) drawer();
    } finally { save.disabled = false; }
  } }, ...[old, a, b].filter(Boolean), err, el("div", { className: "wrap" }, save, btn(what === "new" ? "Not now" : "Cancel", () => { P.setBoolPref("lying.lock.asked", true); d.close(); })));
  d.replaceChildren(el("h2", { id: "lock-title", textContent: { new: "Lock Lying with a password", change: "Change your password", off: "Turn off the password" }[what] }),
    el("p", { textContent: what === "off" ? "Anyone on this PC will be able to open Lying." : `Lying asks for it when you open it, and again after ${Lock.minutes} minutes without using it. Pick one you'll remember and don't use anywhere else.` }), form);
  if (!d.open) d.showModal();
  (old ?? a).focus();
}
window.askPassword = askPassword;
if (!Lock.on && !P.getBoolPref("lying.lock.asked", false) && P.getBoolPref("lying.importOffered", false)) setTimeout(() => !Lock.locked && askPassword("new"), document.documentElement.classList.contains("intro") || chrome.document.documentElement.hasAttribute("ly-intro") ? 4200 : 600);

// ---- bring over my data ----
const { Import } = ChromeUtils.importESModule("chrome://lying/content/import.sys.mjs");
async function bring() {
  const d = $("bring"), later = btn("Not now", () => { P.setBoolPref("lying.importOffered", true); d.close(); }), title = t => el("h2", { id: "bring-title", textContent: t });
  if (!d.open) d.showModal();
  d.replaceChildren(title("Looking for your stuff..."), el("p", { textContent: "Checking for Firefox and older Lying folders. This can take up to 20 seconds." }));
  const all = await Import.find(), err = el("p", { className: "err", role: "alert" });
  if (!all.length) return d.replaceChildren(title("Nothing found"), el("p", { textContent: "I couldn't find a Firefox or an older Lying folder on this computer." }), later);
  const NAMES = { firefox: "Your Firefox", lying: "An older Lying folder", bin: "A Lying folder in the Recycle Bin" };
  // Tell them if the last try was undone, and why
  IOUtils.readUTF8(PathUtils.join(PathUtils.profileDir, "import-error.txt")).then(e => { err.textContent = "The last try didn't work and was undone. Close every other Firefox and Lying window and try again. (" + e.trim() + ")"; }).catch(() => {});
  d.replaceChildren(title("Bring over your stuff"), el("p", { textContent: "Bookmarks, passwords, add-ons, logins and history. Pick where from; the fullest one is at the top. It's only copied, so the original stays as it is, and it replaces what's in Lying now." }), err,
    ...all.slice(0, 12).map(s => el("button", { className: "src", type: "button", onclick: async () => {
      const bar = el("progress", {}), note = el("p", { textContent: "Please leave Lying open. It restarts by itself when it's done." });
      const list = [...d.children]; d.replaceChildren(title("Copying..."), note, bar);
      try { await Import.bring(s, (n, of) => { bar.max = of; bar.value = n; }); title("Restarting..."); Import.restart(); }
      catch (e) { console.error("Lying import", e); d.replaceChildren(...list); err.textContent = e.message; }
    } }, `${NAMES[s.kind]}, last used ${new Date(s.used).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}`, el("small", { textContent: `${s.bookmarks === null ? "Bookmarks: couldn't check" : `Bookmarks: ${s.bookmarks}`}, saved passwords: ${s.passwords}. ${s.path}` }))), later);
}
window.bringData = bring;
if (!P.getBoolPref("lying.importOffered", false)) Import.empty().then(e => (e ? bring() : P.setBoolPref("lying.importOffered", true)));

function openDrawer() { $("drawer").hidden = false; $("open").hidden = true; drawer(); }
function closeDrawer() { $("drawer").hidden = true; $("open").hidden = false; }
window.openDrawer = openDrawer;
$("open").onclick = openDrawer;
$("update").onclick = update;
$("engine").onclick = () => chrome.openAboutDialog(); // checks for and installs Firefox updates
addEventListener("keydown", e => { if (e.key === "Escape" && !$("drawer").hidden) closeDrawer(); });
Lying.listeners.add(draw); Stream.listeners.add(draw);
addEventListener("pagehide", () => { Lying.listeners.delete(draw); Stream.listeners.delete(draw); Lying.play(chrome); });
addEventListener("pageshow", seeThrough);
if (location.hash === "#customize") openDrawer();
draw();
