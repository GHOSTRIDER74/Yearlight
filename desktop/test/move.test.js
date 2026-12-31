"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), crypto = require("node:crypto"), fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { moveData, moveBackups, moveLogin, oldPlanner, inUse, STILL_OPEN } = require("../lib/move.js");
const { PlannerFile, Backups, writeNow } = require("../lib/files.js");

const planner = (rev, name = "Asha", savedAt = rev * 1000) => JSON.stringify({ v: 2, rev, savedAt, profile: { name, created: "2026-12-30" }, settings: {}, days: {}, blocks: {} });
const copy = (rev, name) => `{"app":"planner-2027","exportedAt":"x","state":${planner(rev, name)}}`;
const write = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); };
const text = f => fs.readFileSync(f, "utf8"), nameIn = f => JSON.parse(text(f)).profile.name;
const files = dir => fs.existsSync(dir) ? fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter(x => x.isFile()).map(x => path.join(x.parentPath, x.name)).sort() : [];
/* Names, contents and dates: what "never touched" means */
const print = dir => files(dir).map(f => [f, crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex"), fs.statSync(f).mtimeMs]);

function room(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "planner-move-")); t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const r = { dir, from: path.join(dir, "2027 Planner"), to: path.join(dir, "Yearlight"), docsFrom: path.join(dir, "Documents", "2027 Planner"), docsTo: path.join(dir, "Documents", "Yearlight") };
  r.pairs = [[r.docsFrom, r.docsTo], [path.join(r.from, "Backups"), path.join(r.to, "Backups")]];
  r.data = (more = {}) => moveData({ from: r.from, to: r.to, now: () => 111, ...more });
  r.backups = (more = {}) => moveBackups({ pairs: r.pairs, to: r.to, ...more });
  r.planner = path.join(r.to, "planner.json");
  return r;
}
/* What version 1.0.0 leaves behind */
function old(r, rev = 50, name = "Asha") {
  write(path.join(r.from, "planner.json"), planner(rev, name)); write(path.join(r.from, "planner.previous.json"), planner(rev - 5, "Earlier"));
  write(path.join(r.from, "app-settings.json"), "{\"tray\":true,\"zoom\":1}");
  write(path.join(r.from, "Browser", "Local Storage", "leveldb", "000003.log"), "storage"); write(path.join(r.from, "Browser", "Local Storage", "leveldb", "LOCK"), "");
  write(path.join(r.from, "Browser", "Cache", "big"), "not needed"); write(path.join(r.from, "Backups", "planner-2027-backup-2026-12-01.json"), copy(1));
  for (const d of [28, 29, 30]) write(path.join(r.docsFrom, `planner-2027-backup-2026-12-${d}.json`), copy(d));
  write(path.join(r.docsFrom, "planner-2027-backup-2026-12-30-other.json"), copy(90, "Other")); write(path.join(r.docsFrom, "my notes.txt"), "mine");
}

test("the first start brings the planner, settings and backups across and leaves the old folders exactly as they were", async t => {
  const r = room(t); old(r); const before = print(r.from).concat(print(r.docsFrom));
  assert.deepEqual(r.data(), { did: "copied" }); assert.deepEqual(await r.backups(), { copied: 5, missed: 0 });
  assert.equal(text(r.planner), planner(50)); assert.equal(nameIn(path.join(r.to, "planner.previous.json")), "Earlier");
  assert.equal(JSON.parse(text(path.join(r.to, "app-settings.json"))).tray, true);
  assert.deepEqual(files(path.join(r.to, "Browser")).map(f => path.basename(f)), ["000003.log"]);
  assert.deepEqual(fs.readdirSync(r.docsTo).sort(), ["planner-2027-backup-2026-12-28.json", "planner-2027-backup-2026-12-29.json", "planner-2027-backup-2026-12-30-other.json", "planner-2027-backup-2026-12-30.json"]);
  assert.equal(new Backups(r.docsTo, path.join(r.to, "Backups")).list().length, 4);
  assert.deepEqual(print(r.from).concat(print(r.docsFrom)), before);
  assert.deepEqual(files(r.dir).filter(f => /\.(?:moving|tmp)/.test(path.relative(r.dir, f))), []);
});

