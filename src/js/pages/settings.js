/* ==================================================================
   SETTINGS: units, the shape of the day, data safety, shortcuts
   ================================================================== */
/* wide: on a phone the control gets a line of its own */
const pref = (label, ctl, hint, wide) =>
  h(
    "div",
    { class: "pref" + (wide ? " wide" : "") },
    h("div", h("span", label), hint && h("p", { class: "muted small" }, hint)),
    h("div", { class: "pref-c" }, ctl),
  );
const setMany = (label, o) => {
  const x = act(label, t => {
    for (const k in o) t.set("settings", k, o[k]);
  });
  return x;
};
/* Changes one time of the day and keeps the others in order */
function setAnchor(key, v) {
  const s = S().settings,
    n = { ...s, [key]: v };
  if (v === null) return;
  if (key === "bed" && v < 300) {
    n.bed = 1440;
    if (v > 0) toast("A day ends at midnight here, so bed is set to midnight");
  }
  if (key === "lunchA") n.lunchB = Math.min(1440, v + s.lunchB - s.lunchA);
  if (key === "dinnerA") n.dinnerB = Math.min(1440, v + s.dinnerB - s.dinnerA);
  const wrong =
    n.wake >= n.bed
      ? "Waking up has to come before bed"
      : n.lunchB <= n.lunchA
        ? "Lunch has to end after it starts"
        : n.dinnerB <= n.dinnerA
          ? "Dinner has to end after it starts"
          : "";
  if (wrong) {
    toast(wrong);
    render();
    return;
  }
  const o = {};
  for (const k of ["wake", "lunchA", "lunchB", "dinnerA", "dinnerB", "bed"]) if (n[k] !== s[k]) o[k] = n[k];
  if (Object.keys(o).length) setMany("Changed your day", o);
}
/* The browser reports a change after every digit, so what is typed counts once the field is left or Enter is pressed */
const saveTime = (key, el) => {
  el._typing = false;
  setAnchor(key, D.fromHHMM(el.value));
  el.value = D.hhmm(S().settings[key]);
};
const timeField = (key, label) =>
  h("input", {
    class: "field num",
    type: "time",
    required: true,
    "aria-label": label,
    key,
    value: D.hhmm(S().settings[key]),
    onkeydown: e => {
      if (e.key === "Enter") saveTime(key, e.currentTarget);
      else if (e.key !== "Tab" && e.key !== "Shift") e.currentTarget._typing = true;
    },
    onchange: e => {
      if (!e.currentTarget._typing) saveTime(key, e.currentTarget);
    },
    onblur: e => saveTime(key, e.currentTarget),
  });
const numField = (label, value, unit, lo, hi, put) =>
  h(
    "label",
    { class: "row num", style: "gap:8px" },
    h("input", {
      class: "field num",
      type: "text",
      inputmode: "decimal",
      "aria-label": `${label}, in ${unit}`,
      value,
      onfocus: e => e.currentTarget.select(),
      onkeydown: e => {
        if (e.key !== "Enter") return;
        const el = e.currentTarget;
        el.blur();
        setTimeout(() => el.isConnected && el.focus()); /* what was typed is taken over, and the keyboard stays here */
      },
      onchange: e => {
        const v = readNum(e.currentTarget.value);
        if (v >= lo && v <= hi) put(v);
        else toast(`${label}: type a number from ${nice(lo)} to ${nice(hi)} ${unit}`);
      },
      onblur: () => render(),
    }),
    h("span", { class: "muted" }, unit),
  );
const setUnits = (key, v) => {
  const s = S().settings,
    o = { [key]: v };
  if (key === "weight" && s.weight !== v) {
    if (v === "lb" && Math.abs(s.bar - 20) < 0.01) o.bar = 45 * U.LB;
    if (v === "kg" && Math.abs(s.bar - 45 * U.LB) < 0.01) o.bar = 20;
  }
  setMany("Changed units", o);
};
const setGoal = ml =>
  act("Changed your water goal", t => {
    t.set("settings", "water", ml);
    if (dayRec(D.today()).goal) t.set("days", D.today(), "goal", ml);
  });

