package services

import (
	"fmt"
	"io"
	"math/rand"
	"net/http"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"konnekt/backend/models"
)

// registerBuiltins registers all native block descriptors and executors.
func registerBuiltins(r *BlockRegistry) {
	// ── Triggers ──────────────────────────────────────────────────────────────

	must(r.RegisterBlock(models.BlockDef{
		ID: "trigger.player", Category: "trigger", Label: "Player",
		Description: "Fires when a player joins or leaves the server.",
		IsTrigger:   true, ControlOutputs: []string{"onComplete"},
		DataInputs: []models.DataPort{
			{ID: "cooldownSeconds", Label: "Cooldown", Type: "number"},
		},
		DataOutputs: []models.DataPort{
			{ID: "playerName", Label: "Player name", Type: "string"},
			{ID: "playerIP", Label: "Player IP", Type: "string"},
		},
		ConfigSchema: []models.ConfigField{
			{Key: "type", Label: "Type", Type: "select", Default: "Joined", Required: true,
				Options: []models.FieldOption{
					{Label: "Joined", Value: "Joined"},
					{Label: "Left", Value: "Left"},
				}},
			{Key: "cooldownSeconds", Label: "Cooldown (seconds)", Type: "number", Default: 300},
		},
		Source: "native",
	}, triggerNoOp))

	must(r.RegisterBlock(models.BlockDef{
		ID: "trigger.backup", Category: "trigger", Label: "Backup",
		Description: "Fires when a backup completes or fails.",
		IsTrigger:   true, ControlOutputs: []string{"onComplete", "onFailed"},
		DataInputs: []models.DataPort{
			{ID: "cooldownSeconds", Label: "Cooldown", Type: "number"},
		},
		DataOutputs: []models.DataPort{
			{ID: "filename", Label: "Backup filename", Type: "string"},
		},
		ConfigSchema: []models.ConfigField{
			{Key: "cooldownSeconds", Label: "Cooldown (seconds)", Type: "number", Default: 300},
		},
		Source: "native",
	}, triggerRouted))

	must(r.RegisterBlock(models.BlockDef{
		ID: "trigger.server", Category: "trigger", Label: "Server",
		Description: "Fires when the server starts, stops, or crashes.",
		IsTrigger:   true, ControlOutputs: []string{"onComplete"},
		DataInputs: []models.DataPort{
			{ID: "cooldownSeconds", Label: "Cooldown", Type: "number"},
		},
		ConfigSchema: []models.ConfigField{
			{Key: "type", Label: "Type", Type: "select", Default: "Stopped", Required: true,
				Options: []models.FieldOption{
					{Label: "Stopped", Value: "Stopped"},
					{Label: "Started", Value: "Started"},
					{Label: "Crashed", Value: "Crashed"},
				}},
			{Key: "cooldownSeconds", Label: "Cooldown (seconds)", Type: "number", Default: 300},
		},
		Source: "native",
	}, triggerNoOp))

	must(r.RegisterBlock(models.BlockDef{
		ID: "trigger.interval", Category: "trigger", Label: "Interval",
		Description: "Fires repeatedly on a fixed interval.",
		IsTrigger:   true, ControlOutputs: []string{"onComplete"},
		DataInputs: []models.DataPort{
			{ID: "intervalMinutes", Label: "Interval", Type: "number"},
		},
		ConfigSchema: []models.ConfigField{
			{Key: "intervalMinutes", Label: "Interval (minutes)", Type: "number", Default: 60, Required: true},
		},
		Source: "native",
	}, triggerNoOp))

	must(r.RegisterBlock(models.BlockDef{
		ID: "trigger.timeOfDay", Category: "trigger", Label: "Time of Day",
		Description: "Fires once per day at a specific time.",
		IsTrigger:   true, ControlOutputs: []string{"onComplete"},
		DataInputs: []models.DataPort{
			{ID: "time", Label: "Time", Type: "string"},
		},
		ConfigSchema: []models.ConfigField{
			{Key: "time", Label: "Time (HH:MM)", Type: "string", Default: "00:00", Required: true},
		},
		Source: "native",
	}, triggerNoOp))

	must(r.RegisterBlock(models.BlockDef{
		ID: "trigger.cron", Category: "trigger", Label: "Cron Schedule",
		Description: "Fires on a cron expression (m h dom mon dow).",
		IsTrigger:   true, ControlOutputs: []string{"onComplete"},
		DataInputs: []models.DataPort{
			{ID: "cron", Label: "Cron", Type: "string"},
		},
		ConfigSchema: []models.ConfigField{
			{Key: "cron", Label: "Cron expression", Type: "string", Default: "0 * * * *", Required: true},
		},
		Source: "native",
	}, triggerNoOp))

	must(r.RegisterBlock(models.BlockDef{
		ID: "trigger.tpsThreshold", Category: "trigger", Label: "TPS Below Threshold",
		Description: "Fires when TPS stays below a threshold.",
		IsTrigger:   true, ControlOutputs: []string{"onComplete"},
		DataInputs: []models.DataPort{
			{ID: "threshold", Label: "Threshold", Type: "number"},
			{ID: "waitSeconds", Label: "Low for", Type: "number"},
			{ID: "cooldownSeconds", Label: "Cooldown", Type: "number"},
		},
		DataOutputs: []models.DataPort{{ID: "tps", Label: "Current TPS", Type: "number"}},
		ConfigSchema: []models.ConfigField{
			{Key: "threshold", Label: "TPS threshold", Type: "number", Default: 14, Required: true},
			{Key: "waitSeconds", Label: "Low for (seconds)", Type: "number", Default: 30},
			{Key: "cooldownSeconds", Label: "Cooldown (seconds)", Type: "number", Default: 300},
		},
		Source: "native",
	}, triggerNoOp))

	// ── Actions ───────────────────────────────────────────────────────────────

	must(r.RegisterBlock(models.BlockDef{
		ID: "action.command", Category: "action", Label: "Command",
		Description:   "Sends a command to the server, or manages the server lifecycle via presets.",
		ControlInputs: []string{"trigger"}, ControlOutputs: []string{"onComplete", "onFailed"},
		DataInputs:  []models.DataPort{{ID: "command", Label: "Command", Type: "string"}},
		DataOutputs: []models.DataPort{{ID: "command", Label: "Command sent", Type: "string"}},
		ConfigSchema: []models.ConfigField{
			// One field, not a command plus an overriding preset (#161). The
			// presets are options on the command itself, so what the node shows
			// is what runs.
			//
			// The three lifecycle entries are sentinels rather than commands:
			// execCommand switches on them instead of writing them to stdin.
			// They stay safe to keep in the same field because no Minecraft
			// command begins with "__", so the prefix is a reserved namespace
			// free text cannot wander into.
			{Key: "command", Label: "Command", Type: "command",
				Options: []models.FieldOption{
					{Label: "Start Server", Value: "__start__"},
					{Label: "Stop Server", Value: "__stop__"},
					{Label: "Restart Server", Value: "__restart__"},
					{Label: "Save All", Value: "save-all"},
					{Label: "Freeze Time", Value: "time set 18000"},
					{Label: "Set Day", Value: "time set day"},
					{Label: "Set Night", Value: "time set night"},
				}},
		},
		Source: "native",
	}, execCommand))

	must(r.RegisterBlock(models.BlockDef{
		ID: "action.rcon", Category: "action", Label: "RCON Command",
		Description:   "Sends a command via RCON and captures the response.",
		ControlInputs: []string{"trigger"}, ControlOutputs: []string{"onComplete", "onFailed"},
		DataInputs:  []models.DataPort{{ID: "command", Label: "Command", Type: "string"}},
		DataOutputs: []models.DataPort{{ID: "response", Label: "Response", Type: "string"}},
		ConfigSchema: []models.ConfigField{
			// As on action.command: presets attach to the command field rather
			// than overriding it from a second one (#161).
			{Key: "command", Label: "Command", Type: "command", Required: true,
				Options: []models.FieldOption{
					{Label: "Save All", Value: "save-all"},
					{Label: "Freeze Time", Value: "time set 18000"},
					{Label: "Set Day", Value: "time set day"},
					{Label: "Set Night", Value: "time set night"},
				}},
		},
		Source: "native",
	}, execRcon))

	must(r.RegisterBlock(models.BlockDef{
		ID: "action.backup", Category: "action", Label: "Create Backup",
		Description:   "Backs up the whole server, or only its active world.",
		ControlInputs: []string{"trigger"}, ControlOutputs: []string{"onComplete", "onFailed"},
		DataOutputs: []models.DataPort{{ID: "filename", Label: "Backup filename", Type: "string"}},
		ConfigSchema: []models.ConfigField{
			{Key: "target", Label: "Target", Type: "select", Default: backupTargetServer,
				Options: []models.FieldOption{
					{Label: "Full server", Value: backupTargetServer},
					{Label: "Active world", Value: backupTargetActiveWorld},
				}},
		},
		Source: "native",
	}, execBackup))

	must(r.RegisterBlock(models.BlockDef{
		ID: "data.writeAttribute", Category: "data", Label: "Write Attribute",
		Description:   "Writes a server attribute such as @server.motd, or a custom attribute for the blocks after it.",
		ControlInputs: []string{"trigger"}, ControlOutputs: []string{"onComplete", "onFailed"},
		DataInputs: []models.DataPort{{ID: "value", Label: "Value", Type: "string"}},
		ConfigSchema: []models.ConfigField{
			{Key: "attribute", Label: "Attribute", Type: "attribute", Default: "server.motd", Required: true,
				Options: []models.FieldOption{
					{Label: "players.max", Value: "players.max"},
					{Label: "server.motd", Value: "server.motd"},
					{Label: "server.whitelist", Value: "server.whitelist"},
					{Label: "server.port", Value: "server.port"},
					{Label: "server.gamemode", Value: "server.gamemode"},
					{Label: "server.world", Value: "server.world"},
				}},
			{Key: "value", Label: "Value", Type: "string", Required: true},
		},
		Source: "native",
	}, execWriteAttribute))

	must(r.RegisterBlock(models.BlockDef{
		ID: "action.httpRequest", Category: "action", Label: "HTTP Request",
		Description:   "Sends an HTTP request (webhooks, APIs, playit, etc.).",
		ControlInputs: []string{"trigger"}, ControlOutputs: []string{"onComplete", "onFailed"},
		DataInputs: []models.DataPort{
			{ID: "url", Label: "URL", Type: "string"},
			{ID: "body", Label: "Request body", Type: "string"},
			{ID: "contentType", Label: "Content-Type", Type: "string"},
		},
		DataOutputs: []models.DataPort{
			{ID: "status", Label: "HTTP status", Type: "number"},
			{ID: "body", Label: "Response body", Type: "string"},
		},
		ConfigSchema: []models.ConfigField{
			{Key: "method", Label: "Method", Type: "select", Default: "POST",
				Options: []models.FieldOption{
					{Label: "GET", Value: "GET"}, {Label: "POST", Value: "POST"},
					{Label: "PUT", Value: "PUT"}, {Label: "PATCH", Value: "PATCH"},
					{Label: "DELETE", Value: "DELETE"},
				}},
			{Key: "url", Label: "URL", Type: "string", Required: true},
			{Key: "body", Label: "Request body", Type: "string"},
			{Key: "contentType", Label: "Content-Type", Type: "string", Default: "application/json"},
		},
		Source: "native",
	}, execHTTP))

	must(r.RegisterBlock(models.BlockDef{
		ID: "action.delay", Category: "action", Label: "Delay",
		Description:   "Waits for the specified number of seconds.",
		ControlInputs: []string{"trigger"}, ControlOutputs: []string{"onComplete", "onFailed"},
		DataInputs: []models.DataPort{
			{ID: "seconds", Label: "Seconds", Type: "number"},
		},
		ConfigSchema: []models.ConfigField{
			{Key: "seconds", Label: "Seconds", Type: "number", Default: 5, Required: true},
		},
		Source: "native",
	}, execDelay))

	must(r.RegisterBlock(models.BlockDef{
		ID: "action.notify", Category: "notify", Label: "Notify",
		Description:   "Shows a message in the app, as a desktop notification, or both.",
		ControlInputs: []string{"trigger"}, ControlOutputs: []string{"onComplete"},
		DataInputs: []models.DataPort{{ID: "message", Label: "Message", Type: "string"}},
		ConfigSchema: []models.ConfigField{
			{Key: "kind", Label: "Kind", Type: "select", Default: "info",
				Options: []models.FieldOption{
					{Label: "Info", Value: "info"}, {Label: "Warning", Value: "warn"},
					{Label: "Error", Value: "error"},
				}},
			{Key: "message", Label: "Message", Type: "string", Required: true},
			{Key: "deliver", Label: "Deliver to", Type: "select", Default: NotifyBoth,
				Options: []models.FieldOption{
					{Label: "In-app", Value: NotifyInApp},
					{Label: "Desktop", Value: NotifyDesktop},
					{Label: "In-app and desktop", Value: NotifyBoth},
				}},
		},
		Source: "native",
	}, execNotify))

	// ── Control ───────────────────────────────────────────────────────────────

	must(r.RegisterBlock(models.BlockDef{
		ID: "control.condition", Category: "control", Label: "Condition",
		Description:   "Branches on a comparison or a logic gate of A and B.",
		ControlInputs: []string{"trigger"}, ControlOutputs: []string{"onTrue", "onFalse"},
		DataInputs: []models.DataPort{
			{ID: "left", Label: "A", Type: "string"},
			{ID: "right", Label: "B", Type: "string"},
		},
		DataOutputs:  []models.DataPort{{ID: "result", Label: "Result", Type: "bool"}},
		ConfigSchema: conditionConfigSchema(),
		Source:       "native",
	}, execCondition))

	registerUploadBlock(r)
	registerDHSnapshotBlock(r)
	registerModpackBlocks(r)
	registerDHPublishBlock(r)
}

