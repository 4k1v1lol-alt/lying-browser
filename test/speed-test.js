// node test/speed-test.js <firefox with Lying>: lookup choice and speed report
const { launch } = require('./fox.js'), http = require('http'); let fails = 0;
const ok = (n, v, i) => { console.log(v ? 'ok  ' : 'FAIL', n, v ? '' : JSON.stringify(i)); if (!v) fails++; }, sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const delay = { slow: 120, fast: 15, awful: 500 }; const s = http.createServer((q, r) => { const k = q.url.split(/[/?]/)[1]; if (k === 'bad') { r.statusCode = 500; return r.end(); } if (delay[k]) return setTimeout(() => r.end('x'), delay[k]); setTimeout(() => { r.setHeader('content-type', 'text/html'); r.end('<title>s</title>hi'); }, 80); }); await new Promise(r => s.listen(0, r)); const u = `http://localhost:${s.address().port}/`;
  const f = await launch(process.argv[2], { prefs: { 'lying.dnsServices': JSON.stringify({ A: u + 'slow', B: u + 'fast', C: u + 'bad' }), 'lying.updateUrl': u + 'none/', 'lying.latestUrl': u + 'none/' } }); await sleep(6000);
  const L = 'const {Lying:L}=ChromeUtils.importESModule("chrome://lying/content/lying.sys.mjs");const P=Services.prefs;';
  const a = await f.js(L + 'return [L.dns.name,P.getStringPref("network.trr.uri"),P.getIntPref("network.trr.mode"),P.prefHasUserValue("network.trr.uri")]'); ok('picks the fastest lookup service', a[0] === 'B' && a[1].endsWith('/fast') && a[2] === 2 && !a[3], a);
  const b = await f.js(L + 'P.setStringPref("lying.dnsServices",args[0]);await L.pickDns();return [L.dns.name,P.getIntPref("network.trr.mode")]', JSON.stringify({ A: u + 'awful', C: u + 'bad' })); ok('uses the PC\'s own when none is usable', b.join() === ',5', b);
  await f.js('for(const n of ["a","b"]){gBrowser.selectedTab=gBrowser.addTrustedTab(args[0].replace("localhost",n+".localhost"));await sleep(1200)}const w=win.OpenBrowserWindow();await sleep(3000);w.gBrowser.selectedTab=w.gBrowser.addTrustedTab(args[0]);await sleep(1200);w.close()', u);
  const r = await f.js(L + 'return L.speedReport()'); console.log(r); ok('speed report', (r.match(/answer (7|8|9)\d,/g) || []).length === 3 && !/localhost/.test(r), r);
  const e = await f.js('return Services.console.getMessageArray().map(String).filter(m=>/chrome:\\/\\/lying/.test(m)&&/error/i.test(m))'); ok('no errors', !e.length, e);
  await f.quit(); console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error('FAIL', e); process.exit(1); });
