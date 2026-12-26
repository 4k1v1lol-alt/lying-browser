// Brings bookmarks, passwords, add-ons, logins and more from another Firefox or an older Lying folder.
// Only reads from there. Everything is copied to data/in first; startup-import.js moves it into place at
// the next start, before anything has the files open.
const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, { PlacesUtils: "resource://gre/modules/PlacesUtils.sys.mjs", Sqlite: "resource://gre/modules/Sqlite.sys.mjs" });
const { join, parent, filename, profileDir } = PathUtils;

// Left out on purpose: Firefox Account sign-in (two browsers would fight over it), caches, search engines.
const WANTED = ["places.sqlite", "favicons.sqlite", "logins.db", "key4.db", "cert9.db", "cookies.sqlite", "formhistory.sqlite", "storage-sync-v2.sqlite", "webappsstore.sqlite"].flatMap(f => [f, f + "-wal"])
  .concat(["bookmarkbackups", "logins.json", "logins-backup.json", "autofill-profiles.json", "permissions.sqlite", "content-prefs.sqlite", "containers.json", "handlers.json", "persdict.dat",
    "extensions", "extensions.json", "extension-preferences.json", "extension-settings.json", "browser-extension-data", "storage", "storage.sqlite", "sessionstore.jsonlz4", "sessionstore-backups"]);
const FORGIVING = new Set(["storage", "sessionstore-backups", "bookmarkbackups"]); // one unreadable website file shouldn't stop everything
const TAKE = /^(extensions\.webextensions\.(uuids|ExtensionStorageIDB\.migrated\..*)|privacy\.userContext\..*|signon\.(rememberSignons|autofillForms)|browser\.download\.(dir|folderList|useDownloadDir))$/;
const DROP = /^(extensions\.(lastAppVersion|lastAppBuildId|lastPlatformVersion|databaseSchema)|privacy\.sanitize\.(pending|sanitizeOnShutdown)|lying\.(justImported|importOffered|shortcut)|browser\.startup\.homepage_override\..*)$/;
const LINE = /^user_pref\("([^"]+)", (.*)\);\s*$/;
const SKIP = new Set(["windows", "program files", "program files (x86)", "programdata", "appdata", "system volume information", "node_modules", ".git", "$recycle.bin", "proc", "sys", "dev"]);

const list = d => IOUtils.getChildren(d).catch(() => []);
const stat = p => IOUtils.stat(p).catch(() => null);
const has = async p => !!(await stat(p));
const dir = key => { try { return Services.dirsvc.get(key, Ci.nsIFile).path; } catch { return null; } };

