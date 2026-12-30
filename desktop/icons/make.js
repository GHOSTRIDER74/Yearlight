"use strict";
/* Turns the drawings in art.js into the icon files: npm run icons */
const fs = require("node:fs"), path = require("node:path");
const { app, BrowserWindow } = require("electron");
const { LARGE, SMALL, ico } = require("./art.js");

app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, webPreferences: { sandbox: true } }); await win.loadURL("about:blank");
  const draw = async size => {
    const svg = (size < 48 ? SMALL : LARGE).replace("<svg ", `<svg width="${size}" height="${size}" `);
    const got = await win.webContents.executeJavaScript(`new Promise((ok, no) => { const i = new Image(); i.onerror = () => no(new Error("the drawing could not be read")); i.onload = () => { const c = document.createElement("canvas"); c.width = c.height = ${size}; const g = c.getContext("2d"); g.drawImage(i, 0, 0, ${size}, ${size}); ok({ png: c.toDataURL("image/png"), rgba: [...g.getImageData(0, 0, ${size}, ${size}).data] }); }; i.src = ${JSON.stringify("data:image/svg+xml;base64," + Buffer.from(svg).toString("base64"))}; })`);
    return { size, png: Buffer.from(got.png.split(",")[1], "base64"), rgba: got.rgba };
  };
  const all = {}; for (const s of [16, 20, 24, 32, 40, 48, 64, 128, 256, 512]) all[s] = await draw(s);
  const put = (name, data) => fs.writeFileSync(path.join(__dirname, name), data);
  for (const s of [16, 24, 32, 48, 64, 128, 256, 512]) put(`${s}.png`, all[s].png);
  put("icon.ico", ico([16, 20, 24, 32, 40, 48, 64, 128, 256].map(s => all[s]))); put("tray.ico", ico([16, 20, 24, 32].map(s => all[s])));
  put("tray.png", all[24].png); put("tray@2x.png", all[48].png);
  console.log("Icons drawn"); app.quit();
}).catch(e => { console.error(e); app.exit(1); });
