package main

import (
	"net/url"
	"os"
	"path/filepath"
	"strings"
)

// openArgs turns what Windows hands over ("--open", then one link or file) into browser arguments.
// Links come from any program, so anything that isn't plainly one link or one existing file is refused:
// it must never be able to pass options to the browser.
func openArgs(args []string) ([]string, bool) {
	if len(args) != 1 || strings.ContainsAny(args[0], "\"\x00\r\n") {
		return nil, false
	}
	a := args[0]
	if u, err := url.Parse(a); err == nil && (strings.EqualFold(u.Scheme, "http") || strings.EqualFold(u.Scheme, "https")) && u.Host != "" {
		return []string{"-url", a}, true
	}
	if low := strings.ToLower(a); strings.HasPrefix(low, "http://") || strings.HasPrefix(low, "https://") { // odd but real links Go won't parse
		return []string{"-url", a}, true
	}
	if filepath.IsAbs(a) {
		if st, err := os.Stat(a); err == nil && st.Mode().IsRegular() {
			return []string{"-url", a}, true
		}
	}
	return nil, false
}
