package services

import (
	"bufio"
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"math"
	"net"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"time"

	"konnekt/backend/models"

	"github.com/shirou/gopsutil/v4/process"
)

const consoleCap = 2000

// sourceManager marks a console line Konnekt itself narrated, as opposed to
// server process output (#113). It is the ConsoleLine.Source value and the
// log:line payload's source key.
const sourceManager = "manager"

// The outcome of a narrated line: work started, work finished, work failed.
// Carried alongside sourceManager as ConsoleLine.Outcome and the log:line
// payload's outcome key, and painted by the UI as a green/yellow/red status
// dot. This is what the "[Konnekt] " text prefix became: a plugin could print
// the prefix but cannot print a marker, and a dot costs no line width in a
// stream where every other line is server output.
const (
	outcomeProgress = "progress"
	outcomeOK       = "ok"
	outcomeFailed   = "failed"
)

// ErrPowerActionInProgress is returned when a power action (start, stop,
// restart) arrives while another one is still in progress. The message is
// shown verbatim in the UI, so keep it a readable sentence.
var ErrPowerActionInProgress = errors.New("another power action is in progress")

// errServerNotRunning backs Stop's long-standing "server not running" message
// so Restart can tell "nothing to stop, skip the leg" from a real stop
// failure. The exact string is a contract: frontend callers catch and ignore
// it (the backups tile's stop-and-back-up, beforeClose's benign race).
var errServerNotRunning = errors.New("server not running")

// errServerRunning is WhileDown's refusal: the caller needed the server stopped.
var errServerRunning = errors.New("the server is running")

// rePlayerName is the name capture every player matcher shares, so the
// reasoning below lives in one place instead of being re-derived at each
// regex.
//
// \w is exactly the Java username charset ([0-9A-Za-z_]), which is why it was
// enough on its own until Bedrock crossplay (#228): Floodgate prefixes a
// Bedrock player's Java-side name, "." by default, and replaces spaces in the
// gamertag with underscores, so "Steve" arrives as ".Steve" and matched
// nothing.
//
// The dot is added and nothing else, deliberately. The matchers run on the
// log message (see logMessage) anchored at its start, so what keeps a chat
// message from spoofing a server line is that the name sits directly against
// that anchor, and every character this class gains is one some plugin's
// broadcast format can exploit. Four in particular stay out: "<" and ">", or
// "<Alex> Bob joined the game" registers Alex; "[" and "]", or a
// "[Lobby] Bob joined" broadcast registers the rank tag. So does ":", which
// is subtler — chat plugins that format messages as "Name: message" would
// otherwise let a player type "joined the game" and register themselves.
//
// The cost is that a Floodgate prefix other than the default is still not
// matched. The config takes any string and "*" and "~" do get used. That is a
// deliberate limit, not an oversight: the anchor is worth more than the
// coverage.
const rePlayerName = `([\w.]+)`

var (
	// Player matchers. Each runs on the log message and is anchored at its
	// start, so the server's own words have to open the message: a chat
	// message ("<Alex> Bob joined the game") cannot spoof one, and neither can
	// a player who types the old anchor ("<Alex> ]: Bob joined the game"),
	// which matched while these looked for "]: " anywhere in the line (#619).
	// Lines reach these already run through stripANSI, without which a chat
	// plugin's colour sequence opens the message and none of them match.
	//
	// Joins and leaves are each matched on two lines rather than one. The
	// broadcasts ("joined the game", "left the game") are the obvious signal
	// but they belong to a plugin as much as to the server: Essentials can
	// reword or silence either. The server core's own connection lines
	// ("logged in with entity id", "lost connection:") cannot be reworded, so
	// they back the broadcasts up. Both paths are idempotent, and which one
	// lands first is not fixed — vanilla logs the login line before the join
	// broadcast, Paper logs it after.
	rePlayerJoin  = regexp.MustCompile(`^` + rePlayerName + ` joined the game`)
	rePlayerLeave = regexp.MustCompile(`^` + rePlayerName + ` left the game`)
	rePlayerUUID  = regexp.MustCompile(`^UUID of player ` + rePlayerName + ` is ([0-9a-f-]{36})`)
	// The address is captured whole and parsed by parseLoginAddress rather
	// than being spelled out here. A dotted quad used to be, which meant an
	// IPv6 player matched nothing at all and so was not merely missing an IP
	// but untracked on a server whose join broadcast a plugin had silenced
	// (#229). The line's worth as a join signal must not hang on the address
	// format.
	rePlayerLogin = regexp.MustCompile(`^` + rePlayerName + `\[/(\S+)\] logged in`)
	rePlayerLost  = regexp.MustCompile(`^` + rePlayerName + ` lost connection:`)
	// reServerStop marks a deliberate shutdown. Anchored like the rest, or a
	// player typing "Stopping the server" moves a running server to stopping.
	reServerStop = regexp.MustCompile(`(?i)^Stopping the server`)
	// reServerCrash is the dedicated server's own crash path: runServer logs
	// "Encountered an unexpected exception" and then where the report went,
	// in vanilla, Fabric, Paper and Forge/NeoForge alike. The JVM can outlive
	// that line for minutes when the shutdown it then attempts wedges, so a
	// stop after it waits crashedStopGrace rather than the configured grace.
	// Anchored at the start of the log message like every server-line matcher
	// here, so chat cannot spoof it (#619).
	reServerCrash = regexp.MustCompile(`^(?:Encountered an unexpected exception|This crash report has been saved to:|We were unable to save this crash report to disk)`)
	// reWorldsSaved is the last line of the dedicated server's world save, on
	// /stop and on the crash path alike. After it nothing is left to protect,
	// so a JVM still alive is one a mod's non-daemon thread is holding open,
	// and watchExitDeadline starts counting (#579). A literal in
	// MinecraftServer, so the same under every mapping and loader.
	reWorldsSaved = regexp.MustCompile(`^ThreadedAnvilChunkStorage: All dimensions are saved$`)
	// reServerReady is the Minecraft "Done (3.541s)!" ready line, shared by
	// vanilla, Fabric, Quilt, Paper/Purpur and Forge/NeoForge (their log
	// prefixes differ, the Done line does not). Anchored at the start of the
	// log message like the player matchers, so a chat message
	// ("<Alex> Done (1s)!") cannot spoof readiness; [0-9.,] tolerates locale
	// comma decimals. Case-sensitive on purpose — every flavor capitalizes
	// Done.
	reServerReady = regexp.MustCompile(`^Done \([0-9.,]+s\)!`)
)

// logMessage is what a server log line says after its log4j prefix: the text
// following the line's first "]: ". Every flavor's prefix ends there, vanilla
// "[12:00:00] [Server thread/INFO]: ", Forge's "[...] [Server thread/INFO]
// [minecraft/DedicatedServer]: " and Paper's "[12:00:00 INFO]: ", and a chat
// message only ever comes after it, so a "]: " a player types is never the
// first one. A line without the prefix has no message and matches nothing.
func logMessage(line string) string {
	if i := strings.Index(line, "]: "); i >= 0 {
		return line[i+len("]: "):]
	}
	return ""
}

// startingDeadline bounds the starting state — the timeout Wings lacks: a
// ready line that never matches (an exotic flavor, an old log format) must
// resolve, not sit in starting forever. Generous on purpose: first-boot
// worldgen on slow hardware legitimately takes minutes. Too long only means a
// pill that says Starting longer; too short means falsely claiming ready.
const startingDeadline = 10 * time.Minute

// stopGraceDefault bounds a graceful stop when no configured grace reaches
// stop() (a zero from an unreadable settings file, tests passing 0). 60s
// replaces the old fixed 8s, which a large world save could legitimately
// exceed — getting killed mid-save for it (#110). maxStopGrace caps a wild
// settings value at Wings' own user-stop deadline.
const (
	stopGraceDefault = 60 * time.Second
	maxStopGrace     = 10 * time.Minute
)

// crashedStopGrace is the grace a stop gets once the console has shown a
// crash report. A server that has written one is not saving a world any more:
// what remains of the process is a shutdown that may never finish, so the
// configured grace protects nothing and only delays the kill. Only ever
// shortens a grace; a quit's 8 s stays 8 s.
const crashedStopGrace = 10 * time.Second

// exitDeadline is how long a process may outlive a crash report or a finished
// world save before Konnekt ends it. Without one, a server whose mods leave
// non-daemon threads behind showed Online with healthy vitals until the
// vanilla watchdog fired a minute later, or forever after a clean /stop, where
// the watchdog never runs (#579).
const exitDeadline = 30 * time.Second

// termWait is what a delivered SIGTERM gets before the SIGKILL follows. A JVM
// runs its shutdown hooks on SIGTERM, and the dedicated server's hook saves the
// world when the server has not stopped already, so this is a short save's
// worth rather than a token pause.
const termWait = 10 * time.Second

// quiesceFlushWait is the grace a stdin-driven save-all gets to reach disk
// when RCON is unavailable, since that path has nothing to block on.
const quiesceFlushWait = 3 * time.Second

// playerSession holds per-session data captured from log lines.
type playerSession struct {
	uuid string
	ip   string
}

