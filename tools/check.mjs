/* Runs the planner's own self-test in a real browser and fails if any check fails.
   node tools/check.mjs            checks planner.html
   node tools/check.mjs other.html checks another copy */
import { fileURLToPath } from "node:url";
import { openBrowser, pageUrl } from "./browser.mjs";

const file = process.argv[2] || fileURLToPath(new URL("../planner.html", import.meta.url));
const browser = await openBrowser();
let bad = 0;
try {
  let all = 0;
  for (const [where, size] of [["", {}], ["on a phone, ", { width: 390, height: 844, phone: true }]]) {
    const page = await browser.newPage(size);
    await page.open(pageUrl(file, "test"));
    await page.until("typeof Tests !== 'undefined' && Tests.done && !!document.getElementById('test-sum')", 120000, "the self-test to finish");
    const groups = await page.run("Tests.out.map(g => ({ name: g.name, list: g.list }))");
    for (const g of groups) {
      const failed = g.list.filter(x => !x.ok);
      if (!g.list.length) failed.push({ name: "no check of this group ran", got: 0, want: "at least one" });
      all += g.list.length;
      bad += failed.length;
      console.log(`${failed.length ? "FAIL" : "ok  "} ${where}${g.name}: ${g.list.filter(x => x.ok).length} of ${g.list.length}`);
      for (const x of failed) console.log(`       ${x.name}\n         got      ${x.got}\n         expected ${x.want}`);
    }
    for (const p of page.problems) { bad++; console.log("FAIL console: " + p); }
    await page.close();
  }

  /* What only a small screen can show: where a message lies */
  const free = `(async () => {
      document.querySelector(".ribbon").remove();
      toast("Added Piano, 6:00 to 6:30 PM", { undo: 1 });
      await new Promise(done => setTimeout(done, 400));
      const m = $("toasts").getBoundingClientRect(), f = document.querySelector("form.say").getBoundingClientRect();
      return m.top >= 0 && m.bottom <= innerHeight && (m.top >= f.bottom || m.bottom <= f.top);
    })()`;
  const checks = [
    [360, 560, "On a low phone a message on Today leaves the sentence box and Add free", free],
    [740, 360, "On a phone held sideways a message on Today can be seen", free],
    [1366, 600, "In a low window a message on Today leaves the sentence box and Add free", free],
    [390, 844, "On a phone an earlier message does not cover a dialog, and a new one stands above it if there is room", `(async () => {
      toast("Added Piano", { undo: 1 });
      const s = planSheet() || Sheets[Sheets.length - 1], behind = !s.el.contains($("toasts"));
      s.close();
      const t = sheet("Small", () => h("p", "One line"));
      toast("Said here", { undo: 1 });
      await new Promise(done => setTimeout(done, 400));
      const m = $("toasts").getBoundingClientRect(), d = t.el.getBoundingClientRect();
      return behind && t.el.contains($("toasts")) && $("toasts").childElementCount === 1 && m.top >= 0 && m.bottom <= d.top;
    })()`],
  ];
  for (const [width, height, name, code] of checks) {
    const small = await browser.newPage({ width, height, phone: width <= 820 });
    await small.open(pageUrl(file, "demo&now=2027-06-16T10:20"));
    await small.until("typeof Store !== 'undefined' && !!document.querySelector('#main h1')", 30000, "the sample");
    const ok = (await small.run(code)) === true;
    all++;
    if (!ok) bad++;
    console.log(`${ok ? "ok  " : "FAIL"} ${name} (${width} x ${height})`);
    for (const p of small.problems) { bad++; console.log("FAIL console: " + p); }
  }
  console.log(bad ? `\n${bad} problems in ${all} checks` : `\nAll ${all} checks passed, no console errors`);
} finally {
  await browser.close();
}
process.exitCode = bad ? 1 : 0;
