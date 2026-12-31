"use strict";
/* The only bridge between the page and the app. The page gets these named functions and nothing else: no Node, no ipcRenderer.
   Arguments are checked here, and checked again in main.js, which also checks who is asking. */
const { contextBridge, ipcRenderer } = require("electron");

const LIMIT = 64 * 1024 * 1024;
const text = (x, max) => { if (typeof x !== "string" || x.length > max) throw new TypeError("Expected a text"); return x; };
const oneOf = (x, list) => { if (!list.includes(x)) throw new TypeError("Not one of the choices"); return x; };
const plain = x => { if (x !== null && !["string", "boolean", "number"].includes(typeof x)) throw new TypeError("Expected a plain value"); return x; };

let hear = null;
ipcRenderer.on("event", (_e, message) => { if (hear) hear(message); });

contextBridge.exposeInMainWorld("desk", Object.freeze({
  /* Everything the page needs before it draws: the planner file, settings, version */
  start: () => ipcRenderer.sendSync("start"),
  /* One listener for messages from the app. Calling it says the page is ready for them. */
  on: fn => { if (typeof fn !== "function") throw new TypeError("Expected a function"); hear = fn; ipcRenderer.send("ready"); },
  answer: (id, value) => ipcRenderer.send("answer", Number(id), value === null || typeof value !== "object" ? plain(value) : { say: text(String(value.say || ""), 1000), show: value.show === true }),

  save: planner => ipcRenderer.send("save", text(planner, LIMIT)),
  coming: json => ipcRenderer.send("coming", text(json, 1e6)),

  set: (key, value) => ipcRenderer.invoke("set", oneOf(key, ["tray", "notify", "autostart", "shortcut", "recording", "updates"]), plain(value)),
  settings: () => ipcRenderer.invoke("settings"),
  open: what => ipcRenderer.invoke("open", oneOf(what, ["backups", "download"])),
  pick: () => ipcRenderer.invoke("pick"),
  backup: () => ipcRenderer.invoke("backup"),
  /* The planner of the old app, when both have been used */
  other: () => ipcRenderer.invoke("other"),
  /* New versions. The page may only say which of these it wants: it never names a version, a file or an address. */
  update: what => ipcRenderer.invoke("update", oneOf(what, ["check", "install", "stop", "page", "seen"])),
  leave: () => ipcRenderer.send("leave"),

  /* The quick-add box */
  run: (words, row) => ipcRenderer.invoke("run", text(words, 600), text(row, 300)),
  size: height => ipcRenderer.send("size", Number(height)),
  hide: () => ipcRenderer.send("hide"),
}));
