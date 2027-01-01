/* Proves on a real Windows computer that nobody loses anything when 1.0.0 ("2027 Planner") becomes Yearlight.
   It really installs, uses and uninstalls both versions, so it refuses to start when any version is installed already.

     node tools/upgrade-windows.mjs <work folder> --old <2027-Planner-Setup-1.0.0.exe> [--new <setup>] [--portable <exe>] [--only a,b]

   --new and --portable are by default the ones in release/, made with "npm run build:windows" in desktop/.
   Parts for --only: upgrade, running, open, stopped, blocked, fresh, portable, update. Without it, all of them run.
   "update" lets the installed app replace itself, with a stand-in for GitHub on this computer. It needs --next <setup of a newer version>;
   TEST-ON-WINDOWS.md, part C, says how to build one.

   - Every planner it opens lives in a folder of its own inside the work folder (PLANNER_DATA_DIR). A real planner is never opened.
   - The page is used through its debugging port, with real clicks and keys. The screen is never photographed.
   - Whatever it adds to the computer goes away at the end, and it compares the computer with how it was before. */
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { basename, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const option = (name, or) => {
  const i = args.indexOf("--" + name);
  return i < 0 ? or : args[i + 1];
};
const stop = text => {
  console.error(text);
  process.exit(2);
};
if (process.platform !== "win32") stop("This one is for Windows.");
if (!args[0] || args[0].startsWith("--")) stop("Say where to work: node tools/upgrade-windows.mjs <folder> --old <setup of 1.0.0>");

const WORK = resolve(args[0]),
  TEMP = join(WORK, "temp") /* the portable version unpacks itself there */,
  release = name => fileURLToPath(new URL(`../release/${name}`, import.meta.url));
/* --new and --portable have to be this version */
const NUMBER = JSON.parse(readFileSync(new URL("../desktop/package.json", import.meta.url), "utf8")).version;
const SETUPS = {
  old: option("old", ""),
  new: option("new", release(`Yearlight-Setup-${NUMBER}.exe`)),
  portable: option("portable", release(`Yearlight-Portable-${NUMBER}.exe`)),
  ...(option("next") ? { next: option("next") } : {}),
};
for (const [k, f] of Object.entries(SETUPS)) if (!f || !existsSync(f)) stop(`There is no file for --${k}: ${f || "nothing given"}`);
const PARTS = ["upgrade", "running", "open", "stopped", "blocked", "fresh", "portable", ...(SETUPS.next ? ["update"] : [])],
  only = option("only", PARTS.join(",")).split(",");
for (const p of only) if (!PARTS.includes(p)) stop(`There is no part "${p}". The parts are ${PARTS.join(", ")}.`);

const OLD = "2027 Planner",
  NEW = "Yearlight",
  ID = "local.planner2027",
  TOAST = "{73AB7C78-BB3B-4A24-B4A8-650C148D26B9}";
const wait = ms => new Promise(done => setTimeout(done, ms));
const sleep = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
let good = 0,
  bad = 0;
const check = (what, ok, more = "") => {
  if (ok) good++;
  else bad++;
  console.log(`  ${ok ? "ok  " : "FAIL"} ${what}${ok || more === "" ? "" : `\n         ${typeof more === "string" ? more : JSON.stringify(more)}`}`);
  return ok;
};
const same = (what, got, want) =>
  check(what, JSON.stringify(got) === JSON.stringify(want), `got      ${JSON.stringify(got)}\n         expected ${JSON.stringify(want)}`);
async function until(what, test, ms = 20000) {
  for (const end = Date.now() + ms; Date.now() < end; await wait(50)) {
    const x = await test();
    if (x) return x;
  }
  throw new Error("Waited too long for: " + what);
}

/* ---- the computer ---- */
const powershell = code =>
  execFileSync(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-Command", `[Console]::OutputEncoding=[Text.Encoding]::UTF8; $ErrorActionPreference='Stop'; ${code}`],
    { encoding: "utf8", windowsHide: true, maxBuffer: 1e8 },
  ).trim();
const [DESKTOP, DOCUMENTS, MENU, LOCAL, ROAMING] = powershell(
  "'Desktop','MyDocuments','Programs','LocalApplicationData','ApplicationData' | % { [Environment]::GetFolderPath($_) }",
).split(/\r?\n/);
const PROGRAMS = join(LOCAL, "Programs"),
  VERSION = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion";
const RUN = `${VERSION}\\Run`,
  APPROVED = `${VERSION}\\Explorer\\StartupApproved\\Run`,
  INSTALLED = `${VERSION}\\Uninstall`,
  CLSID = `HKCU\\Software\\Classes\\CLSID\\${TOAST}`;
const reg = (...a) => {
  const r = spawnSync("reg.exe", a, { encoding: "utf8", windowsHide: true });
  return r.status === 0 ? r.stdout : null;
};
/* The values of one key: { name: text }. Null when there is no such key. */
function values(key) {
  const text = reg("query", key);
  if (text === null) return null;
  return Object.fromEntries([...text.matchAll(/^ {4}(.+?) {4}REG_\w+ {4}(.*?)\r?$/gm)].map(m => [m[1], m[2]]));
}
/* Which program Windows opens from an old notification. Any Electron app with this id writes it, even one that runs from source. */
const toastProgram = () => (values(`${CLSID}\\LocalServer32`) || {})["(Default)"] || "";
const keysIn = key =>
  (reg("query", key) || "")
    .split(/\r?\n/)
    .filter(l => l.toLowerCase().startsWith(key.replace("HKCU", "HKEY_CURRENT_USER").toLowerCase() + "\\"))
    .map(l => l.slice(l.lastIndexOf("\\") + 1))
    .sort();
const installed = () =>
  keysIn(INSTALLED)
    .map(k => ({ key: k, ...values(`${INSTALLED}\\${k}`) }))
    .filter(x => [OLD, NEW].includes(x.DisplayName));
const link = file =>
  existsSync(file)
    ? JSON.parse(
        powershell(
          `$l=(New-Object -ComObject WScript.Shell).CreateShortcut('${file.replace(/'/g, "''")}'); @{target=$l.TargetPath;args=$l.Arguments}|ConvertTo-Json -Compress`,
        ),
      )
    : null;
const list = dir => (existsSync(dir) ? readdirSync(dir).sort() : []);
/* The shortcuts in a folder. For those with a name of ours also where they lead. */
const links = dir =>
  readdirSync(dir, { recursive: true })
    .map(String)
    .sort()
    .map(n => (/(2027 Planner|Yearlight)[^\\]*\.lnk$/.test(n) ? `${n} -> ${link(join(dir, n)).target}` : n));

/* Everything a planner could leave behind, as it is right now */
const computer = () => ({
  "Installed apps": keysIn(INSTALLED),
  "Registry, Software": keysIn("HKCU\\Software"),
  "Registry, Run": Object.entries(values(RUN) || {})
    .map(x => x.join(" = "))
    .sort(),
  "Registry, StartupApproved": Object.entries(values(APPROVED) || {})
    .map(x => x.join(" = "))
    .sort(),
  "Registry, notifications": reg("query", CLSID) === null ? [] : [`${TOAST} ${toastProgram()}`],
  "Registry, app ids": keysIn("HKCU\\Software\\Classes\\AppUserModelId"),
  "Registry, notification settings": keysIn(`${VERSION}\\Notifications\\Settings`),
  Programs: list(PROGRAMS),
  "Start menu": links(MENU),
  Desktop: links(DESKTOP),
  Documents: list(DOCUMENTS),
  "AppData, Local": list(LOCAL),
  "AppData, Roaming": list(ROAMING),
});
/* Does a line from that list belong to this test? Another copy of the app, run from source elsewhere, keeps its own. */
const OURS = /2027|planner|yearlight/i,
  mine = line => OURS.test(line) && (!/ -> |^\{/.test(line) || line.includes(WORK) || line.includes(PROGRAMS));

/* ---- the app and its page ---- */
const freePort = () =>
  new Promise(done => {
    const s = createServer().listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => done(port));
    });
  });