// ── Executors ─────────────────────────────────────────────────────────────────

// triggerNoOp is used for triggers that are entry points only.
func triggerNoOp(e *ExecContext) ExecResult { return ExecResult{Port: "onComplete"} }

// triggerRouted reads _route from the seeded data to pick the fired port.
// Used by trigger.backup which can route to onComplete or onFailed.
func triggerRouted(e *ExecContext) ExecResult {
	port := e.GetString("_route")
	if port == "" {
		port = "onComplete"
	}
	return ExecResult{Port: port}
}

func execCommand(e *ExecContext) ExecResult {
	// One value, wired or configured. There is deliberately no second field to
	// fall back to: a preset that outranked the command field meant a typed
	// command could be ignored without the node saying so, which on an
	// unattended schedule ran the wrong thing for as long as nobody looked
	// (#161).
	cmd := e.GetString("command")
	if cmd == "" {
		return ExecResult{Port: "onFailed", Err: fmt.Errorf("command is empty")}
	}

	var err error
	switch cmd {
	case "__start__":
		cfg, cfgErr := e.Config_().GetServerConfig(e.ServerID)
		if cfgErr != nil {
			return ExecResult{Port: "onFailed", Err: cfgErr}
		}
		err = e.Server().Start(cfg.ID, cfg.JarPath, cfg.JvmArgs, cfg.WorkingDir)
	case "__stop__":
		err = e.Server().Stop(e.ServerID, e.Config_().StopGrace())
	case "__restart__":
		cfg, cfgErr := e.Config_().GetServerConfig(e.ServerID)
		if cfgErr != nil {
			return ExecResult{Port: "onFailed", Err: cfgErr}
		}
		err = e.Server().Restart(cfg.ID, cfg.JarPath, cfg.JvmArgs, cfg.WorkingDir, e.Config_().StopGrace())
	default:
		err = e.Server().SendCommand(e.ServerID, cmd)
	}

	if err != nil {
		return ExecResult{Port: "onFailed", Err: err}
	}
	e.SetOutput("command", cmd)
	return ExecResult{Port: "onComplete"}
}

