package services

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"math/rand"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"konnekt/backend/models"
)

const historyCapacity = 200

// maxImportBytes bounds the raw JSON ImportGraphJSON will parse. A real graph
// is a few kilobytes (maxNodesPerRun caps a run at 500 nodes, a few hundred
// bytes each), so 1 MiB is generous while keeping a hostile or mistaken file
// from being parsed and held in memory (#435).
const maxImportBytes = 1 << 20

type SchedulerService struct {
	mu       sync.RWMutex
	ctx      context.Context
	dataDir  string
	deps     serviceDeps
	bus      *EventBus
	registry *BlockRegistry

	graphs  []models.Graph
	history []models.RunRecord

	// runningMu guards the running map (one concurrent run per graph).
	runningMu sync.Mutex
	running   map[string]bool

	// cooldownMu guards lastFired (shared with trigger subsystem) and lowTPS.
	cooldownMu sync.Mutex
	lastFired  map[string]time.Time
	lowTPS     map[string]lowTPSStreak

	// stopTime signals the time-trigger ticker to shut down.
	stopTime chan struct{}
}

func NewSchedulerService(server *ServerService, backup *BackupService, rcon *RconService, config *ConfigService) *SchedulerService {
	s := &SchedulerService{
		running:   make(map[string]bool),
		lastFired: make(map[string]time.Time),
		lowTPS:    make(map[string]lowTPSStreak),
		stopTime:  make(chan struct{}),
	}
	s.deps = serviceDeps{
		server: server, backup: backup, rcon: rcon, config: config,
	}
	s.registry = NewBlockRegistry()
	registerBuiltins(s.registry)
	registerDataBuiltins(s.registry)
	return s
}

func (s *SchedulerService) SetBus(b *EventBus) {
	s.bus = b
	s.deps.bus = b
}

// SetDestinations gives the upload block the saved bucket destinations. A setter
// rather than a constructor argument, like SetBus: the destinations belong to
// Settings, and a scheduler without them still runs every other block.
func (s *SchedulerService) SetDestinations(d *DestinationService) {
	s.deps.destinations = d
}

// SetMods gives the modpack blocks the mod service, the same way.
func (s *SchedulerService) SetMods(m *ModService) {
	s.deps.mods = m
}

// SetDataDir loads graphs from disk and manifest blocks from the blocks/ subfolder.
// Must be called before SetContext so triggers see graphs on first evaluation.
func (s *SchedulerService) SetDataDir(dir string) {
	s.dataDir = dir
	s.deps.dataDir = dir
	if graphs, err := s.loadGraphs(); err == nil {
		graphs = s.migrateGraphServerIDs(graphs)
		graphs = s.migrateCommandPresets(graphs)
		s.mu.Lock()
		s.graphs = graphs
		s.mu.Unlock()
	}
	if history, err := s.loadHistory(); err == nil {
		s.mu.Lock()
		s.history = history
		s.mu.Unlock()
	}
	primitives := s.primitiveMap()
	s.registry.LoadManifests(filepath.Join(dir, "blocks"), primitives)
}

// SetContext starts the time-trigger ticker and event-bus subscriptions.
// Must be called after SetDataDir.
func (s *SchedulerService) SetContext(ctx context.Context) {
	s.ctx = ctx
	s.startTriggers()
}

// StopScheduler signals the time ticker to shut down (called on app close).
func (s *SchedulerService) StopScheduler() {
	select {
	case <-s.stopTime:
	default:
		close(s.stopTime)
	}
}

// ─── CRUD ─────────────────────────────────────────────────────────────────────

// GetGraphs returns the graphs belonging to one server. Membership is
// graphAnswersTo, the same rule the triggers fire by, so the tile lists exactly
// the graphs that server's events will run.
func (s *SchedulerService) GetGraphs(serverID string) ([]models.Graph, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	out := make([]models.Graph, 0, len(s.graphs))
	for _, g := range s.graphs {
		if s.graphAnswersTo(g, serverID) {
			out = append(out, g)
		}
	}
	return out, nil
}

