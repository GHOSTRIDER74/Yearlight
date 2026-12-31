/* Fails if anything that could use the network finds its way into the planner.
   node tools/check-offline.mjs
   The page may use none at all. In the desktop app only lib/update.js may, for the check for new versions. */
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const root = fileURLToPath(new URL("..", import.meta.url));
const WAYS = [
  /\bfetch\s*\(/, /\bXMLHttpRequest\b/, /\bWebSocket\b/, /\bWebTransport\b/, /\bEventSource\b/, /\bsendBeacon\b/, /\bRTCPeerConnection\b/,
  /\bimportScripts\b/, /\bserviceWorker\b/, /\bimport\s*\(/, /@import\b/, /\burl\(\s*["']?(?:https?:)?\/\//i,
  /\b(?:src|srcset|action|poster)\s*[:=]\s*["'`](?:https?:)?\/\//i, /<link\b[^>]*href=["'](?:https?:)?\/\//i,
];
const APP = [...WAYS, /require\(\s*["'](?:node:)?(?:https?|http2|net|tls|dgram|dns)["']\s*\)/, /\bnet\.request\b/, /\bautoUpdater\b/];
const ONLY = "desktop/lib/update.js"; /* the one exception, described in PRIVACY.md */

const files = dir => readdirSync(join(root, dir), { withFileTypes: true }).flatMap(e => (e.isDirectory() ? files(`${dir}/${e.name}`) : [`${dir}/${e.name}`]));
const found = [];
const look = (name, ways) => readFileSync(join(root, name), "utf8").split("\n").forEach((line, i) => {
  if (ways.some(w => w.test(line))) found.push(`${name}:${i + 1}  ${line.trim().slice(0, 120)}`);
});
for (const f of files("src")) if (/\.(js|css|html)$/.test(f)) look(f, WAYS);
look("planner.html", WAYS);
for (const f of ["desktop/main.js", "desktop/preload.js", ...files("desktop/lib")]) if (f !== ONLY) look(f, APP);

const policy = /<meta http-equiv="Content-Security-Policy" content="([^"]*)"/.exec(readFileSync(join(root, "planner.html"), "utf8"));
if (!policy || !/default-src 'none'/.test(policy[1]) || /https?:|\*/.test(policy[1])) found.push("planner.html: the policy that blocks the network is missing or has a hole");

console.log(found.length ? "This could use the network:\n  " + found.join("\n  ") : `No network code in the page, and in the app only in ${ONLY}`);
process.exitCode = found.length ? 1 : 0;
