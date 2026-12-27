// node test/intro-test.js <firefox with Lying>: the opening animation
const { launch } = require('./fox.js'), fs = require('fs'), os = require('os'), path = require('path'); let fails = 0;
const ok = (n, v, i) => { console.log(v ? 'ok  ' : 'FAIL', n, v ? '' : JSON.stringify(i)); if (!v) fails++; }, sleep = ms => new Promise(r => setTimeout(r, ms));
const L = 'const {Lying:L}=ChromeUtils.importESModule("chrome://lying/content/lying.sys.mjs");const R=win.document.documentElement,D=()=>gBrowser.tabs[0].linkedBrowser.contentDocument,S=()=>[R.getAttribute("ly-intro"),D().documentElement.className,!!D().querySelector(".ink"),D().getElementById("title").textContent.trim()].join("|"),play=()=>{L.curtain(win,true);D().defaultView.playIntro()};';
(async () => {
  let f = await launch(process.argv[2], { prefs: { 'browser.startup.homepage': 'chrome://lying/content/home.html', 'browser.startup.page': 1 } }); await sleep(6500);
  ok('finished and cleaned up after starting', await f.js(L + 'return S()') === '||false|lying', await f.js(L + 'return S()'));
  const a = await f.js(L + 'play();await sleep(900);const mid=S(),o=win.getComputedStyle(win.document.getElementById("navigator-toolbox")).opacity;await sleep(5000);return [mid,o,S(),win.getComputedStyle(win.document.getElementById("navigator-toolbox")).opacity]'); ok('writes, then shows everything', a[0].startsWith('down|intro|true|') && a[1] === '0' && a[2] === '||false|lying' && a[3] === '1', a);
  const b = await f.js(L + 'play();await sleep(400);win.dispatchEvent(new win.KeyboardEvent("keydown",{key:"a"}));await sleep(100);const s=S();await sleep(1800);return [s,S()]'); ok('any key skips it', b[0].startsWith('up|intro-end|false') && b[1] === '||false|lying', b);
  const c = await f.js(L + 'L.set({title:"hello"});await sleep(200);play();await sleep(700);const s=S(),w=D().getElementById("title").className;await sleep(3500);return [s,w,S()]'); ok('works with other words', c[1] === 'sweep' && c[2] === '||false|hello', c);
  const d = await f.js(L + 'L.curtain(win,true);await sleep(5400);const s=R.getAttribute("ly-intro");await sleep(1700);return [s,R.getAttribute("ly-intro")]'); ok('can never stay dark', d.join() === 'up,', d);
  const e = await f.js(L + 'const w=win.OpenBrowserWindow();await sleep(1200);const s=w.document.documentElement.getAttribute("ly-intro");w.close();return s'); ok('only the first window', e === null || e?.value === null, e);
  const x = await f.js('return Services.console.getMessageArray().map(String).filter(m=>/chrome:\\/\\/lying/.test(m)&&/error/i.test(m))'); ok('no errors', !x.length, x);
  await f.quit(); console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error('FAIL', e); process.exit(1); });