func execRcon(e *ExecContext) ExecResult {
	addr, pw, ok := e.Server().RconConfig(e.ServerID)
	if !ok {
		return ExecResult{Port: "onFailed", Err: fmt.Errorf("RCON not enabled or not running")}
	}
	// One value, as in execCommand above (#161).
	cmd := e.GetString("command")
	if cmd == "" {
		return ExecResult{Port: "onFailed", Err: fmt.Errorf("command is empty")}
	}
	resp, err := e.Rcon().Execute(addr, pw, cmd)
	if err != nil {
		return ExecResult{Port: "onFailed", Err: err}
	}
	e.SetOutput("response", resp)
	return ExecResult{Port: "onComplete"}
}

// The action.backup targets. A graph saved before the field existed has no
// target in its config, and that must keep meaning a full-server backup.
const (
	backupTargetServer      = "server"
	backupTargetActiveWorld = "active-world"
)

func execBackup(e *ExecContext) ExecResult {
	var (
		b   models.Backup
		err error
	)
	switch target := e.GetString("target"); target {
	case "", backupTargetServer:
		b, err = e.Backup().CreateBackup(e.ServerID)
	case backupTargetActiveWorld:
		var world string
		world, err = e.Backup().activeWorldName(e.ServerID)
		if err == nil {
			b, err = e.Backup().CreateWorldBackup(e.ServerID, world)
		}
	default:
		// Fail rather than guess: backing up something other than what the
		// graph asked for is worse than a visible onFailed.
		err = fmt.Errorf("unknown backup target %q", target)
	}
	if err != nil {
		return ExecResult{Port: "onFailed", Err: err}
	}
	e.SetOutput("filename", b.Filename)
	return ExecResult{Port: "onComplete"}
}