// SaveGraph upserts a graph by ID (inserts when ID is empty or not found).
// The graph is stamped with serverID rather than trusting the one it arrives
// with: the caller is the tile the user is looking at, and a graph belongs to
// the server it was authored on.
//
// An ID that is already taken by a graph serverID does not own is refused as
// "not found", the answer RunGraphNow gives. Without that, the upsert below
// matches on ID across every server's graphs and the stamp then moves the match
// to serverID: saving B's graph under A's ID replaced A's graph and handed it
// to B (#429). The check is made under the lock and before anything is
// changed, so a refusal writes and emits nothing.
func (s *SchedulerService) SaveGraph(serverID string, g models.Graph) (models.Graph, error) {
	now := time.Now().UnixMilli()
	if g.ID == "" {
		g.ID = newID()
		g.CreatedAt = now
	}
	g.UpdatedAt = now
	g.ServerID = serverID

	s.mu.Lock()
	found := false
	for i, existing := range s.graphs {
		if existing.ID == g.ID {
			if !s.graphAnswersTo(existing, serverID) {
				s.mu.Unlock()
				return models.Graph{}, fmt.Errorf("graph %q not found", g.ID)
			}
			s.graphs[i] = g
			found = true
			break
		}
	}
	if !found {
		if g.CreatedAt == 0 {
			g.CreatedAt = now
		}
		s.graphs = append(s.graphs, g)
	}
	graphs := make([]models.Graph, len(s.graphs))
	copy(graphs, s.graphs)
	s.mu.Unlock()

	err := s.writeGraphs(graphs)
	// Emit regardless of the write result: in-memory state already changed, so
	// the new map is what the UI should show. Must run outside s.mu — see
	// emitNextRuns.
	s.emitNextRuns()
	return g, err
}

// DeleteGraph removes a graph, but only one the given server owns: the id comes
// from a list that was already scoped, so an id from outside it is a bug rather
// than a request to honour.
func (s *SchedulerService) DeleteGraph(serverID, id string) error {
	s.mu.Lock()
	filtered := make([]models.Graph, 0, len(s.graphs))
	for _, g := range s.graphs {
		if g.ID != id || !s.graphAnswersTo(g, serverID) {
			filtered = append(filtered, g)
		}
	}
	s.graphs = filtered
	graphs := make([]models.Graph, len(s.graphs))
	copy(graphs, s.graphs)
	s.mu.Unlock()

	err := s.writeGraphs(graphs)
	s.emitNextRuns()
	return err
}

func (s *SchedulerService) SetGraphEnabled(serverID, id string, enabled bool) error {
	s.mu.Lock()
	for i, g := range s.graphs {
		if g.ID == id && s.graphAnswersTo(g, serverID) {
			s.graphs[i].Enabled = enabled
			s.graphs[i].UpdatedAt = time.Now().UnixMilli()
			break
		}
	}
	graphs := make([]models.Graph, len(s.graphs))
	copy(graphs, s.graphs)
	s.mu.Unlock()

	err := s.writeGraphs(graphs)
	s.emitNextRuns()
	return err
}

// ─── Block registry ───────────────────────────────────────────────────────────

func (s *SchedulerService) GetBlockDefs() ([]models.BlockDef, error) {
	return s.registry.Defs(), nil
}

// GraphWarnings reports advice about a graph the editor holds, saved or not, for
// the server it is being edited against. Each warning names the node it is about
// (GraphWarning.NodeID), so the editor can mark that block. It is a read:
// nothing is stored and nothing blocks. The graph is passed in rather than looked up by id because
// the editor asks about what is on the canvas, which is usually ahead of what
// was saved.
func (s *SchedulerService) GraphWarnings(serverID string, g models.Graph) ([]models.GraphWarning, error) {
	rconOK := false
	// Asked only when it can change the answer, so a graph with no stopping
	// node never touches the server service.
	if graphStopsServer(g, s.registry) {
		_, _, rconOK = s.deps.server.RconConfig(serverID)
	}
	warnings := graphWarnings(g, s.registry, rconOK)
	// A node that would fail the run at its start is advice the editor can give
	// while the graph is being built, in the same place.
	warnings = append(warnings, validateGraphDestinations(g, s.registry, s.deps.destinations)...)
	warnings = append(warnings, validateGraphRetention(g)...)
	warnings = append(warnings, downloadPageWarnings(g)...)
	warnings = append(warnings, cronWarnings(g)...)
	if warnings == nil {
		warnings = []models.GraphWarning{}
	}
	return warnings, nil
}

