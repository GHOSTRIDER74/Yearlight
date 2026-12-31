/* ==================================================================
   HABITS: quick add, today's ticks, a 12-month map per habit
   ================================================================== */
let habitDraft = "",
  habitEl = null,
  typed = 0;
addEventListener("focusin", () => {
  typed++;
}); /* typing in one field, once, is one undo step */
const typing1 = name => ({ merge: name + typed });

const ART = {
  habits: () =>
    h(
      "svg",
      { class: "art", viewBox: "0 0 150 84", fill: "none", "aria-hidden": "true" },
      Array.from({ length: 21 }, (_, i) => {
        const x = 15 + (i % 7) * 20,
          y = 14 + Math.floor(i / 7) * 28,
          on = i < 11;
        return [
          h("circle", {
            cx: x,
            cy: y,
            r: 7,
            stroke: on ? "none" : "currentColor",
            "stroke-width": 1.6,
            fill: "none",
            style: on ? "fill:var(--mint)" : null,
            "fill-opacity": on ? 0.35 + i * 0.06 : null,
          }),
          on &&
            h("path", {
              d: `M${x - 3} ${y + 0.3}l2.100 2.100 4-4.400`,
              style: "stroke:var(--mint-ink)",
              "stroke-width": 1.8,
              "stroke-linecap": "round",
              "stroke-linejoin": "round",
            }),
        ];
      }),
    ),
  goals: () =>
    h(
      "svg",
      {
        class: "art",
        viewBox: "0 0 150 84",
        fill: "none",
        stroke: "currentColor",
        "stroke-width": 1.7,
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "aria-hidden": "true",
      },
      h("path", { d: "M6 76L52 26l17 20 15-17 60 47z" }),
      h("path", { d: "M52 26V6l19 7-19 7", style: "stroke:var(--mint)" }),
      h("path", { d: "M41 38l8 6 6-5 7 6", "stroke-opacity": 0.55 }),
      h("path", { d: "M14 76c22-3 20-14 33-19s8-12 4-20", "stroke-dasharray": "1 5", style: "stroke:var(--mint)" }),
    ),
};

/* One rounded square per day, a column per week. Memoised: it only changes with the data. */
const HEAT = 15,
  HEAT_TOP = 18;
const heatWord = (hb, k) => {
  const r = ruleOn(hb, k),
    n = habitN(hb, k);
  return habitDone(hb, k)
    ? r.target > 1
      ? `Done, ${amount(hb.unit, n)}`
      : "Done"
    : habitSkipped(hb, k)
      ? "Skipped"
      : n > 0
        ? `${U.trim(n, 2)} of ${amount(hb.unit, r.target)}`
        : k < habitBorn(hb.id)
          ? "Before you started"
          : r.type === "days" && !r.days.includes(D.dow(k))
            ? "Not scheduled"
            : k === D.today()
              ? "Not done yet"
              : r.type === "weekly"
                ? "Not done"
                : "Missed";
};
const heat = memo((id, today) => {
  const hb = S().habits[id],
    born = habitBorn(id),
    from = D.monday(D.add(today, -364)),
    out = [];
  let shown = -1,
    hits = 0;
  D.range(from, today).forEach((k, i) => {
    const col = Math.floor(i / 7),
      x = col * HEAT,
      y = HEAT_TOP + (i % 7) * HEAT,
      r = ruleOn(hb, k),
      n = habitN(hb, k),
      done = habitDone(hb, k),
      m = D.parts(k)[1];
    if (i % 7 === 0 && m !== shown && (D.dayNum(k) <= 7 || !i)) {
      if (i || D.dayNum(k) <= 14)
        out.push(
          h("text", col > 51 ? { x: x + 12, y: 10, style: "text-anchor:end" } : { x, y: 10 }, D.MON[m - 1].slice(0, 3)),
        );
      shown = m;
    }
    if (done) hits++;
    const c = done
      ? "h4"
      : habitSkipped(hb, k)
        ? "hs"
        : n > 0
          ? "h" + (1 + Math.min(2, Math.floor((n / r.target) * 3)))
          : k < born || (r.type === "days" && !r.days.includes(D.dow(k)))
            ? "hx"
            : "h0";
    out.push(h("rect", { x, y, width: 12, height: 12, rx: 3.4, class: c + (k === today ? " now" : ""), "data-k": k }));
  });
  const at = e => e.target.getAttribute && e.target.getAttribute("data-k"),
    tip = el =>
      Tip.show(el, `${D.long(el.getAttribute("data-k"))}\n${heatWord(S().habits[id], el.getAttribute("data-k"))}`);
  const mark = (box, k) => {
    const old = box.querySelector(".cur"),
      el = box.querySelector(`[data-k="${k}"]`);
    if (old) old.classList.remove("cur");
    if (!el) return;
    el.classList.add("cur");
    box.dataset.at = k;
    tip(el);
  };
  const keys = e => {
    const box = e.currentTarget,
      k = box.dataset.at || D.today(),
      step = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 }[e.key];
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      Tip.hide();
      habitDay(id, k);
    } else if (step) {
      e.preventDefault();
      const to = D.add(k, step),
        last = D.today();
      if (to < from) return;
      const d = to > last ? last : to;
      mark(box, d);
      say(`${D.long(d)}, ${heatWord(S().habits[id], d)}`);
    }
  };
  return h(
    "svg",
    {
      class: "heat",
      viewBox: `0 0 ${53 * HEAT - 3} ${HEAT_TOP + 7 * HEAT - 3}`,
      tabindex: 0,
      role: "group",
      "aria-roledescription": "calendar",
      "aria-label": `${hb.name}, last 12 months: done on ${plural(hits, "day")}. Arrow keys move through the days, Enter changes one.`,
      onkeydown: keys,
      onfocus: e => {
        if (e.currentTarget.matches(":focus-visible")) mark(e.currentTarget, D.today());
      },
      onblur: e => {
        const c = e.currentTarget.querySelector(".cur");
        if (c) c.classList.remove("cur");
        Tip.hide();
      },
      onmouseover: e => {
        if (at(e)) tip(e.target);
        else Tip.hide();
      },
      onmouseleave: () => Tip.hide(),
      onclick: e => {
        const k = at(e);
        if (k) {
          Tip.hide();
          habitDay(id, k);
        }
      },
    },
    out,
  );
});