test("a planner that was begun afresh here counts as used, though it has saved less often than the old one", t => {
  const r = room(t); old(r); assert.deepEqual(r.data(), { did: "copied" });
  write(r.planner, planner(20, "Begun afresh", 9e6)); write(path.join(r.from, "planner.json"), planner(51, "Asha", 9e6 + 1));
  assert.deepEqual(r.data(), { did: "apart" }); assert.equal(nameIn(r.planner), "Begun afresh");
});

test("a second start changes nothing, also after the new app has saved", async t => {
  const r = room(t); old(r); r.data(); await r.backups(); const first = print(r.to).concat(print(r.docsTo));
  assert.deepEqual(r.data(), { did: "nothing" }); assert.deepEqual(await r.backups(), { copied: 0, missed: 0 }); assert.deepEqual(print(r.to).concat(print(r.docsTo)), first);
  const f = new PlannerFile(r.to); f.read(); f.save(planner(51, "Later")); f.flush();
  r.data(); assert.equal(nameIn(r.planner), "Later");
});

test("nothing old: nothing happens, and no planner appears", async t => {
  const r = room(t); assert.deepEqual(r.data(), { did: "nothing" }); assert.deepEqual(await r.backups(), { copied: 0, missed: 0 });
  assert.equal(fs.existsSync(r.planner), false); assert.equal(fs.existsSync(r.from), false); assert.equal(fs.existsSync(r.docsTo), false);
});

test("stopped at any write, the next start finishes the job", async t => {
  for (let stop = 1; ; stop++) {
    const r = room(t); old(r); let n = 0;
    const io = { write: (file, bytes) => { if (++n === stop) { fs.writeFileSync(file, bytes.subarray(0, bytes.length >> 1)); throw Object.assign(new Error("power cut"), { code: "EIO" }); } writeNow(file, bytes); } };
    let threw = false; try { r.data({ io }); } catch { threw = true; }
    if (threw) assert.equal(fs.existsSync(r.planner), false, `stop ${stop}: never half a planner`);
    r.data(); await r.backups();
    assert.equal(text(r.planner), planner(50), `stop ${stop}`); assert.equal(nameIn(path.join(r.to, "planner.previous.json")), "Earlier");
    assert.equal(new PlannerFile(r.to).read().from, "file");
    if (n < stop) { assert.ok(stop > 4); break; }
  }
});

test("a crash that leaves passing files behind is cleaned up by the next start", t => {
  const r = room(t); old(r); write(`${r.planner}.moving`, "{half"); write(`${r.planner}.moving.now.tmp`, "{ha"); write(path.join(r.to, "Browser", "Local Storage.moving", "leveldb", "000003.log"), "sto");
  assert.equal(r.data().did, "copied"); assert.equal(text(r.planner), planner(50)); assert.deepEqual(files(r.to).filter(f => /\.moving/.test(f)), []);
});

test("a copy that does not match the original is thrown away and reported", t => {
  const r = room(t); old(r);
  assert.throws(() => r.data({ io: { write: (file, bytes) => writeNow(file, String(bytes).replace("Asha", "Ash")) } }), { code: "MISMATCH" });
  assert.equal(fs.existsSync(r.planner), false); assert.deepEqual(files(r.to).map(f => path.basename(f)).filter(f => /planner\.json/.test(f)), []);
});

test("an old planner that cannot be opened stops the move instead of looking empty", t => {
  const r = room(t); fs.mkdirSync(path.join(r.from, "planner.json"), { recursive: true });
  assert.throws(() => r.data()); assert.equal(fs.existsSync(r.to), false);
});