const running = pid => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};
const started = new Set();
let latest = null; /* the app that was opened last, for a look at it when something goes wrong */
/* Always with a data folder of its own */
function launch(exe, room, more = [], env = {}) {
  if (!room.startsWith(WORK)) throw new Error("No planner is opened outside the work folder");
  mkdirSync(room, { recursive: true });
  mkdirSync(TEMP, { recursive: true });
  const child = spawn(exe, ["--mute-audio", ...more], { env: { ...process.env, PLANNER_DATA_DIR: room, TEMP, TMP: TEMP, ...env }, stdio: "ignore" });
  started.add(child.pid);
  return child;
}
async function openApp(exe, room, { hidden = true, waitFor = 60000, env = {} } = {}) {
  const port = await freePort(),
    child = launch(exe, room, [`--remote-debugging-port=${port}`, ...(hidden ? ["--hidden"] : [])], env);
  return attach(child, port, { exe, room, hidden, waitFor });
}
async function attach(child, port, { exe, room, hidden = true, waitFor = 60000 }) {
  const target = await until(
    "the planner's page",
    async () => {
      try {
        return (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t => t.type === "page" && t.url.startsWith("app://planner/"));
      } catch {
        return null;
      }
    },
    waitFor,
  );
  const socket = new WebSocket(target.webSocketDebuggerUrl),
    waiting = new Map(),
    problems = [];
  let last = 0;
  await new Promise((ok, fail) => {
    socket.onopen = ok;
    socket.onerror = () => fail(new Error("No connection to the page"));
  });
  socket.onclose = () => {
    for (const w of waiting.values()) w(null);
  };
  socket.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id) {
      waiting.get(m.id)(m);
      waiting.delete(m.id);
    } else if (m.method === "Runtime.exceptionThrown") problems.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    else if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") problems.push(m.params.args.map(a => a.value ?? a.description).join(" "));
    else if (m.method === "Log.entryAdded" && m.params.entry.level === "error") problems.push(m.params.entry.text);
  };
  const call = (method, params = {}) =>
    new Promise(done => {
      const id = ++last;
      waiting.set(id, done);
      socket.send(JSON.stringify({ id, method, params }));
    });
  for (const d of ["Page", "Runtime", "Log"]) await call(d + ".enable");
  await call("Emulation.setFocusEmulationEnabled", { enabled: true });
  const app = {
    pid: child.pid,
    child,
    problems,
    async run(code) {
      const r = await call("Runtime.evaluate", { expression: code, awaitPromise: true, returnByValue: true, userGesture: true });
      if (!r) throw new Error("The page has gone");
      if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text);
      return r.result.result.value;
    },
    see: (what, code, wanted = 20000) => until(what, () => app.run(code), wanted),
    async click(name) {
      const at = await app.see(
        `something called "${name}"`,
        `(name => {
        const all = [...document.querySelectorAll("button, a, input, [role=switch]")].filter(e => e.getClientRects().length), e = all.filter(e => (e.getAttribute("aria-label") || e.textContent).trim() === name).pop();
        if (!e) return null; e.scrollIntoView({ block: "center" }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2];
      })(${JSON.stringify(name)})`,
      );
      for (const type of ["mouseMoved", "mousePressed", "mouseReleased"])
        await call("Input.dispatchMouseEvent", { type, x: at[0], y: at[1], button: type === "mouseMoved" ? "none" : "left", clickCount: 1 });
      await wait(250);
    },
    /* Clicks a field, types, and presses Enter */
    async enter(field, text) {
      await app.click(field);
      await call("Input.insertText", { text });
      await wait(100);
      for (const type of ["keyDown", "keyUp"])
        await call("Input.dispatchKeyEvent", { type, key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, ...(type === "keyDown" ? { text: "\r" } : {}) });
      await wait(400);
    },
    text: () => app.run("document.body.innerText"),
    async picture(file) {
      const r = await call("Page.captureScreenshot", { format: "png" });
      if (r && r.result) writeFileSync(file, Buffer.from(r.result.data, "base64"));
    },
    /* Closes the window, as with its X. A hidden one has none, so the app is opened again first, which brings its window up.
       The first time, the app asks whether to stay in the tray: the answer is Quit. True when it asked. */
    async quit() {
      const main = windowOf(child.pid);
      let asked = false;
      if (hidden) {
        launch(exe, room).once("exit", function () {
          started.delete(this.pid);
        });
        await until("its window", () => hasWindow(main) || !running(main), 90000); /* the portable one unpacks itself first */
        await wait(500);
      }
      const close = () => spawnSync("taskkill.exe", ["/PID", String(main)], { windowsHide: true });
      close();
      await until(
        "the app to quit",
        async () => {
          if (!running(main) && !running(child.pid)) return true;
          if (!(await Promise.race([app.run("document.body.innerText.includes('Keep the planner running?')").catch(() => false), wait(1000)]))) return false;
          asked = true;
          await wait(500);
          await Promise.race([app.click("Quit").catch(() => {}), wait(3000)]);
          return false;
        },
        60000,
      );
      started.delete(child.pid);
      socket.close();
      return asked;
    },
  };
  latest = app;
  await app.see("the first page", "typeof S === 'function' && !!document.querySelector('h1, input')");
  return app;
}
/* The portable version is a small program that unpacks the real one and waits for it */
const windowOf = pid =>
  Number(
    powershell(
      `(Get-CimInstance Win32_Process -Filter 'ParentProcessId=${Number(pid)}' | ? { $_.Name -eq '${NEW}.exe' -and $_.CommandLine -notmatch '--type=' } | select -First 1).ProcessId`,
    ),
  ) || pid;
