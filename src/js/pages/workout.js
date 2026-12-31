/* ==================================================================
   WORKOUT: quick log, sets, rest timer, coaching, map, plan, history
   ================================================================== */
const Tip = (() => {
  let el = null,
    on = null;
  const hide = () => {
      if (el) {
        el.remove();
        el = null;
      }
    },
    place = () => {
      const r = on.getBoundingClientRect(),
        w = el.offsetWidth,
        ht = el.offsetHeight;
      el.style.left = clamp(r.left + r.width / 2 - w / 2, 8, innerWidth - w - 8) + "px";
      el.style.top = (r.top - ht - 8 > 8 ? r.top - ht - 8 : r.bottom + 8) + "px";
    };
  /* Tab brings what it reaches into view, and that scroll must not take the words away */
  addEventListener("scroll", () => el && (on === document.activeElement ? place() : hide()), true);
  return {
    hide,
    show(at, text) {
      hide();
      el = VDOM.make(h("div", { id: "tip", role: "tooltip" }, text));
      layer().appendChild(el);
      on = at;
      place();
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
            /* the words over the last two bars end with their bar, or they would stick out of the card */
            h(
              "span",
              {
                class: i > rows.length - 3 && rows.length > 4 ? "end" : "",
                style: { bottom: (r.value / top) * 100 + "%" },
              },
              r.text,
            ),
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

/* For a button that takes itself away: redraws, and if the focus went with it, gives it to the first of these that is there.
   Otherwise somebody on the keyboard would start again at the top of the page. */
function handOn(...to) {
  draw();
  const at = document.activeElement;
  if (at && at !== document.body && !at.disabled) return;
  for (const q of to) {
    const el = layer().querySelector(q);
    if (!el || el.disabled) continue;
    el.focus({ preventScroll: true });
    return;
  }
}
const NEXT_SET = [".set.on .set-ok", ".ex.open .set .tick"],
  ADD_EX = "#main [data-add]";
const own = (t, k) => {
  if (!dayRec(k).workout) {
    const w = workoutOn(k);
    t.set("days", k, "workout", { split: w.split || "", items: w.items, runs: [] });
  }
};
const liftText = (ex, s) => (exOf(ex).type === "bodyweight" && !s.w ? `${s.r} reps` : U.lift(s.w, s.r));
/* "80 kg × 5, 5, 4", or each set with its own weight */
const setsText = (ex, sets) => {
  const reps = sets.map(s => s.r).join(", ");
  if (sets.some(s => s.w !== sets[0].w)) return sets.map(s => liftText(ex, s)).join(", ");
  return sets[0].w > 0 ? `${U.weight(sets[0].w)} × ${reps}` : `${reps} reps`;
};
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
    const was = document.activeElement,
      here = !!was && !!was.closest(".set"),
      keys = here && was.matches(":focus-visible");
    say(`Set ${j + 1} done, ${liftText(it.ex, s0)}`);
    const n = workoutOn(k),
      next = n.items[i].sets.every(x => x.done) ? n.items.findIndex(x => x.sets.some(y => !y.done)) : i;
    if (next >= 0) ui.ex = next;
    logged(k, it.ex, [s0], before);
    draw();
    /* The focus goes on to the next set. On the one just ticked, a second Enter would take the tick away again. */
    const set = here && document.querySelector(".set.on .set-ok");
    if (set) set.focus({ preventScroll: !keys });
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
    /* Opens the row. The focus follows, on a phone without calling up the keyboard. */
    change = to => () => {
      ui.row = j;
      handOn(`.set.on .step${to} ${phone() ? ".ib" : "input"}`);
    },
    tk = tick(s.done, `${e.name}, set ${n}, ${liftText(it.ex, s)}`, e2 => {
      /* The second half of a double click lands here, where the button was, and must not take the tick away again */
      if (!(s.done && e2.detail > 1)) tickSet(k, i, j);
    }),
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
          onclick: change(":not(.r)"),
        },
        s.w ? U.weight(s.w) : body ? "Body" : "–",
      ),
      h(
        "button",
        {
          class: "val",
          "aria-label": `Change the reps of set ${n}`,
          onclick: change(".r"),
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
      if (e2.key !== "Enter") return;
      e2.preventDefault();
      const row = e2.currentTarget.closest(".set");
      e2.currentTarget.blur();
      draw();
      const ok = row.querySelector(".set-ok, .tick");
      if (ok) ok.focus({ preventScroll: true });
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
    s.done
      ? tk
      : h(
          "button",
          {
            type: "button",
            class: "btn set-ok",
            "aria-label": `${e.name}, set ${n} done, ${liftText(it.ex, s)}`,
            onclick: () => tickSet(k, i, j),
            /* the focus moves on to the next set, so a key held down would tick them all */
            onkeydown: e2 => {
              if (e2.repeat && e2.key === "Enter") e2.preventDefault();
            },
          },
          icon("check"),
          `Set ${n}`,
        ),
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
            handOn(".ex.open h3");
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
          handOn(".ex.open h3", ADD_EX);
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
        { class: "ex-row shut" },
        h(
          "button",
          {
            class: "nm",
            "aria-expanded": "false",
            onclick: () => {
              ui.ex = i;
              ui.row = null;
              handOn(".ex.open h3");
            },
          },
          h("span", { class: "clip" }, x.name),
        ),
        h(
          "span",
          { class: "ex-m" },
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
        ),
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
      h("h3", { tabindex: -1 }, x.name),
      h(
        "span",
        { class: "best" },
        best ? `Best ${liftText(it.ex, best)}, ${D.dated(best.day).replace(/ /g, "\u00a0")}` : "First time",
      ),
      more,
    ),
    up &&
      (step > 0.01
        ? h(
            "p",
            { class: "coach num" },
            icon("up"),
            h("span", `You hit every rep last time, so this is ${U.weight(step)} up.`),
            h(
              "button",
              {
                class: "link",
                onclick: () => {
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
                  });
                  handOn(...NEXT_SET);
                },
              },
              `Stay at ${U.weight(last.sets[0].w)}`,
            ),
          )
        : lt.w
          ? h(
              "p",
              { class: "coach num" },
              icon("up"),
              h("span", "You hit every rep last time. Ready for a little more?"),
              h(
                "button",
                {
                  class: "link",
                  onclick: () => {
                    act("Raised the weight", t => {
                      own(t, k);
                      it.sets.forEach((s, n) =>
                        t.set("days", k, "workout", "items", i, "sets", n, "w", s.w + U.step()),
                      );
                    });
                    handOn(...NEXT_SET);
                  },
                },
                `Add ${U.weight(U.step())}`,
              ),
            )
          : it.sets[0].r > last.reps &&
            h("p", { class: "coach" }, icon("up"), h("span", "You hit every rep last time, so this is one more rep."))),
    last && h("p", { class: "last-line num" }, `Last time: ${setsText(it.ex, last.sets)}`),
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
            onclick: () => {
              remove("Removed a set", t => {
                own(t, k);
                t.set("days", k, "workout", "items", i, "sets", it.sets.slice(0, -1));
              });
              handOn(".ex-f .link");
            },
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
