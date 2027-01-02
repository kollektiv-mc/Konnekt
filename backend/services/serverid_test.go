package services

import (
	"errors"
	"testing"
	"time"
)

// The defect #239 fixes, from the outside: with one server running and another
// named, every one of these used to answer about the running one.
//
// "srv2" is never started in these tests, so it is the stopped server the UI
// would be showing while srv1 runs.
const otherServerID = "srv2"

func TestStatusAnswersForTheServerItNames(t *testing.T) {
	s, _ := newServerFixture()
	fakeLaunch(t, s)
	release, _ := fakeRunningServer(t, s)
	t.Cleanup(release)

	if got := s.Status(fixtureServerID); !got.Running {
		t.Error("the running server reports not running")
	}
	other := s.Status(otherServerID)
	if other.Running {
		t.Error("a stopped server reports running — status is answering for whichever server is up")
	}
	if other.Uptime != "0s" || other.State != "offline" {
		t.Errorf("stopped server status = %+v, want offline with 0s uptime", other)
	}
}

// An unknown id and a known-but-never-started one must answer identically, so
// there is no second definition of "offline" to drift from the first.
func TestStatusOfAnUnknownServerMatchesANeverStartedOne(t *testing.T) {
	s, _ := newServerFixture()
	known := s.Status(otherServerID)
	unknown := s.Status("never-heard-of-it")
	if known != unknown {
		t.Errorf("unknown %+v != never-started %+v", unknown, known)
	}
	if known.Running {
		t.Error("a server that has never started reports running")
	}
}

func TestStopTargetsTheServerItNames(t *testing.T) {
	s, _ := newServerFixture()
	fakeLaunch(t, s)
	release, _ := fakeRunningServer(t, s)
	// A short grace and a kill stand-in so a regression fails on the assertion
	// below rather than hanging: if this stop reaches the running server, it waits
	// on an exit the fixture's child will not produce on its own.
	recordKillTree(t, s, release)

	// Stopping a different server must not touch the running one.
	if err := s.Stop(otherServerID, 50*time.Millisecond); !errors.Is(err, errServerNotRunning) {
		t.Fatalf("Stop(other) = %v, want errServerNotRunning", err)
	}
	if !s.IsRunning(fixtureServerID) {
		t.Error("stopping a different server stopped the running one")
	}
}

func TestRosterIsEmptyForAServerThatIsNotRunning(t *testing.T) {
	s, _ := newServerFixture()
	fakeLaunch(t, s)
	release, _ := fakeRunningServer(t, s)
	t.Cleanup(release)

	in := s.instanceFor(fixtureServerID)
	in.playersMu.Lock()
	in.players["Alex"] = playerSession{}
	in.playersMu.Unlock()

	if got := s.PlayerCount(fixtureServerID); got != 1 {
		t.Fatalf("running server player count = %d, want 1", got)
	}
	if got := s.PlayerCount(otherServerID); got != 0 {
		t.Errorf("stopped server player count = %d, want 0 — the roster is reading the running server", got)
	}
	if got := s.GetActivePlayers(otherServerID); len(got) != 0 {
		t.Errorf("stopped server roster lists %d players from another server", len(got))
	}
}

// A backup of B narrated into whichever console was current, so A's console
// reported work on a server it had nothing to do with.
func TestNarrationLandsInTheNamedServersConsole(t *testing.T) {
	s, _ := newServerFixture()
	s.Narrate(otherServerID, "backing up the other server")

	if hasLine(s.GetConsoleHistory(fixtureServerID), "backing up the other server") {
		t.Error("narration for one server reached another server's console")
	}
	if !hasLine(s.GetConsoleHistory(otherServerID), "backing up the other server") {
		t.Error("narration did not reach the console of the server it named")
	}
}

func TestStatsHistoryIsPerServer(t *testing.T) {
	stats, server, _ := newStatsFixture()
	in := curInst(server)
	in.mu.Lock()
	in.running = true
	in.startTime = time.Now()
	in.mu.Unlock()

	stats.tick()

	if got := stats.GetStatsHistory(fixtureServerID); len(got) != 1 {
		t.Fatalf("history for the sampled server = %d entries, want 1", len(got))
	}
	if got := stats.GetStatsHistory(otherServerID); len(got) != 0 {
		t.Errorf("history for another server = %d entries, want 0 — the ring is shared", len(got))
	}
	if stats.GetStatsHistory(otherServerID) == nil {
		t.Error("empty history is nil, which marshals to null rather than [] across Wails")
	}
}
