---
title: Run an event weekend
kind: guide
lead: Switch the server to an event world every Friday evening, and back on Sunday night.
shelf: tutorials
order: 7
summary: Swap the world, mode and slots for a weekend.
facts:
  Duration: ~15 min
  Requirements: An event world · A Discord webhook · An open Konnekt
  Topics: Scheduler · Server properties
related:
  - /docs/blocks/data-writeAttribute.html
  - /docs/blocks/action-httpRequest.html
  - /docs/cron.html
  - /docs/graphs.html
---

## Before you start

- [ ] An event world in the server folder
      Copy the event world's folder into the server folder and name it `event_arena`.
- [ ] The normal values written down
      Note `level-name`, `gamemode`, `max-players` and `motd` from the server's `server.properties`.
      The Sunday graph writes them back.
- [ ] A Discord webhook URL
      In the Discord server's settings, under **Integrations**, create a webhook for the channel and copy its URL.
- [ ] Konnekt left open over the weekend
      Graphs run only while Konnekt is open.
- [ ] The scheduler editor
      Maximize the Scheduler tile to open it.

## What you build {#what-you-build}

Two graphs.
The first backs up the server on Friday at 18:00, writes the event values and restarts into the event world.
The second writes the normal values back on Sunday at 22:00.

```flow
Cron Schedule: 0 18 * * 5
[onComplete]
Command: say The event weekend starts in 1 minute.
[onComplete]
Delay: 60 s
[onComplete]
Create Backup: Full server
[onComplete]
Write Attribute: server.world = event_arena
[onComplete]
Write Attribute: server.gamemode = adventure
[onComplete]
Write Attribute: players.max = 40
[onComplete]
Write Attribute: server.motd = Event weekend until Sunday 22:00
[onComplete]
Command: Restart Server
[onComplete]
HTTP Request: POST to Discord
```

```timeline
Fri 18:00: say The event weekend starts in 1 minute
Fri 18:01: Backup, event values, restart
Sun 22:00: say The event weekend ends in 1 minute
Sun 22:01: Backup, normal values, restart
```

## Add the trigger

1. Open the editor and select **Open blocks**.
2. Under **trigger**, click [Cron Schedule](/docs/blocks/trigger-cron.html).
3. Set **Cron expression** to `0 18 * * 5`.

> [!NOTE]
> That fires at 18:00 every Friday by this computer's clock.
> The last number is the day of the week, and `5` is Friday.
> The other forms are on the [cron page](/docs/cron.html).

```flow
* Cron Schedule: 0 18 * * 5
```

## Warn the players

1. Add [Command](/docs/blocks/action-command.html).
2. Set **Command** to `say The event weekend starts in 1 minute.`
3. Add [Delay](/docs/blocks/action-delay.html) and set **Seconds** to `60`.
4. Drag from **onComplete** on **Cron Schedule** to **trigger** on **Command**.
5. Drag from **onComplete** on **Command** to **trigger** on **Delay**.

```flow
Cron Schedule: 0 18 * * 5
[onComplete]
* Command: say The event weekend starts in 1 minute.
[onComplete]
* Delay: 60 s
```

## Back up the normal world {#back-up}

1. Add [Create Backup](/docs/blocks/action-backup.html).
2. Leave **Target** at **Full server**.
3. Drag from **onComplete** on **Delay** to **trigger** on **Create Backup**.

> [!NOTE]
> The backup holds the server as it was before the switch.
> If the event goes wrong, restore it from the Backups tile.

```flow
Delay: 60 s
[onComplete]
* Create Backup: Full server
```

## Write the event values

1. Add four [Write Attribute](/docs/blocks/data-writeAttribute.html) blocks.
2. Set each one's **Attribute** and **Value** as in the table.
3. Drag from **onComplete** on **Create Backup** to **trigger** on the first **Write Attribute**.
4. Drag from **onComplete** on each **Write Attribute** to **trigger** on the next.

