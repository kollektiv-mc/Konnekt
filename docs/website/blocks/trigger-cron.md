## What a run does {#run}

1. Once a minute, Konnekt checks the expression against the computer's clock.
2. On a match, the block fires.
3. The run leaves by **onComplete**.

- It fires at most once in any minute.
- An empty or unreadable expression never fires.
  The editor shows a warning on the block.
- A value wired into **Cron** is not read.
- The run acts on the server the graph belongs to.

```flow
* Cron Schedule: 0 4 * * *
[onComplete]
Create Backup: Full server
```
