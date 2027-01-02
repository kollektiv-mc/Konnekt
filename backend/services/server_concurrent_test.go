package services

import (
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
	"time"

	"konnekt/backend/models"
)

// serverDir is a server directory holding just these server.properties lines.
func serverDir(t *testing.T, props ...string) string {
	t.Helper()
	dir := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, "server.properties"), []byte(strings.Join(props, "\n")), 0o600); err != nil {
		t.Fatal(err)
	}
	return dir
}

func TestTwoServersRunSideBySide(t *testing.T) {
	s, _ := newServerFixture()
	fakeLaunch(t, s)
	t.Cleanup(func() { s.StopAll(0) })

	if err := s.Start(fixtureServerID, "", nil, serverDir(t, "server-port=25565")); err != nil {
		t.Fatalf("Start srv1: %v", err)
	}
	if err := s.Start(otherServerID, "", nil, serverDir(t, "server-port=25566")); err != nil {
		t.Fatalf("Start srv2 beside srv1: %v", err)
	}
	if err := s.Restart(otherServerID, "", nil, serverDir(t, "server-port=25566"), 0); err != nil {
		t.Fatalf("Restart srv2: %v", err)
	}
	if !s.IsRunning(fixtureServerID) || !s.IsRunning(otherServerID) {
		t.Fatal("restarting one server took the other down")
	}
	if err := s.Stop(fixtureServerID, 0); err != nil {
		t.Fatalf("Stop srv1: %v", err)
	}
	if s.IsRunning(fixtureServerID) || !s.IsRunning(otherServerID) {
		t.Error("Stop(srv1) did not stop srv1 and srv1 alone")
	}
}

func TestStartRefusesAPortInUse(t *testing.T) {
	cases := []struct {
		name          string
		first, second []string
		want          string // part of the refusal, empty for a start that goes ahead
	}{
		{"both on the default port", nil, nil, "server-port 25565 in server.properties is in use by srv1"},
		{"the same RCON port", []string{"enable-rcon=true"}, []string{"server-port=25566", "enable-rcon=true"}, "rcon.port 25575"},
		{"RCON on the other's game port", nil, []string{"server-port=25566", "enable-rcon=true", "rcon.port=25565"}, "rcon.port 25565"},
		{"the same query port", []string{"enable-query=true"}, []string{"server-port=25566", "enable-query=true"}, "query.port 25565"},
		{"query is UDP, the game is TCP", nil, []string{"server-port=25566", "enable-query=true", "query.port=25565"}, ""},
		{"RCON off on both", []string{"rcon.port=25575"}, []string{"server-port=25566", "rcon.port=25575"}, ""},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			s, _ := newServerFixture()
			fakeLaunch(t, s)
			t.Cleanup(func() { s.StopAll(0) })
			if err := s.Start(fixtureServerID, "", nil, serverDir(t, c.first...)); err != nil {
				t.Fatalf("Start srv1: %v", err)
			}
			err := s.Start(otherServerID, "", nil, serverDir(t, c.second...))
			if c.want == "" {
				if err != nil {
					t.Fatalf("Start srv2 = %v, want nil", err)
				}
				return
			}
			if err == nil || !strings.Contains(err.Error(), c.want) {
				t.Fatalf("Start srv2 = %v, want %q", err, c.want)
			}
			// A stopped server holds no port, whatever its file says.
			if err := s.Stop(fixtureServerID, 0); err != nil {
				t.Fatalf("Stop srv1: %v", err)
			}
			if err := s.Start(otherServerID, "", nil, serverDir(t, c.second...)); err != nil {
				t.Errorf("Start srv2 once srv1 stopped = %v, want nil", err)
			}
		})
	}
}

func TestRestartOntoATakenPortKeepsTheServerUp(t *testing.T) {
	s, _ := newServerFixture()
	fakeLaunch(t, s)
	t.Cleanup(func() { s.StopAll(0) })
	for id, port := range map[string]string{fixtureServerID: "server-port=25565", otherServerID: "server-port=25566"} {
		if err := s.Start(id, "", nil, serverDir(t, port)); err != nil {
			t.Fatalf("Start %s: %v", id, err)
		}
	}
	if err := s.Restart(otherServerID, "", nil, serverDir(t, "server-port=25565"), 0); err == nil {
		t.Error("Restart onto srv1's port = nil, want a refusal")
	}
	if !s.IsRunning(otherServerID) {
		t.Error("the refused restart stopped srv2")
	}
}

// A first run has no server.properties to change yet, and writes it.
func TestFirstRunStartsBesideAnotherServer(t *testing.T) {
	s, _ := newServerFixture()
	fakeLaunch(t, s)
	t.Cleanup(func() { s.StopAll(0) })
	if err := s.Start(fixtureServerID, "", nil, serverDir(t)); err != nil {
		t.Fatalf("Start srv1: %v", err)
	}
	if err := s.Start(otherServerID, "", nil, t.TempDir()); err != nil {
		t.Errorf("Start srv2 without server.properties = %v, want nil", err)
	}
}

