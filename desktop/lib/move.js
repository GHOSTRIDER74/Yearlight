"use strict";
/* Version 1 was called "2027 Planner" and kept everything in folders of that name. Yearlight has folders of its own, so on its
   first start it copies the planner, the settings and the backups across. Plain Node with no Electron in it, so it can be tested.

   The old folders are only ever read.
   Every copy is read back and compared before it gets its real name, so a crash leaves a whole file or none.
   planner.json is copied last: as long as it is missing, the next start simply does all of it again.
   moved.json remembers which old planner was looked at, and how far it was. If the old app is used again later, its newer data
   comes across too, but only while this one has not been used itself. After that each keeps its own, and the page says so. */
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { look, later, writeNow, renameNow } = require("./files.js");

const PLANNER = "planner.json", PREVIOUS = "planner.previous.json", SETTINGS = "app-settings.json", NOTE = "moved.json";
/* The browser part's own copy of the planner, with the "copies to go back to" */
const STORAGE = path.join("Browser", "Local Storage");
const DATABASE = path.join("Browser", "IndexedDB");
const BACKUP = /^planner-2027-backup-\d{4}-\d{2}-\d{2}(?:-other(?:-\d+)?)?\.json$/;

const hash = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const read = file => { try { return fs.readFileSync(file); } catch (e) { if (e.code === "ENOENT" || e.code === "ENOTDIR") return null; throw e; } };
const lookAt = bytes => bytes && look(bytes.toString("utf8"));
const there = file => { try { fs.statSync(file); return true; } catch (e) { if (e.code === "ENOENT" || e.code === "ENOTDIR") return false; throw e; } };
function noteIn(dir) { try { const x = JSON.parse(fs.readFileSync(path.join(dir, NOTE), "utf8")); return x && typeof x === "object" ? x : {}; } catch { return {}; } }
function addNote(dir, more) { writeNow(path.join(dir, NOTE), JSON.stringify({ ...noteIn(dir), ...more })); }

/* Is an app open that keeps its data in this folder? Copied now, the last things typed there would be missing.
   Windows: its lock file cannot be opened while it runs. Linux: the lock is a link that names the computer and the process, and
   stays behind after a crash, so the process is looked at too. */
const STILL_OPEN = "STILL_OPEN", HELD = new Set(["EPERM", "EACCES", "EBUSY"]);
function inUse(dir, system = process.platform, command = pid => fs.readFileSync(`/proc/${pid}/cmdline`, "utf8")) {
  if (system === "win32") try { fs.closeSync(fs.openSync(path.join(dir, "lockfile"), "r+")); return false; } catch (e) { return HELD.has(e.code); }
  try {
    const held = fs.readlinkSync(path.join(dir, "SingletonLock")), cut = held.lastIndexOf("-");
    return held.slice(0, cut) === os.hostname() && command(Number(held.slice(cut + 1))).includes("planner-2027");
  } catch { return false; }
}

/* Writes under a passing name, reads it back, and only then gives it its real name */
function put(file, bytes, io = {}) {
  const tmp = `${file}.moving`;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  try {
    (io.write || writeNow)(tmp, bytes);
    if (hash(fs.readFileSync(tmp)) !== hash(bytes)) throw Object.assign(new Error("The copy did not match the original"), { code: "MISMATCH" });
    renameNow(tmp, file);
  } catch (e) { fs.rmSync(tmp, { force: true }); throw e; }
}

/* The browser storage is a small folder. All of it or nothing: half of it would be read as damaged. */
function putStorage(from, to, io, must = false) {
  const target = path.join(to, STORAGE), tmp = `${target}.moving`;
  fs.rmSync(tmp, { recursive: true, force: true });
  if (fs.existsSync(target) || !fs.existsSync(path.join(from, STORAGE))) return;
  const walk = (a, b) => {
    fs.mkdirSync(b, { recursive: true });
    for (const x of fs.readdirSync(a, { withFileTypes: true })) {
      if (x.isDirectory()) walk(path.join(a, x.name), path.join(b, x.name));
      else if (x.isFile() && x.name !== "LOCK") put(path.join(b, x.name), fs.readFileSync(path.join(a, x.name)), io);
    }
  };
  try { walk(path.join(from, STORAGE), tmp); renameNow(tmp, target); }
    catch (e) { fs.rmSync(tmp, { recursive: true, force: true }); if (must) throw e; }   /* otherwise the planner file holds the same planner */
}