/* Change any past day */
function habitDay(id, day) {
  let k = day;
  sheet(
    () => S().habits[id].name,
    me => {
      const hb = S().habits[id],
        r = ruleOn(hb, k),
        n = habitN(hb, k),
        state = habitDone(hb, k) ? "done" : habitSkipped(hb, k) ? "skip" : "none",
        many = r.target > 1,
        set = v => {
          if (v === "done") setHabit(hb, k, r.target, `${hb.name}, ${D.short(k)}: done`);
          else if (v === "skip") skipHabit(hb, k, true);
          else act(`${hb.name}, ${D.short(k)}: not done`, t => t.del("days", k, "habits", hb.id));
        };
      return h(
        "div",
        { class: "stack", style: "gap:16px" },
        h(
          "label",
          { class: "lab" },
          "Day",
          h("input", {
            class: "field",
            type: "date",
            value: k,
            max: D.today(),
            "data-focus": true,
            onchange: e => {
              const v = e.currentTarget.value;
              if (D.valid(v) && v <= D.today()) {
                k = v;
                me.draw();
              }
            },
          }),
        ),
        many &&
          h(
            "label",
            { class: "lab" },
            `How many${hb.unit ? " " + hb.unit : ""}, out of ${U.trim(r.target, 2)}`,
            h("input", {
              class: "field num",
              key: k,
              type: "number",
              inputmode: "decimal",
              min: 0,
              step: "any",
              value: U.trim(n, 2),
              onchange: e => setHabit(hb, k, clamp(parseFloat(e.currentTarget.value) || 0, 0, 1e5)),
            }),
          ),
        h(
          "div",
          { class: "row wrap" },
          seg(
            "This day",
            state,
            [
              ["done", "Done"],
              ["skip", "Skipped"],
              ["none", "Not done"],
            ],
            set,
          ),
          h("span", { class: "sp" }),
          h("button", { class: "btn primary", onclick: () => me.close() }, "Close"),
        ),
        h("p", { class: "muted small" }, "A skipped day keeps your streak."),
      );
    },
  );
}

