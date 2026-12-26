// node test/update-test.js <unpacked firefox> : click Update in the real browser, let the launcher install it, look again
const { launch } = require('./fox.js'), fs = require('fs'), http = require('http'), path = require('path'), crypto = require('crypto'), { execSync } = require('child_process');
const root = path.join(__dirname, '..'), T = fs.mkdtempSync('/tmp/upd-'), D = T + '/Lying', data = D + '/data', sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const ok = (n, v, i) => { console.log(v ? 'ok  ' : 'FAIL', n, v ? '' : JSON.stringify(i)); if (!v) fails++; };
(async () => {
  fs.mkdirSync(data, { recursive: true }); execSync(`cp -r "${process.argv[2]}" ${D}/firefox && "${root}/build.sh" ${D}/firefox && cd "${root}/launcher" && go build -o ${D}/Lying.exe .`);
  fs.writeFileSync(D + '/firefox/lying/version.txt', '2.0'); fs.writeFileSync(data + '/import-done', '');
  // the "new version" on the pretend GitHub: a changed title, version 9.1
  const N = T + '/new'; execSync(`mkdir -p ${N}/firefox && "${root}/build.sh" ${N}/firefox && cp ${D}/Lying.exe ${N}/`);
  fs.writeFileSync(N + '/firefox/lying/version.txt', '9.1'); fs.writeFileSync(N + '/firefox/lying/lying.sys.mjs', fs.readFileSync(N + '/firefox/lying/lying.sys.mjs', 'utf8').replace('title: "lying"', 'title: "updated"'));
  execSync(`cd ${N} && zip -qr ${T}/u.zip Lying.exe firefox`); const zip = fs.readFileSync(T + '/u.zip'); let sha = '0'.repeat(64), status = 404, api = 200, staleFile = false; const hits = [];
  const s = http.createServer((q, r) => { hits.push(q.url); r.setHeader('cache-control', 'no-store'); if (q.url === '/api' && api !== 200) { r.statusCode = api; return r.end(); } if (q.url !== '/api' && staleFile && q.url.endsWith('latest.json')) return r.end(JSON.stringify({ version: '2.0', sha256: sha })); if (status !== 200) { r.statusCode = status; return r.end(); } r.end(q.url.endsWith('latest.json') || q.url === '/api' ? JSON.stringify({ version: '9.1', sha256: sha, notes: 'Test' }) : q.url.endsWith('/Lying-9.1.zip') ? zip : ''); }); await new Promise(r => s.listen(0, r)); const url = `http://localhost:${s.address().port}/`;
  const prefs = { 'lying.updateUrl': url, 'lying.latestUrl': url + 'api', 'privacy.sanitize.sanitizeOnShutdown': false }, L = 'const {Lying:L}=ChromeUtils.importESModule("chrome://lying/content/lying.sys.mjs");const doc=()=>gBrowser.tabs[0].linkedBrowser.contentDocument;';
  let f = await launch(D + '/firefox', { profile: data, prefs }); await sleep(2500);
  ok('private or missing repository gives a calm message', await f.js(L + 'await L.checkUpdate();return !L.update&&L.updateState').then(x => /^Couldn't check/.test(x)));
  status = 200; staleFile = true; ok('sees a new version while the file link is still old', await f.js(L + 'await L.checkUpdate();return L.update?.version') === '9.1'); staleFile = false; api = 403; ok('still works when the API refuses', await f.js(L + 'L.update=null;await L.checkUpdate();return L.update?.version') === '9.1'); api = 200;
  const seen = await f.js(L + 'await L.checkUpdate();const b=doc().getElementById("update");return [L.version,L.update?.version,b.hidden,b.textContent]'); ok('update offered on the home page', seen.join() === '2.0,9.1,false,Update to 9.1', seen);
  ok('damaged download refused', /didn't download/.test(await f.js(L + 'await L.installUpdate(win);return L.updateState')) && !fs.existsSync(data + '/update/update.json'));
  sha = crypto.createHash('sha256').update(zip).digest('hex');
  if (process.env.SHOT) { await f.js(L + 'doc().defaultView.openDrawer();doc().getElementById("update-status").scrollIntoView({block:"center"});win.document.documentElement.removeAttribute("remotecontrol");await sleep(400)'); await f.shot(process.env.SHOT); }
  await f.js(L + 'gBrowser.selectedTab=gBrowser.addTrustedTab(args[0]+"mytab");await sleep(1500);await L.checkUpdate();win.setTimeout(()=>doc().getElementById("update").click(),200)', url);
  for (let i = 0; i < 60 && fs.readFileSync(D + '/firefox/lying/version.txt', 'utf8') !== '9.1'; i++) await sleep(250);
  ok('installed after one click', fs.readFileSync(D + '/firefox/lying/version.txt', 'utf8') === '9.1'); await sleep(6000);
  const pid = +(fs.readlinkSync(data + '/lock').split('+')[1]); let alive = true; try { process.kill(pid, 0); } catch { alive = false; } ok('browser came back by itself', alive && pid !== f.pid);
  ok('open tab came back', hits.filter(h => h === '/mytab').length === 2, hits);
  process.kill(pid); for (let i = 0; i < 40; i++) { try { process.kill(pid, 0); await sleep(200); } catch { break; } }
  f = await launch(D + '/firefox', { profile: data, prefs }); await sleep(2500);
  const r = await f.js(L + 'await L.checkUpdate();return [L.version,L.look.title,L.update,L.updateState]'); ok('new version is running', r[0] === '9.1' && r[1] === 'updated' && r[2] === null && /newest/.test(r[3]), r);
  await f.quit(); console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error('FAIL', e); process.exit(1); });
