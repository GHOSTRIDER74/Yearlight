/* ---- side cards ---- */
const LEVEL = { today: 2.6, 7: 7, 30: 26 };
function mapCard(k) {
  const range = ui.range || "today",
    days = range === "today" ? [k] : D.range(D.add(k, 1 - range), k),
    sets = muscleSets(days),
    lv = {};
  for (const m in sets) lv[m] = clamp(0.2 + 0.8 * (1 - Math.exp(-sets[m] / LEVEL[range])), 0, 1);
  const n = x => U.trim(x, 1),
    order = Object.keys(sets).sort((a, b) => sets[b] - sets[a]),
    one = ui.mus,
    text = one
      ? `${Figure.MUSCLES[one].label}: ${sets[one] ? plural(+n(sets[one]), "set") : "no sets"}`
      : order.length
        ? order
            .slice(0, 5)
            .map((m, i) =>
              i
                ? `${Figure.MUSCLES[m].label.toLowerCase()}\u00a0${n(sets[m])}`
                : `${Figure.MUSCLES[m].label} ${plural(+n(sets[m]), "set")}`,
            )
            .join(", ")
        : range === "today"
          ? "Tick a set and the muscles it works light up here."
          : "No sets logged in this time.";
  const hit = e => {
      const g = e.target.closest && e.target.closest("[data-m]"),
        m = g ? g.getAttribute("data-m") : null;
      if (m !== ui.mus) {
        ui.mus = m;
        render();
      }
    },
    off = () => {
      if (ui.mus) {
        ui.mus = null;
        render();
      }
    };
  return h(
    "section",
    { class: "card glass map", "aria-label": "Muscles worked" },
    seg(
      "Time span",
      range,
      [
        ["today", k === D.today() ? "Today" : "This day"],
        ["7", "Last 7 days"],
        ["30", "Last 30"],
      ],
      v => {
        ui.range = v;
        render();
      },
    ),
    h(
      "div",
      { class: "figs", onmouseover: hit, onmouseleave: off, onclick: hit, onfocusin: hit, onfocusout: off },
      figure("front", lv, { interactive: true }),
      figure("back", lv, { interactive: true }),
    ),
    h("p", { class: "capt", "aria-live": "polite" }, text),
  );
}
function historyRows(q) {
  const n = q.trim().toLowerCase(),
    out = [];
  for (const k of Object.keys(S().days).sort().reverse()) {
    if (!trained(k)) continue;
    const w = workoutOn(k),
      names = w.items.filter(i => i.sets.some(s => s.done)).map(i => exOf(i.ex).name),
      head = workName(k),
      named = r => (actName(r) === head || !r.act ? "" : actName(r) + ", "),
      hay = [head, D.long(k), D.short(k), ...names, ...w.runs.concat(w.timed).map(actName)].join(" ").toLowerCase();
    if (n && !n.split(/\s+/).every(x => hay.includes(x))) continue;
    const hit = n && w.items.find(i => i.sets.some(s => s.done) && exOf(i.ex).name.toLowerCase().includes(n));
    out.push({
      k,
      head,
      sub: hit
        ? `${exOf(hit.ex).name}: ${hit.sets
            .filter(s => s.done)
            .map(s => liftText(hit.ex, s))
            .join(", ")}`
        : [
            w.done && plural(w.done, "set"),
            w.kg && U.total(w.kg),
            ...w.runs.map(r => `${named(r)}${U.dist(r.km)} in ${D.mmss(r.sec)}`),
            ...w.timed.map(r => named(r) + lasted(r.sec)),
          ]
            .filter(Boolean)
            .join(", "),
    });
  }
  return out;
}
function recordsCard(k) {
  const tab = ui.wtab || "best",
    runs = Object.values(runBest()),
    lifts = Object.keys(exDays()).map(ex => ({
      name: exOf(ex).name,
      day: bestOf(ex).day,
      text: liftText(ex, bestOf(ex)),
    })),
    bests = runs
      .map(r => ({
        name: r.act ? `${actName(r)}, ${U.dist(r.km)}` : `${U.dist(r.km)} run`,
        day: r.day,
        text: D.mmss(r.sec),
      }))
      .concat(
        Object.values(timeBest()).map(r => ({ name: `${actName(r)}, longest`, day: r.day, text: lasted(r.sec) })),
        lifts,
      )
      .sort((a, b) => (a.day < b.day ? 1 : -1));
  const mon = D.monday(D.today()),
    weeks = Array.from({ length: 12 }, (_, i) => D.add(mon, (i - 11) * 7)).map(m => {
      const kg = sum(D.week(m), d => (trained(d) ? workoutOn(d).kg : 0));
      return {
        label: D.short(m),
        value: kg,
        text: U.total(kg),
        tip: `Week of ${D.short(m)}\n${U.total(kg)} lifted`,
        now: m === mon,
      };
    }),
    rows = tab === "history" ? historyRows(ui.hq || "") : [];
  return h(
    "section",
    { class: "card glass", "aria-label": "Records" },
    h(
      "div",
      { class: "recs", style: "margin-bottom:12px" },
      seg(
        "Records",
        tab,
        [
          ["best", "Personal bests"],
          ["history", "History"],
          ["volume", "Volume"],
        ],
        v => {
          ui.wtab = v;
          render();
        },
      ),
    ),
    tab === "best"
      ? bests.length
        ? h(
            "ul",
            { class: "bests scroll" },
            bests.map(b =>
              h(
                "li",
                { key: b.name },
                h("span", { class: "clip", style: "font-weight:500" }, b.name),
                h("b", { style: "font-weight:600" }, b.text),
                h("span", { class: "d" }, D.dated(b.day)),
              ),
            ),
          )
        : h(
            "p",
            { class: "muted", style: "padding:14px 0" },
            "Your best set of every exercise, your fastest runs and your longest sessions collect here.",
          )
      : tab === "volume"
        ? barChart(
            "Weight lifted per week, last 12 weeks",
            weeks,
            "Log a few sets and your weekly total shows up here.",
          )
        : h(
            "div",
            { class: "stack" },
            h("input", {
              class: "field",
              type: "search",
              "aria-label": "Search your workouts",
              placeholder: "Search, like squat or Dec 28",
              value: ui.hq || "",
              oninput: e => {
                ui.hq = e.currentTarget.value;
                render();
              },
            }),
            rows.length
              ? h(
                  "div",
                  { class: "hist scroll", style: "max-height:214px" },
                  rows
                    .slice(0, 80)
                    .map(r =>
                      h(
                        "button",
                        { key: r.k, onclick: () => go("workout", r.k) },
                        h("b", { style: "font-weight:600" }, r.head),
                        h("span", { class: "small muted num" }, D.dated(r.k)),
                        h("span", { class: "small muted num clip", style: "grid-column:1/-1" }, r.sub),
                      ),
                    ),
                )
              : h(
                  "p",
                  { class: "muted" },
                  ui.hq ? "Nothing matches that search." : "Finished workouts are listed here.",
                ),
          ),
  );
}
function weekCard(k) {
  const mon = D.monday(k),
    days = D.week(k),
    planned = days.filter(d => !isRest(splitOn(d))),
    done = days.filter(wrapped).length,
    kg = sum(days, d => workoutOn(d).kg),
    km = sum(days, d => workoutOn(d).km),
    goW = n => go("workout", D.add(k, n * 7));
  return h(
    "section",
    { class: "card glass", "aria-label": "This week" },
    h(
      "div",
      { class: "card-h" },
      h("h2", mon === D.monday(D.today()) ? "This week" : `Week of ${D.short(mon)}`),
      h(
        "span",
        { class: "muted num", style: "font-size:13.5px" },
        [
          planned.length ? `${done} of ${Math.max(planned.length, done)} done` : done ? `${done} done` : "",
          kg ? `${U.total(kg)} lifted` : "",
          km ? U.dist(km) : "",
        ]
          .filter(Boolean)
          .join(", "),
      ),
      h(
        "span",
        { class: "r" },
        ib("left", "Week before", () => goW(-1), "sm"),
        ib("right", "Week after", () => goW(1), "sm"),
      ),
    ),
    h(
      "div",
      { class: "wkstrip" },
      days.map(d => {
        const s = splitOn(d),
          w = workoutOn(d),
          did = trained(d),
          off = isRest(s),
          name = s ? workName(d) : did ? workName(d) : "Open",
          far = didFar(w),
          sub = w.done
            ? [`${w.done} of ${plural(w.total, "set")}`, far].filter(Boolean).join(", ")
            : far || (off ? "" : w.total ? plural(w.total, "set") : usual(dayType(s)));
        return h(
          "button",
          {
            key: d,
            class: `${d === k ? "cur" : ""}${off ? " rs" : ""}`,
            "aria-current": d === k ? "date" : null,
            "aria-label": `${D.long(d)}, ${s || did ? name : "nothing planned"}${sub ? ", " + sub : ""}${wrapped(d) ? ", done" : ""}`,
            onclick: () => go("workout", d),
          },
          h("span", { class: "day" }, `${D.dd(d)} ${D.dayNum(d)}`, wrapped(d) && icon("check")),
          h("b", name),
          h("small", sub),
        );
      }),
    ),
  );
}
/* Days counted by distance or time have no sets to tick, so they get their fields and one button */
function actForm(k, d) {
  const far = d.type === "distance",
    a =
      ui.act && ui.act.k === k && ui.act.id === d.id
        ? ui.act
        : (ui.act = {
            k,
            id: d.id,
            km: d.km ? U.trim(U.fromKm(d.km), 2) : "",
            time: d.min ? (far ? D.mmss(d.min * 60) : U.trim(d.min, 2)) : far ? "" : "45",
          });
  const km = far ? U.toKm(readNum(a.km)) : 0,
    sec = readSpan(a.time.toLowerCase(), !far),
    ok = sec >= 1 && sec <= 86400 && (!far || (km > 0 && km <= 500)),
    put = key => e => {
      a[key] = e.currentTarget.value;
      render();
    },
    by = n => {
      a.time = String(clamp(Math.round(sec / 60 / 5) * 5 + n, 5, 1440));
      render();
    };
  const log = e => {
    e.preventDefault();
    if (!ok) {
      toast(far ? "Fill in the distance and the time, like 48:00" : "Fill in the minutes");
      return;
    }
    ui.act = null;
    ui.again = false;
    if (far) logRun(k, km, sec, d.own ? d.id : undefined);
    else logTime(k, sec, d.id);
    handOn("#main [data-again]");
  };
  return h(
    "form",
    { class: "actf num", key: "actf", onsubmit: log },
    far
      ? h(
          "div",
          { class: "row wrap" },
          h(
            "label",
            { class: "lab" },
            `Distance, ${U.d}`,
            h("input", {
              class: "field num",
              inputmode: "decimal",
              autocomplete: "off",
              value: a.km,
              placeholder: "5",
              oninput: put("km"),
            }),
          ),
          h(
            "label",
            { class: "lab" },
            "Time",
            h("input", {
              class: "field num",
              inputmode: "text",
              autocomplete: "off",
              value: a.time,
              placeholder: "24:39",
              oninput: put("time"),
            }),
          ),
        )
      : h(
          "div",
          { class: "row" },
          h(
            "div",
            { class: "step wide" },
            ib("minus", "5 minutes less", () => by(-5)),
            h("input", {
              inputmode: "numeric",
              autocomplete: "off",
              "aria-label": `Minutes of ${d.name}`,
              value: a.time,
              onfocus: e => e.currentTarget.select(),
              oninput: put("time"),
            }),
            ib("plus", "5 minutes more", () => by(5)),
          ),
          h("span", { class: "muted" }, "min"),
        ),
    h("button", { class: "btn primary" }, ok ? `Log ${far ? U.dist(km) : lasted(sec)}` : "Log it"),
  );
}

