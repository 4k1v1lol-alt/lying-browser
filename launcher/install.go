package main

import (
	"io/fs"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"time"
)

// installFrom handles Lying.exe being opened from an extracted update, which has no browser in it:
// find the real Lying folder and put the update there.
func installFrom(pkg string) {
	target := locate(pkg)
	if target == "" {
		return
	}
	if !yesNo("Update the Lying in this folder?\n\n" + target + "\n\nYour bookmarks, passwords and look stay as they are.") {
		return
	}
	data := filepath.Join(target, "data")
	for inUse(data) {
		if !retry("Lying is open. Close all of its windows, then click Retry.") {
			return
		}
	}
	unlock, ok := lockFile(filepath.Join(data, "import.lock"))
	if !ok {
		fail("Lying is busy copying or updating. Try again in a minute.")
	}
	err := installInto(pkg, target)
	unlock()
	if err != nil {
		fail("The update couldn't be installed, so Lying stayed on the version you had.\n\n" + err.Error())
	}
	cmd := exec.Command(filepath.Join(target, "Lying.exe"))
	cmd.Dir = target
	if err := cmd.Start(); err != nil {
		fail("Updated, but couldn't start it: " + err.Error())
	}
}

func installInto(pkg, target string) error {
	work := filepath.Join(target, "data", "update-work")
	os.RemoveAll(work)
	for _, p := range parts {
		p = filepath.FromSlash(p)
		if _, err := os.Stat(filepath.Join(pkg, p)); err != nil {
			return err
		}
		if _, err := copyTree(filepath.Join(pkg, p), filepath.Join(work, "new", p), false); err != nil {
			return err
		}
	}
	os.RemoveAll(filepath.Join(target, "data", "update")) // this one wins over a waiting download
	return swapIn(filepath.Join(work, "new"), filepath.Join(work, "old"), target)
}

// locate finds the Lying folder: running right now, then in the usual places, then on every drive.
// If that all fails, the person opens Lying and we see where it runs from.
func locate(pkg string) string {
	if t := newest(running()); t != "" {
		return t
	}
	home, _ := os.UserHomeDir()
	near := []string{filepath.Dir(pkg), filepath.Dir(filepath.Dir(pkg))}
	for _, d := range []string{"Desktop", "Downloads", "Documents", "OneDrive"} {
		near = append(near, filepath.Join(home, d))
	}
	if t := findInstall(4, 10*time.Second, near...); t != "" {
		return t
	}
	stop := busy("Looking for your Lying folder. This takes up to 30 seconds.")
	t := findInstall(6, 30*time.Second, drives()...)
	stop()
	for t == "" {
		if !retry("This is an update, and I couldn't find your Lying folder.\n\nOpen Lying the way you normally do, leave it open, then click Retry.") {
			return ""
		}
		t = newest(running())
	}
	return t
}

// isLying is true for a folder with our browser in it, and false for a normal Firefox or an update.
func isLying(dir string) bool {
	_, a := os.Stat(filepath.Join(dir, "firefox", foxExe))
	_, b := os.Stat(filepath.Join(dir, "firefox", "lying"))
	return a == nil && b == nil
}

// newest picks the Lying folder that was used last.
func newest(dirs []string) (best string) {
	var when time.Time
	for _, d := range dirs {
		if !isLying(d) {
			continue
		}
		for _, f := range []string{"data/prefs.js", "data", "."} {
			if st, err := os.Stat(filepath.Join(d, f)); err == nil {
				if best == "" || st.ModTime().After(when) {
					best, when = d, st.ModTime()
				}
				break
			}
		}
	}
	return
}

func findInstall(deep int, limit time.Duration, roots ...string) string {
	end := time.Now().Add(limit)
	var found []string
	for _, root := range roots {
		filepath.WalkDir(root, func(p string, d fs.DirEntry, err error) error {
			if time.Now().After(end) {
				return filepath.SkipAll
			}
			if err != nil || !d.IsDir() {
				return nil
			}
			switch strings.ToLower(d.Name()) {
			case "windows", "programdata", "appdata", "$recycle.bin", "system volume information", "node_modules", ".git":
				if p != root {
					return filepath.SkipDir
				}
			}
			if isLying(p) {
				found = append(found, p)
				return filepath.SkipDir
			}
			if rel, _ := filepath.Rel(root, p); rel != "." && strings.Count(rel, string(filepath.Separator))+1 >= deep {
				return filepath.SkipDir
			}
			return nil
		})
	}
	return newest(found)
}
