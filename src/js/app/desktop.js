/* ==================================================================
   DESKTOP APP: what the Windows and Linux app adds to this page.
   In a browser DESK and Desk are null and none of this shows or runs.
   The other side of the bridge is desktop/main.js.
   ================================================================== */
/* What will be worth a notification today and tomorrow. The id holds the time, so a block that was moved counts as new. */
function comingUp() {
  const now = Clock.ms(),
    out = [],
    bell = S().settings.chime,
    add = (kind, id, at, stays, title, body, silent) => {
      if (at > now) out.push({ id: `${kind}|${id}|${at}`, kind, at, until: at + stays, title, body, silent });
    };
  for (const k of [D.today(), D.add(D.today(), 1)])
    for (const b of blocksOn(k))
      if (!b.done)
        add(
          "block",
          b.id,
          D.ms(k, b.start),
          Math.max(10, b.end - b.start) * 6e4,
          b.title,
          D.span(b.start, b.end),
          !bell,
        );
  const r = S().timers.rest,
    f = Focus.cur();
  if (r) {
    const left = workoutOn(D.today()).items.filter(x => x.sets.some(s => !s.done)),
      it = left.find(x => x === workoutOn(D.today()).items[ui.ex]) || left[0],
      s = it && it.sets.find(x => !x.done);
    add(
      "rest",
      "rest",
      r.endsAt,
      3e5,
      "Rest is over",
      it ? `Next: ${exOf(it.ex).name}${s.w ? `, ${liftText(it.ex, s)}` : ""}` : "",
      true,
    );
  }
  /* The page rings by itself for these two, or the chime is off: either way no second sound */
  if (f && f.running)
    add(
      f.kind === "break" ? "break" : "focus",
      f.id,
      f.startedAt + f.dur - f.acc,
      12 * 36e5,
      f.kind === "break" ? "Break over" : `${D.len(f.dur / 6e4)} of focus done`,
      f.label || "",
      true,
    );
  return out;
}
/* The words in the tray menu. All empty until the planner has been set up. */
function trayWords() {
  if (!S().profile.created) return { next: "", water: "", focus: "" };
  const k = D.today(),
    m = Clock.min(),
    all = blocksOn(k),
    left = all.filter(b => !b.done && b.end > m),
    b = left.find(x => x.start <= m) || left[0],
    f = Focus.cur(),
    what = f && (f.kind === "break" ? "break" : "focus");
  return {
    next: !b
      ? all.length
        ? "Nothing else planned today"
        : "Nothing planned today"
      : b.start <= m
        ? `Now: ${b.title}, until ${D.time(b.end)}`
        : `Next: ${D.time(b.start)}, ${b.title}`,
    water: `Add ${U.water(U.sip)} of water (${U.water(waterOn(k))} of ${U.water(waterGoal(k))})`,
    focus: !f
      ? `Start focus, ${S().settings.focusLen} minutes`
      : f.running
        ? `Pause ${what}, ends at ${D.time(D.at(f.startedAt + f.dur - f.acc).min)}`
        : `Resume ${what}, ${D.mmss(Math.ceil(Focus.left(f)))} left`,
  };
}
/* The file and the browser storage hold the same planner. When they differ, the one saved last is right. */
const weigh = raw => {
  try {
    const x = JSON.parse(raw);
    return looksLikeState(x) ? { rev: +x.rev || 0, at: +x.savedAt || 0 } : null;
  } catch (e) {
    return null;
  }
};
const laterThan = (a, b) => !!a && (!b || a.rev > b.rev || (a.rev === b.rev && a.at > b.at));
/* True when the app has already said it with a notification, because its window was not in front */
const away = () => !!Desk && Desk.settings.notify.on && Desk.settings.notify.can && !document.hasFocus();

/* Both apps have been used. The installer removes the old one, so its planner is offered from its folder.
   read() gives { name, text } or null. The file is named too, because this is said only once. */
function apartNotice(file, read) {
  NOTICE.other = [
    "Look at the other one",
    async n => {
      const f = await read(),
        x = f && Store.readImport(f.text);
      if (!x || x.error) toast(x ? x.error : "That planner could not be read. Nothing was changed.");
      else importSheet(x, f.name, () => Store.dropNotice(n.id));
    },
  ];
  return {
    id: "apart",
    text:
      "“2027 Planner” holds newer entries than the ones copied here. This planner has been used too, so it stays as it is." +
      (file ? ` To see the other one later, press Import in Settings and choose this file: ${file}` : ""),
    act: "other",
  };
}

