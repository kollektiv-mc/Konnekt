/* Mods and plugins: the wide face at a glance, then the tile's page, the
 * library filtered by typing and a mod picked into the inspector. Browsing
 * Modrinth is live in the demo and needs the network, which a recording must
 * not depend on, so the clip stays with what is installed. */

import { centre, pageCrop } from "./lib.mjs";

export default {
  id: "mods",
  title: "Mods and plugins",
  frame: { tile: "mods" },
  poster: 5,
  async run({ page, tile, wait, glide, type, setCrop }) {
    await wait(1100);
    await tile.locator("h2 button").click();
    setCrop(pageCrop(46));
    await wait(1800);
    const filter = page.locator('input[placeholder="Filter"]');
    let p = await centre(filter);
    await glide(p.x - 100, p.y, 600);
    await filter.click();
    await type("dist", 110);
    await wait(900);
    const mod = page.locator("button[aria-pressed]", {
      hasText: "Distant Horizons",
    });
    p = await centre(mod);
    await glide(p.x, p.y, 600);
    await mod.click();
    await wait(1500);
    await filter.fill("");
    await wait(1600);
  },
};
