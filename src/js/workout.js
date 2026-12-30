/* ==================================================================
   WORKOUT: quick log, sets, rest timer, coaching, map, plan, history
   ================================================================== */
const Tip = (() => {
  let el = null;
  const hide = () => {
    if (el) {
      el.remove();
      el = null;
    }
  };
  addEventListener("scroll", hide, true);
  return {
    hide,
    show(at, text) {
      hide();
      el = VDOM.make(h("div", { id: "tip", role: "tooltip" }, text));
      layer().appendChild(el);
      const r = at.getBoundingClientRect(),
        w = el.offsetWidth,
        ht = el.offsetHeight;
      el.style.left = clamp(r.left + r.width / 2 - w / 2, 8, innerWidth - w - 8) + "px";
      el.style.top = (r.top - ht - 8 > 8 ? r.top - ht - 8 : r.bottom + 8) + "px";
    },
    on: text => ({
      onmouseenter: e => Tip.show(e.currentTarget, text),
      onmouseleave: hide,
      onfocus: e => Tip.show(e.currentTarget, text),
      onblur: hide,
    }),
  };
})();
/* rows: [{ label, value, text, tip, now }] */
const barChart = (name, rows, none) => {
  const top = Math.max(...rows.map(r => r.value), 0),
    hi = rows.findIndex(r => r.value === top);
  if (!top) return h("p", { class: "muted", style: "padding:18px 0" }, none);
  return h(
    "div",
    { class: "chart", role: "group", "aria-label": name },
    h(
      "div",
      { class: "plot" },
      rows.map((r, i) =>
        h(
          "div",
          {
            class: `col${r.now ? " now" : ""}${r.value ? "" : " zero"}`,
            key: r.label + i,
            tabindex: 0,
            role: "img",
            "aria-label": r.tip.replace(/\n/g, ", "),
            ...Tip.on(r.tip),
          },
          h("i", { style: r.value ? { height: Math.max(2, (r.value / top) * 100) + "%" } : {} }),
          r.value > 0 &&
            (i === hi || r.now) &&
            h("span", { style: { bottom: (r.value / top) * 100 + "%", transform: "translate(-50%, -4px)" } }, r.text),
        ),
      ),
    ),
    h(
      "div",
      { class: "axis", "aria-hidden": "true" },
      rows.map((r, i) => h("span", rows.length > 8 && i % 2 !== (rows.length - 1) % 2 ? "" : r.label)),
    ),
  );
};

const own = (t, k) => {
  if (!dayRec(k).workout) {
    const w = workoutOn(k);
    t.set("days", k, "workout", { split: w.split || "", items: w.items, runs: [] });
  }
};
const liftText = (ex, s) => (exOf(ex).type === "bodyweight" && !s.w ? `${s.r} reps` : U.lift(s.w, s.r));
let flash = null;
const Rest = {
  get on() {
    const r = S().timers.rest;
    return r && r.endsAt > Clock.ms() ? r : null;
  },
  start() {
    act(
      "Rest",
      t => t.set("timers", "rest", { endsAt: Clock.ms() + S().settings.rest * 1000, dur: S().settings.rest * 1000 }),
      { undo: false },
    );
  },
  add() {
    const r = S().timers.rest;
    if (r) act("Rest", t => t.set("timers", "rest", { endsAt: r.endsAt + 3e4, dur: r.dur + 3e4 }), { undo: false });
  },
  skip() {
    act("Rest skipped", t => t.del("timers", "rest"), { undo: false });
  },
  beat(now) {
    const r = S().timers.rest;
    if (!r) return;
    if (r.endsAt > now) {
      for (const e of document.querySelectorAll("[data-rest]"))
        e.textContent = D.mmss(Math.ceil((r.endsAt - now) / 1000));
      return;
    }
    act("Rest over", t => t.del("timers", "rest"), { undo: false });
    if (now - r.endsAt > 60000) return;
    if (S().settings.chime) Sound.chime();
    if (away()) return;
    toast("Rest is over");
    say("Rest is over");
  },
};
Tickers.add(now => Rest.beat(now));

