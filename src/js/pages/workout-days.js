/* ---- their own days: the choices, the builder, rename, copy and delete ---- */
const DAY_ICON = { sets: "workout", distance: "route", time: "clock", rest: "moon" };
const daySize = d =>
  d.type === "sets"
    ? plural(
        sum(d.items, x => x.sets),
        "set",
      )
    : usual(d);
const dayRow = id => {
  const d = dayType(id);
  return { v: id, label: d.name, icon: DAY_ICON[d.type], sub: daySize(d) };
};
/* Built-in days, then My days, then the way to make one */
const dayChoices = (make, keep = () => true) => {
  const mine = myDays()
    .map(c => c.id)
    .filter(keep);
  return Object.keys(BUILTIN)
    .filter(keep)
    .map(dayRow)
    .concat(
      mine.length ? [{ group: "My days" }, ...mine.map(dayRow)] : [],
      make ? [{ group: "" }, { label: "Create custom day", icon: "plus", run: make }] : [],
    );
};
const dayLive = id => {
  const d = dayType(id);
  return d.lost || d.gone ? "rest" : id;
};
const dayLogged = id =>
  Object.values(S().days).some(
    d =>
      didTrain(d.workout) &&
      (d.workout.split === id || d.workout.runs.concat(d.workout.timed || []).some(r => r.act === id)),
  );
const dayNames = skip =>
  Object.keys(BUILTIN)
    .concat(myDays().map(c => c.id))
    .filter(id => id !== skip)
    .map(id => dayType(id).name.toLowerCase());
