package services

import (
	"reflect"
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
		// The largest int: adding it to the start used to wrap below zero (#899).
		{name: "huge step keeps the start", expr: "30/9223372036854775807 * * * *", want: true},
		{name: "huge step skips the rest", expr: "1/9223372036854775807 * * * *", want: false},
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
				Config: map[string]interface{}{"threshold": 15.0, "waitSeconds": 0.0},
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
				Config: map[string]interface{}{"threshold": 15.0, "waitSeconds": 0.0},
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
				Config: map[string]interface{}{"threshold": 15.0, "waitSeconds": 0.0},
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

// A TPS trigger fires once TPS has been low for its waitSeconds, and counts
// from the start again after anything that is not low.
func TestLowTPSHeldCountsOnlyAnUnbrokenDip(t *testing.T) {
	type snap struct {
		atSeconds float64
		low       bool
	}
	cases := []struct {
		name  string
		cfg   map[string]interface{}
		snaps []snap
		want  bool // for the last snapshot; every earlier one must be false
	}{
		{"one low snapshot", nil, []snap{{0, true}}, false},
		{"low for 20 seconds", nil, []snap{{0, true}, {10, true}, {20, true}}, false},
		{"low for 30 seconds", nil, []snap{{0, true}, {10, true}, {20, true}, {30, true}}, true},
		{"ticks a few milliseconds early", nil, []snap{{0.392, true}, {10.399, true}, {20.391, true}, {30.39, true}}, true},
		{"recovery in between", nil, []snap{{0, true}, {10, true}, {20, false}, {30, true}}, false},
		{"hole in the snapshots", nil, []snap{{0, true}, {10, true}, {600, true}}, false},
		{"a shorter wait", map[string]interface{}{"waitSeconds": 10.0}, []snap{{0, true}, {10, true}}, true},
		{"no wait", map[string]interface{}{"waitSeconds": 0.0}, []snap{{0, true}}, true},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			s := newTestScheduler(t)
			for i, sn := range tc.snaps {
				want := tc.want && i == len(tc.snaps)-1
				if got := s.lowTPSHeld("g:n", tc.cfg, sn.low, int64(sn.atSeconds*1000)); got != want {
					t.Errorf("snapshot %d at %vs: held = %v, want %v", i, sn.atSeconds, got, want)
				}
			}
		})
	}
}

// ─── Values wired into a trigger's data inputs (#750) ─────────────────────

// wiredTrigger is a graph holding one trigger node n1 with config cfg, and a
// Constant c1 of the given type and value wired into n1's port.
func wiredTrigger(id, triggerType string, cfg map[string]interface{}, constType, value, port string) models.Graph {
	return models.Graph{
		ID: id, Name: id, Enabled: true,
		Nodes: []models.Node{
			{ID: "n1", Type: triggerType, Config: cfg},
			{ID: "c1", Type: "data.constant", Config: map[string]interface{}{"type": constType, "value": value}},
		},
		Edges: []models.Edge{
			{ID: "e1", Kind: "data", Source: "c1", SourcePort: "value", Target: "n1", TargetPort: port},
		},
	}
}

// A Constant wired into Threshold decides whether a TPS trigger fires, in
// place of the field, whether it outputs a number or numeric text.
func TestTPSTriggerReadsWiredThreshold(t *testing.T) {
	snap := models.StatsSnapshotEvent{StatsSnapshot: models.StatsSnapshot{TPS: 12}, ServerID: "srv1"}

	t.Run("wired text below the TPS keeps it quiet though the field would fire", func(t *testing.T) {
		g := wiredTrigger("g-tps", "trigger.tpsThreshold",
			map[string]interface{}{"threshold": 15.0, "waitSeconds": 0.0}, "String", "10", "threshold")
		if ran := runTrigger(t, []models.Graph{g}, EventStatsSnapshot, snap); ran["g-tps"] {
			t.Error("the field's threshold fired the trigger; the wired 10 was not read")
		}
	})

	t.Run("wired number above the TPS fires though the field would not", func(t *testing.T) {
		g := wiredTrigger("g-tps", "trigger.tpsThreshold",
			map[string]interface{}{"threshold": 5.0, "waitSeconds": 0.0}, "Float", "15", "threshold")
		if ran := runTrigger(t, []models.Graph{g}, EventStatsSnapshot, snap); !ran["g-tps"] {
			t.Error("the wired threshold 15 did not fire the trigger at TPS 12")
		}
	})
}

// A cron expression wired into a Cron Schedule trigger is the one it fires
// on, and the one its countdown shows.
func TestCronTriggerReadsWiredExpression(t *testing.T) {
	s := newTestScheduler(t)
	// Already running, so a fire is recorded in lastFired and the run itself
	// is skipped.
	s.running["g-cron"] = true
	g := wiredTrigger("g-cron", "trigger.cron",
		map[string]interface{}{"cron": "0 * * * *"}, "String", "30 3 * * *", "cron")
	node := g.Nodes[0]

	at := func(h, m int) time.Time { return time.Date(2026, time.December, 4, h, m, 0, 0, time.UTC) }
	s.maybeFireCron(g, node, at(2, 0))
	if _, fired := s.lastFired["g-cron:n1"]; fired {
		t.Fatal("fired on the field's expression at 02:00")
	}
	s.maybeFireCron(g, node, at(3, 30))
	if !s.lastFired["g-cron:n1"].Equal(at(3, 30)) {
		t.Fatal("did not fire on the wired expression at 03:30")
	}
	if got := s.nextFireForNode(g, node, at(3, 30)); !got.Equal(at(3, 30).Add(24 * time.Hour)) {
		t.Errorf("next run = %v, want 03:30 the next day", got)
	}
}

