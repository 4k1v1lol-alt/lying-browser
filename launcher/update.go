package main

import (
	"archive/zip"
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"path"
	"path/filepath"
	"strings"
)

// The only things an update may replace. Firefox itself and the data folder are never touched.
var parts = []string{"firefox/lying", "firefox/mozilla.cfg", "firefox/distribution/policies.json", "firefox/defaults/pref/lying-prefs.js", "Lying.exe"}

func allowed(name string) bool {
	if path.Clean(name) != name || !filepath.IsLocal(filepath.FromSlash(name)) || strings.ContainsAny(name, "\\:") {
		return false
	}
	for _, p := range parts {
		if name == p || (p == "firefox/lying" && strings.HasPrefix(name, p+"/")) {
			return true
		}
	}
	return false
}

// applyUpdate installs an update the browser downloaded into data/update, if there is one.
// Everything is unpacked and checked first, and put back if any step fails.
func applyUpdate(dir, data string) error {
	from, work := filepath.Join(data, "update"), filepath.Join(data, "update-work")
	os.RemoveAll(work) // last update's old files; the old Lying.exe couldn't be deleted while it ran
	info, err := os.ReadFile(filepath.Join(from, "update.json"))
	if err != nil {
		return nil // nothing waiting
	}
	defer os.RemoveAll(from) // never retry a bad one at every start; the browser can download it again
	var u struct{ Sha256 string }
	if err := json.Unmarshal(info, &u); err != nil {
		return err
	}
	b, err := os.ReadFile(filepath.Join(from, "update.zip"))
	if err != nil {
		return err
	}
	if sum := sha256.Sum256(b); hex.EncodeToString(sum[:]) != u.Sha256 {
		return errors.New("The download was damaged.")
	}
	z, err := zip.NewReader(bytes.NewReader(b), int64(len(b)))
	if err != nil {
		return err
	}
	fresh, old := filepath.Join(work, "new"), filepath.Join(work, "old")
	for _, f := range z.File {
		if strings.HasSuffix(f.Name, "/") {
			continue
		}
		if !allowed(f.Name) || !f.Mode().IsRegular() {
			return fmt.Errorf("Unexpected file in the update: %s", f.Name)
		}
		if err := unzip(f, filepath.Join(fresh, filepath.FromSlash(f.Name))); err != nil {
			return err
		}
	}
	for _, p := range append([]string{"firefox/lying/lying.sys.mjs", "firefox/lying/version.txt"}, parts...) {
		if _, err := os.Stat(filepath.Join(fresh, filepath.FromSlash(p))); err != nil {
			return fmt.Errorf("The update is missing %s", p)
		}
	}
	return swapIn(fresh, old, dir)
}

// swapIn moves the current files to old and the fresh ones into dir, or leaves dir as it was.
func swapIn(fresh, old, dir string) error {
	type move struct{ from, to string }
	var done []move
	mv := func(a, b string) error {
		if err := os.MkdirAll(filepath.Dir(b), 0o755); err != nil {
			return err
		}
		err := rename(a, b)
		if err == nil {
			done = append(done, move{a, b})
		}
		return err
	}
	for _, p := range parts {
		p = filepath.FromSlash(p)
		err := mv(filepath.Join(dir, p), filepath.Join(old, p))
		if err == nil || os.IsNotExist(err) {
			err = mv(filepath.Join(fresh, p), filepath.Join(dir, p))
		}
		if err != nil {
			for i := len(done) - 1; i >= 0; i-- {
				os.Rename(done[i].to, done[i].from)
			}
			return err
		}
	}
	return nil
}

var rename = os.Rename

func unzip(f *zip.File, to string) error {
	if err := os.MkdirAll(filepath.Dir(to), 0o755); err != nil {
		return err
	}
	in, err := f.Open()
	if err != nil {
		return err
	}
	defer in.Close()
	out, err := os.OpenFile(to, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o755)
	if err != nil {
		return err
	}
	if _, err := io.Copy(out, in); err != nil {
		out.Close()
		return err
	}
	return out.Close()
}
