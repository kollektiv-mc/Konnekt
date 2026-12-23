/* Tile dashboard: the layout opened for editing from a tile's menu, one tile
 * carried onto another so the two trade places, a tile made taller by its
 * corner so its neighbour gives way, one removed, and the edit finished. The
 * top of the window, where the default layout keeps the console on the left
 * and two columns of tiles on the right; the gestures stay in that band. */

import { centre } from "./lib.mjs";

export default {
  id: "dashboard",
  title: "Tile dashboard",
  frame: { window: { x: 6, y: 0 } },
  poster: "end",
  async run({ page, wait, glide }) {
    const box = async (id) => {
      const b = await page.locator(`[data-tile-id="${id}"]`).boundingBox();
      if (!b) throw new Error(`no tile "${id}" on the dashboard`);
      return b;
    };
    const header = async (id) => {
      const b = await box(id);
      return { x: b.x + b.width / 2, y: b.y + 18 };
    };

    await wait(1000);

    // Edit layout, from the Players tile's own menu.
    let p = await header("players");
    await glide(p.x, p.y, 700);
    await page.mouse.click(p.x, p.y, { button: "right" });
    await wait(500);
    const edit = page.getByRole("menuitem", { name: "Edit layout" });
    p = await centre(edit);
    await glide(p.x, p.y, 400);
    await edit.click();
    await wait(900);

    // Players carried up onto Commands: the two trade places once the
    // pointer rests.
    const from = await header("players");
    const to = await header("quick-commands");
    await glide(from.x, from.y, 500);
    await page.mouse.down();
    await wait(150);
    await glide(to.x, to.y + 40, 1000);
    await wait(600);
    await page.mouse.up();
    await wait(1100);

    // Overview made taller by its corner, trimming Performance under it.
    const corner = page.getByRole("separator", { name: "Resize Overview" });
    p = await centre(corner);
    await glide(p.x, p.y, 700);
    await page.mouse.down();
    await wait(150);
    const step = (await box("stats")).height / 3;
    await glide(p.x, p.y + step * 2, 900);
    await wait(300);
    await page.mouse.up();
    await wait(1100);

    // Performance removed, and the edit finished.
    const remove = page.getByRole("button", { name: "Remove Performance" });
    p = await centre(remove);
    await glide(p.x, p.y, 700);
    await remove.click();
    await wait(1000);
    const done = page.getByRole("button", { name: "Done" });
    p = await centre(done);
    await glide(p.x, p.y, 700);
    await done.click();
    await wait(1400);
  },
};