// serverState is the lifecycle vocabulary (#108), closed at four states.
// The zero value is offline on purpose: a serverInstance that has never booted
// is offline, which is what lets newServerInstance leave the field alone.
type serverState int

const (
	stateOffline serverState = iota
	stateStarting
	stateRunning
	stateStopping
)

func (st serverState) String() string {
	switch st {
	case stateStarting:
		return "starting"
	case stateRunning:
		return "running"
	case stateStopping:
		return "stopping"
	default:
		return "offline"
	}
}

// ServerService manages the app's server runtimes. It owns one serverInstance
// per configured server (keyed by id) and delegates every per-server question to
// one of them; the runtime state itself lives in serverinstance.go (#232).
//
// Still one running server at a time: start() refuses while any instance is
// live, exactly as it did when this struct held the process directly. What the
// map buys now is that a stopped server keeps its own console and stats rather
// than having them cleared by the next server's boot.
type ServerService struct {
	// Shared with every instance. The seams live here so a test that reassigns
	// one after an instance exists still reaches it — see instanceDeps.
	*instanceDeps

	// ctx is set by SetContext for the Wails wiring convention app.go follows,
	// and read by nothing. It was already unused on the singleton; it stays on
	// the manager because it is not per-server state.
	ctx context.Context

	// mu guards instances and current, and nothing else. The lock order is
	// powerMu -> mu -> instance.mu -> the instance's fine-grained mutexes, so mu
	// is only ever held long enough to look up or create a *serverInstance
	// pointer and is released before calling into one.
	mu        sync.Mutex
	instances map[string]*serverInstance

	// current is the instance every serverID-less accessor answers from: the most
	// recently started server, or an empty-id placeholder before the first start.
	// Never nil.
	//
	// "Most recently started" rather than "the running one" is what preserves the
	// pre-split behaviour exactly. Nothing clears the console ring on exit — only
	// start() clears it — so GetConsoleHistory and GetLastStop have always kept
	// answering for a server after it stopped, and answering from the running
	// instance instead would blank the console on every stop. The accessors that
	// *are* gated on running (Uptime, IsRunning, ActiveServerID, SendCommand)
	// still read false off this same instance and return what they always did.
	//
	// The placeholder matters: BackupService, LoaderService and ModService all
	// narrate on paths reachable before any server has been started, and those
	// lines have always landed in the console history.
	current *serverInstance

	// powerMu serializes Start, Stop and Restart end-to-end; Restart holds it
	// across both legs. Acquired fail-fast only (TryLock): a second power action
	// gets ErrPowerActionInProgress instead of queueing. waitForExit, the crash
	// path, never touches it, so a dying process tears down freely even mid-action.
	// ForceStop (#110) deliberately bypasses it: TryLock, proceed regardless,
	// unlock only if that TryLock succeeded — its reason to exist is a graceful
	// stop wedged inside the gate.
	//
	// Deliberately on the manager rather than per-instance, unlike the rest of the
	// state this split moved. Its job is "one power action app-wide", which is the
	// invariant keeping one-server-at-a-time true; per-instance gates would let a
	// Start(B) past the gate while Start(A) was still in flight and change the
	// error the caller sees. It becomes per-instance when concurrent servers land
	// and the manager gains a different guard (#57).
	powerMu sync.Mutex
}

func NewServerService() *ServerService {
	s := &ServerService{
		instanceDeps: &instanceDeps{
			launchCmd:        defaultLaunchCmd,
			startingTimeout:  startingDeadline,
			crashedStopGrace: crashedStopGrace,
			killTree:         killTree,
			termTree:         termTree,
			termWait:         termWait,
			exitDeadline:     exitDeadline,
			quiesceWait:      quiesceFlushWait,
			workingDir:       func(string) (string, error) { return "", errNoWorkingDir },
		},
		instances: make(map[string]*serverInstance),
	}
	// The bootstrap current, under the empty id: narration before any server has
	// started has always reached the console (BackupService, LoaderService and
	// app.go's EULA write all narrate on paths reachable before a first boot),
	// and an empty-id instance keeps that true without every accessor growing a
	// nil check.
	//
	// Registered in the map, not just held as current, so instanceFor("") returns
	// this instance rather than minting a second empty one. current is always an
	// instance the map holds; a real server id is never "".
	s.current = newServerInstance("", s.instanceDeps)
	s.instances[""] = s.current
	return s
}

// defaultLaunchCmd is the production launchCmd: require java on PATH, resolve
// the launch arguments, and build the java process rooted in workingDir.
func defaultLaunchCmd(jarPath, workingDir string, jvmArgs []string) (*exec.Cmd, error) {
	if _, err := exec.LookPath("java"); err != nil {
		return nil, fmt.Errorf("java not found in PATH — install Java and ensure it is accessible")
	}
	args, err := resolveLaunch(jarPath, workingDir, jvmArgs)
	if err != nil {
		return nil, err
	}
	cmd := exec.Command("java", args...)
	if workingDir != "" {
		cmd.Dir = workingDir
	}
	return cmd, nil
}

func (s *ServerService) SetContext(ctx context.Context) {
	s.ctx = ctx
}

// SetRcon and SetBus write through the shared instanceDeps, so every instance
// (existing and future) sees them. Both are called once during startup, before
// SetContext starts anything.
func (s *ServerService) SetRcon(r *RconService) {
	s.rcon = r
}

func (s *ServerService) SetBus(b *EventBus) {
	s.bus = b
}

// cur is the instance every serverID-less method answers from. See the comment
// on ServerService.current for why it is the last-started instance rather than
// the running one.
func (s *ServerService) cur() *serverInstance {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.current
}

// instanceFor returns the instance for serverID, creating and retaining it on
// first use. Retained for the life of the process: an instance holds a console
// ring and an hour of stats, which is the whole point of keeping it past its
// process, and evicting one would silently lose a console someone is about to
// read.
func (s *ServerService) instanceFor(serverID string) *serverInstance {
	s.mu.Lock()
	defer s.mu.Unlock()
	if inst, ok := s.instances[serverID]; ok {
		return inst
	}
	inst := newServerInstance(serverID, s.instanceDeps)
	s.instances[serverID] = inst
	return inst
}

// anyRunning reports whether any instance has a live process. This is the
// app-wide "one server at a time" refusal that used to be a single bool.
//
// Two beats on purpose: snapshot the pointers under s.mu, release it, then ask
// each instance. Reading an instance's running flag needs its own mu, and the
// lock order (powerMu -> s.mu -> instance.mu) forbids holding s.mu there.
//
// Start and Restart hold powerMu across this, so no other power action can race
// it. The only concurrent writer is waitForExit on the crash path, which by
// design never takes powerMu — and it can only turn a true into a false, so the
// worst case is refusing a start that could have proceeded. The single running
// flag this replaces had the same property.
func (s *ServerService) anyRunning() bool {
	return len(s.runningInstances()) > 0
}

// runningInstances is anyRunning's two-beat scan, shared with StopRunning:
// snapshot the pointers under s.mu, release it, then ask each instance, because
// reading an instance's running flag needs its own lock and the order
// (powerMu -> s.mu -> instance.mu) forbids holding s.mu there.
func (s *ServerService) runningInstances() []*serverInstance {
	s.mu.Lock()
	insts := make([]*serverInstance, 0, len(s.instances))
	for _, inst := range s.instances {
		insts = append(insts, inst)
	}
	s.mu.Unlock()

	var running []*serverInstance
	for _, inst := range insts {
		if inst.IsRunning() {
			running = append(running, inst)
		}
	}
	return running
}

func (s *ServerService) Start(serverID string, jarPath string, jvmArgs []string, workingDir string) error {
	if !s.powerMu.TryLock() {
		return ErrPowerActionInProgress
	}
	defer s.powerMu.Unlock()
	return s.startInstance(serverID, jarPath, jvmArgs, workingDir)
}

// startInstance is Start without the power gate. Callers hold powerMu, which is
// what makes the check-then-claim below safe without a second gate: two starts
// cannot interleave, and the only gate-bypassing path (ForceStop) starts nothing.
//
// current is claimed *before* the boot and put back if it fails. Both halves
// matter. ForceStop deliberately bypasses powerMu so it can rescue a wedged
// boot, and it targets cur() — if current only moved on success, a force-stop
// during a boot would aim at the previous server and silently do nothing, which
// is the exact case ForceStop exists for (#110). And a failed start must leave
// the readable state alone: the pre-split code cleared logBuf only *after*
// cmd.Start() succeeded, so a refused boot never touched the console, the RCON
// config or max-players. Restoring current is what keeps that true.
func (s *ServerService) startInstance(serverID string, jarPath string, jvmArgs []string, workingDir string) error {
	if s.anyRunning() {
		return fmt.Errorf("server already running")
	}
	inst := s.instanceFor(serverID)
	prev := s.setCurrent(inst)
	if err := inst.start(jarPath, jvmArgs, workingDir); err != nil {
		s.restoreCurrent(inst, prev)
		return err
	}
	return nil
}

// setCurrent claims inst as the instance the serverID-less accessors answer
// from, returning the one it replaced.
func (s *ServerService) setCurrent(inst *serverInstance) *serverInstance {
	s.mu.Lock()
	defer s.mu.Unlock()
	prev := s.current
	s.current = inst
	return prev
}

