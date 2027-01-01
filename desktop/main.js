"use strict";
/* Yearlight, the desktop app around planner.html.
   The page does everything a planner does. This side gives it what a browser cannot: a window of its own, a real file and
   daily backups, notifications that work while it is hidden, a tray icon, a shortcut that works everywhere.

   lib/shield.js     the private address, the network and navigation locks
   lib/files.js      the planner file and the backups
   lib/alarms.js     when a notification is due
   lib/prefs.js      settings of the app itself
   lib/autostart.js  starting with the computer
   lib/toast.js      what Windows needs before it shows a notification
   lib/move.js       bringing the data of the old app, "2027 Planner", across
   lib/update.js     new versions: the only thing here that uses the network */
const fs = require("node:fs");
const path = require("node:path");
const { execFile } = require("node:child_process");
const { app, BrowserWindow, Menu, Notification, Tray, dialog, globalShortcut, ipcMain, nativeImage, powerMonitor, screen, shell } = require("electron");
const shield = require("./lib/shield.js");
const { PlannerFile, Backups, LIMIT } = require("./lib/files.js");
const { Alarms } = require("./lib/alarms.js");
const { Prefs, goodKeys, FIRST_KEYS } = require("./lib/prefs.js");
const { autostart, single } = require("./lib/autostart.js");
const { toast } = require("./lib/toast.js");
const { moveData, moveBackups, moveLogin, oldPlanner, STILL_OPEN } = require("./lib/move.js");
const { Releases, Updater, isNewer, wayFor, launch } = require("./lib/update.js");

/* The app id stays what it was in version 1: Windows and the installer know the app by it */
const NAME = "Yearlight", WAS = "2027 Planner", ID = "local.planner2027", WINDOWS = process.platform === "win32";
const PAGE = app.isPackaged ? path.join(__dirname, "planner.html") : path.join(__dirname, "..", "planner.html");
const NIGHT = "#060a13", BAR = 36;

/* ---- where things live ----
   Tests set PLANNER_DATA_DIR, and then everything, Documents and Downloads included, stays inside that folder. */
const ROOM = path.isAbsolute(process.env.PLANNER_DATA_DIR || "") ? path.resolve(process.env.PLANNER_DATA_DIR) : null;
const DATA = ROOM ? path.join(ROOM, "yearlight") : path.join(app.getPath("appData"), NAME), OLD = ROOM ? path.join(ROOM, "data") : path.join(app.getPath("appData"), WAS);   /* version 1 used "data" in a test folder, so an upgrade can be tried there */
app.setName(NAME); app.setAppUserModelId(ID);
fs.mkdirSync(DATA, { recursive: true });
app.setPath("userData", DATA); app.setPath("sessionData", path.join(DATA, "Browser"));   /* the browser part keeps its many files in a folder of its own */
if (ROOM) for (const k of ["documents", "downloads"]) { const dir = path.join(ROOM, k); fs.mkdirSync(dir, { recursive: true }); app.setPath(k, dir); }
const bare = ["no-sandbox", "disable-seccomp-filter-sandbox", "disable-namespace-sandbox", "single-process"].some(s => app.commandLine.hasSwitch(s));          /* asked before the next line, which hides the switch although it already had its effect */
shield.early();
const first = !bare && app.requestSingleInstanceLock();        /* asked before anything is moved, so two starts at once cannot get in each other's way */

/* The data of "2027 Planner" comes across before anything here is opened. A failure is shown once the app can show something. */
let moved = null, moveTrouble = null;
function bring() { try { moved = moveData({ from: OLD, to: DATA }); moveTrouble = null; } catch (e) { moveTrouble = e; } }
if (first) bring();

const prefs = new Prefs(path.join(DATA, "app-settings.json"));
const backups = new Backups(path.join(app.getPath("documents"), NAME), path.join(DATA, "Backups"));
/* Both have been used: the page may show the old one, but only while that is what this start found */
const other = () => { try { return moved && moved.did === "apart" ? oldPlanner(OLD) : null; } catch { return null; } };
const pairs = [[path.join(app.getPath("documents"), WAS), backups.main], [path.join(OLD, "Backups"), backups.spare]];
const file = new PlannerFile(DATA, e => tell({ type: "trouble", text: e ? troubleText(e) : "" }));
const loginDir = ROOM ? path.join(ROOM, "autostart") : path.join(app.getPath("appData"), "autostart"), named = name => ROOM ? `${name} test` : name;
const login = autostart(named(NAME), loginDir);
const toasts = toast(NAME, WAS, ID);
const troubleText = e => `The planner could not write its file in ${DATA} (${e.code || e.message}). What you enter is still saved inside the app. Export a copy to be safe.`;
const today = () => { const d = new Date(), p = n => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };

