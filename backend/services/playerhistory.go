package services

import (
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

// Who played when. The server keeps no such record, so Konnekt writes its own,
// one file per server, from the joins and leaves it reads off the console.

// maxPlayerSessions bounds what one player adds to the file.
const maxPlayerSessions = 50

// playerRecord is one player's sessions, newest first and never empty.
type playerRecord struct {
	UUID     string                 `json:"uuid"`
	Name     string                 `json:"name"`
	Sessions []models.PlayerSession `json:"sessions"`
}

// is matches on the UUID where both sides have one, since a name can change.
func (r *playerRecord) is(uuid, name string) bool {
	if r.UUID != "" && uuid != "" {
		return strings.EqualFold(r.UUID, uuid)
	}
	return strings.EqualFold(r.Name, name)
}

// records copies a server's history for a reader.
func (s *PlayerService) records(serverID string) []playerRecord {
	s.mu.Lock()
	defer s.mu.Unlock()
	out := []playerRecord{}
	for _, r := range s.historyLocked(serverID) {
		out = append(out, playerRecord{r.UUID, r.Name, slices.Clone(r.Sessions)})
	}
	return out
}

func (s *PlayerService) recordJoin(serverID, uuid, name string, at time.Time) {
	s.mu.Lock()
	defer s.mu.Unlock()
	records := s.historyLocked(serverID)
	i := slices.IndexFunc(records, func(r *playerRecord) bool { return r.is(uuid, name) })
	if i < 0 {
		i = len(records)
		records = append(records, &playerRecord{UUID: uuid})
		s.history[serverID] = records
	}
	r := records[i]
	r.Name = name
	if r.UUID == "" {
		r.UUID = uuid
	}
	r.Sessions = slices.Insert(r.Sessions, 0, models.PlayerSession{Joined: at.UnixMilli()})
	r.Sessions = r.Sessions[:min(len(r.Sessions), maxPlayerSessions)]
	s.saveLater(serverID)
}

func (s *PlayerService) recordLeave(serverID, name string, at time.Time) {
	s.endSessions(serverID, at, func(r *playerRecord) bool { return strings.EqualFold(r.Name, name) })
}

// recordStop ends every session, since a stopping server prints no leave for a
// player its process took down with it. A role set since the last save is in the
// world now or, after a crash, lost.
func (s *PlayerService) recordStop(serverID string, at time.Time) {
	s.endSessions(serverID, at, func(*playerRecord) bool { return true })
	s.mu.Lock()
	defer s.mu.Unlock()
	delete(s.setRole, serverID)
}

func (s *PlayerService) endSessions(serverID string, at time.Time, match func(*playerRecord) bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	ended := false
	for _, r := range s.historyLocked(serverID) {
		if match(r) && r.Sessions[0].Left == 0 {
			r.Sessions[0].Left = at.UnixMilli()
			ended = true
		}
	}
	if ended {
		s.saveLater(serverID)
	}
}

func (s *PlayerService) historyDir() string { return filepath.Join(s.dataDir, "player_history") }

func (s *PlayerService) historyLocked(serverID string) []*playerRecord {
	records, loaded := s.history[serverID]
	if !loaded {
		var err error
		if records, err = s.loadHistory(serverID); err != nil {
			slog.Error("players: load history", "server", serverID, "error", err)
		}
		s.history[serverID] = records
	}
	return records
}

// loadHistory also ends the sessions a crash of Konnekt left open, at the last
// time the server saved the player.
func (s *PlayerService) loadHistory(serverID string) ([]*playerRecord, error) {
	path := filepath.Join(s.historyDir(), serverID+".json")
	data, err := os.ReadFile(path)
	if os.IsNotExist(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	var records []*playerRecord
	if err := json.Unmarshal(data, &records); err != nil {
		// Set aside, because the next join writes this file again.
		if moveErr := os.Rename(path, path+".unreadable"); moveErr != nil {
			return nil, fmt.Errorf("%w; keep a copy: %w", err, moveErr)
		}
		return nil, err
	}
	records = slices.DeleteFunc(records, func(r *playerRecord) bool { return r == nil || len(r.Sessions) == 0 })
	dir, err := s.workingDir(serverID)
	if err != nil {
		return records, err
	}
	world, err := activeWorldPath(dir)
	if err != nil {
		return records, err
	}
	for _, r := range records {
		if last := &r.Sessions[0]; last.Left == 0 {
			last.Left = max(last.Joined, lastPlayed(world, r.UUID))
		}
	}
	return records, nil
}

// saveLater writes off the caller's goroutine, which is the server's console.
func (s *PlayerService) saveLater(serverID string) {
	s.saving.Add(1)
	go func() {
		defer s.saving.Done()
		if err := s.saveHistory(serverID); err != nil {
			slog.Error("players: save history", "server", serverID, "error", err)
		}
	}()
}

// saveHistory writes the history as it is now, so two saves that overtake each
// other still leave the newest.
func (s *PlayerService) saveHistory(serverID string) error {
	s.saveMu.Lock()
	defer s.saveMu.Unlock()
	data, err := json.Marshal(s.records(serverID))
	if err != nil {
		return err
	}
	return WriteDataFile(s.historyDir(), serverID+".json", data)
}

// Flush waits for the saves under way.
func (s *PlayerService) Flush() { s.saving.Wait() }
