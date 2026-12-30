"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), crypto = require("node:crypto"), fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { moveData, moveBackups, moveLogin } = require("../lib/move.js");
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

test("both have data and the old one is newer: it comes across, and what was here is kept", t => {
  const r = room(t); old(r, 50); write(r.planner, planner(400, "Mine", 10)); write(path.join(r.to, "Browser", "Local Storage", "leveldb", "1.log"), "more changes");
  assert.deepEqual(r.data(), { did: "replaced" }); assert.equal(nameIn(r.planner), "Asha"); assert.equal(nameIn(path.join(r.to, "planner.before-move-111.json")), "Mine");
  assert.deepEqual(fs.readdirSync(path.join(r.to, "Browser")), ["Local Storage before-move-111"]);   /* or the page would prefer it for its many changes */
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
const login = (t, reg, turnOn, name = "2027 Planner") => moveLogin({ windows: true, name, run: reg.run, turnOn });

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
test("Linux: the old autostart file is replaced, unless it was off or belongs to something else", async t => {
  const r = room(t), file = path.join(r.dir, "planner-2027.desktop"), go = turnOn => moveLogin({ windows: false, dir: r.dir, turnOn }); let on = 0; const yes = () => { on++; return true; };
  assert.equal(await go(yes), true); assert.equal(on, 0);
  write(file, "[Desktop Entry]\nName=2027 Planner\nX-GNOME-Autostart-enabled=true\n"); assert.equal(await go(yes), true); assert.equal(on, 1); assert.equal(fs.existsSync(file), false);
  write(file, "[Desktop Entry]\nName=2027 Planner\nHidden=true\n"); assert.equal(await go(yes), true); assert.equal(on, 1); assert.equal(fs.existsSync(file), false);
  write(file, "[Desktop Entry]\nName=Something else\n"); assert.equal(await go(yes), true); assert.equal(fs.existsSync(file), true);
});