// whitelistValue reads what Write Attribute was given for server.whitelist.
// 1 and 0 are accepted beside the words because an expression or the Condition
// block's output hands the block a number.
func whitelistValue(raw string) (on bool, ok bool) {
	switch strings.ToLower(strings.TrimSpace(raw)) {
	case "true", "1":
		return true, true
	case "false", "0":
		return false, true
	}
	return false, false
}

func execWriteAttribute(e *ExecContext) ExecResult {
	attr := strings.TrimPrefix(e.GetString("attribute"), "@")
	value := e.GetString("value")

	meta, known := builtinAttrs[attr]
	if known && !meta.Writable {
		return ExecResult{Port: "onFailed", Err: fmt.Errorf("attribute @%s is read-only", attr)}
	}
	if !known {
		// Custom in-flow attribute: store the raw value expression so it stays
		// lazy (re-evaluated on each reference), rather than its resolved value.
		if e.Attrs == nil {
			return ExecResult{Port: "onFailed", Err: fmt.Errorf("no attribute scope available")}
		}
		raw := e.RawString("value")
		if raw == "" {
			raw = value // wired or literal value with no raw expression
		}
		e.Attrs.Define(attr, raw)
		return ExecResult{Port: "onComplete"}
	}

	cfg, err := e.Config_().GetServerConfig(e.ServerID)
	if err != nil {
		return ExecResult{Port: "onFailed", Err: err}
	}
	propsPath := filepath.Join(cfg.WorkingDir, "server.properties")

	switch attr {
	case "players.max":
		if writeErr := writeProperty(propsPath, "max-players", value); writeErr != nil {
			return ExecResult{Port: "onFailed", Err: writeErr}
		}
	case "server.motd":
		if writeErr := writeProperty(propsPath, "motd", value); writeErr != nil {
			return ExecResult{Port: "onFailed", Err: writeErr}
		}
	case "server.whitelist":
		// server.properties takes only true or false for a boolean, and
		// @server.whitelist reads only those back (#847), so 1 and 0 are
		// written as the words.
		on, ok := whitelistValue(value)
		if !ok {
			return ExecResult{Port: "onFailed", Err: fmt.Errorf("server.whitelist takes true, false, 1 or 0, got %q", value)}
		}
		if writeErr := writeProperty(propsPath, "white-list", strconv.FormatBool(on)); writeErr != nil {
			return ExecResult{Port: "onFailed", Err: writeErr}
		}
		// Also apply at runtime via console command if server is running.
		cmd := "whitelist off"
		if on {
			cmd = "whitelist on"
		}
		_ = e.Server().SendCommand(e.ServerID, cmd) //nolint:errcheck // UX nicety only; writeProperty above already persisted the source of truth
	case "server.port":
		if writeErr := writeProperty(propsPath, "server-port", value); writeErr != nil {
			return ExecResult{Port: "onFailed", Err: writeErr}
		}
	case "server.gamemode":
		if writeErr := writeProperty(propsPath, "gamemode", value); writeErr != nil {
			return ExecResult{Port: "onFailed", Err: writeErr}
		}
		_ = e.Server().SendCommand(e.ServerID, "defaultgamemode "+value) //nolint:errcheck // UX nicety only; writeProperty above already persisted the source of truth
	case "server.world":
		if writeErr := writeProperty(propsPath, "level-name", value); writeErr != nil {
			return ExecResult{Port: "onFailed", Err: writeErr}
		}
	default:
		return ExecResult{Port: "onFailed", Err: fmt.Errorf("unknown attribute %q", attr)}
	}
	return ExecResult{Port: "onComplete"}
}

