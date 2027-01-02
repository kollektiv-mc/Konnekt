package services

import (
	"context"
	"fmt"
	"log/slog"
	"strconv"
	"strings"
	"time"

	"konnekt/backend/models"
)

// startTriggers subscribes to EventBus events and launches the time-trigger
// ticker. Called from SetContext after graphs are loaded.
func (s *SchedulerService) startTriggers() {
	// Player events — single trigger.player block filtered by type config.
	s.bus.Subscribe(EventPlayerJoined, func(data any) {
		payload, _ := data.(map[string]string)
		seed := map[string]interface{}{
			"playerName": payload["name"],
			"playerIP":   payload["ip"],
		}
		s.fireTypedEventTriggers(attributedServerID(EventPlayerJoined, payload["serverID"]),
			"trigger.player", "Joined", seed, "event:player:joined")
	})
	s.bus.Subscribe(EventPlayerLeft, func(data any) {
		payload, _ := data.(map[string]string)
		seed := map[string]interface{}{
			"playerName": payload["name"],
			"playerIP":   "",
		}
		s.fireTypedEventTriggers(attributedServerID(EventPlayerLeft, payload["serverID"]),
			"trigger.player", "Left", seed, "event:player:left")
	})

	// Server lifecycle events — single trigger.server block filtered by type config.
	s.bus.Subscribe(EventServerStarted, func(data any) {
		payload, ok := data.(models.ServerLifecycleEvent)
		if !ok {
			slog.Error("scheduler: server:started payload has the wrong type",
				"payloadType", fmt.Sprintf("%T", data))
			return
		}
		s.fireTypedEventTriggers(attributedServerID(EventServerStarted, payload.ServerID),
			"trigger.server", "Started", map[string]interface{}{}, "event:server:started")
	})
	s.bus.Subscribe(EventServerStopped, func(data any) {
		// Asserted with ok and reported, never swallowed. This read used to be
		// `payload, _ :=`, which turns a payload-type change into a zero value:
		// Expected false, so every clean stop would fire the Crashed trigger with
		// nothing logged anywhere. The same shape cost the TPS triggers below.
		payload, ok := data.(models.ServerStoppedEvent)
		if !ok {
			slog.Error("scheduler: server:stopped payload has the wrong type",
				"payloadType", fmt.Sprintf("%T", data))
			return
		}
		t := "Stopped"
		label := "event:server:stopped"
		if !payload.Expected {
			t = "Crashed"
			label = "event:server:crashed"
		}
		s.fireTypedEventTriggers(attributedServerID(EventServerStopped, payload.ServerID),
			"trigger.server", t, map[string]interface{}{}, label)
	})

	// Backup events — single trigger.backup block routed by _route seed key.
	s.bus.Subscribe(EventBackupCompleted, func(data any) {
		payload, _ := data.(map[string]interface{})
		filename, _ := payload["filename"].(string)
		serverID, _ := payload["serverID"].(string)
		seed := map[string]interface{}{
			"_route":   "onComplete",
			"filename": filename,
		}
		s.fireRoutedEventTriggers(attributedServerID(EventBackupCompleted, serverID),
			"trigger.backup", seed, "event:backup:completed")
	})
	// Deliberately not EventRestoreFailed as well: the block says "Fires when a
	// backup completes or fails", and a restore is not a backup. Restore
	// failures used to arrive here disguised as backup:failed (#280).
	s.bus.Subscribe(EventBackupFailed, func(data any) {
		payload, _ := data.(map[string]interface{})
		serverID, _ := payload["serverID"].(string)
		seed := map[string]interface{}{
			"_route": "onFailed",
		}
		s.fireRoutedEventTriggers(attributedServerID(EventBackupFailed, serverID),
			"trigger.backup", seed, "event:backup:failed")
	})

	s.bus.Subscribe(EventStatsSnapshot, func(data any) {
		snap, ok := data.(models.StatsSnapshotEvent)
		if !ok {
			slog.Error("scheduler: stats:snapshot payload has the wrong type",
				"payloadType", fmt.Sprintf("%T", data))
			return
		}
		s.fireTPSTriggers(attributedServerID(EventStatsSnapshot, snap.ServerID), snap.StatsSnapshot)
	})

	// Time-based ticker (per-minute resolution).
	go s.runTimeTicker()
}

