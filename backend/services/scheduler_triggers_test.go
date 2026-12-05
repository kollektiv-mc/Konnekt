package services

import (
	"sync"
	"testing"
	"time"

	"konnekt/backend/models"
)

func TestCronMatches(t *testing.T) {
	// 2024-01-01 is a Monday.
	mon := time.Date(2024, 1, 1, 9, 30, 0, 0, time.UTC)
	at := func(month time.Month, day, hour, minute int) time.Time {
		return time.Date(2026, month, day, hour, minute, 0, 0, time.UTC)
	}
	fri4 := at(time.December, 4, 9, 0)   // Friday, not the 13th
	tue3 := at(time.November, 3, 9, 0)   // Tuesday, not the 13th
	sun13 := at(time.December, 13, 9, 0) // Sunday the 13th
	sun6 := at(time.December, 6, 9, 0)   // Sunday the 6th

	cases := []struct {
		name string
		expr string
		at   time.Time // mon when zero
		want bool
		bad  bool // parseCron must reject expr
	}{
		{name: "wildcard always matches", expr: "* * * * *", want: true},
		{name: "step matches multiple", expr: "*/5 * * * *", want: true}, // 30 % 5 == 0
		{name: "step does not match", expr: "*/7 * * * *", want: false},  // 30 % 7 != 0
		{name: "specific minute+hour match", expr: "30 9 * * *", want: true},
		{name: "specific minute mismatch", expr: "31 9 * * *", want: false},
		{name: "specific hour mismatch", expr: "30 8 * * *", want: false},
		{name: "range match", expr: "20-40 * * * *", want: true},
		{name: "range mismatch", expr: "0-10 * * * *", want: false},
		{name: "list match", expr: "0,30,45 * * * *", want: true},
		{name: "list mismatch", expr: "0,15,45 * * * *", want: false},
		{name: "wrong field count", expr: "* * * *", bad: true},

		// Both day fields restricted: either one matching fires.
		{name: "dom or dow: Friday not the 13th", expr: "0 9 13 * 5", at: fri4, want: true},
		{name: "dom or dow: the 13th not a Friday", expr: "0 9 13 * 5", at: sun13, want: true},
		{name: "dom or dow: neither", expr: "0 9 13 * 5", at: tue3, want: false},
		// One day field starting with *: both must match.
		{name: "dom star: dow must match", expr: "0 9 * * 5", at: tue3, want: false},
		{name: "dow star: dom must match", expr: "0 9 13 * *", at: fri4, want: false},
		{name: "dom star step still ANDs", expr: "0 9 */2 * 5", at: fri4, want: false}, // 4th is not 1,3,5..
		{name: "dom star step and dow both match", expr: "0 9 */2 * 5", at: at(time.November, 13, 9, 0), want: true},

		{name: "day name", expr: "0 9 * * FRI", at: fri4, want: true},
		{name: "day name mismatch", expr: "0 9 * * fri", at: tue3, want: false},
		{name: "day name range", expr: "0 9 * * mon-fri", at: tue3, want: true},
		{name: "day name range excludes Sunday", expr: "0 9 * * mon-fri", at: sun6, want: false},
		{name: "month name", expr: "0 9 * DEC *", at: fri4, want: true},
		{name: "month name list", expr: "0 9 * jan,mar *", at: fri4, want: false},
		{name: "7 is Sunday", expr: "0 9 * * 7", at: sun6, want: true},
		{name: "0 is Sunday", expr: "0 9 * * 0", at: sun6, want: true},
		{name: "range up to 7 includes Sunday", expr: "0 9 * * 5-7", at: sun6, want: true},
		{name: "step on a range", expr: "0 1-11/2 * * *", at: at(time.December, 4, 9, 0), want: true},
		{name: "step on a range skips", expr: "0 1-11/2 * * *", at: at(time.December, 4, 10, 0), want: false},
		{name: "step from a start", expr: "5/15 * * * *", at: at(time.December, 4, 9, 50), want: true},
		{name: "step from a start skips", expr: "5/15 * * * *", at: at(time.December, 4, 9, 0), want: false},
		{name: "dom star step counts from the 1st", expr: "0 0 */10 * *", at: at(time.December, 11, 0, 0), want: true},
		{name: "@hourly", expr: "@hourly", at: at(time.December, 4, 9, 0), want: true},
		{name: "@daily", expr: "@daily", at: at(time.December, 4, 0, 0), want: true},
		{name: "@daily off midnight", expr: "@daily", at: fri4, want: false},
		{name: "@midnight", expr: "@midnight", at: at(time.December, 4, 0, 0), want: true},
		{name: "@weekly", expr: "@weekly", at: at(time.December, 6, 0, 0), want: true},
		{name: "@monthly", expr: "@monthly", at: at(time.December, 1, 0, 0), want: true},
		{name: "@yearly", expr: "@yearly", at: at(time.January, 1, 0, 0), want: true},
		{name: "@annually", expr: "@ANNUALLY", at: at(time.January, 1, 0, 0), want: true},

		{name: "empty", expr: "", bad: true},
		{name: "six fields", expr: "0 0 * * * *", bad: true},
		{name: "@reboot", expr: "@reboot", bad: true},
		{name: "unknown macro", expr: "@often", bad: true},
		{name: "minute out of range", expr: "60 * * * *", bad: true},
		{name: "day of month 0", expr: "0 0 0 * *", bad: true},
		{name: "day of week 8", expr: "0 0 * * 8", bad: true},
		{name: "wrapping range", expr: "0 22-2 * * *", bad: true},
		{name: "step 0", expr: "*/0 * * * *", bad: true},
		{name: "step not a number", expr: "*/x * * * *", bad: true},
		{name: "unknown day name", expr: "0 9 * * fry", bad: true},
		{name: "name in a numeric field", expr: "mon * * * *", bad: true},
		{name: "empty list item", expr: "1, * * * *", bad: true},
		{name: "negative value", expr: "-1 * * * *", bad: true},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			when := c.at
			if when.IsZero() {
				when = mon
			}
			sched, err := parseCron(c.expr)
			if c.bad {
				if err == nil {
					t.Fatalf("parseCron(%q) = nil error, want one", c.expr)
				}
				return
			}
			if err != nil {
				t.Fatalf("parseCron(%q): %v", c.expr, err)
			}
			if got := sched.matches(when); got != c.want {
				t.Errorf("parseCron(%q).matches(%v) = %v, want %v", c.expr, when, got, c.want)
			}
		})
	}
}