test("both have data and the new one is newer: it stays", t => {
  const r = room(t); old(r, 50); write(r.planner, planner(3, "Mine", 9e6));
  assert.deepEqual(r.data(), { did: "kept" }); assert.equal(nameIn(r.planner), "Mine"); assert.equal(fs.existsSync(path.join(r.to, "app-settings.json")), false);
});

/* Each of these can have months of work in it, so neither may push the other one out of sight */
test("both have been used and the old one is newer: this one stays, and it is said once", t => {
  const r = room(t); old(r, 50); write(r.planner, planner(400, "Mine", 10)); const before = print(r.from);
  assert.deepEqual(r.data(), { did: "apart" }); assert.equal(nameIn(r.planner), "Mine"); assert.deepEqual(r.data(), { did: "nothing" }); assert.deepEqual(print(r.from), before);
});
test("months of work here, then one tick in the old app: the work here stays in place", t => {
  const r = room(t); old(r, 50); r.data(); write(r.planner, planner(900, "Months", 9e6)); write(path.join(r.from, "planner.json"), planner(51, "One tick", 9e7));
  assert.equal(r.data().did, "apart"); assert.equal(nameIn(r.planner), "Months");
});
test("only looked at here, then the old app was used on: its newer work comes across, and what was here is kept", t => {
  const r = room(t); old(r, 50); r.data(); write(r.planner, planner(52, "Looked", 6e4)); write(path.join(r.from, "planner.json"), planner(80, "Went on"));
  assert.equal(r.data().did, "replaced"); assert.equal(nameIn(r.planner), "Went on"); assert.equal(nameIn(path.join(r.to, "planner.before-move-111.json")), "Looked");
});
test("a damaged planner here is left to its own copies, and the old one does not take its place", t => {
  const r = room(t); old(r); write(r.planner, "{half"); assert.equal(r.data().did, "apart"); assert.equal(text(r.planner), "{half");
});
/* The first session after the move: planner.previous.json is still the copied planner, and says nothing about the work that followed */
test("a damaged planner here is not judged by its previous copy, so one save in the old app does not push the work here aside", t => {
  const r = room(t); old(r, 50); r.data(); write(path.join(r.to, "planner.previous.json"), planner(50)); write(r.planner, "\0".repeat(800));
  write(path.join(r.to, "Browser", "Local Storage", "leveldb", "1.log"), "the work"); write(path.join(r.from, "planner.json"), planner(51, "One save", 9e7));
  assert.equal(r.data().did, "apart"); assert.equal(text(r.planner), "\0".repeat(800)); assert.equal(text(path.join(r.to, "Browser", "Local Storage", "leveldb", "1.log")), "the work");
});
test("the old planner can be read for the page, its previous copy when the file is damaged, and nothing when neither is good", t => {
  const r = room(t); assert.equal(oldPlanner(r.from), null); old(r, 50); const file = path.join(r.from, "planner.json"), before = path.join(r.from, "planner.previous.json");
  assert.deepEqual(oldPlanner(r.from), { file, text: planner(50) }); write(file, "{half"); assert.deepEqual([oldPlanner(r.from).file, nameIn(before)], [before, "Earlier"]);
  write(before, "{half"); assert.equal(oldPlanner(r.from), null);
});
test("an empty planner here makes room, and the old app's copies to go back to come along", t => {
  const r = room(t); old(r); write(r.planner, planner(1, "", 9e9)); write(path.join(r.to, "Browser", "Local Storage", "leveldb", "1.log"), "the empty one");
  assert.equal(r.data().did, "replaced"); assert.equal(nameIn(path.join(r.to, "planner.before-move-111.json")), "");
  assert.deepEqual(files(path.join(r.to, "Browser")).map(f => path.relative(path.join(r.to, "Browser"), f)),
    [path.join("Local Storage before-move-111", "leveldb", "1.log"), path.join("Local Storage", "leveldb", "000003.log")]);
});

