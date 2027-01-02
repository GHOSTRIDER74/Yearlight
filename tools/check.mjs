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
  /* The week on paper: printed for real, and looked at in the size of that paper. Wednesday gets a long list. */
  for (const look of ["dark", "light"]) {
    const paper = await browser.newPage({ width: 1040, height: 720 });
    await paper.open(pageUrl(file, "demo&now=2027-06-16T10:20") + "#week");
    await paper.until("typeof Store !== 'undefined' && !!document.querySelector('.wk-grid')", 30000, "the week");
    await paper.run(`document.documentElement.dataset.look = "${look}";
      window.more = act("more", t => { for (let i = 0; i < 7; i++) addBlock(t, { title: "One more thing to do " + i, day: D.today(), start: 1200 + i * 5, end: 1205 + i * 5 }); });
      draw(); 0`);
    const { data } = await paper.call("Page.printToPDF", { preferCSSPageSize: true });
    const pdf = Buffer.from(data, "base64").toString("latin1"),
      sheets = (pdf.match(/\/Type\s*\/Page\b/g) || []).length,
      [, wide, high] = /\/MediaBox\s*\[\s*0 0 ([\d.]+) ([\d.]+)/.exec(pdf) || [];
    await paper.call("Emulation.setEmulatedMedia", { media: "print" });
    const wrong = await paper.run(`(() => {
      const seen = css => [...document.querySelectorAll(css)].filter(e => e.getClientRects().length),
        days = seen(".wk").map(e => e.getBoundingClientRect()),
        no = [];
      if (seen("#sky, .side, .tabs, .ribbon, #toasts > *").length) no.push("the sky, the menu or a note is there");
      if (seen("button:not(.wk-h, .wk-w, .tick)").length) no.push("a button is there");
      if (seen(".wk-h").length !== 7 || !seen(".wk-w").length) no.push("a day or the workouts are missing");
      if (new Set(days.map(r => Math.round(r.top))).size !== 1 || days.some(r => r.right > innerWidth)) no.push("the seven days do not stand side by side");
      if (seen(".wk-l, .wk-b b").some(e => e.scrollHeight > e.clientHeight + 1)) no.push("something is cut off");
      if (seen(".title, .over, .aside, .wk *").some(e => getComputedStyle(e).color !== "rgb(0, 0, 0)")) no.push("some words are not black");
      if (seen("html, body, .wk, .wk-h, .wk-b").some(e => !/^(rgba\\(0, 0, 0, 0\\)|rgb\\(255, 255, 255\\))$/.test(getComputedStyle(e).backgroundColor))) no.push("something is not on white");
      return no;
    })()`);
    await paper.run("Store.undo(more); Store.save(); 0"); /* the next page opens the same sample */
    if (sheets !== 1) wrong.push(sheets + " sheets of paper");
    if (!(+wide > +high)) wrong.push("the sheet is not landscape");
    all++;
    if (wrong.length) bad++;
    console.log(`${wrong.length ? "FAIL" : "ok  "} The week prints on one landscape page, black on white, from the ${look} look${wrong.map(x => "\n       " + x).join("")}`);
    for (const p of paper.problems) { bad++; console.log("FAIL console: " + p); }
    await paper.close();
  }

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
