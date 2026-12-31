"use strict";
/* Settings of the app itself, kept apart from the planner: where the window was, the tray, the shortcut. */
const fs = require("node:fs");
const { writeNow } = require("./files.js");

const KEYS = /^(?:(?:Control|Alt|Shift|Super)\+){1,3}(?:[A-Z0-9]|F(?:[1-9]|1[0-9]|2[0-4])|Space|Enter|Insert|Home|End|PageUp|PageDown|Up|Down|Left|Right|[,./;'[\]\\=`-])$/;
/* Shift alone would swallow ordinary typing */
const goodKeys = x => typeof x === "string" && KEYS.test(x) && /Control|Alt|Super/.test(x);
const VERSION = /^\d{1,5}\.\d{1,5}\.\d{1,5}$/;
const num = (x, a, b) => Number.isFinite(x) && x >= a && x <= b;

const CHECK = {
  bounds: x => x === null || (!!x && ["x", "y"].every(k => num(x[k], -1e5, 1e5)) && ["width", "height"].every(k => num(x[k], 100, 1e5))),
  maximized: x => typeof x === "boolean",
  zoom: x => num(x, -3, 4),
  tray: x => x === null || typeof x === "boolean",             /* null: not asked yet */
  notify: x => typeof x === "boolean",
  shortcut: x => x === null || x === "" || goodKeys(x),        /* null: not chosen yet, empty: turned off */
  updateAuto: x => x === null || typeof x === "boolean",       /* null: not asked yet, and that means no */
  updateLast: x => num(x, 0, 1e14),
  updateFound: x => x === "" || VERSION.test(x),
  version: x => x === null || VERSION.test(x),                 /* the last one whose news was shown. Version 1.0.0 did not write it. */
  moved: x => typeof x === "boolean",                          /* the planner came from 2027 Planner, and nobody has been told yet */
};
const DEFAULTS = { bounds: null, maximized: false, zoom: 0, tray: null, notify: true, shortcut: null, updateAuto: null, updateLast: 0, updateFound: "", version: null, moved: false };
/* On the first start the first of these that no other app has taken becomes the shortcut */
const FIRST_KEYS = ["Control+Alt+P", "Control+Alt+N", "Control+Alt+Space", "Control+Shift+Space"];

class Prefs {
  #file; #timer = 0; #now = { ...DEFAULTS };
  constructor(file) { this.#file = file; this.load(); }
  load() {
    let x = null;
    try { x = JSON.parse(fs.readFileSync(this.#file, "utf8")); } catch { /* first start, or damaged: the defaults will do */ }
    if (x && typeof x === "object") for (const k of Object.keys(DEFAULTS)) if (x[k] !== undefined && CHECK[k](x[k])) this.#now[k] = x[k];
  }
  get(k) { return this.#now[k]; }
  set(k, v) { if (!CHECK[k] || !CHECK[k](v)) return false; this.#now[k] = v; clearTimeout(this.#timer); this.#timer = setTimeout(() => this.flush(), 500); return true; }
  flush() { clearTimeout(this.#timer); try { writeNow(this.#file, JSON.stringify(this.#now, null, 1)); } catch { /* only the window position is lost */ } }
}

module.exports = { Prefs, goodKeys, FIRST_KEYS };