let win = null, quick = null, tray = null;
let ready = false;                                             /* the planner itself is open in the window and listening */
let leaving = false, settled = false, started = null, keysOk = true, lastDownload = null;
let now = { next: "", water: "", focus: "" };                  /* what the tray menu says */

/* ==================================================================
   TALKING TO THE PAGE
   ================================================================== */
const waiting = new Map(), queue = []; let asked = 0;
function tell(message) { if (win && ready) win.webContents.send("event", message); }
/* Asks the page something and waits for its answer. Null when it does not answer in time. */
function ask(type, ms, more = {}) {
  if (!win || !ready) return Promise.resolve(null);
  const id = ++asked;
  return new Promise(done => { const t = setTimeout(() => { waiting.delete(id); done(null); }, ms); waiting.set(id, x => { clearTimeout(t); waiting.delete(id); done(x); }); tell({ type, id, ...more }); });
}
/* From the tray or a notification: if the sample planner is open, go back to the real one first */
function order(message) { if (ready) { tell(message); return; } queue.push(message); if (win && shield.placeOf(win.webContents.getURL()) !== "real") win.loadURL(shield.HOME); }

/* ---- new versions ----
   Tests may put a server on this computer in place of GitHub, and only together with a data folder of their own. */
const releases = new Releases(ROOM && process.env.PLANNER_UPDATE_HOME ? { home: process.env.PLANNER_UPDATE_HOME } : {});
const updater = new Updater({
  current: app.getVersion(), dir: path.join(DATA, "Updates"), keep: prefs, releases, changed: view => tell({ type: "update", view }),
  how: wayFor({ platform: process.platform, packaged: app.isPackaged, single: !!single, installed: fs.existsSync(path.join(path.dirname(process.execPath), `Uninstall ${NAME}.exe`)) }),
  /* Everything typed so far is written, and a copy of it is put beside the daily backups */
  async before(version) {
    if (await ask("flush", 3000) === null && ready) throw new Error("The page did not answer, so its last changes may be missing");
    if (!file.flush()) throw file.trouble || new Error("The planner file could not be written");
    if (file.text) backups.before(version, file.text);
    prefs.flush();
  },
  /* The installer closes what is still open, puts the new version in the same folder and starts it */
  async run(setup) {
    await launch(setup);
    setTimeout(leave, 200);                                    /* the page can still say what is happening */
  },
});
/* What is new, for somebody who had an earlier version. A new planner has no news. It is told at every start until it was seen. */
function news(had) {
  if (moved && moved.did === "copied") prefs.set("moved", true);
  const was = prefs.get("version"), now = app.getVersion(), from = was || (had ? "1.0.0" : now);
  if (isNewer(now, from)) return { from, moved: prefs.get("moved") };
  prefs.set("version", now); return null;
}

/* Who is asking: "real", "other", "quick", or null for anything that should not be asking at all */
function sender(e) {
  const f = e.senderFrame; if (!f || f.parent) return null;
  const place = shield.placeOf(f.url), wc = e.sender;
  if (win && wc === win.webContents) return place === "quick" ? null : place;
  return quick && wc === quick.webContents && place === "quick" ? "quick" : null;
}
const on = (name, who, fn) => ipcMain.on(name, (e, ...a) => { if (who === sender(e)) fn(...a); });
const handle = (name, who, fn) => ipcMain.handle(name, (e, ...a) => who === sender(e) ? fn(...a) : null);

function settings() {
  const last = backups.list()[0];
  return {
    tray: { can: !!tray, keep: prefs.get("tray") }, notify: { can: Notification.isSupported(), on: prefs.get("notify") }, autostart: login.get(),
    updates: updater.view(), shortcut: { keys: prefs.get("shortcut"), ok: keysOk }, backups: { dir: backups.dir, spare: backups.dir === backups.spare, day: last ? last.day : "" }, file: file.file,
  };
}