function habitSheet(id, seed) {
  const hb = id && S().habits[id],
    r = hb ? ruleOn(hb, D.today()) : { type: "daily", days: [], n: 3, target: 1, ...seed },
    unit = hb ? hb.unit : (seed && seed.unit) || "";
  const f = {
    name: hb ? hb.name : (seed && seed.name) || "",
    unit,
    many: r.target > 1,
    target: r.target > 1 ? r.target : 10,
    type: r.type,
    days: r.days.length ? r.days.slice() : [1, 2, 3, 4, 5],
    n: r.n,
  };
  let err = "";
  const save = e => {
    e.preventDefault();
    err = !f.name.trim()
      ? "Give the habit a name."
      : f.type === "days" && !f.days.length
        ? "Pick at least one day."
        : f.many && !(f.target > 0)
          ? "Say how much counts as done."
          : "";
    if (err) {
      s.draw();
      return;
    }
    putHabit(id, {
      name: f.name.trim(),
      unit: f.many ? f.unit.trim() : "",
      type: f.type,
      days: f.type === "days" ? f.days : [],
      n: f.n,
      target: f.many ? f.target : 1,
    });
    s.close();
  };
  const s = sheet(hb ? "Edit habit" : "New habit", me =>
    h(
      "form",
      { class: "stack", style: "gap:16px", onsubmit: save },
      h(
        "label",
        { class: "lab" },
        "Name",
        h("input", {
          class: "field",
          value: f.name,
          maxlength: 120,
          autocomplete: "off",
          placeholder: "Read",
          "data-focus": true,
          oninput: e => {
            f.name = e.currentTarget.value;
          },
        }),
      ),
      h(
        "div",
        { class: "lab" },
        "How do you track it?",
        h(
          "div",
          seg(
            "How do you track it?",
            f.many,
            [
              [false, "Tick it once"],
              [true, "Count up"],
            ],
            v => {
              f.many = v;
              me.draw();
            },
          ),
        ),
      ),
      f.many &&
        h(
          "div",
          { class: "grid2" },
          h(
            "label",
            { class: "lab" },
            "Done at",
            h("input", {
              class: "field num",
              type: "number",
              inputmode: "decimal",
              min: 0,
              step: "any",
              value: U.trim(f.target, 2),
              oninput: e => {
                f.target = clamp(parseFloat(e.currentTarget.value) || 0, 0, 1e5);
              },
            }),
          ),
          h(
            "label",
            { class: "lab" },
            "Of what",
            h("input", {
              class: "field",
              value: f.unit,
              maxlength: 40,
              placeholder: "pages",
              oninput: e => {
                f.unit = e.currentTarget.value;
              },
            }),
          ),
        ),
      h(
        "div",
        { class: "lab" },
        "When?",
        h(
          "div",
          seg(
            "When?",
            f.type,
            [
              ["daily", "Every day"],
              ["days", "Chosen days"],
              ["weekly", "Times a week"],
            ],
            v => {
              f.type = v;
              me.draw();
            },
          ),
        ),
      ),
      f.type === "days" &&
        days7(f.days, d => {
          f.days = f.days.includes(d) ? f.days.filter(x => x !== d) : f.days.concat(d).sort();
          me.draw();
        }),
      f.type === "weekly" &&
        h(
          "div",
          { class: "days7", role: "group", "aria-label": "Times a week" },
          [1, 2, 3, 4, 5, 6, 7].map(n =>
            h(
              "button",
              {
                type: "button",
                "aria-pressed": String(n === f.n),
                "aria-label": plural(n, "time") + " a week",
                onclick: () => {
                  f.n = n;
                  me.draw();
                },
              },
              String(n),
            ),
          ),
        ),
      hb && h("p", { class: "muted small" }, "A new schedule starts today. Earlier days keep the old one."),
      err && h("p", { class: "err", role: "alert" }, err),
      h(
        "div",
        { class: "row" },
        h("span", { class: "sp" }),
        h("button", { class: "btn primary", type: "submit" }, hb ? "Save" : "Add habit"),
      ),
    ),
  );
}
function putHabit(id, x) {
  const today = D.today(),
    rule = {
      from: today,
      type: x.type,
      days: x.type === "days" ? x.days.slice().sort() : [],
      n: x.n,
      target: x.target,
    },
    hb = id && S().habits[id];
  if (!hb) {
    const nid = uid(),
      a = act(`Added ${x.name}`, t =>
        t.set("habits", nid, { id: nid, name: x.name, unit: x.unit, order: Date.now(), created: today, rules: [rule] }),
      );
    toast(`Added ${x.name}`, { undo: a });
    return;
  }
  const r = ruleOn(hb, today),
    same =
      r.type === rule.type &&
      r.target === rule.target &&
      (r.type !== "weekly" || r.n === rule.n) &&
      r.days.join() === rule.days.join();
  act(`Changed ${x.name}`, t => {
    t.set("habits", id, "name", x.name);
    t.set("habits", id, "unit", x.unit);
    if (!same) {
      const born = habitBorn(id),
        old = hb.rules.filter(q => q.from < today);
      if (!old.length && born < today) old.push({ ...r, from: born });
      t.set("habits", id, "rules", old.concat(rule));
    }
  }); /* days filled in before today keep the old rule */
}
const dropHabit = hb =>
  remove(`Deleted ${hb.name}`, t => {
    for (const k of Object.keys(S().days)) if ((S().days[k].habits || {})[hb.id]) t.del("days", k, "habits", hb.id);
    t.del("habits", hb.id);
  });