func TestCooldownAllows(t *testing.T) {
	s := newTestScheduler(t)

	t.Run("first call allowed, immediate repeat blocked by default cooldown", func(t *testing.T) {
		key := "g:node1"
		if !s.cooldownAllows(key, nil) {
			t.Fatal("first call should be allowed")
		}
		if s.cooldownAllows(key, nil) {
			t.Error("immediate repeat should be blocked by the default 5-minute cooldown")
		}
	})

	t.Run("cooldownSeconds 0 always allows", func(t *testing.T) {
		key := "g:node2"
		cfg := map[string]interface{}{"cooldownSeconds": float64(0)}
		if !s.cooldownAllows(key, cfg) {
			t.Fatal("first call should be allowed")
		}
		if !s.cooldownAllows(key, cfg) {
			t.Error("cooldownSeconds:0 should always allow")
		}
	})
}

// A time-of-day trigger whose config cannot be parsed must never fire. It used
// to: strconv.Atoi's errors were discarded, so "ab:cd" read as 00:00 and the
// graph ran at midnight while the tile showed no next run for it.
func TestMaybeFireTimeOfDay(t *testing.T) {
	midnight := time.Date(2024, 1, 1, 0, 0, 0, 0, time.UTC)
	graph := func(id string) models.Graph { return models.Graph{ID: id, Name: id} }
	node := func(cfg string) models.Node {
		return models.Node{ID: "n1", Config: map[string]interface{}{"time": cfg}}
	}

	t.Run("malformed time does not fire at midnight", func(t *testing.T) {
		s := newTestScheduler(t)
		s.maybeFireTimeOfDay(graph("g1"), node("ab:cd"), midnight)
		s.cooldownMu.Lock()
		defer s.cooldownMu.Unlock()
		if _, fired := s.lastFired["g1:n1"]; fired {
			t.Fatal("a trigger with an unparseable time fired")
		}
	})

	t.Run("a matching time fires once per day", func(t *testing.T) {
		s := newTestScheduler(t)
		// Mark the graph as already running so the goroutine runGraph spawns
		// returns as "skipped" without executing anything; what this test pins
		// is the decision to fire, which is the lastFired write.
		s.runningMu.Lock()
		s.running["g2"] = true
		s.runningMu.Unlock()

		s.maybeFireTimeOfDay(graph("g2"), node("00:00"), midnight)
		s.cooldownMu.Lock()
		last, fired := s.lastFired["g2:n1"]
		s.cooldownMu.Unlock()
		if !fired || !last.Equal(midnight) {
			t.Fatalf("lastFired = %v, %v; want the fire recorded at %v", last, fired, midnight)
		}

		// Same minute, later tick: the once-a-day debounce holds.
		later := midnight.Add(30 * time.Second)
		s.maybeFireTimeOfDay(graph("g2"), node("00:00"), later)
		s.cooldownMu.Lock()
		defer s.cooldownMu.Unlock()
		if !s.lastFired["g2:n1"].Equal(midnight) {
			t.Fatal("the same trigger fired twice in one day")
		}
	})

	t.Run("a non-matching minute does not fire", func(t *testing.T) {
		s := newTestScheduler(t)
		s.maybeFireTimeOfDay(graph("g3"), node("00:01"), midnight)
		s.cooldownMu.Lock()
		defer s.cooldownMu.Unlock()
		if _, fired := s.lastFired["g3:n1"]; fired {
			t.Fatal("fired a minute early")
		}
	})
}

