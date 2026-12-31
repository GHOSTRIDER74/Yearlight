/* ==================================================================
   GOALS: one year at a time
   ================================================================== */
let goalDraft = "",
  goalEl = null;
const goalKinds = g =>
  [
    ["none", "I count it myself"],
    ["workouts", "Workouts"],
    ["distance", `Distance run, in ${U.d}`],
    ["focus", "Focus hours"],
  ].concat(
    Object.values(S().habits)
      .filter(x => !x.archived || g.count === `habit:${x.id}`)
      .sort(byOrder)
      .map(x => [`habit:${x.id}`, `${x.name}, ${countsUp(x) ? x.unit || "total" : "days done"}`]),
  );

/* Runs a change and keeps the day the goal was finished: written down when its steps and its number first reach the end, and
   taken away when they drop back. A goal that only counts by itself needs none, its day is found from what was logged.
   While somebody types in one field the goal may drop back and come up again. That is still the same day. */
let goalHad = {};
function goalDo(id, label, fn, o) {
  const parts = g => g.steps.length > 0 || g.target > 0,
    full = () => goalInfo(id).frac >= 1 - 1e-9,
    field = o && o.merge;
  return act(
    label,
    t => {
      const old = S().goals[id];
      if (!old) return;
      const had = parts(old),
        was = had && full();
      if (field && goalHad.field !== field) goalHad = { field, at: old.doneAt };
      fn(t);
      const g = S().goals[id];
      if (parts(g) && full()) {
        const own = g.steps.length > 0 || g.count === "none",
          kept = had ? field && goalHad.at : g.doneAt; /* without parts it was marked as done by hand */
        if (!was && own) t.set("goals", id, "doneAt", kept || Clock.ms());
      } else if (g.doneAt && (had || parts(g))) t.del("goals", id, "doneAt");
    },
    o,
  );
}
/* The same, and says so if it finishes the goal */
function goalAct(id, label, fn, o) {
  const was = goalInfo(id).frac,
    x = goalDo(id, label, fn, o),
    g = S().goals[id];
  if (g && was < 1 - 1e-9 && goalInfo(id).frac >= 1 - 1e-9) {
    toast(`You did it: ${g.name}`, { cls: "pb", undo: x, ms: 9000 });
    flare();
  }
  return x;
}
/* The year a new goal belongs to, and whether to ask. In December "this year" may be the wrong guess, but a month that
   has already passed can only mean the next one. */