// The countdown of an Interval and a Time of Day trigger reads the wired
// value, numeric text included.
func TestNextRunReadsWiredValues(t *testing.T) {
	s := newTestScheduler(t)
	now := time.Date(2026, time.December, 4, 10, 0, 0, 0, time.UTC)

	interval := wiredTrigger("g-int", "trigger.interval",
		map[string]interface{}{"intervalMinutes": 60.0}, "String", "90", "intervalMinutes")
	if got := s.nextFireForNode(interval, interval.Nodes[0], now); !got.Equal(now.Add(90 * time.Minute)) {
		t.Errorf("interval next run = %v, want 90 minutes out", got)
	}

	tod := wiredTrigger("g-tod", "trigger.timeOfDay",
		map[string]interface{}{"time": "00:00"}, "String", "12:15", "time")
	if got := s.nextFireForNode(tod, tod.Nodes[0], now); !got.Equal(now.Add(135 * time.Minute)) {
		t.Errorf("time of day next run = %v, want 12:15", got)
	}
}

// A cooldown wired in as numeric text holds a Player trigger back where the
// field's 0 would let it fire.
func TestCooldownReadsWiredNumericText(t *testing.T) {
	s := newTestScheduler(t)
	s.running["g-player"] = true
	g := wiredTrigger("g-player", "trigger.player",
		map[string]interface{}{"type": "Joined", "cooldownSeconds": 0.0}, "String", "600", "cooldownSeconds")
	s.graphs = []models.Graph{g}
	before := time.Now().Add(-time.Minute)
	s.lastFired["g-player:n1"] = before

	s.fireTypedEventTriggers("srv1", "trigger.player", "Joined", map[string]interface{}{}, "event:player:joined")
	if !s.lastFired["g-player:n1"].Equal(before) {
		t.Error("fired a minute after the last fire; the wired 600 s cooldown was not read")
	}
}

// A trigger without a data edge into it gets its own Config map back. A value
// from a block that is not pure data, such as an action's output, is not
// there when the trigger is checked, and the field stands.
func TestTriggerConfigWithoutDataInput(t *testing.T) {
	s := newTestScheduler(t)
	cfg := map[string]interface{}{"cooldownSeconds": 30.0}

	t.Run("no data edge returns node.Config itself", func(t *testing.T) {
		g := models.Graph{
			Nodes: []models.Node{{ID: "n1", Type: "trigger.player", Config: cfg}},
			Edges: []models.Edge{{ID: "e1", Kind: "control", Source: "n1", SourcePort: "onComplete", Target: "a1", TargetPort: "trigger"}},
		}
		got := s.triggerConfig(g, g.Nodes[0])
		if reflect.ValueOf(got).Pointer() != reflect.ValueOf(cfg).Pointer() {
			t.Error("a trigger without data edges got a copy of its config")
		}
	})

	t.Run("an action's output leaves the field", func(t *testing.T) {
		g := models.Graph{
			Nodes: []models.Node{
				{ID: "n1", Type: "trigger.player", Config: cfg},
				{ID: "a1", Type: "action.command", Config: map[string]interface{}{"command": "say 5"}},
			},
			Edges: []models.Edge{{ID: "e1", Kind: "data", Source: "a1", SourcePort: "command", Target: "n1", TargetPort: "cooldownSeconds"}},
		}
		if got := s.triggerConfig(g, g.Nodes[0])["cooldownSeconds"]; got != 30.0 {
			t.Errorf("cooldownSeconds = %v, want the field's 30", got)
		}
	})
}

// The time ticker reads triggerConfig on its own goroutine, where a panic in a
// wired data block ended the app. The trigger's own field stands instead.
func TestTriggerConfigSurvivesAPanickingBlock(t *testing.T) {
	s := newTestScheduler(t)
	registerTestPanic(s.registry)
	g := models.Graph{
		Nodes: []models.Node{
			{ID: "n1", Type: "trigger.interval", Config: map[string]interface{}{"intervalMinutes": 30.0}},
			{ID: "p1", Type: "test.panicData"},
		},
		Edges: []models.Edge{{ID: "e1", Kind: "data", Source: "p1", SourcePort: "value", Target: "n1", TargetPort: "intervalMinutes"}},
	}
	if got := s.triggerConfig(g, g.Nodes[0])["intervalMinutes"]; got != 30.0 {
		t.Errorf("intervalMinutes = %v, want the field's 30", got)
	}
}

// A fraction of a minute used to truncate to 0 and fire on every tick.
func TestTriggerIntervalKeepsFractions(t *testing.T) {
	if got := triggerInterval(map[string]interface{}{"intervalMinutes": 0.5}); got != 30*time.Second {
		t.Errorf("triggerInterval(0.5) = %v, want 30s", got)
	}
}
