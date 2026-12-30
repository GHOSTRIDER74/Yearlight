"use strict";
/* New versions. This is the only part of the app that ever uses the network, and it runs in the main process: the page has no way
   out and can only ask for one of a few fixed things. Plain Node with no Electron in it, so it can be tested.

   What goes out: a request for the project's own release page on github.com, and for files of a release. No address is ever taken
   from the page or from an answer, except GitHub's own redirects, and those are checked against a short list.
   What is sent along: the name "Yearlight" and nothing else about you, your planner, your computer or your version.

   The checksum comes from the same place as the file. It proves that the download is whole and is the file the project published.
   It could not help if somebody took over the project's GitHub account. */
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { renameNow } = require("./files.js");

const HOME = "https://github.com/GHOSTRIDER74/Yearlight";
const STORES = ["release-assets.githubusercontent.com", "objects.githubusercontent.com"];   /* where GitHub sends you for the files of a release */
const SUMS = "SHA256SUMS.txt", MB = 1024 * 1024, DAY = 864e5;

const TEXT = {
  offline: "GitHub could not be reached. Check your internet connection and try again.",
  slow: "GitHub took too long to answer. Try again later.",
  answer: "GitHub gave an answer that the app did not understand. Try again later, or open the download page.",
  where: "The download led to a place that the app does not trust, so it was stopped.",
  sums: "This version has no published checksum, so the app will not install it. You can look at the download page instead.",
  large: "The download was much larger than it should be, so it was stopped.",
  cut: "The download stopped before it was finished. Try again.",
  wrong: "The download does not match its published checksum, so it was deleted. Try again. If it happens twice, please report it.",
  disk: "The download could not be saved. Is the disk full?",
  backup: "Your planner could not be backed up first, so nothing was installed.",
  run: "The installer could not be started. Windows or a virus scanner may have stopped it. You can use the download page instead.",
};
class Trouble extends Error { constructor(code, cause) { super(TEXT[code] || TEXT.answer, { cause }); this.code = code; } }

/* "v2.10.0" is [2, 10, 0]. Null for anything else, a trial version included. */
const parts = x => { const m = /^v?(\d{1,5})\.(\d{1,5})\.(\d{1,5})$/.exec(x); return m && m.slice(1).map(Number); };
/* 1 when a is newer than b, -1 when it is older, 0 when they are the same. Null when one of them is not a version. */
function compare(a, b) {
  const x = parts(a), y = parts(b); if (!x || !y) return null;
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i] ? 1 : -1;
  return 0;
}
const isNewer = (a, b) => compare(a, b) === 1;

/* The published checksum of one file, or null. Two different ones for the same name count as none. */
function sumFor(text, name) {
  const found = new Set();
  for (const line of String(text).split(/\r?\n/)) { const m = /^([0-9a-f]{64}) [ *](.+)$/i.exec(line); if (m && m[2] === name) found.add(m[1].toLowerCase()); }
  return found.size === 1 ? [...found][0] : null;
}
const hashOf = async file => { const h = crypto.createHash("sha256"); for await (const x of fs.createReadStream(file)) h.update(x); return h.digest("hex"); };

/* Only the installed Windows app can replace itself. The portable file and Linux get the download page. */
const wayFor = ({ platform, packaged, single, installed }) => platform === "win32" && packaged && !single && installed ? "install" : "page";
const setupName = version => `Yearlight-Setup-${version}.exe`;

/* Talks to GitHub. home: tests put a server of their own here, on this computer only. */
class Releases {
  constructor({ home = HOME, stores = STORES, fetch = globalThis.fetch, patience = 2e4, quiet = 3e4, longest = 36e5, limit = 400 * MB } = {}) {
    const u = new URL(home), mine = u.protocol === "http:" && ["127.0.0.1", "localhost"].includes(u.hostname);
    if (u.protocol !== "https:" && !mine) throw new Error("Updates need https");
    Object.assign(this, { home: u.href.replace(/\/$/, ""), stores, fetch, patience, quiet, longest, limit });
  }
  page(version) { return `${this.home}/releases/${version && parts(version) ? `tag/v${version.replace(/^v/, "")}` : "latest"}`; }
  file(version, name) { return `${this.home}/releases/download/v${version}/${encodeURIComponent(name)}`; }

