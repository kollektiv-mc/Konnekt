/* Performance: the wide face, then the tile's page narrowed to five minutes,
 * and the readouts and charts moving as snapshots arrive. stats.go sends one
 * every five seconds, and each snapshot here is stamped five seconds after the
 * last, but they arrive every half second, so the dip and the recovery fit in
 * one clip. The page's window ends at the newest sample, so the charts scroll. */

import { centre, pageCrop, snapshot } from "./lib.mjs";

const RUN = [
  [19.8, 31, 4312],
  [19.6, 34, 4360],
  [18.9, 41, 4420],
  [17.2, 52, 4510],
  [14.8, 66, 4680],
  [12.1, 78, 4890],
  [13.4, 74, 4930],
  [16.0, 61, 4810],
  [18.3, 47, 4640],
  [19.5, 38, 4520],
  [19.9, 33, 4450],
  [20.0, 31, 4410],
  [20.0, 30, 4390],
];

export default {
  id: "performance",
  title: "Performance",
  frame: { tile: "performance" },
  poster: "end",
  async run({ page, tile, emit, wait, glide, setCrop }) {
    await wait(1200);
    await tile.locator("h2 button").click();
    setCrop(pageCrop(46));
    await wait(1200);
    const range = page.getByRole("tab", { name: "5m", exact: true });
    const p = await centre(range);
    await glide(p.x, p.y, 600);
    await range.click();
    await wait(900);
    let at = await page.evaluate(() => Date.now());
    for (const [tps, cpu, ram] of RUN) {
      at += 5_000;
      await emit("stats:snapshot", {
        ...snapshot({ tps, cpu, ram, players: 5 }),
        timestamp: at,
      });
      await wait(560);
    }
    await wait(600);
  },
};
