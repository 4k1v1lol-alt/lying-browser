//go:build !windows

package main

import (
	"os"
	"path/filepath"
	"strings"
	"syscall"
	"testing"
)

func put(t *testing.T, p string) {
	os.MkdirAll(filepath.Dir(p), 0o700)
	if err := os.WriteFile(p, []byte("x"), 0o600); err != nil {
		t.Fatal(err)
	}
}
func has(p string) bool { _, err := os.Stat(p); return err == nil }

func TestImport(t *testing.T) {
	src, data := t.TempDir(), t.TempDir()
	long := strings.Repeat("l", 200)
	for _, f := range []string{"prefs.js", "key4.db", "logins.json", "storage/default/https+++a.com/cache/morgue/1/{x}.final", "storage/default/https+++a.com/ls/data.sqlite",
		"storage/default/moz-extension+++1/cache/keep", "storage/default/https+++b.com/idb/" + long, "storage/temporary/x"} {
		put(t, filepath.Join(src, f))
	}
	// a website file that can't be read
	bad := filepath.Join(src, "storage/default/https+++b.com/idb/bad")
	put(t, bad)
	old := openFile
	openFile = func(p string) (*os.File, error) {
		if p == bad {
			return nil, syscall.EIO
		}
		return old(p)
	}
	defer func() { openFile = old }()
	put(t, filepath.Join(data, "logins.json"))
	n, err := importProfile(src, data)
	if err != nil || n != 1 {
		t.Fatal(n, err)
	}
	d := filepath.Join(data, "storage/default")
	if has(d+"/https+++a.com/cache") || has(data+"/storage/temporary") || !has(d+"/https+++a.com/ls/data.sqlite") || !has(d+"/moz-extension+++1/cache/keep") || !has(d+"/https+++b.com/idb/"+long) || has(data+"/import-new") {
		t.Fatal("wrong files copied")
	}
	// passwords must never be skipped quietly, and a failure must change nothing
	bad = filepath.Join(src, "key4.db")
	os.WriteFile(filepath.Join(data, "logins.json"), []byte("mine"), 0o600)
	if _, err := importProfile(src, data); err == nil {
		t.Fatal("ignored an unreadable password file")
	}
	if b, _ := os.ReadFile(filepath.Join(data, "logins.json")); string(b) != "mine" {
		t.Fatal("changed Lying after a failure")
	}
}

func TestOnlyOneAtATime(t *testing.T) {
	p := filepath.Join(t.TempDir(), "l")
	r, ok := lockFile(p)
	if _, again := lockFile(p); !ok || again {
		t.Fatal("two imports at once")
	}
	r()
	if _, ok := lockFile(p); !ok {
		t.Fatal("lock not released")
	}
}