// maxHTTPResponseBytes caps the response body the HTTP Request block will keep
// as its body output. A graph runs unattended, so an oversized response would
// otherwise land whole in memory. A body over the cap fails the block rather
// than being handed on truncated.
const maxHTTPResponseBytes = 1 << 20 // 1 MiB

// execHTTP sends the request, with a 30 s timeout and a bounded response body.
// net/http speaks only http and https, and follows at most 10 redirects.
//
// Loopback, link-local and private addresses are deliberately allowed: a
// webhook to a service on the LAN is a real use, and the block does no address
// filtering. That is safe only because writing a graph (SaveScheduleGraph,
// ImportScheduleGraphJSON) stays admin tier on the remote surface and needs
// desktop approval (SECURITY_CHECKLIST S8.2, remote_methods.go). A phone can
// run a graph at the operate tier but cannot make the host request a new URL.
// Moving either write method down a tier would turn this block into a way to
// reach the host's own network, and this decision would have to be revisited.
func execHTTP(e *ExecContext) ExecResult {
	method := strings.ToUpper(e.GetString("method"))
	if method == "" {
		method = "POST"
	}
	url := e.GetString("url")
	if url == "" {
		return ExecResult{Port: "onFailed", Err: fmt.Errorf("url is empty")}
	}
	body := e.GetString("body")
	contentType := e.GetString("contentType")
	if contentType == "" {
		contentType = "application/json"
	}

	var reqBody io.Reader
	if body != "" {
		reqBody = strings.NewReader(body)
	}

	req, err := http.NewRequestWithContext(e.Ctx, method, url, reqBody)
	if err != nil {
		return ExecResult{Port: "onFailed", Err: err}
	}
	if body != "" {
		req.Header.Set("Content-Type", contentType)
	}

	client := &http.Client{Timeout: 30 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return ExecResult{Port: "onFailed", Err: err}
	}
	defer resp.Body.Close()

	// Read one byte past the cap so an overflow is told apart from a body that
	// is exactly the cap.
	respBody, err := io.ReadAll(io.LimitReader(resp.Body, maxHTTPResponseBytes+1))
	e.SetOutput("status", float64(resp.StatusCode))
	if err != nil {
		// A body cut off mid-transfer used to be reported as the body.
		return ExecResult{Port: "onFailed", Err: fmt.Errorf("HTTP %d: read response: %w", resp.StatusCode, err)}
	}
	if len(respBody) > maxHTTPResponseBytes {
		return ExecResult{Port: "onFailed", Err: fmt.Errorf("HTTP %d: response body exceeds %d bytes", resp.StatusCode, maxHTTPResponseBytes)}
	}
	e.SetOutput("body", string(respBody))

	if resp.StatusCode >= 400 {
		return ExecResult{Port: "onFailed", Err: fmt.Errorf("HTTP %d: %s", resp.StatusCode, strings.TrimSpace(string(respBody)))}
	}
	return ExecResult{Port: "onComplete"}
}

