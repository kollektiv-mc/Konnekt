package services

import (
	"net"
	"slices"
	"testing"
)

// The replies are the servers' own strings: Paper's mspt, Spigot's tps, NeoForge 1.21.1's
// commands.neoforge.tps.* and vanilla 1.21.1's commands.tick.query.* (mcmeta),
// filled in as each formats its numbers.
func TestTPSProbeParse(t *testing.T) {
	cases := []struct {
		name, flavor, resp string
		want               float64
		ok                 bool
	}{
		{"paper", "paper", "Server tick times (avg/min/max) from last 5s, 10s, 1m:\n◴ 0.8/1.7/43.3, 0.4/1.7/43.3, 0.1/1.7/43.3\n", 20, true},
		{"paper lagging", "paper", "Server tick times (avg/min/max) from last 5s, 10s, 1m:\n◴ 80.0/1.7/343.3, 40.4/1.7/343.3, 10.1/1.7/343.3\n", 12.5, true},
		{"paper decimal comma", "paper", "Server tick times (avg/min/max) from last 5s, 10s, 1m:\n◴ 62,5/1,3/111,3, 2,1/1,3/111,3, 2,1/1,3/111,3\n", 16, true},
		{"paper just booted", "paper", "Server tick times (avg/min/max) from last 5s, 10s, 1m:\n◴ 0.0/0.0/0.0, 0.0/0.0/0.0, 0.0/0.0/0.0\n", 20, true},
		{"paper without mspt", "paper", "Unknown or incomplete command, see below for error", 0, false},
		{"spigot", "spigot", "TPS from last 1m, 5m, 15m: *20.0, 20.0, 20.0", 20, true},
		{"spigot lagging", "spigot", "TPS from last 1m, 5m, 15m: 17.53, 19.1, 19.8", 17.53, true},
		{"neoforge", "neoforge", "Overworld: 19.871 TPS (4.512 ms/tick)The Nether: 20.000 TPS (0.103 ms/tick)Overall: 19.500 TPS (5.104 ms/tick)", 19.5, true},
		{"neoforge decimal comma", "neoforge", "Overworld: 20,000 TPS (3,120 ms/tick)Overall: 18,250 TPS (3,402 ms/tick)", 18.25, true},
		{"neoforge unknown command", "neoforge", "Unknown or incomplete command, see below for error", 0, false},
		{"forge", "forge", "Overall: Mean tick time: 3.123 ms. Mean TPS: 20.000", 20, true},
		{"vanilla", "vanilla", "The game is running normallyTarget tick rate: 20.0 per second.\nAverage time per tick: 40.0ms (Target: 50.0ms)", 20, true},
		{"vanilla slow", "vanilla", "Target tick rate: 20.0 per second.\nAverage time per tick: 80.0ms (Target: 50.0ms)", 12.5, true},
		{"vanilla sprinting", "vanilla", "Target tick rate: 20.0 per second (ignored, reference only).\nAverage time per tick: 100.0ms", 10, true},
		{"vanilla zero", "vanilla", "Average time per tick: 0.0ms (Target: 50.0ms)", 20, true},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			p := tpsProbeFor(t, tc.flavor)
			got, ok := p.parse(tc.resp)
			if ok != tc.ok || got != tc.want {
				t.Errorf("parse = %v, %v; want %v, %v", got, ok, tc.want, tc.ok)
			}
		})
	}
}

func tpsProbeFor(t *testing.T, flavor string) tpsProbe {
	t.Helper()
	for _, p := range tpsProbes {
		if p.flavor == flavor {
			return p
		}
	}
	t.Fatalf("no probe for %q", flavor)
	return tpsProbe{}
}

func TestQueryTPSDetectsNeoForgeOnce(t *testing.T) {
	rec := newRconRecorder()
	rec.replies = map[string]string{
		"neoforge tps": "Overall: 20.000 TPS (3.000 ms/tick)",
		"tick query":   "Average time per tick: 3.0ms (Target: 50.0ms)",
	}
	addr := rconServerLoop(t, rec.serve)
	s := &serverInstance{instanceDeps: &instanceDeps{rcon: NewRconService()}, rconAddr: addr}
	for range 2 {
		if tps, ok := s.queryTPSViaRcon(); !ok || tps != 20 {
			t.Fatalf("queryTPSViaRcon = %v, %v; want 20, true", tps, ok)
		}
	}
	want := []string{"mspt", "tps", "neoforge tps", "neoforge tps"}
	if got := rec.commands(t, len(want)); !slices.Equal(got, want) {
		t.Errorf("commands = %q, want %q", got, want)
	}
	if got := rec.loginCount(); got != 1 {
		t.Errorf("logins = %d, want every poll on one connection", got)
	}
}

// A server that answers but matches no probe is asked once per boot, not on
// every poll.
func TestQueryTPSStopsProbingUnsupported(t *testing.T) {
	rec := newRconRecorder()
	addr := rconServerLoop(t, rec.serve)
	s := &serverInstance{instanceDeps: &instanceDeps{rcon: NewRconService()}, rconAddr: addr}
	for range 2 {
		if _, ok := s.queryTPSViaRcon(); ok {
			t.Fatal("queryTPSViaRcon ok on a server no probe matches")
		}
	}
	if got := rec.commands(t, len(tpsProbes)); len(got) != len(tpsProbes) {
		t.Errorf("commands = %q, want each probe once", got)
	}
}

// RCON being unreachable says nothing about the flavour, so the next poll
// detects again rather than giving up for the boot.
func TestQueryTPSRetriesAfterRconFailure(t *testing.T) {
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatalf("listen: %v", err)
	}
	addr := ln.Addr().String()
	_ = ln.Close()
	s := &serverInstance{instanceDeps: &instanceDeps{rcon: NewRconService()}, rconAddr: addr}
	if _, ok := s.queryTPSViaRcon(); ok {
		t.Fatal("queryTPSViaRcon ok with RCON down")
	}
	if s.rconFlavor != "" {
		t.Errorf("rconFlavor = %q after a dial failure, want empty", s.rconFlavor)
	}
}
