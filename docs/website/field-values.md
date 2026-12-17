---
title: Values in fields
kind: reference
lead: A block's text fields can read live server values, work out sums and use what the trigger passed on.
shelf: scheduler
order: 2
summary: Attributes, sums and trigger values.
facts:
  Topics: Scheduler
related:
  - /docs/graphs.html
  - /docs/blocks/data-serverAttribute.html
  - /docs/blocks/data-writeAttribute.html
  - /docs/rush-hour-lock.html
---

## Where they work {#where}

- Every text field of a block that runs, such as **Command**, **Message**, **URL**, **Request body**, **A** and **B**.
- The values fill in each time the block runs.
- Trigger fields, such as **Cron expression** or **Cooldown (seconds)**, take only plain values.
- A value wired into a field arrives as it is, with nothing filled in.

## Attributes {#attributes}

- `@` and an attribute name puts in the attribute's current value.
- A field that holds only `@name` passes the value on as a number when it is one, so **Condition** compares it as a number.
- Inside other text, the value becomes text.
- An `@` name that is not an attribute stays as typed.
  Target selectors such as `@a` and `@e[type=item]` reach the server unchanged.

| Write | Gets, for example |
| --- | --- |
| `say TPS is @tps` | `say TPS is 20` |
| `@players.count` | `3` |
| `say @players.count of @players.max online` | `say 3 of 20 online` |
| `@server.motd` | `A Minecraft Server` |
| `give @a bread 1` | `give @a bread 1` |

| Attribute | Value |
| --- | --- |
| `tps` | Ticks per second, `-1` while unknown |
| `players.count` | Players online |
| `players.max` | The player limit |
| `ram.used`, `ram.left`, `ram.total` | Memory in MB |
| `server.status` | `1` when running, `0` when stopped |
| `server.whitelist` | `true` or `false` |
| `server.port` | The port |
| `server.gamemode` | `survival`, `creative`, `adventure` or `spectator` |
| `server.motd` | The MOTD |
| `server.world` | The world folder's name |

> [!NOTE]
> The `server.` values come from `server.properties`, so they show what the next start uses.

```flow
Cron Schedule: 0 * * * *
[onComplete]
* Command: say @players.count of @players.max online
```

## Sums {#sums}

- `@{` and `}` around a sum put in its result.
- A sum can hold numbers, `@` names, text in quotes and brackets.
- It uses `+`, `-`, `*`, `/` and `%`.
- `+` joins the two sides when either is text that is not a number.
- `%` is the remainder after dividing whole numbers.
  It drops the decimals first, so `7.9 % 3` is `1`.
- A sum that fails puts in nothing.
  It fails on a division by zero, on an unknown `@` name, or on text with `-`, `*`, `/` or `%`.
- A sum cannot contain `}`.

| Write | Gets, for example |
| --- | --- |
| `@{ @players.max - @players.count }` | `17` |
| `@{ @ram.used * 100 / @ram.total }` | `62.5` |
| `@{ (@players.count + 1) * 2 }` | `8` |
| `@{ "Online: " + @players.count }` | `Online: 3` |
| `@{ 7 / 2 }` | `3.5` |
| `@{ 1 / 0 }` | nothing |

```flow
Player: Joined
[onComplete]
* Condition: @{ @players.max - @players.count } < 3
```

## Trigger values {#trigger}

- `{{trigger.` and an output name and `}}` puts in what the trigger that started the run passed on.
- A field that holds only that value passes it on unchanged.
- An output the trigger did not set puts in nothing.
  **run** sets none, so a graph tested with **run** sees empty trigger values.

| Trigger | Write |
| --- | --- |
| **Player** | `{{trigger.playerName}}`, `{{trigger.playerIP}}` |
| **Backup** | `{{trigger.filename}}` |
| **TPS Below Threshold** | `{{trigger.tps}}` |

```flow
Player: Joined
[onComplete]
* Command: give {{trigger.playerName}} bread 16
```

## Your own names {#own-names}

- **Write Attribute** with a name that is not an attribute keeps a value under that name.
- Blocks later in the same run read it as `@` and the name, in plain fields and in sums.
- The name is gone when the run ends.
- The value is read again each time the name is used, so an `@players.count` inside it is always current.
- In the table, **Write Attribute** names the value `who` and a later **Command** sends `say Hi @who`.

| Value | Sends |
| --- | --- |
| `Snadrochka` | `say Hi Snadrochka` |
| `@server.motd` | `say Hi A Minecraft Server` |
| `@{ "player " + @players.count }` | `say Hi player 3` |

> [!WARNING]
> In the value of a name of your own, text mixed with an `@` name, such as `Hi @server.motd`, reads as nothing, and `{{trigger.…}}` stays as typed.
> Write the text as a sum instead: `@{ "Hi " + @server.motd }`.

> [!NOTE]
> To keep a trigger value under a name, leave **Value** empty and wire the trigger's output into it.

```flow
Player: Joined
[onComplete]
* Write Attribute: who
<- Player: Player name
[onComplete]
Command: say Welcome, @who
```