/* ---- copies, import and restore ---- */
const countText = a => {
  const p = [
    a.days && plural(a.days, "day"),
    a.blocks && plural(a.blocks, "block"),
    a.habits && plural(a.habits, "habit"),
    a.goals && plural(a.goals, "goal"),
    a.workouts && plural(a.workouts, "workout"),
    a.journal && plural(a.journal, "journal entry", "journal entries"),
  ].filter(Boolean);
  return p.length ? listText(p) : "nothing yet";
};
/* Puts another state in place. What was there is kept as a copy first, and one button brings it back. */
function swapState(next, label, done) {
  next.timers = blankState().timers; /* a timer that ran when the copy was made is long over */
  const ok = Store.replace(next, label),
    back = Store.snapshots().find(s => s.label === label);
  ui.day = D.today();
  toast(ok ? done : "The browser refused to save, so this will be lost when you close the tab. Export a copy now.", {
    ms: 12000,
    action: back
      ? [
          "Undo",
          async () => {
            try {
              Store.replace(await Store.openCopy(back.key), "Before undo");
              toast("Everything is back as it was");
            } catch (e) {
              toast("That copy could not be read");
            }
          },
        ]
      : null,
  });
  return ok;
}
const coversText = days => {
  if (!days.length) return "";
  const [a, b] = [days[0], days[days.length - 1]].map(k => `${D.short(k)}, ${k.slice(0, 4)}`);
  return a === b ? `Covers ${a}. ` : `Covers ${a} to ${b}. `;
};
/* done: called once it has been brought in */
function importSheet(got, name, done = () => {}) {
  const fresh = !S().profile.created; /* nothing here yet: only the app offers this, on its first start */
  const s = sheet(fresh ? "Bring this in?" : "Import this file?", me =>
    h(
      "div",
      { class: "stack", style: "gap:16px" },
      h(
        "table",
        { class: "cmp num" },
        h(
          "thead",
          h(
            "tr",
            h("td", ""),
            h("th", { scope: "col" }, "In the file"),
            !fresh && h("th", { scope: "col" }, "Here now"),
          ),
        ),
        h(
          "tbody",
          [
            ["Days", "days"],
            ["Blocks", "blocks"],
            ["Habits", "habits"],
            ["Goals", "goals"],
            ["Workouts", "workouts"],
            ["Journal entries", "journal"],
          ].map(([t, k]) =>
            h(
              "tr",
              h("th", { scope: "row" }, t),
              h("td", h("b", String(got.about[k]))),
              !fresh && h("td", { class: "muted" }, String(Store.about(S())[k])),
            ),
          ),
        ),
      ),
      h(
        "p",
        { class: "muted", style: "text-wrap:pretty" },
        `${name ? name + ". " : ""}${got.state.profile.name ? `Belongs to ${got.state.profile.name}. ` : ""}${coversText(got.days)}${fresh ? "The file itself is not changed." : "Importing replaces everything here. A copy of what you have now is kept, so you can go back."}`,
      ),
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
            onclick: () => {
              if (!got.state.profile.created) got.state.profile.created = S().profile.created || D.today();
              me.close();
              swapState(
                got.state,
                "Before import",
                `${fresh ? "Welcome back. Brought in" : "Imported"} ${countText(got.about)}`,
              );
              done();
              if (fresh) route(true);
            },
          },
          fresh ? "Bring it in" : "Replace and import",
        ),
      ),
    ),
  );
  return s;
}
function importText(text, name) {
  const got = Store.readImport(text);
  if (got.error) {
    ui.badFile = got.error;
    render();
    say(got.error);
    return got;
  }
  ui.badFile = "";
  importSheet(got, name);
  render();
  return got;
}
function importFile(e) {
  const el = e.currentTarget,
    f = el.files[0];
  if (!f) return;
  const r = new FileReader();
  r.onload = () => importText(String(r.result), f.name);
  r.onerror = () => {
    ui.badFile = "The browser could not read that file, so nothing was changed.";
    render();
  };
  r.readAsText(f);
  el.value = "";
}
async function restoreCopy(s) {
  let next;
  try {
    next = await Store.openCopy(s.key);
  } catch (e) {
    toast("That copy is damaged and could not be read. Nothing was changed.");
    return;
  }
  swapState(next, "Before restoring", `Restored the copy ${s.label ? `called “${s.label}”` : `from ${onDay(s.day)}`}`);
}
function dataCard() {
  const a = Store.about(S()),
    snaps = Store.snapshots(),
    size = Math.round((Store.size * 2) / 1024);
  return h(
    "section",
    { class: "card glass", key: "data", "aria-label": "Your data" },
    h("div", { class: "card-h" }, h("h2", "Your data")),
    h(
      "div",
      { class: "stack", style: "gap:14px" },
      h(
        "p",
        { class: "num", style: "text-wrap:pretty" },
        `${cap(countText(a))} so far. It is saved ${Desk ? "in a file on this computer" : "in this browser only"}, and uses ${size < 1024 ? `${size} KB` : `${(size / 1024).toFixed(1)} MB`}. ${Desk ? "A backup is made every day you use it, and the last 30 are kept." : "Export a copy now and then, and always before you clear your browsing data, move this file or change computers."}`,
      ),
      Desk && Desk.whereCard(),
      h(
        "div",
        { class: "row wrap" },
        h("button", { class: "btn primary", onclick: exportNow }, icon("down2"), "Export"),
        h(
          "label",
          { class: "btn filebtn" },
          icon("up2"),
          "Import",
          h("input", { type: "file", accept: ".json,application/json", class: "sr", onchange: importFile }),
        ),
      ),
      ui.badFile && h("p", { class: "err", role: "alert" }, ui.badFile),
      h(
        "div",
        h("h3", "Copies to go back to"),
        h(
          "p",
          { class: "muted small", style: "text-wrap:pretty" },
          "One is kept for each of the last 7 days you used the planner, plus one before every import or restore.",
        ),
        snaps.length
          ? h(
              "ul",
              { class: "snaps num" },
              snaps.map(s =>
                h(
                  "li",
                  { key: s.key },
                  h(
                    "div",
                    { style: "flex:1;min-width:0" },
                    h("b", s.label || D.rel(s.day)),
                    h(
                      "p",
                      { class: "muted small clip", title: countText(s.about || {}) },
                      `${s.label ? D.rel(D.at(s.at).day) + ", " : ""}${D.time(D.at(s.at).min)}, ${countText(s.about || {})}`,
                    ),
                  ),
                  h(
                    "button",
                    {
                      class: "btn sm",
                      "aria-label": `Restore the copy from ${s.label || D.long(s.day)}`,
                      onclick: once(() => restoreCopy(s)),
                    },
                    "Restore",
                  ),
                ),
              ),
            )
          : h("p", { class: "muted", style: "margin-top:8px" }, "The first copy is made a moment after you start."),
      ),
    ),
  );
}

