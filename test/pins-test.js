// node test/pins-test.js <firefox with Lying>: pinned extension buttons come back if they vanish
const { launch } = require('./fox.js'), fs = require('fs'); let fails = 0;
const ok = (n, v, i) => { console.log(v ? 'ok  ' : 'FAIL', n, v ? '' : JSON.stringify(i)); if (!v) fails++; }, sleep = ms => new Promise(r => setTimeout(r, ms));
const L = 'const {CustomizableUI:C}=ChromeUtils.importESModule("moz-src:///browser/components/customizableui/CustomizableUI.sys.mjs");const {Pins:N}=ChromeUtils.importESModule("chrome://lying/content/pins.sys.mjs");const make=n=>C.createWidget({id:n+"-browser-action",type:"button",webExtension:true,label:n,tooltiptext:n,removable:true,defaultArea:C.AREA_ADDONS});const bar=()=>C.getWidgetIdsInArea("nav-bar").filter(i=>/browser-action$/.test(i)).map(i=>i.split("-")[0]).join();const at=i=>C.getPlacementOfWidget(i+"-browser-action")?.area;';
(async () => {
  const prefs = { 'lying.lock.asked': true }; let f = await launch(process.argv[2], { prefs }); const profile = f.profile; await sleep(9000);
  const a = await f.js(L + 'for(const n of ["aa","bb","cc"])make(n);const before=bar();for(const n of ["aa","bb"])C.addWidgetToArea(n+"-browser-action","nav-bar");C.moveWidgetWithinArea("bb-browser-action",C.getPlacementOfWidget("lying-customize").position);await sleep(900);return [before,bar(),N.pinned().length]'); ok('new ones are not pinned by themselves, pins are remembered', a[0] === '' && a[1] === 'bb,aa' && a[2] === 2, a);
  await f.quit();
  // the toolbar loses them while Lying is closed
  let p = fs.readFileSync(profile + '/prefs.js', 'utf8'); const had = /uiCustomization\.state.*bb-browser-action/.test(p); p = p.split('\n').map(l => (l.includes('browser.uiCustomization.state') ? l.replaceAll('\\"aa-browser-action\\",', '').replaceAll(',\\"aa-browser-action\\"', '').replaceAll('\\"bb-browser-action\\",', '').replaceAll(',\\"bb-browser-action\\"', '') : l)).join('\n'); fs.writeFileSync(profile + '/prefs.js', p);
  f = await launch(process.argv[2], { profile, prefs }); await sleep(4000);
  const b = await f.js(L + 'const kept=N.pinned().length;await sleep(100);for(const n of ["aa","bb","cc"])make(n);await sleep(900);const o=C.getWidgetIdsInArea("nav-bar");return [kept,bar(),at("cc"),o.indexOf("bb-browser-action")<o.indexOf("lying-customize"),N.report()]'); ok('lost pins come back in the same place', had && b[0] === 2 && b[1] === 'bb,aa' && b[2] === 'unified-extensions-area' && b[3], b);
  const c = await f.js(L + 'C.addWidgetToArea("aa-browser-action",C.AREA_ADDONS);await sleep(900);return [bar(),N.pinned().length]'); ok('unpinning is respected, also right after starting', c.join() === 'bb,1', c); await sleep(6000); await f.quit();
  f = await launch(process.argv[2], { profile, prefs }); await sleep(9000);
  const d = await f.js(L + 'for(const n of ["aa","bb"])make(n);await sleep(900);return [bar(),at("aa")]'); ok('and stays unpinned after a restart', d.join() === 'bb,unified-extensions-area', d);
  const e = await f.js('return Services.console.getMessageArray().map(String).filter(m=>/lying/i.test(m)&&/error/i.test(m)&&!/warning/i.test(m))'); ok('no errors', !e.length, e);
  await f.quit(); console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error('FAIL', e); process.exit(1); });