function copyDay(id) {
  const c = S().customDays[id],
    base = c.name.replace(/ \d+$/, "").slice(0, 36),
    taken = dayNames(),
    x = "c" + uid();
  let n = 2;
  while (taken.includes(`${base} ${n}`.toLowerCase())) n++;
  toast(`${base} ${n} is a copy of ${c.name}`, {
    undo: act(`Copied ${c.name}`, t =>
      t.set("customDays", x, { ...c, id: x, name: `${base} ${n}`, order: Date.now() }),
    ),
  });
}
/* Only hides the day: old workouts keep its name and numbers. From today on, a weekday that used it is a rest day. */
function dropDay(id) {
  const { name } = dayType(id),
    today = D.today(),
    map = weekMap() || ui.draftWeek || {},
    on = D.DAY.filter((_, i) => map[i + 1] === id);
  return remove(
    `Deleted ${name}${on.length ? `. ${listText(on)} ${on.length > 1 ? "are" : "is"} now Rest` : ""}`,
    t => {
      for (const k of Object.keys(S().days))
        if (k >= today && dayRec(k).workout && dayRec(k).workout.split === id && !trained(k))
          t.del("days", k, "workout");
      t.set("customDays", id, "gone", today);
    },
  );
}
/* After an exercise moved, the focus goes along with it. At the end of the list that arrow is off, so it takes the other. */
function toMove(box, i, dir) {
  const row = box.querySelectorAll(".pl-ex:not(.pl-cap)")[i],
    on = row ? [...row.querySelectorAll("button:not(:disabled)")] : [],
    b = on.find(x => x.dataset.dir === dir) || on.find(x => x.dataset.dir) || on[0];
  if (b) b.focus();
}
/* o: id (edit it), where ("Friday" or "today"), save(t, id) runs in the same step, draft (go on with what was typed) */
function dayBuilder(o = {}) {
  const old = o.id && dayType(o.id),
    fixed = old && dayLogged(o.id),
    f =
      o.draft ||
      (old
        ? {
            name: old.name,
            type: old.type,
            items: clone(old.items),
            km: old.km || null,
            min: old.min || null,
            run: !!old.run,
          }
        : { from: "", name: "", type: "sets", items: [], km: null, min: null, run: false }),
    born = JSON.stringify(f),
    blank = () => (old ? JSON.stringify(f) === born : !f.name.trim() && !f.items.length);
  let err = null,
    ok = false;
  if (o.draft) o = { ...o, draft: null };
  const save = (e, me) => {
    e.preventDefault();
    const name = f.name.trim().replace(/\s+/g, " ").slice(0, 40),
      id = o.id || "c" + uid();
    err = !name
      ? ["name", "Give the day a name."]
      : dayNames(o.id).includes(name.toLowerCase())
        ? ["name", `There is already a day called ${name}. Pick another name.`]
        : f.type === "sets" && !f.items.length
          ? ["items", "Add at least one exercise."]
          : null;
    if (err) {
      me.draw();
      const el = me.el.querySelector(err[0] === "name" ? "[data-focus]" : "[data-add]");
      if (el) el.focus();
      return;
    }
    const rec = {
      id,
      name,
      type: f.type,
      order: old ? old.order : Date.now(),
      items: f.type === "sets" ? f.items : [],
      ...(f.type === "distance" && f.km ? { km: f.km } : {}),
      ...(f.type === "distance" && f.run ? { run: true } : {}),
      ...(f.type !== "sets" && f.min ? { min: f.min } : {}),
    };
    const x = act(old ? `Changed ${name}` : `Created ${name}`, t => {
      t.set("customDays", id, rec);
      if (o.save) o.save(t, id);
    });
    ok = true;
    me.close();
    render();
    toast(old ? `${name} is saved` : o.where ? `${name} is saved, and ${o.where} is now ${name}` : `${name} is saved`, {
      undo: x,
    });
  };
  const start = v => {
    const was = clone(f),
      d = v && dayType(v);
    f.from = v;
    if (d) {
      f.type = d.type;
      f.items = clone(d.items);
      f.km = d.km || null;
      f.min = d.min || null;
      f.run = !!d.run;
    } else f.items = [];
    err = null;
    s.draw();
    if (was.items.length && !same(was.items, f.items))
      toast("The exercises were replaced", {
        action: [
          "Undo",
          () => {
            Object.assign(f, was);
            s.draw();
          },
        ],
      });
  };
  const swap = (i, j) => {
    [f.items[i], f.items[j]] = [f.items[j], f.items[i]];
    s.draw();
    toMove(s.el, j, j < i ? "up" : "down");
  };
  const count = (i, key, max, label) =>
    h("input", {
      class: "field num",
      type: "number",
      inputmode: "numeric",
      min: 1,
      max,
      "aria-label": `${label} of ${exOf(f.items[i].ex).name}`,
      value: f.items[i][key],
      onfocus: e => e.currentTarget.select(),
      oninput: e => {
        const v = Math.round(+e.currentTarget.value);
        if (v >= 1) f.items[i][key] = Math.min(v, max);
      },
      onblur: e => {
        e.currentTarget.value = f.items[i][key];
      },
    });
  const number = (label, value, put, p = {}) =>
    h(
      "label",
      { class: "lab" },
      label,
      h("input", {
        class: "field num",
        type: "text",
        inputmode: "decimal",
        value: value || "",
        placeholder: p.eg || "",
        onchange: e => {
          const v = readNum(e.currentTarget.value);
          put(v > 0 ? v : null);
          s.draw();
        },
      }),
    );
  const WHAT = {
    sets: "Exercises with sets and reps, like Arms day.",
    distance: "A distance and a time, like cycling or rowing.",
    time: "Only the minutes, like yoga or cricket.",
  };
  const s = sheet(
    old ? `Edit ${old.name}` : "New custom day",
    me =>
      h(
        "form",
        { class: "stack builder", style: "gap:16px", novalidate: true, onsubmit: e => save(e, me) },
        h(
          "div",
          { class: old ? "stack" : "grid2" },
          h(
            "label",
            { class: "lab" },
            "Name",
            h("input", {
              class: "field",
              value: f.name,
              maxlength: 40,
              placeholder: { sets: "Arms day", distance: "Cycling", time: "Yoga" }[f.type],
              autocomplete: "off",
              "data-focus": true,
              "aria-invalid": err && err[0] === "name" ? "true" : null,
              "aria-describedby": err && err[0] === "name" ? "bd-err" : null,
              oninput: e => {
                f.name = e.currentTarget.value;
                if (err && err[0] === "name") {
                  err = null;
                  me.draw();
                }
              },
            }),
          ),
          !old &&
            h(
              "div",
              { class: "lab" },
              "Start from",
              choice(
                "Start from",
                f.from,
                [{ v: "", label: "Blank" }].concat(dayChoices(null, id => id !== "rest")),
                start,
              ),
            ),
        ),
        err && err[0] === "name" && h("p", { class: "err", role: "alert", id: "bd-err" }, err[1]),
        h(
          "div",
          { class: "lab" },
          "Type",
          fixed
            ? h(
                "p",
                { style: "font-size:14px;color:var(--ink);text-wrap:pretty" },
                `${{ sets: "Exercises", distance: "Distance", time: "Time only" }[f.type]}. You have logged this day before, so the type stays. Create another day for a different one.`,
              )
            : [
                seg(
                  "Type",
                  f.type,
                  [
                    ["sets", "Exercises"],
                    ["distance", "Distance"],
                    ["time", "Time only"],
                  ],
                  v => {
                    f.type = v;
                    err = null;
                    me.draw();
                  },
                ),
                h("p", { class: "small" }, WHAT[f.type]),
              ],
        ),
        f.type === "sets"
          ? h(
              "div",
              { class: "stack", style: "gap:6px" },
              f.items.length > 0 &&
                h(
                  "div",
                  { class: "pl-ex pl-cap", "aria-hidden": "true" },
                  h("span", "Exercise"),
                  h("span", "Sets"),
                  h("span", ""),
                  h("span", "Reps"),
                  h("span", { style: "width:82px" }, ""),
                ),
              f.items.map((x, i) =>
                h(
                  "div",
                  {
                    class: "tile pl-ex",
                    key: i + x.ex,
                    role: "group",
                    "aria-label": `${exOf(x.ex).name}, ${i + 1} of ${f.items.length}`,
                  },
                  h("span", { class: "clip", style: "font-weight:500", title: exOf(x.ex).name }, exOf(x.ex).name),
                  count(i, "sets", 20, "Sets"),
                  h("span", { class: "muted", "aria-hidden": "true" }, "×"),
                  count(i, "reps", 1000, "Reps"),
                  h(
                    "div",
                    { class: "row", style: "gap:2px" },
                    ib("up", `Move ${exOf(x.ex).name} up`, () => swap(i, i - 1), "sm", {
                      disabled: !i,
                      "data-dir": "up",
                    }),
                    ib("down", `Move ${exOf(x.ex).name} down`, () => swap(i, i + 1), "sm", {
                      disabled: i === f.items.length - 1,
                      "data-dir": "down",
                    }),
                    ib(
                      "x",
                      `Remove ${exOf(x.ex).name}`,
                      () => {
                        const was = f.items.slice();
                        f.items.splice(i, 1);
                        me.draw();
                        me.el.querySelector("[data-add]").focus();
                        toast(`Removed ${exOf(x.ex).name}`, {
                          action: [
                            "Undo",
                            () => {
                              f.items = was;
                              me.draw();
                            },
                          ],
                        });
                      },
                      "sm danger",
                    ),
                  ),
                ),
              ),
              !f.items.length &&
                h(
                  "p",
                  { class: "muted", style: "padding:4px 0 6px;text-wrap:pretty" },
                  "No exercises yet. Add the first one, or start from a day you already have.",
                ),
              err && err[0] === "items" && h("p", { class: "err", role: "alert" }, err[1]),
              h(
                "div",
                { key: "add" } /* the same button before and after, so the focus can come back to it */,
                h(
                  "button",
                  {
                    type: "button",
                    class: "btn",
                    "data-add": true,
                    onclick: () =>
                      pickEx(`Add to ${f.name.trim() || "this day"}`, id => {
                        f.items.push({ ex: id, sets: 3, reps: 10 });
                        err = null;
                        me.draw();
                      }),
                  },
                  icon("plus"),
                  "Add an exercise",
                ),
              ),
            )
          : f.type === "distance"
            ? [
                h(
                  "div",
                  { class: "grid2" },
                  number(
                    `Usual distance, ${U.d}`,
                    f.km && U.trim(U.fromKm(f.km), 2),
                    v => {
                      f.km = v && Math.min(U.toKm(v), 1000);
                    },
                    { eg: "Optional" },
                  ),
                  number(
                    "Usual time, minutes",
                    f.min && U.trim(f.min, 2),
                    v => {
                      f.min = v && Math.min(v, 1440);
                    },
                    { eg: "Optional" },
                  ),
                ),
                h(
                  "div",
                  { class: "row" },
                  h(
                    "div",
                    { style: "flex:1" },
                    h("span", { style: "font-weight:500" }, "Counts as running"),
                    h("p", { class: "muted small" }, "Adds to your running goals and the week in numbers."),
                  ),
                  toggle("Counts as running", f.run, v => {
                    f.run = v;
                    me.draw();
                  }),
                ),
              ]
            : h(
                "div",
                { class: "grid2" },
                number(
                  "Usual length, minutes",
                  f.min && U.trim(f.min, 2),
                  v => {
                    f.min = v && Math.min(v, 1440);
                  },
                  { eg: "45" },
                ),
              ),
        old &&
          f.type === "sets" &&
          h("p", { class: "small muted" }, "Changes show the next time this workout is started."),
        h(
          "div",
          { class: "row wrap" },
          old &&
            h(
              "button",
              {
                type: "button",
                class: "btn danger",
                onclick: () => {
                  ok = true;
                  me.close();
                  dropDay(o.id);
                  handOn("[data-new]", "#main h1");
                },
              },
              "Delete",
            ),
          h("span", { class: "sp" }),
          h(
            "button",
            {
              type: "button",
              class: "btn quiet",
              onclick: () => {
                ok = true;
                me.close();
              },
            },
            "Cancel",
          ),
          h(
            "button",
            { class: "btn primary" },
            old
              ? "Save changes"
              : o.where
                ? `Save and use ${o.where === "today" ? "today" : `on ${o.where}`}`
                : "Save day",
          ),
        ),
      ),
    {
      closed: () => {
        if (!ok && !blank())
          toast("That day was not saved", { action: ["Keep editing", () => dayBuilder({ ...o, draft: f })] });
      },
    },
  );
}
const dayText = c =>
  c.type === "sets"
    ? `${plural(c.items.length, "exercise")}, ${plural(
        sum(c.items, x => x.sets),
        "set",
      )}`
    : [c.type === "distance" ? "Distance" : "Time only", usual(c)].filter(Boolean).join(", ");