test("a planner that only the browser part of the old app holds comes across, or is reported", t => {
  const r = room(t), at = path.join("Browser", "Local Storage", "leveldb", "000003.log"); write(path.join(r.from, at), "all there is"); write(path.join(r.from, "app-settings.json"), "{}");
  assert.throws(() => r.data({ io: { write: () => { throw Object.assign(new Error("full"), { code: "ENOSPC" }); } } }), { code: "ENOSPC" });
    assert.equal(fs.existsSync(path.join(r.to, "Browser", "Local Storage")), false);
  assert.equal(r.data().did, "copied"); assert.equal(text(path.join(r.to, at)), "all there is"); assert.equal(r.data().did, "nothing");
  write(path.join(r.to, at), "later work"); assert.equal(r.data().did, "nothing"); assert.equal(text(path.join(r.to, at)), "later work");
});

test("while the old app is open nothing is copied, and when it was opened meanwhile the copy does not count", t => {
  const r = room(t); old(r); assert.throws(() => r.data({ open: dir => dir === r.from }), { code: STILL_OPEN }); assert.equal(fs.existsSync(r.to), false);
  let asked = 0; assert.throws(() => r.data({ open: () => ++asked > 1 }), { code: STILL_OPEN }); assert.equal(fs.existsSync(r.planner), false); assert.equal(r.data().did, "copied");
  assert.equal(r.data({ open: () => assert.fail("nothing to copy, so nobody has to close anything") }).did, "nothing");
});
test("Windows: an app is open while its lock file cannot be written", { skip: process.platform !== "win32" && "only there" }, t => {
  const r = room(t), lock = path.join(r.from, "lockfile"); assert.equal(inUse(r.from), false); write(lock, ""); assert.equal(inUse(r.from), false);   /* left by a power cut */
  const fd = fs.openSync(lock, fs.constants.O_RDWR | 0x10000000); try { assert.equal(inUse(r.from), true); } finally { fs.closeSync(fd); }
});
test("Linux: an app is open while the program named in its lock runs", { skip: process.platform === "win32" && "only there" }, t => {
  const r = room(t), lock = path.join(r.from, "SingletonLock"), set = to => { fs.mkdirSync(r.from, { recursive: true }); fs.rmSync(lock, { force: true }); fs.symlinkSync(to, lock); };
  assert.equal(inUse(r.from), false); set(`${os.hostname()}-4194999`); assert.equal(inUse(r.from), false); set(`${os.hostname()}-${process.pid}`); assert.equal(inUse(r.from), false);
  assert.equal(inUse(r.from, "linux", () => "/opt/2027 Planner/planner-2027\0--hidden\0"), true); set("another-computer-1"); assert.equal(inUse(r.from, "linux", () => "planner-2027"), false);
});

test("an old folder that cannot be read is trouble, not a missing planner", t => {
  const r = room(t); old(r); const real = fs.readFileSync;
  t.mock.method(fs, "readFileSync", (f, ...a) => { if (String(f).startsWith(r.from)) throw Object.assign(new Error("no entry"), { code: "EACCES" }); return real(f, ...a); });
  assert.throws(() => r.data(), { code: "EACCES" }); assert.equal(fs.existsSync(r.planner), false); t.mock.restoreAll(); assert.equal(r.data().did, "copied");
});

