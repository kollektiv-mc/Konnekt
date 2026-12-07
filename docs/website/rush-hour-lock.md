---
title: Lock the server when it is nearly full
kind: guide
lead: Turn the whitelist on when fewer than 3 slots are free, and off again once the rush is over.
shelf: tutorials
order: 9
summary: A whitelist that follows the player count.
facts:
  Duration: ~10 min
  Requirements: A running server · A Discord webhook · An open Konnekt
  Topics: Scheduler · Players · Server properties
related:
  - /docs/blocks/trigger-player.html
  - /docs/blocks/data-writeAttribute.html
  - /docs/blocks/control-condition.html
  - /docs/graphs.html
---

## Before you start

- [ ] Regular players on the whitelist
      Add each one with `whitelist add <name>` in the console.
      They can still join while the server is locked.
- [ ] `enforce-whitelist` left at `false`
      With `true`, turning the whitelist on kicks every player online who is not on it.
- [ ] A Discord webhook URL
      In the Discord server's settings, under **Integrations**, create a webhook for the channel and copy its URL.
- [ ] Konnekt left open
      Graphs run only while Konnekt is open.
- [ ] The scheduler editor
      Maximize the Scheduler tile to open it.

## What you build {#what-you-build}

Two graphs.
The first locks the server when a join leaves fewer than 3 free slots.
The second unlocks it when a leave makes more than 5 free.

```flow
Player: Joined
[onComplete]
Condition: @{ @players.max - @players.count } < 3
[onTrue]
Condition: @server.whitelist == false
[onTrue]
Write Attribute: server.whitelist = true
[onComplete]
Command: say The server is nearly full. Only whitelisted players can join now.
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
> With the default `300`, joins in the 5 minutes after one are not checked.

```flow
* Player: Joined
```

## Count the free slots {#free-slots}

1. Add [Condition](/docs/blocks/control-condition.html).
2. Set **A** to `@{ @players.max - @players.count }`.
3. Set **Operator** to `<` and **B** to `3`.
4. Drag from **onComplete** on **Player** to **trigger** on **Condition**.

> [!NOTE]
> `@players.max` and `@players.count` read the server's slots and the players online when the block runs.
> `@{ }` works out the sum, so **A** is the number of free slots.
> The other values a field can read are on [How a graph runs](/docs/graphs.html#values-in-fields).

```flow
Player: Joined
[onComplete]
* Condition: @{ @players.max - @players.count } < 3
```

## Skip it when already locked {#already-locked}

1. Add a second **Condition**.
2. Set **A** to `@server.whitelist`.
3. Leave **Operator** at `==` and set **B** to `false`.
4. Drag from **onTrue** on the first **Condition** to **trigger** on the second.

> [!NOTE]
> Without this check, every join while the server is full would post to Discord again.

```flow
Condition: @{ @players.max - @players.count } < 3
[onTrue]
* Condition: @server.whitelist == false
```

## Lock and announce it {#lock}

1. Add [Write Attribute](/docs/blocks/data-writeAttribute.html).
2. Set **Attribute** to `server.whitelist` and **Value** to `true`.
3. Add [Command](/docs/blocks/action-command.html) and set **Command** to `say The server is nearly full. Only whitelisted players can join now.`
4. Add [HTTP Request](/docs/blocks/action-httpRequest.html) and paste the webhook URL into **URL**.
5. Set **Request body** to `{"content": "The server is nearly full and only takes whitelisted players for now."}`.
6. Drag from **onTrue** on the second **Condition** to **trigger** on **Write Attribute**.
7. Drag from **onComplete** on **Write Attribute** to **trigger** on **Command**.
8. Drag from **onComplete** on **Command** to **trigger** on **HTTP Request**.

> [!NOTE]
> **Write Attribute** saves the whitelist in `server.properties` and sends `whitelist on` to the server, so it locks at once.

```flow
Condition: @server.whitelist == false
[onTrue]
* Write Attribute: server.whitelist = true
[onComplete]
* Command: say The server is nearly full. Only whitelisted players can join now.
[onComplete]
* HTTP Request: POST to Discord
```

## Build the unlock graph {#unlock}

1. Select **Graph actions**, then **Save**.
2. Select **Graph actions**, then **Duplicate graph**.
3. Select **Graph actions**, then **Rename**, and name it `Unlock`.
4. Set **Type** on **Player** to **Left**.
5. Change the blocks as in the table.

| Block | Field | Value |
| --- | --- | --- |
| First **Condition** | **Operator** | `>` |
| First **Condition** | **B** | `5` |
| Second **Condition** | **B** | `true` |
| **Write Attribute** | **Value** | `false` |
| **Command** | **Command** | `say The server is open to everyone again.` |
| **HTTP Request** | **Request body** | `{"content": "The server is open to everyone again."}` |

> [!NOTE]
> The gap between 3 and 5 keeps one player joining and leaving from switching the whitelist on and off.

```flow
Player: Left
[onComplete]
* Condition: @{ @players.max - @players.count } > 5
[onTrue]
* Condition: @server.whitelist == true
[onTrue]
* Write Attribute: server.whitelist = false
[onComplete]
* Command: say The server is open to everyone again.
[onComplete]
* HTTP Request: POST to Discord
```

## Switch them on

1. Select **Graph actions**, then **Save**.
2. Select **[off]** so it reads **[on]**.
3. Open the first graph in the **Graph picker**.
4. Select **[off]** so it reads **[on]**.

> [!NOTE]
> **Duplicate graph** makes the copy switched off, so each graph needs its own switch.

## When it refuses

| What you see | Do |
| --- | --- |
| The server never locks | Check that **Cooldown (seconds)** on **Player** is `0`. |
| The server stays locked | Run `whitelist off` in the console, then check the unlock graph is on. |
| server.whitelist takes true, false, 1 or 0 | Set **Value** to `true` or `false`. |
| HTTP 401 or HTTP 404 | The webhook was deleted. Create a new one and paste its URL. |