const hasWindow = pid => Number(powershell(`[long](Get-Process -Id ${Number(pid)} -ErrorAction SilentlyContinue).MainWindowHandle`)) > 0;
const kill = pid => {
  spawnSync("taskkill.exe", ["/PID", String(pid), "/T", "/F"], { windowsHide: true });
  started.delete(pid);
};

/* A dialog of Windows itself that belongs to one process: its words and its window. Null when there is none. */
function dialogOf(pid) {
  const out =
    powershell(`Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes; $A=[System.Windows.Automation.AutomationElement]; $T=[System.Windows.Automation.TreeScope]
    $mine=New-Object System.Windows.Automation.AndCondition((New-Object System.Windows.Automation.PropertyCondition($A::ProcessIdProperty,${Number(pid)})),(New-Object System.Windows.Automation.PropertyCondition($A::ClassNameProperty,'#32770')))
    $d=$A::RootElement.FindFirst($T::Children,$mine); if(!$d){'null';exit}
    $all=$d.FindAll($T::Descendants,[System.Windows.Automation.Condition]::TrueCondition)
    @{title=$d.Current.Name;window=[long]$d.Current.NativeWindowHandle;text=(($all|%{$_.Current.Name}) -join ' | ')}|ConvertTo-Json -Compress`);
  return JSON.parse(out);
}
const dialog = pid => until("a dialog", () => (running(pid) ? dialogOf(pid) : Promise.reject(new Error("The app has gone instead of asking"))), 60000);
/* Presses one of our own buttons in it, and waits until that dialog has gone. This is the message made for it (TDM_CLICK_BUTTON, and
   Electron counts its buttons from 100). A click sent to the button itself gets lost now and then. */
async function press(pid, button) {
  const { window } = await dialog(pid);
  powershell(`$w=Add-Type -PassThru -Name W -MemberDefinition '[DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h,uint m,IntPtr w,IntPtr l);'
    if(!$w::PostMessage([IntPtr]${window},0x466,[IntPtr]${100 + ["Try again", "Quit"].indexOf(button)},[IntPtr]::Zero)){ throw 'the dialog has gone' }`);
  await until(`"${button}" to be taken`, () => !running(pid) || dialogOf(pid)?.window !== window, 15000);
}

/* ---- installing ---- */
const program = exe => (installed()[0] ? join(values(`HKCU\\Software\\${installed()[0].key}`).InstallLocation, exe) : null);
function setup(file) {
  const t = Date.now(),
    r = spawnSync(file, ["/S"], { windowsHide: true, timeout: 400000 });
  if (r.status !== 0) throw new Error(`${basename(file)} ended with ${r.status}`);
  console.log(`       ${basename(file)} took ${Math.round((Date.now() - t) / 1000)} s`);
}
/* The uninstaller copies itself away and returns at once, so the entry going is the sign that it is done */
function uninstall() {
  for (const x of installed()) {
    const [, exe] = /"(.+?)"/.exec(x.QuietUninstallString),
      dir = values(`HKCU\\Software\\${x.key}`)?.InstallLocation;
    spawnSync(exe, ["/currentuser", "/S"], { windowsHide: true });
    for (let i = 0; i < 300 && (reg("query", `${INSTALLED}\\${x.key}`) !== null || existsSync(dir)); i++) sleep(200);
    sleep(500);
  }
}
const autostart = name => ({ command: (values(RUN) || {})[name] ?? null, noted: (values(APPROVED) || {})[name] ?? null });
const setAutostart = (name, command, noted) => {
  reg("add", RUN, "/v", name, "/t", "REG_SZ", "/d", command, "/f");
  if (noted) reg("add", APPROVED, "/v", name, "/t", "REG_BINARY", "/d", noted, "/f");
};
const dropAutostart = name => {
  reg("delete", RUN, "/v", name, "/f");
  reg("delete", APPROVED, "/v", name, "/f");
};

/* ---- a planner in a folder ---- */
const place = room => ({
  old: join(room, "data"),
  new: join(room, "yearlight"),
  oldBackups: join(room, "documents", OLD),
  newBackups: join(room, "documents", NEW),
});
/* Every file below a folder with its fingerprint and time */
const prints = dir =>
  existsSync(dir)
    ? readdirSync(dir, { recursive: true, withFileTypes: true })
        .filter(e => e.isFile())
        .map(e => join(e.parentPath, e.name))
        .map(f => `${relative(dir, f)} ${createHash("sha256").update(readFileSync(f)).digest("hex")} ${statSync(f).mtimeMs}`)
        .sort()
    : null;