func execDelay(e *ExecContext) ExecResult {
	secs := e.GetFloat("seconds", 5)
	if secs < 0 {
		secs = 0
	}
	select {
	case <-time.After(time.Duration(secs * float64(time.Second))):
		return ExecResult{Port: "onComplete"}
	case <-e.Ctx.Done():
		return ExecResult{Port: "onFailed", Err: fmt.Errorf("delay cancelled: %w", e.Ctx.Err())}
	}
}

// The values of the Notify block's "deliver" field, and of the "deliver" key in
// the schedule:notify payload: where the message goes. In-app is the bubble
// plus the Notifications tile entry, desktop is the operating system's own
// notification, and both is what every Notify block did before the field
// existed.
const (
	NotifyInApp   = "inApp"
	NotifyDesktop = "desktop"
	NotifyBoth    = "both"
)

// notifyDeliver normalises a stored "deliver" value. A graph saved before the
// field existed has none, and an unrecognised value is no reason to drop the
// message, so both mean "both".
func notifyDeliver(v string) string {
	switch v {
	case NotifyInApp, NotifyDesktop:
		return v
	}
	return NotifyBoth
}

func execNotify(e *ExecContext) ExecResult {
	kind := e.GetString("kind")
	if kind == "" {
		kind = "info"
	}
	msg := e.GetString("message")
	e.Emit(EventScheduleNotify, map[string]interface{}{
		"serverID": e.ServerID,
		"kind":     kind,
		"message":  msg,
		"deliver":  notifyDeliver(e.GetString("deliver")),
	})
	return ExecResult{Port: "onComplete"}
}

// execCondition decides one outcome, publishes it as the "result" output so a
// Condition can feed another, and branches on it. A gate operator reads A and B
// as booleans through their "is true" boxes; every other operator compares.
func execCondition(e *ExecContext) ExecResult {
	op := e.GetString("op")

	var outcome bool
	if eval := gateEval(op); eval != nil {
		outcome = eval(operandIsTrue(e, "left", "leftTrue"), operandIsTrue(e, "right", "rightTrue"))
	} else {
		outcome = compareValues(e, op)
	}

	// float64 0/1 is the engine's convention for a bool (see execConstant).
	if outcome {
		e.SetOutput("result", float64(1))
		return ExecResult{Port: "onTrue"}
	}
	e.SetOutput("result", float64(0))
	return ExecResult{Port: "onFalse"}
}

