"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), crypto = require("node:crypto"), fs = require("node:fs"), http = require("node:http"), os = require("node:os"), path = require("node:path");
const { Releases, Updater, compare, isNewer, sumFor, wayFor, setupName, HOME, TEXT } = require("../lib/update.js");
const { Backups } = require("../lib/files.js");
const { fake, BASE } = require("./fake-releases.js");

const NAME = setupName("2.1.0"), BODY = crypto.randomBytes(300000), DAY = 864e5;
const room = t => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), "planner-update-")); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); return dir; };
const left = dir => fs.existsSync(dir) ? fs.readdirSync(dir) : [];
/* An updater against a fake GitHub. s.ran holds what would have been started. */
async function setup(t, server = {}, more = {}) {
  const s = await fake({ files: { [NAME]: BODY }, ...server }); t.after(s.close);
  const kept = { updateAuto: null, updateLast: 0, updateFound: "", ...more.kept }, dir = path.join(room(t), "Updates"), ran = [], seen = [], steps = []; let now = 1e12;
  const u = new Updater({
    current: "2.0.0", how: "install", dir, keep: { get: k => kept[k], set: (k, v) => { kept[k] = v; } }, releases: new Releases({ home: s.home, patience: 2000, quiet: 2000, ...more.releases }), now: () => now,
    before: async v => { steps.push(`backup ${v}`); }, run: async file => { steps.push("run"); ran.push(fs.readFileSync(file)); }, changed: v => seen.push(v), ...more.updater,
  });
  return { u, s, kept, dir, ran, seen, steps, pass: ms => { now += ms; } };
}

test("versions are compared as numbers, not as text", () => {
  for (const [a, b, want] of [["2.0.0", "2.0.0", 0], ["2.0.1", "2.0.0", 1], ["2.0.0", "2.0.1", -1], ["2.10.0", "2.9.9", 1], ["10.0.0", "9.9.9", 1], ["v2.1.0", "2.1.0", 0], ["1.0.0", "2.0.0", -1]]) assert.equal(compare(a, b), want, `${a} and ${b}`);
  for (const x of ["2.1", "2.1.0-beta.1", "", null, "latest", "2.1.0\n", "2.1.0.4", "999999.0.0", "-1.0.0"]) { assert.equal(compare(x, "2.0.0"), null, String(x)); assert.equal(isNewer(x, "2.0.0"), false); }
});

test("a checksum is found by the exact file name, and an unclear list gives none", () => {
  const a = "a".repeat(64), b = "B".repeat(64), list = `${a} *Yearlight-Setup-2.1.0.exe\r\n${b}  Yearlight-Portable-2.1.0.exe\r\n`;
  assert.equal(sumFor(list, "Yearlight-Setup-2.1.0.exe"), a); assert.equal(sumFor(list, "Yearlight-Portable-2.1.0.exe"), b.toLowerCase());
  assert.equal(sumFor(list, "Setup-2.1.0.exe"), null); assert.equal(sumFor("<html>", NAME), null); assert.equal(sumFor(`${a}  x\n${b}  x\n`, "x"), null); assert.equal(sumFor(`${a.slice(1)}  x\n`, "x"), null);
});

test("only the installed Windows app installs by itself", () => {
  const win = { platform: "win32", packaged: true, single: false, installed: true };
  assert.equal(wayFor(win), "install");
  for (const x of [{ single: true }, { packaged: false }, { installed: false }, { platform: "linux" }]) assert.equal(wayFor({ ...win, ...x }), "page");
});

