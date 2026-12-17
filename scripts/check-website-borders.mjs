// Fails on a website control that would flash a bright line as a border
// appears on it.
//
// CSS starts every border's colour at currentColor, the text colour, near
// white on this site. site.css eases border-color on every button, summary and
// .btn (#756), so a border one of them gains only in a state (an open
// <details>, a hover, a press) fades in from that white over --duration-fast.
// The docs' Fair warning and the download page's Verify band both did. site.css
// now starts every border in the hairline's colour; a `border: 0` shorthand
// puts currentColor back, which is what this catches.
//
// What it checks: on every page under website/, every element whose transition
// covers border colour has, at rest, no undrawn side coloured as its text.
// Pages load from a local server with every other request refused, so what a
// page script builds from the GitHub API (releases, roadmap rows) is not seen,
// nor are pseudo-elements.
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import path from "node:path";

const ROOT = path.join(import.meta.dirname, "..");
const SITE = path.join(ROOT, "website");

// Playwright is a devDependency of frontend/, as for demo/record.mjs.
const require = createRequire(path.join(ROOT, "frontend", "package.json"));
const { chromium } = require("playwright");

if (!existsSync(SITE)) {
  console.error(`check-website-borders: no website/ at ${SITE}`);
  process.exit(1);
}

const TYPES = {
  ".html": "text/html",
  ".css": "text/css",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
};

const walk = (dir) =>
  readdirSync(path.join(SITE, dir), { withFileTypes: true }).flatMap(
    (entry) => {
      const rel = dir ? `${dir}/${entry.name}` : entry.name;
      return entry.isDirectory() ? walk(rel) : [rel];
    },
  );
const pages = walk("")
  .filter((f) => f.endsWith(".html"))
  .sort();

const server = createServer((req, res) => {
  const rel = decodeURIComponent(new URL(req.url, "http://x").pathname);
  const file = path.join(SITE, rel.endsWith("/") ? `${rel}index.html` : rel);
  if (!file.startsWith(SITE) || !existsSync(file) || !statSync(file).isFile()) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, {
    "content-type": TYPES[path.extname(file)] || "application/octet-stream",
  });
  res.end(readFileSync(file));
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const origin = `http://127.0.0.1:${server.address().port}`;

// Runs in the page: every element with a border-colour transition and a side
// that is not drawn but is coloured as its text is.
function findFlashes() {
  const SIDES = ["top", "right", "bottom", "left"];
  const coversBorderColor = (props) =>
    props.some(
      (p) =>
        p === "all" ||
        p === "border" ||
        p === "border-color" ||
        SIDES.some((s) => p === `border-${s}` || p === `border-${s}-color`),
    );
  const name = (el) =>
    el.tagName.toLowerCase() +
    (el.id ? `#${el.id}` : "") +
    [...el.classList].map((c) => `.${c}`).join("");
  const describe = (el) => {
    const landmark = el.parentElement && el.parentElement.closest("[id]");
    return landmark ? `${name(landmark)} ${name(el)}` : name(el);
  };
  const found = [];
  for (const el of document.querySelectorAll("body *")) {
    const cs = getComputedStyle(el);
    const durations = cs.transitionDuration.split(",").map(parseFloat);
    const props = cs.transitionProperty.split(",").map((p) => p.trim());
    const live = props.filter((_, i) => durations[i % durations.length] > 0);
    if (!coversBorderColor(live)) continue;
    const sides = SIDES.filter((s) => {
      const undrawn =
        cs.getPropertyValue(`border-${s}-style`) === "none" ||
        parseFloat(cs.getPropertyValue(`border-${s}-width`)) === 0;
      return undrawn && cs.getPropertyValue(`border-${s}-color`) === cs.color;
    });
    if (sides.length) found.push(`${describe(el)}: ${sides.join(", ")}`);
  }
  return found;
}

const problems = [];
const browser = await chromium.launch();
try {
  const context = await browser.newContext();
  await context.route("**/*", (route) =>
    route.request().url().startsWith(origin) ? route.continue() : route.abort(),
  );
  const page = await context.newPage();
  for (const rel of pages) {
    await page.goto(`${origin}/${rel}`, { waitUntil: "load" });
    for (const line of await page.evaluate(findFlashes))
      problems.push(`${rel}: ${line}`);
  }
} finally {
  await browser.close();
  server.close();
}

if (problems.length) {
  console.error(
    `check-website-borders: ${problems.length} element(s) would fade a border in from the text colour:`,
  );
  for (const p of problems) console.error(`  ${p}`);
  process.exit(1);
}
console.log(
  `check-website-borders: ${pages.length} pages, no border fades in from the text colour`,
);