Pages.workout = {
  enter() {
    ui.ex = null;
    ui.row = null;
    ui.mus = null;
    ui.act = null;
    ui.again = false;
    quickText = "";
  },
  view() {
    const k = ui.day,
      w = workoutOn(k),
      split = w.split,
      type = dayType(split),
      byAct = type.type === "distance" || type.type === "time",
      planned = !!weekMap() || !!split || w.saved,
      today = k === D.today(),
      rest = Rest.on,
      q = quickLog(
        quickText,
        w.items.map(i => i.ex),
        type,
      );
    let open = ui.ex;
    if (open === null || open === undefined || !w.items[open]) open = w.items.findIndex(i => i.sets.some(s => !s.done));
    if (open < 0 && ui.ex === null) open = w.items.length ? 0 : -1;
    const log = e => {
      e.preventDefault();
      const now = quickLog(
        quickText,
        w.items.map(i => i.ex),
        type,
      );
      if (!now.ok) {
        quickEl.focus();
        say(now.hint);
        return;
      }
      runQuick(now, k);
      quickText = "";
      quickEl.value = "";
      render();
    };
    const change = e =>
      openList(e.currentTarget, {
        label: today ? "Make today" : "Make this day",
        cap: today ? "Make today" : "Make this day",
        value: split,
        pick: x => {
          ui.ex = ui.row = null;
          changeDay(k, x);
        },
        opts: dayChoices(() =>
          dayBuilder({ where: today ? "today" : D.DAY[D.dow(k) - 1], save: (t, id) => putDay(t, k, id) }),
        ),
      });
    const did = w.runs.map((r, i) => ["runs", r, i]).concat(w.timed.map((r, i) => ["timed", r, i])),
      drop = (list, r, i) => {
        remove(
          `Deleted ${list === "timed" ? `${lasted(r.sec)} of ${actName(r)}` : r.act ? `${actName(r)}, ${U.dist(r.km)}` : `a ${U.dist(r.km)} run`}`,
          t =>
            t.set(
              "days",
              k,
              "workout",
              list,
              w[list].filter((_, n) => n !== i),
            ),
        );
        handOn(".ex-row .ib", "#main .actf .btn.primary", ADD_EX);
      };
    return [
      h(
        "div",
        { class: "head", key: "head" },
        h(
          "div",
          !today && h("div", { class: "over" }, D.long(k)),
          h("h1", { class: "title", tabindex: -1 }, workName(k)),
        ),
        h(
          "span",
          { class: "aside num" },
          w.total
            ? `${w.done} of ${w.total} sets done`
            : didFar(w)
              ? `${didFar(w)} done`
              : byAct && usual(type)
                ? `${usual(type)} planned`
                : "",
        ),
        h(
          "div",
          { class: "right" },
          rest &&
            h(
              "div",
              { class: "rest", role: "timer", "aria-label": "Rest timer" },
              "Rest",
              h("b", { "data-rest": true }, D.mmss(Math.ceil((rest.endsAt - Clock.ms()) / 1000))),
              h("button", { class: "btn sm", onclick: Rest.add }, "+30 s"),
              h(
                "button",
                {
                  class: "btn sm",
                  onclick: () => {
                    Rest.skip();
                    handOn(...NEXT_SET, ".head .right .btn");
                  },
                },
                "Skip",
              ),
            ),
          planned &&
            h(
              "button",
              { class: "btn sm", "aria-haspopup": "listbox", "aria-expanded": "false", onclick: change },
              "Change",
            ),
          planned && h("button", { class: "btn sm", onclick: () => planSheet() }, "Edit plan"),
          !today && h("button", { class: "btn sm", onclick: () => go("workout") }, "Today"),
          w.finished
            ? h(
                "button",
                {
                  class: "btn on",
                  key: "again",
                  title: "Reopen this workout",
                  onclick: once(() => {
                    toast("Workout reopened", {
                      undo: act("Reopened the workout", t => t.del("days", k, "workout", "finishedAt")),
                    });
                    handOn("[data-end]");
                  }),
                  "data-end": true,
                },
                icon("check"),
                "Finished",
              )
            : trained(k) &&
                h(
                  "button",
                  {
                    class: "btn primary",
                    key: "finish",
                    "data-end": true,
                    onclick: once(() => {
                      finishWorkout(k);
                      handOn("[data-end]");
                    }),
                  },
                  "Finish",
                ),
        ),
      ),
      today && sameTimeLine("workouts"),
      h(
        "div",
        { class: "w-grid", key: "grid" },
        h(
          "div",
          { class: "w-col" },
          h(
            "section",
            { class: "card glass", "aria-label": "Log" },
            h(
              "form",
              { class: "quick", onsubmit: log },
              h("input", {
                class: "field",
                "aria-label": "Log a set or a run",
                "aria-describedby": "qhint",
                placeholder:
                  type.type === "distance"
                    ? `${type.own ? type.name.toLowerCase() : "run"} 5k 24:39`
                    : type.type === "time"
                      ? `${type.name.toLowerCase()} 45 min`
                      : `bench ${U.w === "lb" ? 185 : 80} x 5`,
                autocomplete: "off",
                autocapitalize: "off",
                spellcheck: "false",
                enterkeyhint: "done",
                maxlength: 120,
                value: quickText,
                ref: el => {
                  quickEl = el;
                },
                oninput: e => {
                  quickText = e.currentTarget.value;
                  render();
                },
              }),
              h("button", { class: "btn primary" }, "Log"),
            ),
            h(
              "p",
              { class: "hint num" + (q.ok ? " ok" : ""), id: "qhint", role: "status" },
              quickText.trim()
                ? [q.name && h("b", q.name + " "), q.hint]
                : byAct
                  ? type.type === "time"
                    ? "Type the minutes, or use the button below."
                    : "Type the distance and time, or use the fields below."
                  : "Exercise, weight, reps." + (planned ? " Or tick the sets below." : ""),
            ),
            !planned
              ? h(
                  "div",
                  { class: "empty", style: "padding:18px 8px 8px" },
                  h("h2", "Plan your training week"),
                  h(
                    "p",
                    "Say what each day is for. The exercises, sets and rest timer follow from it, and you can change any of it later.",
                  ),
                  h(
                    "div",
                    { style: "width:min(420px,100%);text-align:left" },
                    weekPicker(
                      () => ui.draftWeek || STARTER,
                      m => {
                        ui.draftWeek = m;
                        render();
                      },
                    ),
                  ),
                  myDays().length > 0 &&
                    h(
                      "div",
                      { class: "stack", style: "width:min(420px,100%);text-align:left;gap:8px" },
                      h("h3", { style: "font-size:15px;font-weight:600" }, "My days"),
                      myDaysList(),
                    ),
                  h(
                    "button",
                    {
                      class: "btn primary",
                      onclick: () => {
                        saveWeek(ui.draftWeek || STARTER);
                        toast("Your training week is set");
                        handOn("#main h1");
                      },
                    },
                    "Use this week",
                  ),
                )
              : [
                  did.length > 0 &&
                    h(
                      "div",
                      { class: "exs", style: "margin-bottom:8px" },
                      did.map(([list, r, i]) =>
                        h(
                          "div",
                          { class: "ex", key: list + i },
                          h(
                            "div",
                            { class: "ex-row num" },
                            h(
                              "span",
                              { class: "clip", style: "font-weight:600;flex:1" },
                              list === "timed"
                                ? actName(r)
                                : r.act
                                  ? `${actName(r)}, ${U.dist(r.km)}`
                                  : `${U.dist(r.km)} run`,
                            ),
                            h("b", { style: "font-weight:600" }, list === "timed" ? lasted(r.sec) : D.mmss(r.sec)),
                            list === "runs" && h("span", { class: "last", style: "margin-left:0" }, speed(r)),
                            ib(
                              "x",
                              list === "timed"
                                ? `Delete this ${actName(r)}`
                                : r.act
                                  ? `Delete this ${actName(r)}`
                                  : "Delete this run",
                              () => drop(list, r, i),
                              "sm danger",
                            ),
                          ),
                        ),
                      ),
                    ),
                  h(
                    "div",
                    { class: "exs" },
                    w.items.map((it, i) => exCard(k, i, it, i === open)),
                  ),
                  byAct &&
                    did.length > 0 &&
                    !ui.again &&
                    h(
                      "div",
                      { style: "padding:2px 4px" },
                      h(
                        "button",
                        {
                          class: "link",
                          key: "again",
                          "data-again": true,
                          onclick: () => {
                            ui.again = true;
                            handOn("#main .actf .ib", "#main .actf input");
                          },
                        },
                        "Log another",
                      ),
                    ),
                  byAct && did.length > 0 && ui.again && h("div", { style: "padding:12px 0" }, actForm(k, type)),
                  !w.items.length &&
                    !did.length &&
                    h(
                      "div",
                      { class: "empty", style: "padding:26px 12px" },
                      h(
                        "h2",
                        split === "run"
                          ? "Out for a run?"
                          : byAct
                            ? `Ready for ${type.name}?`
                            : split === "rest"
                              ? "Rest day"
                              : "Nothing here yet",
                      ),
                      h(
                        "p",
                        byAct
                          ? `When you are ${type.type === "time" ? "done" : "back"}, log it here. Or type it above, like ${type.type === "time" ? `${type.name.toLowerCase()} 45 min` : `${type.own ? type.name.toLowerCase() : "run"} 5k 24:39`}.`
                          : split === "rest"
                            ? "Nothing to do. If you train anyway, log it above and it still counts."
                            : "Log a set above, or add an exercise.",
                      ),
                      byAct && actForm(k, type),
                    ),
                  byAct && w.items.length > 0 && !did.length && h("div", { style: "padding:14px 0" }, actForm(k, type)),
                  h(
                    "div",
                    { class: "row", style: "margin-top:10px" },
                    h(
                      "button",
                      {
                        class: "btn sm quiet",
                        "data-add": true,
                        onclick: () =>
                          pickEx("Add an exercise", id => {
                            act(`Added ${exOf(id).name}`, t => {
                              own(t, k);
                              t.set(
                                "days",
                                k,
                                "workout",
                                "items",
                                dayRec(k).workout.items.concat(buildItem({ ex: id, sets: 3, reps: 10 }, k)),
                              );
                            });
                            ui.ex = workoutOn(k).items.length - 1;
                            render();
                          }),
                      },
                      icon("plus"),
                      "Add an exercise",
                    ),
                  ),
                ],
          ),
          planned && weekCard(k),
        ),
        h("div", { class: "w-col" }, mapCard(k), recordsCard(k)),
      ),
    ];
  },
};