const Desk =
  DESK && MODE === "real"
    ? (() => {
        const got = DESK.start() || {};
        let set = got.settings,
          sent = "",
          asking = null,
          rec = false,
          note = "";
        const change = async (key, value) => {
          const s = await DESK.set(key, value);
          if (s) set = s;
          render();
          return s;
        };
        const keyName = {
            Control: "Ctrl",
            Super: got.platform === "win32" ? "Win" : "Super",
            PageUp: "Page Up",
            PageDown: "Page Down",
          },
          keysText = a =>
            a
              .split("+")
              .map(k => keyName[k] || k)
              .join(" + ");

        /* Before the planner loads: puts the file in place of a storage that is missing, damaged or behind */
        function before() {
          const raw = Store.raw(KEY),
            here = weigh(raw),
            there = weigh(got.text);
          let from = null;
          if (laterThan(there, here)) {
            if (raw !== null && !here) Store.keep(raw);
            if (Store.adopt(got.text, there.rev)) from = got.from;
          }
          Store.saved = text => DESK.save(text);
          return () => {
            /* and after it has loaded */
            if (from === "copy")
              Store.addNotice({
                id: "copy",
                text: "Your planner file was damaged, so the app went back to its last good copy. The damaged file is kept beside it.",
                act: "export",
              });
            if (got.replaced)
              Store.addNotice({
                id: "replaced",
                text: "“2027 Planner” had been used more recently than Yearlight, so its planner was copied here. What was here before is kept beside the planner file.",
                act: null,
              });
            if (got.apart)
              Store.addNotice(apartNotice(got.other, DESK.other));
            if (got.trouble) Store.addNotice({ id: "file", text: got.trouble, act: "export" });
            if (!Store.frozen && laterThan(weigh(Store.raw(KEY)), there)) DESK.save(Store.raw(KEY));
            Store.sub(why => {
              if (why !== "notice") send();
            });
            let min = -1;
            Tickers.add(() => {
              if (min !== ui.minute) {
                min = ui.minute;
                send();
              }
            });
            DESK.on(m => {
              const f = Object.hasOwn(HEAR, m.type) && HEAR[m.type];
              if (f) f(m);
            });
            send();
          };
        }
        function send() {
          const text = JSON.stringify({ events: comingUp(), ...trayWords() });
          if (text !== sent) {
            sent = text;
            DESK.coming(text);
          }
        }

        const HEAR = {
          update(m) {
            set.updates = m.view;
            Updates.hear(m);
          },
          flush(m) {
            Store.save();
            DESK.answer(m.id, true);
          },
          close(m) {
            const ok = !!S().profile.created;
            DESK.answer(m.id, ok ? true : null);
            if (ok) askTray();
          },
          run(m) {
            let r;
            try {
              r = Cmd.run(m.text, m.row);
              Store.save();
            } catch (e) {
              r = { say: "That did not work. Please open the planner and try there.", show: false };
            }
            DESK.answer(m.id, r);
          },
          do(m) {
            if (!S().profile.created) return;
            if (m.what === "water") logWater(U.sip);
            else if (m.what === "focus") {
              const f = Focus.cur();
              if (!f) startFocus();
              else if (f.running) Focus.pause();
              else Focus.resume();
            }
          },
          go(m) {
            if (S().profile.created && PAGES.some(p => p[0] === m.page)) go(m.page);
          },
          trouble(m) {
            if (m.text) Store.addNotice({ id: "file", text: m.text, act: "export" });
            else Store.dropNotice("file");
          },
          downloaded(m) {
            if (m.ok) toast(`Saved ${m.name} in Downloads`, { action: ["Show it", () => DESK.open("download")] });
            else toast("The file could not be saved in Downloads. Is the disk full?");
          },
          due() {
            beat();
          },
          woke() {
            Store.syncIn();
            beat();
          },
        };

        /* The first time the window is closed */
        function askTray() {
          if (asking) return;
          const pick = keep => {
            asking.close();
            change("tray", keep).then(() => DESK.leave());
          };
          asking = sheet(
            "Keep the planner running?",
            () =>
              h(
                "div",
                { class: "stack", style: "gap:16px" },
                h(
                  "p",
                  { style: "text-wrap:pretty" },
                  `It can stay in the tray, next to the clock. Then it still tells you when a block starts, a rest ends or a focus session is done${set.shortcut.keys && set.shortcut.ok ? `, and ${keysText(set.shortcut.keys)} opens the quick-add box over any other app` : ""}.`,
                ),
                h("p", { class: "muted small" }, "You are only asked once. Settings can change it later."),
                h(
                  "div",
                  { class: "row" },
                  h("span", { class: "sp" }),
                  h("button", { class: "btn", onclick: () => pick(false) }, "Quit"),
                  h(
                    "button",
                    { class: "btn primary", "data-focus": true, onclick: () => pick(true) },
                    "Keep it running",
                  ),
                ),
              ),
            {
              closed: () => {
                asking = null;
              },
            },
          );
        }

        /* ---- first start ---- */
        const open1 = (me, text, name, bad) => {
          const x = Store.readImport(text);
          if (x.error) {
            bad(x.error);
            return;
          }
          me.close();
          importSheet(x, name);
        };
        function bringSheet() {
          let err = "";
          const bad = (me, t) => {
            err = t;
            me.draw();
          };
          const s = sheet("Bring my data from the browser version", me =>
            h(
              "div",
              { class: "stack", style: "gap:16px" },
              h(
                "ol",
                { class: "steps" },
                h("li", "Open the planner in your browser, the way you have done until now."),
                h("li", "Open Settings there and press Export. A file is saved in Downloads."),
                h("li", "Come back here and choose that file. The newest one is already selected."),
              ),
              h(
                "p",
                { class: "muted small", style: "text-wrap:pretty" },
                "The app cannot see into your browser, so it needs that file. Your browser copy stays as it is, but from then on the two are separate: keep using one of them.",
              ),
              err && h("p", { class: "err", role: "alert" }, err),
              h(
                "div",
                { class: "row" },
                h("span", { class: "sp" }),
                h("button", { class: "btn quiet", onclick: () => me.close() }, "Cancel"),
                h(
                  "button",
                  {
                    class: "btn primary",
                    "data-focus": true,
                    onclick: async () => {
                      const f = await DESK.pick();
                      if (f) {
                        if (f.error) bad(me, f.error);
                        else open1(me, f.text, f.name, t => bad(me, t));
                      }
                    },
                  },
                  "Choose the file",
                ),
              ),
            ),
          );
          return s;
        }
        const offers = () =>
          h(
            "div",
            { class: "row wrap", style: "margin-top:6px" },
            h(
              "button",
              { type: "button", class: "btn", onclick: bringSheet },
              icon("up2"),
              "Bring my data from the browser version",
            ),
            got.backup &&
              h(
                "button",
                {
                  type: "button",
                  class: "btn",
                  onclick: async () => {
                    const f = await DESK.backup();
                    if (f) open1({ close() {} }, f.text, f.name, toast);
                    else toast("That backup could not be read");
                  },
                },
                icon("undo"),
                `Use the backup from ${D.short(got.backup)}, ${got.backup.slice(0, 4)}`,
              ),
          );

        /* ---- settings ---- */
        const KEYS = {
          Space: "Space",
          Enter: "Enter",
          Insert: "Insert",
          Home: "Home",
          End: "End",
          PageUp: "PageUp",
          PageDown: "PageDown",
          ArrowUp: "Up",
          ArrowDown: "Down",
          ArrowLeft: "Left",
          ArrowRight: "Right",
          Comma: ",",
          Period: ".",
          Slash: "/",
          Semicolon: ";",
          Quote: "'",
          BracketLeft: "[",
          BracketRight: "]",
          Backslash: "\\",
          Backquote: "`",
          Minus: "-",
          Equal: "=",
        };
        const nameOf = e =>
          /^[a-z]$/i.test(e.key)
            ? e.key.toUpperCase()
            : /^Key[A-Z]$/.test(e.code)
              ? e.code.slice(3)
              : /^Digit\d$/.test(e.code)
                ? e.code.slice(5)
                : /^F([1-9]|1\d|2[0-4])$/.test(e.code)
                  ? e.code
                  : KEYS[e.code];
        function stop(back) {
          if (!rec) return;
          rec = false;
          removeEventListener("keydown", hearKeys, true);
          removeEventListener("blur", quit);
          removeEventListener("pointerdown", elsewhere, true);
          if (back) change("recording", false);
          else render();
        }
        const quit = () => stop(true),
          elsewhere = e => {
            if (!e.target.closest("[data-rec]")) stop(true);
          };
        function hearKeys(e) {
          e.preventDefault();
          e.stopImmediatePropagation();
          if (["Control", "Alt", "Shift", "Meta", "AltGraph"].includes(e.key) || e.repeat) return;
          if (e.key === "Escape" || e.key === "Tab") {
            stop(true);
            return;
          }
          const k = nameOf(e);
          if (!k || !(e.ctrlKey || e.altKey || e.metaKey)) {
            note = `Hold Ctrl, Alt or ${keyName.Super} and press another key.`;
            render();
            return;
          }
          const keys = [e.ctrlKey && "Control", e.altKey && "Alt", e.shiftKey && "Shift", e.metaKey && "Super", k]
            .filter(Boolean)
            .join("+");
          stop(false);
          DESK.set("shortcut", keys).then(s => {
            if (s) set = s;
            note = s && s.taken ? `${keysText(keys)} is taken by another app, so nothing was changed. Try others.` : "";
            render();
            say(note || `Quick add opens with ${keysText(keys)}`);
          });
        }
        const record = () => {
          if (rec) {
            stop(true);
            return;
          }
          note = "";
          rec = true;
          addEventListener("keydown", hearKeys, true);
          addEventListener("blur", quit);
          addEventListener("pointerdown", elsewhere, true);
          change("recording", true);
        };
        function card() {
          const k = set.shortcut,
            tray = set.tray.can;
          const hint =
            note ||
            (!k.keys
              ? "Off. Choose keys to open a small box over any other app."
              : !k.ok
                ? `${keysText(k.keys)} is taken by another app. Choose others.`
                : "Opens a small box over any other app. It understands the same things as Ctrl K.");
          return h(
            "section",
            { class: "card glass", key: "app", "aria-label": "This app" },
            h("div", { class: "card-h" }, h("h2", "This app")),
            pref(
              "Quick add",
              [
                h(
                  "button",
                  {
                    class: `btn sm${rec ? " on" : ""}`,
                    "data-rec": "",
                    "aria-label": rec
                      ? "Press the new keys, or Escape to keep the old ones"
                      : `Quick add keys, ${k.keys ? keysText(k.keys) : "off"}. Change`,
                    onclick: record,
                  },
                  rec ? "Press the keys" : k.keys ? keysText(k.keys) : "Choose keys",
                ),
                k.keys &&
                  !rec &&
                  ib(
                    "x",
                    "Turn quick add off",
                    () => {
                      note = "";
                      /* this button goes away, so the one beside it has the focus */
                      change("shortcut", "").then(() =>
                        queueMicrotask(() => {
                          const b = document.querySelector("[data-rec]");
                          if (b) b.focus();
                        }),
                      );
                    },
                    "sm",
                  ),
              ],
              h("span", { role: "status", class: note || (k.keys && !k.ok) ? "err" : null }, hint),
            ),
            got.wayland &&
              k.keys &&
              pref(
                "If those keys do nothing",
                null,
                "This desktop may not let apps listen for keys. Add a shortcut in its own settings that runs this app with --quick.",
              ),
            pref(
              "Notifications",
              toggle("Notifications", set.notify.on, v => change("notify", v)),
              set.notify.can
                ? "When a block starts, a rest ends or a focus session is done."
                : "This desktop does not offer notifications.",
            ),
            tray
              ? pref(
                  "Keep running when closed",
                  toggle("Keep running when closed", set.tray.keep === true, v => change("tray", v)),
                  "Closing the window leaves it in the tray, so notifications and quick add go on.",
                )
              : pref("Closing the window quits", null, "This desktop has no tray to stay in."),
            pref(
              "Start with my computer",
              toggle("Start with my computer", set.autostart, v => change("autostart", v)),
              tray ? "Starts quietly in the tray." : "Starts minimised.",
            ),
          );
        }
        const whereCard = () =>
          h(
            "div",
            { class: "row wrap", style: "align-items:flex-start;gap:8px 12px" },
            h(
              "button",
              {
                class: "btn sm",
                onclick: () =>
                  DESK.open("backups").then(ok => {
                    if (!ok) toast("The folder could not be opened");
                  }),
              },
              icon("tray"),
              "Open backups folder",
            ),
            h(
              "p",
              { class: "muted small", style: "flex:1;min-width:200px;overflow-wrap:anywhere;user-select:text" },
              set.backups.day ? `Newest: ${D.rel(set.backups.day).toLowerCase()}. ` : "The first one is made soon. ",
              set.backups.spare ? `Documents could not be written, so they are in ${set.backups.dir}. ` : "",
              `The planner itself is ${set.file}`,
            ),
          );

        return {
          before,
          offers,
          card,
          whereCard,
          updates: {
            version: got.version,
            news: got.news,
            ask: what => DESK.update(what),
            auto: on => change("updates", on),
            get state() {
              return set.updates;
            },
          },
          refresh: () =>
            DESK.settings().then(s => {
              if (s) {
                set = s;
                render();
              }
            }),
          get settings() {
            return set;
          },
        };
      })()
    : null;