const myDaysList = () =>
  h(
    "div",
    { class: "stack", style: "gap:6px" },
    myDays().map(c =>
      h(
        "div",
        { class: "tile myday", key: c.id },
        icon(DAY_ICON[c.type]),
        h("div", h("b", { class: "clip" }, c.name), h("small", { class: "num" }, dayText(c))),
        h(
          "button",
          { class: "btn sm", type: "button", "aria-label": `Edit ${c.name}`, onclick: () => dayBuilder({ id: c.id }) },
          "Edit",
        ),
        ib(
          "more",
          `More for ${c.name}`,
          e =>
            menu(
              e.currentTarget,
              [
                { label: "Duplicate", icon: "copy", run: () => copyDay(c.id) },
                {
                  label: "Delete",
                  icon: "trash",
                  danger: true,
                  run: () => (dropDay(c.id), handOn("[data-new]", "#main h1")),
                },
              ],
              c.name,
            ),
          "sm",
          { "aria-haspopup": "menu", "aria-expanded": "false" },
        ),
      ),
    ),
  );
const weekMap = () => {
  const a = S().weekPlans,
    t = D.today();
  let m = null;
  for (const w of a) if (w.from <= t) m = w.map;
  return m;
};
const putWeek = (t, map) => {
  const from = D.monday(D.today()),
    m = {};
  for (let i = 1; i <= 7; i++) m[i] = dayLive(map[i]);
  t.set(
    "weekPlans",
    S()
      .weekPlans.filter(w => w.from !== from)
      .concat({ from, map: m })
      .sort((a, b) => (a.from < b.from ? -1 : 1)),
  );
};
const saveWeek = map => act("Training week saved", t => putWeek(t, map));
/* get() is read at the last moment, so a day made in the builder joins whatever else was chosen. put(map, t): t when it is part of a bigger step. */
const weekPicker = (get, put) =>
  h(
    "div",
    { class: "stack", style: "gap:8px" },
    D.DAY.map((n, i) =>
      h(
        "div",
        { class: "planrow", key: n },
        h("span", { style: "font-weight:500", "aria-hidden": "true" }, n),
        choice(
          n,
          dayLive(get()[i + 1]),
          dayChoices(() => dayBuilder({ where: n, save: (t, id) => put({ ...get(), [i + 1]: id }, t) })),
          v => put({ ...get(), [i + 1]: v }),
        ),
      ),
    ),
  );