/* The planner and the settings. Must run before anything else opens the new folder. Throws when the old planner is there but
   could not be brought across, or when the old app is still open: then the app must not start with an empty one.
   { did: "nothing" }   there is no old planner, or it was looked at before
   { did: "copied" }    it is here now
   { did: "replaced" }  the old one was newer, and this one was empty or had only been looked at. It is kept as planner.before-move-*.json
   { did: "kept" }      this one was newer
   { did: "apart" }     the old one was newer, but this one has been used too, so it stays. The page says where the other one is. */
const LOOKED = 3;                                              /* opening a planner saves it once or twice by itself */
function moveData({ from, to, now = Date.now, io, open = inUse }) {
  const closed = () => { if (open(from)) throw Object.assign(new Error("The old version is still open"), { code: STILL_OPEN }); };
  const raw = read(path.join(from, PLANNER)), prev = read(path.join(from, PREVIOUS)), source = raw || prev, note = noteIn(to);
  const bringSettings = () => { const x = read(path.join(from, SETTINGS)); if (x && !fs.existsSync(path.join(to, SETTINGS))) put(path.join(to, SETTINGS), x, io); };
  if (!source) {
    /* When the old app could not write its file, the browser part holds the only planner. Nothing here may have begun yet. */
    if (note.seen || !there(path.join(from, STORAGE)) || [STORAGE, PLANNER, PREVIOUS].some(x => there(path.join(to, x)))) return { did: "nothing" };
    closed(); bringSettings(); putStorage(from, to, io, true); addNote(to, { seen: "storage", at: now(), backups: false }); return { did: "copied" };
  }
  const seen = hash(source); if (note.seen === seen) return { did: "nothing" };

  const here = read(path.join(to, PLANNER)), old = lookAt(raw) || lookAt(prev), mine = lookAt(here) || lookAt(read(path.join(to, PREVIOUS)));
  const newer = (a, b) => !!a && (!b || (a.used !== b.used ? a.used : later(a, b)));   /* an empty planner never wins over one with something in it */
  /* A planner.json that cannot be read counts as used, whatever its previous copy says: that one is as old as the last start, and
     right after the move it is the copied planner itself. The work finds its own way back: files.js, and the page's own storage. */
  /* Fewer saves than the copy that came here means that this one was begun afresh, and somebody has worked on it since. */
  const looked = mine && mine.rev <= note.rev + LOOKED && !(here && mine.rev < note.rev);
  const used = here && !lookAt(here) ? true : !!mine && mine.used && !looked;
  const wins = here ? newer(old, mine) : !newer(mine, old);
  if (!wins || used) { addNote(to, { seen, at: now(), backups: false }); return { did: wins ? "apart" : "kept" }; }
  closed();
  if (old) addNote(to, { rev: old.rev });                      /* first, so that what a stopped copy leaves here is not taken for somebody's work */

  const stamp = `before-move-${now()}`;
  if (here) {
    put(path.join(to, `planner.${stamp}.json`), here, io);
    /* The page trusts its own storage when that has seen more changes than the file, so it is put aside first */
    for (const x of [STORAGE, DATABASE]) if (fs.existsSync(path.join(to, x))) renameNow(path.join(to, x), path.join(to, `${x} ${stamp}`));
  }
  putStorage(from, to, io); bringSettings();
  if (prev) put(path.join(to, PREVIOUS), prev, io);
  closed();                                                    /* or the last things typed there came too late */
  if (raw) put(path.join(to, PLANNER), raw, io);               /* a damaged one too: files.js knows how to go back to a good copy */
  else if (here) fs.rmSync(path.join(to, PLANNER));            /* kept above. Only the old previous copy is good. */
  addNote(to, { seen, at: now(), backups: false });
  return { did: here ? "replaced" : "copied" };
}