/* Every single step is made to fail once, as a full disk or a pulled plug would. The next start must end with the whole planner. */
for (const [call, code] of [["writeFileSync", "ENOSPC"], ["renameSync", "EIO"], ["readFileSync", "EIO"], ["openSync", "EIO"], ["mkdirSync", "ENOSPC"]])
  test(`a ${call} that fails at any point is made good by the next start`, async t => {
  t.mock.method(fs, "fsyncSync", () => {});                    /* a hundred rounds would wait for the disk otherwise */
  for (let n = 0, failed = 0; n < 200; n++) {
    const r = room(t); old(r); if (n % 2) write(r.planner, planner(1, "")); const before = print(r.from).concat(print(r.docsFrom)), real = fs[call]; let left = n, hit = false;
    const broken = t.mock.method(fs, call, (...a) => { if (left-- === 0) { hit = true; throw Object.assign(new Error("made up"), { code }); } return real(...a); });
    try { r.data(); } catch { failed++; } await r.backups(); broken.mock.restore();
    if (!hit) { assert.ok(failed > 0); return; }
    r.data(); await r.backups();
    assert.equal(text(r.planner), planner(50), `step ${n}`); assert.equal(nameIn(path.join(r.to, "planner.previous.json")), "Earlier"); assert.equal(fs.readdirSync(r.docsTo).length, 4, `step ${n}`);
    assert.deepEqual(print(r.from).concat(print(r.docsFrom)), before); assert.deepEqual(files(r.dir).filter(f => /\.(?:moving|tmp)$/.test(f)), [], `step ${n}`);
  }
  assert.fail("it never got through");
});

test("backups in Documents are found again even when the old data folder is gone", async t => {
  const r = room(t); write(path.join(r.docsFrom, "planner-2027-backup-2026-12-30.json"), copy(30)); assert.equal(r.data().did, "nothing"); await r.backups();
  const b = new Backups(r.docsTo, path.join(r.to, "Backups")); assert.equal(JSON.parse(b.read(b.list()[0].name)).rev, 30);
});

test("an empty new planner never hides a full old one, however new it is", t => {
  const r = room(t); old(r, 50); write(r.planner, planner(1, "", 9e9)); assert.equal(r.data().did, "replaced"); assert.equal(nameIn(r.planner), "Asha");
});

test("the old app was used again after the move: its newer work comes across once", async t => {
  const r = room(t); old(r); r.data(); await r.backups();
  write(path.join(r.from, "planner.json"), planner(60, "Again")); write(path.join(r.docsFrom, "planner-2027-backup-2026-12-31.json"), copy(60));
  assert.equal(r.data().did, "replaced"); assert.equal(nameIn(r.planner), "Again"); assert.equal((await r.backups()).copied, 1); assert.equal(r.data().did, "nothing");
});

test("a damaged old planner comes across with its good copy, and the app recovers", async t => {
  const r = room(t); old(r); write(path.join(r.from, "planner.json"), "{half"); r.data(); await r.backups();
  const got = new PlannerFile(r.to).read(new Backups(r.docsTo, path.join(r.to, "Backups"))); assert.equal(got.from, "copy"); assert.equal(JSON.parse(got.text).profile.name, "Earlier");
});

test("a damaged old planner never replaces a good new one", t => {
  const r = room(t); write(path.join(r.from, "planner.json"), "{half"); write(r.planner, planner(2, "Mine")); assert.equal(r.data().did, "kept"); assert.equal(nameIn(r.planner), "Mine");
});

test("only the previous copy is left of the old planner: that is brought across", t => {
  const r = room(t); write(path.join(r.from, "planner.previous.json"), planner(7, "Left")); assert.equal(r.data().did, "copied"); assert.equal(JSON.parse(new PlannerFile(r.to).read().text).profile.name, "Left");
});

test("backups that are already there are never written over", async t => {
  const r = room(t); old(r); const day = path.join(r.docsTo, "planner-2027-backup-2026-12-30.json"), less = path.join(r.docsTo, "planner-2027-backup-2026-12-28.json");
  write(day, copy(500, "Today")); write(less, copy(2, "Small")); await r.backups();
  assert.equal(JSON.parse(text(day)).state.profile.name, "Today"); assert.equal(JSON.parse(text(less)).state.profile.name, "Small");
  assert.equal(JSON.parse(text(less.replace(".json", "-other.json"))).state.rev, 28);
});

test("a backup that could not be copied is missed today and tried again next time", async t => {
  const r = room(t); old(r); const bad = path.join(r.docsFrom, "planner-2027-backup-2026-12-27.json"); fs.mkdirSync(bad);
  assert.deepEqual(await r.backups(), { copied: 5, missed: 1 }); fs.rmdirSync(bad); write(bad, copy(27));
  assert.deepEqual(await r.backups(), { copied: 1, missed: 0 });
});