ipcMain.on("start", e => {
  const who = sender(e), about = { version: app.getVersion(), platform: process.platform, wayland: !WINDOWS && process.env.XDG_SESSION_TYPE === "wayland" };
  if (who === "real") {
    const got = started; started = null;                       /* only the first page load hears that a copy had to be used */
    const last = file.text === null ? backups.list()[0] : null;
    e.returnValue = { ...about, text: file.text, from: got ? got.from : "file", news: news(file.text !== null),
      replaced: !!moved && moved.did === "replaced", apart: !!moved && moved.did === "apart", other: other()?.file || "",
      trouble: file.trouble ? troubleText(file.trouble) : "", backup: last ? last.day : "", settings: settings() };
  } else e.returnValue = who === "quick" ? { ...about, text: file.text } : who === "other" ? about : null;
});
on("ready", "real", () => { ready = true; for (const m of queue.splice(0)) tell(m); });
ipcMain.on("answer", (e, id, value) => { const f = waiting.get(id); if (f && win && e.sender === win.webContents) f(value); });

on("save", "real", text => { if (file.save(text)) backups.write(text, today(), 15 * 6e4); });
on("coming", "real", json => {
  if (typeof json !== "string" || json.length > 1e6) return;
  let x; try { x = JSON.parse(json); } catch { return; } if (!x || typeof x !== "object") return;
  alarms.set(x.events); const word = k => typeof x[k] === "string" ? x[k].slice(0, 120) : "", next = { next: word("next"), water: word("water"), focus: word("focus") };
  if (JSON.stringify(next) !== JSON.stringify(now)) { now = next; paintTray(); }
});
on("leave", "real", () => { if (win) win.close(); });

handle("settings", "real", settings);
handle("set", "real", (key, value) => {
  if (key === "tray" || key === "notify") prefs.set(key, value === true);
  else if (key === "autostart") login.set(value === true);
  else if (key === "updates") { prefs.set("updateAuto", value === true); updater.auto(); }
  else if (key === "recording") { if (value === true) globalShortcut.unregisterAll(); else listen(); }   /* while new keys are being chosen, the old ones must reach the page */
  else if (key === "shortcut" && (value === "" || goodKeys(value))) {
    const was = prefs.get("shortcut"); prefs.set("shortcut", value);
    if (!listen()) { prefs.set("shortcut", was); listen(); return { ...settings(), taken: value }; }
  }
  return settings();
});
handle("open", "real", what => {
  if (what === "backups") { fs.mkdirSync(backups.dir, { recursive: true }); return shell.openPath(backups.dir).then(e => !e); }
  if (what === "download" && lastDownload) { shell.showItemInFolder(lastDownload); return true; }
  return false;
});
/* What the page may ask about new versions. Every address is made in lib/update.js. */
handle("update", "real", what => {
  if (what === "check") updater.check(); else if (what === "install") updater.install(); else if (what === "stop") updater.stop();
  else if (what === "seen") { prefs.set("version", app.getVersion()); prefs.set("moved", false); prefs.flush(); }
  else if (what === "page") return shell.openExternal(releases.page(updater.view().found)).then(() => true, () => false);
  return true;
});
/* "Bring my data": the newest export in Downloads is already selected */
handle("pick", "real", async () => {
  const dir = app.getPath("downloads"); let newest = null;
  try { for (const n of fs.readdirSync(dir)) if (/^planner-2027-.*\.json$/.test(n)) { const at = fs.statSync(path.join(dir, n)).mtimeMs; if (!newest || at > newest.at) newest = { at, name: n }; } } catch { /* no such folder: the picker opens somewhere else */ }
  const got = await dialog.showOpenDialog(win, { title: "Choose the file you exported", defaultPath: newest ? path.join(dir, newest.name) : dir, filters: [{ name: "Planner export", extensions: ["json"] }], properties: ["openFile"] });
  if (got.canceled || !got.filePaths[0]) return null;
  const from = got.filePaths[0], name = path.basename(from);
  try { if (fs.statSync(from).size > LIMIT) return { name, error: "That file is too large to be a planner export." }; return { name, text: fs.readFileSync(from, "utf8") }; } catch { return { name, error: "That file could not be read." }; }
});
handle("other", "real", () => { const x = other(); return x && { name: WAS, text: x.text }; });
handle("backup", "real", () => { const last = backups.list()[0], text = last && backups.read(last.name); return text ? { name: last.name, text } : null; });