test("only GitHub, only this project, only https", () => {
  const r = new Releases(), ok = ["https://github.com/GHOSTRIDER74/Yearlight/releases/tag/v2.1.0", "https://github.com/ghostrider74/yearlight/releases/latest", "https://release-assets.githubusercontent.com/x?sig=1", "https://objects.githubusercontent.com/x"];
  const no = ["http://github.com/GHOSTRIDER74/Yearlight/releases/latest", "https://github.com/someone/Yearlight/releases/latest", "https://github.com/GHOSTRIDER74/Yearlight/releases/../../../x/releases/", "https://github.com/login", "https://github.com.evil.example/GHOSTRIDER74/Yearlight/releases/latest", "https://evil.example/", "https://raw.githubusercontent.com/x", "https://a@github.com/GHOSTRIDER74/Yearlight/releases/latest", "https://github.com:444/GHOSTRIDER74/Yearlight/releases/latest", "http://127.0.0.1/", "file:///etc/passwd", "nonsense"];
  for (const x of ok) assert.equal(r.trusts(x), true, x);
  for (const x of no) assert.equal(r.trusts(x), false, x);
  assert.equal(r.page("2.1.0"), `${HOME}/releases/tag/v2.1.0`); assert.equal(r.page(""), `${HOME}/releases/latest`); assert.equal(r.page("../../x"), `${HOME}/releases/latest`);
  assert.throws(() => new Releases({ home: "http://192.168.1.5/x" })); assert.throws(() => new Releases({ home: "http://evil.example/x" }));
});

test("a newer version is found with one small request that says nothing about you", async t => {
  const { u, s, kept } = await setup(t); await u.check();
  assert.equal(kept.updateFound, "2.1.0"); assert.equal(u.view().state, "idle"); assert.equal(s.asked.length, 1);
  const { host, connection, ...sent } = s.asked[0].headers; assert.ok(host); void connection;
  assert.equal(sent["user-agent"], "Yearlight");
  const plain = ["user-agent", "accept", "accept-language", "accept-encoding", "sec-fetch-mode", "pragma", "cache-control"];
  assert.deepEqual(Object.keys(sent).filter(k => !plain.includes(k)), []); assert.doesNotMatch(JSON.stringify(sent), /2\.0\.0|win32|linux|node/i);
});

test("the same or an older version is no news, and an old find is forgotten", async t => {
  for (const latest of ["2.0.0", "1.0.0"]) { const { u, kept } = await setup(t, { latest }, { kept: { updateFound: "2.0.5" } }); await u.check(); assert.equal(kept.updateFound, ""); assert.equal(u.view().state, "none"); }
  const { kept } = await setup(t, {}, { kept: { updateFound: "2.0.0" } }); assert.equal(kept.updateFound, "");   /* installed since */
});

test("one click: download, checksum, backup, then the installer, in that order", async t => {
  const { u, s, dir, ran, steps, seen } = await setup(t); await u.check(); await u.install();
  assert.deepEqual(steps, ["backup 2.1.0", "run"]); assert.ok(ran[0].equals(BODY)); assert.deepEqual(left(dir), [NAME]);
  assert.deepEqual([...new Set(seen.map(v => v.state))], ["checking", "idle", "downloading", "installing"]);
  assert.deepEqual(s.asked.slice(1).map(x => x.url.replace(BASE, "")), ["/releases/download/v2.1.0/SHA256SUMS.txt", "/releases/store/v2.1.0/SHA256SUMS.txt", `/releases/download/v2.1.0/${NAME}`, `/releases/store/v2.1.0/${NAME}`]);
  u.tidy(); assert.equal(fs.existsSync(dir), false);
});

test("offline: a check that was asked for says so, an automatic one stays quiet, and nothing breaks", async t => {
  const { u, s, seen, kept } = await setup(t, {}, { kept: { updateAuto: true, updateFound: "2.1.0" } }); await s.close();
  await u.auto(); assert.deepEqual(seen, []); assert.equal(kept.updateFound, "2.1.0");
  await u.check(); assert.equal(u.view().error, TEXT.offline); await u.install(); assert.equal(u.view().error, TEXT.offline);
});