// fireTypedEventTriggers finds enabled graphs with a trigger node of the given
// type whose node.Config["type"] == configType and launches a run for each,
// respecting the per-trigger cooldown. The extra config match is what enables
// merged parametric trigger blocks.
func (s *SchedulerService) fireTypedEventTriggers(serverID, triggerType, configType string, seedData map[string]interface{}, label string) {
	s.mu.RLock()
	graphs := make([]models.Graph, len(s.graphs))
	copy(graphs, s.graphs)
	s.mu.RUnlock()

	for _, g := range graphs {
		if !g.Enabled || !s.graphAnswersTo(g, serverID) {
			continue
		}
		for _, node := range g.Nodes {
			if node.Type != triggerType {
				continue
			}
			t, _ := node.Config["type"].(string)
			if t != configType {
				continue
			}
			cooldownKey := g.ID + ":" + node.ID
			if !s.cooldownAllows(cooldownKey, s.triggerConfig(g, node)) {
				continue
			}
			seed := map[string]map[string]interface{}{
				node.ID:   seedData,
				"trigger": seedData,
			}
			gCopy, nID := g, node.ID
			go func() {
				s.runGraph(gCopy, nID, label, seed)
			}()
		}
	}
}

// fireRoutedEventTriggers fires all trigger nodes of the given type, seeding
// _route so triggerRouted can pick the appropriate control output port.
func (s *SchedulerService) fireRoutedEventTriggers(serverID, triggerType string, seedData map[string]interface{}, label string) {
	s.mu.RLock()
	graphs := make([]models.Graph, len(s.graphs))
	copy(graphs, s.graphs)
	s.mu.RUnlock()

	for _, g := range graphs {
		if !g.Enabled || !s.graphAnswersTo(g, serverID) {
			continue
		}
		for _, node := range g.Nodes {
			if node.Type != triggerType {
				continue
			}
			cooldownKey := g.ID + ":" + node.ID
			if !s.cooldownAllows(cooldownKey, s.triggerConfig(g, node)) {
				continue
			}
			seed := map[string]map[string]interface{}{
				node.ID:   seedData,
				"trigger": seedData,
			}
			gCopy, nID := g, node.ID
			go func() {
				s.runGraph(gCopy, nID, label, seed)
			}()
		}
	}
}

// fireTPSTriggers checks TPS-threshold trigger nodes.
func (s *SchedulerService) fireTPSTriggers(serverID string, snap models.StatsSnapshot) {
	s.mu.RLock()
	graphs := make([]models.Graph, len(s.graphs))
	copy(graphs, s.graphs)
	s.mu.RUnlock()

	for _, g := range graphs {
		if !g.Enabled || !s.graphAnswersTo(g, serverID) {
			continue
		}
		for _, node := range g.Nodes {
			if node.Type != "trigger.tpsThreshold" {
				continue
			}
			cfg := s.triggerConfig(g, node)
			threshold := 14.0
			if n, ok := numberValue(cfg["threshold"]); ok {
				threshold = n
			}
			// A negative TPS means it is not measured (CurrentTPS), which is
			// not lag (#748).
			key := g.ID + ":" + node.ID
			low := snap.TPS >= 0 && snap.TPS < threshold
			if !s.lowTPSHeld(key, cfg, low, snap.Timestamp) || !s.cooldownAllows(key, cfg) {
				continue
			}
			seed := map[string]map[string]interface{}{
				node.ID:   {"tps": snap.TPS},
				"trigger": {"tps": snap.TPS},
			}
			gCopy, nID := g, node.ID
			go func() {
				s.runGraph(gCopy, nID, "event:tps:low", seed)
			}()
		}
	}
}

