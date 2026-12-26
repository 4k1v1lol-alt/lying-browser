package main

import (
	"bufio"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"time"
)

// What gets copied. Left out on purpose: Firefox Account sign-in (two browsers would fight over
// one sync identity), caches, search engines, and settings that would undo Lying's own.
var wanted = []string{
	"places.sqlite", "places.sqlite-wal", "favicons.sqlite", "favicons.sqlite-wal", "bookmarkbackups",
	"logins.json", "logins-backup.json", "logins.db", "logins.db-wal", "key4.db", "key4.db-wal", "cert9.db", "cert9.db-wal",
	"cookies.sqlite", "cookies.sqlite-wal", "formhistory.sqlite", "formhistory.sqlite-wal", "autofill-profiles.json",
	"permissions.sqlite", "content-prefs.sqlite", "containers.json", "handlers.json", "persdict.dat",
	"extensions", "extensions.json", "extension-preferences.json", "extension-settings.json", "browser-extension-data",
	"storage-sync-v2.sqlite", "storage-sync-v2.sqlite-wal", "storage", "storage.sqlite", "webappsstore.sqlite", "webappsstore.sqlite-wal",
	"sessionstore.jsonlz4", "sessionstore-backups",
}

// Rebuilt by the browser; stale copies would confuse it.
var stale = []string{"addonStartup.json.lz4", "startupCache", "compatibility.ini", "places.sqlite-shm", "cookies.sqlite-shm", "favicons.sqlite-shm"}

var prefLine = regexp.MustCompile(`^user_pref\("([^"]+)",`)
var takePref = regexp.MustCompile(`^(extensions\.webextensions\.(uuids|ExtensionStorageIDB\.migrated\..*)|privacy\.userContext\..*|signon\.(rememberSignons|autofillForms)|browser\.download\.(dir|folderList|useDownloadDir))$`)
var dropPref = regexp.MustCompile(`^(extensions\.(lastAppVersion|lastAppBuildId|lastPlatformVersion|databaseSchema)|privacy\.sanitize\.(pending|sanitizeOnShutdown)|lying\.justImported)$`)

// The profile that was used most recently.
func findProfile() (best string, when time.Time) {
	for _, root := range roots() {
		dirs, _ := filepath.Glob(filepath.Join(root, "Profiles", "*"))
		if f, err := os.Open(filepath.Join(root, "profiles.ini")); err == nil {
			for sc := bufio.NewScanner(f); sc.Scan(); {
				if p, ok := strings.CutPrefix(strings.TrimSpace(sc.Text()), "Path="); ok {
					if p = filepath.FromSlash(p); !filepath.IsAbs(p) {
						p = filepath.Join(root, p)
					}
					dirs = append(dirs, p)
				}
			}
			f.Close()
		}
		for _, d := range dirs {
			if _, err := os.Stat(filepath.Join(d, "places.sqlite")); err != nil {
				continue
			}
			for _, n := range []string{"places.sqlite", "places.sqlite-wal", "cookies.sqlite", "prefs.js"} {
				if st, err := os.Stat(filepath.Join(d, n)); err == nil && st.ModTime().After(when) {
					best, when = d, st.ModTime()
				}
			}
		}
	}
	return
}

// Main version number from a line like "LastVersion=162.0.2_2026..."; 0 if unknown.
func major(file, key string) int {
	b, _ := os.ReadFile(file)
	for _, l := range strings.Split(string(b), "\n") {
		if v, ok := strings.CutPrefix(strings.TrimSpace(l), key); ok {
			n, _ := strconv.Atoi(strings.SplitN(v, ".", 2)[0])
			return n
		}
	}
	return 0
}

