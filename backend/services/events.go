package services

const (
	EventLogLine       = "log:line"
	EventServerStarted = "server:started"
	EventServerStopped = "server:stopped"
	EventEulaRequired  = "server:eula-required"

	// EventServerStatus pushes the full models.ServerStatus on every stats tick,
	// running or not. Payload matches GetServerStatus() exactly, so one frontend
	// setter serves both the initial fetch and the push. Replaces the stats
	// tile's 10s GetServerStatus poll.
	//
	// Deliberately separate from stats:snapshot rather than folded into it:
	// StatsSnapshot carries no Running/Uptime/MaxPlayers, and its emit is gated
	// on the server actually running, so it can never report a stop. Ungating
	// that emit instead would have filled the 1h history with offline zeroes and
	// fired scheduler_triggers.go's stats:snapshot subscriber against a stopped
	// server.
	EventServerStatus = "server:status"

	// EventServerState announces a lifecycle transition (#108). Payload is
	// models.ServerStateChange; emitted by setStateLocked only on an actual
	// change, so subscribers never see duplicate transitions. Readable getter
	// twin: GetServerStatus().State.
	EventServerState = "server:state"

	// EventAutosaveStuck says a save-on after a backup or a world duplication
	// did not reach the server, so autosave is off and stays off until the
	// server restarts (#309). Payload {serverID, error}. Its own event rather
	// than backup:failed: the backup itself may well have succeeded, and the
	// thing the user has to act on is the server, not the archive.
	EventAutosaveStuck = "server:autosave-stuck"

	EventStatsSnapshot    = "stats:snapshot"
	EventPlayerJoined     = "player:joined"
	EventPlayerLeft       = "player:left"
	EventBackupStarted    = "backup:started"
	EventBackupProgress   = "backup:progress"
	EventBackupCompleted  = "backup:completed"
	EventBackupFailed     = "backup:failed"
	EventRestoreCompleted = "backup:restore-completed"
	EventRestoreFailed    = "backup:restore-failed"

	// Scheduler lifecycle — emitted through EventBus so the frontend and future
	// remote WebSocket clients can observe graph execution in real time.
	EventScheduleRunStarted   = "schedule:run-started"
	EventScheduleNodeStarted  = "schedule:node-started"
	EventScheduleNodeFinished = "schedule:node-finished"
	EventScheduleRunFinished  = "schedule:run-finished"
	EventScheduleNotify       = "schedule:notify"

	// EventScheduleNextRuns pushes graphID → next fire time (Unix ms). Unlike
	// the other schedule:* events its payload is a bare map[string]int64 rather
	// than a map[string]interface{} object, so it matches GetScheduleNextRuns()
	// exactly and one frontend setter serves both the initial fetch and the
	// push. Replaces the frontend's former 30s next-run poll.
	EventScheduleNextRuns = "schedule:next-runs"

	// Mod / plugin install lifecycle.
	EventModInstallStarted  = "mod:install-started"  // {serverID, fileName}
	EventModInstallProgress = "mod:install-progress" // {serverID, fileName, percent}
	EventModInstalled       = "mod:installed"        // {serverID, fileName}
	EventModInstallFailed   = "mod:install-failed"   // {serverID, fileName, error}
	EventModChanged         = "mod:changed"          // {serverID} — list changed (enable/disable/uninstall)
	EventModSyncChanged     = "mod:sync-changed"     // {serverID} — pack source or sync history changed (#454)
	// EventModSourcesChanged says a content source was switched on or off:
	// today, a CurseForge API key saved or removed. No payload.
	EventModSourcesChanged = "mod:sources-changed"

	// Forge/NeoForge server-installer lifecycle. The installer reports no
	// percentage, only log lines, so install:log is the progress signal.
	EventInstallStarted  = "install:started"  // {targetDir}
	EventInstallLog      = "install:log"      // {line}
	EventInstallFinished = "install:finished" // {targetDir, mcVersion, loader, loaderVersion}
	EventInstallFailed   = "install:failed"   // {error}

	// In-place mod loader update lifecycle. The installer's own output travels
	// on install:log, which the update dialog and the first-install modal both
	// render — but deliberately NOT on install:started/finished/failed, whose
	// subscribers read them as "a new server was installed". See
	// InstallerService.runInstaller.
	EventLoaderUpdateStarted  = "loader:update-started"  // {serverID, from, to}
	EventLoaderUpdateFinished = "loader:update-finished" // {serverID, version}
	EventLoaderUpdateFailed   = "loader:update-failed"   // {serverID, error, rolledBack}

	// EventCommandsChanged says the Commands tile's button list was changed by
	// something other than the user editing it here — today only a linked command
	// being updated in Kommands. Payload is {source}. The frontend re-reads rather
	// than applying a payload, because the merge has already happened on disk and
	// two code paths computing the same result is how they drift.
	EventCommandsChanged = "commands:changed"

	// Self-update lifecycle.
	EventUpdateProgress = "update:progress" // {percent}

	// EventRemoteChanged tells the desktop that something about Remote Access
	// changed: the listener started or stopped, a device is waiting or was
	// answered, a session began or ended, an admin call wants approval. No
	// payload: GetRemoteAccessState is the getter twin, and holds what a
	// prompt needs. It is in the "remote:" namespace, which the mirror never
	// sends to a browser (remote.go), so a phone cannot watch the desktop's
	// prompts.
	EventRemoteChanged = "remote:changed"

	// EventRemoteStepUp tells the desktop that an admin call ran on a
	// browser's password and authenticator code, or that step-up switched
	// itself off after repeated failures (#531). The owner was by definition
	// not at the desktop to see it. Payload models.RemoteStepUpEvent. In the
	// "remote:" namespace, so it never reaches a browser.
	EventRemoteStepUp = "remote:stepup"
)