/* Marks sets done, starts the rest timer, and notices a personal best at once */
function logged(k, ex, sets, before) {
  const top = sets.reduce((a, b) => (better(b, a) ? b : a), null),
    w = workoutOn(k),
    free = !w.split; /* free: no plan, so there is always a next set */
  if (k === D.today() && (free || w.done < w.total)) Rest.start();
  if (before && top && better(top, before)) {
    flash = ex;
    setTimeout(() => {
      flash = null;
      render();
    }, 1700);
    toast(`New best: ${exOf(ex).name}, ${liftText(ex, top)}`, {
      cls: "pb",
      undo: Store.last() && Store.last().label !== "Rest" ? Store.last() : undefined,
      ms: 9000,
    });
    flare();
  } else if (k === D.today() && !free && w.total && w.done === w.total && !w.finished)
    toast(w.total === 1 ? "That was the last set" : `All ${w.total} sets done`, {
      action: ["Finish", () => finishWorkout(k)],
    });
}
function flare() {
  if (typeof Sky === "undefined" || !Sky.ok) return;
  Sky.setLevel(1);
  setTimeout(applySky, 5000);
}
function tickSet(k, i, j) {
  const w = workoutOn(k),
    it = w.items[i],
    s0 = it.sets[j],
    e = exOf(it.ex);
  if (!s0.done && !s0.w && e.type !== "bodyweight") {
    ui.row = j;
    ui.ex = i;
    render();
    toast(`Set the weight for ${e.name} first`);
    setTimeout(() => {
      const f = document.querySelector(".set.on .step input");
      if (f) {
        f.focus();
        f.select();
      }
    }, 60);
    return;
  }
  const before = bestOf(it.ex),
    on = !s0.done;
  act(on ? `${e.name}, set ${j + 1}` : `${e.name}, set ${j + 1} not done`, t => {
    own(t, k);
    t.set(
      "days",
      k,
      "workout",
      "items",
      i,
      "sets",
      j,
      on ? { ...s0, done: true, at: Clock.ms() } : { w: s0.w, r: s0.r, done: false },
    );
  });
  ui.row = null;
  if (on) {
    say(`Set ${j + 1} done, ${liftText(it.ex, s0)}`);
    const n = workoutOn(k),
      next = n.items[i].sets.every(x => x.done) ? n.items.findIndex(x => x.sets.some(y => !y.done)) : i;
    if (next >= 0) ui.ex = next;
    logged(k, it.ex, [s0], before);
    render();
  }
}
/* A new weight or rep count also moves the sets below that had the same number */
const setSet = (k, i, j, key, v) => {
  const it = workoutOn(k).items[i],
    old = it.sets[j][key];
  v = key === "w" ? clamp(v, 0, 1000) : clamp(Math.round(v), 1, 1000);
  if (Math.abs(v - old) < 1e-9) return;
  act(`Changed ${exOf(it.ex).name}`, t => {
    own(t, k);
    it.sets.forEach((s, n) => {
      if (n === j || (n > j && !s.done && s[key] === old)) t.set("days", k, "workout", "items", i, "sets", n, key, v);
    });
  });
};
const stepW = (it, s, dir) => {
  const e = exOf(it.ex);
  if (!s.w && dir > 0 && e.type === "barbell") return U.toKg(U.w === "lb" ? 45 : 20);
  return Math.max(0, s.w + dir * U.step());
};
function logSets(k, ex, sets, label) {
  const before = bestOf(ex),
    x = act(label, t => {
      own(t, k);
      const w = dayRec(k).workout;
      let i = w.items.findIndex(v => v.ex === ex);
      if (i < 0) {
        i = w.items.length;
        t.set("days", k, "workout", "items", w.items.concat({ ex, reps: sets[0].r, sets: [] }));
      }
      for (const s of sets) {
        const list = dayRec(k).workout.items[i].sets,
          j = list.findIndex(v => !v.done),
          rec = { w: s.w, r: s.r, done: true, at: Clock.ms() };
        if (j < 0) t.set("days", k, "workout", "items", i, "sets", list.concat(rec));
        else t.set("days", k, "workout", "items", i, "sets", j, rec);
      }
    });
  const w = workoutOn(k);
  ui.ex = w.items.findIndex(v => v.ex === ex);
  ui.row = null;
  logged(k, ex, sets, before);
  return x;
}
/* id: the own day it belongs to, or nothing for a run */
function logRun(k, km, sec, id) {
  const r = { km, sec, at: Clock.ms(), ...(id ? { act: id } : {}) },
    b = runBest()[farKey(r)],
    what = `${id ? actName(r) + ", " : ""}${U.dist(km)} in ${D.mmss(sec)}`,
    x = act(id ? `${actName(r)}, ${U.dist(km)}` : `Ran ${U.dist(km)}`, t => {
      own(t, k);
      t.set("days", k, "workout", "runs", dayRec(k).workout.runs.concat(r));
    });
  if (b && sec < b.sec) {
    toast(`New best: ${what}`, { cls: "pb", undo: x, ms: 9000 });
    flare();
  } else toast(`${what}, ${speed(r)}`, { undo: x });
  return x;
}
function logTime(k, sec, id) {
  const r = { sec, at: Clock.ms(), act: id },
    b = timeBest()[id],
    what = `${actName(r)}, ${lasted(sec)}`,
    x = act(what, t => {
      own(t, k);
      t.set("days", k, "workout", "timed", (dayRec(k).workout.timed || []).concat(r));
    });
  if (b && sec > b.sec) {
    toast(`New best: ${what}`, { cls: "pb", undo: x, ms: 9000 });
    flare();
  } else toast(what, { undo: x });
  return x;
}
/* Shared by the page and the command bar */
function runQuick(q, k) {
  if (!q.ok) return false;
  if (q.kind === "run") logRun(k, q.km, q.sec, q.act);
  else if (q.kind === "time") logTime(k, q.sec, q.act);
  else {
    const before = bestOf(q.ex),
      top = q.sets.reduce((a, b) => (better(b, a) ? b : a), null),
      x = logSets(k, q.ex, q.sets, `Logged ${q.name}`);
    if (!(before && better(top, before))) toast(`${q.name}, ${q.hint}`, { undo: x });
  }
  return true;
}
const finishWorkout = k => {
  const w = workoutOn(k),
    x = act("Workout finished", t => {
      own(t, k);
      t.set("days", k, "workout", "finishedAt", Clock.ms());
      t.del("timers", "rest");
    });
  toast(
    `${w.split ? workName(k) : "Workout"} finished${w.done ? `, ${plural(w.done, "set")}` : ""}${w.kg ? `, ${U.total(w.kg)} lifted` : ""}${didFar(w) ? `, ${didFar(w)}` : ""}`,
    { undo: x, cls: "pb" },
  );
};
/* Gives one day another workout. Whatever was already done that day stays. */
function putDay(t, k, id) {
  const w = workoutOn(k);
  t.set("days", k, "split", id);
  if (!dayRec(k).workout) return;
  const keep = w.items.filter(i => i.sets.some(s => s.done));
  if (!keep.length && !w.runs.length && !w.timed.length) {
    t.del("days", k, "workout");
    return;
  }
  t.set("days", k, "workout", "split", id);
  t.set(
    "days",
    k,
    "workout",
    "items",
    keep.concat(
      dayType(id)
        .items.filter(p => !keep.some(i => i.ex === p.ex))
        .map(p => buildItem(p, k)),
    ),
  );
}
const changeDay = (k, id) => {
  const d = dayType(id);
  toast(`${k === D.today() ? "Today" : "This day"} is now ${d.low}`, {
    undo: act(`Changed to ${d.name}`, t => putDay(t, k, id)),
  });
};