/* The system scrollbar would be a grey column beside the sky, so the app draws a slim one on top of it. Keys and the wheel scroll as always. */
function slimScrollbar() {
  const root = document.documentElement,
    el = document.createElement("div");
  el.id = "thumb";
  el.setAttribute("aria-hidden", "true");
  document.body.appendChild(el);
  let grab = null;
  const track = () => {
    const top = ($("bar") ? $("bar").offsetHeight : 0) + 4;
    return [top, innerHeight - top - 8];
  };
  const place = () => {
    const all = root.scrollHeight,
      over = all - innerHeight,
      [top, len] = track();
    el.hidden = over < 2;
    if (el.hidden) return;
    const size = Math.max(40, (len * innerHeight) / all);
    el.style.height = size + "px";
    el.style.transform = `translateY(${top + (len - size) * clamp(scrollY / over, 0, 1)}px)`;
  };
  el.addEventListener("pointerdown", e => {
    e.preventDefault();
    el.setPointerCapture(e.pointerId);
    grab = [e.clientY, scrollY];
    el.classList.add("on");
  });
  el.addEventListener("pointermove", e => {
    if (grab)
      scrollTo(
        0,
        grab[1] +
          ((e.clientY - grab[0]) * (root.scrollHeight - innerHeight)) / Math.max(1, track()[1] - el.offsetHeight),
      );
  });
  el.addEventListener("lostpointercapture", () => {
    grab = null;
    el.classList.remove("on");
  });
  addEventListener("scroll", place, { passive: true });
  addEventListener("resize", place);
  new ResizeObserver(place).observe(document.body);
  place();
}

