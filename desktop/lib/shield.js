"use strict";
/* Keeps the page in its box: one private address, one file served, no network, no pop-ups, no permissions.
   All of this holds for everything the browser part of the app does, so for every page, always. The one thing that does go out is
   the check for new versions. It does not pass through here: lib/update.js makes it in the main process with Node's own fetch,
   which the page cannot reach. The page can only send the few words that preload.js lets through, never an address. */
const crypto = require("node:crypto");
const fs = require("node:fs");
const { app, protocol, session } = require("electron");

const HOME = "app://planner/";
const SEARCH = { "": "real", "?demo": "other", "?test": "other", "?quick": "quick" };

/* Which part of the planner an address belongs to: "real", "other" (the sample and the self-test) or "quick". Null for anything else. */
function placeOf(url) {
  let u; try { u = new URL(url); } catch { return null; }
  return u.protocol === "app:" && u.host === "planner" && u.pathname === "/" && !u.username && !u.password && Object.hasOwn(SEARCH, u.search) ? SEARCH[u.search] : null;
}

/* Before the app is ready */
function early() {
  app.enableSandbox();
  protocol.registerSchemesAsPrivileged([{ scheme: "app", privileges: { standard: true, secure: true } }]);
  app.commandLine.appendSwitch("host-resolver-rules", "MAP * ~NOTFOUND");   /* no name on the internet can be looked up */
  app.commandLine.appendSwitch("proxy-server", "127.0.0.1:9"); app.commandLine.appendSwitch("proxy-bypass-list", "<-loopback>");   /* and whatever would go out regardless ends at a closed door */
  for (const s of ["disable-background-networking", "disable-component-update", "disable-domain-reliability", "no-pings"]) app.commandLine.appendSwitch(s);

  app.on("web-contents-created", (_e, wc) => {
    wc.setWebRTCIPHandlingPolicy("disable_non_proxied_udp");   /* calls between browsers do not ask the other locks */
    wc.setWindowOpenHandler(() => ({ action: "deny" }));
    wc.on("will-attach-webview", e => e.preventDefault());
    /* The planner may move between its own page, the sample and the self-test. Nothing else, and never in or out of the quick-add box. */
    const guard = e => { const to = placeOf(e.url), here = placeOf(wc.getURL()); if (to === null || to === "quick" || here === "quick") e.preventDefault(); };
    wc.on("will-navigate", guard); wc.on("will-redirect", guard); wc.on("will-frame-navigate", guard);
  });
  app.on("certificate-error", (e, _wc, _url, _err, _cert, done) => { e.preventDefault(); done(false); });
}

/* The page as it is served, with a policy that only lets its own script run */
function pageFrom(file) {
  const html = fs.readFileSync(file, "utf8").replace(/\r\n?/g, "\n");
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => `'sha256-${crypto.createHash("sha256").update(m[1]).digest("base64")}'`);
  const policy = ["default-src 'none'", `script-src ${scripts.join(" ")}`, "style-src 'unsafe-inline'", "img-src data: blob:", "font-src data:", "connect-src 'none'", "worker-src 'none'", "frame-src 'none'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'"].join("; ");
  return { html, headers: { "content-type": "text/html; charset=utf-8", "content-security-policy": policy, "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "cache-control": "no-store" } };
}

/* Once the app is ready. download(item) decides where a file the page made is saved. */
function raise(file, download) {
  const page = pageFrom(file), ses = session.defaultSession;
  protocol.handle("app", req => {
    const known = req.method === "GET" && placeOf(req.url) !== null;
    return known ? new Response(page.html, { headers: page.headers }) : new Response("Not here", { status: 404 });
  });
  ses.webRequest.onBeforeRequest((d, done) => done({ cancel: !(placeOf(d.url) !== null || d.url.startsWith("data:") || d.url.startsWith(`blob:${HOME}`) || (!app.isPackaged && d.url.startsWith("devtools:"))) }));
  ses.setPermissionRequestHandler((_wc, _what, done) => done(false));
  ses.setPermissionCheckHandler(() => false);
  ses.setDevicePermissionHandler(() => false);
  ses.setSpellCheckerEnabled(false);                           /* its word lists would be downloaded */
  ses.on("will-download", (e, item) => { if (item.getURL().startsWith(`blob:${HOME}`)) download(item); else e.preventDefault(); });
}

module.exports = { HOME, placeOf, early, raise, pageFrom };
