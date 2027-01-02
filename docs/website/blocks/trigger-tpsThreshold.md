## What a run does {#run}

1. While the server runs, Konnekt takes a stats snapshot every 10 seconds.
2. Once TPS has been below **TPS threshold** for the time in **Low for**, and the cooldown has passed, the block fires.
3. The run leaves by **onComplete**, and **Current TPS** carries that snapshot's value.

- The server's TPS comes from RCON, polled every 15 seconds, and is capped at 20.
- Without RCON it is estimated from the server's `Can't keep up` warnings.
- A snapshot at or above the threshold starts **Low for** again.
  So does a snapshot without a TPS, which happens when neither source gives one.
- With **Low for** at 0, one low snapshot is enough.
- A value wired into **Threshold**, **Low for** or **Cooldown** replaces that field and is read each time the block is checked.
  Only a data block such as **Constant**, **Math**, **Random Number** or **Read Attribute** can feed it.
- The block fires only for the server the graph belongs to.

> [!WARNING]
> A long dip fires again each time the cooldown passes.

```flow
* TPS Below Threshold: 14
[onComplete · Current TPS]
Notify: Server is lagging
```
