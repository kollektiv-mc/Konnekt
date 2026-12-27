/* Players: who is online, and one of them kicked with a reason. The wide
 * face shows Kick and Ban on the row under the pointer, and the reason is
 * asked in a dialog, which is portaled to the window and centres in it, so
 * it lands inside the frame. */

import { centre } from "./lib.mjs";

export default {
  id: "players",
  title: "Players",
  frame: { tile: "players" },
  poster: "end",
  async run({ page, tile, wait, glide, type }) {
    await wait(900);
    const row = tile.locator("div.group", { hasText: "ceramichello" });
    let p = await centre(row);
    await glide(p.x - 300, p.y, 700);
    await wait(400);
    const kick = row.getByRole("button", { name: "Kick" });
    p = await centre(kick);
    await glide(p.x, p.y, 600);
    await kick.click();
    await wait(600);

    const dialog = page.getByRole("dialog");
    await dialog.locator("input").first().click();
    await type("afk for an hour", 55);
    await wait(500);
    const confirm = dialog.getByRole("button", { name: "Confirm kick" });
    p = await centre(confirm);
    await glide(p.x, p.y, 500);
    await confirm.click();
    await wait(3500);
  },
};
