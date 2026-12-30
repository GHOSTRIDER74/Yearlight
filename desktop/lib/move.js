"use strict";
/* Version 1 was called "2027 Planner" and kept everything in folders of that name. Yearlight has folders of its own, so on its
   first start it copies the planner, the settings and the backups across. Plain Node with no Electron in it, so it can be tested.

   The old folders are only ever read.
   Every copy is read back and compared before it gets its real name, so a crash leaves a whole file or none.
   planner.json is copied last: as long as it is missing, the next start simply does all of it again.
   moved.json remembers which old planner was looked at. If the old app is used again later, its newer data comes across too. */
const crypto = require("node:crypto");
const fs = require("node:fs");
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
function noteIn(dir) { try { const x = JSON.parse(fs.readFileSync(path.join(dir, NOTE), "utf8")); return x && typeof x === "object" ? x : {}; } catch { return {}; } }
function addNote(dir, more) { writeNow(path.join(dir, NOTE), JSON.stringify({ ...noteIn(dir), ...more })); }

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
function putStorage(from, to, io) {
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
  try { walk(path.join(from, STORAGE), tmp); fs.renameSync(tmp, target); } catch { fs.rmSync(tmp, { recursive: true, force: true }); }   /* the planner file holds the same planner */
}

/* The planner and the settings. Must run before anything else opens the new folder. Throws when the old planner is there but
   could not be brought across: then the app must not start with an empty one.
   { did: "nothing" }   there is no old planner, or it was looked at before
   { did: "copied" }    it is here now
   { did: "replaced" }  both had data and the old one was newer. What was here is kept as planner.before-move-*.json
   { did: "kept" }      both had data and this one was newer */
function moveData({ from, to, now = Date.now, io }) {
  const raw = read(path.join(from, PLANNER)), prev = read(path.join(from, PREVIOUS)), source = raw || prev;
  if (!source) return { did: "nothing" };
  const seen = hash(source); if (noteIn(to).seen === seen) return { did: "nothing" };

  const here = read(path.join(to, PLANNER)), old = lookAt(raw) || lookAt(prev), mine = lookAt(here) || lookAt(read(path.join(to, PREVIOUS)));
  const newer = (a, b) => !!a && (!b || (a.used !== b.used ? a.used : later(a, b)));   /* an empty planner never wins over one with something in it */
  const wins = here ? newer(old, mine) : !newer(mine, old);
  if (!wins) { addNote(to, { seen, at: now(), backups: false }); return { did: "kept" }; }

  const stamp = `before-move-${now()}`;
  if (here) {
    put(path.join(to, `planner.${stamp}.json`), here, io);
    /* The page trusts its own storage when that has seen more changes than the file, so it is put aside first */
    for (const x of [STORAGE, DATABASE]) if (fs.existsSync(path.join(to, x))) renameNow(path.join(to, x), path.join(to, `${x} ${stamp}`));
  } else {
    putStorage(from, to, io);
    const settings = read(path.join(from, SETTINGS)); if (settings && !fs.existsSync(path.join(to, SETTINGS))) put(path.join(to, SETTINGS), settings, io);
  }
  if (prev && !(here && lookAt(raw))) put(path.join(to, PREVIOUS), prev, io);
  if (raw) put(path.join(to, PLANNER), raw, io);               /* a damaged one too: files.js knows how to go back to a good copy */
  else if (here) fs.rmSync(path.join(to, PLANNER));            /* kept above. Only the old previous copy is good. */
  addNote(to, { seen, at: now(), backups: false });
  return { did: here ? "replaced" : "copied" };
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
   False means that it has to be tried again at the next start. */
const RUN = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run", APPROVED = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run";
async function moveLogin({ windows, name, dir, run, turnOn }) {
  if (windows) {
    if (await run("query", RUN, "/v", name) === null) return true;
    const state = /REG_BINARY\s+([0-9a-f]{2})/i.exec(await run("query", APPROVED, "/v", name) || "");   /* an odd first number: switched off in Task Manager */
    if (!(state && parseInt(state[1], 16) % 2) && !turnOn()) return false;
    await run("delete", APPROVED, "/v", name, "/f");
    return await run("delete", RUN, "/v", name, "/f") !== null;
  }
  const file = path.join(dir, "planner-2027.desktop"); let text;
  try { text = fs.readFileSync(file, "utf8"); } catch (e) { return e.code === "ENOENT"; }
  if (!/^Name=2027 Planner$/m.test(text)) return true;         /* not ours */
  if (!/^(?:Hidden=true|X-GNOME-Autostart-enabled=false)/m.test(text) && !turnOn()) return false;
  try { fs.rmSync(file); return true; } catch { return false; }
}

module.exports = { moveData, moveBackups, moveLogin };
