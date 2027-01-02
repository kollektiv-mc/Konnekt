/* The little that the demo lets you change.
 *
 * Four groups, and only four: the servers' lifecycle, players and their
 * access, scheduler graphs and app settings. Layout and tile writes are
 * accepted but not stored, because the app keeps its own copy in the Zustand
 * store and only reads ours once at boot — persisting them would change nothing
 * a visitor can see within a session, and across sessions the demo deliberately
 * resets.
 *
 * Nothing here touches localStorage. A demo that remembers is a demo where the
 * second visitor sees the first visitor's mess; resetting on reload is the
 * feature, not a shortcut.
 */

import * as events from "./events.js";
import { GRAPHS } from "./fixtures/scheduler.js";
import {
  SERVER_ID,
  SERVER_STATUS,
  STARTED_AT,
  SURVIVAL_ID,
  SURVIVAL_STATUS,
  PLAYERS,
  PLAYER_ACCESS,
  configFor,
  bootLines,
  STOP_LINES,
} from "./fixtures/server.js";

// ── Servers ─────────────────────────────────────────────────────────────
/* Start and Stop succeed, and they are the only two lifecycle calls that do.
   Restart and force stop keep refusing: the point is to show a server coming
   up, its boot log streaming into the console and its status moving through
   starting and running, and one round trip of that is the whole demonstration.

   What a start emits is what backend/services/server.go emits, in the same
   order — server:state on every transition, log:line for each line the
   process would print, server:started once the ready line has gone by — so
   every tile reacts exactly as it would to a real boot, and nothing in the
   app knows it was a fixture. The pacing is the one liberty: a real boot's
   lines arrive in bursts, and these arrive evenly so they can be watched. */
const servers = new Map([
  [
    SERVER_ID,
    {
      status: structuredClone(SERVER_STATUS),
      startedAt: STARTED_AT,
      lastStop: { expected: true, exitCode: 0 },
    },
  ],
  [
    SURVIVAL_ID,
    {
      status: structuredClone(SURVIVAL_STATUS),
      startedAt: 0,
      lastStop: { expected: true, exitCode: 0 },
    },
  ],
]);

let activeServerId = SERVER_ID;

export const activeServer = () => activeServerId;

export function setActiveServer(id) {
  if (servers.has(id)) activeServerId = id;
}

const rec = (id) => servers.get(id) ?? servers.get(SERVER_ID);