const picture = room => {
  const p = place(room);
  return { data: prints(p.old), backups: prints(p.oldBackups) };
};
const state = file => JSON.parse(readFileSync(file, "utf8"));
/* What a person has entered, in a form that is the same in every version of the data */
function entered(s) {
  const all = x => Object.values(x || {}),
    texts = x =>
      all(x)
        .map(y => y.title || y.name)
        .sort();
  return {
    name: s.profile.name,
    goals: texts(s.goals),
    habits: texts(s.habits),
    blocks: all(s.blocks)
      .map(b => `${b.day} ${b.start}-${b.end} ${b.title}`)
      .sort(),
    workouts: Object.entries(s.days)
      .filter(([, d]) => d.workout)
      .map(
        ([k, { workout: w }]) =>
          `${k}: ${w.items.map(i => `${i.ex} ${i.sets.map(x => `${x.w} x ${x.r}${x.done ? "" : " open"}`)}`)}; ${w.runs.map(x => `${x.km} km in ${x.sec} s`)}`,
      ),
    water: Object.entries(s.days)
      .map(([k, d]) => `${k} ${(d.water || []).map(x => x.ml)}`)
      .sort(),
  };
}
/* Uses 1.0.0 as a person would */
async function fill(app) {
  await app.enter("Your name", "Asha");
  await app.see("the greeting", "document.body.innerText.includes('Asha')");
  await app.enter("Type your day in one sentence", "Dentist 23:00 to 23:30");
  await app.click("+250 ml");
  await app.click("Goals");
  await app.enter("Add a goal", "Read 12 books");
  await app.click("Habits");
  await app.enter("Add a habit", "Read 20 pages");
  await app.click("Workout");
  await app.enter("Log a set or a run", "bench press 60 x 8");
  await app.enter("Log a set or a run", "run 5 km 28:00");
  await wait(600);
}
/* So that later comparisons are not between two empty lists */
function holdsAll(room) {
  const x = entered(state(join(place(room).old, "planner.json")));
  same(
    "1.0.0 has saved all of it",
    [x.name, x.goals, x.habits, x.blocks.length, x.workouts.map(w => w.slice(12)), x.water.length],
    ["Asha", ["Read 12 books"], ["Read"], 1, ["bench 60 x 8; 5 km in 1680 s"], 1],
  );
}
/* A room with a planner that 1.0.0 has really made. Made once, copied from then on. */
async function oldRoom(name) {
  const first = join(WORK, "filled"),
    room = join(WORK, name);
  if (!existsSync(join(first, "ready"))) {
    rmSync(first, { recursive: true, force: true });
    const app = await openApp(await oldApp(), first);
    await fill(app);
    await app.quit();
    holdsAll(first);
    writeFileSync(join(first, "ready"), "");
  }
  rmSync(room, { recursive: true, force: true });
  cpSync(first, room, { recursive: true, preserveTimestamps: true });
  return room;
}
/* 1.0.0 as a plain folder, for the parts that need no installing. Its own installer unpacks it. */
async function oldApp() {
  const dir = join(WORK, "app-1.0.0"),
    exe = join(dir, `${OLD}.exe`);
  if (!existsSync(exe)) {
    setup(FILES.old);
    cpSync(join(program(`${OLD}.exe`), ".."), dir, { recursive: true });
    uninstall();
  }
  return exe;
}
/* The same for the new version. The folder is named after the contents of its setup file, so a new build is never mixed up with an older one. */
async function newApp() {
  const dir = join(WORK, `app-${createHash("sha256").update(readFileSync(FILES.new)).digest("hex").slice(0, 8)}`),
    exe = join(dir, `${NEW}.exe`);
  if (!existsSync(exe)) {
    setup(FILES.new);
    cpSync(join(program(`${NEW}.exe`), ".."), dir, { recursive: true });
    uninstall();
  }
  return exe;
}
/* Has the old planner been looked at? A start without one only notes that there were no backups either. */
const movedFrom = room => {
  const f = join(place(room).new, "moved.json");
  return existsSync(f) && !!state(f).seen;
};
/* The new version greets with its news and one question. Answers it with no, so that the page can be used.
   When the old planner is from an earlier year, the look back at that year comes after it, and is closed too. */
async function answer(app) {
  const words = "Look for new versions by itself?";
  await app.see("the question about new versions", `document.body.innerText.includes(${JSON.stringify(words)})`);
  const year = await app.run("NewYear.due()"),
    title = `[...document.querySelectorAll("dialog h2")].map(x => x.textContent).join()`;
  if (year) check("the welcome comes before the look back at the old year", (await app.run(title)).startsWith("Welcome"), await app.run(title));
  await app.click("No, thanks");
  if (!year) return;
  await app.see(`the look back at ${year}`, `${title} === "Your ${year}"`);
  await app.run("Sheets[0].close()");
}
/* The new version has everything the old one had, in the file, in the browser part and on the page */
async function allThere(app, room) {
  await answer(app);
  const p = place(room),
    want = entered(state(join(p.old, "planner.json")));
  await until("the new planner file", () => existsSync(join(p.new, "planner.json")));
  same("everything entered is in the new planner file", entered(state(join(p.new, "planner.json"))), want);
  same("and in the page", entered(JSON.parse(await app.run("JSON.stringify(S())"))), want);
  check("the page greets by name", (await app.text()).includes(want.name));
  check("the daily copies of the browser part are there", await app.run("Store.snapshots().length > 0"));
  /* names only: some of these files cannot be read while the app is open */
  same(
    "no half copy is left",
    readdirSync(p.new, { recursive: true })
      .map(String)
      .filter(x => /\.(moving|tmp)$/.test(x)),
    [],
  );
  check("moved.json says so", movedFrom(room));
  same("no errors in the page", app.problems, []);
}

/* ==================================================================
   THE PARTS
   ================================================================== */