let quickEl = null,
  quickText = "";
function setRow(k, i, it, s, j, on, last) {
  const l = last && last.sets[j],
    e = exOf(it.ex),
    body = e.type === "bodyweight",
    n = j + 1,
    tk = tick(s.done, `${e.name}, set ${n}, ${liftText(it.ex, s)}`, () => tickSet(k, i, j)),
    before = l ? liftText(it.ex, l) : "–";
  if (!on)
    return h(
      "li",
      { class: "set", key: "s" + j },
      h("span", { class: "sn" }, String(n)),
      h("span", { class: "last" }, before),
      h(
        "button",
        {
          class: "val",
          "aria-label": `Change the weight of set ${n}`,
          onclick: () => {
            ui.row = j;
            render();
          },
        },
        s.w ? U.weight(s.w) : body ? "Body" : "–",
      ),
      h(
        "button",
        {
          class: "val",
          "aria-label": `Change the reps of set ${n}`,
          onclick: () => {
            ui.row = j;
            render();
          },
        },
        String(s.r),
      ),
      tk,
    );
  const put = key => e2 => {
      const v = parseFloat(e2.currentTarget.value.replace(",", "."));
      if (isFinite(v)) setSet(k, i, j, key, key === "w" ? U.toKg(v) : v);
      render();
    },
    enter = e2 => {
      if (e2.key === "Enter") {
        e2.preventDefault();
        e2.currentTarget.blur();
      }
    };
  return h(
    "li",
    { class: "set on", key: "s" + j, "aria-current": "step" },
    h("span", { class: "sn" }, String(n)),
    h("span", { class: "last" }, before),
    h(
      "div",
      { class: "step" },
      ib("minus", "Less weight", () => setSet(k, i, j, "w", stepW(it, s, -1))),
      h("input", {
        type: "text",
        inputmode: "decimal",
        "aria-label": `Weight of set ${n} in ${U.w}`,
        value: s.w ? U.weight(s.w) : body ? "Body" : "–",
        onfocus: e2 => {
          e2.currentTarget.value = s.w ? U.num(s.w) : "";
          e2.currentTarget.select();
        },
        onchange: put("w"),
        onblur: e2 => {
          e2.currentTarget.value = s.w ? U.weight(s.w) : body ? "Body" : "–";
          render();
        },
        onkeydown: enter,
      }),
      ib("plus", "More weight", () => setSet(k, i, j, "w", stepW(it, s, 1))),
    ),
    h(
      "div",
      { class: "step r" },
      ib("minus", "Fewer reps", () => setSet(k, i, j, "r", s.r - 1)),
      h("input", {
        type: "text",
        inputmode: "numeric",
        "aria-label": `Reps of set ${n}`,
        value: s.r,
        onfocus: e2 => e2.currentTarget.select(),
        onchange: put("r"),
        onkeydown: enter,
      }),
      ib("plus", "More reps", () => setSet(k, i, j, "r", s.r + 1)),
    ),
    tk,
  );
}
function exMenu(e, k, i, it) {
  const x = exOf(it.ex),
    edit = fn =>
      act(`Changed ${x.name}`, t => {
        own(t, k);
        fn(t);
      }),
    items = () => dayRec(k).workout.items;
  menu(
    e.currentTarget,
    [
      x.type === "barbell" && {
        label: "Plate calculator",
        icon: "plates",
        run: () => plateSheet((it.sets.find(s => !s.done) || it.sets[0] || { w: 0 }).w),
      },
      {
        label: "Swap for another",
        icon: "repeat",
        run: () =>
          pickEx("Swap for", id => {
            const last = lastTime(id, k),
              did = it.sets.filter(s => s.done),
              left = it.sets.filter(s => !s.done),
              fresh = (left.length ? left : it.sets.slice(-1)).map((s, n) => ({
                w: last ? (last.sets[n] || last.sets[last.sets.length - 1]).w : 0,
                r: s.r,
                done: false,
              }));
            const y = edit(t => {
              const l = items();
              t.set(
                "days",
                k,
                "workout",
                "items",
                l
                  .slice(0, i)
                  .concat(did.length ? { ...l[i], sets: did } : [], { ...l[i], ex: id, sets: fresh }, l.slice(i + 1)),
              );
            });
            ui.ex = did.length ? i + 1 : i;
            ui.row = null;
            render();
            toast(`${exOf(id).name} instead of ${x.name}`, { undo: y });
          }),
      },
      {
        label: "Remove from this workout",
        icon: "trash",
        danger: true,
        run: () => {
          ui.ex = null;
          remove(`Removed ${x.name}`, t => {
            own(t, k);
            t.set(
              "days",
              k,
              "workout",
              "items",
              items().filter((_, n) => n !== i),
            );
          });
        },
      },
    ],
    x.name,
  );
}
function exCard(k, i, it, open) {
  const x = exOf(it.ex),
    last = lastTime(it.ex, k),
    best = bestOf(it.ex),
    more = ib("more", `More for ${x.name}`, e => exMenu(e, k, i, it), "sm", {
      "aria-haspopup": "menu",
      "aria-expanded": "false",
    }),
    lt = last && last.sets.reduce((a, b) => (better(b, a) ? b : a), null);
  if (!open)
    return h(
      "div",
      { class: "ex" + (flash === it.ex ? " pb" : ""), key: "x" + i + it.ex },
      h(
        "div",
        { class: "ex-row" },
        h(
          "button",
          {
            class: "nm",
            "aria-expanded": "false",
            onclick: () => {
              ui.ex = i;
              ui.row = null;
              render();
            },
          },
          h("span", { class: "clip" }, x.name),
        ),
        h(
          "span",
          {
            class: "setdots",
            role: "img",
            "aria-label": `${it.sets.filter(s => s.done).length} of ${it.sets.length} sets done`,
          },
          it.sets.map(s => h("i", { class: s.done ? "on" : "" })),
        ),
        h("span", { class: "last" }, lt ? `Last ${liftText(it.ex, lt)}` : "First time"),
        more,
      ),
    );
  const cur = ui.row !== null && ui.row !== undefined && it.sets[ui.row] ? ui.row : it.sets.findIndex(s => !s.done),
    fresh = !it.sets.some(s => s.done),
    up = fresh && hitAll(last) && lt,
    step = up && lt.w ? it.sets[0].w - last.sets[0].w : 0,
    all = it.sets.filter(s => s.done).concat(best ? [best] : []),
    top = all.reduce((a, b) => (better(b, a) ? b : a), null);
  return h(
    "div",
    { class: "ex open" + (flash === it.ex ? " pb" : ""), key: "x" + i + it.ex },
    h(
      "div",
      { class: "ex-h" },
      h("h3", x.name),
      h("span", { class: "best" }, best ? `Best ${liftText(it.ex, best)}, ${D.short(best.day)}` : "First time"),
      more,
    ),
    up &&
      (step > 0.01
        ? h(
            "p",
            { class: "coach num" },
            icon("up"),
            `You hit every rep last time, so this is ${U.weight(step)} up.`,
            h(
              "button",
              {
                class: "link",
                onclick: () =>
                  act("Kept last weight", t => {
                    own(t, k);
                    it.sets.forEach((s, n) =>
                      t.set(
                        "days",
                        k,
                        "workout",
                        "items",
                        i,
                        "sets",
                        n,
                        "w",
                        (last.sets[n] || last.sets[last.sets.length - 1]).w,
                      ),
                    );
                  }),
              },
              `Stay at ${U.weight(last.sets[0].w)}`,
            ),
          )
        : lt.w
          ? h(
              "p",
              { class: "coach num" },
              icon("up"),
              "You hit every rep last time. Ready for a little more?",
              h(
                "button",
                {
                  class: "link",
                  onclick: () =>
                    act("Raised the weight", t => {
                      own(t, k);
                      it.sets.forEach((s, n) =>
                        t.set("days", k, "workout", "items", i, "sets", n, "w", s.w + U.step()),
                      );
                    }),
                },
                `Add ${U.weight(U.step())}`,
              ),
            )
          : it.sets[0].r > last.reps &&
            h("p", { class: "coach" }, icon("up"), "You hit every rep last time, so this is one more rep.")),
    h(
      "ol",
      { class: "sets" },
      h(
        "li",
        { class: "set cap", "aria-hidden": "true", key: "cap" },
        h("span", { class: "sn" }, "Set"),
        h("span", { class: "last" }, "Last time"),
        h("span", { class: "c" }, "Weight"),
        h("span", { class: "c" }, "Reps"),
      ),
      it.sets.map((s, j) => setRow(k, i, it, s, j, j === cur, last)),
    ),
    h(
      "div",
      { class: "ex-f" },
      h(
        "button",
        {
          class: "link",
          onclick: () =>
            act(`Added a set of ${x.name}`, t => {
              own(t, k);
              const l = it.sets[it.sets.length - 1] || { w: 0, r: it.reps };
              t.set("days", k, "workout", "items", i, "sets", it.sets.concat({ w: l.w, r: l.r, done: false }));
            }),
        },
        "Add a set",
      ),
      it.sets.length > 1 &&
        h(
          "button",
          {
            class: "link",
            onclick: () =>
              remove("Removed a set", t => {
                own(t, k);
                t.set("days", k, "workout", "items", i, "sets", it.sets.slice(0, -1));
              }),
          },
          "Remove a set",
        ),
      top &&
        top.w > 0 &&
        h(
          "span",
          { class: "rm", title: "Weight × (1 + reps / 30), from your best set" },
          `Est. one-rep max ${U.trim(U.fromKg(e1rm(top.w, top.r)), 1)} ${U.w}`,
        ),
    ),
  );
}

