/* ==================================================================
   UPDATES: what the app says about new versions. The page itself never
   touches the network: it only asks the app, and the app asks GitHub.
   In a browser only the version and "What's new" show, and nothing is
   ever checked. The other side is desktop/lib/update.js.
   ================================================================== */
const APP_VERSION = "2.0.1"; /* the same as in desktop/package.json, which a test compares */
/* Newest first. Shown once after an update, and from Settings. */
const NEWS = [
  {
    version: "2.0.1",
    items: [
      "Week no longer ticks today's workout while you are still in the middle of it.",
      "The mountains fill the window again when its size changes twice in a short time.",
    ],
  },
  {
    version: "2.0.0",
    items: [
      "The planner has a new name, Yearlight. The mountains now follow the real hour, from sunrise to aurora, and the aurora grows with your day score.",
      "Today leads with what is on now and what comes next. Settings has a light look too.",
      "It works for any year. Goals belong to a year, and old years stay open to read.",
      "The Year page compares two years, month by month.",
      "Calendar files (.ics) can be brought in and saved.",
      "The app can look for new versions, if you let it.",
    ],
  },
];
const Updates = (() => {
  const nums = v => String(v).split(".").map(Number),
    newer = (a, b) => {
      const x = nums(a),
        y = nums(b),
        i = [0, 1, 2].find(n => x[n] !== y[n]);
      return i !== undefined && x[i] > y[i];
    },
    since = from => NEWS.filter(n => newer(n.version, from));
  /* The app's side of it: { version, news, state, ask(what), auto(on) }. Null in a browser. Tests put their own here. */
  let own = null,
    waiting = [],
    told = "";
  const app = () => own || (Desk ? Desk.updates : null);

  const PLAIN =
    "It asks GitHub, where the app is published. GitHub sees your internet address, as every website does. Nothing about you or your planner is sent, and nothing is installed until you say so.";

  /* ---- what's new, and the one question ---- */
  const question = done => [
    h("h3", { key: "q" }, "Look for new versions by itself?"),
    h(
      "p",
      { key: "qt", style: "text-wrap:pretty" },
      `Yearlight can check for a new version, once a day at most. ${PLAIN}`,
    ),
    h(
      "div",
      { class: "row wrap", key: "qb" },
      h("span", { class: "sp" }),
      h("button", { class: "btn", onclick: () => done(false) }, "No, thanks"),
      h("button", { class: "btn primary", onclick: () => done(true) }, "Yes, once a day"),
    ),
  ];
  /* Asked once. Closing the sheet is a no, and Settings can change it later. */
  function sheetFor(title, body, ask) {
    const a = app();
    let answer = false;
    const s = sheet(
      title,
      me =>
        h(
          "div",
          { class: "stack", style: "gap:14px" },
          body,
          ask
            ? question(yes => {
                answer = yes;
                me.close();
              })
            : h(
                "div",
                { class: "row" },
                h("span", { class: "sp" }),
                h("button", { class: "btn primary", "data-focus": true, onclick: () => me.close() }, "Close"),
              ),
        ),
      { closed: () => ask && a.auto(answer) },
    );
    return s;
  }
  const list = entries =>
    entries.map(n => [
      entries.length > 1 && h("h3", { key: n.version }, `Version ${n.version}`),
      h(
        "ul",
        { class: "stack", key: "l" + n.version, style: "gap:8px;padding-left:20px;list-style:disc" },
        n.items.map(t => h("li", { key: t }, t)),
      ),
    ]);
  const newsSheet = () => sheetFor(`What's new in ${APP_VERSION}`, list(NEWS), false);

  /* Things to show wait until nothing else is open and nobody is typing */
  const free = () => !document.hidden && !Sheets.length && !typing(document.activeElement);
  function turn() {
    if (waiting.length && free()) waiting.shift()();
    if (!waiting.length) Tickers.delete(turn);
  }
  const later = f => {
    waiting.push(f);
    Tickers.add(turn);
  };

  /* next: what else may open at the start, the look back at an old year. It comes after a welcome, so that somebody who upgrades in
     January first reads why the app looks different. */
  function start(next = () => {}) {
    const a = app();
    if (!a) return next();
    const set = S().profile.created,
      entries = a.news ? since(a.news.from) : [];
    const tell = set && (entries.length > 0 || (a.news && a.news.moved));
    if (a.news && !tell) a.ask("seen"); /* nothing was ever entered, or a small version without news */
    if (tell)
      later(() => {
        const ask = a.state.auto === null;
        a.ask("seen"); /* once, even if the app is closed with the sheet still open */
        sheetFor(
          `Welcome to version ${a.version}`,
          [
            a.news.moved &&
              h(
                "p",
                { key: "moved", style: "text-wrap:pretty" },
                "“2027 Planner” is now called Yearlight. Your planner, settings and backups were copied across. The old folders are still there and were not changed.",
              ),
            list(entries),
          ],
          ask,
        );
      });
    if (tell) later(next);
    else next();
    /* A new planner is not greeted with questions: this one waits for another day */
    if (!tell && a.state.auto === null && set && set < D.today())
      later(() => {
        if (a.state.auto === null) sheetFor("One question", null, true);
      });
  }

  /* A message from the app: { type: "update", view } */
  function hear(m) {
    const v = m.view;
    if (v.found && v.found !== told && v.state === "idle") {
      told = v.found;
      const say1 = v.found;
      if (ui.page !== "settings")
        later(() => toast(`Yearlight ${say1} is out`, { ms: 12000, action: ["Show it", () => go("settings")] }));
    }
    render();
    keepFocus();
  }
  /* The button that was pressed may be gone after the change. Then the main button of the card has the focus, not the top of the page. */
  function keepFocus() {
    const at = document.activeElement,
      box = at && at.closest('[aria-label="Version and updates"]');
    if (!box) return;
    queueMicrotask(() => {
      if (document.activeElement === at && at.isConnected && !at.disabled) return;
      const b = box.isConnected && box.querySelector("button:not(:disabled)");
      if (b) b.focus({ preventScroll: true });
    });
  }

  /* ---- settings ---- */
  const openPage = a =>
    Promise.resolve(a.ask("page")).then(ok => {
      if (!ok) toast("Your browser could not be opened");
    });
  const percent = x => `${Math.round(x * 100)}%`;
  function found(a) {
    const v = a.state,
      works = v.state === "downloading" || v.state === "installing";
    return [
      h(
        "p",
        { key: "is", role: "status" },
        v.state === "downloading"
          ? `Downloading version ${v.found}, ${percent(v.share)}`
          : v.state === "installing"
            ? `Installing version ${v.found}. The planner closes and opens again.`
            : `Version ${v.found} is out.`,
      ),
      works && bar(v.share, "Download"),
      !works &&
        h(
          "p",
          { class: "muted small", key: "how", style: "text-wrap:pretty" },
          v.how === "install"
            ? "One click downloads it from GitHub, compares it with its published checksum, backs up your planner and installs it."
            : v.how === "blocked"
              ? `Open the download page, take Yearlight-Setup-${v.found}.exe and run it. Your data stays where it is.`
              : "This kind of app cannot replace itself. Download the new file and use it instead of this one. Your data stays where it is.",
        ),
      h(
        "div",
        { class: "row wrap", key: "do" },
        v.state === "downloading" &&
          h("button", { class: "btn sm", key: "stop", onclick: () => a.ask("stop") }, "Stop"),
        !works &&
          v.how === "install" &&
          h("button", { class: "btn primary", key: "now", onclick: once(() => a.ask("install")) }, "Update now"),
        !works &&
          h(
            "button",
            { class: v.how === "install" ? "btn" : "btn primary", onclick: () => openPage(a) },
            v.how === "install" ? "See what changes" : "Open the download page",
          ),
      ),
    ];
  }
  function card() {
    const a = app(),
      v = a && a.state,
      busy = !!v && v.state !== "idle" && v.state !== "none";
    return h(
      "section",
      { class: "card glass", key: "updates", "aria-label": "Version and updates" },
      h(
        "div",
        { class: "card-h" },
        h("h2", "Version and updates"),
        h("span", { class: "r num" }, `Version ${a ? a.version : APP_VERSION}`),
      ),
      h(
        "div",
        { class: "stack", style: "gap:12px" },
        v && v.found && found(a),
        v && v.error && h("p", { class: "err", role: "alert", key: "err" }, v.error),
        v &&
          !v.found &&
          h(
            "p",
            { class: "muted", role: "status", key: "none" },
            v.state === "checking"
              ? "Looking for a new version"
              : v.state === "none"
                ? "You have the newest version."
                : v.last
                  ? `Last checked ${D.rel(D.at(v.last).day).toLowerCase()}, ${D.time(D.at(v.last).min)}.`
                  : "Not checked yet.",
          ),
        h(
          "div",
          { class: "row wrap", key: "row" },
          v &&
            h(
              "button",
              {
                class: "btn sm",
                /* while it looks the button stays reachable, or the focus would be lost with it */
                disabled: busy && v.state !== "checking",
                "aria-disabled": v.state === "checking" ? "true" : null,
                onclick: () => {
                  if (!busy) a.ask("check");
                },
              },
              "Check for updates",
            ),
          /* the words of an error may send people there, so the way is always beside them */
          v &&
            v.error &&
            !v.found &&
            h("button", { class: "btn sm", key: "page", onclick: () => openPage(a) }, "Open the download page"),
          h("button", { class: "btn sm", onclick: newsSheet }, "What's new"),
        ),
        v &&
          pref(
            "Check by itself",
            toggle("Check for updates by itself", v.auto === true, on => a.auto(on)),
            `Once a day at most. ${PLAIN}`,
          ),
      ),
    );
  }
  return {
    card,
    hear,
    start,
    since,
    turn,
    /* For the self-test: stands in for the app, and forgets everything when null */
    pretend(x) {
      own = x;
      waiting = [];
      told = "";
      Tickers.delete(turn);
    },
  };
})();
