/* World management: the wide face, then the tile's page, where every world
 * is a planet on its own orbit with the active one ringed. Picking a world in
 * the list fills the inspector, and the frame pans down the page to the
 * orbits under it. */

import { centre, pageCrop } from "./lib.mjs";

export default {
  id: "worlds",
  title: "World management",
  frame: { tile: "worlds" },
  poster: 7,
  // WebGL under a software rasteriser: at 1.5x the frames came out at four a
  // second, and the orbits need the rate more than the text needs the pixels.
  scale: 1,
  async run({ page, tile, wait, glide, setCrop, pan }) {
    await wait(1300);
    await tile.locator("h2 button").click();
    setCrop(pageCrop(46));
    await wait(1600);
    const world = page.locator("button[aria-pressed]", {
      hasText: "Middleworld",
    });
    const p = await centre(world);
    await glide(p.x, p.y, 700);
    await world.click();
    await wait(1400);
    await pan(321, 1400);
    await glide(520, 600, 1200);
    await glide(900, 680, 1400);
    await wait(2200);
  },
};
