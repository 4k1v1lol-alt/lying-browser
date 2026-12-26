package main

import (
	"os"
	"path/filepath"
	"syscall"
	"unsafe"

	"golang.org/x/sys/windows/registry"
)

const progID = "LyingHTML"

// register lists Lying as a browser for this Windows user, so it can be picked as the default.
// It only adds Lying's own entries and changes nobody else's.
func register(exe string) error {
	const client = `Software\Clients\StartMenuInternet\Lying`
	open, icon := `"`+exe+`" --open "%1"`, exe+",0"
	changed := false
	set := func(path string, values map[string]string) error {
		k, _, err := registry.CreateKey(registry.CURRENT_USER, path, registry.QUERY_VALUE|registry.SET_VALUE)
		if err != nil {
			return err
		}
		defer k.Close()
		for name, v := range values {
			if old, _, err := k.GetStringValue(name); err == nil && old == v {
				continue
			}
			if err := k.SetStringValue(name, v); err != nil {
				return err
			}
			changed = true
		}
		return nil
	}
	files := map[string]string{}
	for _, e := range []string{".htm", ".html", ".shtml", ".xht", ".xhtml", ".svg", ".webp", ".avif", ".pdf"} {
		files[e] = progID
	}
	for _, s := range []struct {
		path   string
		values map[string]string
	}{
		{`Software\Classes\` + progID, map[string]string{"": "Lying", "FriendlyTypeName": "Lying", "URL Protocol": ""}},
		{`Software\Classes\` + progID + `\Application`, map[string]string{"ApplicationName": "Lying", "ApplicationDescription": "A private web browser", "ApplicationIcon": icon, "ApplicationCompany": "Lying", "AppUserModelId": "Lying.Browser"}},
		{`Software\Classes\` + progID + `\DefaultIcon`, map[string]string{"": icon}},
		{`Software\Classes\` + progID + `\shell\open\command`, map[string]string{"": open}},
		{client, map[string]string{"": "Lying"}},
		{client + `\DefaultIcon`, map[string]string{"": icon}},
		{client + `\shell\open\command`, map[string]string{"": `"` + exe + `"`}},
		{client + `\Capabilities`, map[string]string{"ApplicationName": "Lying", "ApplicationDescription": "A private web browser", "ApplicationIcon": icon}},
		{client + `\Capabilities\Startmenu`, map[string]string{"StartMenuInternet": "Lying"}},
		{client + `\Capabilities\URLAssociations`, map[string]string{"http": progID, "https": progID}},
		{client + `\Capabilities\FileAssociations`, files},
		{`Software\RegisteredApplications`, map[string]string{"Lying": client + `\Capabilities`}},
	} {
		if err := set(s.path, s.values); err != nil {
			return err
		}
	}
	if changed { // tell Windows to look again
		syscall.NewLazyDLL("shell32.dll").NewProc("SHChangeNotify").Call(0x08000000, 0, 0, 0)
	}
	return nil
}

// chooseDefault opens Windows' own page for Lying. Windows only lets the person make this choice.
func chooseDefault(dir string) {
	if err := register(filepath.Join(dir, "Lying.exe")); err != nil {
		fail("Couldn't add Lying to Windows' list of browsers.\n\n" + err.Error())
	}
	verb, _ := syscall.UTF16PtrFromString("open")
	page, _ := syscall.UTF16PtrFromString("ms-settings:defaultapps?registeredAppUser=Lying")
	r, _, _ := syscall.NewLazyDLL("shell32.dll").NewProc("ShellExecuteW").Call(0, uintptr(unsafe.Pointer(verb)), uintptr(unsafe.Pointer(page)), 0, 0, 1)
	if r <= 32 {
		info("Open Windows Settings, then Apps, then Default apps, then Lying, and click \"Set default\".")
	}
	os.Exit(0)
}