function planSheet(tab = "week") {
  sheet("Training plan", me => {
    if (tab !== "week" && dayType(tab).gone) tab = "week";
    const d = dayType(tab),
      items = tab === "week" ? [] : d.items,
      save = (list, label) =>
        act(label || `Changed ${d.name}`, t =>
          d.own ? t.set("customDays", tab, "items", list) : t.set("plans", tab, { items: list }),
        );
    return h(
      "div",
      { class: "stack", style: "gap:14px" },
      h(
        "div",
        { class: "lab" },
        "Show",
        choice(
          "Show",
          tab,
          [{ v: "week", label: "Which day is what", icon: "week" }, { group: "Exercises" }].concat(
            dayChoices(null, id => dayType(id).type === "sets"),
          ),
          v => {
            tab = v;
            me.draw();
          },
        ),
      ),
      tab === "week"
        ? [
            weekPicker(
              () => weekMap() || STARTER,
              (m, t) => (t ? putWeek(t, m) : saveWeek(m)),
            ),
            h("p", { class: "small muted" }, "Changes apply from this week on. Earlier weeks keep the plan they had."),
            h(
              "div",
              { class: "stack", style: "gap:8px;margin-top:4px" },
              h("h3", { style: "font-size:15px;font-weight:600" }, "My days"),
              myDays().length
                ? myDaysList()
                : h(
                    "p",
                    { class: "muted small", style: "text-wrap:pretty" },
                    "Anything the list does not have, like Arms day, cycling or yoga.",
                  ),
              h(
                "div",
                h(
                  "button",
                  { class: "btn", type: "button", "data-new": true, onclick: () => dayBuilder() },
                  icon("plus"),
                  "Create custom day",
                ),
              ),
            ),
          ]
        : [
            h(
              "div",
              { class: "stack", style: "gap:6px" },
              items.map((x, i) =>
                h(
                  "div",
                  { class: "tile pl-ex", key: i + x.ex },
                  h("span", { class: "clip", style: "font-weight:500" }, exOf(x.ex).name),
                  h("input", {
                    class: "field num",
                    type: "number",
                    min: 1,
                    max: 20,
                    "aria-label": `Sets of ${exOf(x.ex).name}`,
                    value: x.sets,
                    onchange: e => {
                      const v = +e.currentTarget.value;
                      if (v >= 1)
                        save(items.map((y, n) => (n === i ? { ...y, sets: clamp(Math.round(v), 1, 20) } : y)));
                    },
                  }),
                  h("span", { class: "muted", "aria-hidden": "true" }, "×"),
                  h("input", {
                    class: "field num",
                    type: "number",
                    min: 1,
                    max: 1000,
                    "aria-label": `Reps of ${exOf(x.ex).name}`,
                    value: x.reps,
                    onchange: e => {
                      const v = +e.currentTarget.value;
                      if (v >= 1)
                        save(items.map((y, n) => (n === i ? { ...y, reps: clamp(Math.round(v), 1, 1000) } : y)));
                    },
                  }),
                  h(
                    "div",
                    { class: "row", style: "gap:2px" },
                    ib(
                      "up",
                      `Move ${exOf(x.ex).name} up`,
                      () => {
                        if (i) {
                          const a = items.slice();
                          [a[i - 1], a[i]] = [a[i], a[i - 1]];
                          save(a);
                          me.draw();
                          toMove(me.el, i - 1, "up");
                        }
                      },
                      "sm",
                      { disabled: !i, "data-dir": "up" },
                    ),
                    ib(
                      "x",
                      `Remove ${exOf(x.ex).name}`,
                      () => {
                        const u = save(
                          items.filter((_, n) => n !== i),
                          `Removed ${exOf(x.ex).name}`,
                        );
                        me.draw();
                        me.el.querySelector("[data-add]").focus();
                        toast(`Removed ${exOf(x.ex).name}`, { undo: u });
                      },
                      "sm danger",
                    ),
                  ),
                ),
              ),
            ),
            h(
              "div",
              { class: "row wrap" },
              h(
                "button",
                {
                  class: "btn",
                  "data-add": true,
                  onclick: () =>
                    pickEx("Add to " + d.name, id => save(dayType(tab).items.concat({ ex: id, sets: 3, reps: 10 }))),
                },
                icon("plus"),
                "Add an exercise",
              ),
              h("span", { class: "sp" }),
              d.own && h("button", { class: "btn quiet", onclick: () => dayBuilder({ id: tab }) }, "Rename or edit"),
              !d.own &&
                S().plans[tab] &&
                h(
                  "button",
                  {
                    class: "btn quiet",
                    onclick: () => {
                      const u = act(`Reset ${d.name}`, t => t.del("plans", tab));
                      toast(`${d.name} is back to the starting list`, { undo: u });
                      handOn("[data-add]");
                    },
                  },
                  "Reset to the starting list",
                ),
            ),
            h("p", { class: "small muted" }, "Changes show the next time this workout is started."),
          ],
    );
  });
}