// restoreCurrent undoes a setCurrent whose boot then failed, but only if nothing
// else has claimed current since. Nothing can today, since powerMu is held
// throughout; the guard is there so that stays true if a later change lets a
// second claimant in.
func (s *ServerService) restoreCurrent(claimed, prev *serverInstance) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.current == claimed && prev != nil {
		s.current = prev
	}
}

// Restart stops then starts under one continuous gate hold, so no other power
// action can slip between the legs. On a stopped server the stop leg is
// skipped: restart-from-stopped is a plain start (#109 owner decision), which
// also covers a server that crashed between the gate and the stop leg.
// grace bounds the stop leg exactly as it does Stop's.
func (s *ServerService) Restart(serverID string, jarPath string, jvmArgs []string, workingDir string, grace time.Duration) error {
	if !s.powerMu.TryLock() {
		return ErrPowerActionInProgress
	}
	defer s.powerMu.Unlock()
	// The stop leg targets the server being restarted, not whichever one is
	// running (#239). Restarting B while A was up used to stop A and boot B,
	// because the leg went through the ambient current instance; a second server
	// being up is a refusal, the same one Start gives.
	if err := s.instanceFor(serverID).stop(grace); err != nil && !errors.Is(err, errServerNotRunning) {
		return err
	}
	return s.startInstance(serverID, jarPath, jvmArgs, workingDir)
}

// WhileStopped stops the server, calls fn while it is down, and starts it again,
// holding the power gate from the stop until the start returns, as Restart does
// across its two legs. Any other power action in between gets
// ErrPowerActionInProgress. Before this, a DH snapshot stopped and started the
// server as two separate calls, and a scheduler graph triggered on the stop
// (an "Auto Start" on server Stopped) booted the server while the snapshot was
// still reading its databases; the snapshot's own start then failed with
// "server already running" and its publish never ran.
//
// stopErr means the server was not stopped and fn was not called. startErr means
// fn ran but the server could not be started again. Unlike Restart, a server
// that is not running is a stopErr: the caller has nothing to do while it is
// down that it did not already check for.
func (s *ServerService) WhileStopped(serverID string, jarPath string, jvmArgs []string, workingDir string, grace time.Duration, fn func()) (stopErr, startErr error) {
	if !s.powerMu.TryLock() {
		return ErrPowerActionInProgress, nil
	}
	defer s.powerMu.Unlock()
	if err := s.instanceFor(serverID).stop(grace); err != nil {
		return err, nil
	}
	fn()
	return nil, s.startInstance(serverID, jarPath, jvmArgs, workingDir)
}

// WhileDown calls fn with the server already stopped, holding the power gate so
// nothing can start it until fn returns. It is WhileStopped for a server that
// was not running to begin with: there is no stop to make and no start owed
// after. A server that is running is refused with errServerRunning, and fn is
// not called.
func (s *ServerService) WhileDown(serverID string, fn func()) error {
	if !s.powerMu.TryLock() {
		return ErrPowerActionInProgress
	}
	defer s.powerMu.Unlock()
	if s.IsRunning(serverID) {
		return errServerRunning
	}
	fn()
	return nil
}

// start is Start without the power gate. Callers hold powerMu.
func (s *serverInstance) start(jarPath string, jvmArgs []string, workingDir string) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	// Defense in depth behind the gate: also guards ForceStop's path, which
	// deliberately bypasses powerMu (#110).
	if s.running {
		return fmt.Errorf("server already running")
	}

	cmd, err := s.launchCmd(jarPath, workingDir, jvmArgs)
	if err != nil {
		return err
	}
	s.cmd = cmd
	s.exited = make(chan struct{})

	stdin, err := s.cmd.StdinPipe()
	if err != nil {
		return fmt.Errorf("failed to get stdin pipe: %w", err)
	}
	s.stdin = stdin

	stdout, err := s.cmd.StdoutPipe()
	if err != nil {
		return fmt.Errorf("failed to get stdout pipe: %w", err)
	}

	stderr, err := s.cmd.StderrPipe()
	if err != nil {
		return fmt.Errorf("failed to get stderr pipe: %w", err)
	}

	configureProcAttr(s.cmd) // platform process-group/job setup, must precede Start

	if err := s.cmd.Start(); err != nil {
		return fmt.Errorf("failed to start server: %w", err)
	}
	s.createJob() // tie Java process tree to this process lifetime via OS job object

	s.running = true
	s.startTime = time.Now()
	s.expectedStop = false
	s.crashed = false
	s.deadlineArmed = false
	s.setStateLocked(stateStarting, false)

	s.logBufMu.Lock()
	s.logBuf = s.logBuf[:0]
	s.logBufMu.Unlock()

	// Parse RAM total from JVM args. A NeoForge/Forge install keeps its -Xmx in
	// user_jvm_args.txt, so fall back to that rather than parseXmx's 2048 default.
	// Konnekt's own args go first — parseXmx takes the first -Xmx it can read, and
	// the UI setting is the one that wins at the JVM too (see spliceJVMArgs).
	effectiveArgs := make([]string, 0, len(jvmArgs)+4)
	effectiveArgs = append(effectiveArgs, jvmArgs...)
	effectiveArgs = append(effectiveArgs, userJVMArgs(workingDir)...)
	s.maxRAMMB = parseXmx(effectiveArgs)

	// Read server.properties for max-players and RCON config
	props, err := readProperties(filepath.Join(workingDir, "server.properties"))
	if err != nil {
		slog.Debug("server: server.properties unreadable, using defaults", "error", err)
	}
	s.maxPlayers = propInt(props, "max-players", defaultMaxPlayers)

	rconPort := propInt(props, "rcon.port", 25575)
	s.rconEnabled = props["enable-rcon"] == "true"
	s.rconAddr = fmt.Sprintf("localhost:%d", rconPort)
	s.rconPassword = props["rcon.password"]

	// Cache gopsutil process handle for CPU% sampling
	if p, err := process.NewProcess(int32(s.cmd.Process.Pid)); err == nil {
		s.cachedProc = p
		// Prime the first measurement so subsequent Percent(0) calls return a delta
		_, _ = p.Percent(0) //nolint:errcheck // priming call; return value intentionally unused
	}

	// Reset TPS state
	s.tpsMu.Lock()
	s.currentTPS = -1
	s.tpsLastUpdate = time.Time{}
	s.tpsLost = false
	s.tpsMu.Unlock()
	s.logTPSMu.Lock()
	s.logTPS = 20.0
	s.logLastWarning = time.Time{}
	s.logTPSMu.Unlock()

	// TPS polling starts at the running transition (enterRunningLocked), not
	// here: the Done line is the real signal that RCON is up, where the old
	// fixed 15s post-spawn delay was a guess.

	go s.streamOutput(stdout)
	go s.streamOutput(stderr)
	go s.waitForExit()
	go s.watchStarting(s.exited)

	s.bus.Emit(EventServerStarted, models.ServerLifecycleEvent{ServerID: s.id})
	return nil
}

