package main

import (
	"os"
	"path/filepath"
	"strings"
	"syscall"
	"unsafe"
)

const foxExe = "firefox.exe"

var user32 = syscall.NewLazyDLL("user32.dll")

func box(msg string, flags uintptr) uintptr { return titled("Lying", msg, flags) }
func titled(title, msg string, flags uintptr) uintptr {
	t, _ := syscall.UTF16PtrFromString(title)
	m, _ := syscall.UTF16PtrFromString(msg)
	r, _, _ := user32.NewProc("MessageBoxW").Call(0, uintptr(unsafe.Pointer(m)), uintptr(unsafe.Pointer(t)), flags|0x10000) // bring to front
	return r
}
func fail(msg string)       { box(msg, 0x10); os.Exit(1) }
func info(msg string)       { box(msg, 0x40) }
func yesNo(msg string) bool { return box(msg, 0x24) == 6 }
func retry(msg string) bool { return box(msg, 0x35) == 4 }

func roots() []string {
	r := []string{filepath.Join(os.Getenv("APPDATA"), "Mozilla", "Firefox")}
	store, _ := filepath.Glob(filepath.Join(os.Getenv("LOCALAPPDATA"), "Packages", "Mozilla.Firefox*", "LocalCache", "Roaming", "Mozilla", "Firefox"))
	return append(r, store...)
}

// A running Firefox holds parent.lock so nobody else can open it.
func inUse(profile string) bool {
	f, err := os.OpenFile(filepath.Join(profile, "parent.lock"), os.O_RDWR, 0)
	if err == nil {
		f.Close()
		return false
	}
	return !os.IsNotExist(err)
}

// busy shows a message while work goes on, and returns a function that closes it.
func busy(msg string) func() {
	const title = "Lying - please wait"
	go titled(title, msg, 0x40)
	return func() {
		t, _ := syscall.UTF16PtrFromString(title)
		if w, _, _ := user32.NewProc("FindWindowW").Call(0, uintptr(unsafe.Pointer(t))); w != 0 {
			user32.NewProc("PostMessageW").Call(w, 0x10, 0, 0) // WM_CLOSE
		}
	}
}

// lockFile opens a file so that no other copy of Lying.exe can. Windows drops it if we crash.
func lockFile(path string) (func(), bool) {
	p, err := syscall.UTF16PtrFromString(path)
	if err != nil {
		return nil, false
	}
	h, err := syscall.CreateFile(p, syscall.GENERIC_READ|syscall.GENERIC_WRITE, 0, nil, syscall.OPEN_ALWAYS, syscall.FILE_ATTRIBUTE_NORMAL, 0)
	if err != nil {
		return nil, false
	}
	return func() { syscall.CloseHandle(h) }, true
}

// running lists the folders of every firefox.exe that is open, one level up from the exe.
func running() (dirs []string) {
	snap, err := syscall.CreateToolhelp32Snapshot(syscall.TH32CS_SNAPPROCESS, 0)
	if err != nil {
		return nil
	}
	defer syscall.CloseHandle(snap)
	name := syscall.NewLazyDLL("kernel32.dll").NewProc("QueryFullProcessImageNameW")
	var e syscall.ProcessEntry32
	e.Size = uint32(unsafe.Sizeof(e))
	for err = syscall.Process32First(snap, &e); err == nil; err = syscall.Process32Next(snap, &e) {
		if !strings.EqualFold(syscall.UTF16ToString(e.ExeFile[:]), foxExe) {
			continue
		}
		h, err := syscall.OpenProcess(0x1000, false, e.ProcessID) // may ask for its path, nothing else
		if err != nil {
			continue
		}
		buf := make([]uint16, 4096)
		n := uint32(len(buf))
		if ok, _, _ := name.Call(uintptr(h), 0, uintptr(unsafe.Pointer(&buf[0])), uintptr(unsafe.Pointer(&n))); ok != 0 {
			dirs = append(dirs, filepath.Dir(filepath.Dir(syscall.UTF16ToString(buf[:n]))))
		}
		syscall.CloseHandle(h)
	}
	return
}

func drives() (d []string) {
	k := syscall.NewLazyDLL("kernel32.dll")
	mask, _, _ := k.NewProc("GetLogicalDrives").Call()
	for i := 0; i < 26; i++ {
		root := string(rune('A'+i)) + `:\`
		if mask>>i&1 == 1 {
			p, _ := syscall.UTF16PtrFromString(root)
			if kind, _, _ := k.NewProc("GetDriveTypeW").Call(uintptr(unsafe.Pointer(p))); kind == 2 || kind == 3 { // on this computer, not network or CD
				d = append(d, root)
			}
		}
	}
	return
}