/* uptimeSince in server.go, to the letter, so the Overview reads the same. */
function uptime(r) {
  if (!r.status.running) return "0s";
  const total = Math.round((Date.now() - r.startedAt) / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor(total / 60) % 60;
  const sec = total % 60;
  if (h > 0) return `${h}h ${m}m ${sec}s`;
  if (m > 0) return `${m}m ${sec}s`;
  return `${sec}s`;
}

export const status = (id) => ({ ...rec(id).status, uptime: uptime(rec(id)) });
export const running = (id) => rec(id).status.running;
export const lastStop = (id) => rec(id).lastStop;

const BOOT_LINE_MS = 190; // twenty-one lines in about four seconds
const STOP_LINE_MS = 240;

/* Each server's scrollback, what GetConsoleHistory answers: the app loads it
   at boot and on every switch of the server tab, as it does from the ring
   buffer each server instance keeps in server.go (#232). */
const scrollback = new Map([
  [SERVER_ID, []],
  [SURVIVAL_ID, []],
]);

export const consoleHistory = (id) => scrollback.get(id) ?? [];

/** The fixture's history, before the app first asks for it. */
export function seedConsole(id, lines) {
  scrollback.get(id)?.push(...lines);
}

function line(id, text, extra) {
  const entry = {
    timestamp: new Date().toISOString(),
    line: text,
    ...extra,
  };
  scrollback.get(id)?.push(entry);
  events.EventsEmit("log:line", { ...entry, serverID: id });
}

/* Konnekt's own narration, the boxed lines the console draws around a
   lifecycle event. */
function narrate(id, text, outcome) {
  line(id, text, { source: "manager", outcome });
}

function pushStatus(id) {
  events.EventsEmit("server:status", { ...status(id), serverID: id });
}

function transition(id, state, patch) {
  const r = rec(id);
  r.status = { ...r.status, state, ...patch };
  events.EventsEmit("server:state", {
    state,
    timedOut: false,
    serverID: id,
  });
  pushStatus(id);
}

/* Runs [gapMs, fn] steps one after another, each gap measured from the step
   before it. Timers rather than an async loop so the caller's promise can
   resolve at once, the way the Go side returns as soon as the process is
   spawned rather than when it is ready. */
function play(steps) {
  let at = 0;
  for (const [gap, fn] of steps) {
    at += gap;
    window.setTimeout(fn, at);
  }
}

export function startServer(id) {
  const r = rec(id);
  const { name, mcVersion } = configFor(id);
  if (r.status.running) throw new Error(`${name} is already running`);
  if (r.status.state !== "offline")
    throw new Error(`${name} is still ${r.status.state}`);

  transition(id, "starting", {
    running: false,
    players: 0,
    tps: 0,
    ramUsed: 0,
  });
  narrate(id, `Starting ${name} (${mcVersion})`, "progress");
  const lines = bootLines(id);
  play([
    ...lines.map((text, i) => [
      i === 0 ? 450 : BOOT_LINE_MS,
      () => line(id, text),
    ]),
    [
      250,
      () => {
        r.startedAt = Date.now();
        transition(id, "running", {
          running: true,
          players: id === SERVER_ID ? SERVER_STATUS.players : 0,
          tps: 20,
          ramUsed: Math.round(r.status.ramTotal * 0.31),
        });
        narrate(id, `${name} is running`, "ok");
        events.EventsEmit("server:started", { serverID: id });
      },
    ],
  ]);
}

export function stopServer(id) {
  const r = rec(id);
  const { name } = configFor(id);
  if (!r.status.running) throw new Error(`${name} is not running`);

  transition(id, "stopping", {});
  narrate(id, `Stopping ${name}`, "progress");
  play([
    ...STOP_LINES.map((text, i) => [
      i === 0 ? 350 : STOP_LINE_MS,
      () => line(id, text),
    ]),
    [
      300,
      () => {
        r.lastStop = { expected: true, exitCode: 0 };
        transition(id, "offline", {
          running: false,
          players: 0,
          tps: 0,
          ramUsed: 0,
        });
        narrate(id, `${name} stopped`, "ok");
        events.EventsEmit("server:stopped", { ...r.lastStop, serverID: id });
      },
    ],
  ]);
}

// ── Players ─────────────────────────────────────────────────────────────
/* The roster is the fixture's until somebody leaves, arrives or is changed.
   Arriving is the server's side of it, so that is reachable only through the
   scene hook index.js exposes for the website's clips, and both do what
   server.go does when it sees a login line: fix the roster, then emit the event
   the tiles refresh on. A stopped server has nobody online whatever the roster
   says. */
let roster = structuredClone(PLAYERS);
let access = structuredClone(PLAYER_ACCESS);

export const players = (id) =>
  id !== SERVER_ID
    ? []
    : running(id)
      ? roster
      : roster.map((p) => ({
          ...p,
          online: false,
          sessions: p.sessions.map((s) => ({
            ...s,
            left: s.left || p.lastOnline,
          })),
        }));

function setOnline(name, online) {
  const p = roster.find((x) => x.name === name);
  if (!p || p.online === online) return;
  p.online = online;
  p.lastOnline = Date.now();
  if (online) p.sessions.unshift({ joined: p.lastOnline, left: 0 });
  else p.sessions[0].left = p.lastOnline;
  const r = rec(SERVER_ID);
  r.status = {
    ...r.status,
    players: roster.filter((x) => x.online).length,
  };
  events.EventsEmit(online ? "player:joined" : "player:left", {
    name,
    serverID: SERVER_ID,
  });
  pushStatus(SERVER_ID);
}

export const playerJoined = (name) => setOnline(name, true);
export const playerLeft = (name) => setOnline(name, false);

/** One player's flags, as the server's lists would read after the command. */
export function setPlayer(name, patch) {
  let p = roster.find((x) => x.name.toLowerCase() === name.toLowerCase());
  if (!p) {
    // Somebody who never joined: every flag of a known player, off.
    p = { ...roster[0], name, uuid: "", online: false, ip: "", lastOnline: 0 };
    p.opLevel = 0;
    p.whitelisted = p.banned = false;
    p.role = "member";
    p.roleName = roleName(p.role);
    p.sessions = [];
    roster.push(p);
  }
  Object.assign(p, patch);
  if (p.banned) playerLeft(p.name);
}

export const roleName = (id) => access.roles.find((r) => r.id === id)?.name;
export const playerAccess = (id) =>
  id === SERVER_ID ? access : { whitelistOn: false, ipBans: [], roles: [] };
export function setAccess(patch) {
  access = { ...access, ...patch };
}

/* stats.go pushes server:status every ten seconds whether or not the server
   is up. This is that tick, and it is what keeps the uptime counting after a
   start rather than reading "0s" until something else happens. */
export function startStatusTicker() {
  window.setInterval(() => [...servers.keys()].forEach(pushStatus), 10_000);
}

// ── Scheduler graphs ────────────────────────────────────────────────────
let graphList = structuredClone(GRAPHS);

export const graphs = () => graphList;

export function saveGraph(graph) {
  const now = Date.now();
  const i = graphList.findIndex((g) => g.id === graph.id);
  // The Go side returns the authoritative graph, and the store replaces its
  // optimistic copy with whatever comes back — so the ids and timestamps this
  // assigns are what the editor ends up holding.
  const saved = {
    ...graph,
    id: graph.id || `graph-${now.toString(36)}`,
    createdAt: i === -1 ? now : graphList[i].createdAt,
    updatedAt: now,
  };
  if (i === -1) graphList.push(saved);
  else graphList[i] = saved;
  return saved;
}

export function deleteGraph(id) {
  graphList = graphList.filter((g) => g.id !== id);
}

export function setGraphEnabled(id, enabled) {
  const g = graphList.find((x) => x.id === id);
  if (g) {
    g.enabled = enabled;
    g.updatedAt = Date.now();
  }
}

// ── Settings ────────────────────────────────────────────────────────────
/* Settings are stored so the skin picker works: changing the accent repaints
   the whole dashboard through applySkin(), which is worth being able to try. */
let appSettings = {
  theme: "dark",
  skinId: "default",
  accentColor: "#4ade80",
  successColor: "#22c55e",
  warningColor: "#f59e0b",
  dangerColor: "#f87171",
  backgroundStyle: "solid",
  autoStartActiveServer: false,
  confirmBeforeStop: true,
  stopGraceSeconds: 60,
};

export const settings = () => appSettings;

export function saveSettings(next) {
  appSettings = { ...appSettings, ...next };
  return appSettings;
}