/* ---- sheets: exercise picker, custom exercise, plates, plan ---- */
function pickEx(title2, done) {
  let q = "";
  const s = sheet(title2, me => {
    const n = norm(q),
      list = allEx()
        .filter(
          e =>
            !n ||
            n.split(" ").every(w =>
              norm(
                [e.name]
                  .concat(
                    e.alias || [],
                    e.main.map(m => Figure.MUSCLES[m].label),
                  )
                  .join(" "),
              )
                .split(" ")
                .some(v => v.startsWith(w)),
            ),
        )
        .sort((a, b) => (a.name < b.name ? -1 : 1));
    return h(
      "div",
      { class: "stack" },
      h("input", {
        class: "field",
        type: "search",
        "aria-label": "Search exercises",
        placeholder: "Search by name or muscle",
        "data-focus": true,
        oninput: e => {
          q = e.currentTarget.value;
          me.draw();
        },
      }),
      h(
        "div",
        { class: "picks" },
        list.map(e =>
          h(
            "button",
            {
              key: e.id,
              onclick: () => {
                me.close();
                done(e.id);
              },
            },
            h("span", { style: "font-weight:500" }, e.name),
            h("small", e.main.map(m => Figure.MUSCLES[m].label).join(", ")),
          ),
        ),
        !list.length && h("p", { class: "muted", style: "padding:14px" }, "Nothing matches. Create it below."),
      ),
      h(
        "button",
        {
          class: "btn",
          onclick: () => {
            me.close();
            customEx(q, done);
          },
        },
        icon("plus"),
        q.trim() ? `Create "${q.trim().slice(0, 40)}"` : "Create an exercise",
      ),
    );
  });
  return s;
}
function customEx(name, done) {
  const f = { name: cap(name.trim()), type: "machine", m: {} };
  let err = "";
  sheet("New exercise", me =>
    h(
      "form",
      {
        class: "stack",
        style: "gap:14px",
        onsubmit: e => {
          e.preventDefault();
          const main = Object.keys(f.m).filter(m => f.m[m] === 1),
            side = Object.keys(f.m).filter(m => f.m[m] === 2);
          err = !f.name.trim() ? "Give the exercise a name." : !main.length ? "Pick at least one main muscle." : "";
          if (err) {
            me.draw();
            return;
          }
          const id = "x" + uid();
          act(`Created ${f.name}`, t => t.set("exercises", id, { id, name: f.name.trim(), type: f.type, main, side }));
          me.close();
          done(id);
        },
      },
      h(
        "label",
        { class: "lab" },
        "Name",
        h("input", {
          class: "field",
          value: f.name,
          maxlength: 80,
          "data-focus": true,
          oninput: e => {
            f.name = e.currentTarget.value;
          },
        }),
      ),
      h(
        "div",
        { class: "lab" },
        "How it is loaded",
        seg(
          "How it is loaded",
          f.type,
          [
            ["barbell", "Barbell"],
            ["dumbbell", "Dumbbell"],
            ["machine", "Machine"],
            ["bodyweight", "Bodyweight"],
          ],
          v => {
            f.type = v;
            me.draw();
          },
        ),
      ),
      h(
        "div",
        { class: "lab" },
        "Muscles. Press once for main, twice for helping (counts half).",
        h(
          "div",
          { class: "mchips" },
          Object.keys(Figure.MUSCLES).map(m =>
            h(
              "button",
              {
                type: "button",
                class: "m" + (f.m[m] || 0),
                "aria-label": `${Figure.MUSCLES[m].label}, ${["not used", "main", "helping"][f.m[m] || 0]}`,
                onclick: () => {
                  f.m[m] = ((f.m[m] || 0) + 1) % 3;
                  me.draw();
                },
              },
              Figure.MUSCLES[m].label + (f.m[m] === 2 ? " ½" : ""),
            ),
          ),
        ),
      ),
      err && h("p", { class: "err", role: "alert" }, err),
      h("div", { class: "row" }, h("span", { class: "sp" }), h("button", { class: "btn primary" }, "Create exercise")),
    ),
  );
}
function plateSheet(kg) {
  let w = kg ? +U.num(kg) : U.w === "lb" ? 135 : 60,
    b = Math.round(U.fromKg(S().settings.bar) * 100) / 100;
  sheet("Plate calculator", me => {
    const p = plateMath(w, b, U.w),
      max = U.w === "lb" ? 45 : 25,
      plate = x =>
        h(
          "span",
          { class: "pt", style: { height: 46 + 78 * Math.sqrt(x / max) + "px", width: (x < 5 ? 17 : 24) + "px" } },
          x >= 5 ? String(x) : "",
        ),
      group = p.side.reduce((o, x) => {
        o[x] = (o[x] || 0) + 1;
        return o;
      }, {});
    return h(
      "div",
      { class: "stack", style: "gap:14px" },
      h(
        "div",
        { class: "grid2" },
        h(
          "label",
          { class: "lab" },
          `Weight on the bar, ${U.w}`,
          h("input", {
            class: "field num",
            type: "number",
            inputmode: "decimal",
            min: 0,
            step: U.w === "lb" ? 5 : 2.5,
            value: w,
            "data-focus": true,
            oninput: e => {
              const v = parseFloat(e.currentTarget.value);
              w = isFinite(v) ? clamp(v, 0, 2000) : 0;
              me.draw();
            },
          }),
        ),
        h(
          "div",
          { class: "lab" },
          "Empty bar",
          choice(
            "Empty bar",
            b,
            [...new Set((U.w === "lb" ? [45, 35, 25] : [20, 15, 10]).concat(b))]
              .sort((x, y) => y - x)
              .map(x => ({ v: x, label: `${x} ${U.w}` })),
            v => {
              b = v;
              me.draw();
            },
          ),
        ),
      ),
      h(
        "div",
        { class: "barbell", role: "img", "aria-label": "Drawing of the loaded bar" },
        h("span", { class: "rod", style: "width:22px" }),
        p.side.slice().reverse().map(plate),
        h("span", { class: "rod", style: "width:110px;height:7px" }),
        p.side.map(plate),
        h("span", { class: "rod", style: "width:22px" }),
      ),
      h(
        "p",
        { class: "num", style: "font-size:16px;text-align:center", role: "status" },
        w < b
          ? `The empty bar already weighs ${b} ${U.w}.`
          : p.side.length
            ? `Each side: ${Object.keys(group)
                .map(Number)
                .sort((x, y) => y - x)
                .map(x => (group[x] > 1 ? `${group[x]} × ${x}` : String(x)))
                .join(", ")}`
            : "Just the bar",
      ),
      p.off > 0.01 &&
        w >= b &&
        h(
          "p",
          { class: "muted num", style: "text-align:center" },
          `That makes ${U.trim(p.made, 2)} ${U.w}, the closest you can load below ${U.trim(w, 2)}.`,
        ),
    );
  });
}
const STARTER = { 1: "legs", 2: "run", 3: "push", 4: "rest", 5: "pull", 6: "rest", 7: "run" };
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
    const b = s.el.querySelectorAll(".pl-ex:not(.pl-cap)")[j],
      y = b && [...b.querySelectorAll("button")].find(x => !x.disabled && x.dataset.dir === (j < i ? "up" : "down"));
    if (y) y.focus();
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
                { label: "Delete", icon: "trash", danger: true, run: () => dropDay(c.id) },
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
                  { class: "btn", type: "button", onclick: () => dayBuilder() },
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
                        }
                      },
                      "sm",
                      { disabled: !i },
                    ),
                    ib(
                      "x",
                      `Remove ${exOf(x.ex).name}`,
                      () => {
                        const u = save(
                          items.filter((_, n) => n !== i),
                          `Removed ${exOf(x.ex).name}`,
                        );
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
                ? `${Figure.MUSCLES[m].label.toLowerCase()} ${n(sets[m])}`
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
      { style: "margin-bottom:12px" },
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
                h("span", { class: "d" }, D.short(b.day)),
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
                        h("span", { class: "small muted num" }, D.short(r.k)),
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
          sub =
            didFar(w) ||
            (off ? "" : w.total ? (w.done ? `${w.done} of ${w.total} sets` : `${w.total} sets`) : usual(dayType(s)));
        return h(
          "button",
          {
            key: d,
            class: `${d === k ? "cur" : ""}${off ? " rs" : ""}`,
            "aria-current": d === k ? "date" : null,
            "aria-label": `${D.long(d)}, ${s || did ? name : "nothing planned"}${sub ? ", " + sub : ""}${did ? ", done" : ""}`,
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
    render();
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
      drop = (list, r, i) =>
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
              h("button", { class: "btn sm", onclick: Rest.skip }, "Skip"),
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
                  onclick: once(() =>
                    toast("Workout reopened", {
                      undo: act("Reopened the workout", t => t.del("days", k, "workout", "finishedAt")),
                    }),
                  ),
                },
                icon("check"),
                "Finished",
              )
            : trained(k) &&
                h("button", { class: "btn primary", key: "finish", onclick: once(() => finishWorkout(k)) }, "Finish"),
        ),
      ),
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
                  : "Exercise, weight, reps. Or tick the sets below.",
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
                          onclick: () => {
                            ui.again = true;
                            render();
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