// lowTPSStreak is how long a TPS trigger has seen low TPS: the timestamps of
// the first and the newest low snapshot, in Unix milliseconds.
type lowTPSStreak struct{ since, last int64 }

// lowTPSHeld records one snapshot for a TPS trigger and reports whether TPS has
// been low for its "waitSeconds", 30 by default. A single low snapshot is a
// hiccup such as a chunk load, not lag worth acting on.
//
// A hole in the snapshots starts the count again. The trigger sees none while
// the server is stopped, its graph is disabled or the computer sleeps, and the
// low TPS from before says nothing about the one after.
func (s *SchedulerService) lowTPSHeld(key string, config map[string]interface{}, low bool, at int64) bool {
	wait := 30 * time.Second
	if n, ok := numberValue(config["waitSeconds"]); ok && n >= 0 {
		wait = time.Duration(n * float64(time.Second))
	}

	s.cooldownMu.Lock()
	defer s.cooldownMu.Unlock()
	if !low {
		delete(s.lowTPS, key)
		return false
	}
	streak, ok := s.lowTPS[key]
	if !ok || at-streak.last > 2*statsInterval.Milliseconds() {
		streak.since = at
	}
	streak.last = at
	s.lowTPS[key] = streak
	// Rounded because the ticks land a few milliseconds early or late, which
	// would cost a wait of three intervals a fourth.
	held := time.Duration(at-streak.since) * time.Millisecond
	return held.Round(time.Second) >= wait
}

// attributedServerID reports the server an event came from, and is the one place
// a missing id is noticed. (serverevents_test.go has an eventServerID of its
// own, which reads the id off a payload; this one judges what came back.)
//
// Every server-scoped payload has carried a serverID since #233, so an empty one
// means an emit site was added without one. Filtering strictly on it would make
// every schedule for that event stop firing, silently, which is the failure
// #233's own notes call the most maddening kind. An empty id therefore matches
// every graph, which is what these triggers did before this change, and says so
// loudly enough to be fixed.
func attributedServerID(event, serverID string) string {
	if serverID == "" {
		slog.Error("scheduler: event carries no server id, firing every graph for it",
			"event", event)
	}
	return serverID
}

// graphAnswersTo reports whether a graph should run for an event from serverID.
//
// A graph with an owner answers to that server and to no other. It is the same
// server the run will act on (runServerID), so the trigger side and the
// execution side cannot disagree. Before this, every graph fired for every
// server's events and then ran against whichever server the sidebar named,
// which is the defect itself.
//
// The filter applies only when both sides are known, and that restraint is
// load-bearing in both directions. An unattributed event is not a filter (see
// attributedServerID). Neither is a graph the migration could not assign, on an
// install whose active server does not resolve: it has no owner to compare
// against, and answering to nothing would make it stop firing with nothing said
// anywhere. That is a worse fault than the over-firing it replaces, so such a
// graph keeps running exactly as it did and gains an owner as soon as one can be
// resolved.
func (s *SchedulerService) graphAnswersTo(g models.Graph, serverID string) bool {
	owner := s.runServerID(g)
	if serverID == "" || owner == "" {
		return true
	}
	return owner == serverID
}

// cooldownAllows returns true if enough time has elapsed since this trigger last
// fired. Default cooldown is 5 minutes; configurable via "cooldownSeconds".
// config is the trigger's triggerConfig, read before cooldownMu is taken.
func (s *SchedulerService) cooldownAllows(key string, config map[string]interface{}) bool {
	cooldown := 5 * 60 * time.Second
	if n, ok := numberValue(config["cooldownSeconds"]); ok && n >= 0 {
		cooldown = time.Duration(n * float64(time.Second))
	}

	s.cooldownMu.Lock()
	defer s.cooldownMu.Unlock()
	last, ok := s.lastFired[key]
	if ok && time.Since(last) < cooldown {
		return false
	}
	s.lastFired[key] = time.Now()
	return true
}

