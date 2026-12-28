// Tiny remote control for Firefox (Marionette protocol). launch(dir, opts) -> { js, async, shot, quit, pid }
const net = require('net'), { spawn } = require('child_process'), fs = require('fs'), path = require('path'), os = require('os');
let nextPort = 2900 + Math.floor(Math.random() * 3000);
// Deleted when the test ends: leftovers filled the whole disk once. KEEP=1 keeps them.
const litter = [];
exports.tidy = dir => { litter.push(dir); return dir; };
process.on('exit', () => { if (!process.env.KEEP) for (const d of litter) try { fs.rmSync(d, { recursive: true, force: true, maxRetries: 3 }); } catch {} });
exports.launch = async (dir, { profile, winProfile, prefs = {}, env = {}, online = false } = {}) => {
  if (!profile) { profile = fs.mkdtempSync(path.join(os.tmpdir(), 'fox-')); exports.tidy(profile); } const port = nextPort++;
  const all = { 'marionette.port': port, ...prefs };
  fs.writeFileSync(path.join(profile, 'user.js'), Object.entries(all).map(([k, v]) => `user_pref(${JSON.stringify(k)}, ${JSON.stringify(v)});`).join('\n'));
  const e = { ...process.env, MOZ_REMOTE_ALLOW_SYSTEM_ACCESS: '1', ...(dir.startsWith('wine:') ? {} : { HOME: profile }), TZ: 'America/New_York', ...env };
  for (const k of Object.keys(e)) if (!online && /_proxy$/i.test(k)) delete e[k];
  let log = ''; const wine = dir.startsWith('wine:'); // e.g. wine:C:\\L\\firefox runs the Windows build
  const p = spawn(wine ? 'wine' : path.join(dir, 'firefox'), [...(wine ? [dir.slice(5) + '\\firefox.exe'] : []), '--marionette', '--remote-allow-system-access', '-profile', winProfile ? winProfile : wine ? 'Z:' + profile.replaceAll('/', '\\') : profile, '-no-remote'], { env: e });
  p.stdout.on('data', d => log += d); p.stderr.on('data', d => log += d);
  let s; for (let i = 0; i < 250 && !s; i++) { s = await new Promise(r => { const c = net.connect(port, '127.0.0.1', () => r(c)); c.on('error', () => r(null)); }); if (!s) await new Promise(r => setTimeout(r, 200)); }
  if (!s) { p.kill(); throw Error('no connection\n' + log); }
  let buf = Buffer.alloc(0), id = 0; const wait = new Map();
  s.on('error', () => {});
  s.on('data', d => { buf = Buffer.concat([buf, d]); for (;;) { const i = buf.indexOf(58); if (i < 0) return; const n = +buf.subarray(0, i); if (buf.length < i + 1 + n) return; const m = JSON.parse(buf.subarray(i + 1, i + 1 + n)); buf = buf.subarray(i + 1 + n); if (Array.isArray(m)) { const w = wait.get(m[1]); wait.delete(m[1]); m[2] ? w[1](Error(m[2].message + '\n' + (m[2].stacktrace || '').slice(0, 300))) : w[0](m[3]?.value ?? m[3]); } } });
  const cmd = (name, a = {}) => new Promise((ok, no) => { wait.set(++id, [ok, no]); const t = JSON.stringify([0, id, name, a]); s.write(Buffer.byteLength(t) + ':' + t); });
  await cmd('WebDriver:NewSession', { capabilities: { alwaysMatch: { acceptInsecureCerts: true } } });
  await cmd('Marionette:SetContext', { value: 'chrome' });
  await cmd('WebDriver:SetTimeouts', { script: 40000 });
  const f = { pid: p.pid, profile, log: () => log, cmd,
    js: (script, ...args) => cmd('WebDriver:ExecuteAsyncScript', { script: `const done=arguments[arguments.length-1];(async(...args)=>{const win=Services.wm.getMostRecentWindow("navigator:browser"),{gBrowser,gURLBar}=win;const sleep=ms=>new Promise(r=>win.setTimeout(r,ms));${script}})(...[...arguments].slice(0,-1)).then(done,e=>done("ERR "+e+" "+e.stack))`, args, newSandbox: true }),
    shot: async file => fs.writeFileSync(file, Buffer.from(await cmd('WebDriver:TakeScreenshot', { full: false }), 'base64')),
    quit: async () => { f.js('Services.startup.quit(Ci.nsIAppStartup.eForceQuit)').catch(() => {}); await Promise.race([new Promise(r => p.on('exit', r)), new Promise(r => setTimeout(r, 8000))]); if (p.exitCode === null) { console.log('(had to be killed)'); p.kill('SIGKILL'); } } };
  await f.js('win.resizeTo(1280,800)').catch(() => {});
  if (prefs['lying.importOffered'] === undefined) await f.js('Services.prefs.setBoolPref("lying.importOffered",true);for(const b of gBrowser.browsers)b.contentDocument?.getElementById("bring")?.close()').catch(() => {});
  return f;
};