const TODO = {
  /* 1.0.0 is installed, used, and the new version is installed over it */
  async upgrade() {
    const room = join(WORK, "upgrade"),
      p = place(room);
    rmSync(room, { recursive: true, force: true });
    setup(FILES.old);
    same(
      "1.0.0 is installed",
      installed().map(x => `${x.DisplayName} ${x.DisplayVersion}`),
      [`${OLD} 1.0.0`],
    );
    const key = installed()[0].key,
      oldExe = program(`${OLD}.exe`),
      dir = join(oldExe, "..");
    let app = await openApp(oldExe, room, { hidden: false });
    await fill(app);
    await app.click("Settings");
    await app.click("Start with my computer");
    await wait(500);
    const command = autostart(`${OLD} test`).command;
    check("1.0.0 starts with the computer", !!command, "no entry");
    check("closing its window asks about the tray", await app.quit());
    holdsAll(room);
    app = await openApp(oldExe, room);
    await app.click("+250 ml");
    await wait(500);
    await app.quit(); /* a second start, for planner.previous.json */
    mkdirSync(join(p.old, "Backups"), { recursive: true });
    const today = readdirSync(p.oldBackups).find(n => n.startsWith("planner-2027-backup-"));
    check("1.0.0 has made a backup", !!today);
    copyFileSync(join(p.oldBackups, today), join(p.old, "Backups", "planner-2027-backup-2026-11-01.json"));
    copyFileSync(join(p.oldBackups, today), join(p.oldBackups, "planner-2027-backup-2026-11-02.json"));
    setAutostart(OLD, command); /* the real name too: this one is for the installer */
    const before = picture(room);

    setup(FILES.new);
    same(
      "one entry in Installed apps",
      installed().map(x => `${x.key} ${x.DisplayName} ${x.DisplayVersion} ${x.Publisher}`),
      [`${key} ${NEW} ${NUMBER} ${NEW}`],
    );
    const exe = program(`${NEW}.exe`);
    same("one program folder, and it is the same one", [join(exe, ".."), list(PROGRAMS).filter(n => OURS.test(n))], [dir, [basename(dir)]]);
    same(
      "nothing of the old program is in it",
      list(dir).filter(n => n.includes("2027")),
      [],
    );
    check("the new program is", existsSync(exe) && existsSync(join(dir, `Uninstall ${NEW}.exe`)));
    for (const [where, at] of [
      ["Start menu", MENU],
      ["desktop", DESKTOP],
    ]) {
      check(`${where}: the old shortcut is gone`, !existsSync(join(at, `${OLD}.lnk`)));
      same(`${where}: the new one opens the new program`, link(join(at, `${NEW}.lnk`)), { target: exe, args: "" });
    }
    same(
      "the installer pointed the autostart entry at the new program, which gives it the new name when it starts",
      [autostart(OLD), autostart(NEW)],
      [
        { command: `"${exe}" --hidden`, noted: null },
        { command: null, noted: null },
      ],
    );
    same(
      "no copy of an installer is left",
      list(LOCAL).filter(n => /^(planner-2027|yearlight)-updater$/.test(n)),
      [],
    );

    app = await openApp(exe, room, { hidden: false });
    await allThere(app, room);
    await app.picture(join(WORK, "upgraded.png"));
    await until("the new autostart entry of the test room", () => autostart(`${NEW} test`).command && !autostart(`${OLD} test`).command);
    same(
      "the app moved the autostart entry of the test room",
      [autostart(`${OLD} test`), autostart(`${NEW} test`)],
      [
        { command: null, noted: null },
        { command: `"${exe}" --hidden`, noted: null },
      ],
    );
    await app.click("Settings");
    check(
      "and Settings shows it as on",
      await app.run("document.querySelector('[role=switch][aria-label=\"Start with my computer\"]')?.getAttribute('aria-checked') === 'true'"),
    );
    for (const n of ["planner.previous.json", join("Backups", "planner-2027-backup-2026-11-01.json")])
      check(`${n} came along`, existsSync(join(p.new, n)));
    same(
      "all the old backups came along",
      list(p.oldBackups).filter(n => !list(p.newBackups).includes(n)),
      [],
    );
    same("the old folders have not changed by one byte", picture(room), before);
    check("old notifications do not lead to the old program", !toastProgram().includes(OLD), toastProgram());
    await app.click("Goals");
    await app.enter("Add a goal", "Learn the piano");
    check("closing its window does not ask again: the answer came along", !(await app.quit()));
    app = await openApp(exe, room);
    check("a second start keeps what was added since", entered(JSON.parse(await app.run("JSON.stringify(S())"))).goals.includes("Learn the piano"));
    await app.quit();
    same("the old folders are still the same", picture(room), before);

    uninstall();
    same("uninstalled", installed(), []);
    check("the program folder is gone", !existsSync(dir));
    for (const at of [MENU, DESKTOP]) check("its shortcut is gone", !existsSync(join(at, `${NEW}.lnk`)));
    same("its autostart entry is gone", autostart(NEW), { command: null, noted: null });
    check("so is what opens old notifications", !toastProgram().includes(dir), toastProgram());
    check("the planner is still there", entered(state(join(p.new, "planner.json"))).goals.includes("Learn the piano"));
    dropAutostart(`${NEW} test`);
  },

  /* The new version is installed while the old one is in use. It had been switched off in Task Manager. */
  async running() {
    const room = await oldRoom("running");
    setup(FILES.old);
    const oldExe = program(`${OLD}.exe`);
    setAutostart(OLD, `"${oldExe}" --hidden`, "030000000000000000000000");
    const app = await openApp(oldExe, room);
    await app.click("Goals");
    await app.enter("Add a goal", "Typed just before");
    await wait(700);
    setup(FILES.new);
    check("the old version was closed", !running(app.pid));
    started.delete(app.pid);
    same(
      "one entry in Installed apps",
      installed().map(x => `${x.DisplayName} ${x.DisplayVersion}`),
      [`${NEW} ${NUMBER}`],
    );
    same(
      "what was off in Task Manager stays off",
      [autostart(OLD), autostart(NEW)],
      [
        { command: `"${program(`${NEW}.exe`)}" --hidden`, noted: "030000000000000000000000" },
        { command: null, noted: null },
      ],
    );
    const before = picture(room),
      next = await openApp(program(`${NEW}.exe`), room);
    await allThere(next, room);
    check("with the last thing typed", entered(JSON.parse(await next.run("JSON.stringify(S())"))).goals.includes("Typed just before"));
    await next.quit();
    same("the old folders have not changed", picture(room), before);
    setup(FILES.new);
    same(
      "installing the same version again changes nothing",
      installed().map(x => `${x.DisplayName} ${x.DisplayVersion}`),
      [`${NEW} ${NUMBER}`],
    );
    uninstall();
    same("uninstalling takes the entry along", autostart(OLD), { command: null, noted: null });
  },

  /* The old version is open, from another folder, when the new one starts */
  async open() {
    const room = await oldRoom("open"),
      p = place(room),
      old = await openApp(await oldApp(), room),
      exe = await newApp(),
      port = await freePort();
    const next = launch(exe, room, [`--remote-debugging-port=${port}`, "--hidden"]);
    let d = await dialog(next.pid);
    check("it says that the old version is still open", d.text.includes(`${OLD} is still open`), d);
    console.log(`       "${d.text.slice(0, 400)}"`);
    check("nothing was copied", !existsSync(join(p.new, "planner.json")) && !existsSync(p.newBackups));
    await press(next.pid, "Try again");
    d = await dialog(next.pid);
    check("trying again with it still open asks again", d.text.includes("still open"));
    await old.click("Goals");
    await old.enter("Add a goal", "Added while it waited");
    await wait(600);
    await old.quit();
    await press(next.pid, "Try again");
    const app = await attach(next, port, { exe, room });
    await allThere(app, room);
    check("with what was added meanwhile", entered(state(join(p.new, "planner.json"))).goals.includes("Added while it waited"));
    await app.quit();
  },

  /* The new version is killed again and again while it copies. The planner comes first and the backups follow. */
  async stopped() {
    const room = await oldRoom("stopped"),
      p = place(room),
      exe = await newApp(),
      done = () => existsSync(join(p.new, "moved.json")) && state(join(p.new, "moved.json")).backups === true;
    mkdirSync(join(p.old, "Backups"), { recursive: true });
    const heavy = `{"app":"planner-2027","state":${readFileSync(join(p.old, "planner.json"), "utf8")},"filler":"${"x".repeat(3e7)}"}`; /* enough for the copy to take a while */
    for (let i = 1; i <= 30; i++) writeFileSync(join(p.old, "Backups", `planner-2027-backup-2026-11-${String(i).padStart(2, "0")}.json`), heavy);
    const before = picture(room);
    let halfway = 0;
    for (const files of [1, 6, 14, 22]) {
      const child = launch(exe, room, ["--hidden"]);
      await until("the copy to get going", () => list(join(p.new, "Backups")).length >= files || done());
      kill(child.pid);
      await until("it to be gone", () => !running(child.pid));
      if (!done()) {
        halfway++;
        same(`killed after ${files} files: the planner is whole`, entered(state(join(p.new, "planner.json"))), entered(state(join(p.old, "planner.json"))));
      }
    }
    check("it was caught halfway at least twice", halfway >= 2, halfway);
    const app = await openApp(exe, room);
    await allThere(app, room);
    await until("the last of the backups", done, 120000);
    same(
      "all 30 heavy files arrived whole",
      prints(join(p.new, "Backups")).map(x => x.split(" ")[1]),
      before.data.filter(x => x.startsWith("Backups")).map(x => x.split(" ")[1]),
    );
    await app.quit();
    same("the old folders have not changed", picture(room), before);
    rmSync(room, { recursive: true, force: true });
  },

  /* Copying cannot work: something else is in the way */
  async blocked() {
    const room = await oldRoom("blocked"),
      p = place(room),
      exe = await newApp(),
      wall = join(p.new, "planner.json.moving"),
      before = picture(room);
    mkdirSync(wall, { recursive: true }); /* a folder where a file has to go */
    let child = launch(exe, room, ["--hidden"]),
      d = await dialog(child.pid);
    check("it says that the planner could not be brought across, and where it is", d.text.includes("could not be brought across") && d.text.includes(p.old), d);
    console.log(`       "${d.text.slice(0, 700)}"`);
    await press(child.pid, "Quit");
    await until("it to quit", () => !running(child.pid));
    check("Quit leaves no empty planner behind", !existsSync(join(p.new, "planner.json")));
    started.delete(child.pid);
    const port = await freePort();
    child = launch(exe, room, [`--remote-debugging-port=${port}`, "--hidden"]);
    await dialog(child.pid);
    rmSync(wall, { recursive: true });
    await press(child.pid, "Try again");
    const app = await attach(child, port, { exe, room });
    await allThere(app, room);
    await app.quit();
    same("the old folders have not changed", picture(room), before);
  },

  /* A computer that never had 1.0.0 */
  async fresh() {
    const room = join(WORK, "fresh"),
      p = place(room);
    rmSync(room, { recursive: true, force: true });
    setup(FILES.new);
    same(
      "installed",
      installed().map(x => `${x.DisplayName} ${x.DisplayVersion}`),
      [`${NEW} ${NUMBER}`],
    );
    const exe = program(`${NEW}.exe`),
      dir = join(exe, "..");
    same("its program folder has the new name", basename(dir), "yearlight");
    for (const at of [MENU, DESKTOP]) same("shortcut", link(join(at, `${NEW}.lnk`)), { target: exe, args: "" });
    const app = await openApp(exe, room);
    check(
      "it asks for a name",
      await app.run(
        "!!document.querySelector('input[aria-label=\"Your name\"], input[placeholder=\"Your name\"]') || document.body.innerText.includes('name')",
      ),
    );
    check("nothing pretends to have been moved", !movedFrom(room) && !existsSync(p.old) && !existsSync(p.oldBackups));
    await app.enter("Your name", "Maya");
    await wait(700);
    same("no errors in the page", app.problems, []);
    await app.quit();
    same("the planner is in the new folder", state(join(p.new, "planner.json")).profile.name, "Maya");
    uninstall();
    same(
      "uninstalled",
      [installed(), existsSync(dir), existsSync(join(MENU, `${NEW}.lnk`)), existsSync(join(DESKTOP, `${NEW}.lnk`))],
      [[], false, false, false],
    );
    check("the planner stays", existsSync(join(p.new, "planner.json")));
  },

  /* The version that is not installed */
  async portable() {
    /* other parts may have run the app from a plain folder, and those shortcuts are not for this one to remove */
    const shortcuts = () => [NEW, OLD].map(n => link(join(MENU, `${n}.lnk`))?.target ?? null);
    const room = await oldRoom("portable"),
      before = picture(room),
      found = shortcuts();
    setAutostart(`${OLD} test`, `"${join(WORK, "gone", "2027-Planner-Portable-1.0.0.exe")}" --hidden`);
    const app = await openApp(FILES.portable, room, { waitFor: 120000 });
    await allThere(app, room);
    await until("the new autostart entry", () => autostart(`${NEW} test`).command && !autostart(`${OLD} test`).command);
    same(
      "autostart now opens the file that was double-clicked",
      [autostart(`${OLD} test`), autostart(`${NEW} test`)],
      [
        { command: null, noted: null },
        { command: `"${FILES.portable}" --hidden`, noted: null },
      ],
    );
    await app.quit();
    same("the old folders have not changed", picture(room), before);
    same("the shortcuts are as it found them", shortcuts(), found);
    check("nor what opens old notifications", !toastProgram().includes(NEW), toastProgram());
    dropAutostart(`${NEW} test`);
  },

  /* The installed app looks for a new version, and replaces itself. GitHub is played by desktop/test/fake-releases.js. */
  async update() {
    /* An installer does not pass the test's settings on, so the new version opens with the real folders of whoever is signed in */
    const real = [join(ROAMING, NEW), join(ROAMING, OLD), join(DOCUMENTS, NEW), join(DOCUMENTS, OLD)].filter(existsSync);
    if (real.length) throw new Error(`This part would open a real planner: ${real.join(", ")}`);
    const { fake } = createRequire(import.meta.url)("../desktop/test/fake-releases.js"),
      name = basename(FILES.next),
      version = /(\d+\.\d+\.\d+)\.exe$/.exec(name)[1],
      bytes = readFileSync(FILES.next),
      port = await freePort(),
      good = { latest: version, files: { [name]: bytes }, port };
    let github = await fake(good);
    const between = async options => {
      await github.close();
      github = options && (await fake({ ...good, ...options }));
    };
    const room = await oldRoom("update"),
      p = place(room);
    setup(FILES.new);
    const exe = program(`${NEW}.exe`),
      app = await openApp(exe, room, { env: { PLANNER_UPDATE_HOME: github.home } });
    await allThere(app, room);
    await app.click("Settings");
    const card = `(document.querySelector('[aria-label="Version and updates"]') || document.createElement("i")).innerText`,
      says = (what, words) =>
        app
          .see(words, `${card}.includes(${JSON.stringify(words)})`, 90000)
          .then(() => check(what, true))
          .catch(async () => check(what, false, await app.run(card))),
      untouched = () => {
        const dir = join(p.new, "Updates");
        same("nothing is left of the download, and nothing was installed", [list(dir), installed()[0].DisplayVersion, running(app.pid)], [[], NUMBER, true]);
      };
    same("nothing goes out before somebody asks for it", github.asked, []);
    await app.click("Check for updates");
    await says("a new version is found", `Version ${version} is out.`);
    same("one small request was enough", github.asked.length, 1);
    await between(null);
    await app.click("Check for updates");
    await says("offline", "GitHub could not be reached");
    const glasses = () => Object.values(state(join(p.new, "planner.json")).days).reduce((n, d) => n + (d.water || []).length, 0),
      drunk = glasses();
    await app.click("Today");
    await app.click("+250 ml");
    await wait(700);
    same("the planner goes on", glasses(), drunk + 1);
    await app.click("Settings");
    github = await fake({ ...good, latest: "1.0.0" });
    await app.click("Check for updates");
    await says("an older version is no news", "You have the newest version.");
    await between({ sums: `${"0".repeat(64)} *${name}\n` });
    await app.click("Check for updates");
    await says("found again", `Version ${version} is out.`);
    await app.click("Update now");
    await says("a damaged download is refused", "does not match its published checksum");
    untouched();
    await between({
      answer: (req, res) => {
        if (!req.url.includes("/store/") || !req.url.endsWith(".exe")) return false;
        res.writeHead(200, { "content-length": bytes.length });
        res.write(bytes.subarray(0, bytes.length >> 1), () => setTimeout(() => res.destroy(), 300));
        return true;
      },
    });
    await app.click("Update now");
    await says("a download that breaks off is refused", "The download stopped before it was finished");
    untouched();

    /* noted, so that they go away even when this program is stopped here */
    const made = [join(ROAMING, NEW), join(DOCUMENTS, NEW)];
    writeFileSync(NOTE, JSON.stringify({ ...state(NOTE), made }));
    await between({});
    const want = entered(state(join(p.new, "planner.json")));
    await app.click("Update now");
    await until("the app to close", () => !running(app.pid), 180000);
    started.delete(app.pid);
    await until("the new version to be installed", () => installed()[0]?.DisplayVersion === version, 180000);
    const now = program(`${NEW}.exe`),
      opened = () =>
        Number(
          powershell(
            `(Get-CimInstance Win32_Process -Filter "Name='${NEW}.exe'" | ? { $_.ExecutablePath -eq '${now.replace(/'/g, "''")}' -and $_.CommandLine -notmatch '--type=' } | select -First 1).ProcessId`,
          ),
        );
    const pid = await until("the new version to open by itself", opened, 120000);
    check("the new version opens by itself", true);
    await until("its window", () => hasWindow(pid), 60000);
    await wait(3000);
    spawnSync("taskkill.exe", ["/PID", String(pid)], { windowsHide: true });
    await until("it to close again", () => !running(pid), 60000);
    clear(made);

    same("one entry in Installed apps", installed().map(x => `${x.DisplayName} ${x.DisplayVersion}`), [`${NEW} ${version}`]);
    same("the planner was backed up first", entered(state(join(p.newBackups, `planner-2027-before-${version}.json`)).state), want);
    const next = await openApp(now, room, { env: { PLANNER_UPDATE_HOME: github.home } });
    same("everything is still there", entered(JSON.parse(await next.run("JSON.stringify(S())"))), want);
    await next.click("Settings");
    await next.see("the new number", `${card}.includes("Version ${version}")`);
    await until("the installer to be thrown away", () => !list(join(p.new, "Updates")).length, 120000);
    check("the downloaded installer is thrown away", true);
    same("no errors in the page", next.problems, []);
    await next.quit();
    await github.close();
  },
};

