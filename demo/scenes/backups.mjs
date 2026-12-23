/* Backups: the wide face's growth chart, then the tile's page, a backup
 * picked from the list and the list narrowed by a search. Restoring is
 * refused by the demo, so it is looked at, not pressed. */

import { centre, pageCrop } from "./lib.mjs";

export default {
  id: "backups",
  title: "Backups",
  frame: { tile: "backups" },
  poster: "end",
  async run({ page, tile, wait, glide, type, setCrop }) {
    await wait(1100);
    await tile.locator("h2 button").click();
    setCrop(pageCrop(46));
    await wait(1600);
    const row = (name) =>
      page.locator("button[aria-pressed]", { hasText: name }).first();
    let p = await centre(row("47908"));
    await glide(p.x, p.y, 800);
    await row("47908").click();
    await wait(1400);
    const search = page.locator('input[placeholder="Search"]');
    p = await centre(search);
    await glide(p.x - 400, p.y, 700);
    await search.click();
    await type("#keep", 90);
    await wait(900);
    p = await centre(row("Before 1.21.1 update"));
    await glide(p.x, p.y, 600);
    await row("Before 1.21.1 update").click();
    await wait(1800);
  },
};
