//go:build !windows

package main

import (
	"archive/zip"
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestUpdate(t *testing.T) {
	good := map[string]string{"firefox/lying/lying.sys.mjs": "new", "firefox/lying/version.txt": "2", "firefox/mozilla.cfg": "new", "firefox/distribution/policies.json": "new", "firefox/defaults/pref/lying-prefs.js": "new", "Lying.exe": "new"}
	setup := func(files map[string]string, breakSum bool) (string, string) {
		dir := t.TempDir()
		data := filepath.Join(dir, "data")
		for _, f := range []string{"firefox/lying/lying.sys.mjs", "firefox/lying/gone.js", "firefox/mozilla.cfg", "Lying.exe", "firefox/firefox.exe", "data/logins.json"} {
			put(t, filepath.Join(dir, f))
		}
		var b bytes.Buffer
		z := zip.NewWriter(&b)
		for n, c := range files {
			w, _ := z.Create(n)
			w.Write([]byte(c))
		}
		z.Close()
		sum := sha256.Sum256(b.Bytes())
		h := hex.EncodeToString(sum[:])
		if breakSum {
			h = strings.Repeat("0", 64)
		}
		os.MkdirAll(filepath.Join(data, "update"), 0o755)
		os.WriteFile(filepath.Join(data, "update/update.zip"), b.Bytes(), 0o644)
		os.WriteFile(filepath.Join(data, "update/update.json"), []byte(`{"version":"2","sha256":"`+h+`"}`), 0o644)
		return dir, data
	}
	read := func(p string) string { b, _ := os.ReadFile(p); return string(b) }
	with := func(k string) map[string]string {
		m := map[string]string{k: "evil"}
		for a, b := range good {
			m[a] = b
		}
		return m
	}

	dir, data := setup(good, false)
	if err := applyUpdate(dir, data); err != nil {
		t.Fatal(err)
	}
	if read(dir+"/firefox/lying/lying.sys.mjs") != "new" || read(dir+"/Lying.exe") != "new" || has(dir+"/firefox/lying/gone.js") || !has(data+"/logins.json") || read(dir+"/firefox/firefox.exe") != "x" || has(data+"/update") {
		t.Fatal("not updated properly")
	}
	if err := applyUpdate(dir, data); err != nil {
		t.Fatal("nothing waiting should be fine", err)
	}

	missing := map[string]string{"Lying.exe": "new"}
	for name, c := range map[string]struct {
		files map[string]string
		sum   bool
	}{"damaged": {good, true}, "incomplete": {missing, false}, "outside": {with("../evil"), false}, "data": {with("data/logins.json"), false}, "firefox": {with("firefox/firefox.exe"), false}, "sneaky": {with("firefox/lying/../../data/x"), false}, "backslash": {with("firefox/lying/..\\..\\x"), false}} {
		dir, data := setup(c.files, c.sum)
		if applyUpdate(dir, data) == nil || read(dir+"/firefox/lying/lying.sys.mjs") != "x" || read(dir+"/Lying.exe") != "x" || read(data+"/logins.json") != "x" {
			t.Fatal("accepted bad update:", name)
		}
	}

	// failing on the very last step puts everything back
	dir, data = setup(good, false)
	defer func() { rename = os.Rename }()
	rename = func(a, b string) error {
		if strings.HasSuffix(a, "new/Lying.exe") {
			return errors.New("locked")
		}
		return os.Rename(a, b)
	}
	if applyUpdate(dir, data) == nil || read(dir+"/firefox/lying/lying.sys.mjs") != "x" || !has(dir+"/firefox/lying/gone.js") || read(dir+"/Lying.exe") != "x" {
		t.Fatal("not rolled back")
	}
}
