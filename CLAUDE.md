# Working on Lying

- **Pushing `updates/` to `main` ships to the owner's computer.** Never push a release that hasn't passed the tests.
- Release: `./release.sh 2.4 "One short sentence on what changed"`, then commit everything and push. The version must go up. Needs Go and Node.
- `updates/latest.json` holds the SHA-256 of the zip. Always make both with `release.sh`, never by hand.
- An update can only replace the paths in `parts` in `launcher/update.go`. Never add Firefox's own files or `data/`. Firefox updates itself.
- Never commit Firefox binaries or anyone's `data` folder: the repository is meant to be public.
- Test on Linux with the current Firefox release from download.mozilla.org, unpacked (tests need a display, e.g. `xvfb-run -a -s "-screen 0 1280x800x24"`):
  - `./build.sh <copy of firefox>` then `node test/test.js <that copy>`
  - `node test/update-test.js <plain firefox>` for the updater
  - `node test/import-test.js <plain firefox> <copy with Lying> <linux build of launcher> <darkreader.xpi> <ublock.xpi>` for the importer
- The base is regular Firefox, not ESR: an older base can't read site data imported from the owner's Firefox.
- In `home.js`, load `lying.sys.mjs` with `ChromeUtils.importESModule`; a normal `import` gets a separate copy.
- The moving background is one `<video>` behind the whole browser window (`backdrop()` in `lying.sys.mjs`). The home page is see-through; the video keeps playing on websites unless `everywhere` is off, and pauses when minimized, covered or behind a full-screen video.
- Opening `Lying.exe` from an extracted update zip installs it into the Lying folder it finds nearby (`launcher/install.go`).
- Test `Lying.exe` itself with Wine (`apt-get update && apt-get install wine64 wine xdotool`) before releasing launcher changes. Run it with `env -i` (this container's environment crashes Wine) and a stand-in `firefox.exe` that holds `data\parent.lock`.
- The real Windows build also runs in Wine with the `MOZ_DISABLE_*_SANDBOX=1` variables set and `gfx.webrender.software` on, which is enough to check windows and icons.
- `brandWindow()` must stay synchronous and run before a window is shown, or Firefox's icon flashes.
- Default browser: `Lying.exe` registers itself under HKCU at every start (`launcher/default_windows.go`) and Windows opens links with `Lying.exe --open "<link>"`. Links come from any program, so keep `openArgs()` strict. Windows only lets the person pick the default, so `--default` opens its settings page; don't try to get around that.