// triggerConfigTimeout bounds pulling the values wired into one trigger. The
// checks run one after another, so a Read Attribute that cannot reach the
// server must not hold up the triggers after it for long.
const triggerConfigTimeout = 5 * time.Second

// triggerConfig is the config a trigger is checked with: its fields, overlaid
// with the values wired into its data inputs, as executeNode overlays them for
// every other block (port id == config key). A trigger fires before any run
// exists, so the data blocks feeding it are pulled here, on every check. A
// source that is not a pure data block, such as an action's output, yields
// nothing and the field stands, as it does in a run.
//
// A node with no data edge into it gets node.Config back and nothing is built:
// the TPS triggers are checked on every stats snapshot and the time triggers
// every minute. Callers hold neither s.mu nor s.cooldownMu, since a data block
// can reach the server.
//
// The time ticker calls this on its own goroutine, outside executeNode's
// recover, so a panic in a wired data block is caught here and the fields stand.
func (s *SchedulerService) triggerConfig(g models.Graph, node models.Node) (cfg map[string]interface{}) {
	wired := false
	for _, e := range g.Edges {
		if e.Kind == "data" && e.Target == node.ID {
			wired = true
			break
		}
	}
	if !wired {
		return node.Config
	}
	defer func() {
		if r := recover(); r != nil {
			cfg = node.Config
			_ = blockPanic(node, r) //nolint:errcheck // logged there; a trigger check has no run to fail
		}
	}()

	nodeByID := make(map[string]models.Node, len(g.Nodes))
	for _, n := range g.Nodes {
		nodeByID[n.ID] = n
	}
	ctx, cancel := context.WithTimeout(context.Background(), triggerConfigTimeout)
	defer cancel()
	outputs := make(map[string]map[string]interface{})
	scope := newAttrScope(s.deps, s.runServerID(g), nil)
	s.pullDataDependencies(ctx, node.ID, g.Edges, nodeByID, outputs, scope, make(map[string]bool))

	cfg = make(map[string]interface{}, len(node.Config))
	for k, v := range node.Config {
		cfg[k] = v
	}
	for k, v := range resolveDataInputs(node.ID, g.Edges, outputs) {
		cfg[k] = v
	}
	return cfg
}

// triggerInterval is an Interval trigger's period from its triggerConfig: an
// hour unless intervalMinutes is a positive number.
func triggerInterval(cfg map[string]interface{}) time.Duration {
	minutes := 60.0
	if n, ok := numberValue(cfg["intervalMinutes"]); ok && n > 0 {
		minutes = n
	}
	// Multiplied as a float so a wired 0.5 is 30 s, not a truncated 0.
	return time.Duration(minutes * float64(time.Minute))
}

// runTimeTicker evaluates time-based triggers once per minute.
func (s *SchedulerService) runTimeTicker() {
	// Align to the next minute boundary for predictable time-of-day matching.
	now := time.Now()
	next := now.Truncate(time.Minute).Add(time.Minute)
	select {
	case <-time.After(time.Until(next)):
	case <-s.stopTime:
		return
	}

	ticker := time.NewTicker(time.Minute)
	defer ticker.Stop()

	for {
		s.evaluateTimeTriggers(time.Now())
		// Push the recomputed countdown to the UI. Safe here — evaluateTimeTriggers
		// has released s.mu and s.cooldownMu by now (see emitNextRuns).
		s.emitNextRuns()
		select {
		case <-ticker.C:
		case <-s.stopTime:
			return
		}
	}
}

// evaluateTimeTriggers fires every enabled graph whose time has come, on every
// server. There is no event here and so nothing to filter on: a nightly backup
// on a server that is not currently selected is still due at that time, and each
// graph runs against its own server (runServerID).
func (s *SchedulerService) evaluateTimeTriggers(now time.Time) {
	s.mu.RLock()
	graphs := make([]models.Graph, len(s.graphs))
	copy(graphs, s.graphs)
	s.mu.RUnlock()

	for _, g := range graphs {
		if !g.Enabled {
			continue
		}
		for _, node := range g.Nodes {
			switch node.Type {
			case "trigger.interval":
				s.maybeFireInterval(g, node, now)
			case "trigger.timeOfDay":
				s.maybeFireTimeOfDay(g, node, now)
			case "trigger.cron":
				s.maybeFireCron(g, node, now)
			}
		}
	}
}