| Attribute | Value |
| --- | --- |
| `server.world` | `event_arena` |
| `server.gamemode` | `adventure` |
| `players.max` | `40` |
| `server.motd` | `Event weekend until Sunday 22:00` |

> [!WARNING]
> A running server reads `server.properties` only when it starts.
> The **Restart Server** block below is what puts the event values in place.

> [!NOTE]
> Each world keeps its own player data.
> Players arrive in the event world in adventure mode with empty inventories, and get their own back on Sunday.

```flow
Create Backup: Full server
[onComplete]
* Write Attribute: server.world = event_arena
[onComplete]
* Write Attribute: server.gamemode = adventure
[onComplete]
* Write Attribute: players.max = 40
[onComplete]
* Write Attribute: server.motd = Event weekend until Sunday 22:00
```

## Restart and announce it {#restart}

1. Add [Command](/docs/blocks/action-command.html) and set **Command** to **Restart Server**.
2. Add [HTTP Request](/docs/blocks/action-httpRequest.html).
3. Leave **Method** at **POST**.
4. Paste the webhook URL into **URL**.
5. Set **Request body** to `{"content": "The event weekend is live until Sunday 22:00."}`.
6. Drag from **onComplete** on the last **Write Attribute** to **trigger** on **Command**.
7. Drag from **onComplete** on **Command** to **trigger** on **HTTP Request**.

> [!WARNING]
> Anyone with the webhook URL can post to the channel.
> Keep it out of screenshots and shared graphs.

> [!NOTE]
> **Content-Type** stays at `application/json`, which is what Discord reads.

```flow
Write Attribute: server.motd = Event weekend until Sunday 22:00
[onComplete]
* Command: Restart Server
[onComplete]
* HTTP Request: POST to Discord
```

## Build the Sunday graph {#sunday}

1. Select **Graph actions**, then **Save**.
2. Select **Graph actions**, then **Duplicate graph**.
3. Select **Graph actions**, then **Rename**, and name it `Event end`.
4. Set **Cron expression** to `0 22 * * 0`.
5. Set the first **Command** to `say The event weekend ends in 1 minute.`
6. Set each **Write Attribute** to the normal value you wrote down.
7. Set **Request body** to `{"content": "The event weekend is over. See you next Friday."}`.

| Attribute | Value |
| --- | --- |
| `server.world` | Your `level-name`, such as `world` |
| `server.gamemode` | Your `gamemode`, such as `survival` |
| `players.max` | Your `max-players`, such as `20` |
| `server.motd` | Your `motd` |

> [!NOTE]
> `0` in the last place is Sunday.

```flow
Cron Schedule: 0 22 * * 0
[onComplete]
Command: say The event weekend ends in 1 minute.
[onComplete]
Delay: 60 s
[onComplete]
Create Backup: Full server
[onComplete]
* Write Attribute: server.world = world
[onComplete]
* Write Attribute: server.gamemode = survival
[onComplete]
* Write Attribute: players.max = 20
[onComplete]
* Write Attribute: server.motd = A Minecraft Server
[onComplete]
Command: Restart Server
[onComplete]
HTTP Request: POST to Discord
```

## Switch them on

1. Select **Graph actions**, then **Save**.
2. Select **[off]** so it reads **[on]**.
3. Open the first graph in the **Graph picker**.
4. Select **[off]** so it reads **[on]**.

> [!WARNING]
> **run** switches the world at once, with players online.

> [!NOTE]
> **Duplicate graph** makes the copy switched off, so each graph needs its own switch.

## When it refuses

| What you see | Do |
| --- | --- |
| The server starts a new, empty world | Rename the folder to match the `server.world` value exactly. |
| property value must be a single line | Remove the line breaks from **Value**. |
| HTTP 400 | Check that **Request body** is valid JSON with a `content` field. |
| HTTP 401 or HTTP 404 | The webhook was deleted. Create a new one and paste its URL. |
