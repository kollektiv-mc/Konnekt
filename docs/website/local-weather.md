---
title: Match the weather outside
kind: guide
lead: Make it rain in the game while it rains where the computer is.
shelf: tutorials
order: 8
summary: Real rain in the game, every 15 minutes.
facts:
  Duration: ~5 min
  Requirements: A running server · An open Konnekt
  Topics: Scheduler · HTTP
related:
  - /docs/blocks/action-httpRequest.html
  - /docs/blocks/control-condition.html
  - /docs/blocks/trigger-interval.html
  - /docs/graphs.html
---

## Before you start

- [ ] Konnekt left open
      Graphs run only while Konnekt is open.
- [ ] The scheduler editor
      Maximize the Scheduler tile to open it.

## What you build {#what-you-build}

Five blocks that ask a weather service every 15 minutes whether it is raining, and set the game's weather to match.

```flow
Interval: 15 minutes
[onComplete]
HTTP Request: GET wttr.in
[onComplete]
Condition: Response body == 0.0mm
-> [onTrue] Command: weather clear 1200s
-> [onFalse] Command: weather rain 1200s
```

## Add the trigger

1. Open the editor and select **Open blocks**.
2. Under **trigger**, click [Interval](/docs/blocks/trigger-interval.html).
3. Set **Interval (minutes)** to `15`.

```flow
* Interval: 15 minutes
```

## Ask for the rain {#ask}

1. Add [HTTP Request](/docs/blocks/action-httpRequest.html).
2. Set **Method** to **GET**.
3. Set **URL** to `https://wttr.in/?m&format=%p`.
4. Drag from **onComplete** on **Interval** to **trigger** on **HTTP Request**.

> [!NOTE]
> [wttr.in](https://wttr.in) is a free weather service.
> With no place in the URL, it answers for the place this computer's internet address belongs to.
> `format=%p` asks for the rain of the last hours alone, such as `0.0mm` or `1.2mm`.
> To pick a place, put it after the slash: `https://wttr.in/Graz?m&format=%p`.

```flow
Interval: 15 minutes
[onComplete]
* HTTP Request: GET wttr.in
```

## Check for rain {#check}

1. Add [Condition](/docs/blocks/control-condition.html).
2. Set **Operator** to `==` and **B** to `0.0mm`.
3. Drag from **onComplete** on **HTTP Request** to **trigger** on **Condition**.
4. Drag from **Response body** on **HTTP Request** to **A** on **Condition**.

> [!NOTE]
> **Condition** leaves by **onTrue** when no rain fell, and by **onFalse** when some did.

```flow
HTTP Request: GET wttr.in
[onComplete]
* Condition: Response body == 0.0mm
```

## Set the weather {#set}

1. Add two [Command](/docs/blocks/action-command.html) blocks.
2. Set the first **Command** to `weather clear 1200s`.
3. Set the second **Command** to `weather rain 1200s`.
4. Drag from **onTrue** on **Condition** to **trigger** on the first **Command**.
5. Drag from **onFalse** on **Condition** to **trigger** on the second **Command**.

> [!NOTE]
> `1200s` holds the weather for 20 minutes, which outlasts the 15 minutes to the next check.
> In cold biomes, rain falls as snow.

```flow
Condition: Response body == 0.0mm
-> [onTrue] * Command: weather clear 1200s
-> [onFalse] * Command: weather rain 1200s
```

## Switch it on

1. Select **Graph actions**, then **Save**.
2. Select **run** to test it.
3. Select **[off]** so it reads **[on]**.

> [!NOTE]
> The first check after switching on starts the timer, and the first run comes 15 minutes later.

## When it refuses

| What you see | Do |
| --- | --- |
| It always rains, or never does | Open `https://wttr.in/?m&format=%p` in a browser and check that it answers like `0.0mm`. |
| The weather is for the wrong place | A VPN moves the internet address. Put the place in the URL. |
| HTTP 500 or above | The weather service had a problem. The next check tries again. |