/* Every way in which an install must fail: nothing runs, nothing is backed up in vain, and no file stays behind */
const FAILS = {
  "a damaged download": [{ answer: (q, r) => q.url.includes("/store/") && q.url.endsWith(".exe") && r.writeHead(200, { "content-length": BODY.length }).end(Buffer.concat([BODY.subarray(1), Buffer.from("x")])) && true }, TEXT.wrong],
  "a wrong checksum": [{ sums: `${"0".repeat(64)} *${NAME}\n` }, TEXT.wrong],
  "a missing list of checksums": [{ sums: null }, TEXT.sums],
  "a list without this file": [{ sums: `${"0".repeat(64)} *something else.exe\n` }, TEXT.sums],
  "a list that is far too long": [{ sums: "x".repeat(70000) }, TEXT.sums],
  "a missing installer": [{ files: {}, sums: `${"0".repeat(64)} *${NAME}\n` }, TEXT.answer],
  "a download that breaks off": [{ answer: (q, r) => { if (!q.url.includes("/store/") || !q.url.endsWith(".exe")) return false; r.writeHead(200, { "content-length": BODY.length }); r.write(BODY.subarray(0, 1000)); setTimeout(() => r.destroy(), 50); return true; } }, TEXT.cut],
  "a file that says it is too large": [{}, TEXT.large, { limit: 1000 }],
  "a file that turns out too large": [{ answer: (q, r) => { if (!q.url.includes("/store/") || !q.url.endsWith(".exe")) return false; r.writeHead(200); r.end(BODY); return true; } }, TEXT.large, { limit: 100000 }],
  "a server that stops talking": [{ answer: (q, r) => { if (!q.url.includes("/store/") || !q.url.endsWith(".exe")) return false; r.writeHead(200, { "content-length": BODY.length }); r.write("x"); return true; } }, TEXT.slow, { quiet: 150 }],
  "an endless circle of redirects": [{ answer: (q, r) => { if (!q.url.endsWith(".exe")) return false; r.writeHead(302, { location: q.url }).end(); return true; } }, TEXT.where],
};
for (const [name, [server, text, releases]] of Object.entries(FAILS)) test(`${name} is refused`, async t => {
  const { u, dir, steps } = await setup(t, server, { releases }); await u.check(); await u.install();
  assert.equal(u.view().error, text); assert.equal(u.view().state, "idle"); assert.deepEqual(steps, []); assert.deepEqual(left(dir), []); assert.equal(u.view().found, "2.1.0");
});

test("a redirect to another place is not followed, for the check, the list or the file", async t => {
  let visits = 0; const evil = http.createServer((_q, r) => { visits++; r.end(BODY); }); await new Promise(done => evil.listen(0, "127.0.0.1", done)); t.after(() => evil.close());
  const away = `http://127.0.0.1:${evil.address().port}${BASE}/releases/tag/v2.1.0`;
  for (const end of ["/latest", "SUMS.txt", ".exe"]) {
    const { u, dir, steps } = await setup(t, { answer: (q, r) => q.url.endsWith(end) ? (r.writeHead(302, { location: away }).end(), true) : false }, { kept: { updateFound: "2.1.0" } });
    if (end === "/latest") await u.check(); else await u.install();
    assert.equal(u.view().error, TEXT.where, end); assert.deepEqual([steps, left(dir)], [[], []]);
  }
  assert.equal(visits, 0);
});

test("odd answers to the check are not taken for a version", async t => {
  const say = [[200, {}], [302, { location: `${BASE}/releases` }], [302, { location: `${BASE}/releases/tag/v3.0.0-beta` }], [302, { location: `${BASE}/releases/tag/%E0` }], [302, {}], [500, {}], [429, {}]];
  for (const [code, head] of say) { const { u, kept } = await setup(t, { answer: (_q, r) => (r.writeHead(code, head).end("hello"), true) }); await u.check(); assert.ok([TEXT.answer, TEXT.where].includes(u.view().error), `${code} ${head.location}`); assert.equal(kept.updateFound, ""); }
});

