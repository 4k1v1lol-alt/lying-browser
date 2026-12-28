// Remembers which extension buttons are pinned, and puts back any that vanish by themselves (the owner lost them after
// updates; the cause was never found, so this works whatever it was, and notes what happened for the speed report).
const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  CustomizableUI: "moz-src:///browser/components/customizableui/CustomizableUI.sys.mjs",
  setTimeout: "resource://gre/modules/Timer.sys.mjs",
  clearTimeout: "resource://gre/modules/Timer.sys.mjs",
});
const P = Services.prefs, BARS = ["nav-bar", "PersonalToolbar", "TabsToolbar", "toolbar-menubar"];
const isExt = id => /-browser-action$/.test(id);

export const Pins = {
  saved: {}, log: [], busy: false, // saved: the order of each toolbar that has extension buttons on it
  pinned() { return BARS.flatMap(b => (this.saved[b] ?? []).filter(isExt)); },

  // Before Firefox arranges the toolbar: our list, plus whatever Firefox itself had saved last time
  start() {
    const parse = (n, pick) => { try { return pick(JSON.parse(P.getStringPref(n, "{}"))) ?? {}; } catch { return {}; } };
    const mine = parse("lying.pins", o => o), theirs = parse("browser.uiCustomization.state", o => o.placements);
    for (const b of BARS) if (Array.isArray(mine[b])) this.saved[b] = mine[b].filter(x => typeof x === "string");
    if (!P.prefHasUserValue("lying.pins")) for (const b of BARS) { if (Array.isArray(theirs[b]) && theirs[b].some(isExt)) this.saved[b] = theirs[b]; }
    else { const there = BARS.flatMap(b => theirs[b] ?? []), gone = this.pinned().filter(i => !there.includes(i)); if (gone.length) this.note(`${gone.length} missing from the saved toolbar`); }
  },
  note(t) { this.log.push(t); console.warn("Lying pins:", t); },

  // Extensions can start before the toolbar is ready, so this looks several times. Until it has settled, the list only
  // changes when a person moves something: Firefox itself never takes a button off a toolbar while starting.
  settled: false,
  watch() {
    const C = lazy.CustomizableUI;
    const later = () => { if (this.busy || !this.settled) return; lazy.clearTimeout(this.timer); this.timer = lazy.setTimeout(() => this.save(), 400); };
    C.addListener({
      onWidgetAfterCreation: id => { if (isExt(id)) { this.fix(id); later(); } },
      onWidgetAdded: later, onWidgetMoved: later,
      onWidgetRemoved: (id, area) => {
        if (!this.busy && !this.settled && isExt(id) && BARS.includes(area)) for (const b in this.saved) this.saved[b] = this.saved[b].filter(x => x !== id);
        later();
      },
    });
    for (const ms of [0, 1000, 2500, 5000]) lazy.setTimeout(() => this.fixAll(), ms);
    lazy.setTimeout(() => this.settle(), 8000);
  },
  fix(id) { try { this.putBack(id); } catch (e) { this.why = String(e); } }, // too early; tried again soon
  fixAll() { for (const b of BARS) for (const id of [...(this.saved[b] ?? [])]) if (isExt(id)) this.fix(id); },
  runs: id => lazy.CustomizableUI.getWidget(id)?.provider === "api", // not "has a button": in the closed puzzle menu it has none yet
  putBack(id) {
    const C = lazy.CustomizableUI, bar = BARS.find(b => this.saved[b]?.includes(id));
    if (!bar || BARS.includes(C.getPlacementOfWidget(id)?.area) || !this.runs(id)) return;
    const order = this.saved[bar], now = C.getWidgetIdsInArea(bar);
    let at = -1;
    for (let i = order.indexOf(id) - 1; i >= 0 && at < 0; i--) at = now.indexOf(order[i]);
    this.busy = true;
    try { C.addWidgetToArea(id, bar, at < 0 ? undefined : at + 1); if (C.getPlacementOfWidget(id)?.area === bar) this.note("put a pinned button back"); } finally { this.busy = false; }
  },
  // An extension that hasn't started (or is turned off) has no place anywhere: keep remembering it. Unpinned ones do have one.
  save() {
    const C = lazy.CustomizableUI, next = {};
    for (const b of BARS) {
      let now; try { now = C.getWidgetIdsInArea(b); } catch { now = this.saved[b] ?? []; }
      const list = [...now], old = this.saved[b] ?? [];
      old.forEach((id, i) => { if (isExt(id) && !list.includes(id) && !C.getPlacementOfWidget(id, false, true)) { const p = i ? list.indexOf(old[i - 1]) : -1; list.splice(p < 0 ? list.length : p + 1, 0, id); } });
      if (list.some(isExt)) next[b] = list;
    }
    this.saved = next;
    const s = JSON.stringify(next);
    if (s !== P.getStringPref("lying.pins", "")) { P.setStringPref("lying.pins", s); P.savePrefFile(null); }
  },
  settle() {
    this.fixAll();
    this.settled = true;
    this.save();
    for (const w of Services.wm.getEnumerator("navigator:browser")) this.untuck(w);
    const off = this.pinned().filter(id => !this.runs(id));
    if (off.length) this.note(`${off.length} pinned, but the extension isn't running`);
  },
  // Buttons that were moved into the puzzle menu for lack of room: have Firefox measure again
  untuck(win) { if (!win.closed && win.document.querySelector("[overflowedItem]")) win.dispatchEvent(new win.Event("resize")); },
  report() {
    const w = Services.wm.getMostRecentWindow("navigator:browser"), n = this.pinned().length;
    return `Pinned extensions: ${n}, tucked away: ${w ? [...w.document.querySelectorAll(".unified-extensions-item[overflowedItem]")].length : "?"}${this.log.length ? `. ${this.log.join(", ")}` : ""}`;
  },
};