// ─── Payload types the triggers assert on (#233) ──────────────────────────
//
// These two subscriptions type-assert what the bus hands them, and both used to
// swallow a miss. Changing an emitted payload type without changing the assert
// alongside it is invisible at compile time and silent at run time: a
// server:stopped miss yields the zero ServerStopped, whose Expected is false, so
// every clean shutdown would fire the Crashed trigger; a stats:snapshot miss
// returns early, so every TPS trigger would simply stop firing. Nothing is
// logged in either case and no test outside these two would go red.
//
// They are worth the setup cost because the failure is in the reader, not the
// writer: the events above are provably correct and these still break.

// runTrigger fires one bus event against a scheduler holding the given graphs
// and reports which graph ids actually ran.
func runTrigger(t *testing.T, graphs []models.Graph, event string, payload any) map[string]bool {
	t.Helper()
	s := newTestScheduler(t)
	s.graphs = graphs
	s.startTriggers()
	t.Cleanup(func() { close(s.stopTime) })

	var mu sync.Mutex
	ran := make(map[string]bool)
	s.bus.Subscribe(EventScheduleRunStarted, func(data any) {
		p, _ := data.(map[string]interface{})
		id, _ := p["graphId"].(string)
		mu.Lock()
		ran[id] = true
		mu.Unlock()
	})

	s.bus.Emit(event, payload)

	// The bus fans out in goroutines and runGraph launches another, so settle
	// rather than read immediately. A false negative here would hide the bug
	// this test exists for, so the wait is generous.
	deadline := time.Now().Add(2 * time.Second)
	for time.Now().Before(deadline) {
		mu.Lock()
		n := len(ran)
		mu.Unlock()
		if n > 0 {
			break
		}
		time.Sleep(5 * time.Millisecond)
	}
	time.Sleep(50 * time.Millisecond) // let a second, wrong graph show up if it is going to

	mu.Lock()
	defer mu.Unlock()
	out := make(map[string]bool, len(ran))
	for k, v := range ran {
		out[k] = v
	}
	return out
}

