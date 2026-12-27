package services

import (
	"cmp"
	"compress/gzip"
	"encoding/json"
	"fmt"
	"log/slog"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"time"

	"konnekt/backend/models"
)

// Roles from the Frangfurd Roles mod: the roles are a config file, who has
// which is saved with the world, and `frole set` changes it.

type frangfurdRoles struct {
	defaultID string
	list      []models.PlayerRole // heaviest first
}

// readFrangfurdRoles returns no roles on a server without the mod's file.
func readFrangfurdRoles(dir string) frangfurdRoles {
	out := frangfurdRoles{list: []models.PlayerRole{}}
	data, err := os.ReadFile(filepath.Join(dir, "config", "frangfurd_roles.json"))
	if os.IsNotExist(err) {
		return out
	}
	type role struct {
		ID     string `json:"id"`
		Name   string `json:"name"`
		Weight int    `json:"weight"`
	}
	var file struct {
		Default string `json:"default"`
		Roles   []role `json:"roles"`
	}
	if err == nil {
		err = json.Unmarshal(data, &file)
	}
	if err != nil {
		slog.Warn("players: read roles", "error", err)
		return out
	}
	slices.SortFunc(file.Roles, func(a, b role) int {
		return cmp.Or(cmp.Compare(b.Weight, a.Weight), cmp.Compare(a.ID, b.ID))
	})
	out.defaultID = file.Default
	for _, r := range file.Roles {
		out.list = append(out.list, models.PlayerRole{ID: r.ID, Name: cmp.Or(strings.TrimSpace(r.Name), r.ID)})
	}
	return out
}

func (r frangfurdRoles) get(id string) (models.PlayerRole, bool) {
	i := slices.IndexFunc(r.list, func(role models.PlayerRole) bool { return role.ID == id })
	if i < 0 {
		return models.PlayerRole{}, false
	}
	return r.list[i], true
}

// of is the role an assignment comes to: the default without one, or when the
// file no longer has the role.
func (r frangfurdRoles) of(assigned string) models.PlayerRole {
	if role, ok := r.get(assigned); ok {
		return role
	}
	role, _ := r.get(r.defaultID) //nolint:errcheck // a bool: the zero role stands for no roles
	return role
}

// roleSetting is a role set from here that the world's file may not show yet.
type roleSetting struct {
	role string
	at   time.Time
}

// assignedRoles returns the lookup of a player's assigned role id.
//
// shortcut: the server writes the file when it saves the world, so a role set in
// the game shows here after the next save. When that is too late, the mod has to
// export its assignments.
func (s *PlayerService) assignedRoles(serverID, world string) func(*models.Player) string {
	path := filepath.Join(world, "data", "frangfurd_roles_assignments.dat")
	saved, savedAt, err := readRoleAssignments(path)
	if err != nil && !os.IsNotExist(err) {
		slog.Warn("players: read role assignments", "error", err)
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	recent := map[string]string{}
	for name, set := range s.setRole[serverID] {
		if set.at.After(savedAt) {
			recent[name] = set.role
		}
	}
	return func(p *models.Player) string {
		if role, ok := recent[strings.ToLower(p.Name)]; ok {
			return role
		}
		return saved[strings.ToLower(p.UUID)]
	}
}

func readRoleAssignments(path string) (map[string]string, time.Time, error) {
	f, err := os.Open(path)
	if err != nil {
		return nil, time.Time{}, err
	}
	defer f.Close()
	info, err := f.Stat()
	if err != nil {
		return nil, time.Time{}, err
	}
	gr, err := gzip.NewReader(f)
	if err != nil {
		return nil, time.Time{}, fmt.Errorf("nbt: gzip: %w", err)
	}
	defer gr.Close()
	root, err := readNamedTag(gr)
	if err != nil {
		return nil, time.Time{}, fmt.Errorf("nbt: parse: %w", err)
	}
	out := map[string]string{}
	if list := compoundGet(compoundGet(root, "data"), "assignments"); list != nil {
		for _, e := range list.list {
			out[strings.ToLower(stringGet(e, "player"))] = stringGet(e, "role")
		}
	}
	return out, info.ModTime(), nil
}

// SetRole gives a player a role. The mod has no way to take one away: the
// default role is what a player without one has.
func (s *PlayerService) SetRole(serverID, name, roleID string) error {
	if err := ValidPlayerName(name); err != nil {
		return err
	}
	dir, err := s.workingDir(serverID)
	if err != nil {
		return err
	}
	role, ok := readFrangfurdRoles(dir).get(roleID)
	if !ok {
		return fmt.Errorf("there is no role %q", roleID)
	}
	answer := strings.ToLower("]: " + name + " is now " + role.Name)
	if err := s.run(serverID, "frole set "+name+" "+role.ID, func(line string) bool {
		return strings.HasSuffix(strings.ToLower(line), answer)
	}); err != nil {
		return err
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.setRole[serverID] == nil {
		s.setRole[serverID] = map[string]roleSetting{}
	}
	s.setRole[serverID][strings.ToLower(name)] = roleSetting{role: role.ID, at: time.Now()}
	return nil
}
