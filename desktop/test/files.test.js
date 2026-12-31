"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { PlannerFile, Backups, look, KEEP } = require("../lib/files.js");

const room = t => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), "planner-test-")); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); return dir; };
const planner = (rev, name = "Asha", more = {}) => JSON.stringify({ v: 2, rev, savedAt: rev * 1000, profile: { name, created: "2026-12-30" }, settings: {}, days: {}, blocks: {}, ...more });
const read = f => fs.readFileSync(f, "utf8");
const wait = ms => new Promise(done => setTimeout(done, ms));
const store = (dir, ...a) => new PlannerFile(path.join(dir, "data"), ...a);

test("only a planner counts as a planner", () => {
  assert.equal(look("{\"v\":2,\"days\":{"), null);
  assert.equal(look("[]"), null);
  assert.equal(look("{\"v\":2}"), null);
  assert.deepEqual(look(planner(7)), { v: 2, rev: 7, savedAt: 7000, used: true });
  assert.equal(look(planner(7, "")).used, false);
});

test("a save reaches the file, and no temporary file is left behind", async t => {
  const dir = room(t), f = store(dir);
  assert.equal(f.read(), null);
  for (let i = 1; i <= 20; i++) f.save(planner(i));
  const saved = () => { try { return look(read(f.file)).rev === 20 && fs.readdirSync(f.dir).length === 1; } catch { return false; } };
  for (let i = 0; i < 200 && !saved(); i++) await wait(50);    /* usually half a second, more on a busy disk */
  assert.equal(look(read(f.file)).rev, 20);
  assert.deepEqual(fs.readdirSync(f.dir), ["planner.json"]);
});

test("flush writes at once, and a slower write cannot put older work back", async t => {
  const dir = room(t), f = store(dir);
  f.save(planner(1)); await wait(255); f.save(planner(2));
  assert.equal(f.flush(), true);
  assert.equal(look(read(f.file)).rev, 2);
  await wait(500);
  assert.equal(look(read(f.file)).rev, 2);
  assert.deepEqual(fs.readdirSync(f.dir).filter(n => n.endsWith(".tmp")), []);
});

test("text that is not a planner, or is from an older version, is refused", t => {
  const dir = room(t), f = store(dir);
  assert.equal(f.save("hello"), false);
  assert.equal(f.save(JSON.stringify({ ...JSON.parse(planner(5)), v: 3 })), true);
  assert.equal(f.save(planner(6)), false);
});

test("the file as it was at the start is kept as the previous copy", t => {
  const dir = room(t), a = store(dir); a.save(planner(1, "First")); a.flush();
  const b = store(dir); b.read(); b.save(planner(2, "Second")); b.flush(); b.save(planner(3, "Third")); b.flush();
  assert.equal(JSON.parse(read(b.previous)).profile.name, "First");
  assert.equal(JSON.parse(read(b.file)).profile.name, "Third");
});

test("a damaged file is kept aside and the newest good copy comes back", t => {
  const dir = room(t), b = new Backups(path.join(dir, "docs"), path.join(dir, "spare")), f = store(dir);
  f.save(planner(1, "Old")); f.flush(); const g = store(dir); g.read(b); g.save(planner(9, "Newer")); g.flush(); b.write(planner(8, "Backup"), "2027-01-02");
  fs.writeFileSync(g.file, planner(9).slice(0, 60));
  const h = store(dir), got = h.read(b);
  assert.equal(got.from, "copy"); assert.equal(JSON.parse(got.text).profile.name, "Backup");
  assert.equal(fs.readdirSync(h.dir).filter(n => n.startsWith("planner.damaged-")).length, 1);
});

test("after a damaged file the latest copy wins, not the one with the most changes", t => {
  const dir = room(t), b = new Backups(path.join(dir, "docs"), path.join(dir, "spare")), f = store(dir);
  const at = (rev, savedAt, name) => JSON.stringify({ ...JSON.parse(planner(rev, name)), savedAt });
  b.write(at(900, 1000, "Long ago"), "2027-01-02"); f.save(at(3, 5000, "Started again")); f.flush(); const g = store(dir); g.read(b); g.save(at(4, 6000, "Today")); g.flush();
  fs.writeFileSync(g.file, "{half"); assert.equal(JSON.parse(store(dir).read(b).text).profile.name, "Started again");
});