func (s *serverInstance) streamOutput(r io.Reader) {
	scanner := bufio.NewScanner(r)
	scanner.Buffer(make([]byte, maxConsoleLine), maxConsoleLine)
	scanner.Split(newConsoleSplitFunc(maxConsoleLine))
	for scanner.Scan() {
		// Stripped once, here, before anything reads the line: the matchers
		// below all need it, and so does the console tile, which rendered the
		// escape bytes as literal text. See stripANSI for why a piped stdout
		// carries ANSI at all.
		line := stripANSI(scanner.Text())

		s.emitConsoleLine(line)
		msg := logMessage(line)

		if strings.Contains(strings.ToLower(line), "eula.txt") {
			s.bus.Emit(EventEulaRequired, models.ServerLifecycleEvent{ServerID: s.id})
		}

		if reServerStop.MatchString(msg) {
			s.mu.Lock()
			// The flag write is unconditional (any spelling of a deliberate
			// shutdown marks intent); the state transition is gated so a late
			// buffered line cannot drag an already-offline machine back to
			// stopping.
			s.expectedStop = true
			if s.state == stateStarting || s.state == stateRunning {
				s.setStateLocked(stateStopping, false)
			}
			s.mu.Unlock()
		}

		if reServerCrash.MatchString(msg) {
			s.mu.Lock()
			// Narrated once per boot, on the first of the crash path's lines.
			// The flag outlives this boot until start() clears it; waitForExit
			// reads it to record the exit as a crash whatever stop followed.
			first := !s.crashed
			s.crashed = true
			// The crash path never prints reServerStop's line, so this is
			// the only thing that takes a crashed server off Online. Gated
			// like that transition, for the same late-line reason.
			if s.state == stateStarting || s.state == stateRunning {
				s.setStateLocked(stateStopping, false)
			}
			s.mu.Unlock()
			if first {
				s.tpsMu.Lock()
				s.tpsLost = true
				s.tpsMu.Unlock()
				s.NarrateFailed(fmt.Sprintf("Server crashed; its process is ended in %s unless it exits first, or in %s if you stop it", s.exitDeadline, s.crashedStopGrace))
				s.armExitDeadline()
			}
		}

		if reWorldsSaved.MatchString(msg) {
			s.armExitDeadline()
		}

		if reServerReady.MatchString(msg) {
			s.mu.Lock()
			// Gated on starting: output from a stopping or offline process is
			// never a ready signal, so a late buffered Done line cannot
			// resurrect a stopped server.
			if s.state == stateStarting {
				s.enterRunningLocked(false)
			}
			s.mu.Unlock()
		}

		if m := rePlayerUUID.FindStringSubmatch(msg); m != nil {
			s.recordPlayerField(m[1], func(sess *playerSession) { sess.uuid = m[2] })
		} else if m := rePlayerLogin.FindStringSubmatch(msg); m != nil {
			// Carries the IP and, on a server whose join broadcast a plugin
			// silenced, doubles as the join itself. An address that will not
			// parse is left unset rather than dropping the line, so the join
			// still lands.
			name := m[1]
			if ip := parseLoginAddress(m[2]); ip != "" {
				s.recordPlayerField(name, func(sess *playerSession) { sess.ip = ip })
			}
			if sess, joined := s.promotePlayer(name); joined {
				s.bus.Emit(EventPlayerJoined, map[string]string{"serverID": s.id, "name": name, "uuid": sess.uuid, "ip": sess.ip})
			}
		} else if m := rePlayerJoin.FindStringSubmatch(msg); m != nil {
			// On Paper this broadcast precedes the login line, so the IP is
			// genuinely not known yet and rides out empty — the same
			// best-effort the player:left payload has always had. The roster
			// gets it a line later, so anything that needs the IP reliably
			// should read GetActivePlayers rather than this payload.
			name := m[1]
			if sess, joined := s.promotePlayer(name); joined {
				s.bus.Emit(EventPlayerJoined, map[string]string{"serverID": s.id, "name": name, "uuid": sess.uuid, "ip": sess.ip})
			}
		} else if m := rePlayerLeave.FindStringSubmatch(msg); m != nil {
			if name := m[1]; s.removePlayer(name) {
				s.bus.Emit(EventPlayerLeft, map[string]string{"serverID": s.id, "name": name})
			}
		} else if m := rePlayerLost.FindStringSubmatch(msg); m != nil {
			// The core's own disconnect line. Also printed for a connection
			// that failed before joining, which removePlayer reports as the
			// no-op it is, so no player:left goes out for a player who was
			// never online.
			if name := m[1]; s.removePlayer(name) {
				s.bus.Emit(EventPlayerLeft, map[string]string{"serverID": s.id, "name": name})
			}
		}
		if strings.Contains(line, "Can't keep up") {
			s.logTPSMu.Lock()
			s.logTPS = 10.0
			s.logLastWarning = time.Now()
			s.logTPSMu.Unlock()
		}
	}
	// waitForExit's cmd.Wait() can close the pipes before these readers drain,
	// so ErrClosed is ordinary teardown on every stop, not a defect.
	if err := scanner.Err(); err != nil && !errors.Is(err, os.ErrClosed) {
		slog.Error("console: stream scan", "error", err)
	}
}

// Narrate speaks as Konnekt in the console (#113) for work that is under way:
// the source marker the UI styles apart from server output, so a manager line
// is never mistaken for something the server printed, plus the progress
// outcome. NarrateDone and NarrateFailed are the same thing for work that
// finished and work that did not; pick the one that matches, because the
// outcome is the whole of what the reader sees at a glance.
//
// Exported because app.go narrates the EULA write; Wails binds App methods
// only, so this adds no IPC surface. Reserve them for lifecycle moments — the
// notification feed keeps its own role, and chatter here costs the console its
// usefulness.
func (s *serverInstance) Narrate(line string) {
	s.narrate(outcomeProgress, line)
}

// NarrateDone narrates work that completed successfully.
func (s *serverInstance) NarrateDone(line string) {
	s.narrate(outcomeOK, line)
}

// NarrateFailed narrates work that failed. The line still names its stage, so
// it says which step broke rather than only that something did.
func (s *serverInstance) NarrateFailed(line string) {
	s.narrate(outcomeFailed, line)
}

func (s *serverInstance) narrate(outcome, line string) {
	s.emitConsoleLineTagged(line, sourceManager, outcome)
}

// emitConsoleLine sends one line of server output down the console channel.
func (s *serverInstance) emitConsoleLine(line string) {
	s.emitConsoleLineTagged(line, "", "")
}

// emitConsoleLineTagged sends one line down the console channel: the log:line
// event plus the ring buffer GetConsoleHistory replays to late subscribers.
// The source and outcome keys are omitted entirely when empty, so a plain line
// of server output carries only serverID, timestamp and line. serverID rides
// the event and not the buffered ConsoleLine, because GetConsoleHistory is
// already asked for one server by id and its rows describe that server.
// NB: emit precedes buffer append. A remote client that snapshots
// GetConsoleHistory then subscribes must dedup/order the seam line.
func (s *serverInstance) emitConsoleLineTagged(line, source, outcome string) {
	ts := time.Now().Format("15:04:05")
	payload := map[string]string{"serverID": s.id, "timestamp": ts, "line": line}
	if source != "" {
		payload["source"] = source
	}
	if outcome != "" {
		payload["outcome"] = outcome
	}
	s.bus.Emit(EventLogLine, payload)
	s.logBufMu.Lock()
	if len(s.logBuf) >= consoleCap {
		s.logBuf = s.logBuf[1:]
	}
	s.logBuf = append(s.logBuf, models.ConsoleLine{Timestamp: ts, Line: line, Source: source, Outcome: outcome})
	s.logBufMu.Unlock()
}

// exitLabel renders an exit code for the console banner. -1 is os/exec's
// marker for a signal kill, so name that rather than showing the number.
func exitLabel(code int) string {
	if code == -1 {
		return "killed by a signal"
	}
	return fmt.Sprintf("exit code %d", code)
}

func (s *serverInstance) waitForExit() {
	// Reap the process and keep its exit status: it is the single most useful
	// JVM crash diagnostic. -1 means killed by a signal (or unobtainable),
	// matching os.ProcessState.ExitCode.
	exitCode := 0
	if s.cmd != nil {
		err := s.cmd.Wait()
		if ps := s.cmd.ProcessState; ps != nil {
			exitCode = ps.ExitCode()
		} else if err != nil {
			exitCode = -1
		}
	}
	s.closeJob()

	s.playersMu.Lock()
	s.players = make(map[string]playerSession)
	s.presession = make(map[string]playerSession)
	s.playersMu.Unlock()

	s.stopTPSPoll()
	if s.rcon != nil {
		s.mu.Lock()
		addr := s.rconAddr
		s.mu.Unlock()
		s.rcon.Close(addr)
	}

	s.mu.Lock()
	// A crash wins over a stop: the crash path's own shutdown, a Stop pressed
	// after it, or the exit deadline all mark expectedStop, and none of them
	// makes the crash deliberate. The notification and the scheduler's Crashed
	// trigger both read Expected (#579).
	crashed := s.crashed
	expected := s.expectedStop && !crashed
	s.running = false
	s.cachedProc = nil
	s.setStateLocked(stateOffline, false)
	// Two per-run fields deliberately survive this reset: maxPlayers and
	// maxRAMMB keep what the last boot read from server.properties and the JVM
	// args, so a stopped server's RAM ceiling does not blank, and maxPlayers is
	// the fallback when resolveMaxPlayers cannot read the file (stats_test.go
	// pins the 20 default for a server with none). Start re-reads both before
	// the next process is spawned.
	stop := models.ServerStopped{Expected: expected, ExitCode: exitCode}
	s.lastStop = stop
	// Captured under the lock, closed below without it. Reading s.exited at the
	// close instead is a data race the -race detector catches: clearing running
	// above is what lets the next Start through, and that Start writes a fresh
	// s.exited under this same lock while the unguarded read is still pending.
	// Losing it would close the *new* boot's channel, so that boot's Stop would
	// return at once and watchStarting would give up immediately. Closing the
	// channel this boot created is what the line always meant.
	exited := s.exited
	s.mu.Unlock()
	switch {
	case crashed:
		s.NarrateFailed("Server process exited after a crash (" + exitLabel(exitCode) + ")")
	case !expected:
		s.NarrateFailed("Server process exited unexpectedly (" + exitLabel(exitCode) + ")")
	}
	s.bus.Emit(EventServerStopped, models.ServerStoppedEvent{ServerStopped: stop, ServerID: s.id})

	// Closed dead last: anyone unblocked by <-exited (Stop's wait, Restart's
	// stop leg) observes fully-torn-down state — running already false, the
	// stopped event already handed to the bus. Closing it earlier is the race
	// Restart used to lose, failing its own start leg with "server already
	// running" against a stale flag.
	close(exited)
}