/* ==================================================================
   BEFORE AND AFTER
   ================================================================== */
/* What is put away during the test is noted in the work folder. If this program is stopped halfway, the next run puts it back first. */
const NOTE = join(WORK, "put-away.json"),
  LEFT = join(LOCAL, "planner-2027-updater"),
  KEPT = `${LEFT}.kept-by-test`;
/* Folders that were not there before and that a part of this test has made */
const clear = dirs => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
};
function putBack() {
  for (const pid of [...started]) kill(pid);
  const { links: away, toast, aside, made = [] } = JSON.parse(readFileSync(NOTE, "utf8"));
  uninstall();
  clear(made);
  for (const n of [OLD, NEW]) for (const more of ["", " test"]) dropAutostart(n + more);
  /* A copy that ran from the work folder registers itself for notifications, as every Electron app does */
  for (const n of [OLD, NEW]) {
    const f = join(MENU, `${n}.lnk`),
      l = link(f);
    if (l && (l.target.startsWith(WORK) || !existsSync(l.target))) rmSync(f);
  }
  for (const { file, copy, at } of away)
    if (!existsSync(file)) {
      copyFileSync(copy, file);
      utimesSync(file, at / 1000, at / 1000);
    }
  if (toastProgram().includes(WORK)) reg("delete", CLSID, "/f");
  if (toast && !toastProgram()) reg("add", `${CLSID}\\LocalServer32`, "/ve", "/t", "REG_SZ", "/d", toast, "/f");
  if (aside && existsSync(KEPT)) {
    rmSync(LEFT, { recursive: true, force: true });
    renameSync(KEPT, LEFT);
  } else if (!aside) rmSync(LEFT, { recursive: true, force: true });
  rmSync(NOTE);
}
mkdirSync(WORK, { recursive: true });
if (existsSync(NOTE)) {
  console.log("The last run was cut off. Cleaning up after it first.");
  putBack();
}