test("a damaged file with no copy at all gives nothing, and is still kept", t => {
  const dir = room(t), f = store(dir); fs.mkdirSync(f.dir, { recursive: true }); fs.writeFileSync(f.file, "{oops");
  assert.equal(f.read(new Backups(path.join(dir, "a"), path.join(dir, "b"))), null);
  assert.equal(fs.readdirSync(f.dir).filter(n => n.startsWith("planner.damaged-")).length, 1);
});

test("a file that is there but cannot be opened is never treated as a new planner", t => {
  const dir = room(t), f = store(dir); fs.mkdirSync(f.file, { recursive: true });   /* a folder in its place cannot be read as a file */
  assert.throws(() => f.read());
});

test("a folder that cannot be written is reported once, and again when it is fine", async t => {
  const dir = room(t), heard = [], f = store(dir, e => heard.push(!!e)); fs.writeFileSync(path.join(dir, "data"), "in the way");
  f.save(planner(1)); assert.equal(f.flush(), false); assert.equal(f.flush(), false);
  fs.rmSync(path.join(dir, "data")); assert.equal(f.flush(), true);
  assert.deepEqual(heard, [true, false]); assert.equal(look(read(f.file)).rev, 1);
});

test("one backup a day, the newest 30 stay, and other files are left alone", t => {
  const dir = room(t), docs = path.join(dir, "2027 Planner"), b = new Backups(docs, path.join(dir, "spare"));
  fs.mkdirSync(docs); fs.writeFileSync(path.join(docs, "my notes.json"), "mine"); fs.writeFileSync(path.join(docs, "planner-2027-2026-12-30.json"), "an export");
  for (let i = 1; i <= 40; i++) assert.equal(b.write(planner(i), new Date(Date.UTC(2027, 0, i)).toISOString().slice(0, 10)), true);
  assert.equal(b.list().length, KEEP); assert.equal(b.list()[0].day, "2027-02-09"); assert.equal(b.list().at(-1).day, "2027-01-11");
  assert.equal(read(path.join(docs, "my notes.json")), "mine"); assert.ok(fs.existsSync(path.join(docs, "planner-2027-2026-12-30.json")));
});

test("a fresh planner does not wipe out today's backup of another one", t => {
  const dir = room(t), docs = path.join(dir, "d"), make = () => new Backups(docs, path.join(dir, "s")), day = "2027-01-01", other = path.join(docs, `planner-2027-backup-${day}-other.json`);
  make().write(planner(500, "Full"), day); const fresh = make(); assert.equal(fresh.write(planner(1, "Only a name"), day), true); fresh.write(planner(2, "Only a name"), day);
  assert.equal(JSON.parse(read(other)).state.profile.name, "Full"); assert.equal(fs.readdirSync(docs).length, 2); assert.equal(fresh.list().length, 1);
  make().write(planner(3, "Only a name"), day); assert.equal(fs.readdirSync(docs).length, 2);   /* the same planner after a restart: nothing to keep apart */
});

test("a backup can be imported: it has the shape of an export", t => {
  const dir = room(t), b = new Backups(path.join(dir, "d"), path.join(dir, "s")); b.write(planner(4, "Zoë 🌌"), "2027-01-01");
  const x = JSON.parse(read(path.join(dir, "d", "planner-2027-backup-2027-01-01.json")));
  assert.equal(x.app, "planner-2027"); assert.equal(x.state.profile.name, "Zoë 🌌"); assert.equal(JSON.parse(b.read(b.list()[0].name)).rev, 4);
});

test("an empty planner never replaces a good backup, and the same text is not written twice", t => {
  const dir = room(t), b = new Backups(path.join(dir, "d"), path.join(dir, "s"));
  assert.equal(b.write(planner(5), "2027-01-01"), true); assert.equal(b.write(planner(5), "2027-01-01"), false);
  assert.equal(b.write(planner(6, ""), "2027-01-01"), false); assert.equal(b.write(planner(7), "2027-01-01", 60000), false);
  assert.equal(JSON.parse(b.read(b.list()[0].name)).rev, 5);
});

test("when Documents cannot be written the backup goes to the app's own folder", t => {
  const dir = room(t), docs = path.join(dir, "docs"); fs.writeFileSync(docs, "in the way");
  const b = new Backups(docs, path.join(dir, "spare")); assert.equal(b.write(planner(1), "2027-01-01"), true);
  assert.equal(b.dir, path.join(dir, "spare")); assert.equal(b.list().length, 1);
});
