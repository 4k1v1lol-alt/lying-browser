package main

import (
	"io/fs"
	"os"
	"os/exec"
	"path/filepath"
	"time"
)

// installFrom handles Lying.exe being opened from an extracted update, which has no browser in it:
// find the real Lying folder and put the update there.
func installFrom(pkg string) {
	home, _ := os.UserHomeDir()
	target := findInstall(filepath.Dir(pkg), filepath.Dir(filepath.Dir(pkg)), filepath.Join(home, "Desktop"), filepath.Join(home, "Downloads"), filepath.Join(home, "Documents"), filepath.Join(home, "OneDrive", "Desktop"), filepath.Join(home, "OneDrive", "Documents"))
	if target == "" {
		fail("This is an update, and I couldn't find the Lying folder it belongs in.\n\nDrag Lying.exe and the firefox folder into your Lying folder (the one with \"data\" in it) and choose Replace.")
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

// findInstall looks a few folders deep and returns the Lying that was used last.
func findInstall(roots ...string) (best string) {
	var when time.Time
	for _, root := range roots {
		filepath.WalkDir(root, func(p string, d fs.DirEntry, err error) error {
			if err != nil || !d.IsDir() {
				return nil
			}
			if _, err := os.Stat(filepath.Join(p, "firefox", foxExe)); err == nil {
				if _, err := os.Stat(filepath.Join(p, "Lying.exe")); err == nil {
					if st, err := os.Stat(filepath.Join(p, "data")); err == nil && st.ModTime().After(when) {
						best, when = p, st.ModTime()
					}
				}
				return filepath.SkipDir
			}
			if rel, _ := filepath.Rel(root, p); depth(rel) >= 3 {
				return filepath.SkipDir
			}
			return nil
		})
	}
	return
}

func depth(rel string) int {
	n := 1
	for _, c := range rel {
		if c == filepath.Separator {
			n++
		}
	}
	return n
}
