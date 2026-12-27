// node test/lock-test.js <firefox with Lying>: the password screen
const { launch } = require('./fox.js'); let fails = 0;
const ok = (n, v, i) => { console.log(v ? 'ok  ' : 'FAIL', n, v ? '' : JSON.stringify(i)); if (!v) fails++; }, sleep = ms => new Promise(r => setTimeout(r, ms));
const L = 'const {Lock:K}=ChromeUtils.importESModule("chrome://lying/content/lock.sys.mjs");const R=win.document.documentElement,G=i=>win.document.getElementById(i),until=async f=>{for(let i=0;i<80&&!f();i++)await sleep(100);return !!f()},tryPw=async p=>{G("ly-lock-pw").value=p;G("ly-lock").querySelector("form").requestSubmit();await sleep(100);await until(()=>!K.locked||/Wrong|Too many/.test(G("ly-lock-msg")?.textContent));return K.locked};';
(async () => {
  const f = await launch(process.argv[2]); await sleep(2500);
  ok('off until a password is set', (await f.js(L + 'K.lock();return [K.on,K.locked]')).join() === 'false,false');
  const a = await f.js(L + 'await K.set("hunter22");const s=Services.prefs.getStringPref("lying.lock.hash");return [K.on,s.includes("hunter22"),K.locked]'); ok('password saved, not in plain text', a.join() === 'true,false,false', a);
  const b = await f.js(L + 'K.lock();await sleep(300);const v=e=>win.getComputedStyle(e).visibility;return [K.locked,v(G("navigator-toolbox")),v(G("urlbar")),v(G("browser")),win.document.activeElement.id]'); ok('covers everything', b.join() === 'true,hidden,hidden,hidden,ly-lock-pw', b);
  const c = await f.js(L + 'const n=gBrowser.tabs.length;const U=win.windowUtils,k=(key,o={})=>{const e=new win.KeyboardEvent("keydown",{key,bubbles:true,cancelable:true,...o});G("ly-lock-pw").dispatchEvent(e);return e.defaultPrevented};return [k("t",{ctrlKey:true}),k("F12"),k("l",{ctrlKey:true}),k("Tab",{ctrlKey:true}),k("a"),k("Enter"),gBrowser.tabs.length===n]'); ok('shortcuts blocked, typing works', c.join() === 'true,true,true,true,false,false,true', c);
  const d = await f.js(L + 'const w=win.OpenBrowserWindow();await until(()=>w.document.getElementById("ly-lock"));const r=w.document.documentElement.hasAttribute("ly-locked");w.close();return r'); ok('new windows are locked too', d === true, d);
  ok('wrong password stays locked', await f.js(L + 'return await tryPw("nope")') === true);
  ok('right password opens', await f.js(L + 'return await tryPw("hunter22")') === false);
  const e = await f.js(L + 'await sleep(600);return [R.hasAttribute("ly-locked"),!!G("ly-lock"),win.getComputedStyle(G("navigator-toolbox")).visibility]'); ok('everything is back', e.join() === 'false,false,visible', e);
  const g = await f.js(L + 'K.last=Date.now()-9*60000;K.tick();const x=K.locked;K.last=Date.now()-11*60000;K.tick();const y=K.locked;await tryPw("hunter22");return [x,y,K.locked]'); ok('locks after 10 minutes, not 9', g.join() === 'false,true,false', g);
  const h = await f.js(L + 'const P=Services.prefs,now=Math.floor(Date.now()/1000),t=(a,b)=>(P.setStringPref("lying.lock.last",a+","+b),K.needed());const r=[t(now-60,K.boot()),t(now-700,K.boot()),t(now-60,K.boot()-5000),t(now+9999,K.boot()),t(0,0)];K.remember();return r'); ok('asks after the PC restarts or a long break, not on a quick reopen', h.join() === 'false,true,true,true,true', h);
  const i = await f.js(L + 'K.lock();for(let i=0;i<5;i++)await tryPw("bad"+i);await sleep(200);const w=K.waitLeft(),still=await K.check("hunter22");Services.prefs.clearUserPref("lying.lock.wrong");return [w>20&&w<=30,still,K.locked]'); ok('waits after 5 wrong tries', i.join() === 'true,false,true', i);
  const j = await f.js(L + 'Services.prefs.setStringPref("lying.lock.hash","{oops");const r=[K.on,await K.check("x")];K.clear();K.unlock();return r'); ok('a damaged password file does not open it', j.join() === 'true,false', j);
  const x = await f.js('return Services.console.getMessageArray().map(String).filter(m=>/chrome:\\/\\/lying/.test(m)&&/error/i.test(m)&&!/warning/i.test(m))'); ok('no errors', !x.length, x);
  await f.quit(); console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error('FAIL', e); process.exit(1); });
