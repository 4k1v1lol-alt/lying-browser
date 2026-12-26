//go:build !windows

package main

import (
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestInstallFromPackage(t *testing.T) {
	top := t.TempDir()
	pkg, real, older := filepath.Join(top, "Lying-2.4"), filepath.Join(top, "Lying-Windows", "Lying"), filepath.Join(top, "old", "Lying")
	for _, p := range parts {
		if p == "firefox/lying" {
			p += "/version.txt"
		}
		put(t, filepath.Join(pkg, p))
		os.WriteFile(filepath.Join(pkg, p), []byte("new"), 0o644)
	}
	for _, d := range []string{real, older} {
		for _, f := range []string{"Lying.exe", "firefox/" + foxExe, "firefox/lying/version.txt", "data/logins.json"} {
			put(t, filepath.Join(d, f))
		}
	}
	past := time.Now().Add(-time.Hour)
	os.Chtimes(filepath.Join(older, "data"), past, past)
	if got := findInstall(4, time.Minute, top); got != real {
		t.Fatal("found", got)
	}
	if err := installInto(pkg, real); err != nil {
		t.Fatal(err)
	}
	b, _ := os.ReadFile(filepath.Join(real, "firefox/lying/version.txt"))
	x, _ := os.ReadFile(filepath.Join(real, "firefox", foxExe))
	if string(b) != "new" || string(x) != "x" || !has(filepath.Join(real, "data/logins.json")) || !has(filepath.Join(pkg, "Lying.exe")) {
		t.Fatal("not installed properly")
	}
	os.Remove(filepath.Join(pkg, "firefox/mozilla.cfg"))
	if installInto(pkg, older) == nil {
		t.Fatal("accepted an incomplete package")
	}
}
