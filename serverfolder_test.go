package main

import (
	"os"
	"path/filepath"
	"testing"

	"konnekt/backend/models"
)

// The server folder buttons open the working directory and its logs folder,
// making logs/ for a server that never started, and refuse an unknown id
// before anything is opened.
func TestServerFolderButtonsOpenTheRightPaths(t *testing.T) {
	a := NewApp()
	a.configService.SetDataDir(filepath.Join(t.TempDir(), "konnekt"))
	dir := t.TempDir()
	if err := a.configService.SaveServerConfig(models.ServerConfig{ID: "srv", Name: "Survival", WorkingDir: dir}); err != nil {
		t.Fatalf("SaveServerConfig: %v", err)
	}
	var opened []string
	orig := openServerPath
	openServerPath = func(p string) error { opened = append(opened, p); return nil }
	t.Cleanup(func() { openServerPath = orig })

	if err := a.OpenServerFolder("srv"); err != nil {
		t.Fatalf("OpenServerFolder: %v", err)
	}
	if err := a.OpenServerLogs("srv"); err != nil {
		t.Fatalf("OpenServerLogs: %v", err)
	}
	logs := filepath.Join(dir, "logs")
	if info, err := os.Stat(logs); err != nil || !info.IsDir() {
		t.Errorf("logs folder not made: %v", err)
	}
	if len(opened) != 2 || opened[0] != dir || opened[1] != logs {
		t.Errorf("opened %q, want [%q %q]", opened, dir, logs)
	}

	if err := a.OpenServerFolder("nope"); err == nil {
		t.Error("an unknown server id opened a folder")
	}
	if err := a.OpenServerLogs("nope"); err == nil {
		t.Error("an unknown server id opened a logs folder")
	}
	if len(opened) != 2 {
		t.Errorf("an unknown id reached the opener: %q", opened)
	}
}
