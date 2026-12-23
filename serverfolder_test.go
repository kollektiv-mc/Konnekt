package main

import (
	"os"
	"path/filepath"
	"testing"

	"konnekt/backend/models"
)

// The paths in Edit server open the working directory and its logs folder,
// making logs/ for a server that never started. An unknown id or a deleted
// server folder is refused before anything is opened.
func TestServerPathsOpenTheRightFolders(t *testing.T) {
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

	if err := a.OpenServerLogs("srv"); err != nil {
		t.Errorf("OpenServerLogs with logs/ already there: %v", err)
	}
	opened = opened[:2]

	if err := os.RemoveAll(dir); err != nil {
		t.Fatal(err)
	}
	if err := a.OpenServerLogs("srv"); err == nil {
		t.Error("a deleted server folder opened a logs folder")
	}
	if _, err := os.Stat(dir); !os.IsNotExist(err) {
		t.Errorf("a deleted server folder came back: %v", err)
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
