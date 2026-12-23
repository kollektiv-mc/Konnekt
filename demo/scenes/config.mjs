/* Config editor: server.properties read at a glance in the wide face, then
 * the tile's page with its file list, switching to the Distant Horizons TOML
 * and back. The editor is a lazy chunk, so the wait after opening is real. */

import { pageCrop } from "./lib.mjs";

export default {
  id: "config",
  title: "Config editor",
  frame: { tile: "server-config" },
  poster: "end",
  async run({ page, tile, wait, glide, setCrop }) {
    await wait(1400);
    await tile.locator("h2 button").click();
    setCrop(pageCrop(46));
    await wait(2600);
    const file = (name) => page.locator("button", { hasText: name }).first();
    let b = await file("DistantHorizons.toml").boundingBox();
    await glide(b.x + 60, b.y + b.height / 2, 700);
    await file("DistantHorizons.toml").click();
    await wait(1800);
    b = await file("server.properties").boundingBox();
    await glide(b.x + 60, b.y + b.height / 2, 500);
    await file("server.properties").click();
    await wait(1500);
  },
};
