## What a run does {#run}

1. Once a minute, Konnekt checks the expression against the computer's clock.
2. On a match, the block fires.
3. The run leaves by **onComplete**.

- It fires at most once in any minute.
- An empty or unreadable expression never fires.
  The editor shows a warning on the block.
- A value wired into **Cron** replaces its field and is read each time the block is checked.
  Only a data block such as **Constant**, **Math**, **Random Number** or **Read Attribute** can feed it.
- The run acts on the server the graph belongs to.

```flow
* Cron Schedule: 0 4 * * *
[onComplete]
Create Backup: Full server
```
