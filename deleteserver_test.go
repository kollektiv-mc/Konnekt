package main

import (
	"os"
	"path/filepath"
	"runtime"
	"testing"

	"konnekt/backend/models"
)

// A running server keeps its entry: without it no tab is left to stop it from.
func TestDeletingARunningServerIsRefused(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("the stand-in java is a shell script")
	}
	bin, dir := t.TempDir(), t.TempDir()
	if err := os.WriteFile(filepath.Join(bin, "java"), []byte("#!/bin/sh\nread line\n"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dir, "server.jar"), nil, 0o600); err != nil {
		t.Fatal(err)
	}
	t.Setenv("PATH", bin+string(os.PathListSeparator)+os.Getenv("PATH"))
	a := NewApp()
	a.configService.SetDataDir(filepath.Join(t.TempDir(), "konnekt"))
	if err := a.configService.SaveServerConfig(models.ServerConfig{ID: "srv", Name: "Survival", JarPath: filepath.Join(dir, "server.jar"), WorkingDir: dir}); err != nil {
		t.Fatal(err)
	}
	if err := a.StartServer("srv"); err != nil {
		t.Fatalf("StartServer: %v", err)
	}

	if err := a.DeleteServerConfig("srv"); err == nil {
		t.Error("DeleteServerConfig of a running server = nil, want a refusal")
	}
	if err := a.StopServer("srv"); err != nil {
		t.Fatalf("StopServer: %v", err)
	}
	if err := a.DeleteServerConfig("srv"); err != nil {
		t.Errorf("DeleteServerConfig of a stopped server = %v, want nil", err)
	}
}