// ─── Execution ────────────────────────────────────────────────────────────────

// RunGraphNow manually triggers a graph by ID, blocks until the run completes,
// and returns the final RunRecord. Useful for testing without live triggers.
func (s *SchedulerService) RunGraphNow(serverID, id string) (models.RunRecord, error) {
	s.mu.RLock()
	var target *models.Graph
	for i := range s.graphs {
		if s.graphs[i].ID == id && s.graphAnswersTo(s.graphs[i], serverID) {
			g := s.graphs[i]
			target = &g
			break
		}
	}
	s.mu.RUnlock()

	if target == nil {
		return models.RunRecord{}, fmt.Errorf("graph %q not found", id)
	}

	entryNodeID, err := findTriggerNode(*target)
	if err != nil {
		return models.RunRecord{}, err
	}

	return s.runGraph(*target, entryNodeID, "manual", map[string]map[string]interface{}{
		entryNodeID: {}, "trigger": {},
	}), nil
}

// GetRunHistory returns one server's run history in reverse-chronological order.
//
// Scoped by looking each record's graph up rather than by a ServerID on the
// record: the join is free, and adding the field would need a second migration
// for the records already on disk that could only recover their server through
// this same join. A record whose graph has since been deleted has no server and
// is left out, which loses a row that could not be opened anyway.
func (s *SchedulerService) GetRunHistory(serverID string) ([]models.RunRecord, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	owned := make(map[string]bool, len(s.graphs))
	for _, g := range s.graphs {
		if s.graphAnswersTo(g, serverID) {
			owned[g.ID] = true
		}
	}

	out := make([]models.RunRecord, 0, len(s.history))
	for i := len(s.history) - 1; i >= 0; i-- {
		if owned[s.history[i].GraphID] {
			out = append(out, s.history[i])
		}
	}
	return out, nil
}

// ImportGraphJSON parses a graph from raw JSON and saves it to the given server.
// Any serverId in the JSON is discarded by SaveGraph, which is the point: an
// exported graph is a shape to reuse, not an assignment to carry between
// installs. The id and creation time are discarded for the same reason: an
// import is always a new graph, so a file carrying the id of one that already
// exists (re-importing an export, or another server's) adds a copy rather than
// overwriting it (#429).
//
// Import is the door a graph written elsewhere comes through, so it refuses what
// the engine would only reject when the graph fires unattended: input over
// maxImportBytes, a node whose block is not registered, and a data wire the
// engine's type check fails. SaveGraph stays permissive, because the editor
// saves a half-wired graph while it is being built (#435).
func (s *SchedulerService) ImportGraphJSON(serverID, raw string) (models.Graph, error) {
	if len(raw) > maxImportBytes {
		return models.Graph{}, fmt.Errorf("graph JSON is %d bytes, over the %d byte import limit", len(raw), maxImportBytes)
	}
	var g models.Graph
	if err := json.Unmarshal([]byte(raw), &g); err != nil {
		return models.Graph{}, fmt.Errorf("parse graph JSON: %w", err)
	}
	for _, n := range g.Nodes {
		if _, ok := s.registry.Get(n.Type); !ok {
			return models.Graph{}, fmt.Errorf("node %q uses unknown block %q", n.ID, n.Type)
		}
	}
	if issues := validateGraphDataTypes(g, s.registry); len(issues) > 0 {
		return models.Graph{}, fmt.Errorf("data type validation failed: %s", strings.Join(issues, "; "))
	}
	g.ID = newID()
	g.CreatedAt = 0
	return s.SaveGraph(serverID, g)
}

// ─── Internal helpers ─────────────────────────────────────────────────────────

func (s *SchedulerService) addHistory(rec models.RunRecord) {
	s.mu.Lock()
	s.history = append(s.history, rec)
	if len(s.history) > historyCapacity {
		s.history = s.history[len(s.history)-historyCapacity:]
	}
	snapshot := make([]models.RunRecord, len(s.history))
	copy(snapshot, s.history)
	s.mu.Unlock()

	// Persist outside the lock; history is small and writes are infrequent.
	if err := s.writeHistory(snapshot); err != nil {
		slog.Error("scheduler: write history", "error", err)
	}
}

