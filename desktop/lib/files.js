"use strict";
/* The planner's files on disk. Plain Node with no Electron in it, so it can be tested by itself.

   planner.json             the planner, rewritten after every save
   planner.previous.json    the same file as it was when the app was opened
   planner.damaged-*.json   a file that could not be read, kept aside
   <documents>/Yearlight/planner-2027-backup-YYYY-MM-DD.json   one for each of the last 30 days */
const fs = require("node:fs");
const path = require("node:path");

const BACKUP = /^planner-2027-backup-(\d{4}-\d{2}-\d{2})\.json$/;
const KEEP = 30;
const LIMIT = 64 * 1024 * 1024;
const BUSY = new Set(["EPERM", "EACCES", "EBUSY"]);            /* Windows: a virus scanner may hold a file for a moment */

const wait = ms => new Promise(done => setTimeout(done, ms));
const block = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const isObj = x => !!x && typeof x === "object" && !Array.isArray(x);

/* What a text holds: { v, rev, savedAt, used }, or null when it is not a planner. The same rule as looksLikeState in planner.html. */
function look(text) {
  if (typeof text !== "string" || text.length > LIMIT) return null;
  let x;
  try { x = JSON.parse(text); } catch { return null; }
  if (!isObj(x) || !Number.isFinite(x.v) || !["days", "blocks", "settings"].every(k => isObj(x[k]))) return null;
  const some = k => isObj(x[k]) && Object.keys(x[k]).length > 0;
  return { v: x.v, rev: Number(x.rev) || 0, savedAt: Number(x.savedAt) || 0,
    used: !!(isObj(x.profile) && x.profile.name) || ["days", "blocks", "habits", "goals", "later", "repeats", "customDays"].some(some)
    || (Array.isArray(x.weekPlans) && x.weekPlans.length > 0) };
}

/* When copies of different histories meet, only the clock says which is the latest: after a fresh start the count begins again */
const later = (a, b) => !b || a.savedAt > b.savedAt || (a.savedAt === b.savedAt && a.rev > b.rev);