const SHORTCUTS = [
  ["Ctrl K", "Jump anywhere, log anything"],
  ["N", "New block"],
  ["W", "Add water"],
  ["F", "Focus, then F again to start or pause"],
  ["1 – 9", "Open a page"],
  ["Ctrl Z", "Undo"],
  ["Ctrl Shift Z", "Redo"],
  ["?", "This list"],
];
const shortcutList = () =>
  h(
    "dl",
    { class: "keys" },
    SHORTCUTS.map(([k, t]) =>
      h(
        "div",
        { key: k },
        h(
          "dt",
          k.split(" ").map(x => (x === "–" ? h("span", { style: "margin-right:4px" }, "to") : h("kbd", x))),
        ),
        h("dd", t),
      ),
    ),
  );

Pages.settings = {
  enter() {
    ui.badFile = "";
    if (Desk) Desk.refresh();
  },
  view() {
    const s = S().settings,
      sip = U.v === "oz";
    return [
      h("div", { class: "head", key: "head" }, h("h1", { class: "title", tabindex: -1 }, "Settings")),
      h(
        "div",
        { class: "s-grid", key: "grid" },
        h(
          "div",
          { class: "w-col" },
          h(
            "section",
            { class: "card glass", key: "you", "aria-label": "You" },
            h("div", { class: "card-h" }, h("h2", "You and your units")),
            pref(
              "Name",
              h("input", {
                class: "field",
                "aria-label": "Your name",
                value: S().profile.name,
                maxlength: 60,
                autocomplete: "given-name",
                oninput: e => {
                  const v = e.currentTarget.value;
                  act("Changed your name", t => t.set("profile", "name", v.trim()), typing1("name"));
                },
              }),
              null,
              true,
            ),
            pref(
              "Clock",
              seg(
                "Clock",
                s.clock,
                [
                  ["12", "12 hour"],
                  ["24", "24 hour"],
                ],
                v => setMany("Changed the clock", { clock: v }),
              ),
            ),
            pref(
              "Weight",
              seg(
                "Weight",
                s.weight,
                [
                  ["kg", "kg"],
                  ["lb", "lb"],
                ],
                v => setUnits("weight", v),
              ),
            ),
            pref(
              "Distance",
              seg(
                "Distance",
                s.distance,
                [
                  ["km", "km"],
                  ["mi", "mi"],
                ],
                v => setUnits("distance", v),
              ),
            ),
            pref(
              "Water",
              seg(
                "Water",
                s.volume,
                [
                  ["ml", "ml"],
                  ["oz", "oz"],
                ],
                v => setUnits("volume", v),
              ),
              "Switching converts everything you have logged.",
            ),
          ),
          h(
            "section",
            { class: "card glass", key: "day", "aria-label": "Your day" },
            h("div", { class: "card-h" }, h("h2", "Your day")),
            h(
              "p",
              { class: "muted small", style: "margin-bottom:6px;text-wrap:pretty" },
              "Used when you write things like “after lunch” or “before bed”, and to fill free time.",
            ),
            pref("Wake up", timeField("wake", "Wake up")),
            pref(
              "Lunch",
              [
                timeField("lunchA", "Lunch starts"),
                h("span", { class: "muted" }, "to"),
                timeField("lunchB", "Lunch ends"),
              ],
              null,
              true,
            ),
            pref(
              "Dinner",
              [
                timeField("dinnerA", "Dinner starts"),
                h("span", { class: "muted" }, "to"),
                timeField("dinnerB", "Dinner ends"),
              ],
              null,
              true,
            ),
            pref("Bed", timeField("bed", "Bed")),
          ),
          h(
            "section",
            { class: "card glass", key: "body", "aria-label": "Water and training" },
            h("div", { class: "card-h" }, h("h2", "Water and training")),
            pref(
              "Water goal",
              numField("Water goal", U.trim(U.fromMl(s.water), sip ? 1 : 0), U.v, sip ? 4 : 100, sip ? 670 : 20000, v =>
                setGoal(clamp(U.toMl(v), 100, 20000)),
              ),
              "A new goal starts today. Earlier days keep theirs.",
            ),
            pref(
              "Rest between sets",
              seg(
                "Rest between sets",
                s.rest,
                [
                  [60, "1 min"],
                  [90, "1:30"],
                  [120, "2 min"],
                  [180, "3 min"],
                ].concat([60, 90, 120, 180].includes(s.rest) ? [] : [[s.rest, D.mmss(s.rest)]]),
                v => setMany("Changed the rest", { rest: v }),
              ),
              null,
              true,
            ),
            pref(
              "Weight of the empty bar",
              numField(
                "Weight of the empty bar",
                U.num(s.bar),
                U.w,
                U.w === "lb" ? 3 : 1,
                U.w === "lb" ? 220 : 100,
                v => setMany("Changed the bar", { bar: clamp(U.toKg(v), 1, 100) }),
              ),
            ),
            pref("Training week", h("button", { class: "btn sm", onclick: () => planSheet() }, "Change the plan")),
          ),
          CalendarFiles.card(),
        ),
        h(
          "div",
          { class: "w-col" },
          Desk && Desk.card(),
          Updates.card(),
          h(
            "section",
            { class: "card glass", key: "sky", "aria-label": "Look, sound and keys" },
            h("div", { class: "card-h" }, h("h2", "Look, sound and keys")),
            pref(
              "Look",
              seg(
                "Look",
                s.theme,
                [
                  ["dark", "Dark"],
                  ["light", "Light"],
                  ["auto", "Match device"],
                ],
                v => setMany("Changed the look", { theme: v }),
              ),
            ),
            pref(
              "Still sky",
              toggle("Still sky", s.still, v => setMany(v ? "Still sky" : "Moving sky", { still: v })),
              calm()
                ? "Your system asks for less motion, so nothing fades anyway."
                : "The light still follows the hour, but changes without a fade, and the water stands still.",
            ),
            pref(
              "Chime",
              toggle("Chime", s.chime, v => {
                setMany("Changed the chime", { chime: v });
                if (v) Sound.chime();
              }),
              "Rings when a focus session or a rest ends.",
            ),
            pref(
              "Single-key shortcuts",
              toggle("Single-key shortcuts", s.keys, v => setMany("Changed shortcuts", { keys: v })),
              "Ctrl K and Ctrl Z always work.",
            ),
            h("div", { style: "margin-top:12px" }, shortcutList()),
          ),
          dataCard(),
          h(
            "section",
            { class: "card glass", key: "about", "aria-label": "Try it out" },
            h("div", { class: "card-h" }, h("h2", "Try it out")),
            h(
              "p",
              { class: "muted", style: "margin-bottom:12px;text-wrap:pretty" },
              "The sample planner is made-up days from this year and the one before. The self-test checks that everything still works. Neither can touch your own data.",
            ),
            h(
              "div",
              { class: "row wrap" },
              h("a", { class: "btn sm", href: "?demo" }, "Open the sample planner"),
              h("a", { class: "btn sm", href: "?test" }, "Run the self-test"),
            ),
          ),
        ),
      ),
    ];
  },
};