func (s *SchedulerService) loadHistory() ([]models.RunRecord, error) {
	data, err := os.ReadFile(filepath.Join(s.dataDir, "scheduler-history.json"))
	if os.IsNotExist(err) {
		return []models.RunRecord{}, nil
	}
	if err != nil {
		return nil, err
	}
	var history []models.RunRecord
	if err := json.Unmarshal(data, &history); err != nil {
		return nil, err
	}
	if len(history) > historyCapacity {
		history = history[len(history)-historyCapacity:]
	}
	return history, nil
}

func (s *SchedulerService) writeHistory(history []models.RunRecord) error {
	if s.dataDir == "" {
		return nil
	}
	data, err := json.Marshal(history)
	if err != nil {
		return err
	}
	return WriteDataFile(s.dataDir, "scheduler-history.json", data)
}

// runServerID is the server a graph acts on: the one it was authored against.
//
// A graph with no owner falls back to the active server, which is what every
// graph did before #236. That is the whole of the old behaviour, kept in one
// place for graphs the migration could not assign (scheduler_migrate.go), and
// it is why activeServerID below still exists. Those two are its only callers,
// and a third would be the ambient read coming back.
func (s *SchedulerService) runServerID(g models.Graph) string {
	if g.ServerID != "" {
		return g.ServerID
	}
	return s.activeServerID()
}

func (s *SchedulerService) activeServerID() string {
	if s.deps.config == nil {
		return ""
	}
	if id, err := s.deps.config.GetActiveServerID(); err == nil {
		return id
	}
	return ""
}

func (s *SchedulerService) loadGraphs() ([]models.Graph, error) {
	data, err := os.ReadFile(filepath.Join(s.dataDir, "scheduler.json"))
	if os.IsNotExist(err) {
		return []models.Graph{}, nil
	}
	if err != nil {
		return nil, err
	}
	var graphs []models.Graph
	if err := json.Unmarshal(data, &graphs); err != nil {
		return nil, err
	}
	return graphs, nil
}

func (s *SchedulerService) writeGraphs(graphs []models.Graph) error {
	data, err := json.Marshal(graphs)
	if err != nil {
		return err
	}
	return WriteDataFile(s.dataDir, "scheduler.json", data)
}

// primitiveMap returns the fixed set of safe primitive executors available to
// declarative manifest blocks. New primitives require a native code change.
func (s *SchedulerService) primitiveMap() map[string]ExecFunc {
	return map[string]ExecFunc{
		"rcon":       execRcon,
		"command":    execCommand,
		"http":       execHTTP,
		"backup":     execBackup,
		"write-attr": execWriteAttribute,
		"delay":      execDelay,
		"condition":  execCondition,
		"notify":     execNotify,
	}
}

// findTriggerNode returns the ID of the single trigger node in a graph.
func findTriggerNode(g models.Graph) (string, error) {
	var triggers []string
	for _, n := range g.Nodes {
		if len(n.Type) >= 8 && n.Type[:8] == "trigger." {
			triggers = append(triggers, n.ID)
		}
	}
	switch len(triggers) {
	case 0:
		return "", fmt.Errorf("graph %q has no trigger node", g.ID)
	case 1:
		return triggers[0], nil
	default:
		return "", fmt.Errorf("graph %q has multiple trigger nodes; add a single trigger only", g.ID)
	}
}

func newID() string {
	return fmt.Sprintf("%x", rand.Int63())
}

// listJSONFiles returns paths of *.json files in dir. Missing dir → nil, nil.
func listJSONFiles(dir string) ([]string, error) {
	entries, err := os.ReadDir(dir)
	if err != nil {
		if os.IsNotExist(err) {
			return nil, nil
		}
		return nil, err
	}
	var paths []string
	for _, e := range entries {
		if !e.IsDir() && filepath.Ext(e.Name()) == ".json" {
			paths = append(paths, filepath.Join(dir, e.Name()))
		}
	}
	return paths, nil
}

// readManifestFile reads a manifest that may be a single BlockDef or []BlockDef.
func readManifestFile(path string) ([]models.BlockDef, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	var defs []models.BlockDef
	if err := json.Unmarshal(data, &defs); err == nil {
		return defs, nil
	}
	var def models.BlockDef
	if err := json.Unmarshal(data, &def); err != nil {
		return nil, fmt.Errorf("not a BlockDef or []BlockDef: %w", err)
	}
	return []models.BlockDef{def}, nil
}
