// node test/moving-test.js <firefox with Lying>: the background is really still moving after everyday things. Needs openbox and ImageMagick.
const { launch } = require('./fox.js'), http = require('http'), fs = require('fs'), { execSync, spawn } = require('child_process'); let fails = 0;
const ok = (n, v, i) => { console.log(v ? 'ok  ' : 'FAIL', n, v ? '' : JSON.stringify(i ?? '')); if (!v) fails++; }, sleep = ms => new Promise(r => setTimeout(r, ms));
const wm = spawn('openbox', [], { stdio: 'ignore' });
const grab = () => execSync('import -window root -crop 260x260+20+380 +repage -depth 8 gray:-', { maxBuffer: 1e8 });
const moves = async (tries = 14) => { let run = 0; for (let i = 0; i < tries; i++) { const a = grab(); await sleep(450); const b = grab(); let d = 0; for (let k = 0; k < a.length; k++) d += Math.abs(a[k] - b[k]); run = d / a.length > 0.25 ? run + 1 : 0; if (run === 3) return true; await sleep(150); } return false; };
const L = 'const {Lying:L}=ChromeUtils.importESModule("chrome://lying/content/lying.sys.mjs");const R=win.document.documentElement;';
(async () => {
  const s = http.createServer((q, r) => { if (q.url === '/v.webm') { r.setHeader('content-type', 'video/webm'); return r.end(fs.readFileSync(__dirname + '/../lying/blossom-light.webm')); } r.setHeader('content-type', 'text/html'); r.end('<video id=v src=/v.webm muted loop autoplay></video>'); }); await new Promise(r => s.listen(0, r)); const url = `http://127.0.0.1:${s.address().port}/`;
  await sleep(800); const f = await launch(process.argv[2], { prefs: { 'dom.security.https_only_mode': false, 'lying.lock.asked': true, 'full-screen-api.allow-trusted-requests-only': false, 'full-screen-api.warning.timeout': 0 } }); await sleep(5000);
  const content = async script => { await f.cmd('Marionette:SetContext', { value: 'content' }); try { return await f.cmd('WebDriver:ExecuteAsyncScript', { script, args: [] }); } finally { await f.cmd('Marionette:SetContext', { value: 'chrome' }); } };
  const home = () => f.js('win.openTrustedLinkIn("chrome://lying/content/home.html","current");await sleep(900)');
  ok('after starting', await moves());
  await f.js('win.openTrustedLinkIn(args[0],"current");await sleep(1500)', url); await content('const d=arguments[0];document.getElementById("v").requestFullscreen().then(()=>d(1),e=>d(String(e)))'); await sleep(1500); await content('const d=arguments[0];document.exitFullscreen().then(()=>d(1),e=>d(String(e)))'); await sleep(1200); await home(); ok('after a full-screen movie', await moves());
  await f.js('win.fullScreen=true;await sleep(1200);win.fullScreen=false;await sleep(1200)'); ok('after F11', await moves());
  await f.js('win.minimize();await sleep(1200);win.restore();await sleep(1500)'); ok('after minimizing', await moves());
  const o = spawn('xmessage', ['-geometry', '200x60+900+20', 'another app'], { stdio: 'ignore' }); await sleep(1500); execSync('xdotool search --class xmessage windowactivate 2>/dev/null || true'); await sleep(1200); ok('while using another app next to it', await moves(6)); o.kill(); await sleep(800); await f.js('win.focus();await sleep(500)'); ok('and after coming back', await moves());
  await f.js('for(let i=0;i<6;i++){win.PanelUI.show();await sleep(120);win.PanelUI.hide();const t=gBrowser.addTrustedTab("chrome://lying/content/home.html");gBrowser.selectedTab=t;await sleep(100);gBrowser.removeTab(t);await sleep(60)}'); ok('after menus and fast tab switching', await moves());
  await f.js(L + 'for(let i=0;i<9;i++){L.look.motion=i%2===1?true:false;L.play(win);await sleep(i*7)}L.read();L.play(win);await sleep(600)'); ok('after pausing and resuming quickly', await moves());
  await f.js('const {Stream:T}=ChromeUtils.importESModule("chrome://lying/content/stream.sys.mjs");T.toggle();await sleep(700);T.toggle();await sleep(700)'); ok('after Streamer Mode', await moves());
  await f.js('const {Lock:K}=ChromeUtils.importESModule("chrome://lying/content/lock.sys.mjs");await K.set("hunter22");K.lock();await sleep(900);K.unlock();await sleep(900);K.clear()'); ok('after the password screen', await moves());
  await f.js(L + 'L.set({dim:30});await sleep(300);L.set({accent:"#e0303c"});await sleep(700)'); ok('after changing the look', await moves());
  await f.js('Services.prefs.setIntPref("lying.memoryLimit",60);' + L + 'await L.guardMemory();await sleep(1500);await L.guardMemory();await sleep(1500)'); ok('when memory is tight', await moves()); await f.js('Services.prefs.clearUserPref("lying.memoryLimit")');
  const pid = await f.js('return (await ChromeUtils.requestProcInfo()).children.find(c=>c.type==="file")?.pid??0'); if (pid > 0) process.kill(pid, 'SIGKILL'); ok('has its own process', pid > 0, pid); await sleep(4000); ok('after its process crashed', await moves(25));
  const p2 = await f.js('return (await ChromeUtils.requestProcInfo()).children.find(c=>c.type==="file")?.pid??0'); if (!(p2 > 0)) throw Error('no background process'); process.kill(p2, 'SIGSTOP'); await sleep(14000); process.kill(p2, 'SIGCONT'); await sleep(500); ok('after its process hung', await moves(25));
  const w = await f.js('const w=win.OpenBrowserWindow();await sleep(3500);w.close();await sleep(900);win.focus();return 1'); ok('after opening and closing another window', await moves(), w);
  const lg = await f.js(L + 'return L.videoLog.length'); ok('repaired only when it was really broken', lg >= 1 && lg <= 3, lg);
  await f.quit(); wm.kill(); console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error('FAIL', e); wm.kill(); process.exit(1); });
