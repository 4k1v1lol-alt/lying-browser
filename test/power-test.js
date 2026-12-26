// node test/power-test.js <firefox with Lying>: background, engine warning, site separation, harder-to-recognize mode
const { launch } = require('./fox.js'), http = require('http'); let fails = 0;
const ok = (n, v, i) => { console.log(v ? 'ok  ' : 'FAIL', n, v ? '' : JSON.stringify(i)); if (!v) fails++; }, sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  let latest = '999.0'; const s = http.createServer((q, r) => { if (q.url === '/v') return r.end(JSON.stringify({ LATEST_FIREFOX_VERSION: latest })); r.setHeader('content-type', 'text/html'); r.end('<title>s</title><script>document.title=[navigator.hardwareConcurrency,Intl.DateTimeFormat().resolvedOptions().timeZone,!!document.createElement("canvas").getContext("webgl")].join()</script>'); }); await new Promise(r => s.listen(0, r)); const port = s.address().port;
  const f = await launch(process.argv[2], { prefs: { 'lying.engineUrl': `http://localhost:${port}/v`, 'lying.updateUrl': `http://localhost:${port}/none/` } }); await sleep(3000);
  const L = 'const {Lying:L}=ChromeUtils.importESModule("chrome://lying/content/lying.sys.mjs");const doc=()=>gBrowser.tabs[0].linkedBrowser.contentDocument;const v=()=>win.document.querySelector("#lying-back > video");win.focus();await sleep(100);';
  const p = await f.js(L + 'const o=[];L.set({savePower:false});await sleep(300);o.push(v().paused);L.set({savePower:true});L.onBattery=true;L.play(win);o.push(v().paused);L.onBattery=false;L.play(win);await sleep(100);o.push([v().paused,Services.focus.activeWindow===win]);return o');
  ok('moves; stops on battery', p[0] === false && p[1] === true, p); ok('moves again while Lying is in use', p[2][0] === !p[2][1], p);
  const e = await f.js(L + 'Services.prefs.clearUserPref("lying.engineBehindSince");await L.checkEngine();const a=doc().getElementById("engine").hidden;await L.checkEngine(Date.now()+4*86400000);return [a,doc().getElementById("engine").hidden]'); ok('warns only after Firefox stays behind for days', e.join() === 'true,false', e);
  latest = '100.0'; ok('no warning when up to date', await f.js(L + 'await L.checkEngine();return doc().getElementById("engine").hidden'));
  const pids = await f.js('for(const n of ["one","two","three"]){gBrowser.selectedTab=gBrowser.addTrustedTab(`http://${n}.localhost:${args[0]}/`);await sleep(1000)}return gBrowser.tabs.slice(1).map(t=>t.linkedBrowser.browsingContext.currentWindowGlobal.osPid)', port); ok('every site has its own process', new Set(pids).size === 3, pids);
  const t = on => f.js(L + `L.blendIn(${on});gBrowser.selectedTab=gBrowser.addTrustedTab("http://four.localhost:${port}/?${on}");await sleep(1500);return gBrowser.selectedBrowser.contentTitle`); const on = await t(true), off = await t(false);
  ok('harder to recognize mode', /,(UTC|Atlantic\/Reykjavik|GMT),false$/.test(on), on); ok('and off again', off.endsWith(',true') || off.split(',')[0] !== on.split(',')[0] || off !== on, [on, off]);
  const err = await f.js('return Services.console.getMessageArray().map(String).filter(m=>/chrome:\\/\\/lying/.test(m)&&/error/i.test(m))'); ok('no errors', !err.length, err);
  if (process.env.SHOT) { await f.js(L + 'gBrowser.selectedTab=gBrowser.tabs[0];doc().defaultView.openDrawer();doc().getElementById("engine-status").scrollIntoView({block:"center"});win.document.documentElement.removeAttribute("remotecontrol");await sleep(500)'); await f.shot(process.env.SHOT); }
  await f.quit(); console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error('FAIL', e); process.exit(1); });
