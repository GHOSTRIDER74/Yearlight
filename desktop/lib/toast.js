"use strict";
/* Windows shows notifications only for a program that has a shortcut in the Start menu. Electron therefore makes one, and a
   registry entry that says which program to open when an old notification is clicked.
   The installed app: it is the shortcut it has anyway, and the uninstaller removes both.
   The portable version runs from a temporary folder, so both would point nowhere afterwards: on quitting it puts things back. */
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { app, shell } = require("electron");
const { single } = require("./autostart.js");

const ID = "{73AB7C78-BB3B-4A24-B4A8-650C148D26B9}";           /* the same in build/installer.nsh */

/* was, id: the name until 1.0.0, and the app id */
function toast(name, was, id) {
  if (process.platform !== "win32") return { tidy() {} };
  app.setToastActivatorCLSID(ID);
  const portable = !!single;
  const at = n => path.join(app.getPath("appData"), "Microsoft", "Windows", "Start Menu", "Programs", `${n}.lnk`), link = at(name);
  const read = (file = link) => { try { return shell.readShortcutLink(file); } catch { return null; } };
  const before = portable ? read() : null;
  /* Windows takes the name on a notification from any shortcut with this app id. One that leads nowhere would keep saying "2027 Planner". */
  const old = read(at(was)); if (old && old.appUserModelId === id && !fs.existsSync(old.target)) try { fs.rmSync(at(was), { force: true }); } catch { /* it harms little */ }
  return {
    tidy() {
      if (!portable) return;
      try {
        const l = read(); if (!l || (l.target !== process.execPath && fs.existsSync(l.target))) return;
        if (before && before.target !== l.target && fs.existsSync(before.target)) shell.writeShortcutLink(link, "replace", before);
        else fs.rmSync(link, { force: true });
        execFileSync(path.join(process.env.SystemRoot || "C:\\Windows", "System32", "reg.exe"), ["delete", `HKCU\\Software\\Classes\\CLSID\\${ID}`, "/f"], { stdio: "ignore", windowsHide: true, timeout: 3000 });
      } catch { /* a leftover shortcut harms nothing */ }
    },
  };
}

module.exports = { toast };