func (s *SchedulerService) maybeFireInterval(g models.Graph, node models.Node, now time.Time) {
	key := g.ID + ":" + node.ID
	interval := triggerInterval(s.triggerConfig(g, node))

	s.cooldownMu.Lock()
	last, ok := s.lastFired[key]
	if ok && now.Sub(last) < interval {
		s.cooldownMu.Unlock()
		return
	}
	if !ok {
		// First tick: set last-fired to now so the interval starts from now.
		s.lastFired[key] = now
		s.cooldownMu.Unlock()
		return
	}
	s.lastFired[key] = now
	s.cooldownMu.Unlock()

	seed := map[string]map[string]interface{}{node.ID: {}, "trigger": {}}
	gCopy, nID := g, node.ID
	go func() { s.runGraph(gCopy, nID, "time:interval", seed) }()
}

func (s *SchedulerService) maybeFireTimeOfDay(g models.Graph, node models.Node, now time.Time) {
	node.Config = s.triggerConfig(g, node)
	h, m, ok := parseTimeOfDay(node)
	if !ok || now.Hour() != h || now.Minute() != m {
		return
	}
	// Debounce: fire only once per calendar day.
	key := g.ID + ":" + node.ID
	s.cooldownMu.Lock()
	last, ok := s.lastFired[key]
	if ok && last.Year() == now.Year() && last.YearDay() == now.YearDay() {
		s.cooldownMu.Unlock()
		return
	}
	s.lastFired[key] = now
	s.cooldownMu.Unlock()

	seed := map[string]map[string]interface{}{node.ID: {}, "trigger": {}}
	gCopy, nID := g, node.ID
	go func() { s.runGraph(gCopy, nID, "time:timeOfDay", seed) }()
}

// maybeFireCron evaluates a "m h dom mon dow" cron expression at minute resolution.
// An expression parseCron rejects never fires; the editor warns about it
// (cronWarnings).
func (s *SchedulerService) maybeFireCron(g models.Graph, node models.Node, now time.Time) {
	expr, _ := s.triggerConfig(g, node)["cron"].(string)
	sched, err := parseCron(expr)
	if err != nil || !sched.matches(now) {
		return
	}
	// Debounce: fire at most once per minute.
	key := g.ID + ":" + node.ID
	s.cooldownMu.Lock()
	last, ok := s.lastFired[key]
	if ok && now.Sub(last) < time.Minute {
		s.cooldownMu.Unlock()
		return
	}
	s.lastFired[key] = now
	s.cooldownMu.Unlock()

	seed := map[string]map[string]interface{}{node.ID: {}, "trigger": {}}
	gCopy, nID := g, node.ID
	go func() { s.runGraph(gCopy, nID, "time:cron", seed) }()
}

// cronSchedule is a parsed cron expression: bit v of fields[i] is set when
// field i allows the value v. The fields are minute, hour, day of month, month
// and day of week, in that order.
type cronSchedule struct {
	fields [5]uint64
	// domStar and dowStar record a day field written starting with "*". Only
	// when neither is does a day matching either field fire, as in cronie.
	domStar, dowStar bool
}

type cronField struct {
	name     string
	min, max int
	names    []string // names[i] stands for min+i
}

var cronFields = [5]cronField{
	{name: "minute", min: 0, max: 59},
	{name: "hour", min: 0, max: 23},
	{name: "day of month", min: 1, max: 31},
	{name: "month", min: 1, max: 12, names: []string{
		"jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"}},
	// 7 is Sunday as well as 0; parseCron folds it onto 0.
	{name: "day of week", min: 0, max: 7, names: []string{
		"sun", "mon", "tue", "wed", "thu", "fri", "sat"}},
}