/* Writes beside the file and then renames, so a crash or a power cut leaves the old file or the new one, never half of one */
function writeNow(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.now.tmp`, fd = fs.openSync(tmp, "w", 0o600);
  try { fs.writeFileSync(fd, text); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  try { renameNow(tmp, file); } catch (e) { fs.rmSync(tmp, { force: true }); throw e; }
}
/* Tries again for a moment when a virus scanner holds the file */
function renameNow(tmp, file) {
  for (let i = 0; ; i++) {
    try { fs.renameSync(tmp, file); return; } catch (e) {
      if (!BUSY.has(e.code) || i >= 6) throw e;
      block(30 * (i + 1));
    }
  }
}

class PlannerFile {
  #next = null; #current = null; #timer = 0; #turn = 0; #kept = false; #v = 0;

  /* told(error or null) hears about every change between "could not write" and "fine again" */
  constructor(dir, told = () => {}) {
    this.dir = dir; this.file = path.join(dir, "planner.json"); this.previous = path.join(dir, "planner.previous.json");
    this.told = told; this.text = null; this.trouble = null;
  }

  /* { text, from: "file" | "copy" } or null when there is no planner yet. Throws when a file is there but cannot be opened. */
  read(backups) {
    for (const f of this.#list()) if (/^planner\.json\..*tmp$/.test(f)) fs.rmSync(path.join(this.dir, f), { force: true });
    let raw = null;
    try { raw = fs.readFileSync(this.file, "utf8"); } catch (e) { if (e.code !== "ENOENT") throw e; }
    const info = raw === null ? null : look(raw);
    if (info) { this.text = raw; this.#v = info.v; return { text: raw, from: "file" }; }
    if (raw === null && !fs.existsSync(this.previous)) return null;   /* a new planner: a backup in Documents is offered, not forced */
    if (raw !== null) fs.renameSync(this.file, path.join(this.dir, `planner.damaged-${Date.now()}.json`));
    let best = null;
    const weigh = text => { const i = look(text); if (i && later(i, best && best.info)) best = { text, info: i }; };
    try { weigh(fs.readFileSync(this.previous, "utf8")); } catch { /* no earlier copy */ }
    if (raw !== null && backups) for (const b of backups.list().slice(0, 3)) weigh(backups.read(b.name));
    this.#kept = true;                                         /* the earlier copy is the good one now: leave it alone this time */
    if (!best) return null;
    this.text = best.text; this.#v = best.info.v; return { text: best.text, from: "copy" };
  }
  #list() { try { return fs.readdirSync(this.dir); } catch { return []; } }

  /* Takes the newest text and writes it a moment later. False when it is not a planner, or is from an older version than the file. */
  save(text) {
    const info = look(text);
    if (!info || info.v < this.#v) return false;
    this.#v = info.v; this.text = this.#next = text; this.#plan(250); return true;
  }
  #plan(ms) { if (!this.#timer && this.#current === null) this.#timer = setTimeout(() => this.#write(), ms); }

  async #write() {
    this.#timer = 0; const text = this.#next; if (text === null) return;
    this.#next = null; this.#current = text; const turn = ++this.#turn, tmp = `${this.file}.${turn}.tmp`; let again = 0;
    try {
      await fs.promises.mkdir(this.dir, { recursive: true });
      const f = await fs.promises.open(tmp, "w", 0o600);
      try { await f.writeFile(text); await f.sync(); } finally { await f.close(); }
      for (let i = 0; ; i++) {
        if (turn !== this.#turn) { fs.rmSync(tmp, { force: true }); break; }   /* flush() has written something newer meanwhile */
        try { this.#keep(); fs.renameSync(tmp, this.file); this.#say(null); break; } catch (e) { if (!BUSY.has(e.code) || i >= 6) throw e; await wait(50 * (i + 1)); }
      }
    } catch (e) {
      try { fs.rmSync(tmp, { force: true }); } catch { /* the folder is gone too */ }
      if (this.#next === null && turn === this.#turn) this.#next = text;
      this.#say(e); again = 5000;
    }
    this.#current = null; if (this.#next !== null) this.#plan(again || 250);
  }
  /* Writes whatever is waiting before it returns. For quitting and for Windows shutting down. */
  flush() {
    clearTimeout(this.#timer); this.#timer = 0; const text = this.#next === null ? this.#current : this.#next;
    if (text === null) return true;
    this.#turn++;
    try { this.#keep(); writeNow(this.file, text); this.#next = null; this.#say(null); return true; } catch (e) { this.#next = text; this.#say(e); return false; }
  }
  /* Before the first write of a session the file as it was is put aside */
  #keep() {
    if (this.#kept) return; this.#kept = true;
    try { if (look(fs.readFileSync(this.file, "utf8"))) fs.copyFileSync(this.file, this.previous); } catch { /* nothing to keep yet */ }
  }
  #say(e) { const was = this.trouble; this.trouble = e; if (!!was !== !!e) this.told(e); }
}

/* The shape of an export, so that Import takes it */
const wrap = (text, at) => `{"app":"planner-2027","exportedAt":${JSON.stringify(new Date(at).toString())},"state":${text}}`;

class Backups {
  #at = 0; #last = null;
  /* main: the folder in Documents. spare: used when Windows does not let the app write there. */
  constructor(main, spare) { this.main = main; this.spare = spare; this.dir = main; }

  list() {
    const from = dir => { try { return fs.readdirSync(dir).filter(n => BACKUP.test(n)).map(name => ({ name, dir, day: BACKUP.exec(name)[1] })); } catch { return []; } };
    return from(this.main).concat(from(this.spare)).sort((a, b) => b.day.localeCompare(a.day));
  }
  /* The planner inside one backup, as text, or null */
  read(name) {
    const b = this.list().find(x => x.name === name); if (!b) return null;
    try { const x = JSON.parse(fs.readFileSync(path.join(b.dir, name), "utf8")); return isObj(x) && isObj(x.state) ? JSON.stringify(x.state) : null; } catch { return null; }
  }
  /* One file a day, refreshed as the day goes on. every: how old the last one must be, in ms. */
  write(text, day, every = 0) {
    const now = Date.now(); if (text === this.#last || (now - this.#at < every && now >= this.#at)) return false;
    const info = look(text); if (!info || !info.used) return false;   /* an empty planner never replaces a good copy */
    const name = `planner-2027-backup-${day}.json`, body = wrap(text, now);
    for (const dir of [this.main, this.spare]) {
      if (this.#last === null) this.#spareOther(dir, name, info);
      try { writeNow(path.join(dir, name), body); this.dir = dir; this.#at = now; this.#last = text; this.#prune(dir); return true; } catch { /* the other folder, then */ }
    }
    return false;
  }
  /* A copy with a name of its own, made just before an update. It is not one of the daily 30, and the newest three are kept.
     Any planner gets one, however little is in it. Gives back the file, or "" when the text is not a planner. Throws when neither
     folder can be written. */
  before(version, text) {
    if (!look(text)) return "";
    const name = `planner-2027-before-${version}.json`, body = wrap(text, Date.now()); let trouble;
    for (const dir of [this.main, this.spare]) {
      try {
        const file = path.join(dir, name); writeNow(file, body);
        if (fs.readFileSync(file, "utf8") !== body) throw new Error("The copy could not be read back");
        const old = fs.readdirSync(dir).filter(n => n !== name && /^planner-2027-before-[\d.]+\.json$/.test(n)).map(n => [fs.statSync(path.join(dir, n)).mtimeMs, n]).sort((a, b) => b[0] - a[0]);
        for (const [, n] of old.slice(2)) try { fs.rmSync(path.join(dir, n)); } catch { /* next time */ }
        return file;
      } catch (e) { trouble = e; }
    }
    throw trouble;
  }
  /* The first backup of a session finds one of today that has seen more changes than this planner: it belongs to another one,
     from another computer or from before this one started fresh. It is kept beside the new one. */
  #spareOther(dir, name, info) {
    try {
      const x = JSON.parse(fs.readFileSync(path.join(dir, name), "utf8")), old = look(JSON.stringify(x.state)); if (!old || !old.used || old.rev <= info.rev) return;
      for (let i = 1; i < 100; i++) try { fs.copyFileSync(path.join(dir, name), path.join(dir, name.replace(".json", `-other${i > 1 ? "-" + i : ""}.json`)), fs.constants.COPYFILE_EXCL); return; } catch (e) { if (e.code !== "EEXIST") return; }
    } catch { /* there is none yet */ }
  }
  #prune(dir) {
    let names; try { names = fs.readdirSync(dir).filter(n => BACKUP.test(n)).sort(); } catch { return; }
    for (const n of names.slice(0, Math.max(0, names.length - KEEP))) try { fs.rmSync(path.join(dir, n)); } catch { /* next time */ }
  }
}

module.exports = { PlannerFile, Backups, look, later, writeNow, renameNow, LIMIT, KEEP };