test("a check that is never answered ends by itself", async t => { const { u } = await setup(t, { answer: () => true }, { releases: { patience: 100 } }); await u.check(); assert.equal(u.view().error, TEXT.slow); });

test("without a backup nothing is installed", async t => {
  const ran = [], { u, dir } = await setup(t, {}, { updater: { before: async () => { throw new Error("disk full"); }, run: async f => ran.push(f) } });
  await u.check(); await u.install(); assert.equal(u.view().error, TEXT.backup); assert.deepEqual([ran, left(dir)], [[], []]);
});
test("a file that is changed after the check does not run", async t => {
  const ran = [], box = {}; Object.assign(box, await setup(t, {}, { updater: { before: async () => fs.appendFileSync(path.join(box.dir, NAME), "x"), run: async f => ran.push(f) } }));
  await box.u.check(); await box.u.install(); assert.equal(box.u.view().error, TEXT.wrong); assert.deepEqual([ran, left(box.dir)], [[], []]);
});
test("an installer that does not start leaves the app running", async t => { const { u } = await setup(t, {}, { updater: { run: async () => { throw new Error("blocked"); } } }); await u.check(); await u.install(); assert.equal(u.view().error, TEXT.run); assert.equal(u.view().state, "idle"); });

test("stopping a download leaves nothing behind and is not an error", async t => {
  const box = await setup(t, FAILS["a server that stops talking"][0]); await box.u.check(); const p = box.u.install(); await new Promise(done => setTimeout(done, 150)); box.u.stop(); await p;
  assert.deepEqual([box.u.view().state, box.u.view().error, left(box.dir), box.steps], ["idle", "", [], []]);
});

test("the portable app and Linux never download", async t => { const { u, s } = await setup(t, {}, { updater: { how: "page" } }); await u.check(); await u.install(); assert.equal(s.asked.length, 1); });

test("automatic checks: never before they are turned on, then at most once a day, also when they fail", async t => {
  const { u, s, kept, pass } = await setup(t, { latest: "2.0.0" });
  await u.auto(); kept.updateAuto = false; await u.auto(); assert.equal(s.asked.length, 0);
  kept.updateAuto = true; await u.auto(); await u.auto(); pass(DAY - 1); await u.auto(); assert.equal(s.asked.length, 1); pass(1); await u.auto(); assert.equal(s.asked.length, 2);
  await s.close(); pass(DAY); await u.auto(); assert.equal(u.due(), false); assert.equal(u.view().error, "");
});
test("two clicks at once are one check", async t => { const { u, s } = await setup(t); await Promise.all([u.check(), u.check()]); assert.equal(s.asked.length, 1); });

test("the copy made before an update can be imported, and three are kept", t => {
  const dir = room(t), b = new Backups(path.join(dir, "docs"), path.join(dir, "spare")), text = JSON.stringify({ v: 3, rev: 4, savedAt: 1, profile: { name: "Asha" }, settings: {}, days: {}, blocks: {} });
  for (let i = 1; i <= 5; i++) { const f = b.before(`2.${i}.0`, text); fs.utimesSync(f, i, i); }
  assert.deepEqual(fs.readdirSync(b.main).sort(), ["planner-2027-before-2.3.0.json", "planner-2027-before-2.4.0.json", "planner-2027-before-2.5.0.json"]);
  const x = JSON.parse(fs.readFileSync(path.join(b.main, "planner-2027-before-2.5.0.json"), "utf8")); assert.equal(x.app, "planner-2027"); assert.equal(x.state.profile.name, "Asha");
  assert.equal(b.before("3.0.0", "{}"), "");
  fs.rmSync(b.main, { recursive: true }); fs.writeFileSync(b.main, "in the way"); assert.equal(path.dirname(b.before("3.0.0", text)), b.spare);
  fs.rmSync(b.spare, { recursive: true }); fs.writeFileSync(b.spare, "in the way"); assert.throws(() => b.before("3.0.0", text));
});