/* ==================================================================
   THE WINDOW
   ================================================================== */
/* Where it was last time, if that is still on a screen */
function place() {
  const b = prefs.get("bounds");
  if (b && screen.getAllDisplays().some(({ workArea: w }) => b.x + b.width > w.x + 120 && b.x < w.x + w.width - 120 && b.y > w.y - 12 && b.y < w.y + w.height - 60)) return b;
  const w = screen.getPrimaryDisplay().workArea, width = Math.min(1440, Math.round(w.width * .92)), height = Math.min(900, Math.round(w.height * .94));
  return { width, height, x: Math.round(w.x + (w.width - width) / 2), y: Math.round(w.y + (w.height - height) / 2) };
}
const guarded = () => ({ preload: path.join(__dirname, "preload.js"), sandbox: true, contextIsolation: true, nodeIntegration: false, nodeIntegrationInWorker: false, nodeIntegrationInSubFrames: false, webviewTag: false, webSecurity: true, spellcheck: false, navigateOnDragDrop: false, devTools: !app.isPackaged, autoplayPolicy: "no-user-gesture-required" });
const picture = name => path.join(__dirname, "icons", name);

function openWindow(hidden) {
  win = new BrowserWindow({
    ...place(), minWidth: 380, minHeight: 540, show: false, backgroundColor: NIGHT, title: NAME, ...(WINDOWS ? {} : { icon: picture("256.png") }),
    paintWhenInitiallyHidden: !hidden,                         /* or the page thinks that somebody is looking: it would paint its sky and show its news to nobody */
    titleBarStyle: "hidden", titleBarOverlay: { color: "#00000000", symbolColor: "#e8f1f2", height: BAR }, webPreferences: guarded(),
  });
  const wc = win.webContents;
  if (!hidden) win.once("ready-to-show", reveal); else if (!tray) wc.once("did-finish-load", () => win.minimize());   /* a page that does not paint is never "ready to show" */
  const moved = () => { if (win && !win.isMinimized() && win.isVisible()) { prefs.set("maximized", win.isMaximized()); if (!win.isFullScreen()) prefs.set("bounds", win.getNormalBounds()); } };
  for (const e of ["resize", "move", "maximize", "unmaximize"]) win.on(e, moved);
  win.on("close", e => { if (leaving) return; e.preventDefault(); closing(); });
  win.on("closed", () => { win = null; ready = false; });
  if (WINDOWS) for (const e of ["query-session-end", "session-end"]) win.on(e, lastWrite);   /* Windows is shutting down: there is no time to ask the page */
  wc.on("did-start-navigation", e => { if (e.isMainFrame && !e.isSameDocument) ready = false; });
  wc.on("did-finish-load", () => wc.setZoomLevel(prefs.get("zoom")));
  wc.on("zoom-changed", (_e, way) => zoom(way === "in" ? .5 : -.5));
  wc.on("before-input-event", (e, i) => {
    if (i.type !== "keyDown") return;
    if (i.key === "F11") { e.preventDefault(); win.setFullScreen(!win.isFullScreen()); } else if (i.control && !i.alt && ["=", "+", "-", "0"].includes(i.key)) { e.preventDefault(); zoom(i.key === "-" ? -.5 : i.key === "0" ? 0 : .5); }
  });
  wc.on("context-menu", (_e, p) => {
    const roles = p.isEditable ? ["cut", "copy", "paste", "selectAll"] : p.selectionText.trim() ? ["copy"] : [];
    if (roles.length) Menu.buildFromTemplate(roles.map(role => ({ role, enabled: role === "selectAll" || p.editFlags[`can${role[0].toUpperCase()}${role.slice(1)}`] }))).popup({ window: win });
  });
  let crashes = [];
  wc.on("render-process-gone", (_e, d) => {
    ready = false; if (leaving || d.reason === "clean-exit") return;
    const t = Date.now(); crashes = crashes.filter(x => t - x < 6e4).concat(t);
    if (crashes.length <= 3) { win.loadURL(shield.HOME); return; }
    dialog.showErrorBox(NAME, `The planner stopped working several times in a row (${d.reason}), so it will close now. Your data is safe in ${DATA}.`); leave();
  });
  win.loadURL(shield.HOME);
}
function zoom(step) { const z = step ? Math.min(4, Math.max(-3, prefs.get("zoom") + step)) : 0; prefs.set("zoom", z); if (win) win.webContents.setZoomLevel(z); }
let shown = false;
function reveal() {
  if (!win) return;
  if (!shown) { shown = true; if (prefs.get("maximized")) win.maximize(); }
  if (win.isMinimized()) win.restore();
  win.show(); win.focus();
}

