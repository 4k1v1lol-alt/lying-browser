//go:build !windows

package main

import (
	"path/filepath"
	"testing"
)

func TestOpenArgs(t *testing.T) {
	f := filepath.Join(t.TempDir(), "a page.html")
	put(t, f)
	for _, a := range []string{"https://a.com/x?y=1&z=%20", "HTTP://a.com", f, "https://a.com/%zz"} {
		if got, ok := openArgs([]string{a}); !ok || len(got) != 2 || got[0] != "-url" || got[1] != a {
			t.Error("refused", a)
		}
	}
	for _, a := range [][]string{{}, {"-profile"}, {"--import"}, {"https://a.com", "-profile", "x"}, {`https://a.com" -foo`}, {"javascript:alert(1)"}, {"chrome://browser/content/"}, {"file:///etc/passwd"}, {"/nope.html"}, {""}} {
		if got, ok := openArgs(a); ok {
			t.Error("accepted", a, got)
		}
	}
}