// compareValues answers one comparison of the node's "left" and "right" under
// op (eq, ne, gt, lt, contains).
func compareValues(e *ExecContext, op string) bool {
	left := e.GetString("left")
	right := e.GetString("right")

	// A wired boolean arrives as float64 1 or 0, so == true would compare 1 with
	// "true" as text and never match. When one side is the text true or false,
	// equality reads both as booleans.
	if op == "eq" || op == "ne" {
		if equal, decided := boolEquality(e); decided {
			return equal == (op == "eq")
		}
	}

	// Two numeric operands compare as numbers. Comparing the rendered strings
	// instead made "9" > "10" true, so every threshold rule branched wrong the
	// moment the two sides differed in digit count. A wired operand made it
	// worse than a typo would: the overlay in runNode puts the float64 itself
	// into Config, and %v renders a million as "1e+06", which sorts below every
	// plain digit string.
	//
	// Anything that is not a pair of numbers keeps comparing as text, so names,
	// MOTDs and version strings behave as they did.
	lf, lok := e.GetNumber("left")
	rf, rok := e.GetNumber("right")

	// One ordering drives every operator, so the numeric and text paths cannot
	// drift apart the way four parallel if/else arms would.
	var cmp int
	switch {
	case lok && rok:
		if lf < rf {
			cmp = -1
		} else if lf > rf {
			cmp = 1
		}
	default:
		cmp = strings.Compare(left, right)
	}

	var result bool
	switch op {
	case "ne":
		result = cmp != 0
	case "gt":
		result = cmp > 0
	case "lt":
		result = cmp < 0
	case "contains":
		// Text-only by definition: a substring test over numbers is not one.
		result = strings.Contains(left, right)
	default:
		// "eq", and any operator the UI has not taught us about yet.
		result = cmp == 0
	}

	return result
}

func must(err error) {
	if err != nil {
		// aislop-ignore-next-line ai-slop/go-library-panic -- registerBuiltins runs at construction with static block definitions; a failure is a programming error, not a runtime condition
		panic(err)
	}
}

// ── Data / attribute blocks ────────────────────────────────────────────────────

func registerDataBuiltins(r *BlockRegistry) {
	must(r.RegisterBlock(models.BlockDef{
		ID: "data.serverAttribute", Category: "data", Label: "Read Attribute",
		Description: "Reads a live server attribute or a custom in-flow attribute defined upstream.",
		DataOutputs: []models.DataPort{{ID: "value", Label: "Value", Type: "auto"}},
		ConfigSchema: []models.ConfigField{
			{Key: "attribute", Label: "Attribute", Type: "attribute", Default: "tps", Required: true,
				Options: []models.FieldOption{
					// Read-only
					{Label: "tps", Value: "tps"},
					{Label: "players.count", Value: "players.count"},
					{Label: "ram.used (MB)", Value: "ram.used"},
					{Label: "ram.left (MB)", Value: "ram.left"},
					{Label: "server.status", Value: "server.status"},
					// Read & Write
					{Label: "players.max", Value: "players.max"},
					{Label: "ram.total (MB)", Value: "ram.total"},
					{Label: "server.whitelist", Value: "server.whitelist"},
					{Label: "server.port", Value: "server.port"},
					{Label: "server.gamemode", Value: "server.gamemode"},
					{Label: "server.motd", Value: "server.motd"},
					{Label: "server.world", Value: "server.world"},
				}},
			{Key: "type", Label: "Data type", Type: "select", Default: "auto",
				Options: []models.FieldOption{
					{Label: "Auto", Value: "auto"},
					{Label: "String", Value: "string"},
					{Label: "Number", Value: "number"},
					{Label: "Boolean", Value: "bool"},
				}},
		},
		Source: "native",
	}, execServerAttribute))

	must(r.RegisterBlock(models.BlockDef{
		ID: "data.constant", Category: "data", Label: "Constant",
		Description: "Outputs a fixed typed value.",
		DataOutputs: []models.DataPort{{ID: "value", Label: "Value", Type: "auto"}},
		ConfigSchema: []models.ConfigField{
			{Key: "type", Label: "Type", Type: "select", Default: "String",
				Options: []models.FieldOption{
					{Label: "String", Value: "String"},
					{Label: "Float", Value: "Float"},
					{Label: "Integer", Value: "Integer"},
					{Label: "Boolean", Value: "Boolean"},
				}},
			{Key: "value", Label: "Value", Type: "string", Required: true},
		},
		Source: "native",
	}, execConstant))

	must(r.RegisterBlock(models.BlockDef{
		ID: "data.randomNumber", Category: "data", Label: "Random Number",
		Description: "Outputs a random number between min and max.",
		DataInputs: []models.DataPort{
			{ID: "min", Label: "Min", Type: "number"},
			{ID: "max", Label: "Max", Type: "number"},
		},
		DataOutputs: []models.DataPort{{ID: "value", Label: "Value", Type: "number"}},
		ConfigSchema: []models.ConfigField{
			{Key: "min", Label: "Min", Type: "number", Default: 1},
			{Key: "max", Label: "Max", Type: "number", Default: 100},
		},
		Source: "native",
	}, execRandomNumber))

	must(r.RegisterBlock(models.BlockDef{
		ID: "data.mathOp", Category: "data", Label: "Math",
		Description: "Performs arithmetic on two values.",
		DataInputs: []models.DataPort{
			{ID: "a", Label: "A", Type: "number"},
			{ID: "b", Label: "B", Type: "number"},
		},
		DataOutputs: []models.DataPort{{ID: "result", Label: "Result", Type: "number"}},
		ConfigSchema: []models.ConfigField{
			{Key: "a", Label: "A", Type: "number", Default: 0},
			{Key: "op", Label: "Operator", Type: "select", Default: "add",
				Options: []models.FieldOption{
					{Label: "+ add", Value: "add"}, {Label: "- subtract", Value: "sub"},
					{Label: "× multiply", Value: "mul"}, {Label: "÷ divide", Value: "div"},
					{Label: "% mod", Value: "mod"}, {Label: "Δ difference", Value: "diff"},
				}},
			{Key: "b", Label: "B", Type: "number", Default: 0},
		},
		Source: "native",
	}, execMathOp))
}

