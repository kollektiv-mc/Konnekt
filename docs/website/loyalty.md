---
title: Reward regular players
kind: guide
lead: Count each player's visits, welcome first-timers, reward the fiftieth visit and turn away names with no Minecraft account.
shelf: tutorials
order: 10
summary: Visit counts, a welcome kit and an account check.
facts:
  Duration: ~15 min
  Requirements: A running server · RCON · A Discord webhook · An open Konnekt
  Topics: Scheduler · Players · RCON
related:
  - /docs/blocks/action-rcon.html
  - /docs/blocks/action-httpRequest.html
  - /docs/blocks/control-condition.html
  - /docs/graphs.html
---

## Before you start

- [ ] RCON switched on
      Set `enable-rcon` to `true` and `rcon.password` to a password in `server.properties`, then restart the server.
- [ ] A score for the visits
      Run `scoreboard objectives add visits dummy` in the console once.
      The scores live in the world, so they outlast restarts.
- [ ] A Discord webhook URL
      In the Discord server's settings, under **Integrations**, create a webhook for the channel and copy its URL.
- [ ] Konnekt left open
      Graphs run only while Konnekt is open.
- [ ] The scheduler editor
      Maximize the Scheduler tile to open it.

## What you build {#what-you-build}

One graph that adds a visit on every join, then reads the new count from the server's reply.
A first visit checks the name with Mojang and gives a welcome kit, and the fiftieth gives a reward.

```flow
Player: Joined
[onComplete]
RCON Command: scoreboard players add {{trigger.playerName}} visits 1
[onComplete]
Condition: Response contains (now 1)
[onTrue]
HTTP Request: GET Mojang profile
[onComplete]
Command: give {{trigger.playerName}} bread 16
[onComplete]
HTTP Request: POST to Discord
```

## Add the trigger

1. Open the editor and select **Open blocks**.
2. Under **trigger**, click [Player](/docs/blocks/trigger-player.html).
3. Leave **Type** at **Joined**.
4. Set **Cooldown (seconds)** to `0`.

> [!WARNING]
> The cooldown counts for every player together.
> With the default `300`, joins in the 5 minutes after one are not counted.

```flow
* Player: Joined
```

## Count the visit {#count}

1. Add [RCON Command](/docs/blocks/action-rcon.html).
2. Set **Command** to `scoreboard players add {{trigger.playerName}} visits 1`.
3. Drag from **onComplete** on **Player** to **trigger** on **RCON Command**.

> [!NOTE]
> `{{trigger.playerName}}` is the name of the player who joined.
> The server replies with the new count, such as `Added 1 to [visits] for Snadrochka (now 7)`.
> **RCON Command** passes that reply on as **Response**.

```flow
Player: Joined
[onComplete]
* RCON Command: scoreboard players add {{trigger.playerName}} visits 1
```

## Spot the first visit {#first-visit}

1. Add [Condition](/docs/blocks/control-condition.html).
2. Set **Operator** to **contains** and **B** to `(now 1)`.
3. Drag from **onComplete** on **RCON Command** to **trigger** on **Condition**.
4. Drag from **Response** on **RCON Command** to **A** on **Condition**.

> [!NOTE]
> The closing `)` keeps `(now 10)` and `(now 11)` from matching.

```flow
RCON Command: scoreboard players add {{trigger.playerName}} visits 1
[onComplete]
* Condition: Response contains (now 1)
```

## Check the account {#account}

1. Add [HTTP Request](/docs/blocks/action-httpRequest.html).
2. Set **Method** to **GET**.
3. Set **URL** to `https://api.mojang.com/users/profiles/minecraft/{{trigger.playerName}}`.
4. Clear **Request body**.
5. Drag from **onTrue** on **Condition** to **trigger** on **HTTP Request**.

