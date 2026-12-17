package services

import (
	"strconv"
	"strings"
	"time"

	"konnekt/backend/models"
)

// cronScanWindow bounds the forward scan for the next cron match (minute
// resolution). 14 days comfortably covers monthly schedules without an
// unbounded loop when an expression can never match.
const cronScanWindow = 14 * 24 * 60

// NextRuns is deliberately not scoped to a server, unlike the rest of the
// scheduler surface. It is keyed by graph id, which is unique across every
// server, so a caller showing one server's graphs looks up exactly those and the
// other entries are inert. Giving the schedule:next-runs push a server dimension
// would buy nothing and add a server-scoped event with nothing to filter.
//
// NextRuns returns graphID → next scheduled fire time (Unix ms) for enabled
// graphs that have at least one time-based trigger (interval / timeOfDay /
// cron). Event-driven graphs have no deterministic next run and are omitted.
func (s *SchedulerService) NextRuns() (map[string]int64, error) {
	s.mu.RLock()
	graphs := make([]models.Graph, len(s.graphs))
	copy(graphs, s.graphs)
	s.mu.RUnlock()

	now := time.Now()
	out := make(map[string]int64)
	for _, g := range graphs {
		if !g.Enabled {
			continue
		}
		var best int64
		for _, node := range g.Nodes {
			next := s.nextFireForNode(g, node, now)
			if next.IsZero() {
				continue
			}
			ms := next.UnixMilli()
			if best == 0 || ms < best {
				best = ms
			}
		}
		if best != 0 {
			out[g.ID] = best
		}
	}
	return out, nil
}

// emitNextRuns pushes the current graphID → next-fire map to the frontend so
// the scheduler tile's countdown stays fresh without polling.
//
// Callers MUST hold neither s.mu nor s.cooldownMu: NextRuns takes s.mu.RLock
// and, via nextInterval, s.cooldownMu — and sync.RWMutex is not reentrant, so
// emitting under either lock self-deadlocks. Emit after the mutator's Unlock,
// and never from maybeFireInterval/maybeFireTimeOfDay/maybeFireCron/
// cooldownAllows, all of which hold s.cooldownMu.
func (s *SchedulerService) emitNextRuns() {
	runs, err := s.NextRuns()
	if err != nil {
		return
	}
	s.bus.Emit(EventScheduleNextRuns, runs)
}

// nextFireForNode computes the next fire time for a single time-based trigger
// node, honouring the in-memory lastFired bookkeeping. Returns the zero time
// for non-time triggers or expressions that cannot match.
func (s *SchedulerService) nextFireForNode(g models.Graph, node models.Node, now time.Time) time.Time {
	// Each case reads triggerConfig, as the ticker does, so the countdown
	// agrees with what fires.
	switch node.Type {
	case "trigger.interval":
		return s.nextInterval(g, node, now)
	case "trigger.timeOfDay":
		node.Config = s.triggerConfig(g, node)
		return nextTimeOfDay(node, now)
	case "trigger.cron":
		node.Config = s.triggerConfig(g, node)
		return nextCron(node, now)
	default:
		return time.Time{}
	}
}

func (s *SchedulerService) nextInterval(g models.Graph, node models.Node, now time.Time) time.Time {
	interval := triggerInterval(s.triggerConfig(g, node))

	key := g.ID + ":" + node.ID
	s.cooldownMu.Lock()
	last, ok := s.lastFired[key]
	s.cooldownMu.Unlock()
	if ok {
		return last.Add(interval)
	}
	// Never fired yet: the first ticker pass seeds lastFired≈now, so the first
	// real fire lands roughly one interval out.
	return now.Add(interval)
}

// parseTimeOfDay reads a time-of-day trigger's "HH:MM" config. The trigger
// and the next-run display both go through it, so a time the one cannot
// parse the other cannot fire on: the trigger used to discard Atoi's errors
// and fire "ab:cd" at midnight, while the display showed no next run at all.
// Out-of-range fields are rejected here too, since time.Date would normalise
// "25:99" into a real instant that the hour/minute comparison can never hit.
func parseTimeOfDay(node models.Node) (hour, minute int, ok bool) {
	target, _ := node.Config["time"].(string) // "HH:MM"
	parts := strings.SplitN(target, ":", 2)
	if len(parts) != 2 {
		return 0, 0, false
	}
	h, err1 := strconv.Atoi(strings.TrimSpace(parts[0]))
	m, err2 := strconv.Atoi(strings.TrimSpace(parts[1]))
	if err1 != nil || err2 != nil || h < 0 || h > 23 || m < 0 || m > 59 {
		return 0, 0, false
	}
	return h, m, true
}

func nextTimeOfDay(node models.Node, now time.Time) time.Time {
	h, m, ok := parseTimeOfDay(node)
	if !ok {
		return time.Time{}
	}
	fire := time.Date(now.Year(), now.Month(), now.Day(), h, m, 0, 0, now.Location())
	if !fire.After(now) {
		fire = fire.Add(24 * time.Hour)
	}
	return fire
}

func nextCron(node models.Node, now time.Time) time.Time {
	expr, _ := node.Config["cron"].(string)
	sched, err := parseCron(expr)
	if err != nil {
		return time.Time{}
	}
	start := now.Truncate(time.Minute).Add(time.Minute)
	for i := 0; i < cronScanWindow; i++ {
		t := start.Add(time.Duration(i) * time.Minute)
		if sched.matches(t) {
			return t
		}
	}
	return time.Time{}
}
