"use strict";
/* "Start with my computer". Windows keeps it as a login item of the current user, Linux as a small file in ~/.config/autostart. */
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { app } = require("electron");

/* A portable .exe or an AppImage unpacks itself into a passing folder and says in the environment which file the user
   double-clicked. Another such app may have started this one and left its own name there, so it only counts when this
   program really runs from such a folder. Null for an installed app. */
const inside = dir => { try { const way = path.relative(fs.realpathSync.native(dir), fs.realpathSync.native(process.execPath)); return !!way && !way.startsWith("..") && !path.isAbsolute(way); } catch { return false; } };
const { PORTABLE_EXECUTABLE_FILE: exe, APPIMAGE: image, APPDIR: mount } = process.env;
const single = process.platform === "win32" ? (exe && inside(os.tmpdir()) ? exe : null) : (image && mount && inside(mount) ? image : null);
const program = () => single || process.execPath;
const extra = () => app.isPackaged ? ["--hidden"] : [app.getAppPath(), "--hidden"];
/* Quoting as the desktop entry specification asks */
const quote = s => `"${s.replace(/([\\"`$])/g, "\\$1").replace(/\\/g, "\\\\").replace(/%/g, "%%")}"`;
const entry = (exe, args) => `[Desktop Entry]\nType=Application\nName=2027 Planner\nExec=${[exe, ...args].map(quote).join(" ")}\nIcon=planner-2027\nTerminal=false\nX-GNOME-Autostart-enabled=true\n`;

/* name: the login item's name, so that tests never touch the real one. dir: the autostart folder on Linux. */
function autostart(name, dir) {
  const file = path.join(dir, "planner-2027.desktop"), windows = process.platform === "win32";
  const has = () => { try { return !/^(?:Hidden=true|X-GNOME-Autostart-enabled=false)/m.test(fs.readFileSync(file, "utf8")); } catch { return false; } };
  const self = {
    /* Found by its name. "enabled" is false when the user switched it off in Task Manager. */
    get: () => windows ? app.getLoginItemSettings({ path: program(), args: extra() }).launchItems.some(i => i.name === name && i.enabled) : has(),
    set(on) {
      if (windows) app.setLoginItemSettings({ openAtLogin: on, path: program(), args: extra(), name });
      else if (on) { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(file, entry(program(), extra())); }
      else fs.rmSync(file, { force: true });
      return self.get();
    },
    /* An AppImage that was moved or replaced by a newer one would no longer start: point the entry at this one */
    refresh() { if (!windows && has() && !fs.readFileSync(file, "utf8").includes(entry(program(), extra()).split("\n")[3])) self.set(true); },
  };
  return self;
}

module.exports = { autostart, entry, single };