// status assembles the whole ServerStatus in one pass.
//
// One mu hold covers every scalar that lock guards, and it is released before
// the gopsutil read and before the players and TPS locks — the ordering each
// accessor here already follows on its own. Assembling it in one place rather
// than calling eight accessors is what stops a payload mixing values from either
// side of a stop, and it is why GetServerStatus and the stats tick can no longer
// drift apart: they are the same read now, not two lists kept in step by hand.
func (s *serverInstance) status() models.ServerStatus {
	s.mu.Lock()
	running, state, started := s.running, s.state, s.startTime
	booted, maxRAM, proc := s.maxPlayers, s.maxRAMMB, s.cachedProc
	s.mu.Unlock()

	maxPlayers := s.resolveMaxPlayers(running, booted)
	return models.ServerStatus{
		Running:    running,
		State:      state.String(),
		Uptime:     uptimeSince(running, started),
		Players:    s.PlayerCount(),
		MaxPlayers: maxPlayers,
		TPS:        s.CurrentTPS(),
		RAMUsed:    ramUsedMB(proc),
		RAMTotal:   float64(maxRAM),
	}
}

// GetLastStop reports the most recent stop's detail, the readable getter twin
// of the server:stopped event payload. Zero value until a stop has happened.
func (s *serverInstance) GetLastStop() models.ServerStopped {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.lastStop
}

// Stop shuts the server down gracefully, waiting up to grace for it to save
// and exit before force killing the process tree. grace <= 0 means the
// default; callers with a configured value (ConfigService.StopGrace) pass it
// through.
func (s *ServerService) Stop(serverID string, grace time.Duration) error {
	if !s.powerMu.TryLock() {
		return ErrPowerActionInProgress
	}
	defer s.powerMu.Unlock()
	return s.instanceFor(serverID).stop(grace)
}

// StopRunning stops whatever is running, for the one caller that legitimately
// has no id: quitting the app. Scoping the close-time stop to the *selected*
// server instead would skip the graceful stop whenever the running server was
// not the selected one, and the Job Object or Pdeathsig would then kill the JVM
// with no expectedStop marked and no world save — a crash notification for a
// deliberate quit, and lost chunks.
//
// Returns nil when nothing is running, following ForceStop's "already dead is
// success". A loop today over at most one instance; correct unchanged when #57
// allows several.
func (s *ServerService) StopRunning(grace time.Duration) error {
	if !s.powerMu.TryLock() {
		return ErrPowerActionInProgress
	}
	defer s.powerMu.Unlock()
	for _, inst := range s.runningInstances() {
		if err := inst.stop(grace); err != nil && !errors.Is(err, errServerNotRunning) {
			return err
		}
	}
	return nil
}

// stop is Stop without the power gate. Callers hold powerMu.
func (s *serverInstance) stop(grace time.Duration) error {
	if grace <= 0 {
		grace = stopGraceDefault
	}
	if grace > maxStopGrace {
		grace = maxStopGrace
	}

	s.mu.Lock()
	if !s.running {
		s.mu.Unlock()
		return errServerNotRunning
	}

	s.expectedStop = true
	s.setStateLocked(stateStopping, false)

	// A crashed server gets the short grace: its world save, if any, happened
	// before the crash report, and the process that is left is a shutdown
	// that may be wedged for good. The configured grace still applies while
	// it is shorter, so a quit never waits longer for this.
	crashed := s.crashed && grace > s.crashedStopGrace
	if crashed {
		grace = s.crashedStopGrace
	}

	if s.stdin != nil {
		_, _ = fmt.Fprintln(s.stdin, "stop") //nolint:errcheck // best-effort; the timeout + killTree fallback below is the real safety net
		s.stdin.Close()
		// Nil the handle so a SendCommand racing this shutdown gets a clean
		// "server not running" instead of a write on a closed pipe.
		s.stdin = nil
	}

	s.stopTPSPoll()

	pid := s.cmd.Process.Pid
	exited := s.exited
	s.mu.Unlock()

	if crashed {
		s.Narrate(fmt.Sprintf("Server already crashed, force killing the process tree in %s unless it exits first", grace))
	}

	// Two-stage wait so a slow world save is narrated instead of looking like
	// a hang: a warning at half the grace, the kill at its end (#110). The
	// state stays stopping throughout; waitForExit flips it offline.
	//
	// The warning also sends SIGTERM where the platform has one (#579). A JVM
	// whose server already stopped and a mod's thread is holding open ends on
	// it; one still saving runs the dedicated server's shutdown hook, which
	// waits for that save rather than cutting it short. Sent at the halfway
	// mark rather than after the grace so a stop, a quit's included, never
	// takes longer than it did.
	half := grace / 2
	select {
	case <-exited:
		return nil
	case <-time.After(half):
	}
	if s.termTree(pid) {
		s.Narrate(fmt.Sprintf("Still waiting for the server to stop, sent it SIGTERM (%s before force kill)", grace-half))
	} else {
		s.Narrate(fmt.Sprintf("Still waiting for the server to stop (%s before force kill)", grace-half))
	}

	select {
	case <-exited:
		return nil
	case <-time.After(grace - half):
	}
	s.Narrate(fmt.Sprintf("Server did not stop within %s, force killing the process tree", grace))
	s.killTree(pid)
	<-exited
	return nil
}

// endTree is the exit deadline's escalation: SIGTERM first where the platform
// has one, then the kill once termWait passes without an exit. Returns when the
// process is gone. Safe beside a stop() escalating the same process: both
// signals tolerate a process that has already died.
func (s *serverInstance) endTree(pid int, exited <-chan struct{}) {
	if s.termTree(pid) {
		select {
		case <-exited:
			return
		case <-time.After(s.termWait):
		}
		s.Narrate(fmt.Sprintf("Server still running %s after SIGTERM, force killing the process tree", s.termWait))
	}
	s.killTree(pid)
	<-exited
}

// armExitDeadline starts this boot's exit deadline, once: after a crash report
// or a finished world save the process has exitDeadline to end by itself.
//
// Only while stopping. A save-all flush (the backup quiesce sends one) is a
// plausible source of the same save line on a server that is staying up, and a
// deadline armed by it would end a healthy server. Every real shutdown has
// reached stopping by the time its save finishes: /stop through reServerStop,
// Konnekt's own stop through stop(), and a crash through the line above. A
// line from a process that has already gone arms nothing either.
func (s *serverInstance) armExitDeadline() {
	s.mu.Lock()
	if !s.running || s.state != stateStopping || s.deadlineArmed || s.cmd == nil || s.cmd.Process == nil {
		s.mu.Unlock()
		return
	}
	s.deadlineArmed = true
	pid, exited := s.cmd.Process.Pid, s.exited
	s.mu.Unlock()
	go s.watchExitDeadline(pid, exited)
}

// watchExitDeadline is armExitDeadline's goroutine. It marks the stop expected
// before ending the process, the way stop() does, so a clean /stop whose JVM a
// mod held open is still recorded as the deliberate stop it was; waitForExit
// keeps a crash a crash regardless.
func (s *serverInstance) watchExitDeadline(pid int, exited <-chan struct{}) {
	select {
	case <-exited:
		return
	case <-time.After(s.exitDeadline):
	}
	s.mu.Lock()
	if s.exited != exited {
		s.mu.Unlock()
		return
	}
	s.expectedStop = true
	s.setStateLocked(stateStopping, false)
	s.mu.Unlock()
	s.NarrateFailed(fmt.Sprintf("The server shut down %s ago but its Java process is still running, most likely held open by a mod's thread; ending it", s.exitDeadline))
	s.endTree(pid, exited)
}

// ForceStop kills the server process tree immediately, the escape hatch for
// a graceful stop that is wedged. It bypasses the power gate on purpose:
// TryLock so a free gate is still claimed (keeping Start/Restart out for the
// duration), proceed regardless when a stop already holds it, unlock only if
// this call's own TryLock succeeded.
//
// A missing process is a successful force stop — deliberately unlike Stop's
// pinned "server not running" error — because this call's contract is "make
// it dead", and dead already is success. No stopTPSPoll here: waitForExit
// runs it during the teardown this kill triggers, and it stays the single
// writer of the offline transition, the stopped payload and the exited close.
func (s *ServerService) ForceStop(serverID string) error {
	if s.powerMu.TryLock() {
		defer s.powerMu.Unlock()
	}
	return s.instanceFor(serverID).forceStop()
}

// forceStop is ForceStop without the gate. The running check is inside the
// instance's own lock, so a graceful stop that lands between the manager picking
// this instance and this call is still resolved atomically: a server already
// gone reports success.
func (s *serverInstance) forceStop() error {
	s.mu.Lock()
	if !s.running {
		s.mu.Unlock()
		return nil
	}
	s.expectedStop = true
	s.setStateLocked(stateStopping, false) // no-op if a graceful stop got here first
	if s.stdin != nil {
		s.stdin.Close()
		s.stdin = nil
	}
	pid := s.cmd.Process.Pid
	exited := s.exited
	s.mu.Unlock()

	s.Narrate("Force stopping: killing the server process tree")
	s.killTree(pid)
	<-exited
	return nil
}

func (s *serverInstance) stopTPSPoll() {
	s.tpsOnce.Do(func() {
		if s.stopTPS != nil {
			close(s.stopTPS)
		}
	})
	s.tpsMu.Lock()
	s.currentTPS = -1
	s.tpsLastUpdate = time.Time{}
	s.tpsLost = false
	s.rconFlavor = "" // reset so next server start re-detects flavor
	s.tpsMu.Unlock()
	s.logTPSMu.Lock()
	s.logTPS = -1
	s.logLastWarning = time.Time{}
	s.logTPSMu.Unlock()
}

