package services

import (
	"cmp"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"time"

	"konnekt/backend/models"
)

type PlayerService struct {
	config *ConfigService
	server *ServerService

	confirmTimeout time.Duration

	mu      sync.Mutex
	dataDir string
	history map[string][]*playerRecord        // by server id, loaded on first use
	setRole map[string]map[string]roleSetting // by server id and lower-case name
	watches map[string]*consoleWatch          // by server id
	saveMu  sync.Mutex
	saving  sync.WaitGroup
}

// consoleWatch receives one server's console while a command waits for its answer.
type consoleWatch struct {
	// runMu holds one command at a time, so a console answer belongs to it.
	runMu sync.Mutex
	lines chan string // nil while no command waits, guarded by PlayerService.mu
}

func NewPlayerService(cfg *ConfigService, srv *ServerService) *PlayerService {
	return &PlayerService{
		config:         cfg,
		server:         srv,
		confirmTimeout: 5 * time.Second,
		history:        map[string][]*playerRecord{},
		setRole:        map[string]map[string]roleSetting{},
		watches:        map[string]*consoleWatch{},
	}
}

func (s *PlayerService) SetDataDir(dir string) { s.dataDir = dir }

// SetBus follows the events a player's history and a command's answer are read
// from. A Tap rather than Subscribe: a join and the leave after it must arrive
// in that order.
func (s *PlayerService) SetBus(b *EventBus) { b.Tap(s.onEvent) }

func (s *PlayerService) onEvent(event string, data any) {
	switch event {
	case EventLogLine:
		payload, ok := data.(map[string]string)
		if !ok {
			return
		}
		s.mu.Lock()
		defer s.mu.Unlock()
		watch := s.watches[payload["serverID"]]
		if watch == nil {
			return
		}
		select {
		case watch.lines <- payload["line"]:
		default: // Nobody waits, or a full buffer, which must not hold up the console.
		}
	case EventPlayerJoined:
		if payload, ok := data.(map[string]string); ok {
			s.recordJoin(payload["serverID"], payload["uuid"], payload["name"], time.Now())
		}
	case EventPlayerLeft:
		if payload, ok := data.(map[string]string); ok {
			s.recordLeave(payload["serverID"], payload["name"], time.Now())
		}
	case EventServerStopped:
		if payload, ok := data.(models.ServerStoppedEvent); ok {
			s.recordStop(payload.ServerID, time.Now())
		}
	}
}

// ─── Files the server keeps ───────────────────────────────────────────────────

// knownPlayer is an entry of usercache.json, ops.json, whitelist.json or
// banned-players.json; each file fills the fields it has.
type knownPlayer struct {
	UUID   string `json:"uuid"`
	Name   string `json:"name"`
	Level  int    `json:"level"`
	Reason string `json:"reason"`
}

type bannedIP struct {
	IP     string `json:"ip"`
	Reason string `json:"reason"`
}

