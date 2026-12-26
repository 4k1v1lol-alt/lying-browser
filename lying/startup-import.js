/* Runs from mozilla.cfg when data/in is ready: before Firefox opens any of the data. */
/* globals profile, Services */
{
  const at = (...n) => { const f = profile.clone(); n.forEach(x => f.append(x)); return f; };
  const names = []; const e = at("in").directoryEntries;
  while (e.hasMoreElements()) { const n = e.nextFile.leafName; if (n !== "ready" && n !== "settings.json" && n !== "retried") names.push(n); }
  e.close(); // Windows won't remove a folder that is still being listed
  // files that belong to the old data and would clash with the new
  const stale = ["addonStartup.json.lz4", "startupCache", ...["places", "cookies", "favicons", "formhistory", "key4", "cert9", "logins", "webappsstore", "storage-sync-v2"].flatMap(n => ["-wal", "-shm", "-journal"].map(s => n + (/key4|cert9|logins/.test(n) ? ".db" : ".sqlite") + s)), "logins.json", "logins-backup.json", "logins.db", "extensions", "extensions.json", "storage", "storage.sqlite", "sessionstore.jsonlz4", "sessionstore-backups"];
  const old = "before-import-" + Date.now(), done = [];
  // Just after a restart, the old browser (or an antivirus) can hold files for a few seconds more
  const end = Date.now() + 12000;
  const patiently = f => { for (;;) try { return f(); } catch (err) { if (Date.now() > end) throw err; const t = Date.now() + 150; while (Date.now() < t); } };
  let now = "";
  const move = (file, folder) => { now = file.path; const back = file.parent, name = file.leafName; patiently(() => file.moveTo(folder, name)); done.push(() => { const f = folder.clone(); f.append(name); f.moveTo(back, name); }); };
  at("in", "ready").remove(false);
  try {
    at(old).create(Ci.nsIFile.DIRECTORY_TYPE, 0o700);
    for (const n of new Set([...names, ...stale])) if (at(n).exists()) move(at(n), at(old));
    for (const n of names) move(at("in", n), profile);
    // Firefox has already read its settings by now, so change them where it keeps them
    const { set, clear } = JSON.parse(Components.utils.readUTF8File(at("in", "settings.json"))), P = Services.prefs;
    for (const n of clear) P.clearUserPref(n);
    for (const [n, v] of Object.entries(set)) try { typeof v === "string" ? P.setStringPref(n, v) : typeof v === "boolean" ? P.setBoolPref(n, v) : P.setIntPref(n, v); } catch (err) { Components.utils.reportError(err); }
  } catch (err) {
    for (const undo of done.reverse()) try { undo(); } catch (x) { Components.utils.reportError(x); }
    try { // so the reason can be read later
      const o = Components.classes["@mozilla.org/network/file-output-stream;1"].createInstance(Ci.nsIFileOutputStream), s = `${now}\n${err}\n`;
      o.init(at("import-error.txt"), 0x02 | 0x08 | 0x20, 0o600, 0); o.write(s, s.length); o.close();
    } catch (x) { Components.utils.reportError(x); }
    // one more go at the next start, then leave it
    if (!at("in", "retried").exists()) for (const n of ["retried", "ready"]) at("in", n).create(Ci.nsIFile.NORMAL_FILE_TYPE, 0o600);
    throw err;
  }
  try { at("in").remove(true); } catch (err) { Components.utils.reportError(err); } // only leftovers by now
}