func serverTriggerGraph(id, configType string) models.Graph {
	return models.Graph{
		ID:      id,
		Name:    id,
		Enabled: true,
		Nodes: []models.Node{{
			ID:     "n1",
			Type:   "trigger.server",
			Config: map[string]interface{}{"type": configType},
		}},
	}
}

func TestGracefulStopFiresStoppedAndNotCrashed(t *testing.T) {
	ran := runTrigger(t,
		[]models.Graph{
			serverTriggerGraph("g-stopped", "Stopped"),
			serverTriggerGraph("g-crashed", "Crashed"),
		},
		EventServerStopped,
		models.ServerStoppedEvent{
			ServerStopped: models.ServerStopped{Expected: true, ExitCode: 0},
			ServerID:      "srv1",
		})

	if !ran["g-stopped"] {
		t.Error("a clean stop did not fire the Stopped trigger")
	}
	if ran["g-crashed"] {
		t.Error("a clean stop fired the Crashed trigger, which is what a swallowed type assertion looks like")
	}
}

func TestUnexpectedStopStillFiresCrashed(t *testing.T) {
	ran := runTrigger(t,
		[]models.Graph{
			serverTriggerGraph("g-stopped", "Stopped"),
			serverTriggerGraph("g-crashed", "Crashed"),
		},
		EventServerStopped,
		models.ServerStoppedEvent{
			ServerStopped: models.ServerStopped{Expected: false, ExitCode: 1},
			ServerID:      "srv1",
		})

	if !ran["g-crashed"] {
		t.Error("an unexpected exit did not fire the Crashed trigger")
	}
	if ran["g-stopped"] {
		t.Error("an unexpected exit fired the Stopped trigger")
	}
}

func TestSnapshotStillReachesTheTPSTriggers(t *testing.T) {
	ran := runTrigger(t,
		[]models.Graph{{
			ID:      "g-tps",
			Name:    "g-tps",
			Enabled: true,
			Nodes: []models.Node{{
				ID:     "n1",
				Type:   "trigger.tpsThreshold",
				Config: map[string]interface{}{"threshold": 15.0},
			}},
		}},
		EventStatsSnapshot,
		models.StatsSnapshotEvent{
			StatsSnapshot: models.StatsSnapshot{TPS: 5},
			ServerID:      "srv1",
		})

	if !ran["g-tps"] {
		t.Error("a below-threshold snapshot did not fire the TPS trigger; the subscription's type assertion no longer matches what stats.go emits")
	}
}

func TestTPSTriggerStillIgnoresAHealthySnapshot(t *testing.T) {
	ran := runTrigger(t,
		[]models.Graph{{
			ID:      "g-tps",
			Name:    "g-tps",
			Enabled: true,
			Nodes: []models.Node{{
				ID:     "n1",
				Type:   "trigger.tpsThreshold",
				Config: map[string]interface{}{"threshold": 15.0},
			}},
		}},
		EventStatsSnapshot,
		models.StatsSnapshotEvent{
			StatsSnapshot: models.StatsSnapshot{TPS: 20},
			ServerID:      "srv1",
		})

	if ran["g-tps"] {
		t.Error("a healthy snapshot fired the TPS trigger")
	}
}

// CurrentTPS reports -1 while TPS is not measured, which is not lag (#748).
func TestTPSTriggerIgnoresUnknownTPS(t *testing.T) {
	ran := runTrigger(t,
		[]models.Graph{{
			ID:      "g-tps",
			Name:    "g-tps",
			Enabled: true,
			Nodes: []models.Node{{
				ID:     "n1",
				Type:   "trigger.tpsThreshold",
				Config: map[string]interface{}{"threshold": 15.0},
			}},
		}},
		EventStatsSnapshot,
		models.StatsSnapshotEvent{
			StatsSnapshot: models.StatsSnapshot{TPS: -1},
			ServerID:      "srv1",
		})

	if ran["g-tps"] {
		t.Error("an unknown TPS fired the TPS trigger")
	}
}
