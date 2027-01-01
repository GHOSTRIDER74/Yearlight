/* A small remote control for Chrome, Edge or Chromium, with no packages.
   Every run gets its own empty browser profile, so nobody's real planner is touched. */
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const PLACES = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
];

export const wait = ms => new Promise(done => setTimeout(done, ms));

/** The address of a page file, with an optional query such as "test" or "demo&now=2027-01-03T20:00" */
export const pageUrl = (file, query = "") => pathToFileURL(resolve(file)).href + (query ? "?" + query : "");

export async function openBrowser({ args = [] } = {}) {
  const program = PLACES.find(p => p && existsSync(p));
  if (!program) throw new Error("No Chrome, Edge or Chromium found. Set CHROME_PATH to one.");
  const profile = mkdtempSync(join(tmpdir(), "yearlight-"));
  const child = spawn(program, [
    "--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`,
    "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--disable-background-networking",
    "--hide-scrollbars", "--mute-audio", "--force-color-profile=srgb", ...(process.env.CI ? ["--no-sandbox"] : []), ...args, "about:blank",
  ], { stdio: ["ignore", "ignore", "pipe"] });

  const address = await new Promise((ok, fail) => {
    let text = "";
    const late = setTimeout(() => fail(new Error("The browser did not start: " + text.slice(-400))), 30000);
    child.stderr.on("data", chunk => {
      text += chunk;
      const found = /DevTools listening on (ws:\S+)/.exec(text);
      if (found) { clearTimeout(late); ok(found[1]); }
    });
    child.on("exit", code => fail(new Error(`The browser stopped (${code}): ${text.slice(-400)}`)));
  });

  const socket = new WebSocket(address);
  await new Promise((ok, fail) => { socket.onopen = ok; socket.onerror = () => fail(new Error("No connection to the browser")); });
  let last = 0;
  const waiting = new Map(), listeners = new Set();
  socket.onmessage = event => {
    const m = JSON.parse(event.data);
    if (m.id) {
      const w = waiting.get(m.id);
      waiting.delete(m.id);
      if (m.error) w.fail(new Error(`${w.method}: ${m.error.message}`)); else w.ok(m.result);
    } else for (const f of listeners) f(m);
  };
  const send = (method, params = {}, sessionId) => new Promise((ok, fail) => {
    const id = ++last;
    waiting.set(id, { ok, fail, method });
    socket.send(JSON.stringify({ id, method, params, sessionId }));
  });

  /** Opens a page in a window of its own: the planner does not paint its sky in a tab nobody sees. `problems` collects console errors and uncaught exceptions as they happen. */
  async function newPage({ width = 1440, height = 900, scale = 1, phone = false, dark = null, reducedMotion = false } = {}) {
    const { targetId } = await send("Target.createTarget", { url: "about:blank", newWindow: true });
    const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
    const call = (method, params) => send(method, params, sessionId);
    const problems = [], loads = [];
    listeners.add(m => {
      if (m.sessionId !== sessionId) return;
      if (m.method === "Runtime.exceptionThrown") {
        const d = m.params.exceptionDetails;
        problems.push((d.exception && d.exception.description) || d.text);
      }
      if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") problems.push(m.params.args.map(a => a.value ?? a.description).join(" "));
      if (m.method === "Log.entryAdded" && m.params.entry.level === "error") problems.push(m.params.entry.text);
      if (m.method === "Page.loadEventFired") loads.splice(0).forEach(f => f());
    });
    for (const d of ["Page", "Runtime", "Log"]) await call(d + ".enable");
    const page = {
      call, problems,
      async size(w, h, s = scale, mobile = phone) {
        await call("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: s, mobile });
        await call("Emulation.setTouchEmulationEnabled", { enabled: mobile });
      },
      async media({ dark: d = null, reducedMotion: r = false }) {
        const features = [{ name: "prefers-reduced-motion", value: r ? "reduce" : "no-preference" }];
        if (d !== null) features.push({ name: "prefers-color-scheme", value: d ? "dark" : "light" });
        await call("Emulation.setEmulatedMedia", { features });
      },
      async open(url) {
        const loaded = new Promise(done => loads.push(done));
        await call("Page.navigate", { url });
        await loaded;
      },
      /** Runs code in the page and returns its value. Promises are waited for. */
      async run(code) {
        const r = await call("Runtime.evaluate", { expression: code, awaitPromise: true, returnByValue: true, userGesture: true });
        if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text);
        return r.result.value;
      },
      async until(code, ms = 15000, what = code) {
        const end = Date.now() + ms;
        while (Date.now() < end) { if (await page.run(code)) return; await wait(60); }
        throw new Error("Waited too long for: " + what);
      },
      async click(x, y, count = 1) {
        for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) await call("Input.dispatchMouseEvent", { type, x, y, button: type === "mouseMoved" ? "none" : "left", clickCount: count });
      },
      type: text => call("Input.insertText", { text }),
      async key(key, { ctrl = false, shift = false, alt = false } = {}) {
        const CODES = { Enter: 13, Escape: 27, Tab: 9, Backspace: 8, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, " ": 32 };
        const windowsVirtualKeyCode = CODES[key] || key.toUpperCase().charCodeAt(0);
        const text = key === "Enter" ? "\r" : key.length === 1 && !ctrl && !alt ? key : undefined;
        const base = { key, windowsVirtualKeyCode, modifiers: (alt ? 1 : 0) + (ctrl ? 2 : 0) + (shift ? 8 : 0) };
        await call("Input.dispatchKeyEvent", { type: text ? "keyDown" : "rawKeyDown", text, ...base });
        await call("Input.dispatchKeyEvent", { type: "keyUp", ...base });
      },
      async shot(file, { full = false, clip } = {}) {
        const { data } = await call("Page.captureScreenshot", { format: "png", captureBeyondViewport: full, ...(clip ? { clip: { scale: 1, ...clip } } : {}) });
        writeFileSync(file, Buffer.from(data, "base64"));
        return file;
      },
      close: () => send("Target.closeTarget", { targetId }),
    };
    await page.size(width, height, scale, phone);
    await page.media({ dark, reducedMotion });
    return page;
  }

  return {
    newPage, send,
    async close() {
      const gone = new Promise(done => child.once("exit", done));
      try { await send("Browser.close"); } catch { child.kill(); }
      await Promise.race([gone, wait(5000)]);
      /* Chrome lets go of its files a little after it has ended */
      for (let i = 0; i < 50; i++) { try { rmSync(profile, { recursive: true, force: true }); return; } catch { await wait(200); } }
      console.log("Still in use, please delete it later: " + profile);
    },
  };
}