// tpsPollInterval is the time between two TPS queries over RCON.
const tpsPollInterval = 5 * time.Second

// pollTPS samples TPS over RCON every tpsPollInterval, starting immediately: it is spawned
// at the running transition (startTPSPollLocked), so the first query lands at
// readiness rather than after the old arbitrary post-spawn delay. stop is this
// boot's own channel, passed in rather than re-read from the struct so a later
// boot's re-arm never races this goroutine's select.
func (s *serverInstance) pollTPS(stop chan struct{}) {
	ticker := time.NewTicker(tpsPollInterval)
	defer ticker.Stop()

	for {
		s.recordRconTPS(s.queryTPSViaRcon())

		select {
		case <-stop:
			return
		case <-ticker.C:
		}
	}
}

// recordRconTPS stores one poll's result. currentTPS survives a failed poll, so
// a value there on failure means RCON answered earlier this boot, and a server
// that stops answering after that is unknown rather than the log's 20 (#579).
func (s *serverInstance) recordRconTPS(tps float64, ok bool) {
	s.tpsMu.Lock()
	defer s.tpsMu.Unlock()
	if ok {
		s.currentTPS = tps
		s.tpsLastUpdate = time.Now()
		s.tpsLost = false
		return
	}
	s.tpsLastUpdate = time.Time{}
	if s.currentTPS >= 0 {
		s.tpsLost = true
	}
}

// tpsProbe is one server flavour's way of reporting TPS over RCON: the command,
// and a pattern whose first group is TPS, or milliseconds per tick when mspt.
type tpsProbe struct {
	flavor  string
	command string
	re      *regexp.Regexp
	mspt    bool
}

// tpsProbes are tried in order until one parses. A decimal comma is accepted
// because NeoForge and Paper format with the JVM's default locale.
var tpsProbes = []tpsProbe{
	// Paper and its forks: "Server tick times (avg/min/max) from last 5s, 10s,
	// 1m:\n◴ 0.8/1.7/43.3, ...". Ahead of tps, which averages a whole minute.
	{"paper", "mspt", regexp.MustCompile(`Server tick times[^◴]*◴\s*(\d+(?:[.,]\d+)?)/`), true},
	// Spigot, which has no mspt: "TPS from last 1m, 5m, 15m: *20.0, 20.0, 20.0"
	{"spigot", "tps", regexp.MustCompile(`TPS from.*?:\s*[*‡]*\s*(\d+(?:[.,]\d+)?)`), false},
	// NeoForge, whose command root is "neoforge": one line per dimension, then
	// "Overall: 20.000 TPS (3.123 ms/tick)".
	{"neoforge", "neoforge tps", regexp.MustCompile(`Overall:\s*(\d+(?:[.,]\d+)?)\s*TPS`), false},
	// Forge: "Overall: Mean tick time: 3.123 ms. Mean TPS: 20.000"
	{"forge", "forge tps", regexp.MustCompile(`(?i)Mean TPS:\s*(\d+(?:[.,]\d+)?)`), false},
	// Vanilla 1.20.3+: "Average time per tick: 3.2ms (Target: 50.0ms)"
	{"vanilla", "tick query", regexp.MustCompile(`Average time per tick:\s*(\d+(?:[.,]\d+)?)\s*ms`), true},
}

// tpsFlavorUnsupported marks a server that answered every probe without any
// parsing, so the poller stops asking for the rest of the boot.
const tpsFlavorUnsupported = "unsupported"

func (p tpsProbe) parse(resp string) (float64, bool) {
	m := p.re.FindStringSubmatch(resp)
	if m == nil {
		return 0, false
	}
	v, err := strconv.ParseFloat(strings.Replace(m[1], ",", ".", 1), 64)
	if err != nil {
		return 0, false
	}
	if p.mspt {
		// 0.0 is a tick too short to show, as right after a boot. It divides
		// to +Inf, which the cap below turns into 20.
		v = 1000.0 / v
	}
	return math.Min(v, 20.0), true
}

// queryTPSViaRcon asks with the probe that answered earlier this boot, or
// detects it by trying each in turn and caching the first that parses.
func (s *serverInstance) queryTPSViaRcon() (float64, bool) {
	s.tpsMu.RLock()
	flavor := s.rconFlavor
	s.tpsMu.RUnlock()
	if flavor == tpsFlavorUnsupported {
		return 0, false
	}

	// Snapshot the RCON coordinates once: start() rewrites them under s.mu on
	// every boot, and this runs on the poller goroutine.
	s.mu.Lock()
	addr, pw := s.rconAddr, s.rconPassword
	s.mu.Unlock()

	for _, p := range tpsProbes {
		if flavor != "" && p.flavor != flavor {
			continue
		}
		resp, err := s.rcon.Execute(addr, pw, p.command)
		if err != nil {
			// RCON itself failed rather than the command: the next probe
			// would fail the same way, and nothing here says which flavour
			// this is.
			return 0, false
		}
		if tps, ok := p.parse(resp); ok {
			if flavor == "" {
				s.tpsMu.Lock()
				s.rconFlavor = p.flavor
				s.tpsMu.Unlock()
			}
			return tps, true
		}
		if flavor != "" {
			return 0, false
		}
	}
	s.tpsMu.Lock()
	s.rconFlavor = tpsFlavorUnsupported
	s.tpsMu.Unlock()
	return 0, false
}

func (s *serverInstance) IsRunning() bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.running
}

// setStateLocked moves the lifecycle state machine (#108). Callers hold s.mu.
// Emits server:state only on an actual change, so subscribers never see a
// duplicate transition; emitting under the lock follows start()'s existing
// server:started emit (EventBus fans out in-process handlers in goroutines).
func (s *serverInstance) setStateLocked(next serverState, timedOut bool) {
	if s.state == next {
		return
	}
	s.state = next
	s.bus.Emit(EventServerState, models.ServerStateEvent{
		ServerStateChange: models.ServerStateChange{State: next.String(), TimedOut: timedOut},
		ServerID:          s.id,
	})
}

// State reports the lifecycle phase as its wire spelling, the readable getter
// twin of the server:state event (via GetServerStatus().State).
func (s *serverInstance) State() string {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.state.String()
}

// enterRunningLocked is the starting→running transition: the state change plus
// the TPS poller that readiness keys (#108). Callers hold s.mu and have
// checked state == stateStarting.
func (s *serverInstance) enterRunningLocked(timedOut bool) {
	s.setStateLocked(stateRunning, timedOut)
	s.startTPSPollLocked()
}

// startTPSPollLocked arms and spawns the RCON TPS poller, replacing the old
// fixed 15s post-spawn delay: by the Done line RCON is already listening
// ("RCON running" precedes it). The tpsOnce/stopTPS re-arm lives here WITH the
// spawn — split apart, stopTPSPoll would consume a stale Once and no-op on the
// next boot. Callers hold s.mu. No-op without RCON config; the log-derived
// TPS fallback covers that case, as before.
func (s *serverInstance) startTPSPollLocked() {
	if !s.rconEnabled || s.rconPassword == "" || s.rcon == nil {
		return
	}
	s.stopTPS = make(chan struct{})
	s.tpsOnce = sync.Once{}
	go s.pollTPS(s.stopTPS)
}

// watchStarting resolves a starting state whose ready line never matches — the
// timeout Wings lacks: promote to running with the TimedOut flag and a console
// banner rather than sticking in starting forever. exited is this boot's own
// channel, captured under s.mu in start(), so a stop or crash of this boot
// cancels the watcher without ever racing a later boot's channel.
func (s *serverInstance) watchStarting(exited chan struct{}) {
	timer := time.NewTimer(s.startingTimeout)
	defer timer.Stop()
	select {
	case <-exited:
		return
	case <-timer.C:
	}

	s.mu.Lock()
	promote := s.state == stateStarting
	if promote {
		s.enterRunningLocked(true)
	}
	s.mu.Unlock()
	if promote {
		s.Narrate(fmt.Sprintf("No ready line seen after %s, treating the server as running", s.startingTimeout))
	}
}

// Summary describes a configured server for display: what it is, where it
// lives, what it launches from, and whether it is the one currently running.
// Loader/version fall back to detection so a server that has never been
// started still describes itself.
func (s *ServerService) Summary(cfg models.ServerConfig) models.ServerSummary {
	mcVersion, loader := resolveTarget(cfg)
	sum := models.ServerSummary{
		MCVersion:  mcVersion,
		Loader:     loader,
		WorkingDir: cfg.WorkingDir,
		LaunchFile: describeLaunch(cfg.JarPath, cfg.WorkingDir),
		Running:    cfg.ID != "" && s.ActiveServerID() == cfg.ID,
	}

	// The install directory is the truth about which build launches, so it wins
	// over the stored value. The stored value is the fallback for a server whose
	// directory is gone or unreadable, where the last thing Konnekt recorded
	// beats showing nothing — flagged as "config" so the UI can say it is not a
	// live reading.
	sum.LoaderVersion, sum.LoaderSource = detectLoaderVersion(cfg.JarPath, cfg.WorkingDir)
	if sum.LoaderVersion == "" && cfg.LoaderVersion != "" {
		sum.LoaderVersion, sum.LoaderSource = cfg.LoaderVersion, "config"
	}
	return sum
}

