"use strict";
/* A stand-in for the project's release page, on this computer only.
   In tests: const s = await fake({ latest: "2.1.0", files: { "a.exe": Buffer } }), then s.home and s.asked.
   By hand:  node test/fake-releases.js 2.0.1 ..\release [port]     (see TEST-ON-WINDOWS.md)
   answer(req, res) may take a request over and return true. */
const crypto = require("node:crypto"), fs = require("node:fs"), http = require("node:http"), path = require("node:path");
const BASE = "/GHOSTRIDER74/Yearlight";

function fake({ latest = "2.1.0", files = {}, sums, answer = () => false, port = 0 } = {}) {
  const asked = [], all = { ...files };
  if (sums !== null) all["SHA256SUMS.txt"] = Buffer.from(sums ?? Object.entries(files).map(([n, b]) => `${crypto.createHash("sha256").update(b).digest("hex")} *${n}\n`).join(""));
  const server = http.createServer((req, res) => {
    asked.push({ url: req.url, headers: req.headers });
    if (answer(req, res)) return;
    if (req.url === `${BASE}/releases/latest`) { res.writeHead(302, { location: `${BASE}/releases/tag/v${latest}` }).end(); return; }
    const m = /\/releases\/(download|store)\/v([\d.]+)\/([^/]+)$/.exec(req.url), name = m && decodeURIComponent(m[3]);
    if (!m || m[2] !== latest || !Object.hasOwn(all, name)) { res.writeHead(404).end("Not Found"); return; }
    if (m[1] === "download") { res.writeHead(302, { location: req.url.replace("/download/", "/store/") }).end(); return; }   /* GitHub redirects too */
    res.writeHead(200, { "content-length": all[name].length }).end(all[name]);
  });
  return new Promise(done => server.listen(port, "127.0.0.1", () => done({ asked, home: `http://127.0.0.1:${server.address().port}${BASE}`, close: () => { server.closeAllConnections(); return new Promise(r => server.close(r)); } })));
}
module.exports = { fake, BASE };

if (require.main === module) {
  const [version, dir, port] = process.argv.slice(2);
  if (!version || !dir) { console.error("node test/fake-releases.js <version> <folder with the files> [port]"); process.exit(1); }
  const files = {}; for (const n of fs.readdirSync(dir)) if (/^yearlight.*\.(exe|deb|appimage)$/i.test(n)) files[n] = fs.readFileSync(path.join(dir, n));
  const own = path.join(dir, "SHA256SUMS.txt");                /* put a wrong one in the folder to see it being refused */
  fake({ latest: version, files, sums: fs.existsSync(own) ? fs.readFileSync(own, "utf8") : undefined, port: Number(port) || 8099 }).then(s => console.log(`PLANNER_UPDATE_HOME=${s.home}\nServing version ${version}: ${Object.keys(files).join(", ") || "no files"}\nCtrl+C stops it`));
}