/* ---- closing and quitting ---- */
async function closing() {
  if (!tray || prefs.get("tray") === false) { leave(); return; }
  if (prefs.get("tray") === true) { win.hide(); return; }
  reveal();                                                    /* the question is inside the window */
  if (await ask("close", 1500) === null) leave();              /* not asked yet: the page asks, and answers with "leave" */
}
function lastWrite() { file.flush(); if (file.text) backups.write(file.text, today()); prefs.flush(); }
async function leave() {
  if (leaving) return; leaving = true;
  updater.end(); await ask("flush", 2000); lastWrite(); settled = true; app.quit();
}
app.on("before-quit", e => { if (!settled) { e.preventDefault(); leave(); } });
app.on("will-quit", () => { if (app.isReady()) globalShortcut.unregisterAll(); if (tray) tray.destroy(); if (app.hasSingleInstanceLock()) toasts.tidy(); });
app.on("window-all-closed", () => app.quit());

/* A file the page made: an export, a calendar file, or the year's sky as a picture */
function download(item) {
  const dir = app.getPath("downloads"), name = path.basename(item.getFilename()).replace(/[<>:"/\\|?*\x00-\x1f]/g, "-") || "planner", dot = name.lastIndexOf("."), [stem, end] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ""];
  if (![".json", ".txt", ".png", ".ics"].includes(end)) { item.cancel(); return; }
  try { fs.mkdirSync(dir, { recursive: true }); } catch { /* the download itself will say so */ }
  let to = path.join(dir, name); for (let i = 2; fs.existsSync(to); i++) to = path.join(dir, `${stem} (${i})${end}`);
  item.setSavePath(to);
  item.once("done", (_e, state) => { const ok = state === "completed"; if (ok) lastDownload = to; tell({ type: "downloaded", ok, name: path.basename(to) }); });
}

/* ==================================================================
   NOTIFICATIONS
   ================================================================== */
const showing = new Set();
const alarms = new Alarms(e => {
  const here = !!win && win.isVisible() && win.isFocused();
  tell({ type: "due", kind: e.kind });                         /* a hidden page is slow to notice by itself */
  if (!prefs.get("notify") || (here && e.kind !== "block")) return;   /* in front of you, the page says it and rings */
  notify(e.title, e.body, e.silent, e.kind === "rest" ? "workout" : e.kind === "block" ? "today" : "focus");
});
function notify(title, body, silent, page) {
  if (!Notification.isSupported()) return;
  if (!WINDOWS) body = String(body || "").replace(/</g, "\u2039");   /* some Linux desktops read tags in this text */
  const n = new Notification({ title, body, silent, ...(WINDOWS ? {} : { icon: picture("128.png") }) }), done = () => showing.delete(n);
  showing.add(n);                                              /* or it is swept away before it is clicked */
  n.on("click", () => { done(); reveal(); order({ type: "go", page }); }); n.on("close", done);
  n.on("failed", () => { done(); if (tray && WINDOWS) tray.displayBalloon({ title, content: body || " ", noSound: silent }); });
  n.show();
}

/* ==================================================================
   TRAY
   ================================================================== */
/* Linux has no single answer to "is there a tray", so ask the desktop whether anything shows tray icons */
function trayWorks() {
  if (WINDOWS) return Promise.resolve(true);
  const probe = (cmd, args) => new Promise(done => execFile(cmd, args, { timeout: 2000 }, (e, out) => done(e ? null : /\btrue\b/.test(out))));
  const watcher = "org.kde.StatusNotifierWatcher", name = "org.freedesktop.DBus", at = "/org/freedesktop/DBus";
  return probe("gdbus", ["call", "--session", "--dest", name, "--object-path", at, "--method", `${name}.NameHasOwner`, watcher])
    .then(x => x !== null ? x : probe("dbus-send", ["--session", "--print-reply", `--dest=${name}`, at, `${name}.NameHasOwner`, `string:${watcher}`])).then(x => x === true);
}
function openTray() {
  try { tray = new Tray(nativeImage.createFromPath(picture(WINDOWS ? "tray.ico" : "tray.png"))); } catch { tray = null; return; }
  tray.on("click", reveal); paintTray();
}
function paintTray() {
  if (!tray) return;
  const item = (label, click, enabled = true) => ({ label, click, enabled }), set = !!now.water, text = s => s.replace(/&/g, "&&");
  tray.setToolTip(now.next ? `${NAME}\n${now.next}`.slice(0, 120) : NAME);
  tray.setContextMenu(Menu.buildFromTemplate([
    item(text(now.next || "Nothing planned yet"), () => { reveal(); order({ type: "go", page: "today" }); }), { type: "separator" },
    item(text(now.water || "Add water"), () => order({ type: "do", what: "water" }), set), item(text(now.focus || "Start focus"), () => order({ type: "do", what: "focus" }), set), { type: "separator" },
    item("Open", reveal), item("Quit", leave),
  ]));
}

/* ==================================================================
   QUICK ADD: a small box over any other app. It only looks things up;
   what you choose is done by the planner itself.
   ================================================================== */
let quickIdle = 0, quickWants = false;
function listen() {
  const take = keys => { try { return globalShortcut.register(keys, quickAdd); } catch { return false; } };
  globalShortcut.unregisterAll();
  if (prefs.get("shortcut") === null) prefs.set("shortcut", FIRST_KEYS.find(take) || FIRST_KEYS[0]);
  const keys = prefs.get("shortcut"); keysOk = !keys || globalShortcut.isRegistered(keys) || take(keys);
  return keysOk;
}
function quickAdd() {
  if (quick && quick.isVisible()) { quickHide(); return; }
  if (!file.text || !JSON.parse(file.text).profile?.created) { reveal(); return; }   /* the planner has not been set up yet */
  clearTimeout(quickIdle); quickWants = true;
  if (quick) { quick.webContents.send("event", { type: "show", text: file.text }); return; }
  quick = new BrowserWindow({ width: 640, height: 76, show: false, frame: false, resizable: false, maximizable: false, minimizable: false, fullscreenable: false, skipTaskbar: true, alwaysOnTop: true, backgroundColor: "#0b131d", title: `${NAME}: quick add`, webPreferences: guarded() });
  quick.setAlwaysOnTop(true, "pop-up-menu"); if (!WINDOWS) quick.setVisibleOnAllWorkspaces(true);
  quick.on("blur", quickHide); quick.on("page-title-updated", e => e.preventDefault()); quick.on("closed", () => { quick = null; });
  quick.webContents.on("render-process-gone", () => { if (quick) quick.destroy(); });
  quick.loadURL(`${shield.HOME}?quick`);
}
function quickHide() {
  if (!quick) return; quickWants = false; if (quick.isVisible()) quick.hide();
  clearTimeout(quickIdle); quickIdle = setTimeout(() => { if (quick && !quick.isVisible()) quick.destroy(); }, 3 * 6e4);   /* give its memory back */
}
/* The box says how tall it is once it has drawn itself, and only then is it shown */
on("size", "quick", height => {
  if (!quick || !Number.isFinite(height)) return;
  const h = Math.round(Math.min(560, Math.max(60, height)));
  if (quick.isVisible()) { const b = quick.getBounds(); if (b.height !== h) quick.setBounds({ ...b, height: h }); return; }
  if (!quickWants) return;
  const w = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea, width = Math.min(640, w.width - 24);
  quick.setBounds({ x: Math.round(w.x + (w.width - width) / 2), y: Math.round(w.y + w.height * .2), width, height: h }); quick.show(); quick.focus();
});
on("hide", "quick", quickHide);
handle("run", "quick", async (words, row) => {
  if (typeof words !== "string" || typeof row !== "string") return null;
  if (!ready) { order({ type: "woke" }); for (let i = 0; i < 50 && !ready; i++) await new Promise(done => setTimeout(done, 100)); }
  const got = await ask("run", 4000, { text: words.slice(0, 600), row: row.slice(0, 300) });
  if (got && got.show) { quickHide(); reveal(); }
  return got && { say: String(got.say || "").slice(0, 300), show: !!got.show };
});

/* ==================================================================
   START
   ================================================================== */
/* "Start with my computer" was an entry of the old name. Looked for at every start, because 1.0.0 may have been used again since. */
function tidyLogin() {
  const reg = path.join(process.env.SystemRoot || "C:\\Windows", "System32", "reg.exe"), run = (...args) => new Promise(done => execFile(reg, args, { windowsHide: true, timeout: 5000 }, (e, out) => done(e ? null : out)));
  return moveLogin({ windows: WINDOWS, name: named(WAS), now: named(NAME), dir: loginDir, run, turnOn: () => login.set(true) }).catch(() => false);
}
/* Never without the sandbox. An AppImage's start script adds this switch by itself on systems that block sandboxes, and
   Ubuntu 24.04 is one of them. So the planner stays shut and says what to do. The .deb brings the permission it needs. */
if (bare) {
  settled = true;
  app.whenReady().then(() => {
    dialog.showMessageBoxSync({ type: "warning", title: NAME, message: `${NAME} did not open, to keep you safe`, detail: !WINDOWS && single
      ? "This computer does not let an AppImage use its safety sandbox. Ubuntu 24.04 and newer work this way.\n\nInstall the .deb file instead. It uses the same data, so nothing is lost."
      : "It was started with its safety sandbox turned off by a switch like --no-sandbox. Start it without that switch.", buttons: ["Close"], noLink: true });
    app.exit(1);
  });
} else if (!first) { settled = true; app.quit(); }
else {
  app.on("second-instance", (_e, argv) => argv.includes("--quick") ? quickAdd() : reveal());
  app.whenReady().then(async () => {
    Menu.setApplicationMenu(null);
    /* Before anything touches the session, because from then on the browser part keeps a storage of its own open */
    while (moveTrouble) {
      const open = moveTrouble.code === STILL_OPEN;
      const again = dialog.showMessageBoxSync({ type: open ? "info" : "error", title: NAME, message: open ? `${WAS} is still open` : `Your planner could not be brought across from ${WAS}`,
        detail: open
        ? `${NAME} is the new name of ${WAS}. It is about to copy your planner, and for that the old version has to be closed.\n\n`
          + `Right-click its icon beside the clock and choose Quit. If there is no icon, close its window. Then choose Try again here.`
        : `${NAME} is the new name of ${WAS}. It copies your planner from ${OLD} the first time it starts, and that did not work:\n\n${moveTrouble.message}\n\n`
          + `Nothing is lost, and the old folder is as it was. Another program may be using the file, or the disk may be full.`,
        buttons: ["Try again", "Quit"], defaultId: 0, cancelId: 1, noLink: true });
      if (again === 1) { settled = true; app.quit(); return; }
      bring(); prefs.load();
    }
    shield.raise(PAGE, download);
    /* The backups follow. Usually that takes a moment, but some may first have to come down from a cloud, and nobody waits for those. */
    await Promise.race([moveBackups({ pairs, to: DATA }).catch(() => {}), new Promise(done => setTimeout(done, 3000))]);
    for (;;) {
      try { started = file.read(backups); break; } catch (e) {
        const again = dialog.showMessageBoxSync({ type: "error", title: NAME, message: "Your planner file could not be opened", detail: `${file.file}\n\n${e.message}\n\nNothing has been changed. Another program may be using the file: close it and try again.`, buttons: ["Try again", "Quit"], defaultId: 0, cancelId: 1, noLink: true });
        if (again === 1) { settled = true; app.quit(); return; }
      }
    }
    if (started && started.from === "copy") file.save(started.text);   /* the planner file is whole again at once, not at the next change */
    if (await trayWorks()) openTray();
    login.refresh(); listen(); tidyLogin();
    openWindow(process.argv.includes("--hidden"));
    for (const e of ["resume", "unlock-screen"]) powerMonitor.on(e, () => { alarms.check(); tell({ type: "woke" }); });
    if (!WINDOWS) powerMonitor.on("shutdown", lastWrite);
    setTimeout(() => { if (file.text) backups.write(file.text, today()); }, 5000);
    setTimeout(() => { if (updater.view().state === "idle") updater.tidy(); }, 9e4); updater.start();   /* the last installer has finished by then */
  });
}
