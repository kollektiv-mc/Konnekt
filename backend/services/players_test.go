package services

import (
	"bytes"
	"compress/gzip"
	"encoding/binary"
	"errors"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"

	"konnekt/backend/models"
)

const (
	snadrochka  = "5d818448-9c12-4adb-b41b-bda6a2d5938d"
	crocodealer = "34a873a3-fb2b-48f9-a5ae-d94138e19660"
	frogipogi   = "6a1cf547-d5cd-42c7-a005-12fff7f50e8d"
)

// playerFixture is a player service over one configured server whose files are in dir.
type playerFixture struct {
	*PlayerService
	server *ServerService
	bus    *EventBus
	config *ConfigService
	data   string
	dir    string
}

func newPlayerFixture(t *testing.T) *playerFixture {
	t.Helper()
	f := &playerFixture{data: t.TempDir(), dir: t.TempDir()}
	f.server, f.bus = newServerFixture()
	f.config = NewConfigService()
	f.config.SetDataDir(f.data)
	if err := f.config.SaveServerConfig(models.ServerConfig{ID: fixtureServerID, Name: "Test", WorkingDir: f.dir}); err != nil {
		t.Fatalf("save config: %v", err)
	}
	f.PlayerService = NewPlayerService(f.config, f.server)
	f.confirmTimeout = 300 * time.Millisecond
	f.SetDataDir(f.data)
	f.SetBus(f.bus)
	t.Cleanup(f.Flush)
	return f
}

func (f *playerFixture) write(t *testing.T, name, content string) string {
	t.Helper()
	path := filepath.Join(f.dir, name)
	if err := os.MkdirAll(filepath.Dir(path), 0755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, []byte(content), 0644); err != nil {
		t.Fatal(err)
	}
	return path
}

func (f *playerFixture) player(t *testing.T, name string) models.Player {
	t.Helper()
	p, err := f.GetDetail(fixtureServerID, name)
	if err != nil {
		t.Fatalf("GetDetail(%s): %v", name, err)
	}
	return p
}

// answeringStdin plays the running server: answer gets each command, off the
// caller's goroutine as a server would.
type answeringStdin struct {
	sent   []string
	answer func(command string)
}

func (s *answeringStdin) Write(p []byte) (int, error) {
	command := strings.TrimSpace(string(p))
	s.sent = append(s.sent, command)
	go s.answer(command)
	return len(p), nil
}

func (*answeringStdin) Close() error { return nil }

// boot starts the fixture server with answer behind its console.
func (f *playerFixture) boot(t *testing.T, answer func(command string)) (*serverInstance, *answeringStdin) {
	t.Helper()
	release, _ := fakeRunningServer(t, f.server)
	in, stdin := f.server.instanceFor(fixtureServerID), &answeringStdin{answer: answer}
	in.mu.Lock()
	in.stdin = stdin
	exited := in.exited
	in.mu.Unlock()
	// Its stop is written to the history, which has to be over before the
	// directory goes.
	t.Cleanup(func() { release(); <-exited; f.Flush() })
	return in, stdin
}

func TestRosterListsEveryKnownPlayer(t *testing.T) {
	f := newPlayerFixture(t)
	f.write(t, "server.properties", "level-name=Frangfurd\n")
	f.write(t, "usercache.json", `[{"name":"Snadrochka","uuid":"`+snadrochka+`"},
		{"name":"crocodealer420","uuid":"`+crocodealer+`"},{"name":"looked_up","uuid":"0"}]`)
	f.write(t, "ops.json", `[{"name":"Snadrochka","uuid":"`+snadrochka+`","level":4}]`)
	f.write(t, "whitelist.json", `[{"name":"old_name","uuid":"`+snadrochka+`"},{"name":"ceramichello","uuid":"1"}]`)
	f.write(t, "banned-players.json", `[{"name":"frogipogi","uuid":"`+frogipogi+`","reason":"griefing"}]`)
	seen := time.UnixMilli(1_700_000_000_000)
	for _, path := range []string{
		// The layout up to 1.21, and the one since 26.1.
		f.write(t, "Frangfurd/playerdata/"+snadrochka+".dat", ""),
		f.write(t, "Frangfurd/players/data/"+crocodealer+".dat", ""),
	} {
		if err := os.Chtimes(path, seen, seen); err != nil {
			t.Fatal(err)
		}
	}

	got, err := f.GetRoster(fixtureServerID)
	if err != nil {
		t.Fatal(err)
	}
	want := []models.Player{
		{Name: "ceramichello", UUID: "1", Whitelisted: true},
		{Name: "crocodealer420", UUID: crocodealer, LastOnline: seen.UnixMilli()},
		{Name: "frogipogi", UUID: frogipogi, Banned: true, BanReason: "griefing"},
		{Name: "Snadrochka", UUID: snadrochka, LastOnline: seen.UnixMilli(), OpLevel: 4, Whitelisted: true},
	}
	if !slices.EqualFunc(got, want, samePlayer) {
		t.Errorf("roster\n got %+v\nwant %+v", got, want)
	}
}

