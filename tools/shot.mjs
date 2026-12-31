/* Takes screenshots of the planner.
   node tools/shot.mjs <out folder> [--file planner.html] [--query demo] [--pages today,week] [--sizes desk,phone] [--schemes light,dark]
                                           [--states empty,normal,overloaded] [--full] */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { openBrowser, pageUrl, wait } from "./browser.mjs";
import { STATES } from "./states.mjs";

const args = process.argv.slice(2), out = args[0];
if (!out || out.startsWith("--")) { console.error("Say where to put the pictures: node tools/shot.mjs <folder>"); process.exit(2); }
const option = (name, or) => { const i = args.indexOf("--" + name); return i < 0 ? or : args[i + 1]; };
const file = option("file", "planner.html"), query = option("query", "demo");
const pages = option("pages", "today,week,workout,habits,goals,focus,journal,year,settings").split(",");
const sizes = option("sizes", "desk,phone").split(","), schemes = option("schemes", "").split(",");
const states = option("states", "").split(","), full = args.includes("--full");
const SIZE = { desk: { width: 1440, height: 900 }, phone: { width: 390, height: 844, scale: 2, phone: true } };

mkdirSync(out, { recursive: true });
const browser = await openBrowser();
let bad = 0;
/* One tab for each size and colour scheme, all at the same time */
async function series(size, scheme) {
  const page = await browser.newPage({ ...SIZE[size], dark: scheme ? scheme === "dark" : null });
  await page.open(pageUrl(file, query));
  await page.until("typeof go === 'function' && !!document.querySelector('#main h1')", 30000, "the first page");
  for (const state of states) {
    if (state) await page.run(STATES[state] + "; 0");
    for (const id of pages) {
      await page.run(`go(${JSON.stringify(id)})`);
      await wait(700);
      await page.until("!Sky.canvas || Sky.canvas.isConnected && !Sky.state.busy && Sky.canvas.style.opacity === '1' && document.querySelectorAll('canvas.scene').length === 1", 60000, "the sky");
      console.log(await page.shot(join(out, [id, state, size, scheme].filter(Boolean).join("-") + ".png"), { full }));
    }
  }
  for (const p of page.problems) { bad++; console.log("console: " + p); }
  await page.close();
}
try {
  await Promise.all(sizes.flatMap(size => schemes.map(scheme => series(size, scheme))));
} finally {
  await browser.close();
}
process.exitCode = bad ? 1 : 0;