function habitCard(hb) {
  const k = D.today(),
    r = ruleOn(hb, k),
    n = habitN(hb, k),
    done = habitDone(hb, k),
    skip = habitSkipped(hb, k),
    many = r.target > 1,
    st = habitStats(hb.id, k),
    wk = r.type === "weekly" && habitWeek(hb, k),
    off = r.type === "days" && !r.days.includes(D.dow(k)) && !done;
  const more = e =>
    menu(e.currentTarget, [
      { label: "Edit", icon: "edit", run: () => habitSheet(hb.id) },
      !done && { label: skip ? "Do not skip today" : "Skip today", icon: "skip", run: () => skipHabit(hb, k, !skip) },
      { label: "Change another day", icon: "week", run: () => habitDay(hb.id, D.add(k, -1)) },
      {
        label: "Archive",
        icon: "tray",
        run: () =>
          toast(`${hb.name} is archived. Its history is kept.`, {
            undo: act(`Archived ${hb.name}`, t => {
              t.set("habits", hb.id, "archived", true);
              t.set("habits", hb.id, "ended", k);
            }),
          }),
      },
      { label: "Delete", icon: "trash", danger: true, run: () => dropHabit(hb) },
    ]);
  const note = skip
      ? "Skipped today, your streak is safe"
      : wk
        ? `${wk.done} of ${wk.n} this week`
        : off
          ? `${onText(r)}, not today`
          : onText(r),
    stat = (label, big, small, tip) =>
      h("div", { title: tip || null }, h("dt", label), h("dd", h("b", big), small && h("small", " " + small)));
  return h(
    "section",
    { class: "card glass hb", key: hb.id, "aria-label": hb.name },
    h(
      "div",
      { class: "hb-l" },
      h(
        "div",
        { class: "row", style: "gap:13px" },
        tick(done, `${hb.name} today`, () => flipHabit(hb, k), { skip }),
        h(
          "div",
          { style: "min-width:0" },
          h("h2", { class: "clip", title: hb.name }, hb.name),
          h("p", { class: "muted small num" }, note),
          st.since &&
            h("p", { class: "muted small num" }, `Counted from ${D.short(st.since)}, when the schedule changed`),
        ),
      ),
      many &&
        h(
          "div",
          { class: "hb-n num" },
          h(
            "div",
            { class: "step" },
            ib("minus", `One less for ${hb.name}`, () => bumpHabit(hb, k, -1)),
            h("input", {
              inputmode: "decimal",
              "aria-label": `${hb.name}, how many today`,
              value: U.trim(n, 2),
              onfocus: e => e.currentTarget.select(),
              onkeydown: e => {
                if (e.key === "Enter") e.currentTarget.blur();
              },
              onchange: e => {
                const el = e.currentTarget,
                  v = readNum(el.value);
                if (v >= 0) setHabit(hb, k, clamp(v, 0, 1e5));
                el.value = U.trim(habitN(hb, k), 2);
              },
            }),
            ib("plus", `One more for ${hb.name}`, () => bumpHabit(hb, k, 1)),
          ),
          h("span", { class: "muted" }, `of ${amount(hb.unit, r.target)}`),
        ),
      many && bar(n / r.target, `${hb.name}, progress today`),
    ),
    h(
      "div",
      {
        class: "hb-m",
        ref: el => {
          el.scrollLeft = el.scrollWidth;
        },
      },
      heat(hb.id, k),
    ),
    h(
      "dl",
      { class: "hb-r num" },
      stat("Streak", String(st.cur), st.cur === 1 ? st.unit : st.unit + "s"),
      stat("Best", String(st.best), st.best === 1 ? st.unit : st.unit + "s"),
      stat(
        "Kept",
        st.rate === null ? "–" : Math.round(st.rate * 100) + "%",
        "",
        st.chances ? `${st.hits} of ${plural(st.chances, "scheduled " + st.unit)}` : "Nothing to count yet",
      ),
    ),
    ib("more", `More for ${hb.name}`, more, "hb-x", { "aria-haspopup": "menu", "aria-expanded": "false" }),
  );
}
Pages.habits = {
  view() {
    const k = D.today(),
      all = habitList(),
      due = all.filter(x => habitDue(x, k)),
      d = due.filter(x => habitDone(x, k)).length,
      gone = Object.values(S().habits).filter(x => x.archived),
      p = habitDraft.trim() ? habitFrom(habitDraft) : null;
    const add = e => {
      e.preventDefault();
      const x = habitDraft.trim() ? habitFrom(habitDraft) : null;
      if (!x || !x.name) {
        habitSheet(null);
        return;
      }
      putHabit(null, x);
      habitDraft = "";
      habitEl.value = "";
      render();
    };
    return [
      h(
        "div",
        { class: "head", key: "head" },
        h("h1", { class: "title", tabindex: -1 }, "Habits"),
        due.length > 0 && h("span", { class: "aside num" }, `${d} of ${due.length} done today`),
      ),
      sameTimeLine("habits"),
      h(
        "section",
        { class: "glass addbar", key: "add", "aria-label": "New habit" },
        h(
          "form",
          { class: "quick", onsubmit: add },
          h("input", {
            class: "field",
            "aria-label": "Add a habit",
            "aria-describedby": "hhint",
            placeholder: "Add a habit, like: read 20 pages",
            autocomplete: "off",
            enterkeyhint: "done",
            maxlength: 160,
            value: habitDraft,
            ref: el => {
              habitEl = el;
            },
            oninput: e => {
              habitDraft = e.currentTarget.value;
              render();
            },
          }),
          h("button", { class: "btn primary" }, "Add habit"),
        ),
        h(
          "p",
          { class: "hint num" + (p ? " ok" : ""), id: "hhint", role: "status" },
          p
            ? [
                h("b", p.name + " "),
                `${p.target > 1 ? amount(p.unit, p.target) + ", " : ""}${onText(p)
                  .toLowerCase()
                  .replace(/\b(mon|tue|wed|thu|fri|sat|sun)\b/g, x => cap(x))}`,
              ]
            : "You can say when, too: gym 3 times a week, stretch on Mon and Thu.",
        ),
      ),
      all.length
        ? h(
            "div",
            { class: "stack", key: "list", style: "gap:var(--gap)" },
            all.map(habitCard),
            h(
              "ul",
              { class: "key", "aria-label": "What the squares mean" },
              [
                ["h4", "Done"],
                ["h2", "Part done"],
                ["hs", "Skipped"],
                ["h0", "Not done"],
                ["hx", "Not scheduled"],
              ].map(([c, t]) =>
                h(
                  "li",
                  h(
                    "svg",
                    { viewBox: "0 0 12 12", "aria-hidden": "true" },
                    h("rect", { x: 0.5, y: 0.5, width: 11, height: 11, rx: 3.2, class: c }),
                  ),
                  t,
                ),
              ),
            ),
          )
        : h(
            "section",
            { class: "card glass", key: "none" },
            h(
              "div",
              { class: "empty" },
              ART.habits(),
              h("h2", "Start with one small habit"),
              h("p", "Pick something easy enough to do on a bad day. Tick it here or on Today, and the year fills in."),
              h(
                "div",
                { class: "row wrap", style: "justify-content:center" },
                ["read 20 pages", "walk every day", "stretch 3 times a week"].map(x =>
                  h("button", { class: "btn", onclick: () => putHabit(null, habitFrom(x)) }, icon("plus"), cap(x)),
                ),
              ),
            ),
          ),
      gone.length > 0 &&
        h(
          "section",
          { class: "card glass", key: "gone" },
          h("div", { class: "card-h" }, h("h2", "Archived")),
          gone.map(x =>
            h(
              "div",
              { class: "row", key: x.id, style: "min-height:42px" },
              h("span", { class: "clip", style: "flex:1" }, x.name),
              h(
                "button",
                {
                  class: "btn sm",
                  onclick: () =>
                    act(`Restored ${x.name}`, t => {
                      t.del("habits", x.id, "archived");
                      t.del("habits", x.id, "ended");
                    }),
                },
                "Restore",
              ),
              ib("trash", `Delete ${x.name}`, () => dropHabit(x), "danger"),
            ),
          ),
        ),
    ];
  },
};
