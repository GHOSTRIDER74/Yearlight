"use strict";
/* Runs main.js and preload.js with a stand-in for Electron, so that the wiring is tried without a window: what comes across at the
   first start, what the page is told, and what it may ask. What only real Electron can show is in TEST-ON-WINDOWS.md. */
const test = require("node:test"), assert = require("node:assert/strict"), { EventEmitter } = require("node:events"), { spawn } = require("node:child_process"), fs = require("node:fs"), Module = require("node:module"), os = require("node:os"), path = require("node:path");

/* ---- in a process of its own: node main.test.js run ---- */
if (process.argv[2] === "run") {
  const root = path.join(__dirname, ".."), paths = {}, calls = { external: [], quit: 0, login: [] }, handlers = {}, listeners = {}, events = []; let shortcut;
  if (process.env.HIDDEN) process.argv.push("--hidden");
  const app = Object.assign(new EventEmitter(), {
    isPackaged: false, commandLine: { hasSwitch: () => false, appendSwitch() {} }, setName() {}, setAppUserModelId(x) { calls.id = x; }, getPath: k => paths[k] || path.join(process.env.PLANNER_DATA_DIR, "real", k), setPath(k, v) { paths[k] = v; },
    getVersion: () => require("../package.json").version, getAppPath: () => root, enableSandbox() {}, requestSingleInstanceLock: () => true, hasSingleInstanceLock: () => true, isReady: () => true, whenReady: () => Promise.resolve(), quit() { calls.quit++; }, setLoginItemSettings(x) { calls.login.push(x); }, getLoginItemSettings: () => ({ launchItems: [] }), setToastActivatorCLSID() {},
  });
  const loose = () => new Proxy(function () {}, { get: (_t, k) => k === "then" ? undefined : k === Symbol.toPrimitive ? () => "" : loose(), apply: () => loose(), construct: () => loose() });
  class BrowserWindow extends EventEmitter {
    constructor(o) { super(); calls.title = o.title; calls.painted = o.paintWhenInitiallyHidden; const wc = this.webContents = Object.assign(new EventEmitter(), { getURL: () => "app://planner/",
      send: (_n, m) => { events.push(m); if (m.type === "flush") {
      if (process.env.LATE) listeners.save({ sender: wc, senderFrame: { parent: null, url: "app://planner/" } }, process.env.LATE);
      listeners.answer({ sender: wc }, m.id, true); } }, setZoomLevel() {} });
      BrowserWindow.last = this; }
    loadURL() {} isMinimized() { return false; } isVisible() { return true; } isFocused() { return true; } show() {} focus() {} hide() {} setAlwaysOnTop() {} setVisibleOnAllWorkspaces() {} close() { this.emit("close", { preventDefault() {} }); } getNormalBounds() { return {}; }
  }
  const electron = {
    app, BrowserWindow, Menu: loose(), Notification: { isSupported: () => false }, Tray: class { constructor() { throw new Error("none"); } },
      nativeImage: loose(), session: { defaultSession: new Proxy({}, { get: (_t, k) => k === "on" ? (n, f) => { listeners[n] = f; } : loose() }) },
      protocol: { registerSchemesAsPrivileged() {}, handle() { calls.raised = true; } },
    dialog: { showMessageBoxSync: o => { calls.dialog = o.message; return 1; } }, globalShortcut: { register: (_keys, f) => { shortcut = f; return true; }, unregisterAll() {}, isRegistered: () => true }, powerMonitor: new EventEmitter(), screen: { getAllDisplays: () => [], getPrimaryDisplay: () => ({ workArea: { x: 0, y: 0, width: 1400, height: 900 } }) },
    shell: { openExternal: async u => { calls.external.push(u); } }, ipcMain: { on: (n, f) => { listeners[n] = f; }, handle: (n, f) => { handlers[n] = f; } },
  };
  const load = Module._load; Module._load = (name, ...rest) => name === "electron" ? electron : load(name, ...rest);
  (async () => {
    require("../main.js");
    for (let i = 0; i < 100 && !BrowserWindow.last && !calls.quit; i++) await new Promise(done => setTimeout(done, 50));
    const out = { calls };
    if (BrowserWindow.last) {
      const wc = BrowserWindow.last.webContents, from = url => ({ sender: wc, senderFrame: { parent: null, url } }), real = from("app://planner/"), e = { ...real };
      listeners.start(e); out.start = e.returnValue; listeners.ready(real);
      out.demo = await handlers.update(from("app://planner/?demo"), "check"); out.stranger = await handlers.update(from("https://evil.example/"), "page");
      out.odd = await handlers.update(real, "https://evil.example/");
      for (const step of JSON.parse(fs.readFileSync(process.env.STEPS, "utf8"))) { await (handlers[step[0]] || listeners[step[0]])(real, ...step.slice(1));
        await new Promise(done => setTimeout(done, step[0] === "save" ? 251 : 400)); }
      out.saved = [`planner.json`, `sky.png`, `yearlight-calendar-2027-01-05.ics`, `run.exe`].filter(name => { let to = ""; listeners["will-download"]({ preventDefault() {} }, Object.assign(new EventEmitter(), { getURL: () => "blob:app://planner/1", getFilename: () => name, setSavePath(x) { to = x; }, cancel() {} })); return to === path.join(paths.downloads, name); });
      out.other = handlers.other ? await handlers.other(real) : "no such thing"; out.settings = await handlers.settings(real); const again = { ...real }; listeners.start(again); out.again = again.returnValue.news;
      if (process.env.QUICK) {
        shortcut(); const box = BrowserWindow.last; out.quick = { title: calls.title, kept: false }; box.emit("page-title-updated", { preventDefault() { out.quick.kept = true; } }, "Yearlight"); }
      if (process.env.LAST) {
        listeners.save(real, process.env.LAST); BrowserWindow.last.close(); for (let i = 0; i < 100 && !calls.quit; i++) await new Promise(done => setTimeout(done, 5));
        out.disk = fs.readdirSync(paths.userData).filter(n => /^planner\.json/.test(n)).map(n => [n, fs.readFileSync(path.join(paths.userData, n), "utf8")]); }
      else listeners.leave(real); await new Promise(done => setTimeout(done, 400));
    }
    out.events = events.filter(m => m.type === "update").map(m => m.view); process.stdout.write(`OUT${JSON.stringify(out)}\n`, () => process.exit(0));   /* only once it is sent: Linux takes 146 KB at a time, and half a planner can be in it */
  })();
} else {
  const { fake } = require("./fake-releases.js");
  const planner = (rev, name) => JSON.stringify({ v: 2, rev, savedAt: rev * 1000, profile: { name, created: "2026-12-30" }, settings: {}, days: {}, blocks: {} });
  const write = (f, x) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, x); };
  const room = t => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), "planner-main-")); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); return dir; };
  const run = async (dir, steps = [], env = {}) => {
    const file = path.join(dir, "steps.json"); write(file, JSON.stringify(steps));   /* in a file: Linux takes no setting this long (E2BIG) */
    const p = spawn(process.execPath, [__filename, "run"], { env: { ...process.env, NODE_TEST_CONTEXT: "", PLANNER_DATA_DIR: dir, STEPS: file, ...env } }); let out = "", err = "";
    p.stdout.on("data", x => { out += x; }); p.stderr.on("data", x => { err += x; }); await new Promise(done => p.on("close", done));
    const line = out.split("\n").find(x => x.startsWith("OUT")); assert.ok(line, err || out); assert.equal(err, ""); return JSON.parse(line.slice(3));
  };

  test("the first start after 1.0.0 shows the old planner, tells the news once, and keeps the app id", async t => {
    const dir = room(t); write(path.join(dir, "data", "planner.json"), planner(9, "Asha")); write(path.join(dir, "documents", "2027 Planner", "planner-2027-backup-2026-12-29.json"), `{"app":"planner-2027","state":${planner(8, "Asha")}}`);
    write(path.join(dir, "autostart", "planner-2027.desktop"), "[Desktop Entry]\nName=2027 Planner\nX-GNOME-Autostart-enabled=true\n");
    const a = await run(dir, [["update", "seen"]]);
    assert.equal(a.calls.id, "local.planner2027"); assert.equal(a.calls.title, "Yearlight"); assert.equal(JSON.parse(a.start.text).profile.name, "Asha"); assert.deepEqual(a.start.news, { from: "1.0.0", moved: true });
    assert.equal(a.again, null); assert.equal(a.start.settings.updates.auto, null); assert.equal(a.start.settings.updates.how, "page");
    assert.ok(fs.existsSync(path.join(dir, "documents", "Yearlight", "planner-2027-backup-2026-12-29.json"))); assert.ok(fs.existsSync(path.join(dir, "data", "planner.json")));
    if (process.platform === "linux") assert.deepEqual(fs.readdirSync(path.join(dir, "autostart")), ["yearlight.desktop"]);
    assert.equal((await run(dir)).start.news, null);
  });

  test("the news waits until somebody has seen it, however often the app starts in the background before that", async t => {
    const dir = room(t), news = { from: "1.0.0", moved: true }; write(path.join(dir, "data", "planner.json"), planner(9, "Asha"));
    for (let i = 0; i < 3; i++) { const a = await run(dir, [], { HIDDEN: "1" }); assert.deepEqual(a.start.news, news); assert.equal(a.calls.painted, false); }   /* the page must know that it is not on the screen: it shows the news as soon as it thinks it is */
    const a = await run(dir, [["update", "seen"]]); assert.deepEqual(a.start.news, news); assert.equal(a.calls.painted, true); assert.equal((await run(dir)).start.news, null);
  });

  test("every kind of file the page makes can be saved, calendar files too, and nothing else", async t => {
    assert.deepEqual((await run(room(t))).saved, ["planner.json", "sky.png", "yearlight-calendar-2027-01-05.ics"]);
  });

  test("the quick add box keeps a name of its own, which a screen reader says when it opens", async t => {
    const dir = room(t); write(path.join(dir, "yearlight", "planner.json"), planner(5, "Asha"));
    assert.deepEqual((await run(dir, [], { QUICK: "1" })).quick, { title: "Yearlight: quick add", kept: true });
  });

  test("a new planner has no news, and nothing goes out unless it was turned on or asked for", async t => {
    const s = await fake({ latest: "9.0.0" }); t.after(s.close); const dir = room(t), env = { PLANNER_UPDATE_HOME: s.home };
    const a = await run(dir, [], env); assert.equal(a.start.news, null); assert.equal(s.asked.length, 0); assert.equal(a.demo, null); assert.equal(a.stranger, null); assert.deepEqual(a.calls.external, []);
    const b = await run(dir, [["update", "check"], ["update", "install"], ["update", "page"]], env); assert.equal(b.settings.updates.found, "9.0.0"); assert.equal(s.asked.length, 1); assert.deepEqual(b.calls.external, [`${s.home}/releases/tag/v9.0.0`]);
    const c = await run(dir, [["set", "updates", true], ["set", "updates", true]], env); assert.equal(c.settings.updates.auto, true); assert.equal(s.asked.length, 1);   /* already looked today */
  });

  test("when the old planner cannot be read the app says so and closes, instead of starting empty", async t => {
    const dir = room(t); fs.mkdirSync(path.join(dir, "data", "planner.json"), { recursive: true }); const a = await run(dir);
    assert.match(a.calls.dialog, /could not be brought across/); assert.equal(a.start, undefined);
      assert.equal(a.calls.raised, undefined);   /* or the browser part would begin a storage of its own before Try again */
    assert.equal(fs.existsSync(path.join(dir, "yearlight", "planner.json")), false);
  });

  test("while the old app is open the new one waits and says why", { skip: process.platform !== "win32" && "move.test.js tries it for Linux" }, async t => {
    const dir = room(t), lock = path.join(dir, "data", "lockfile"); write(path.join(dir, "data", "planner.json"), planner(9, "Asha")); write(lock, "");
    const fd = fs.openSync(lock, fs.constants.O_RDWR | 0x10000000); let a; try { a = await run(dir); } finally { fs.closeSync(fd); }
    assert.match(a.calls.dialog, /2027 Planner is still open/); assert.equal(fs.existsSync(path.join(dir, "yearlight", "planner.json")), false);
      assert.equal(JSON.parse((await run(dir)).start.text).profile.name, "Asha");
  });

  test("when both apps have been used, the page hears that the newer old planner was left where it is", async t => {
    const dir = room(t); write(path.join(dir, "data", "planner.json"), planner(9, "Asha")); write(path.join(dir, "yearlight", "planner.json"), planner(5, "Maya"));
    const a = await run(dir); assert.equal(a.start.apart, true); assert.equal(JSON.parse(a.start.text).profile.name, "Maya"); assert.equal(a.start.other, path.join(dir, "data", "planner.json")); assert.equal(JSON.parse(a.other.text).profile.name, "Asha");
    const b = await run(dir); assert.deepEqual([b.start.apart, b.start.other, b.other], [false, "", null]);
  });

  test("a window closed in the middle of a save: the last words are in the file, and it is whole", async t => {
    const dir = room(t), big = rev => JSON.stringify({ ...JSON.parse(planner(rev, "Asha")), later: { a: { id: "a", title: "x".repeat(3e6) } } });
    /* the first text is being written while the second comes and the window closes, and the page hands over a third as it goes */
    fs.mkdirSync(path.join(dir, "yearlight"), { recursive: true });
    const a = await run(dir, [["save", big(1)]], { LAST: planner(2, "Asha"), LATE: planner(3, "Asha B") });
    const x = JSON.parse(a.disk.find(([n]) => n === "planner.json")[1]); assert.deepEqual([x.rev, x.profile.name], [3, "Asha B"]);
    /* half a file beside it may be left when the app goes that fast: the next start clears it away and never reads it */
    assert.equal(JSON.parse((await run(dir)).start.text).rev, 3); assert.deepEqual(fs.readdirSync(path.join(dir, "yearlight")).filter(n => /^planner\.json/.test(n)), ["planner.json"]);
  });

  test("the bridge lets only the known words through", () => {
    const sent = []; let desk; const load = Module._load;
    Module._load = (name, ...rest) => name === "electron" ? { contextBridge: { exposeInMainWorld: (_n, x) => { desk = x; } }, ipcRenderer: { on() {}, send() {}, sendSync() {}, invoke: (...a) => { sent.push(a); } } } : load(name, ...rest);
    try { require("../preload.js"); } finally { Module._load = load; }
    for (const x of ["check", "install", "stop", "page", "seen"]) desk.update(x);
    for (const x of ["https://evil.example/", "2.1.0", "", null, undefined, { what: "check" }, ["check"]]) assert.throws(() => desk.update(x));
    assert.equal(sent.length, 5); desk.set("updates", true); assert.throws(() => desk.set("updateFound", "9.9.9")); assert.throws(() => desk.set("updates", {}));
  });
}
