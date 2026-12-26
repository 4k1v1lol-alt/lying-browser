// Lying.exe: opens the browser in this folder with Lying's own data, and can bring over
// everything from the Firefox already on this computer. It only ever reads that Firefox.
// Nothing leaves the computer.
package main

import (
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"time"
)

func main() {
	exe, err := os.Executable()
	if err != nil {
		fail(err.Error())
	}
	dir := filepath.Dir(exe)
	fox := filepath.Join(dir, "firefox", foxExe)
	if _, err := os.Stat(fox); err != nil {
		if _, err := os.Stat(filepath.Join(dir, "firefox", "lying", "version.txt")); err == nil {
			installFrom(dir)
			return
		}
		fail("Can't find the firefox folder. Extract the whole zip first, then open Lying.exe from the extracted folder.")
	}
	data := filepath.Join(dir, "data")
	if err := os.MkdirAll(data, 0o755); err != nil {
		fail("Can't save data in this folder. Move the Lying folder somewhere like your Desktop or Documents, then try again.")
	}
	args := os.Args[1:]
	if len(args) > 0 && args[0] == "--default" {
		chooseDefault(dir)
		return
	}
	register(filepath.Join(dir, "Lying.exe")) // again at every start, in case the folder moved
	if len(args) > 0 && args[0] == "--open" {
		var ok bool
		if args, ok = openArgs(args[1:]); !ok {
			fail("Lying can't open that.")
		}
	}
	if len(args) > 0 && args[0] == "--restart" { // the browser asked for an update and is closing
		args = args[1:]
		for i := 0; inUse(data) && i < 120; i++ {
			time.Sleep(250 * time.Millisecond)
		}
	}
	if unlock, ok := lockFile(filepath.Join(data, "import.lock")); ok {
		if !inUse(data) {
			if err := applyUpdate(dir, data); err != nil {
				info("The update couldn't be installed, so Lying stayed on the version you had.\n\n" + err.Error())
			}
		}
		unlock()
	}
	asked := filepath.Join(data, "import-done")
	_, seen := os.Stat(asked)
	forced := len(args) > 0 && args[0] == "--import"
	if forced {
		args = args[1:]
	}
	if forced || (seen != nil && len(args) == 0 && !inUse(data)) {
		unlock, ok := lockFile(filepath.Join(data, "import.lock"))
		if !ok {
			info("Lying is already copying your Firefox data. It opens by itself when it's done.")
			return
		}
		if offerImport(data, forced) {
			os.WriteFile(asked, nil, 0o644)
		}
		unlock()
	}
	stamp := filepath.Join(data, "lying-version")
	release, _ := os.ReadFile(filepath.Join(dir, "firefox", "lying", "version.txt"))
	if b, _ := os.ReadFile(stamp); string(b) != string(release) && !inUse(data) {
		os.RemoveAll(filepath.Join(data, "startupCache"))
		os.WriteFile(stamp, release, 0o644)
	}
	cmd := exec.Command(fox, append([]string{"-profile", data}, args...)...)
	cmd.Dir = dir
	if err := cmd.Start(); err != nil {
		fail("Couldn't start: " + err.Error())
	}
}

// Reports whether the question is settled, so it isn't asked at every start.
func offerImport(data string, forced bool) bool {
	src, when := findProfile()
	if src == "" {
		if forced {
			info("Couldn't find a Firefox on this computer to copy from.")
		}
		return true
	}
	if !yesNo("Bring over everything from your Firefox?\n\n" +
		"Copies your bookmarks, saved passwords, add-ons, site logins, history and open tabs (last used " + when.Format("January 2, 3:04 PM") + ").\n\n" +
		"It replaces what's in Lying now. Your real Firefox stays exactly as it is, and nothing leaves this computer.") {
		return true
	}
	if theirs, ours := major(filepath.Join(src, "compatibility.ini"), "LastVersion="), major(filepath.Join(filepath.Dir(data), "firefox", "application.ini"), "Version="); theirs > ours && ours > 0 {
		info("Your Firefox is newer than Lying, so its data can't be read safely yet. In Lying, open the menu, then Help, then About Lying to update it, and try again.")
		return false
	}
	for i := 0; inUse(data); i++ { // Lying itself is still closing
		if i > 60 {
			info("Lying is still open. Close it and try again.")
			return false
		}
		time.Sleep(500 * time.Millisecond)
	}
	for inUse(src) {
		if !retry("Firefox is open. Close all of its windows, then click Retry.") {
			return false
		}
	}
	stop := busy("Copying your Firefox data. This can take a few minutes.\n\nLying opens by itself when it's done, so there's no need to open it again.")
	skipped, err := importProfile(src, data)
	stop()
	if err != nil {
		info("The import didn't work, so nothing in Lying was changed.\n\n" + err.Error())
		return false
	}
	note := ""
	if skipped > 0 {
		note = fmt.Sprintf("\n\n%d website or add-on data files couldn't be read and were skipped, so you may need to log in again on a site or two.", skipped)
	}
	info("Done. Your Firefox data is in Lying now.\n\n\"Erase everything when I close it\" was turned off so your logins stay. You can turn it back on in Customize." + note)
	return true
}
