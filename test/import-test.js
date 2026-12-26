// node test/import-test.js <regular firefox> <firefox with Lying> <linux build of launcher> <addon.xpi...>
const { launch } = require('./fox.js'), fs = require('fs'), http = require('http'), { spawnSync } = require('child_process');
const [rel, lying, exe, ...xpis] = process.argv.slice(2), T = fs.mkdtempSync('/tmp/imp-'), sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const ok = (n, v, i) => { console.log(v ? 'ok  ' : 'FAIL', n, v ? '' : JSON.stringify(i)); if (!v) fails++; };
(async () => {
  const s = http.createServer((q, r) => { r.setHeader('content-type', 'text/html'); r.setHeader('set-cookie', 'login=me; Max-Age=99999'); r.end('<title>x</title>'); }); await new Promise(r => s.listen(0, r)); const url = `http://localhost:${s.address().port}/`;
  const page = async (f, c) => { await f.cmd('Marionette:SetContext', { value: 'content' }); try { return await f.cmd('WebDriver:ExecuteAsyncScript', { script: `const done=arguments[0];(async()=>{${c}})().then(done,e=>done("ERR "+e))`, args: [], newSandbox: true, sandbox: 'default' }); } finally { await f.cmd('Marionette:SetContext', { value: 'chrome' }); } };
  const src = T + '/root/Profiles/abcd1234.default-release'; fs.mkdirSync(src, { recursive: true }); fs.writeFileSync(T + '/root/profiles.ini', '[Profile0]\nName=default-release\nIsRelative=1\nPath=Profiles/abcd1234.default-release\n');
  let f = await launch(rel, { profile: src, prefs: { 'xpinstall.signatures.required': true } }); await sleep(2000);
  console.log('setup', JSON.stringify(await f.js(`const {PlacesUtils}=ChromeUtils.importESModule("resource://gre/modules/PlacesUtils.sys.mjs");const {AddonManager:A}=ChromeUtils.importESModule("resource://gre/modules/AddonManager.sys.mjs");
    await PlacesUtils.bookmarks.insert({parentGuid:PlacesUtils.bookmarks.toolbarGuid,url:"https://bookmark.example/",title:"My bookmark"});
    const li=Cc["@mozilla.org/login-manager/loginInfo;1"].createInstance(Ci.nsILoginInfo);li.init("https://pw.example","https://pw.example",null,"someone","s3cret-pässword","","");await Services.logins.addLoginAsync(li);
    for(const x of args[0]){const file=Cc["@mozilla.org/file/local;1"].createInstance(Ci.nsIFile);file.initWithPath(x);const i=await A.getInstallForFile(file);await i.install()}
    await PlacesUtils.history.insert({url:"https://history.example/",visits:[{date:new Date()}]});return Services.appinfo.version`, xpis)));
  await f.js('gBrowser.selectedTab=gBrowser.tabs[0];gBrowser.selectedBrowser.fixupAndLoadURIString(args[0],{triggeringPrincipal:Services.scriptSecurityManager.getSystemPrincipal()});for(let i=0;i<50&&gBrowser.currentURI.spec!==args[0];i++)await sleep(200);await sleep(1000)', url);
  console.log('site', await page(f, 'localStorage.setItem("token","abc");return location.href+" "+localStorage.getItem("token")+" "+document.cookie')); await sleep(1500);
  const setExt = g => `const u=WebExtensionPolicy.getByID("addon@darkreader.org");gBrowser.selectedBrowser.fixupAndLoadURIString(u.getURL("ui/popup/index.html"),{triggeringPrincipal:Services.scriptSecurityManager.getSystemPrincipal()});await sleep(1500);return gBrowser.selectedBrowser.currentURI.spec`;
  await f.js(setExt()); console.log('ext', await page(f, `const w=window.wrappedJSObject;w.browser.storage.local.set(w.JSON.parse('{"lyingTest":42}'));await new Promise(r=>setTimeout(r,700));return document.title`));
  await sleep(500); await f.quit(); console.log('source files', fs.readdirSync(src).filter(x => /login|key4/.test(x)).join(' '));
  const before = fs.readFileSync(src + '/places.sqlite').length + fs.readFileSync(src + '/prefs.js', 'utf8');
  // Lying was already used once, like on the user's computer
  const D = T + '/Lying'; fs.mkdirSync(D + '/firefox', { recursive: true }); fs.copyFileSync(exe, D + '/Lying'); fs.chmodSync(D + '/Lying', 0o755); fs.writeFileSync(D + '/firefox/firefox', '#!/bin/sh\necho STARTED "$@"\n', { mode: 0o755 }); const ini = D + '/firefox/application.ini'; fs.writeFileSync(ini, '[App]\nVersion=100.0\n');
  const data = D + '/data'; fs.mkdirSync(data); f = await launch(lying, { profile: data }); await sleep(2000); await f.js('ChromeUtils.importESModule("chrome://lying/content/lying.sys.mjs").Lying.set({title:"mine"});await sleep(300)'); await f.quit();
  const run = (ans, ...a) => spawnSync(D + '/Lying', a, { encoding: 'utf8', env: { ...process.env, LYING_TEST_ROOT: T + '/root', LYING_TEST_ANSWER: ans } }).stdout;
  for (const d of [src, data]) fs.rmSync(d + '/lock', { force: true });
  ok('refuses a newer Firefox', /newer than Lying/.test(run('yes', '--import')) && !fs.readdirSync(data).some(x => /before-import/.test(x))); fs.copyFileSync(lying + '/application.ini', ini);
  fs.symlinkSync('x', src + '/lock'); ok('refuses while Firefox is open', /RETRY/.test(run('yes', '--import')) && !fs.readdirSync(data).some(x => /before-import/.test(x))); fs.unlinkSync(src + '/lock'); fs.rmSync(data + '/import-done', { force: true });
  const out = run('yes'); ok('offers import by itself after updating', /ASK/.test(out) && /INFO: Done/.test(out), out); ok('asks only once', !/ASK/.test(run('yes')));
  ok('real Firefox not changed', before === fs.readFileSync(src + '/places.sqlite').length + fs.readFileSync(src + '/prefs.js', 'utf8'));
  for (const round of ['', ' (after closing and reopening)']) {
    f = await launch(lying, { profile: data }); await sleep(4500);
    const r = await f.js(`const {PlacesUtils}=ChromeUtils.importESModule("resource://gre/modules/PlacesUtils.sys.mjs");const {AddonManager:A}=ChromeUtils.importESModule("resource://gre/modules/AddonManager.sys.mjs");const {Lying:L}=ChromeUtils.importESModule("chrome://lying/content/lying.sys.mjs");
      const o={v:Services.appinfo.version};o.bm=(await PlacesUtils.bookmarks.fetch({url:"https://bookmark.example/"}))?.title;o.hist=await PlacesUtils.history.hasVisits("https://history.example/");
      o.pw=(await Services.logins.getAllLogins()).map(l=>l.username+":"+l.password);o.cookie=Services.cookies.getCookiesFromHost("localhost",{}).map(c=>c.name+c.value);
      o.ext=(await A.getAddonsByTypes(["extension"])).filter(a=>!a.isBuiltin&&!a.isSystem).map(a=>a.id+" "+a.isActive);o.theme=Services.prefs.getStringPref("extensions.activeThemeID","");o.title=L.look.title;o.lying=win.document.documentElement.hasAttribute("lying");o.url=gBrowser.currentURI.spec;return o`);
    if (!round) console.log(JSON.stringify(r));
    ok('bookmarks' + round, r.bm === 'My bookmark', r.bm); ok('history' + round, r.hist); ok('passwords' + round, r.pw?.join() === 'someone:s3cret-pässword', r.pw); ok('site logins (cookies)' + round, r.cookie?.join() === 'loginme', r.cookie);
    ok('add-ons on' + round, ['addon@darkreader.org true', 'uBlock0@raymondhill.net true'].every(x => r.ext?.includes(x)), r.ext); ok('Lying look kept' + round, r.title === 'mine' && r.lying, r);
    await f.js('gBrowser.selectedBrowser.fixupAndLoadURIString(args[0],{triggeringPrincipal:Services.scriptSecurityManager.getSystemPrincipal()});await sleep(1500)', url);
    ok('site data' + round, (await page(f, 'return localStorage.getItem("token")')) === 'abc', await page(f, 'return location.href+" "+localStorage.length'));
    await f.js(setExt()); const e = await page(f, 'const w=window.wrappedJSObject;const x=await w.browser.storage.local.get("lyingTest");return String(x.lyingTest)'); ok('add-on settings' + round, /42/.test(e), e);
    if (!round) { const er = await f.js('return Services.console.getMessageArray().map(String).filter(m=>/lying|XPIDatabase|places.*error|corrupt/i.test(m)&&/error|corrupt/i.test(m)).slice(0,6)'); if (er.length) console.log('messages', er); }
    await f.quit();
  }
  console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error('FAIL', e); process.exit(1); });
