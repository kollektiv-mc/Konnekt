/* What every scene reaches for. Small on purpose: a scene should read as a
 * list of the things a person does and the things the server does back. */

/** fixtures/server.js's SERVER_ID. A literal rather than an import, so the
 *  scenes stay plain modules with no reach into the shim; a mismatch fails
 *  loudly the first time a scene starts or stops it. */
export const SERVER = "demo-creative";

/** An open tile's page: Dashboard.tsx lays it over the whole window under
 *  the top bar, which at the recorder's 1440x853 viewport is this box in CSS
 *  pixels. It is taller than the frame, so a scene picks the band worth
 *  watching with pageCrop, or moves between bands with pan. */
export const PAGE = { x: 0, y: 46, width: 1440, height: 807 };

/** A crop of the recorder's frame size centred horizontally on the page, at
 *  the given top. */
export const pageCrop = (y) => ({ x: 6, y });

/** The centre of a locator's box, for the mouse. */
export async function centre(locator) {
  const b = await locator.boundingBox();
  if (!b) throw new Error(`nothing to point at: ${locator}`);
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}

/** A stats:snapshot with the shape backend/models expects. */
export const snapshot = ({ tps, cpu, ram, players }) => ({
  timestamp: Date.now(),
  tps,
  ramUsedMB: ram,
  ramTotalMB: 6144,
  cpuPercent: cpu,
  players,
});