// ActiveServerID returns the ID of the server currently running, or "" when
// none is. Callers that show per-server state need this: IsRunning alone says
// only that *a* server is up, not which one.
func (s *serverInstance) ActiveServerID() string {
	s.mu.Lock()
	defer s.mu.Unlock()
	if !s.running {
		return ""
	}
	return s.id
}

// saveCommand carries one save command to the server, preferring RCON and
// falling back to stdin when RCON is unconfigured or the call fails. Returns
// whether stdin carried it — RCON's save-all flush blocks until the save
// completes, stdin gives nothing to block on, so only the stdin path leaves the
// caller with a flush to wait out — and an error only when neither channel
// worked.
//
// The fallback is per command rather than per quiesce: RCON dropping between
// save-off and save-all flush is exactly the case that used to leave a backup
// zipping an unflushed world (#309).
func (s *serverInstance) saveCommand(cmd string) (viaStdin bool, err error) {
	s.mu.Lock()
	rconOK := s.rconEnabled && s.rconPassword != "" && s.rcon != nil
	addr, pw := s.rconAddr, s.rconPassword
	s.mu.Unlock()

	var rconErr error
	if rconOK {
		if _, rconErr = s.rcon.Execute(addr, pw, cmd); rconErr == nil {
			return false, nil
		}
		slog.Warn("server: rcon save command failed, falling back to stdin", "command", cmd, "error", rconErr)
	}

	stdinErr := s.SendCommand(cmd)
	switch {
	case stdinErr == nil:
		return true, nil
	case rconErr != nil:
		return true, fmt.Errorf("%q over rcon: %w; over stdin: %w", cmd, rconErr, stdinErr)
	default:
		return true, fmt.Errorf("%q over stdin: %w", cmd, stdinErr)
	}
}

// PrepareForBackup flushes pending chunk writes to disk and disables auto-save
// so a file-level world copy captures a consistent snapshot. Prefers RCON
// (save-all flush blocks until the save completes); falls back to stdin with a
// fixed grace period. The caller must call ResumeSaves once the copy is done.
//
// Three outcomes, because the caller has to tell them apart (#309):
//
//	(false, nil)  the server is not running, so there are no live writes to
//	              pause and the copy is safe as it stands. Proceed.
//	(true, nil)   saving is paused. Proceed, then ResumeSaves.
//	(false, err)  neither channel could carry the quiesce, so the copy would be
//	              taken from a world still being written to. Refuse it — a
//	              backup that reports success on a torn world is worse than no
//	              backup, which is the whole of #115 restated from this side.
//
// A refusal puts saving back before it returns: save-off can land and
// save-all flush fail, and leaving autosave off after refusing would be the
// silent half of the same bug.
func (s *serverInstance) PrepareForBackup() (bool, error) {
	s.mu.Lock()
	running := s.running
	rconConfigured := s.rconEnabled && s.rconPassword != "" && s.rcon != nil
	s.mu.Unlock()

	if !running {
		return false, nil
	}

	// Narrated here rather than at the three call sites (both backup paths and
	// world duplication), so every quiesce says so once and WorldService's
	// narrow serverGuard interface stays as it is.
	s.Narrate("Pausing world saves and flushing to disk")

	usedStdin := false
	for _, cmd := range []string{"save-off", "save-all flush"} {
		viaStdin, err := s.saveCommand(cmd)
		usedStdin = usedStdin || viaStdin
		if err != nil {
			_, _ = s.saveCommand("save-on") //nolint:errcheck // best-effort undo of a save-off that may have landed; the refusal below is what the caller reports
			s.NarrateFailed("Could not pause world saves: " + err.Error())
			return false, err
		}
	}

	if usedStdin {
		// Without RCON there is nothing to block on, so this wait is the whole
		// guarantee — and unexplained it reads as a hang.
		if rconConfigured {
			s.Narrate(fmt.Sprintf("RCON did not answer, giving the save %s to flush", s.quiesceWait))
		} else {
			s.Narrate(fmt.Sprintf("RCON unavailable, giving the save %s to flush", s.quiesceWait))
		}
		time.Sleep(s.quiesceWait)
	}
	return true, nil
}

// ResumeSaves re-enables auto-save after a backup. Safe to call when the server
// is no longer running (no-op).
//
// This is the failure that outlives the operation that caused it: autosave
// stays off until the server restarts, and nothing the user does afterwards
// tells them so. Hence a log line, a failed console line and an event, rather
// than the discarded error this used to be.
func (s *serverInstance) ResumeSaves() error {
	s.mu.Lock()
	running, id := s.running, s.id
	s.mu.Unlock()

	if !running {
		return nil
	}
	s.Narrate("Resuming world saves")
	if _, err := s.saveCommand("save-on"); err != nil {
		slog.Error("server: save-on failed, autosave is still off", "serverID", id, "error", err)
		s.NarrateFailed("Could not resume world saves, autosave is still off: " + err.Error())
		s.bus.Emit(EventAutosaveStuck, map[string]interface{}{
			"serverID": id,
			"error":    err.Error(),
		})
		return err
	}
	return nil
}

func (s *serverInstance) Uptime() string {
	s.mu.Lock()
	running, started := s.running, s.startTime
	s.mu.Unlock()
	return uptimeSince(running, started)
}

// uptimeSince renders a boot's age, or "0s" when nothing is running. Split out
// so Uptime and status() cannot drift; callers snapshot the two fields under mu
// and format outside it.
func uptimeSince(running bool, started time.Time) string {
	if !running {
		return "0s"
	}
	d := time.Since(started).Round(time.Second)
	h := int(d.Hours())
	m := int(d.Minutes()) % 60
	sec := int(d.Seconds()) % 60
	if h > 0 {
		return fmt.Sprintf("%dh %dm %ds", h, m, sec)
	}
	if m > 0 {
		return fmt.Sprintf("%dm %ds", m, sec)
	}
	return fmt.Sprintf("%ds", sec)
}

// parseLoginAddress pulls the client IP out of the "host:port" payload of a
// login line, normalised, or "" when it does not hold an address at all.
//
// The format is Java's InetSocketAddress.toString() and it comes in two
// shapes, because JDK 14 changed it (JDK-8225499). Konnekt manages whatever
// server directory it is pointed at, old versions on old JREs included, so
// both are read:
//
//	127.0.0.1:54321              IPv4, either era
//	[0:0:0:0:0:0:0:1]:54321      IPv6, JDK 14 and later
//	0:0:0:0:0:0:0:1:54321        IPv6, before that (Minecraft's own MC-13120)
//
// The last of those has no separator left to distinguish address from port,
// which is what MC-13120 is about. Splitting on the final colon settles it:
// the port is always present, so the last colon is always the one in front of
// it. net.ParseIP then decides whether what remains is really an address,
// which is the check the old dotted-quad pattern was doing implicitly, and
// IP.String turns 0:0:0:0:0:0:0:1 into ::1 for display.
//
// Returning "" rather than an error is the point: the caller still has a join
// to record, and an address it cannot read must not cost it the player.
func parseLoginAddress(addr string) string {
	host := addr
	if i := strings.LastIndex(addr, ":"); i >= 0 {
		host = addr[:i]
	}
	host = strings.TrimSuffix(strings.TrimPrefix(host, "["), "]")
	ip := net.ParseIP(host)
	if ip == nil {
		return ""
	}
	return ip.String()
}

// recordPlayerField applies one piece of a player's connection detail — the
// UUID line, the IP off the login line — to the live session if the player is
// already online, and to the pre-join accumulator otherwise.
//
// Which map holds them is genuinely not knowable from the line: vanilla logs
// "logged in with entity id" before the join broadcast, Paper logs it after.
// Writing unconditionally to presession, as this used to, meant Paper's IP
// landed in an entry the join had already consumed and deleted, so the roster
// showed every player with a blank IP and a stale presession entry leaked
// until they disconnected.
func (s *serverInstance) recordPlayerField(name string, set func(*playerSession)) {
	s.playersMu.Lock()
	defer s.playersMu.Unlock()
	if sess, online := s.players[name]; online {
		set(&sess)
		s.players[name] = sess
		return
	}
	sess := s.presession[name]
	set(&sess)
	s.presession[name] = sess
}

// promotePlayer marks name online, folding in whatever the pre-join lines
// accumulated, and reports whether this call was the transition. Two lines can
// each signal a join, so the bool is what keeps player:joined to one emit per
// connection.
//
// Fields already on the live session win: on a second promotion the pre-join
// entry is stale by definition.
func (s *serverInstance) promotePlayer(name string) (playerSession, bool) {
	s.playersMu.Lock()
	defer s.playersMu.Unlock()
	sess, already := s.players[name]
	pre := s.presession[name]
	if sess.uuid == "" {
		sess.uuid = pre.uuid
	}
	if sess.ip == "" {
		sess.ip = pre.ip
	}
	s.players[name] = sess
	delete(s.presession, name)
	return sess, !already
}