/* The quick-add box: a small window of its own that looks things up in a copy and lets the planner do them */
function quickBox() {
  let note = "",
    busy = false,
    t = 0;
  const load = text => {
      safeLS.setItem(KEY, text);
      Store.load();
      applyLook();
      ui.today = ui.day = D.today();
      ui.minute = Clock.min();
    },
    got = DESK.start();
  if (!got || !got.text) return;
  load(got.text);
  const fresh = () => {
      note = "";
      clearTimeout(t);
    },
    paint = () => {
      const [field, list] = box.view();
      VDOM.render(
        $("app"),
        h(
          "main",
          { class: "q" },
          field,
          note ? h("p", { class: "q-note", role: "status", key: "note" }, icon("check"), h("span", note)) : list,
        ),
      );
      DESK.size($("app").firstElementChild.offsetHeight);
    };
  const box = Cmd.picker({
    draw() {
      fresh();
      paint();
    },
    close: () => DESK.hide(),
    async choose(x, text) {
      if (busy) return;
      busy = true;
      const r = await DESK.run(text, x.id).catch(() => null);
      busy = false;
      if (r && r.show) return;
      fresh();
      note = r ? r.say : "The planner did not answer. Please open it and try there.";
      box.clear();
      paint();
      t = setTimeout(() => DESK.hide(), 1800);
    },
  });
  addEventListener("keydown", e => {
    if (e.key === "Escape") {
      e.preventDefault();
      DESK.hide();
    }
  });
  DESK.on(m => {
    if (m.type !== "show") return;
    fresh();
    load(m.text);
    box.clear();
    paint();
  });
  paint();
  box.clear();
}
