/* Makes the pictures for the README with Chrome or Edge, from the sample planner only:
     node tools/pictures.mjs
   docs/demo.svg   one day in the planner, from sunrise to night, as a small moving picture
   docs/*.jpg      Today, Workout and Year, dark and light, and Today on a phone
   and the "Screenshots" part of the README, which is left out until the pictures exist. */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { openBrowser, pageUrl, wait } from "./browser.mjs";

const DAY = "2027-06-16", W = 1440, H = 900;
mkdirSync("docs", { recursive: true });
const browser = await openBrowser();
let bad = 0;
const jpeg = async (page, quality, scale = 1) =>
  (await page.call("Page.captureScreenshot", { format: "jpeg", quality, ...(scale === 1 ? {} : { clip: { x: 0, y: 0, width: W, height: H, scale } }) })).data;
async function open(time, o = {}) {
  const page = await browser.newPage({ width: W, height: H, ...o.size });
  await page.open(pageUrl("planner.html", `demo&now=${DAY}T${time}`));
  await page.until("typeof go === 'function' && !!document.querySelector('#main h1')", 30000, "the first page");
  await page.run(`document.head.append(Object.assign(document.createElement("style"), { textContent: ".ribbon{display:none!important}" }));
    loadDemo(); /* made for this hour: the one from the picture before still thinks it is earlier */
    act("Look", t => t.set("settings", "theme", ${JSON.stringify(o.look || "dark")}), { undo: false }); go(${JSON.stringify(o.page || "today")}); 0`);
  await page.until("!Sky.state.busy && !!Sky.canvas", 60000, "the sky");
  await wait(2600); /* the fade */
  return page;
}
const done = async page => { for (const p of page.problems) { bad++; console.log("console: " + p); } await page.close(); };
try {
  const frames = [];
  for (const time of ["06:20", "07:30", "10:00", "13:30", "17:10", "18:20", "19:10", "22:00"]) {
    const page = await open(time);
    frames.push(await jpeg(page, 74, 1200 / W));
    await done(page);
    console.log("frame " + time);
  }
  const n = frames.length, step = 2.2, at = x => (x * 100).toFixed(2) + "%";
  const image = (data, i) => `<image width="1200" height="750" href="data:image/jpeg;base64,${data}"${i ? ` style="animation-delay:${((i - 1) * step).toFixed(1)}s"` : ""}/>`;
  writeFileSync("docs/demo.svg", `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 750" role="img" aria-label="One day in Yearlight, from sunrise to night"><style>image{opacity:0;animation:a ${(n * step).toFixed(1)}s linear infinite}@keyframes a{0%{opacity:0}${at(0.55 / n)}{opacity:1}${at(1.55 / n)}{opacity:1}${at(1.6 / n)}{opacity:0}100%{opacity:0}}image:first-of-type{opacity:1;animation:none}@media(prefers-reduced-motion:reduce){image{animation:none}}</style>${[frames[n - 1], ...frames].map(image).join("")}</svg>\n`);

  const phone = { width: 390, height: 844, scale: 2, phone: true };
  for (const [name, time, o] of [
    ["today", "17:40", {}], ["workout", "17:40", { page: "workout" }], ["year", "17:40", { page: "year" }],
    ["today-light", "13:00", { look: "light" }], ["today-phone", "17:40", { size: phone }],
  ]) {
    const page = await open(time, o);
    writeFileSync(`docs/${name}.jpg`, Buffer.from(await jpeg(page, 86), "base64"));
    await done(page);
    console.log(`docs/${name}.jpg`);
  }
  const shots = `<!-- screenshots -->
## Screenshots

These show the sample planner, not a real person's days.

**Today.** What is on now, what comes next, and the light of the real hour.

![Today at sunset, with the plan, the workout, water and habits](docs/today.jpg)

**Workout.** The set you are on, what you lifted last time, and the muscles it works.

![Workout, with the set you are on and the muscles it works](docs/workout.jpg)

**Year.** One light for each day, with last year in the water.

![Year, one light for each day and last year in the water](docs/year.jpg)

| Light look | On a phone |
| --- | --- |
| ![Today in the light look](docs/today-light.jpg) | <img src="docs/today-phone.jpg" width="260" alt="Today on a phone"> |
<!-- /screenshots -->`;
  const readme = readFileSync("README.md", "utf8");
  writeFileSync("README.md", readme.replace(/<!-- screenshots -->[\s\S]*?<!-- \/screenshots -->/, () => shots));
} finally {
  await browser.close();
}
process.exitCode = bad ? 1 : 0;
