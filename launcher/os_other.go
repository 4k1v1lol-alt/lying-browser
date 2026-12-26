//go:build !windows

package main

import (
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"syscall"
)

// Only used to test the import on Linux.
const foxExe = "firefox"

func fail(msg string)       { fmt.Println("FAIL:", msg); os.Exit(1) }
func info(msg string)       { fmt.Println("INFO:", msg) }
func yesNo(msg string) bool { fmt.Println("ASK:", msg); return os.Getenv("LYING_TEST_ANSWER") == "yes" }
func retry(msg string) bool { fmt.Println("RETRY:", msg); return false }
func roots() []string       { return []string{os.Getenv("LYING_TEST_ROOT")} }
func inUse(profile string) bool {
	l, err := os.Readlink(filepath.Join(profile, "lock")) // "address:+pid", sometimes left behind
	if err != nil {
		return false
	}
	pid, err := strconv.Atoi(l[strings.LastIndex(l, "+")+1:])
	return err != nil || syscall.Kill(pid, 0) == nil
}
func busy(msg string) func() { fmt.Println("BUSY:", msg); return func() {} }
func lockFile(path string) (func(), bool) {
	f, err := os.OpenFile(path, os.O_CREATE|os.O_RDWR, 0o600)
	if err != nil || syscall.Flock(int(f.Fd()), syscall.LOCK_EX|syscall.LOCK_NB) != nil {
		return nil, false
	}
	return func() { f.Close() }, true
}
func running() []string         { return nil }
func drives() []string          { return nil }
func register(exe string) error { return nil }
func chooseDefault(dir string)  { fmt.Println("DEFAULT") }