const there = installed();
if (there.length)
  stop(`${there.map(x => `${x.DisplayName} ${x.DisplayVersion}`).join(", ")} is installed here. This test would replace and remove it, so it stops.`);
const was = computer(),
  entry = [...was["Registry, Run"], ...was["Registry, StartupApproved"]].find(n => /^(2027 Planner|Yearlight)( test)? = /.test(n));
if (entry) stop(`There is an autostart entry already: ${entry}. This test must not touch it, so it stops.`);
const FILES = Object.fromEntries(
  Object.entries(SETUPS).map(([k, f]) => {
    const to = join(WORK, basename(f));
    if (resolve(f) !== to) copyFileSync(f, to);
    return [k, to];
  }),
);
/* An earlier 1.0.0 may have left a copy of its installer, which the new installer throws away. Another copy of the app, run from
   source, may have made a shortcut and a registry entry for itself. All of that is put aside and comes back at the end. */
const away = [MENU, DESKTOP]
  .flatMap((at, i) => [OLD, NEW].map(n => ({ file: join(at, `${n}.lnk`), copy: join(WORK, `${n} ${i}.lnk`) })))
  .filter(x => existsSync(x.file))
  .map(x => ({ ...x, at: statSync(x.file).mtimeMs }));
for (const { file, copy } of away) copyFileSync(file, copy);
writeFileSync(NOTE, JSON.stringify({ links: away, toast: toastProgram(), aside: existsSync(LEFT) }));
for (const { file } of away) {
  console.log(`Put away until the end: ${file}`);
  rmSync(file);
}
if (existsSync(LEFT)) renameSync(LEFT, KEPT);