// removePlayer takes name offline and reports whether they were online to
// begin with, so the second of the two disconnect lines emits nothing and a
// connection that failed before joining emits nothing at all. The pre-join
// entry goes either way: a half-finished login that never completes must not
// outlive the attempt.
func (s *serverInstance) removePlayer(name string) bool {
	s.playersMu.Lock()
	defer s.playersMu.Unlock()
	_, online := s.players[name]
	delete(s.players, name)
	delete(s.presession, name)
	return online
}

func (s *serverInstance) GetActivePlayers() []models.Player {
	s.playersMu.RLock()
	defer s.playersMu.RUnlock()
	list := make([]models.Player, 0, len(s.players))
	for name, sess := range s.players {
		list = append(list, models.Player{
			Name:   name,
			UUID:   sess.uuid,
			IP:     sess.ip,
			Online: true,
		})
	}
	return list
}

func (s *serverInstance) PlayerCount() int {
	s.playersMu.RLock()
	defer s.playersMu.RUnlock()
	return len(s.players)
}

func (s *serverInstance) MaxPlayers() int {
	s.mu.Lock()
	running, booted := s.running, s.maxPlayers
	s.mu.Unlock()
	return s.resolveMaxPlayers(running, booted)
}

func (s *serverInstance) CurrentTPS() float64 {
	s.tpsMu.RLock()
	rconTPS := s.currentTPS
	lastUpdate := s.tpsLastUpdate
	lost := s.tpsLost
	s.tpsMu.RUnlock()

	if lost {
		return -1
	}
	// Two intervals, because a reply takes longer on a lagging server: with one,
	// the reading ran out just before the next arrived, and the log's 20 or 10
	// stood in for it.
	if rconTPS >= 0 && !lastUpdate.IsZero() && time.Since(lastUpdate) < 2*tpsPollInterval {
		return rconTPS
	}
	return s.currentLogTPS()
}

func (s *serverInstance) currentLogTPS() float64 {
	s.logTPSMu.RLock()
	logTPS := s.logTPS
	lastWarning := s.logLastWarning
	s.logTPSMu.RUnlock()

	if logTPS < 0 {
		return -1
	}
	if lastWarning.IsZero() {
		return logTPS
	}
	elapsed := time.Since(lastWarning).Seconds()
	if elapsed >= 60 {
		return 20.0
	}
	return logTPS + (20.0-logTPS)*(elapsed/60.0)
}

func (s *serverInstance) RAMUsedMB() float64 {
	s.mu.Lock()
	proc := s.cachedProc
	s.mu.Unlock()
	return ramUsedMB(proc)
}

// ramUsedMB reads resident memory off a gopsutil handle. Split out for the same
// reason as uptimeSince, and it takes the handle rather than the instance so the
// syscall provably happens with no lock held.
func ramUsedMB(proc *process.Process) float64 {
	if proc == nil {
		return 0
	}
	mem, err := proc.MemoryInfo()
	if err != nil || mem == nil {
		return 0
	}
	return float64(mem.RSS) / 1024 / 1024
}

func (s *serverInstance) RAMTotalMB() float64 {
	s.mu.Lock()
	defer s.mu.Unlock()
	return float64(s.maxRAMMB)
}

func (s *serverInstance) CPUPercent() float64 {
	s.mu.Lock()
	proc := s.cachedProc
	s.mu.Unlock()

	if proc == nil {
		return 0
	}
	pct, err := proc.Percent(0)
	if err != nil {
		return 0
	}
	return machineCPUPercent(pct, runtime.NumCPU())
}

// RconConfig returns the RCON address and password parsed from server.properties
// when the server last started. ok is false when RCON is not enabled or the
// server has never been started. Used by the scheduler's rcon primitive.
func (s *serverInstance) RconConfig() (addr, password string, ok bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if !s.rconEnabled || s.rconPassword == "" {
		return "", "", false
	}
	return s.rconAddr, s.rconPassword, true
}

func (s *serverInstance) GetConsoleHistory() []models.ConsoleLine {
	s.logBufMu.RLock()
	defer s.logBufMu.RUnlock()
	out := make([]models.ConsoleLine, len(s.logBuf))
	copy(out, s.logBuf)
	return out
}

// parseXmx extracts the -Xmx value from JVM args and returns megabytes.
// Returns 2048 as a sensible default if the flag is absent or unparseable.
func parseXmx(args []string) int {
	for _, a := range args {
		lower := strings.ToLower(a)
		if !strings.HasPrefix(lower, "-xmx") {
			continue
		}
		raw := lower[4:]
		if len(raw) == 0 {
			continue
		}
		suffix := raw[len(raw)-1]
		numStr := raw
		multiplier := 1
		switch suffix {
		case 'g':
			numStr = raw[:len(raw)-1]
			multiplier = 1024
		case 'm':
			numStr = raw[:len(raw)-1]
		case 'k':
			numStr = raw[:len(raw)-1]
			multiplier = 0 // sub-MB, treat as ~0
		}
		n, err := strconv.Atoi(numStr)
		if err != nil {
			continue
		}
		return n * multiplier
	}
	return 2048
}

// propInt reads an integer property with a default fallback.
func propInt(props map[string]string, key string, def int) int {
	v, ok := props[key]
	if !ok {
		return def
	}
	n, err := strconv.Atoi(v)
	if err != nil {
		return def
	}
	return n
}

// --- Delegators ---
//
// Every method below kept the exact signature it had when ServerService held one
// server's runtime directly, because eight consumers call them with no server id
// (App, StatsService, BackupService, PlayerService, WorldService, LoaderService,
// ModService and the scheduler's ExecContext). Threading an id through those call
// sites is #233's job, not this split's.
//
// They all answer from cur(). See the comment on ServerService.current for why
// that is the last-started instance rather than the running one, and why it is
// never nil.

// Status reports on the server it names, running or not. An id with no instance
// yet gets an inert one, so an unknown server and a configured-but-never-started
// one answer identically and there is no second definition of "offline" to drift.
//
// Never an error: the frontend's useServerStatusSync reads a rejection as
// "the backend did not answer" and paints the tile unreachable, which is exactly
// the distinction useServerStore's doc comment exists to keep apart from "the
// server answered and is stopped".
func (s *ServerService) Status(serverID string) models.ServerStatus {
	return s.instanceFor(serverID).status()
}

// CurrentServerID is the id the serverID-less callers answer for: the last
// server started, or "" before the first start. The one ambient primitive, named
// so a caller cannot reach for it by accident — StatsService needs it because a
// ticker carries no id, and App.GetLastStop needs it because it is bound
// without a parameter.
func (s *ServerService) CurrentServerID() string {
	return s.cur().id
}

func (s *ServerService) GetLastStop(serverID string) models.ServerStopped {
	return s.instanceFor(serverID).GetLastStop()
}
func (s *ServerService) SendCommand(serverID, command string) error {
	return s.instanceFor(serverID).SendCommand(command)
}
func (s *ServerService) IsRunning(serverID string) bool {
	return s.instanceFor(serverID).IsRunning()
}
func (s *ServerService) State(serverID string) string { return s.instanceFor(serverID).State() }
func (s *ServerService) ActiveServerID() string       { return s.cur().ActiveServerID() }
func (s *ServerService) PrepareForBackup(serverID string) (bool, error) {
	return s.instanceFor(serverID).PrepareForBackup()
}
func (s *ServerService) ResumeSaves(serverID string) error {
	return s.instanceFor(serverID).ResumeSaves()
}
func (s *ServerService) Uptime(serverID string) string { return s.instanceFor(serverID).Uptime() }
func (s *ServerService) GetActivePlayers(serverID string) []models.Player {
	return s.instanceFor(serverID).GetActivePlayers()
}
func (s *ServerService) PlayerCount(serverID string) int {
	return s.instanceFor(serverID).PlayerCount()
}
func (s *ServerService) MaxPlayers(serverID string) int { return s.instanceFor(serverID).MaxPlayers() }
func (s *ServerService) CurrentTPS(serverID string) float64 {
	return s.instanceFor(serverID).CurrentTPS()
}
func (s *ServerService) RAMUsedMB(serverID string) float64 {
	return s.instanceFor(serverID).RAMUsedMB()
}
func (s *ServerService) RAMTotalMB(serverID string) float64 {
	return s.instanceFor(serverID).RAMTotalMB()
}
func (s *ServerService) CPUPercent(serverID string) float64 {
	return s.instanceFor(serverID).CPUPercent()
}
func (s *ServerService) Narrate(serverID, line string) { s.instanceFor(serverID).Narrate(line) }
func (s *ServerService) NarrateDone(serverID, line string) {
	s.instanceFor(serverID).NarrateDone(line)
}
func (s *ServerService) NarrateFailed(serverID, line string) {
	s.instanceFor(serverID).NarrateFailed(line)
}

func (s *ServerService) RconConfig(serverID string) (addr, password string, ok bool) {
	return s.instanceFor(serverID).RconConfig()
}

func (s *ServerService) GetConsoleHistory(serverID string) []models.ConsoleLine {
	return s.instanceFor(serverID).GetConsoleHistory()
}