> [!NOTE]
> Mojang answers `404` for a name no Minecraft account uses, which leaves by **onFailed**.
> The check matters only with `online-mode` set to `false`, where the server lets in any name.
> A name that belongs to a real account passes, whoever types it.

```flow
Condition: Response contains (now 1)
[onTrue]
* HTTP Request: GET Mojang profile
```

## Welcome the new player {#welcome}

1. Add [Command](/docs/blocks/action-command.html) and set **Command** to `give {{trigger.playerName}} bread 16`.
2. Add a second **HTTP Request** and paste the webhook URL into **URL**.
3. Set its **Request body** to `{"content": "{{trigger.playerName}} joined for the first time."}`.
4. Drag from **onComplete** on the Mojang **HTTP Request** to **trigger** on **Command**.
5. Drag from **onComplete** on **Command** to **trigger** on the Discord **HTTP Request**.

```flow
HTTP Request: GET Mojang profile
[onComplete]
* Command: give {{trigger.playerName}} bread 16
[onComplete]
* HTTP Request: POST to Discord
```

## Turn away unknown names {#unknown-names}

1. Add a **Condition**.
2. Leave **Operator** at `==` and set **B** to `404`.
3. Add a **Command** and set **Command** to `kick {{trigger.playerName}} Join with the name of a Minecraft account.`
4. Add a **Command** and set **Command** to `scoreboard players reset {{trigger.playerName}} visits`.
5. Add [Notify](/docs/blocks/action-notify.html) and set **Message** to `Account check failed for {{trigger.playerName}}`.
6. Drag from **onFailed** on the Mojang **HTTP Request** to **trigger** on **Condition**.
7. Drag from **HTTP status** on the Mojang **HTTP Request** to **A** on **Condition**.
8. Drag from **onTrue** to the `kick` **Command**, and from its **onComplete** to the `scoreboard` **Command**.
9. Drag from **onFalse** to **Notify**.

> [!NOTE]
> With its score reset, the name's next join counts as a first visit and is checked again.
> **onFalse** means Mojang did not answer, so the player stays and Konnekt tells you.
> A turned-away name marks the run failed, because the request answered `404`.

```flow
HTTP Request: GET Mojang profile
[onFailed]
* Condition: HTTP status == 404
-> [onTrue] * Command: kick, then reset visits
-> [onFalse] * Notify: Account check failed
```

## Reward the fiftieth visit {#fiftieth}

1. Add a **Condition**.
2. Set **Operator** to **contains** and **B** to `(now 50)`.
3. Add a **Command** and set **Command** to `give {{trigger.playerName}} diamond 5`.
4. Add a **Command** and set **Command** to `say {{trigger.playerName}} has visited 50 times!`
5. Drag from **onFalse** on the first-visit **Condition** to **trigger** on the new **Condition**.
6. Drag from **Response** on **RCON Command** to **A** on the new **Condition**.
7. Drag from **onTrue** on the new **Condition** to the `give` **Command**, and from its **onComplete** to the `say` **Command**.

```flow
Condition: Response contains (now 1)
[onFalse]
* Condition: Response contains (now 50)
[onTrue]
* Command: give {{trigger.playerName}} diamond 5
[onComplete]
* Command: say {{trigger.playerName}} has visited 50 times!
```

## Switch it on

1. Select **Graph actions**, then **Save**.
2. Select **[off]** so it reads **[on]**.
3. Join the server to test it.

> [!NOTE]
> **run** has no player name, so the server refuses the command and nothing else happens.
> A graph runs once at a time.
> A player who joins while it is still checking another player's name is not counted.

## When it refuses

| What you see | Do |
| --- | --- |
| RCON not enabled or not running | Switch RCON on in `server.properties`, then restart the server. |
| Nothing happens on a first join | Run `scoreboard objectives add visits dummy` in the console. |
| Every first visit is kicked | Check the URL ends in `{{trigger.playerName}}` with no space. |
| Account check failed | Mojang did not answer. The player stays, so check the name yourself. |