func samePlayer(a, b models.Player) bool {
	return a.Name == b.Name && a.UUID == b.UUID && a.LastOnline == b.LastOnline && a.OpLevel == b.OpLevel &&
		a.Whitelisted == b.Whitelisted && a.Banned == b.Banned && a.BanReason == b.BanReason && a.Online == b.Online
}

func TestRosterSurvivesAnUnreadableList(t *testing.T) {
	f := newPlayerFixture(t)
	f.write(t, "ops.json", `[{"name":`)
	f.write(t, "whitelist.json", `[{"name":"Snadrochka","uuid":"`+snadrochka+`"}]`)
	if p := f.player(t, "snadrochka"); !p.Whitelisted || p.OpLevel != 0 {
		t.Errorf("player = %+v, want the whitelist read and no op level", p)
	}
}

func TestPlayerSessionsSurviveARestart(t *testing.T) {
	f := newPlayerFixture(t)
	in, _ := f.boot(t, func(string) {})
	in.recordPlayerField("Snadrochka", func(sess *playerSession) { sess.uuid = snadrochka })
	in.streamOutput(strings.NewReader("[10:00:00] [Server thread/INFO]: Snadrochka joined the game\n"))
	if p := f.player(t, "Snadrochka"); !p.Online || p.UUID != snadrochka || len(p.Sessions) != 1 || p.Sessions[0].Left != 0 {
		t.Fatalf("after the join: %+v", p)
	}
	in.streamOutput(strings.NewReader("[10:05:00] [Server thread/INFO]: Snadrochka left the game\n"))
	in.streamOutput(strings.NewReader("[10:06:00] [Server thread/INFO]: crocodealer420 joined the game\n"))
	f.Flush()

	// Konnekt dies here, with crocodealer420 still on.
	again := NewPlayerService(f.config, NewServerService())
	again.SetDataDir(f.data)
	left, err := again.GetDetail(fixtureServerID, "Snadrochka")
	if err != nil {
		t.Fatal(err)
	}
	if len(left.Sessions) != 1 || left.Sessions[0].Left == 0 || left.LastOnline != left.Sessions[0].Left {
		t.Errorf("Snadrochka after a restart: %+v", left)
	}
	cut, err := again.GetDetail(fixtureServerID, "crocodealer420")
	if err != nil {
		t.Fatal(err)
	}
	if len(cut.Sessions) != 1 || cut.Sessions[0].Left != cut.Sessions[0].Joined {
		t.Errorf("crocodealer420 after a restart: %+v", cut)
	}
}

func TestServerStopEndsOpenSessions(t *testing.T) {
	f := newPlayerFixture(t)
	f.recordJoin(fixtureServerID, snadrochka, "Snadrochka", time.UnixMilli(1000))
	f.bus.Emit(EventServerStopped, models.ServerStoppedEvent{ServerID: fixtureServerID})
	if p := f.player(t, "Snadrochka"); len(p.Sessions) != 1 || p.Sessions[0].Left == 0 {
		t.Errorf("sessions = %+v, want one that ended", p.Sessions)
	}
}

func TestUnreadableHistoryIsSetAside(t *testing.T) {
	f := newPlayerFixture(t)
	if err := WriteDataFile(f.historyDir(), fixtureServerID+".json", []byte("[{")); err != nil {
		t.Fatal(err)
	}
	f.recordJoin(fixtureServerID, snadrochka, "Snadrochka", time.Now())
	f.Flush()
	kept, err := os.ReadFile(filepath.Join(f.historyDir(), fixtureServerID+".json.unreadable"))
	if err != nil || string(kept) != "[{" {
		t.Errorf("set aside = %q, %v", kept, err)
	}
}