export const Import = {
  skipped: 0,
  async lastUsed(p) {
    let t = 0;
    for (const f of ["places.sqlite", "places.sqlite-wal", "cookies.sqlite", "prefs.js"]) t = Math.max(t, (await stat(join(p, f)))?.lastModified ?? 0);
    return t;
  },
  // Counted in a throwaway copy, so the original is never opened. null = couldn't tell.
  async count(p, file, sql) {
    const tmp = join(PathUtils.tempDir, `lying-count-${Date.now()}-${Math.floor(Math.random() * 1e6)}.sqlite`);
    let db;
    try {
      await IOUtils.copy(join(p, file), tmp);
      if (await has(join(p, file + "-wal"))) await IOUtils.copy(join(p, file + "-wal"), tmp + "-wal");
      db = await lazy.Sqlite.openConnection({ path: tmp });
      return (await db.execute(sql))[0].getResultByIndex(0);
    } catch (e) { console.warn("Lying count", file, e); return null; }
    finally { await db?.close(); for (const s of ["", "-wal", "-shm"]) await IOUtils.remove(tmp + s, { ignoreAbsent: true }).catch(() => {}); }
  },
  async passwords(p) {
    const old = await IOUtils.readJSON(join(p, "logins.json")).then(j => j.logins?.length ?? 0).catch(() => 0);
    const now = (await has(join(p, "logins.db"))) ? await this.count(p, "logins.db", "SELECT (SELECT count(*) FROM loginsL WHERE is_deleted = 0) + (SELECT count(*) FROM loginsM WHERE is_overridden = 0)") : 0;
    return Math.max(old, now ?? 0);
  },
  async describe(path, kind) {
    if (path === profileDir || !(await has(join(path, "places.sqlite")))) return null;
    return { path, kind, used: await this.lastUsed(path), passwords: await this.passwords(path),
      bookmarks: await this.count(path, "places.sqlite", "SELECT count(*) FROM moz_bookmarks b JOIN moz_places p ON b.fk = p.id WHERE b.type = 1 AND substr(p.url, 1, 4) = 'http'") };
  },
  // Every Firefox profile, and every older Lying folder on this computer
  async find() {
    const test = JSON.parse(Services.prefs.getStringPref("lying.importRoots", "null")), found = new Map(), add = async (p, k) => { if (!found.has(p)) { const d = await this.describe(p, k); if (d) found.set(p, d); } };
    const win = Services.appinfo.OS === "WINNT", env = n => Services.env.get(n), roots = test?.firefox ?? [];
    if (win) {
      roots.push(join(env("APPDATA"), "Mozilla", "Firefox"));
      for (const p of await list(join(env("LOCALAPPDATA"), "Packages"))) if (/^Mozilla\.Firefox/i.test(filename(p))) roots.push(join(p, "LocalCache", "Roaming", "Mozilla", "Firefox"));
    }
    for (const r of roots) for (const p of await list(join(r, "Profiles"))) await add(p, "firefox");

    const end = Date.now() + 20000, seen = new Set();
    const look = async (d, deep, bin) => {
      if (!d || seen.has(d) || Date.now() > end) return;
      seen.add(d);
      const data = join(d, "data");
      if (await has(join(data, "places.sqlite")) && await has(join(data, "prefs.js"))) await add(data, bin ? "bin" : "lying");
      if (!deep) return;
      for (const c of await list(d)) if (!SKIP.has(filename(c).toLowerCase()) && filename(c) !== "firefox" && (await stat(c))?.type === "directory") await look(c, deep - 1, bin);
    };
    const mine = parent(parent(dir("GreD"))); // the folder our own folder is in
    for (const d of test?.search ?? [mine, parent(mine) ?? null, dir("Desk"), dir("DfltDwnld"), dir("Docs")]) { seen.delete(d); await look(d, 4); }
    if (win) {
      for (let i = 0; i < 26; i++) {
        const drive = String.fromCharCode(65 + i) + ":\\";
        if (!(await has(drive))) continue;
        for (const sid of await list(drive + "$Recycle.Bin")) for (const r of await list(sid)) if (/^\$R/i.test(filename(r))) await look(r, 2, true);
        await look(drive, 5);
      }
    }
    // Empty leftovers only get in the way when there's something real to pick
    const all = [...found.values()], real = all.filter(d => d.bookmarks || d.passwords || d.bookmarks === null);
    const much = d => (d.bookmarks ?? 0) + d.passwords;
    return (real.length ? real : all).sort((a, b) => much(b) - much(a) || b.used - a.used);
  },
  // Nothing here yet? Then it's worth offering.
  async empty() {
    try {
      const db = await lazy.PlacesUtils.promiseDBConnection(), n = (await db.execute("SELECT count(*) FROM moz_bookmarks WHERE type = 1"))[0].getResultByIndex(0);
      return n < 1 && !(await Services.logins.getAllLogins()).length;
    } catch { return false; }
  },
  async inUse(p) { // Windows keeps parent.lock shut while that browser is open
    if (Services.appinfo.OS !== "WINNT" || !(await has(join(p, "parent.lock")))) return false;
    try { await IOUtils.read(join(p, "parent.lock"), { maxBytes: 1 }); return false; } catch { return true; }
  },
  async major(p) { return parseInt((await IOUtils.readUTF8(join(p, "compatibility.ini")).catch(() => "")).match(/LastVersion=(\d+)/)?.[1] ?? 0); },

  async bring(source, tell) {
    const from = source.path, tmp = join(profileDir, "in");
    if (await this.inUse(from)) throw new Error(source.kind === "firefox" ? "Firefox is open. Close all of its windows, then click it again." : "That Lying is still open. Close it, then click it again.");
    if ((await this.major(from)) > parseInt(Services.appinfo.version)) throw new Error("That Firefox is newer than Lying. Update Lying's Firefox first: menu, Help, About Lying.");
    this.skipped = 0;
    await IOUtils.remove(tmp, { recursive: true, ignoreAbsent: true });
    await IOUtils.makeDirectory(tmp);
    try {
      const names = source.kind === "firefox" ? WANTED : WANTED.concat((await list(from)).map(filename).filter(n => /^wallpaper-\d+\./.test(n))), jobs = [];
      const walk = async (rel, soft) => {
        const p = join(from, ...rel), s = await IOUtils.stat(p).catch(e => { if (rel.length > 1 && !soft) throw e; return null; });
        if (!s) return;
        if (s.type !== "directory") return void jobs.push([rel, soft]);
        if (rel[0] === "storage" && (rel[1] === "temporary" || (rel.length === 4 && rel[1] === "default" && rel[3] === "cache" && !rel[2].startsWith("moz-extension")))) return; // websites' cached files
        await IOUtils.makeDirectory(join(tmp, ...rel));
        for (const c of await list(p)) await walk([...rel, filename(c)], soft);
      };
      for (const n of names) await walk([n], FORGIVING.has(n));
      let done = 0;
      const work = async () => {
        for (let j; (j = jobs.pop()); ) {
          const [rel, soft] = j;
          for (let i = 0; ; i++) {
            try { await IOUtils.copy(join(from, ...rel), join(tmp, ...rel)); break; }
            catch (e) { if (i < 3) await new Promise(r => ChromeUtils.idleDispatch(r, { timeout: 200 })); else if (soft) { this.skipped++; break; } else throw e; }
          }
          if (++done % 20 === 0) tell(done, done + jobs.length);
        }
      };
      await Promise.all(Array.from({ length: 6 }, work));
      if (!(await has(join(tmp, "places.sqlite")))) throw new Error("The bookmarks couldn't be copied.");
      await IOUtils.writeJSON(join(tmp, "settings.json"), await this.prefs(from, source.kind === "firefox"));
      await IOUtils.writeUTF8(join(tmp, "ready"), ""); // last: a half-finished copy is never used
    } catch (e) { await IOUtils.remove(tmp, { recursive: true, ignoreAbsent: true }); throw e; }
  },
  // Settings to carry over: a few from Firefox, or everything from another Lying
  async prefs(from, firefox) {
    const set = {};
    for (const l of (await IOUtils.readUTF8(join(from, "prefs.js")).catch(() => "")).split(/\r?\n/)) {
      const m = l.match(LINE);
      if (m && !DROP.test(m[1]) && (!firefox || TAKE.test(m[1]))) try { set[m[1]] = JSON.parse(m[2]); } catch {}
    }
    Object.assign(set, { "privacy.sanitize.sanitizeOnShutdown": false, "lying.importOffered": true }, firefox ? { "lying.justImported": true } : {});
    return { set, clear: ["extensions.lastAppVersion", "extensions.lastAppBuildId", "extensions.lastPlatformVersion", "extensions.databaseSchema", "privacy.sanitize.pending"] };
  },
  restart() {
    Services.appinfo.invalidateCachesOnRestart();
    Services.startup.quit(Ci.nsIAppStartup.eAttemptQuit | Ci.nsIAppStartup.eRestart);
  },
};
