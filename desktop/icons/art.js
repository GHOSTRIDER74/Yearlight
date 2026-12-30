"use strict";
/* The app icon as two drawings: the full scene from 48 px up, and a bolder one for 16 to 32 px, where fine detail would turn to mud.
   A low sun between night and day, mountains, the first green of the aurora, and all of it again in the water. */
const SKY = `<stop offset="0" stop-color="#0a1530"/><stop offset=".42" stop-color="#27466c"/><stop offset=".72" stop-color="#c98a5e"/><stop offset="1" stop-color="#ffcf8a"/>`;
const RIDGE = "M-10 318L40 268 74 288 128 214 168 262 196 240 236 292 282 300 318 268 352 288 408 196 450 250 480 232 522 290V318Z";
const LIT = "M128 214L168 262 196 240 236 292 214 290 194 270 172 292 146 262 134 280ZM408 196L382 239 396 262 372 296 352 288ZM40 268L74 288 60 300 44 292Z";
const LARGE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs>
<linearGradient id="n" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="0" y2="318">${SKY}</linearGradient>
<linearGradient id="w" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="318" y2="512"><stop offset="0" stop-color="#e0a069"/><stop offset=".22" stop-color="#7d6a6a"/><stop offset=".6" stop-color="#1d3550"/><stop offset="1" stop-color="#0a1626"/></linearGradient>
<radialGradient id="h" gradientUnits="userSpaceOnUse" cx="282" cy="262" r="190"><stop offset="0" stop-color="#fff0c4" stop-opacity=".95"/><stop offset=".3" stop-color="#ffc272" stop-opacity=".5"/><stop offset="1" stop-color="#ff9d5c" stop-opacity="0"/></radialGradient>
<linearGradient id="a" gradientUnits="userSpaceOnUse" x1="60" x2="452" y1="0" y2="0"><stop offset="0" stop-color="#5ef2c0" stop-opacity="0"/><stop offset=".3" stop-color="#5ef2c0"/><stop offset=".75" stop-color="#8ff5dd"/><stop offset="1" stop-color="#8ff5dd" stop-opacity="0"/></linearGradient>
<linearGradient id="r" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="190" y2="318"><stop offset="0" stop-color="#53607a"/><stop offset="1" stop-color="#1a2740"/></linearGradient>
<clipPath id="c"><rect width="512" height="512" rx="122"/></clipPath></defs>
<g clip-path="url(#c)"><rect width="512" height="320" fill="url(#n)"/>
<g fill="none" stroke="url(#a)" stroke-linecap="round"><path d="M50 150C150 40 220 176 300 104S420 60 470 96" stroke-width="62" opacity=".16"/><path d="M50 150C150 40 220 176 300 104S420 60 470 96" stroke-width="38" opacity=".3"/><path d="M50 150C150 40 220 176 300 104S420 60 470 96" stroke-width="17"/></g>
<rect width="512" height="318" fill="url(#h)"/><circle cx="282" cy="262" r="46" fill="#fff6dc"/>
<path d="${RIDGE}" fill="url(#r)"/><path d="${LIT}" fill="#ffd9a8"/>
<rect y="318" width="512" height="194" fill="url(#w)"/>
<g transform="translate(0 636) scale(1 -1)" opacity=".34"><path d="${RIDGE}" fill="#14203a"/></g>
<g fill="#fff0cc"><rect x="226" y="330" width="112" height="13" rx="6.500"/><rect x="246" y="358" width="84" height="12" rx="6" opacity=".9"/><rect x="230" y="386" width="96" height="11" rx="5.500" opacity=".7"/><rect x="256" y="414" width="58" height="10" rx="5" opacity=".5"/><rect x="244" y="442" width="72" height="9" rx="4.500" opacity=".3"/></g>
<rect x="2" y="2" width="508" height="508" rx="120" fill="none" stroke="#fff" stroke-opacity=".16" stroke-width="4"/></g></svg>`;
const SMALL = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><defs><clipPath id="c"><rect width="32" height="32" rx="7.500"/></clipPath><linearGradient id="n" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#0f1d3c"/><stop offset=".5" stop-color="#4a5f80"/><stop offset="1" stop-color="#ffb870"/></linearGradient></defs>
<g clip-path="url(#c)"><rect width="32" height="21" fill="url(#n)"/><path d="M4 8.500C10 3 14 10.500 19 7S26 5 28 6.500" fill="none" stroke="#5ef2c0" stroke-width="2.800" stroke-linecap="round"/><circle cx="17" cy="16.500" r="4.600" fill="#fff3cf"/><path d="M-1 21L7.500 12 13 21ZM19 21L25.500 11.500 33 21Z" fill="#1b2944"/><rect y="20.500" width="32" height="12" fill="#13263f"/><rect x="11.500" y="22.500" width="11" height="2.200" rx="1.100" fill="#ffd796"/><rect x="13.500" y="26.500" width="7" height="2" rx="1" fill="#ffd796" opacity=".7"/></g></svg>`;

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

module.exports = { LARGE, SMALL, ico };
