package services

import (
	"net"
	"slices"
	"sync"
	"testing"
)

// The replies are the servers' own strings: Paper's tps, NeoForge 1.21.1's
// commands.neoforge.tps.* and vanilla 1.21.1's commands.tick.query.* (mcmeta),
// filled in as each formats its numbers.
func TestTPSProbeParse(t *testing.T) {
	cases := []struct {
		name, flavor, resp string
		want               float64
		ok                 bool
	}{
		{"paper", "paper", "TPS from last 1m, 5m, 15m: *20.0, 20.0, 20.0", 20, true},
		{"paper lagging", "paper", "TPS from last 1m, 5m, 15m: 17.53, 19.1, 19.8", 17.53, true},
		{"neoforge", "neoforge", "Overworld: 19.871 TPS (4.512 ms/tick)The Nether: 20.000 TPS (0.103 ms/tick)Overall: 19.500 TPS (5.104 ms/tick)", 19.5, true},
		{"neoforge decimal comma", "neoforge", "Overworld: 20,000 TPS (3,120 ms/tick)Overall: 18,250 TPS (3,402 ms/tick)", 18.25, true},
		{"neoforge unknown command", "neoforge", "Unknown or incomplete command, see below for error", 0, false},
		{"forge", "forge", "Overall: Mean tick time: 3.123 ms. Mean TPS: 20.000", 20, true},
		{"vanilla", "vanilla", "The game is running normallyTarget tick rate: 20.0 per second.\nAverage time per tick: 40.0ms (Target: 50.0ms)", 20, true},
		{"vanilla slow", "vanilla", "Target tick rate: 20.0 per second.\nAverage time per tick: 80.0ms (Target: 50.0ms)", 12.5, true},
		{"vanilla sprinting", "vanilla", "Target tick rate: 20.0 per second (ignored, reference only).\nAverage time per tick: 100.0ms", 10, true},
		{"vanilla zero", "vanilla", "Average time per tick: 0.0ms (Target: 50.0ms)", 0, false},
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

// fakeRconReplies serves any number of connections, answering each command
// from replies (unknown ones get vanilla's error text), and records the
// commands in the order they arrived.
func fakeRconReplies(t *testing.T, replies map[string]string) (addr string, commands func() []string) {
	t.Helper()
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatalf("listen: %v", err)
	}
	t.Cleanup(func() { _ = ln.Close() })
	var mu sync.Mutex
	var seen []string
	go func() {
		for {
			conn, err := ln.Accept()
			if err != nil {
				return
			}
			authID, _, _, err := readPacket(conn)
			if err == nil && writePacket(conn, authID, rconPacketCommand, "") == nil {
				if id, _, cmd, err := readPacket(conn); err == nil {
					mu.Lock()
					seen = append(seen, cmd)
					mu.Unlock()
					reply, known := replies[cmd]
					if !known {
						reply = "Unknown or incomplete command, see below for error"
					}
					_ = writePacket(conn, id, 0, reply)
				}
			}
			_ = conn.Close()
		}
	}()
	return ln.Addr().String(), func() []string {
		mu.Lock()
		defer mu.Unlock()
		return append([]string(nil), seen...)
	}
}

func TestQueryTPSDetectsNeoForgeOnce(t *testing.T) {
	addr, commands := fakeRconReplies(t, map[string]string{
		"neoforge tps": "Overall: 20.000 TPS (3.000 ms/tick)",
		"tick query":   "Average time per tick: 3.0ms (Target: 50.0ms)",
	})
	s := &serverInstance{instanceDeps: &instanceDeps{rcon: NewRconService()}, rconAddr: addr}
	for range 2 {
		if tps, ok := s.queryTPSViaRcon(); !ok || tps != 20 {
			t.Fatalf("queryTPSViaRcon = %v, %v; want 20, true", tps, ok)
		}
	}
	want := []string{"tps", "neoforge tps", "neoforge tps"}
	if got := commands(); !slices.Equal(got, want) {
		t.Errorf("commands = %q, want %q", got, want)
	}
}

// A server that answers but matches no probe is asked once per boot, not on
// every poll: each probe is a logged RCON connection.
func TestQueryTPSStopsProbingUnsupported(t *testing.T) {
	addr, commands := fakeRconReplies(t, nil)
	s := &serverInstance{instanceDeps: &instanceDeps{rcon: NewRconService()}, rconAddr: addr}
	for range 2 {
		if _, ok := s.queryTPSViaRcon(); ok {
			t.Fatal("queryTPSViaRcon ok on a server no probe matches")
		}
	}
	if got := commands(); len(got) != len(tpsProbes) {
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