// loadJSON reads one of the server's lists. A server that has not written the
// file yet has an empty list.
func loadJSON[T any](path string) ([]T, error) {
	data, err := os.ReadFile(path)
	if os.IsNotExist(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	var out []T
	if err := json.Unmarshal(data, &out); err != nil {
		return nil, fmt.Errorf("%s: %w", filepath.Base(path), err)
	}
	return out, nil
}

// readList is loadJSON for the roster, where one unreadable list must not hide
// the players in the others.
func readList[T any](dir, name string) []T {
	list, err := loadJSON[T](filepath.Join(dir, name))
	if err != nil {
		slog.Warn("players: read list", "file", name, "error", err)
	}
	return list
}

// lastPlayed is when the server last saved this player, in unix ms, or 0 when
// they never joined the world. Minecraft 26.1 moved playerdata to players/data.
func lastPlayed(world, uuid string) int64 {
	var last int64
	for _, dir := range []string{"playerdata", filepath.Join("players", "data")} {
		if info, err := os.Stat(filepath.Join(world, dir, uuid+".dat")); err == nil {
			last = max(last, info.ModTime().UnixMilli())
		}
	}
	return last
}

func (s *PlayerService) workingDir(serverID string) (string, error) {
	cfg, err := s.config.GetServerConfig(serverID)
	if err != nil {
		return "", err
	}
	return cfg.WorkingDir, nil
}

// ─── Roster ───────────────────────────────────────────────────────────────────

// roster merges the places a player can be known from. The first source to name
// a player wins, so the ones that see a rename first are added first.
type roster struct {
	players []*models.Player
}

func (r *roster) player(uuid, name string) *models.Player {
	for _, p := range r.players {
		if uuid != "" && strings.EqualFold(p.UUID, uuid) {
			return p
		}
	}
	for _, p := range r.players {
		if strings.EqualFold(p.Name, name) {
			if p.UUID == "" {
				p.UUID = uuid
			}
			return p
		}
	}
	p := &models.Player{Name: name, UUID: uuid}
	r.players = append(r.players, p)
	return p
}

// GetRoster returns every player the server knows, by name: online now, seen
// before, or on the op, whitelist or ban list.
func (s *PlayerService) GetRoster(serverID string) ([]models.Player, error) {
	dir, err := s.workingDir(serverID)
	if err != nil {
		return nil, err
	}
	world, err := activeWorldPath(dir)
	if err != nil {
		return nil, err
	}

	r := &roster{}
	for _, on := range s.server.GetActivePlayers(serverID) {
		p := r.player(on.UUID, on.Name)
		p.Online, p.IP = true, on.IP
	}
	for _, rec := range s.records(serverID) {
		p := r.player(rec.UUID, rec.Name)
		p.LastOnline = rec.Sessions[0].Left
	}
	for _, e := range readList[knownPlayer](dir, "usercache.json") {
		// The cache also holds names that were only ever looked up.
		if lastPlayed(world, e.UUID) > 0 {
			r.player(e.UUID, e.Name)
		}
	}
	for _, e := range readList[knownPlayer](dir, "ops.json") {
		r.player(e.UUID, e.Name).OpLevel = e.Level
	}
	for _, e := range readList[knownPlayer](dir, "whitelist.json") {
		r.player(e.UUID, e.Name).Whitelisted = true
	}
	for _, e := range readList[knownPlayer](dir, "banned-players.json") {
		p := r.player(e.UUID, e.Name)
		p.Banned, p.BanReason = true, e.Reason
	}

	roles := readFrangfurdRoles(dir)
	assigned := s.assignedRoles(serverID, world)
	out := make([]models.Player, 0, len(r.players))
	for _, p := range r.players {
		if p.Online {
			p.LastOnline = 0
		} else if p.UUID != "" {
			p.LastOnline = max(p.LastOnline, lastPlayed(world, p.UUID))
		}
		role := roles.of(assigned(p))
		p.Role, p.RoleName = role.ID, role.Name
		out = append(out, *p)
	}
	slices.SortFunc(out, func(a, b models.Player) int {
		return cmp.Compare(strings.ToLower(a.Name), strings.ToLower(b.Name))
	})
	return out, nil
}

// GetDetail returns one player with their sessions. A name the server does not
// know comes back as that name alone.
func (s *PlayerService) GetDetail(serverID, name string) (models.Player, error) {
	players, err := s.GetRoster(serverID)
	if err != nil {
		return models.Player{}, err
	}
	i := slices.IndexFunc(players, func(p models.Player) bool { return strings.EqualFold(p.Name, name) })
	if i < 0 {
		return models.Player{Name: name}, nil
	}
	p := players[i]
	for _, rec := range s.records(serverID) {
		if rec.is(p.UUID, p.Name) {
			p.Sessions = rec.Sessions
			break
		}
	}
	return p, nil
}

func (s *PlayerService) GetAccess(serverID string) (models.PlayerAccess, error) {
	dir, err := s.workingDir(serverID)
	if err != nil {
		return models.PlayerAccess{}, err
	}
	on, err := whitelistOn(dir)
	if err != nil {
		return models.PlayerAccess{}, err
	}
	access := models.PlayerAccess{
		WhitelistOn: on,
		IPBans:      []models.IPBan{},
		Roles:       readFrangfurdRoles(dir).list,
	}
	for _, b := range readList[bannedIP](dir, "banned-ips.json") {
		access.IPBans = append(access.IPBans, models.IPBan(b))
	}
	return access, nil
}

func whitelistOn(dir string) (bool, error) {
	props, err := readProperties(filepath.Join(dir, "server.properties"))
	return props["white-list"] == "true", err
}

// ─── Changes ──────────────────────────────────────────────────────────────────

// refusals are the answers that end the wait at once. A server in another
// language, or a plugin's own wording, runs into the timeout instead.
var refusals = []string{
	"That player does not exist",
	"Unknown or incomplete command",
	"There is no role called",
}

var errUnconfirmed = errors.New("the server did not confirm the change")

// run sends a command and waits until confirmed reports its effect. confirmed is
// asked with each console line the server prints, and with "" in between.
//
// shortcut: changes need a running server, which is what rewrites its lists.
// Editing them while it is stopped is a second path, when someone needs it.
func (s *PlayerService) run(serverID, command string, confirmed func(line string) bool) error {
	s.mu.Lock()
	watch := s.watches[serverID]
	if watch == nil {
		watch = &consoleWatch{}
		s.watches[serverID] = watch
	}
	s.mu.Unlock()
	watch.runMu.Lock()
	defer watch.runMu.Unlock()

	lines := make(chan string, 256)
	s.mu.Lock()
	watch.lines = lines
	s.mu.Unlock()
	defer func() {
		s.mu.Lock()
		watch.lines = nil
		s.mu.Unlock()
	}()

	if err := s.server.SendCommand(serverID, command); err != nil {
		return err
	}
	timeout := time.After(s.confirmTimeout)
	poll := time.NewTicker(100 * time.Millisecond)
	defer poll.Stop()
	for {
		line := ""
		select {
		case line = <-lines:
		case <-poll.C:
		case <-timeout:
			return errUnconfirmed
		}
		if confirmed(line) {
			return nil
		}
		if _, answer, ok := strings.Cut(line, "]: "); ok {
			for _, r := range refusals {
				if strings.HasPrefix(answer, r) {
					return fmt.Errorf("the server answered: %s", answer)
				}
			}
		}
	}
}

// runOnPlayer is run for a command that puts one player on a list or takes them
// off it, confirmed by the list.
func (s *PlayerService) runOnPlayer(serverID, name, command, list string, listed bool) error {
	if err := ValidPlayerName(name); err != nil {
		return err
	}
	dir, err := s.workingDir(serverID)
	if err != nil {
		return err
	}
	return s.run(serverID, command, func(string) bool {
		// An error here is the server half way through writing the file.
		entries, err := loadJSON[knownPlayer](filepath.Join(dir, list))
		return err == nil && listed == slices.ContainsFunc(entries, func(e knownPlayer) bool {
			return strings.EqualFold(e.Name, name)
		})
	})
}

func (s *PlayerService) Ban(serverID, name, reason string) error {
	return s.runOnPlayer(serverID, name, strings.TrimSpace("ban "+name+" "+reason), "banned-players.json", true)
}

func (s *PlayerService) Pardon(serverID, name string) error {
	return s.runOnPlayer(serverID, name, "pardon "+name, "banned-players.json", false)
}

func (s *PlayerService) SetOp(serverID, name string, op bool) error {
	command := "deop "
	if op {
		command = "op "
	}
	return s.runOnPlayer(serverID, name, command+name, "ops.json", op)
}

func (s *PlayerService) SetWhitelisted(serverID, name string, whitelisted bool) error {
	command := "whitelist remove "
	if whitelisted {
		command = "whitelist add "
	}
	return s.runOnPlayer(serverID, name, command+name, "whitelist.json", whitelisted)
}

func (s *PlayerService) SetWhitelistOn(serverID string, on bool) error {
	dir, err := s.workingDir(serverID)
	if err != nil {
		return err
	}
	command := "whitelist off"
	if on {
		command = "whitelist on"
	}
	return s.run(serverID, command, func(string) bool {
		now, err := whitelistOn(dir)
		return err == nil && now == on
	})
}

func (s *PlayerService) BanIP(serverID, ip, reason string) error {
	return s.runOnIP(serverID, ip, "ban-ip", reason, true)
}

func (s *PlayerService) PardonIP(serverID, ip string) error {
	return s.runOnIP(serverID, ip, "pardon-ip", "", false)
}

// runOnIP takes an address only: ban-ip also accepts a player's name.
func (s *PlayerService) runOnIP(serverID, ip, command, reason string, listed bool) error {
	addr := net.ParseIP(ip)
	if addr == nil {
		return fmt.Errorf("%q is not an IP address", ip)
	}
	dir, err := s.workingDir(serverID)
	if err != nil {
		return err
	}
	command = strings.TrimSpace(command + " " + ip + " " + reason)
	return s.run(serverID, command, func(string) bool {
		bans, err := loadJSON[bannedIP](filepath.Join(dir, "banned-ips.json"))
		return err == nil && listed == slices.ContainsFunc(bans, func(b bannedIP) bool {
			return addr.Equal(net.ParseIP(b.IP))
		})
	})
}
