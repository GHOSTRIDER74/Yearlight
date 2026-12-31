/* Real tabs of one browser and its real storage. The self-test does much of this with made-up tabs.
   node tools/tabs.mjs                           this page only
   node tools/tabs.mjs --old planner-1.0.0.html  also the move from version 1.0.0, in the same browser profile */
import { fileURLToPath } from "node:url";
import { openBrowser, pageUrl, wait } from "./browser.mjs";

const args = process.argv.slice(2);
const option = (name, or) => { const i = args.indexOf("--" + name); return i < 0 ? or : args[i + 1]; };
const file = option("file", fileURLToPath(new URL("../planner.html", import.meta.url))), old = option("old", "");
const ready = "typeof Store !== 'undefined' && !!document.querySelector('h1')";
let bad = 0, all = 0;
const T = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  all++;
  if (!ok) bad++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : `\n       got      ${JSON.stringify(got)}\n       expected ${JSON.stringify(want)}`}`);
  return ok;
};
const heard = [];
/* before: code that runs in the page ahead of its own */
const openTab = async (browser, path, query = "", before = "") => {
  const p = await browser.newPage();
  if (before) await p.call("Page.addScriptToEvaluateOnNewDocument", { source: before });
  await p.open(pageUrl(path, query));
  await p.until(ready);
  heard.push(p.problems);
  return p;
};
const add = id => `act("${id}", t => t.set("later", "${id}", { id: "${id}", title: "${id}", len: 30, order: 1 })); 0`;
const later = "Object.keys(S().later).sort().join(' ')";
const start = async p => {
  await p.run("document.querySelector('input').focus()");
  await p.type("Asha");
  await p.key("Enter");
  await p.until("S().profile.name === 'Asha' && !Store.dirty");
};
/* Waits until something is so, and says at the end whether it ever was. Another tab may take its time on a busy computer. */
const soon = async (page, code, ms = 15000) => {
  for (const end = Date.now() + ms; ;) {
    const got = await page.run(code);
    if (got === true || Date.now() > end) return got;
    await wait(50);
  }
};
/* The rows of the log on the disk, by their names and what they changed */
const logRows = "makeVault(KEY, () => indexedDB).log(KEY + '.log.').then(l => l.map(([k, e]) => [k.slice(KEY.length + 5), (e.steps || []).map(x => x[0].join('/')).join(' ')]))";
/* Waits until the last change of a tab is in the log. A crash before that may lose it, on a slow computer too. */
const logged = (page, id) => soon(page, `(async () => (await ${logRows}).some(r => r[1].includes("later/${id}")))()`);
/* What the storage holds, printed when a check failed, so a real loss can be told from a slow computer */
const explain = async page => console.log("       log      " + JSON.stringify(await page.run(logRows)) +
  "\n       stored   " + await page.run("(x => JSON.stringify({ rev: x.rev, by: x.by, seen: x.seen, dirty: Store.dirty }))(JSON.parse(localStorage.getItem(KEY)) || {})"));
/* Tabs in the background run at full speed, as in two windows side by side */
const AWAKE = ["--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows"];

async function twoTabs() {
  const b = await openBrowser({ args: AWAKE });
  try {
    const A = await openTab(b, file);
    await start(A);
    const B = await openTab(b, file);
    T("A second tab knows the planner", await B.run("S().profile.name"), "Asha");
    for (const p of [A, B])
      await p.run(`globalThis.go100 = (me, start) => new Promise(done => {
        let i = 0;
        const turn = () => {
          act("w", t => t.set("days", D.today(), "water", (dayRec(D.today()).water || []).concat({ ml: me * 1000 + i, at: i })));
          act("l", t => t.set("later", me + "x" + i, { id: me + "x" + i, title: "n" + i, len: 30, order: i }));
          Store.save();
          if (++i < 100) setTimeout(turn, start + i * 50 - Date.now());
          else setTimeout(done, 500);
        };
        setTimeout(turn, start - Date.now());
      })`);
    const at = Date.now() + 400;
    await Promise.all([A.run(`go100(1, ${at})`), B.run(`go100(2, ${at})`)]);
    for (const p of [A, B]) await soon(p, "Object.keys(S().later).length === 200");
    const C = await openTab(b, file);
    const count = `(() => {
      const w = dayRec(D.today()).water.map(x => x.ml);
      return [Object.keys(S().later).length, w.length, new Set(w).size];
    })()`;
    T("Two tabs save in the same instant, 100 times: nothing is lost, nothing twice",
      [await A.run(count), await B.run(count), await C.run(count)], Array(3).fill([200, 200, 200]));
    await C.close();
    await A.run(add("fromA"));
    T("A tab hears of a change by itself", await soon(B, "!!S().later.fromA"), true);
    await B.run(add("fromB"));
    await soon(A, "!!S().later.fromB");
    await A.run("Store.undo(); 0");
    await soon(B, "!S().later.fromA");
    T("Undo in one tab leaves the work of the other", await B.run("[!!S().later.fromA, !!S().later.fromB]"), [false, true]);
    await A.run(add("last"));
    await A.close();
    T("Closing a tab right after a change loses nothing", await soon(B, "!!S().later.last"), true);
    await wait(1200);
    await B.run(add("crash"));
    await logged(B, "crash");
    B.call("Page.crash").catch(() => {});
    await wait(300);
    const E = await openTab(b, file);
    if (!T("Nor does a crash of the tab, once the change is in the log", await soon(E, "!!S().later.crash"), true)) await explain(E);
    const before = await E.run("Store.raw(KEY)"), demo = await openTab(b, file, "demo");
    await demo.run(add("x"));
    await wait(400);
    T("The sample does not touch the planner", (await E.run("Store.raw(KEY)")) === before, true);
  } finally { await b.close(); }
}

/* localStorage goes back to what the disk had some minutes ago, as after a power cut. The database is the browser's own. */
async function killed() {
  const b = await openBrowser({ args: AWAKE });
  try {
    const A = await openTab(b, file);
    await start(A);
    await A.run(add("early"));
    await wait(500);
    const disk = await A.run("JSON.stringify(Object.entries(localStorage))");
    for (const id of ["one", "two"]) { await A.run(add(id)); await wait(300); }
    await A.run("act('d', t => t.del('later', 'early')); 0");
    await wait(600);
    const X = await openTab(b, file, "demo");
    await A.close();
    const back = "localStorage.clear(); for (const [k, v] of " + disk + ") localStorage.setItem(k, v); 0";
    await X.run(back);
    const B = await openTab(b, file);
    T("What never reached the disk is back a moment after the start", await soon(B, `${later} === "one two"`), true);
    T("Without a notice, and saved again", [await B.run("Store.notices.length"), await soon(B, "!Store.dirty")], [0, true]);
    await B.close();
    await X.run(back);
    const both = await Promise.all([openTab(b, file), openTab(b, file)]);
    for (const p of both) await soon(p, `${later} === "one two"`);
    T("Also with two tabs opened again together", [await both[0].run(later), await both[1].run(later)], ["one two", "one two"]);
    await both[0].run("Store.snapshot(); Store.tidy()");
    for (const p of both) await p.close();
    await X.run("for (const k of Object.keys(localStorage)) if (!k.includes('demo')) localStorage.removeItem(k); 0");
    const C = await openTab(b, file);
    T("An emptied localStorage comes back too", await soon(C, `S().profile.name === "Asha" && ${later} === "one two"`), true);
    await C.close();
    await X.run("localStorage.setItem('planner2027', localStorage.getItem('planner2027').slice(0, 300)); 0");
    const E = await openTab(b, file);
    T("Half-written data: the planner is whole again, and says what happened",
      [await soon(E, `S().profile.name === "Asha" && ${later} === "one two"`), await E.run("Store.notices.map(n => n.id)")], [true, ["corrupt"]]);
  } finally { await b.close(); }
}

/* The browser's database is missing, blocked, broken or never answers, and localStorage is full */
async function broken() {
  const b = await openBrowser({ args: AWAKE });
  try {
    const no = "new DOMException('No', 'UnknownError')";
    const HOW = {
      missing: "Object.defineProperty(window, 'indexedDB', { value: undefined })",
      blocked: "IDBFactory.prototype.open = () => { throw new DOMException('No', 'SecurityError') }",
      broken: `IDBFactory.prototype.open = () => { const r = { error: ${no} }; setTimeout(() => r.onerror(), 10); return r }`,
      silent: "IDBFactory.prototype.open = () => ({})",
    };
    let first = true;
    for (const how in HOW) {
      const p = await openTab(b, file, "", HOW[how]);
      if (first) await start(p);
      first = false;
      await p.run(add(how));
      await p.close();
    }
    const N = await openTab(b, file);
    T("Without the database the planner goes on in localStorage", [await N.run("S().profile.name"), await N.run(later)], ["Asha", "blocked broken missing silent"]);
    /* Filled up to the last character */
    await N.run(`(() => {
      for (let step = 2 ** 20, k = 0; step >= 1; step = Math.floor(step / 2))
        for (;;) try { localStorage.setItem("fill" + k++, "a".repeat(step)); } catch { break; }
    })()`);
    await N.run(`act("big", t => t.set("later", "big", { id: "big", title: "b".repeat(400), len: 30, order: 1 })); Store.save(); 0`);
    T("Full: it says so", await N.run("Store.notices.map(n => n.id)"), ["full"]);
    await logged(N, "big");
    await N.close();
    const F = await openTab(b, file);
    if (!T("and what did not fit is there after a reload", await soon(F, "!!S().later.big"), true)) await explain(F);
    await F.run("for (const k of Object.keys(localStorage)) if (k.startsWith('fill')) localStorage.removeItem(k); 0");
    await F.run(add("room"));
    T("With room again it saves and the notice goes", [await soon(F, "!Store.dirty"), await F.run("Store.notices.length")], [true, 0]);
  } finally { await b.close(); }
}

/* Two windows started at the same moment in a new year */
async function newYear() {
  const b = await openBrowser({ args: AWAKE });
  try {
    const query = "now=2028-01-01T09:00", shown = "Sheets.length", rounds = [];
    for (let i = 0; i < 4; i++) {
      const P = await openTab(b, file, "demo");
      await P.run(`(() => {
        localStorage.clear();
        const s = blankState();
        s.profile = { name: "Asha", created: "2027-01-01" };
        s.days["2027-06-01"] = { water: [{ ml: 500, at: 1 }] };
        localStorage.setItem("planner2027.clock", JSON.stringify({ ...s, rev: 1 }));
      })()`);
      await P.close();
      const two = await Promise.all([openTab(b, file, query), openTab(b, file, query)]);
      await wait(700);
      const n = [await two[0].run(shown), await two[1].run(shown)], one = two[n[0] ? 0 : 1], other = two[n[0] ? 1 : 0];
      await one.run("Sheets[0] && Sheets[0].close(); 0");
      await wait(1800); /* it waits a second for news of the other one */
      rounds.push([n[0] + n[1], await other.run(shown)]);
      if (n[0] + n[1] !== 1 || await other.run(shown)) await explain(other);
      for (const p of two) await p.close();
    }
    T("The look back opens in one window, and not in the other after it was closed", rounds, Array(4).fill([1, 0]));
  } finally { await b.close(); }
}

/* Someone used version 1.0.0 for a while. One tab of it is still open when this version is opened for the first time. */
async function fromOld() {
  const b = await openBrowser({ args: AWAKE });
  try {
    const O = await openTab(b, old);
    await start(O);
    await O.run(`(() => {
      Clock.freeze(D.ms("2027-06-16", 1060));
      const st = demoState();
      Clock.freeze(null);
      st.profile.name = "Asha";
      Store.replace(sanitize(st), "Import");
      act("g", t => t.set("goals", "late", { id: "late", name: "Later goal", why: "", steps: [], target: null, unit: "", count: "none",
        manual: 0, month: 5, order: 9, created: "2028-02-01" }));
      Store.save();
      Store.snapshot();
    })()`);
    const count = "[S().days, S().blocks, S().goals].map(x => Object.keys(x).length).concat(Store.snapshots().length)";
    const had = await O.run(count), N = await openTab(b, file);
    T("Everything of version 1.0.0 is here, copies too", await N.run(count), had);
    T("Its goals keep their year", await N.run("[S().goals.books.year, S().goals.late.year]"), [2027, 2028]);
    await N.run(add("new"));
    T("The old tab, still open, says so and stops saving", [await soon(O, "Store.frozen"), await O.run("Store.notices.map(n => n.id)")], [true, ["newer"]]);
    await O.run(`${add("lost")}; Store.save(); 0`);
    await wait(400);
    T("Nothing it does reaches the storage any more", await N.run("[!!S().later.lost, JSON.parse(localStorage.getItem('planner2027')).v]"), [false, 3]);
    const again = await openTab(b, old);
    await again.run(`${add("lost")}; Store.save(); 0`);
    T("Nor when it is opened again", [await again.run("Store.frozen"), await N.run("JSON.parse(localStorage.getItem('planner2027')).v")], [true, 3]);
    const M = await openTab(b, file);
    T("This version goes on as if nothing had been", await M.run("[S().profile.name, !!S().later.new, Object.keys(S().days).length, Store.notices.length]"), ["Asha", true, had[0], 0]);
  } finally { await b.close(); }
}

/* Two browsers at a time, so it also runs on a small computer */
await Promise.all([twoTabs(), killed()]);
await Promise.all([broken(), newYear()]);
if (old) await fromOld();
T("No console errors anywhere", heard.flat().filter(x => !/crash/i.test(x)), []);
console.log(bad ? `\n${bad} problems in ${all} checks` : `\nAll ${all} checks with real tabs passed`);
process.exitCode = bad ? 1 : 0;
