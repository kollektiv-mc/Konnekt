---
title: Cron expressions
kind: reference
lead: The **Cron Schedule** block fires when the clock matches a five-field expression.
shelf: scheduler
order: 3
summary: The five fields, with examples.
facts:
  Topics: Scheduler
related:
  - /docs/blocks/trigger-cron.html
  - /docs/scheduler-editor.html
  - /docs/blocks/
---

## Fields {#fields}

| Field | Values |
| --- | --- |
| Minute | `0` to `59` |
| Hour | `0` to `23` |
| Day of month | `1` to `31` |
| Month | `1` to `12`, or `jan` to `dec` |
| Day of week | `0` to `7`, or `sun` to `sat`. Both `0` and `7` are Sunday. |

- Write the five fields in that order, separated by spaces.
- Names are three letters and can be upper or lower case.
- The block checks the clock at the start of each minute.
- It uses the time zone of this computer.
- A block fires at most once a minute, and only while its graph is on.

## Day of month and day of week {#days}

- When neither day field starts with `*`, a day that matches either one fires.
  `0 9 13 * 5` runs at 09:00 on every 13th and on every Friday.
- When one starts with `*`, the day must match both.
  `0 9 * * 5` runs only on Fridays.
  `0 9 */2 * 5` runs only on Fridays with an odd date.

## Syntax {#syntax}

| Form | Example | Means |
| --- | --- | --- |
| Any value | `*` | Every value of the field. |
| Value | `30` | Exactly that value. |
| Name | `mon` | The month or day of week with that name. |
| Range | `9-17` | Every value from the first to the second, both included. The first cannot be above the second. |
| List | `0,15,45` | Any listed value. An item can be a value, a range or a step. |
| Step | `*/10` | Every 10th value, from the field's first. Day of month `*/10` is the 1st, 11th, 21st and 31st. |
| Step on a range | `1-11/2` | Every 2nd value in the range: 1, 3, 5, 7, 9 and 11. |
| Step from a start | `5/15` | Every 15th value from 5 to the field's last: 5, 20, 35 and 50. |

## Macros {#macros}

A macro stands for a whole expression.

| Macro | Same as | Runs |
| --- | --- | --- |
| `@hourly` | `0 * * * *` | At the start of every hour. |
| `@daily` or `@midnight` | `0 0 * * *` | Every day at midnight. |
| `@weekly` | `0 0 * * 0` | At midnight on Sunday. |
| `@monthly` | `0 0 1 * *` | At midnight on the 1st of each month. |
| `@yearly` or `@annually` | `0 0 1 1 *` | At midnight on 1 January. |

## Examples {#examples}

| Expression | Runs |
| --- | --- |
| `* * * * *` | Every minute. |
| `*/5 * * * *` | Every 5 minutes, on the minutes 0, 5, 10 and so on. |
| `0 * * * *` | At the start of every hour. |
| `0,30 * * * *` | At the start and the middle of every hour. |
| `30 9 * * *` | Every day at 09:30. |
| `0 */6 * * *` | At 00:00, 06:00, 12:00 and 18:00. |
| `0 4 * * 1-5` | At 04:00 from Monday to Friday. |
| `0 4 * * mon-fri` | The same, with names. |
| `0 0 * * 0` | At midnight on Sunday. |
| `0 12 1 * *` | At 12:00 on the 1st of each month. |
| `15 3 1 jan *` | At 03:15 on 1 January. |
| `0 9 13 * 5` | At 09:00 on every 13th and on every Friday. |

```timeline
00:00: `0 */6 * * *` fires
06:00: fires
12:00: fires
18:00: fires
```

## Limits {#limits}

> [!WARNING]
> An expression Konnekt cannot read never fires.
> The editor shows a warning on its block that says why.

- An expression needs exactly five fields, or one macro.
- A value outside its field's range cannot be read.
- A range that wraps, such as `22-2`, cannot be read.
  Write it as a list: `22-23,0-2`.
- A step must be 1 or more.
- `@reboot` cannot be read.
- The next run is looked up 14 days ahead.
  A rarer schedule shows no next run time.