/* The old planner for somebody who wants to see it after all, as { file, text }. The old app may have been removed by then, and
   only its folder is left. Null when there is none that can be read. */
function oldPlanner(from) {
  for (const n of [PLANNER, PREVIOUS]) { const file = path.join(from, n), x = read(file); if (lookAt(x)) return { file, text: x.toString("utf8") }; }
  return null;
}

/* The backups, one after the other without holding the app up: a file that lives only in the cloud can take a while.
   pairs: [[old folder, new folder], ...]. A file that is already there is never written over: when an old one of the same day
   has seen more changes, it is kept beside it. What could not be read is tried again at the next start. */
async function moveBackups({ pairs, to, io }) {
  const got = { copied: 0, missed: 0 };
  if (noteIn(to).backups === true) return got;
  for (const [from, dir] of pairs) {
    let names;
    try { names = (await fs.promises.readdir(from)).filter(n => BACKUP.test(n)).sort(); } catch (e) { if (e.code !== "ENOENT") got.missed++; continue; }
    for (const name of names) try {
      const bytes = await fs.promises.readFile(path.join(from, name)), at = await fs.promises.stat(path.join(from, name));
      const file = freeName(dir, name, bytes); if (!file) continue;
      put(file, bytes, io); got.copied++;                      /* looked up and written without a pause, so today's own backup cannot come in between */
      try { fs.utimesSync(file, at.atime, at.mtime); } catch { /* only the date shown in the folder */ }
    } catch { got.missed++; }
  }
  if (!got.missed) try { fs.mkdirSync(to, { recursive: true }); addNote(to, { backups: true }); } catch { /* looked at again next time */ }
  return got;
}
const inside = bytes => { try { return look(JSON.stringify(JSON.parse(bytes.toString("utf8")).state)); } catch { return null; } };
/* Where a backup should go, or null when there is nothing to do */
function freeName(dir, name, bytes) {
  const there = read(path.join(dir, name)); if (!there) return path.join(dir, name);
  if (there.equals(bytes)) return null;
  const a = inside(bytes), b = inside(there); if (!a || (b && b.rev >= a.rev && b.savedAt >= a.savedAt)) return null;
  const stem = name.replace(/(?:-other(?:-\d+)?)?\.json$/, "");
  for (let i = 1; ; i++) { const other = path.join(dir, `${stem}-other${i > 1 ? `-${i}` : ""}.json`), x = read(other); if (!x) return other; if (x.equals(bytes)) return null; }
}

/* "Start with my computer" was an entry named after the old app. If it was on, the new app takes its place, and the old entry goes.
   run(...args) asks Windows' reg.exe and gives back its answer, or null. turnOn() makes the new entry and says whether that worked.
   now: the new name. An entry that is there already stays as it is, because it may have been switched off since.
   False means that it has to be tried again at the next start. */
const RUN = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run", APPROVED = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run";
async function moveLogin({ windows, name, now, dir, run, turnOn }) {
  if (windows) {
    if (await run("query", RUN, "/v", name) === null) return true;
    const state = /REG_BINARY\s+([0-9a-f]{2})/i.exec(await run("query", APPROVED, "/v", name) || "");   /* an odd first number: switched off in Task Manager */
    if (!(state && parseInt(state[1], 16) % 2) && await run("query", RUN, "/v", now) === null && !turnOn()) return false;
    await run("delete", APPROVED, "/v", name, "/f");
    return await run("delete", RUN, "/v", name, "/f") !== null;
  }
  const file = path.join(dir, "planner-2027.desktop"); let text;
  try { text = fs.readFileSync(file, "utf8"); } catch (e) { return e.code === "ENOENT"; }
  if (!/^Name=2027 Planner$/m.test(text)) return true;         /* not ours */
  if (!/^(?:Hidden=true|X-GNOME-Autostart-enabled=false)/m.test(text) && !fs.existsSync(path.join(dir, "yearlight.desktop")) && !turnOn()) return false;
  try { fs.rmSync(file); return true; } catch { return false; }
}

module.exports = { moveData, moveBackups, moveLogin, oldPlanner, inUse, STILL_OPEN };