/* ---- start with my computer ---- */
const RUN = "CurrentVersion\\Run", APPROVED = "StartupApproved\\Run";
function registry(run, approved) {
  const said = [];
  return { said, run: async (what, key, _v, name) => { const store = key.endsWith(APPROVED) ? approved : key.endsWith(RUN) ? run : {}; if (!(name in store)) return null; if (what === "delete") { said.push(`${key.endsWith(APPROVED) ? "approved" : "run"} ${name}`); delete store[name]; return "ok"; } return `\r\n${key}\r\n    ${name}    ${key.endsWith(APPROVED) ? "REG_BINARY" : "REG_SZ"}    ${store[name]}\r\n`; } };
}
const login = (t, reg, turnOn, name = "2027 Planner") => moveLogin({ windows: true, name, now: "Yearlight", run: reg.run, turnOn });

test("Windows: an entry that was on moves to the new name, and the old one goes", async t => {
  const run = { "2027 Planner": "\"C:\\x\\2027 Planner.exe\" --hidden", Other: "x" }, reg = registry(run, {}); let on = 0;
  assert.equal(await login(t, reg, () => { on++; return true; }), true); assert.equal(on, 1); assert.deepEqual(Object.keys(run), ["Other"]);
});
test("Windows: an entry that was switched off in Task Manager stays off", async t => {
  const run = { "2027 Planner": "x" }, approved = { "2027 Planner": "0300000012345678" }; let on = 0;
  assert.equal(await login(t, registry(run, approved), () => { on++; return true; }), true); assert.equal(on, 0); assert.deepEqual([run, approved], [{}, {}]);
  const yes = { "2027 Planner": "020000000000" }; await login(t, registry({ "2027 Planner": "x" }, yes), () => { on++; return true; }); assert.equal(on, 1);
});
test("Windows: no old entry means nothing to do, and a new one that fails keeps the old one", async t => {
  assert.equal(await login(t, registry({}, {}), () => assert.fail("nothing was on")), true);
  const run = { "2027 Planner": "x" }; assert.equal(await login(t, registry(run, {}), () => false), false); assert.ok(run["2027 Planner"]);
});
test("Windows: a new entry that was switched off is not switched on again by an old one", async t => {
  const run = { "2027 Planner": "x", Yearlight: "y" };
    assert.equal(await login(t, registry(run, { Yearlight: "0300000012345678" }), () => assert.fail("it was switched off")), true); assert.deepEqual(Object.keys(run), ["Yearlight"]);
});
test("Linux: the old autostart file is replaced, unless it was off or belongs to something else", async t => {
  const r = room(t), file = path.join(r.dir, "planner-2027.desktop"), go = turnOn => moveLogin({ windows: false, dir: r.dir, turnOn }); let on = 0; const yes = () => { on++; return true; };
  assert.equal(await go(yes), true); assert.equal(on, 0);
  write(file, "[Desktop Entry]\nName=2027 Planner\nX-GNOME-Autostart-enabled=true\n"); assert.equal(await go(yes), true); assert.equal(on, 1); assert.equal(fs.existsSync(file), false);
  write(file, "[Desktop Entry]\nName=2027 Planner\nHidden=true\n"); assert.equal(await go(yes), true); assert.equal(on, 1); assert.equal(fs.existsSync(file), false);
  const mine = path.join(r.dir, "yearlight.desktop"); write(mine, "Hidden=true\n"); write(file, "[Desktop Entry]\nName=2027 Planner\n");
    assert.equal(await go(yes), true); assert.equal(on, 1); assert.equal(fs.existsSync(file), false); fs.rmSync(mine);
  write(file, "[Desktop Entry]\nName=Something else\n"); assert.equal(await go(yes), true); assert.equal(fs.existsSync(file), true);
});