func TestPlayerChangeWaitsForTheServersList(t *testing.T) {
	f := newPlayerFixture(t)
	f.confirmTimeout = 5 * time.Second
	_, stdin := f.boot(t, func(string) {
		time.Sleep(50 * time.Millisecond)
		f.write(t, "whitelist.json", `[{"name":"Snadrochka","uuid":"`+snadrochka+`"}]`)
	})
	if err := f.SetWhitelisted(fixtureServerID, "snadrochka", true); err != nil {
		t.Fatal(err)
	}
	if !slices.Equal(stdin.sent, []string{"whitelist add snadrochka"}) || !f.player(t, "Snadrochka").Whitelisted {
		t.Errorf("sent %q, player %+v", stdin.sent, f.player(t, "Snadrochka"))
	}
}

func TestPlayerChangeReportsTheRefusal(t *testing.T) {
	f := newPlayerFixture(t)
	f.confirmTimeout = 5 * time.Second
	f.boot(t, func(string) {
		f.server.instanceFor(fixtureServerID).emitConsoleLine("[10:00:00] [Server thread/INFO]: That player does not exist")
	})
	err := f.SetOp(fixtureServerID, "nobody", true)
	if err == nil || !strings.Contains(err.Error(), "That player does not exist") {
		t.Errorf("err = %v, want the server's answer", err)
	}
}

func TestPlayerChangeFailsWithoutAnAnswer(t *testing.T) {
	f := newPlayerFixture(t)
	if err := f.Ban(fixtureServerID, "Snadrochka", ""); !errors.Is(err, errServerNotRunning) {
		t.Errorf("stopped server: %v", err)
	}
	f.boot(t, func(string) {})
	if err := f.Ban(fixtureServerID, "Snadrochka", "x"); !errors.Is(err, errUnconfirmed) {
		t.Errorf("silent server: %v", err)
	}
	if err := f.Pardon(fixtureServerID, "@a"); !errors.Is(err, ErrPlayerName) {
		t.Errorf("selector: %v", err)
	}
}

func TestAccessChangesReadBackTheirFiles(t *testing.T) {
	f := newPlayerFixture(t)
	f.confirmTimeout = 5 * time.Second
	_, stdin := f.boot(t, func(command string) {
		switch command {
		case "whitelist on":
			f.write(t, "server.properties", "white-list=true\n")
		case "ban-ip 203.0.113.7 spam":
			f.write(t, "banned-ips.json", `[{"ip":"203.0.113.7","reason":"spam"}]`)
		case "pardon-ip 203.0.113.7":
			f.write(t, "banned-ips.json", `[]`)
		}
	})
	if err := f.SetWhitelistOn(fixtureServerID, true); err != nil {
		t.Errorf("whitelist on: %v", err)
	}
	if err := f.BanIP(fixtureServerID, "203.0.113.7", "spam"); err != nil {
		t.Errorf("ban ip: %v", err)
	}
	access, err := f.GetAccess(fixtureServerID)
	if err != nil || !access.WhitelistOn || !slices.Equal(access.IPBans, []models.IPBan{{IP: "203.0.113.7", Reason: "spam"}}) {
		t.Errorf("access = %+v, %v", access, err)
	}
	if err := f.PardonIP(fixtureServerID, "203.0.113.7"); err != nil {
		t.Errorf("pardon ip: %v", err)
	}
	// ban-ip takes a player's name as well, which would ban their address.
	if err := f.BanIP(fixtureServerID, "Snadrochka", ""); err == nil {
		t.Error("a name passed as an address")
	}
	if len(stdin.sent) != 3 {
		t.Errorf("sent %q, want three commands", stdin.sent)
	}
}

const testRoles = `{"default":"visitor","roles":[
	{"id":"visitor","name":"Visitor","weight":10},{"id":"admin","name":"Admin","weight":30},
	{"id":"builder","name":"","weight":20}]}`

// roleAssignments is the mod's saved data: root, data, a list of player and role.
func roleAssignments(t *testing.T, roles map[string]string) string {
	t.Helper()
	var b bytes.Buffer
	str := func(s string) {
		binary.Write(&b, binary.BigEndian, uint16(len(s)))
		b.WriteString(s)
	}
	b.WriteByte(10)
	str("")
	b.WriteByte(10)
	str("data")
	b.WriteByte(9)
	str("assignments")
	b.WriteByte(10)
	binary.Write(&b, binary.BigEndian, int32(len(roles)))
	for player, role := range roles {
		b.WriteByte(8)
		str("player")
		str(player)
		b.WriteByte(8)
		str("role")
		str(role)
		b.WriteByte(0)
	}
	b.WriteByte(0)
	b.WriteByte(0)
	var out bytes.Buffer
	gz := gzip.NewWriter(&out)
	if _, err := gz.Write(b.Bytes()); err != nil {
		t.Fatal(err)
	}
	if err := gz.Close(); err != nil {
		t.Fatal(err)
	}
	return out.String()
}