try {
  for (const part of only) {
    console.log(`\n${part}`);
    const t = Date.now();
    try {
      await TODO[part]();
    } catch (e) {
      check(`${part} ran to its end`, false, String(e.stack).slice(-1500));
      for (const d of [...started].map(pid => running(pid) && dialogOf(pid))) if (d) console.log(`       a dialog is still open: ${JSON.stringify(d.text).slice(0, 400)}`);
      if (latest && running(latest.pid)) {
        const file = join(WORK, `${part}-failed.png`);
        await Promise.race([latest.picture(file), wait(5000)]);
        console.log(`       a picture: ${file}`);
        console.log(`       the page says: ${JSON.stringify(await Promise.race([latest.text().catch(String), wait(5000)])).slice(0, 700)}`);
      }
    }
    for (const pid of [...started]) kill(pid);
    uninstall();
    console.log(`  ${Math.round((Date.now() - t) / 1000)} s`);
  }
} finally {
  putBack();
  console.log("\nthis computer");
  const now = computer();
  for (const where of Object.keys(was)) {
    const more = now[where].filter(n => !was[where].includes(n)).map(n => `new: ${n}`),
      less = was[where].filter(n => !now[where].includes(n)).map(n => `gone: ${n}`),
      all = more.concat(less);
    const wrong = all.filter(n => mine(n.slice(n.indexOf(": ") + 2))),
      others = all.filter(n => !wrong.includes(n));
    check(`${where} is as before`, !wrong.length, wrong);
    if (others.length) console.log(`       changed meanwhile by something else: ${others.join(", ").slice(0, 300)}`);
  }
}
console.log(bad ? `\n${bad} of ${good + bad} checks failed` : `\nAll ${good} checks passed`);
process.exitCode = bad ? 1 : 0;