var cronMacros = map[string]string{
	"@yearly":   "0 0 1 1 *",
	"@annually": "0 0 1 1 *",
	"@monthly":  "0 0 1 * *",
	"@weekly":   "0 0 * * 0",
	"@daily":    "0 0 * * *",
	"@midnight": "0 0 * * *",
	"@hourly":   "0 * * * *",
}

// parseCron reads a five-field "m h dom mon dow" expression or a macro, as
// crontab(5) describes them. Names and macros are case-insensitive.
func parseCron(expr string) (cronSchedule, error) {
	expr = strings.ToLower(strings.TrimSpace(expr))
	if strings.HasPrefix(expr, "@") {
		m, ok := cronMacros[expr]
		if !ok {
			return cronSchedule{}, fmt.Errorf("%q is not a macro", expr)
		}
		expr = m
	}
	parts := strings.Fields(expr)
	if len(parts) != 5 {
		return cronSchedule{}, fmt.Errorf("it has %d fields instead of 5", len(parts))
	}
	var c cronSchedule
	for i, part := range parts {
		bits, err := parseCronField(part, cronFields[i])
		if err != nil {
			return cronSchedule{}, err
		}
		c.fields[i] = bits
	}
	if c.fields[4]&(1<<7) != 0 {
		c.fields[4] |= 1
	}
	c.domStar = strings.HasPrefix(parts[2], "*")
	c.dowStar = strings.HasPrefix(parts[4], "*")
	return c, nil
}

// parseCronField reads one field: a list of "*", values and ranges, each with
// an optional step. A lone value with a step runs to the field's maximum.
func parseCronField(s string, f cronField) (uint64, error) {
	var bits uint64
	for _, item := range strings.Split(s, ",") {
		rng, stepText, hasStep := strings.Cut(item, "/")
		step := 1
		if hasStep {
			n, err := strconv.Atoi(stepText)
			if err != nil || n < 1 {
				return 0, fmt.Errorf("%s step %q is not a whole number of at least 1", f.name, stepText)
			}
			// Any step past the field's end selects the start alone. Capped there
			// so v += step cannot overflow into a negative shift (#899).
			step = min(n, f.max+1)
		}
		lo, hi := f.min, f.max
		if rng != "*" {
			loText, hiText, isRange := strings.Cut(rng, "-")
			var err error
			if lo, err = f.value(loText); err != nil {
				return 0, err
			}
			switch {
			case isRange:
				if hi, err = f.value(hiText); err != nil {
					return 0, err
				}
				if lo > hi {
					return 0, fmt.Errorf("%s range %q starts above its end", f.name, rng)
				}
			case !hasStep:
				hi = lo
			}
		}
		for v := lo; v <= hi; v += step {
			bits |= 1 << v
		}
	}
	return bits, nil
}

// value reads a number or a name in the field's range.
func (f cronField) value(s string) (int, error) {
	if n, err := strconv.Atoi(s); err == nil {
		if n < f.min || n > f.max {
			return 0, fmt.Errorf("%s %d is outside %d to %d", f.name, n, f.min, f.max)
		}
		return n, nil
	}
	for i, name := range f.names {
		if s == name {
			return f.min + i, nil
		}
	}
	if f.names == nil {
		return 0, fmt.Errorf("%s %q is not a number", f.name, s)
	}
	return 0, fmt.Errorf("%s %q is not a number or a name", f.name, s)
}

// matches reports whether the schedule fires in the minute t falls in.
func (c cronSchedule) matches(t time.Time) bool {
	has := func(field, v int) bool { return c.fields[field]&(1<<v) != 0 }
	if !has(0, t.Minute()) || !has(1, t.Hour()) || !has(3, int(t.Month())) {
		return false
	}
	dom, dow := has(2, t.Day()), has(4, int(t.Weekday()))
	if c.domStar || c.dowStar {
		return dom && dow
	}
	return dom || dow
}