func TestFrangfurdRolesOfPlayers(t *testing.T) {
	f := newPlayerFixture(t)
	f.write(t, "whitelist.json", `[{"name":"Snadrochka","uuid":"`+snadrochka+`"},
		{"name":"crocodealer420","uuid":"`+crocodealer+`"},{"name":"frogipogi","uuid":"`+frogipogi+`"}]`)
	if p := f.player(t, "Snadrochka"); p.Role != "" {
		t.Errorf("role %q on a server without roles", p.Role)
	}
	f.write(t, "config/frangfurd_roles.json", testRoles)
	f.write(t, "world/data/frangfurd_roles_assignments.dat",
		roleAssignments(t, map[string]string{snadrochka: "builder", crocodealer: "deleted_role"}))

	for name, want := range map[string]string{"Snadrochka": "builder", "crocodealer420": "Visitor", "frogipogi": "Visitor"} {
		if p := f.player(t, name); p.RoleName != want {
			t.Errorf("%s is %q, want %q", name, p.RoleName, want)
		}
	}
	access, err := f.GetAccess(fixtureServerID)
	want := []models.PlayerRole{{ID: "admin", Name: "Admin"}, {ID: "builder", Name: "builder"}, {ID: "visitor", Name: "Visitor"}}
	if err != nil || !slices.Equal(access.Roles, want) {
		t.Errorf("roles = %+v, %v", access.Roles, err)
	}
}

// The mod's file is written with the world, so a role set here has to show
// before that, and the file has to win again after it.
func TestSetRoleShowsBeforeTheWorldSaves(t *testing.T) {
	f := newPlayerFixture(t)
	f.confirmTimeout = 5 * time.Second
	f.write(t, "whitelist.json", `[{"name":"Snadrochka","uuid":"`+snadrochka+`"}]`)
	f.write(t, "config/frangfurd_roles.json", testRoles)
	f.boot(t, func(command string) {
		if command == "frole set Snadrochka admin" {
			f.server.instanceFor(fixtureServerID).emitConsoleLine(
				"[10:00:00] [Server thread/INFO] [minecraft/MinecraftServer]: Snadrochka is now Admin")
		}
	})
	if err := f.SetRole(fixtureServerID, "Snadrochka", "admin"); err != nil {
		t.Fatal(err)
	}
	if p := f.player(t, "Snadrochka"); p.Role != "admin" {
		t.Errorf("role before the save = %q", p.Role)
	}
	path := f.write(t, "world/data/frangfurd_roles_assignments.dat", roleAssignments(t, map[string]string{snadrochka: "builder"}))
	later := time.Now().Add(time.Minute)
	if err := os.Chtimes(path, later, later); err != nil {
		t.Fatal(err)
	}
	if p := f.player(t, "Snadrochka"); p.Role != "builder" {
		t.Errorf("role after the save = %q", p.Role)
	}
	if err := f.SetRole(fixtureServerID, "Snadrochka", "admin\nstop"); err == nil {
		t.Error("a role that is not in the file was sent")
	}
}

// Each server's answers are its own, so a change that waits on one server does
// not hold up a change on another.
func TestPlayerChangesRunPerServer(t *testing.T) {
	f := newPlayerFixture(t)
	f.confirmTimeout = 5 * time.Second
	if err := f.config.SaveServerConfig(models.ServerConfig{ID: otherServerID, Name: "Other", WorkingDir: t.TempDir()}); err != nil {
		t.Fatal(err)
	}
	asked := make(chan struct{})
	f.boot(t, func(string) { close(asked) })
	other := f.server.instanceFor(otherServerID)
	other.mu.Lock()
	other.running = true
	other.stdin = &answeringStdin{answer: func(string) {
		other.emitConsoleLine("[10:00:00] [Server thread/INFO]: That player does not exist")
	}}
	other.mu.Unlock()

	first := make(chan error, 1)
	go func() { first <- f.SetOp(fixtureServerID, "Snadrochka", true) }()
	<-asked
	if err := f.SetOp(otherServerID, "nobody", true); err == nil || !strings.Contains(err.Error(), "That player does not exist") {
		t.Errorf("the other server's change = %v, want its own answer", err)
	}
	select {
	case err := <-first:
		t.Errorf("the first server's change ended on the other's answer: %v", err)
	default:
	}
	f.write(t, "ops.json", `[{"name":"Snadrochka","uuid":"`+snadrochka+`","level":4}]`)
	if err := <-first; err != nil {
		t.Errorf("the first server's change = %v, want nil", err)
	}
}
