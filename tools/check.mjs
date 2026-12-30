/* Runs the planner's own self-test in a real browser and fails if any check fails.
   node tools/check.mjs            checks planner.html
   node tools/check.mjs other.html checks another copy */
import { fileURLToPath } from "node:url";
import { openBrowser, pageUrl } from "./browser.mjs";

const file = process.argv[2] || fileURLToPath(new URL("../planner.html", import.meta.url));
const browser = await openBrowser();
let bad = 0;
try {
  const page = await browser.newPage();
  await page.open(pageUrl(file, "test"));
  await page.until("typeof Tests !== 'undefined' && !!Tests.out && !!document.getElementById('test-sum')", 120000, "the self-test to finish");
  const groups = await page.run("Tests.out.map(g => ({ name: g.name, list: g.list }))");
  let all = 0;
  for (const g of groups) {
    const failed = g.list.filter(x => !x.ok);
    all += g.list.length;
    bad += failed.length;
    console.log(`${failed.length ? "FAIL" : "ok  "} ${g.name}: ${g.list.length - failed.length} of ${g.list.length}`);
    for (const x of failed) console.log(`       ${x.name}\n         got      ${x.got}\n         expected ${x.want}`);
  }
  for (const p of page.problems) { bad++; console.log("FAIL console: " + p); }
  console.log(bad ? `\n${bad} problems in ${all} checks` : `\nAll ${all} checks passed, no console errors`);
} finally {
  await browser.close();
}
process.exitCode = bad ? 1 : 0;