// A DH snapshot holds its server's gate for minutes; another server's Start is
// none of its business.
func TestPowerGateIsPerServer(t *testing.T) {
	s, _ := newServerFixture()
	fakeLaunch(t, s)
	t.Cleanup(func() { s.StopAll(0) })
	busy := s.instanceFor(fixtureServerID)
	busy.powerMu.Lock()
	defer busy.powerMu.Unlock()

	if err := s.Start(otherServerID, "", nil, t.TempDir()); err != nil {
		t.Errorf("Start(srv2) while srv1 is busy = %v, want nil", err)
	}
	if err := s.Start(fixtureServerID, "", nil, t.TempDir()); !errors.Is(err, ErrPowerActionInProgress) {
		t.Errorf("Start(srv1) while srv1 is busy = %v, want ErrPowerActionInProgress", err)
	}
}

// Quitting stops every server, side by side: the kill of each waits here for
// the other's, so stopping them one after another would never get past the first.
func TestStopAllStopsEveryServerAtOnce(t *testing.T) {
	s, _ := newServerFixture()
	s.launchCmd = func(string, string, []string) (*exec.Cmd, error) {
		if runtime.GOOS == "windows" {
			return exec.Command("ping", "-n", "30", "127.0.0.1"), nil
		}
		return exec.Command("sleep", "30"), nil
	}
	arrived := make(chan struct{}, 2)
	both := make(chan struct{})
	go func() {
		<-arrived
		<-arrived
		close(both)
	}()
	s.killTree = func(pid int) {
		arrived <- struct{}{}
		select {
		case <-both:
		case <-time.After(2 * time.Second):
			t.Error("one server was stopped only after the other")
		}
		p, err := os.FindProcess(pid)
		if err == nil {
			err = p.Kill()
		}
		if err != nil {
			t.Error(err)
		}
	}
	for id, port := range map[string]string{fixtureServerID: "server-port=25565", otherServerID: "server-port=25566"} {
		if err := s.Start(id, "", nil, serverDir(t, port)); err != nil {
			t.Fatalf("Start %s: %v", id, err)
		}
	}

	began := time.Now()
	s.StopAll(50 * time.Millisecond)
	if took := time.Since(began); took < 100*time.Millisecond {
		t.Errorf("two servers were killed after %v, want the grace of both", took)
	}
	if n := len(s.runningInstances()); n != 0 {
		t.Errorf("%d servers still running after StopAll", n)
	}
}

// The empty id is the instance of an app with no server configured. Its offline
// status would be applied to whichever server is selected.
func TestTickReportsEveryServerButTheEmptyID(t *testing.T) {
	stats, server, bus := newStatsFixture()
	server.instanceFor("")
	in := server.instanceFor(otherServerID)
	in.mu.Lock()
	in.running = true
	in.mu.Unlock()
	statuses := collect(bus, EventServerStatus)

	stats.tick()

	seen := map[string]bool{}
	for _, ev := range waitForCount(t, statuses, 2) {
		st := ev.(models.ServerStatusEvent)
		seen[st.ServerID] = st.Running
	}
	if len(seen) != 2 || seen[fixtureServerID] || !seen[otherServerID] {
		t.Errorf("reported %v, want srv1 stopped and srv2 running", seen)
	}
	if len(stats.GetStatsHistory(otherServerID)) != 1 || len(stats.GetStatsHistory(fixtureServerID)) != 0 {
		t.Error("history should hold the running server's sample and no other")
	}
}

// A schedule graph that starts a server when it stops fires while the others
// are still saving.
func TestStopAllRefusesEveryLaterStart(t *testing.T) {
	s, _ := newServerFixture()
	fakeLaunch(t, s)
	dir := serverDir(t)
	if err := s.Start(fixtureServerID, "", nil, dir); err != nil {
		t.Fatalf("Start: %v", err)
	}
	s.StopAll(0)
	if err := s.Start(fixtureServerID, "", nil, dir); !errors.Is(err, errClosing) {
		t.Errorf("Start after StopAll = %v, want errClosing", err)
	}
}

// A restart holds its server's power gate while the server saves, and quitting
// waits for that save like any other.
func TestStopAllWaitsForABusyServer(t *testing.T) {
	s, _ := newServerFixture()
	fakeLaunch(t, s)
	release, stopSeen := fakeRunningServer(t, s)
	restarted := make(chan error, 1)
	go func() { restarted <- s.Restart(fixtureServerID, "", nil, t.TempDir(), time.Minute) }()
	<-stopSeen

	done := make(chan struct{})
	go func() { s.StopAll(time.Minute); close(done) }()
	select {
	case <-done:
		t.Fatal("StopAll returned while the server was still stopping")
	case <-time.After(50 * time.Millisecond):
	}
	release()
	<-done
	if err := <-restarted; !errors.Is(err, errClosing) {
		t.Errorf("Restart during a quit = %v, want errClosing", err)
	}
	if s.IsRunning(fixtureServerID) {
		t.Error("the restart booted the server during the quit")
	}
}
