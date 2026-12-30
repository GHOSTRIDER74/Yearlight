"use strict";
/* Draws the app icon from the favicon in planner.html: npm run icons
   Two drawings: the full scene from 48 px up, and a bolder one for 16 to 32 px, where fine detail would turn to mud. */
const fs = require("node:fs"), path = require("node:path");
const { app, BrowserWindow } = require("electron");

const RIBBON = "M80 304c80-16 96-176 176-176s96 144 176 128";       /* the favicon's curve, 16 times larger */
const rays = Array.from({ length: 26 }, (_, i) => { const x = 92 + i * 13.2, u = (x - 256) / 176, y = u < 0 ? 128 + 176 * Math.pow(-u, 1.7) : 128 + 128 * Math.pow(u, 1.8), h = 74 + (i * 47 % 60); return `<path d="M${x.toFixed(1)} ${y.toFixed(0)}l-10 -${h}" stroke-width="${7 + i * 5 % 6}" opacity="${(.16 + (i * 29 % 50) / 100).toFixed(2)}"/>`; }).join("");
const stars = [[70, 92, 3.2], [128, 56, 2.2], [392, 74, 3.4], [446, 138, 2.4], [330, 44, 2.2], [452, 214, 2], [62, 190, 2], [212, 62, 2.4]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join("");
const LARGE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs>
<linearGradient id="n" x2="0" y2="1"><stop offset="0" stop-color="#101c3d"/><stop offset=".55" stop-color="#0b2a3a"/><stop offset="1" stop-color="#061219"/></linearGradient>
<linearGradient id="a" gradientUnits="userSpaceOnUse" x1="80" x2="432"><stop offset="0" stop-color="#31d68e"/><stop offset=".45" stop-color="#5ef2c0"/><stop offset="1" stop-color="#8ff5dd"/></linearGradient>
<linearGradient id="r" gradientUnits="userSpaceOnUse" y1="20" y2="300"><stop offset="0" stop-color="#8a78f0" stop-opacity="0"/><stop offset=".35" stop-color="#6f8fe8" stop-opacity=".55"/><stop offset="1" stop-color="#5ef2c0"/></linearGradient>
<linearGradient id="s" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".45" stop-color="#cdeee3"/><stop offset="1" stop-color="#3f7f74"/></linearGradient>
<linearGradient id="d" x2="0" y2="1"><stop offset="0" stop-color="#7fbfae"/><stop offset="1" stop-color="#173b3d"/></linearGradient>
<filter id="g" x="-30%" y="-40%" width="160%" height="180%"><feGaussianBlur stdDeviation="22"/></filter>
<filter id="f" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3.4"/></filter>
<clipPath id="c"><rect width="512" height="512" rx="122"/></clipPath></defs>
<g clip-path="url(#c)"><rect width="512" height="512" fill="url(#n)"/><g fill="#eafff8" opacity=".85">${stars}</g>
<g fill="none" stroke="url(#r)" stroke-linecap="round" filter="url(#f)">${rays}</g>
<path d="${RIBBON}" fill="none" stroke="#38e6a4" stroke-width="76" stroke-linecap="round" opacity=".62" filter="url(#g)"/>
<path d="${RIBBON}" fill="none" stroke="url(#a)" stroke-width="42" stroke-linecap="round"/>
<path d="M112 290c58-34 82-144 144-144s80 106 142 112" fill="none" stroke="#eafff7" stroke-width="7" stroke-linecap="round" opacity=".55" filter="url(#f)"/>
<path d="M-10 424L96 366 150 392 214 340 290 398 372 330 440 376 522 340V522H-10z" fill="#0c2b33"/>
<path d="M-6 470L176 326 240 376 322 290 518 470V520H-6z" fill="url(#s)"/>
<path d="M176 326L240 376 196 422 212 452 168 520H92L150 440 138 404zM322 290L518 470V520H352L318 446 340 404 304 366z" fill="url(#d)" opacity=".8"/>
<rect x="2" y="2" width="508" height="508" rx="120" fill="none" stroke="#c9fff0" stroke-opacity=".14" stroke-width="4"/></g></svg>`;
/* The favicon itself, with a slightly heavier curve and the mountains carried down to the edge */
const SMALL = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><defs><clipPath id="c"><rect width="32" height="32" rx="7.5"/></clipPath><linearGradient id="n" x2="0" y2="1"><stop offset="0" stop-color="#14264a"/><stop offset="1" stop-color="#082028"/></linearGradient></defs>
<g clip-path="url(#c)"><rect width="32" height="32" fill="url(#n)"/><path d="M4 18c6-1 6.5-11.5 12-11.5S22 16 28 15" fill="none" stroke="#5ef2c0" stroke-width="4.2" stroke-linecap="round"/><path d="M-1 31L10.500 20.500 15 24.500 20.500 18.500 33 30V33H-1z" fill="#eafaf4"/></g></svg>`;

/* An .ico with plain bitmaps up to 64 px, which every part of Windows can read, and PNG above that */
function ico(list) {
  const parts = list.map(({ size, png, rgba }) => {
    if (size > 64) return { size, data: png };
    const head = Buffer.alloc(40), body = Buffer.alloc(size * size * 4), mask = Buffer.alloc(Math.ceil(size / 32) * 4 * size);
    head.writeUInt32LE(40, 0); head.writeInt32LE(size, 4); head.writeInt32LE(size * 2, 8); head.writeUInt16LE(1, 12); head.writeUInt16LE(32, 14); head.writeUInt32LE(body.length + mask.length, 20);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const a = ((size - 1 - y) * size + x) * 4, b = (y * size + x) * 4; body[b] = rgba[a + 2]; body[b + 1] = rgba[a + 1]; body[b + 2] = rgba[a]; body[b + 3] = rgba[a + 3]; }
    return { size, data: Buffer.concat([head, body, mask]) };
  });
  const top = Buffer.alloc(6 + 16 * parts.length); top.writeUInt16LE(1, 2); top.writeUInt16LE(parts.length, 4); let at = top.length;
  parts.forEach(({ size, data }, i) => { const o = 6 + 16 * i; top[o] = top[o + 1] = size % 256; top.writeUInt16LE(1, o + 4); top.writeUInt16LE(32, o + 6); top.writeUInt32LE(data.length, o + 8); top.writeUInt32LE(at, o + 12); at += data.length; });
  return Buffer.concat([top, ...parts.map(p => p.data)]);
}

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