// ── Data executors ────────────────────────────────────────────────────────────

func execServerAttribute(e *ExecContext) ExecResult {
	attr := strings.TrimPrefix(e.GetString("attribute"), "@")
	if e.Attrs == nil {
		return ExecResult{Port: "onFailed", Err: fmt.Errorf("no attribute scope")}
	}
	val, err := e.Attrs.Resolve(attr)
	if err != nil {
		return ExecResult{Port: "onFailed", Err: err}
	}
	if typeErr := checkAttrType(val, e.GetString("type")); typeErr != nil {
		return ExecResult{Port: "onFailed", Err: fmt.Errorf("@%s: %w", attr, typeErr)}
	}
	e.SetOutput("value", val)
	return ExecResult{Port: "onComplete"}
}

func attrToPropertyKey(attr string) string {
	switch attr {
	case "server.whitelist":
		return "white-list"
	case "server.port":
		return "server-port"
	case "server.gamemode":
		return "gamemode"
	case "server.motd":
		return "motd"
	case "server.world":
		return "level-name"
	}
	return attr
}

func execConstant(e *ExecContext) ExecResult {
	// Wired input overrides config value.
	raw := e.GetString("value")
	typ := e.GetString("type")

	switch typ {
	case "Float":
		f, err := strconv.ParseFloat(raw, 64)
		if err != nil {
			return ExecResult{Port: "onFailed", Err: fmt.Errorf("cannot parse %q as float: %w", raw, err)}
		}
		e.SetOutput("value", f)
	case "Integer":
		n, err := strconv.ParseInt(raw, 10, 64)
		if err != nil {
			return ExecResult{Port: "onFailed", Err: fmt.Errorf("cannot parse %q as integer: %w", raw, err)}
		}
		e.SetOutput("value", float64(n))
	case "Boolean":
		v := raw == "true" || raw == "1"
		boolVal := float64(0)
		if v {
			boolVal = 1
		}
		e.SetOutput("value", boolVal)
	default: // String
		e.SetOutput("value", raw)
	}
	return ExecResult{Port: "onComplete"}
}

func execRandomNumber(e *ExecContext) ExecResult {
	min := e.GetFloat("min", 1)
	max := e.GetFloat("max", 100)
	if max < min {
		max = min
	}
	e.SetOutput("value", min+rand.Float64()*(max-min))
	return ExecResult{Port: "onComplete"}
}

func execMathOp(e *ExecContext) ExecResult {
	a := e.GetFloat("a", 0)
	b := e.GetFloat("b", 0)
	var result float64
	switch e.GetString("op") {
	case "add":
		result = a + b
	case "sub":
		result = a - b
	case "mul":
		result = a * b
	case "div":
		if b == 0 {
			return ExecResult{Port: "onFailed", Err: fmt.Errorf("division by zero")}
		}
		result = a / b
	case "mod":
		// The operands are truncated to integers, so a B between -1 and 1 is a
		// zero divisor too, and Go panics on an integer division by zero.
		if int(b) == 0 {
			return ExecResult{Port: "onFailed", Err: fmt.Errorf("modulo by zero")}
		}
		result = float64(int(a) % int(b))
	case "diff":
		result = a - b
		if result < 0 {
			result = -result
		}
	default:
		result = a + b
	}
	e.SetOutput("result", result)
	return ExecResult{Port: "onComplete"}
}