function goalWhen(x, on) {
  const [y, m] = D.parts(D.today());
  if (x.year) return { year: x.year };
  if (on < y) on = null; /* nothing new belongs to a year that is over */
  if (on > y + 1) return { year: on };
  if (x.month && x.month < m) return { year: y + 1 };
  if (m === 12) return { year: on === y + 1 || goalHome() > y ? y + 1 : y, ask: true };
  return { year: on || y };
}
/* on: the year they were looking at when they wrote it, if they were on this page */
function addGoal(text, on = ui.page === "goals" ? ui.goalYear : null) {
  const x = goalFrom(text);
  if (!x.name) return;
  const id = uid(),
    { year, ask } = goalWhen(x, on),
    a = act(
      `Added ${x.name}`,
      t =>
        t.set("goals", id, {
          id,
          name: x.name,
          why: "",
          steps: [],
          target: x.target,
          unit: x.unit,
          count: x.count,
          manual: 0,
          month: x.month,
          year,
          order: Date.now(),
          created: D.today(),
        }),
      { merge: "goal" + id },
    );
  const added = () => {
    const g = S().goals[id];
    if (!g) return;
    const y = goalYear(g);
    ui.goal = id;
    ui.goalYear = y;
    toast(`Added ${g.name}${y === D.parts(D.today())[0] ? "" : ` for ${y}`}`, { undo: a });
    render();
    if (!phone())
      setTimeout(() => {
        const el = document.querySelector(".goal.open [name=step]");
        if (el) el.focus({ preventScroll: true });
      }, 30);
  };
  if (ask) askYear(id, added);
  else added();
}
/* The goal is already saved for the likelier year, so closing this without an answer loses nothing */
function askYear(id, then) {
  const y = D.parts(D.today())[0],
    g = S().goals[id];
  sheet(
    "This year or next?",
    me => {
      const btn = (year, text) =>
        h(
          "button",
          {
            class: "btn" + (goalYear(g) === year ? " primary" : ""),
            "data-focus": goalYear(g) === year ? "" : null,
            onclick: () => {
              if (S().goals[id] && goalYear(S().goals[id]) !== year)
                act(`Added ${g.name}`, t => t.set("goals", id, "year", year), { merge: "goal" + id });
              me.close();
            },
          },
          text,
        );
      return h(
        "div",
        {
          class: "stack",
          style: "gap:18px",
          /* an Enter key still held down from adding the goal is not an answer */
          onkeydown: e => {
            if (e.repeat && e.key === "Enter") e.preventDefault();
          },
        },
        h(
          "p",
          { style: "text-wrap:pretty" },
          `“${g.name}” counts from January 1 to December 31 of its year. You can change the year later.`,
        ),
        h("div", { class: "row wrap" }, btn(y, `This year, ${y}`), btn(y + 1, `Next year, ${y + 1}`)),
      );
    },
    { closed: then },
  );
}
/* A step is as tall as its words. Browsers that cannot do that by themselves get the height from here. */
const growing = el => {
  if (CSS.supports("field-sizing", "content")) return;
  const fit = () => {
    el.style.height = "auto";
    el.style.height = el.scrollHeight + "px";
  };
  el.addEventListener("input", fit);
  let wide = 0;
  new ResizeObserver(() => {
    if (el.clientWidth !== wide) fit();
    wide = el.clientWidth;
  }).observe(el);
};
let goalBad = null; /* the goal whose number could not be read */
function goalBody(g) {
  const info = goalInfo(g.id),
    put = (key, v, label, o) => goalAct(g.id, label || `Changed ${g.name}`, t => t.set("goals", g.id, key, v), o),
    auto = g.count !== "none",
    km = g.count === "distance",
    unit = goalUnit(g);
  const steps = v => put("steps", v, `Steps of ${g.name}`),
    live = () => S().goals[g.id];
  const addStep = e => {
    e.preventDefault();
    const el = e.currentTarget.elements.step,
      v = el.value.trim();
    if (!v) {
      el.focus();
      return;
    }
    goalDo(g.id, `Added a step to ${g.name}`, t =>
      t.set("goals", g.id, "steps", live().steps.concat({ id: uid(), text: v.slice(0, 400), done: false })),
    );
    el.value = "";
    el.focus();
  };
  const count = to => {
    const was = live();
    goalDo(g.id, `Changed what ${g.name} counts`, t => {
      if (was.target && (to === "distance") !== (was.count === "distance"))
        t.set("goals", g.id, "target", to === "distance" ? U.toKm(was.target) : U.fromKm(was.target));
      t.set("goals", g.id, "count", to);
    });
  };
  const reach = e => {
    const text = e.currentTarget.value.trim(),
      v = goalNumber(text),
      one = typing1("reach");
    goalBad = text && !v && !new RegExp(`^${MONEY}$`).test(text) ? g.id : null;
    if (text && !v) {
      render();
      return;
    }
    goalDo(
      g.id,
      `Changed ${g.name}`,
      t => {
        t.set("goals", g.id, "target", v ? (km ? U.toKm(v.target) : v.target) : null);
        if (!auto) t.set("goals", g.id, "unit", v ? v.unit : "");
      },
      one,
    );
  };
  const sofar = d => put("manual", clamp(Math.round((live().manual + d) * 100) / 100, 0, 1e9), `Counted ${g.name}`),
    goalText = g.target ? withUnit(km ? U.fromKm(g.target) : g.target, unit) : "",
    bad = goalBad === g.id,
    now = D.parts(D.today())[0],
    lo = Math.min(goalYear(g), now),
    hi = Math.max(goalYear(g), now + 3);
  return h(
    "div",
    { class: "goal-b", id: "g-" + g.id },
    h("input", {
      class: "field",
      "aria-label": "Goal",
      value: g.name,
      maxlength: 200,
      oninput: e => {
        const v = e.currentTarget.value;
        if (v.trim()) put("name", v, `Renamed ${g.name}`, typing1("gname"));
      },
      onblur: render,
    }),
    h("textarea", {
      class: "field",
      "aria-label": "Why this matters to you",
      placeholder: "Why this matters to you",
      rows: 2,
      maxlength: 4000,
      value: g.why,
      oninput: e => put("why", e.currentTarget.value, `Why ${g.name} matters`, typing1("gwhy")),
    }),
    g.steps.length > 0 &&
      h(
        "ul",
        { class: "steps todo" },
        g.steps.map((s, i) =>
          h(
            "li",
            { key: s.id },
            tick(s.done, s.text, () => {
              const l = live().steps,
                on = !l[i].done;
              steps(l.map((x, n) => (n === i ? { ...x, done: on } : x)));
              say(`${s.text}, ${on ? "done" : "not done"}`);
            }),
            h("textarea", {
              class: "plain" + (s.done ? " struck" : ""),
              "aria-label": `Step ${i + 1}`,
              value: s.text,
              rows: 1,
              maxlength: 400,
              enterkeyhint: "done",
              ref: growing,
              oninput: e => {
                const el = e.currentTarget,
                  at = el.selectionEnd,
                  v = el.value.replace(/\r?\n/g, " "); /* pasted lines stay one step */
                if (v !== el.value) {
                  el.value = v;
                  el.setSelectionRange(at, at);
                }
                act("Changed a step", t => t.set("goals", g.id, "steps", i, "text", v), typing1("gstep" + s.id));
              },
              onkeydown: e => {
                if (e.key !== "Enter" || e.isComposing) return;
                e.preventDefault();
                e.currentTarget.blur();
              },
            }),
            ib(
              "x",
              `Delete the step ${s.text}`,
              () => {
                const label = `Deleted "${s.text}"`,
                  x = goalDo(g.id, label, t =>
                    t.set(
                      "goals",
                      g.id,
                      "steps",
                      live().steps.filter(x => x.id !== s.id),
                    ),
                  );
                if (x) toast(label, { undo: x });
                handOn(
                  `.goal.open .steps li:nth-child(${i + 1}) .tick`,
                  ".goal.open .steps li:last-child .tick",
                  ".goal.open .goal-h",
                );
              },
              "sm danger",
            ),
          ),
        ),
      ),
    h(
      "form",
      { class: "quick", onsubmit: addStep },
      h("input", {
        class: "field",
        name: "step",
        "aria-label": "Add a step",
        placeholder: "Add a step",
        autocomplete: "off",
        enterkeyhint: "done",
        maxlength: 400,
      }),
      h("button", { class: "btn" }, "Add step"),
    ),
    h(
      "div",
      { class: "grid2" },
      h(
        "label",
        { class: "lab" },
        "Number to reach",
        h("input", {
          class: "field num",
          placeholder: auto ? "100" : "12 books",
          value: goalText,
          autocomplete: "off",
          maxlength: 60,
          "aria-invalid": bad ? "true" : null,
          "aria-describedby": bad ? "goal-bad" : null,
          oninput: reach,
          onblur: e => {
            goalBad = null;
            e.currentTarget.value = goalText;
            render();
          },
        }),
      ),
      h(
        "div",
        { class: "lab" },
        "What it counts",
        choice(
          "What it counts",
          g.count,
          goalKinds(g)
            .map(([v, text]) => ({ v, label: text }))
            .concat(habitOf(g) === null ? { v: g.count, label: "A deleted habit" } : []),
          count,
        ),
      ),
      h(
        "div",
        { class: "lab" },
        "Aim for",
        choice(
          "Aim for",
          g.month || 0,
          [{ v: 0, label: "No month" }].concat(D.MON.map((m, i) => ({ v: i + 1, label: m }))),
          v => act(`Changed when for ${g.name}`, t => t.set("goals", g.id, "month", v || null)),
        ),
      ),
      h(
        "div",
        { class: "lab" },
        "Year",
        choice(
          "Year",
          goalYear(g),
          Array.from({ length: hi - lo + 1 }, (_, i) => ({ v: lo + i, label: String(lo + i) })),
          v => {
            act(`Moved ${g.name} to ${v}`, t => t.set("goals", g.id, "year", v));
            ui.goalYear = v; /* go with it, so it does not vanish */
          },
        ),
      ),
      g.target > 0 &&
        (auto
          ? h(
              "div",
              { class: "lab" },
              "So far",
              h(
                "div",
                { class: "num sofar" },
                h("b", nice(km ? U.fromKm(info.now) : info.now)),
                h("span", { class: "muted" }, "counted for you"),
              ),
            )
          : h(
              "div",
              { class: "lab" },
              "So far",
              h(
                "div",
                { class: "step wide num" },
                ib("minus", "One less", () => sofar(-1)),
                h("input", {
                  inputmode: "decimal",
                  "aria-label": `${g.name}, so far`,
                  value: U.trim(g.manual, 2),
                  onfocus: e => e.currentTarget.select(),
                  onkeydown: e => {
                    if (e.key === "Enter") e.currentTarget.blur();
                  },
                  onchange: e => {
                    const el = e.currentTarget,
                      v = readNum(el.value.replace(new RegExp(`^\\s*${MONEY}`), ""));
                    if (v >= 0) put("manual", clamp(v, 0, 1e9), `Counted ${g.name}`);
                    el.value = U.trim(live().manual, 2);
                  },
                }),
                ib("plus", "One more", () => sofar(1)),
              ),
            )),
    ),
    bad &&
      h(
        "p",
        { class: "err", id: "goal-bad", role: "alert", style: "margin:0" },
        `Start with a number above zero, like 12 books or $5,000.${g.target ? ` Until then the target stays at ${goalText}.` : ""}`,
      ),
    h(
      "div",
      { class: "row wrap" },
      info.pace && h("p", { class: "pace num" }, info.pace),
      !g.steps.length &&
        !g.target &&
        h(
          "button",
          {
            class: "btn sm" + (g.doneAt ? " on" : ""),
            onclick: () =>
              put("doneAt", g.doneAt ? undefined : Clock.ms(), g.doneAt ? `${g.name} not done` : `${g.name} done`),
          },
          icon("check"),
          g.doneAt ? "Done" : "Mark as done",
        ),
      goalYear(g) < now &&
        info.frac < 1 - 1e-9 &&
        !goalNext(g.id) &&
        h(
          "button",
          {
            class: "btn sm",
            onclick: () => {
              const x = carryGoals([g.id], now),
                next = goalNext(g.id);
              if (!next) return;
              ui.goal = next.id;
              ui.goalYear = now;
              toast(`${g.name} goes on in ${now}`, { undo: x });
              handOn(".goal.open .goal-h");
            },
          },
          icon("right"),
          `Carry on in ${now}`,
        ),
      h("span", { class: "sp" }),
      h(
        "button",
        {
          class: "btn danger",
          onclick: () => {
            ui.goal = null;
            remove(`Deleted ${g.name}`, t => t.del("goals", g.id));
            handOn("#main .goal-h", "#main h1");
          },
        },
        icon("trash"),
        "Delete goal",
      ),
    ),
  );
}
function goalTile(g) {
  const info = goalInfo(g.id),
    open = ui.goal === g.id,
    done = info.frac >= 1 - 1e-9;
  return h(
    "section",
    { class: "goal" + (open ? " open" : ""), key: g.id, "aria-label": g.name },
    h(
      "button",
      {
        class: "goal-h",
        "aria-expanded": String(open),
        "aria-controls": open ? "g-" + g.id : null,
        onclick: () => {
          ui.goal = open ? null : g.id;
          render();
        },
      },
      h("b", { class: "clip" }, done && icon("check"), g.name),
      h("span", { class: "num" }, info.line || "Open it to add steps or a number"),
    ),
    bar(info.frac, `${g.name} progress`),
    open && goalBody(g),
  );
}
/* The year as twelve rows, each goal hanging on its month */
function goalYearCard(all, y) {
  const [ty, tm] = D.parts(D.today()),
    dated = all.filter(g => g.month),
    loose = all.length - dated.length;
  return h(
    "section",
    { class: "card glass", "aria-label": "Your goals by month" },
    h("div", { class: "card-h" }, h("h2", "Through the year")),
    h(
      "ol",
      { class: "months" },
      D.MON.map((m, i) =>
        h(
          "li",
          {
            class: ty === y && tm === i + 1 ? "now" : ty > y || (ty === y && tm > i + 1) ? "past" : "",
            "aria-current": ty === y && tm === i + 1 ? "date" : null,
          },
          h("span", m.slice(0, 3)),
          h("i"),
          h(
            "div",
            dated
              .filter(g => g.month === i + 1)
              .map(g => {
                const f = goalInfo(g.id).frac;
                return h(
                  "button",
                  {
                    key: g.id,
                    onclick: () => {
                      ui.goal = g.id;
                      render();
                      setTimeout(() => {
                        const el = document.querySelector(".goal.open");
                        if (el) el.scrollIntoView({ block: "nearest", behavior: calm() ? "auto" : "smooth" });
                      }, 30);
                    },
                  },
                  f >= 1 - 1e-9 && icon("check"),
                  h("span", { class: "clip" }, g.name),
                  h("small", { class: "num" }, Math.floor(f * 100 + 1e-9) + "%"),
                );
              }),
          ),
        ),
      ),
    ),
    loose > 0 &&
      h(
        "p",
        { class: "muted small", style: "margin-top:10px" },
        `${plural(loose, "goal has", "goals have")} no month yet.`,
      ),
  );
}
function goalPaceCard(all) {
  const rows = all.filter(g => goalInfo(g.id).pace && goalInfo(g.id).frac < 1 - 1e-9);
  if (!rows.length) return null;
  return h(
    "section",
    { class: "card glass", "aria-label": "Pace" },
    h("div", { class: "card-h" }, h("h2", "Are you on pace?")),
    h(
      "ul",
      { class: "paces num" },
      rows.map(g => h("li", { key: g.id }, h("b", g.name), h("p", goalInfo(g.id).pace))),
    ),
  );
}
Pages.goals = {
  enter() {
    if (ui.goal === undefined) ui.goal = null;
    const g = S().goals[ui.goal];
    ui.goalYear = g ? goalYear(g) : ui.goalYear || goalHome();
  },
  view() {
    const y = ui.goalYear,
      now = D.parts(D.today())[0],
      past = y < now,
      all = goalsIn(y),
      done = all.filter(g => goalInfo(g.id).frac >= 1 - 1e-9).length,
      years = goalList().map(goalYear).concat(yearsKept()),
      lo = Math.min(y, now, ...years),
      hi = Math.max(y, now + 1, ...years),
      to = v => {
        ui.goalYear = v;
        ui.goal = null;
        handOn(".head .ib:not(:disabled)");
      },
      add = e => {
        e.preventDefault();
        if (!goalDraft.trim()) {
          goalEl.focus();
          return;
        }
        addGoal(goalDraft);
        goalDraft = "";
        goalEl.value = "";
      };
    const bar1 = h(
      "form",
      { class: "quick", onsubmit: add },
      h("input", {
        class: "field",
        "aria-label": "Add a goal",
        placeholder: "Add a goal, like: swim 40 km by September",
        autocomplete: "off",
        enterkeyhint: "done",
        maxlength: 200,
        value: goalDraft,
        ref: el => {
          goalEl = el;
        },
        oninput: e => {
          goalDraft = e.currentTarget.value;
        },
      }),
      h("button", { class: "btn primary" }, "Add goal"),
    );
    return [
      h(
        "div",
        { class: "head", key: "head" },
        h("h1", { class: "title", tabindex: -1 }, `Your goals for ${y}`),
        all.length > 0 && h("span", { class: "aside num" }, `${done} of ${plural(all.length, "goal")} done`),
        h(
          "div",
          { class: "right" },
          ib("left", `Goals of ${y - 1}`, () => to(y - 1), "solid", { disabled: y <= lo }),
          ib("right", `Goals of ${y + 1}`, () => to(y + 1), "solid", { disabled: y >= hi }),
        ),
      ),
      y === D.parts(D.today())[0] && sameTimeLine("goals"),
      h(
        "div",
        { class: "g-grid" + (all.length ? "" : " one"), key: "grid" },
        h(
          "section",
          { class: "card glass goals", "aria-label": "Goals" },
          !past && bar1,
          all.map(goalTile),
          !all.length &&
            h(
              "div",
              { class: "empty" },
              ART.goals(),
              h("h2", past ? `No goals in ${y}` : `What would make ${y} a good year?`),
              !past &&
                h(
                  "p",
                  "Write one goal above. Then break it into steps, or give it a number and the planner keeps count and tells you the pace you need.",
                ),
              !past &&
                h(
                  "div",
                  { class: "row wrap", style: "justify-content:center" },
                  ["Read 12 books", "Run 500 km", "100 workouts"].map(x =>
                    h("button", { class: "btn", onclick: () => addGoal(x) }, icon("plus"), x),
                  ),
                ),
            ),
        ),
        all.length > 0 && h("div", { class: "w-col" }, goalYearCard(all, y), !past && goalPaceCard(all)),
      ),
    ];
  },
};