func importProfile(src, data string) (skipped int, err error) {
	tmp := filepath.Join(data, "import-new")
	os.RemoveAll(tmp)
	defer os.RemoveAll(tmp)
	// 1. Copy everything to one side first. If this fails, Lying's data is untouched.
	for _, n := range wanted {
		// One unreadable website file shouldn't stop everything; a missing password file should.
		n2, err := copyTree(filepath.Join(src, n), filepath.Join(tmp, n), n == "storage" || n == "sessionstore-backups" || n == "bookmarkbackups")
		if err != nil {
			return 0, err
		}
		skipped += n2
	}
	prefs, err := mergePrefs(filepath.Join(src, "prefs.js"), filepath.Join(data, "prefs.js"))
	if err != nil {
		return 0, err
	}
	if err := os.WriteFile(filepath.Join(tmp, "prefs.js"), []byte(prefs), 0o600); err != nil {
		return 0, err
	}
	// 2. Move Lying's old files away, move the new ones in. Undo it all if anything fails.
	old := filepath.Join(data, "before-import-"+time.Now().Format("2006-01-02-150405"))
	if err := os.MkdirAll(old, 0o700); err != nil {
		return 0, err
	}
	type move struct{ from, to string }
	var done []move
	mv := func(from, to string) error {
		if _, err := os.Lstat(from); os.IsNotExist(err) {
			return nil
		}
		if err := os.Rename(from, to); err != nil {
			return err
		}
		done = append(done, move{from, to})
		return nil
	}
	names := append(append([]string{"prefs.js"}, wanted...), stale...)
	for _, n := range names {
		err := mv(filepath.Join(data, n), filepath.Join(old, n))
		if err == nil {
			err = mv(filepath.Join(tmp, n), filepath.Join(data, n))
		}
		if err != nil {
			for i := len(done) - 1; i >= 0; i-- {
				os.Rename(done[i].to, done[i].from)
			}
			return 0, err
		}
	}
	return skipped, nil
}

func mergePrefs(src, mine string) (string, error) {
	theirs, err := os.ReadFile(src)
	if err != nil {
		return "", err
	}
	ours, _ := os.ReadFile(mine)
	var out strings.Builder
	for _, l := range strings.Split(string(ours), "\n") {
		m := prefLine.FindStringSubmatch(l)
		if m != nil && !takePref.MatchString(m[1]) && !dropPref.MatchString(m[1]) {
			fmt.Fprintln(&out, strings.TrimRight(l, "\r"))
		}
	}
	for _, l := range strings.Split(string(theirs), "\n") {
		if m := prefLine.FindStringSubmatch(l); m != nil && takePref.MatchString(m[1]) {
			fmt.Fprintln(&out, strings.TrimRight(l, "\r"))
		}
	}
	out.WriteString("user_pref(\"privacy.sanitize.sanitizeOnShutdown\", false);\nuser_pref(\"lying.justImported\", true);\n")
	return out.String(), nil
}

// copyTree copies a file or folder. With lenient set, files that still fail after a few tries are
// skipped and counted instead of stopping the copy.
func copyTree(from, to string, lenient bool) (skipped int, err error) {
	if _, err := os.Stat(from); os.IsNotExist(err) {
		return 0, nil
	}
	err = filepath.WalkDir(from, func(p string, d fs.DirEntry, err error) error {
		if err != nil {
			if lenient && p != from {
				skipped++
				return nil
			}
			return err
		}
		rel, _ := filepath.Rel(from, p)
		if d.IsDir() {
			if filepath.Base(from) == "storage" && isCache(filepath.ToSlash(rel)) {
				return filepath.SkipDir
			}
			return os.MkdirAll(filepath.Join(to, rel), 0o700)
		}
		if !d.Type().IsRegular() {
			return nil
		}
		for try := 0; ; try++ {
			if err = copyFile(p, filepath.Join(to, rel)); err == nil {
				return nil
			}
			if try == 3 {
				break
			}
			time.Sleep(200 * time.Millisecond) // antivirus often holds a file for a moment
		}
		if lenient {
			os.Remove(filepath.Join(to, rel))
			skipped++
			return nil
		}
		return err
	})
	return
}

// Cached copies of websites: often gigabytes, never logins, downloaded again when needed.
// Add-ons keep theirs, since they may not be able to get it back.
func isCache(rel string) bool {
	s := strings.Split(rel, "/")
	return s[0] == "temporary" || (len(s) == 3 && s[0] == "default" && s[2] == "cache" && !strings.HasPrefix(s[1], "moz-extension"))
}

var openFile = os.Open

func copyFile(from, to string) error {
	if err := os.MkdirAll(filepath.Dir(to), 0o700); err != nil {
		return err
	}
	in, err := openFile(from)
	if err != nil {
		return err
	}
	defer in.Close()
	out, err := os.OpenFile(to, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o600)
	if err != nil {
		return err
	}
	if _, err = io.Copy(out, in); err != nil {
		out.Close()
		return err
	}
	return out.Close()
}