  /* The project's own pages, or a store that GitHub itself uses. Same protocol, no user name, no odd port. */
  trusts(url) {
    let u; try { u = new URL(url); } catch { return false; }
    const h = new URL(this.home); if (u.username || u.password || u.protocol !== h.protocol) return false;
    if (u.host === h.host) return u.pathname.toLowerCase().startsWith(`${h.pathname.replace(/\/$/, "").toLowerCase()}/releases/`);
    return h.protocol === "https:" && this.stores.includes(u.host);   /* host holds the port, when it is not the usual one */
  }
  async #ask(url, signal) {
    if (!this.trusts(url)) throw new Trouble("where");
    try { return await this.fetch(url, { redirect: "manual", signal, credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer", headers: { "user-agent": "Yearlight", accept: "*/*", "accept-language": "*", "accept-encoding": "identity" } }); }
    catch (e) { throw signal.aborted ? signal.reason : new Trouble("offline", e); }
  }
  static #drop(res) { if (res.body) res.body.cancel().catch(() => {}); }
  static #next(res, url) { const to = res.headers.get("location"); Releases.#drop(res); try { return new URL(to, url).href; } catch { throw new Trouble("answer"); } }

  /* The newest version, like "2.1.0". GitHub answers this address with a redirect to the page of the newest release, so one
     small request is enough and no page has to be read. */
  async latest(signal) {
    return this.#within(this.patience, signal, async s => {
      const url = `${this.home}/releases/latest`, res = await this.#ask(url, s);
      if (![301, 302, 303, 307, 308].includes(res.status)) { Releases.#drop(res); throw new Trouble("answer"); }
      const to = Releases.#next(res, url); if (!this.trusts(to)) throw new Trouble("where");
      const tag = /\/releases\/tag\/([^/]+)$/.exec(new URL(to).pathname), found = tag && parts(tag[1]); if (!found) throw new Trouble("answer");
      return found.join(".");
    });
  }

  /* A file of a release, piece by piece. Nothing more than max bytes is ever taken. */
  async *#pieces(start, max, signal, alive, told) {
    let url = start, res;
    for (let hop = 0; ; hop++) {
      res = await this.#ask(url, signal); alive();
      if (![301, 302, 303, 307, 308].includes(res.status)) break;
      if (hop >= 4) { Releases.#drop(res); throw new Trouble("where"); }
      url = Releases.#next(res, url);
    }
    if (res.status !== 200 || !res.body) { Releases.#drop(res); throw new Trouble(res.status === 404 ? "missing" : "answer"); }
    const size = Number(res.headers.get("content-length")) || 0; if (size > max) { Releases.#drop(res); throw new Trouble("large"); }
    let got = 0;
    try {
      for await (const x of res.body) { got += x.length; if (got > max) throw new Trouble("large"); alive(); yield x; told(got, size); }
    } catch (e) { throw signal.aborted ? signal.reason : e instanceof Trouble ? e : new Trouble("cut", e); }
    if (size && got !== size) throw new Trouble("cut");
  }
  /* Runs work with a signal that fires after ms, or when the caller stops */
  async #within(ms, outer, work) {
    const c = new AbortController(), stop = () => c.abort(outer.reason instanceof Trouble ? outer.reason : new Trouble("stopped")), t = setTimeout(() => c.abort(new Trouble("slow")), ms);
    if (outer) { if (outer.aborted) stop(); else outer.addEventListener("abort", stop, { once: true }); }
    try { c.signal.throwIfAborted(); return await work(c.signal, c); } finally { clearTimeout(t); if (outer) outer.removeEventListener("abort", stop); }
  }

  /* The checksum of a file, from the list published beside it */
  async sum(version, name, signal) {
    try {
      return await this.#within(this.patience, signal, async s => {
        const all = []; for await (const x of this.#pieces(this.file(version, SUMS), 64 * 1024, s, () => {}, () => {})) all.push(x);
        const sum = sumFor(Buffer.concat(all).toString("utf8"), name); if (!sum) throw new Trouble("sums"); return sum;
      });
    } catch (e) { throw e.code === "missing" || e.code === "large" ? new Trouble("sums") : e; }
  }

  /* Downloads into dir, checks, and gives back { file, sum }. Whatever goes wrong, nothing is left behind. */
  async download(version, name, dir, signal, told = () => {}) {
    if (!parts(version) || path.basename(name) !== name) throw new Trouble("answer");
    const sum = await this.sum(version, name, signal), file = path.join(dir, name), part = `${file}.part`; let out = null;
    try {
      await this.#within(this.longest, signal, async (s, c) => {
        let t = 0; const alive = () => { clearTimeout(t); t = setTimeout(() => c.abort(new Trouble("slow")), this.quiet); };
        try {
          fs.mkdirSync(dir, { recursive: true }); fs.rmSync(file, { force: true }); out = await fs.promises.open(part, "w", 0o600); alive();
          for await (const x of this.#pieces(this.file(version, name), this.limit, s, alive, told)) await out.writeFile(x);
          await out.sync();
        } finally { clearTimeout(t); if (out) await out.close(); }
      });
      if (await hashOf(part) !== sum) throw new Trouble("wrong");   /* what is on the disk counts, not what went by */
      renameNow(part, file); return { file, sum };
    } catch (e) {
      try { fs.rmSync(part, { force: true }); } catch { /* cleaned up at the next start */ }
      throw e instanceof Trouble ? e.code === "missing" ? new Trouble("answer") : e : new Trouble("disk", e);
    }
  }
}

/* What the Settings page shows, and when to look.
   keep: { get(key), set(key, value) } for updateAuto (null: not asked yet), updateLast and updateFound
   before(version): backs the planner up, throws when it could not. run(file, version): starts the installer, throws when it could not. */
class Updater {
  #busy = null; #stop = null; #state = "idle"; #error = ""; #share = 0; #timer = 0;
  constructor({ current, how, dir, keep, releases, before, run, changed = () => {}, now = Date.now }) {
    Object.assign(this, { current, how, dir, keep, releases, before, run, changed, now });
    if (keep.get("updateFound") && !isNewer(keep.get("updateFound"), current)) keep.set("updateFound", "");   /* it has been installed since */
  }
  view() { return { auto: this.keep.get("updateAuto"), how: this.how, state: this.#state, found: this.keep.get("updateFound"), last: this.keep.get("updateLast"), share: this.#share, error: this.#error }; }
  #set(state, error = "") { this.#state = state; this.#error = error; this.changed(this.view()); }

  /* At most once a day, and only when it was turned on. The attempt is noted before it is made, so a failure is not repeated all day. */
  due() { const last = this.keep.get("updateLast"), t = this.now(); return this.keep.get("updateAuto") === true && (!last || t - last >= DAY || t < last); }
  auto() { return this.due() ? this.check(true) : null; }
  start(first = 15e3) { const look = () => { this.auto(); this.#timer = setTimeout(look, 36e5); this.#timer.unref?.(); }; this.#timer = setTimeout(look, first); this.#timer.unref?.(); }

  /* quiet: nobody asked, so a failure is nobody's business */
  check(quiet = false) {
    return this.#once(async signal => {
      this.keep.set("updateLast", this.now()); if (!quiet) this.#set("checking");
      try { const v = await this.releases.latest(signal); this.keep.set("updateFound", isNewer(v, this.current) ? v : ""); this.#set(isNewer(v, this.current) ? "idle" : quiet ? "idle" : "none"); }
      catch (e) { if (!quiet) this.#set("idle", e.code === "stopped" ? "" : e.message); }
    });
  }
  /* The one click: download, compare with the checksum, back up, start the installer */
  install() {
    const version = this.keep.get("updateFound"); if (this.how !== "install" || !isNewer(version, this.current)) return Promise.resolve();
    return this.#once(async signal => {
      this.#share = 0; this.#set("downloading"); let told = 0, got;
      try {
        got = await this.releases.download(version, setupName(version), this.dir, signal, (n, all) => { const s = all ? n / all : 0; if (s - told >= .01) { this.#share = told = s; this.#set("downloading"); } });
        this.#stop = null; this.#set("installing");             /* from here on there is no stopping halfway */
        try { await this.before(version); } catch (e) { throw new Trouble("backup", e); }
        if (await hashOf(got.file) !== got.sum) throw new Trouble("wrong");   /* still the same file, right before it runs */
        try { await this.run(got.file, version); } catch (e) { throw new Trouble("run", e); }
      } catch (e) { if (got) this.tidy(); this.#set("idle", e.code === "stopped" ? "" : e instanceof Trouble ? e.message : TEXT.disk); }
    });
  }
  #once(work) {
    if (this.#busy) return this.#busy;
    this.#stop = new AbortController(); const p = work(this.#stop.signal).finally(() => { this.#busy = this.#stop = null; });
    return this.#busy = p;
  }
  stop() { if (this.#stop) this.#stop.abort(); }
  end() { clearTimeout(this.#timer); this.stop(); }
  /* Old installers are not kept */
  tidy() { try { fs.rmSync(this.dir, { recursive: true, force: true }); } catch { /* the installer is still running: next time */ } }
}

module.exports = { Releases, Updater, Trouble, compare, isNewer, sumFor, wayFor, setupName, HOME, TEXT };
