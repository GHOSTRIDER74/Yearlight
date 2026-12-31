/* ==================================================================
   RITUALS: the Sunday review and the evening close-out
   ================================================================== */
/* One week in numbers, up to a given day of it */
const weekStats = memo((m, last) => {
  const days = D.week(m).filter(k => k <= last),
    of = f => days.map(f).filter(x => x !== null && x !== undefined),
    sc = of(scoreOn),
    moods = of(k => (entry(k) || {}).mood),
    hb = days.map(k => dayParts(k).h);
  let best = null;
  for (const k of days) {
    const n = scoreOn(k);
    if (n !== null && n > 0 && (!best || n > best.n)) best = { k, n };
  }
  return {
    days: days.length,
    score: sc.length ? sum(sc) / sc.length : null,
    done: sum(days, k => doneOf(k)[0]),
    blocks: sum(days, k => doneOf(k)[1]),
    hDone: sum(hb, x => x[0]),
    hAll: sum(hb, x => x[1]),
    workouts: days.filter(trained).length,
    km: sum(days, k => workoutOn(k).km),
    kg: sum(days, k => (dayRec(k).workout ? workoutOn(k).kg : 0)),
    focus: sum(days, focusOn),
    water: days.filter(waterMet).length,
    mood: moods.length ? sum(moods) / moods.length : null,
    best,
    any: days.some(k => dayRec(k).water || dayRec(k).habits || trained(k) || focusOn(k) || entry(k) || doneOf(k)[0]),
  };
});
/* [label, this week, the week before, change in words, -1 | 0 | 1] */
function reviewRows(a, b) {
  const rows = [],
    pc = (x, y) => (y ? Math.round((x / y) * 100) : null),
    r1 = x => (x === null ? null : Math.round(x * 10) / 10),
    r0 = x => (x === null ? null : Math.round(x)),
    int = String,
    pct = x => `${x}%`;
  const row = (label, x, y, show, diff, least = 1e-6) => {
    if (!x && !y) return;
    const d = x === null || y === null ? null : x - y,
      same = d !== null && Math.abs(d) < least;
    rows.push([
      label,
      x === null ? "–" : show(x),
      y === null ? "–" : show(y),
      d === null ? null : same ? "same" : `${d > 0 ? "up" : "down"} ${(diff || show)(Math.abs(d))}`,
      d === null || same ? 0 : Math.sign(d),
    ]);
  };
  row("Day score", r0(a.score), r0(b.score), int);
  row("Blocks done", pc(a.done, a.blocks), pc(b.done, b.blocks), pct, int);
  row("Habits kept", pc(a.hDone, a.hAll), pc(b.hDone, b.hAll), pct, int);
  row("Workouts", a.workouts, b.workouts, int);
  row("Weight lifted", a.kg, b.kg, U.total, null, 0.5);
  row("Distance run", a.km, b.km, U.dist, null, 0.005);
  row("Focus", r0(a.focus), r0(b.focus), D.len);
  row("Water goal met", a.water, b.water, x => plural(x, "day"));
  row("Mood", r1(a.mood), r1(b.mood), x => x.toFixed(1), null, 0.05);
  return rows;
}
/* done: only what was done, without "0 of 3 blocks" */
const dayWords = (k, done) => {
  const [d, n] = doneOf(k),
    p = dayParts(k),
    sp = splitOn(k);
  return [
    n && (d || !done) && `${d} of ${plural(n, "block")}`,
    trained(k) && (!isRest(sp) ? dayType(sp).low : workName(k) !== dayType(sp).name ? workName(k) : "a workout"),
    p.h[1] && (p.h[0] || !done) && `${p.h[0]} of ${plural(p.h[1], "habit")}`,
    waterMet(k) && "the water goal",
    focusOn(k) >= 1 && `${D.len(focusOn(k))} of focus`,
  ].filter(Boolean);
};
function reviewBody(m) {
  const end = D.add(m, 6),
    today = D.today(),
    last = end < today ? end : today,
    over = end <= today,
    a = weekStats(m, last),
    pm = D.add(m, -7),
    b = weekStats(pm, D.add(pm, a.days - 1)),
    rows = reviewRows(a, b),
    had = b.any,
    before = dayRec(D.add(m, -1)).change;
  if (!a.any)
    return h(
      "p",
      { class: "muted", style: "padding:6px 0 4px;text-wrap:pretty" },
      over
        ? "Nothing was logged this week, so there is nothing to look back on."
        : "Tick a block or a habit and the numbers for this week collect here.",
    );
  return h(
    "div",
    { class: "rv" },
    h(
      "table",
      { class: "num" },
      h("caption", { class: "sr" }, "This week against the week before"),
      h(
        "thead",
        h(
          "tr",
          h("td", ""),
          h("th", { scope: "col" }, weekOff(m) === 0 ? "This week" : "That week"),
          had && h("th", { scope: "col" }, "Week before"),
          had && h("th", { scope: "col" }, "Change"),
        ),
      ),
      h(
        "tbody",
        rows.map(([label, x, y, d, s]) =>
          h(
            "tr",
            { key: label },
            h("th", { scope: "row" }, label),
            h("td", h("b", x)),
            had && h("td", { class: "muted" }, y),
            had && h("td", { class: "chg" }, s ? icon(s > 0 ? "up" : "down") : null, d || "–"),
          ),
        ),
      ),
    ),
    h(
      "div",
      { class: "stack", style: "gap:18px" },
      a.best &&
        h(
          "div",
          h("h3", "Best day"),
          h(
            "p",
            h(
              "button",
              {
                class: "link",
                onclick: () => {
                  for (const s of Sheets.slice()) s.close();
                  go("today", a.best.k);
                },
              },
              D.long(a.best.k),
            ),
            h("span", { class: "num" }, ` with a score of ${a.best.n}`),
          ),
          dayWords(a.best.k).length > 0 &&
            h("p", { class: "muted num", style: "text-wrap:pretty" }, cap(listText(dayWords(a.best.k))) + "."),
        ),
      over && before && h("div", h("h3", "What you wanted to change"), h("p", before)),
      over
        ? h(
            "label",
            { class: "lab" },
            h("h3", "One thing to change next week"),
            h("textarea", {
              class: "field",
              rows: 2,
              maxlength: 1000,
              value: dayRec(end).change || "",
              placeholder: "Phone out of the bedroom",
              oninput: e => {
                const v = e.currentTarget.value;
                act(
                  "Review",
                  t => (v.trim() ? t.set("days", end, "change", v) : t.del("days", end, "change")),
                  typing1("chg" + end),
                );
              },
            }),
          )
        : h(
            "p",
            { class: "muted small", style: "text-wrap:pretty" },
            `So far, against the same ${a.days === 1 ? "day" : `${a.days} days`} of last week. On Sunday this becomes your review.`,
          ),
    ),
  );
}
function openReview(m = D.monday(D.today())) {
  if (D.add(m, 6) > D.today() && !weekStats(m, D.today()).any) m = D.add(m, -7);
  const end = D.add(m, 6),
    done = me => {
      if (end <= D.today()) act("Week reviewed", t => t.set("days", end, "reviewed", true), { undo: false });
      me.close();
    };
  sheet(
    () => (weekOff(m) === 0 ? "Your week" : datesText(m, end)),
    me =>
      h(
        "div",
        { class: "stack", style: "gap:18px" },
        reviewBody(m),
        h(
          "div",
          { class: "row" },
          h("span", { class: "sp" }),
          h("button", { class: "btn primary", onclick: () => done(me) }, "Done"),
        ),
      ),
    { wide: true },
  );
}
/* The week waiting for a look: on Sunday evening this one, on Monday the one before */
const reviewDue = () => {
  const k = D.today(),
    m = D.monday(k),
    w = D.dow(k) === 7 && Clock.min() >= 1020 ? m : D.dow(k) === 1 ? D.add(m, -7) : null;
  return w && !dayRec(D.add(w, 6)).reviewed && weekStats(w, D.add(w, 6)).any ? w : null;
};

/* ---- closing the day ---- */
const eveningAt = () => clamp(S().settings.bed - 180, 1080, 1260);
/* Tonight, or last night when it is past midnight and still not morning */
const nightOf = () => (Clock.min() < 240 ? D.add(D.today(), -1) : D.today());
const closeDue = () => {
  const k = nightOf(),
    r = dayRec(k);
  return !r.closed &&
    !r.quiet &&
    (k < D.today() || Clock.min() >= eveningAt()) &&
    (blocksOn(k).length > 0 || r.water || r.habits || trained(k) || focusOn(k) > 0)
    ? k
    : null;
};
let closing = null; /* what is typed and picked, kept if the sheet is closed by accident */
function closeDay(k = nightOf()) {
  const to = D.add(k, 1),
    /* asked each time, because the sheet may stay open over midnight */
    word = () => (to === D.today() ? "today" : "tomorrow");
  if (!closing || closing.k !== k) closing = { k, text: "", pick: {} };
  const now = closing;
  const open = () => blocksOn(k).filter(b => !b.done && !b.sent),
    stay = b => !leftovers(k).some(x => x.id === b.id),
    pick = b => now.pick[b.id] || "next",
    going = p => open().filter(b => !stay(b) && pick(b) === p);
  const ctx = land => ({
    ...parseCtx(to),
    busy: x => (x === to ? blocksOn(x).concat(land.filter(y => !y.later)) : blocksOn(x)),
  });
  const finish = e => {
    e.preventDefault();
    let moved = 0,
      added = 0,
      kept = 0;
    const x = act(`Closed ${onDay(k)}`, t => {
      const next = going("next"),
        later = going("later");
      let n = Date.now() + 900;
      const list = carryIn(t, next, to);
      moved = list.filter(x => !x.later).length;
      kept = later.length + list.length - moved;
      for (const b of later) {
        const id = uid();
        t.set("later", id, { id, title: b.title, len: b.end - b.start, order: n++ });
        putBlock(t, b.id, { sent: true });
      }
      const items = now.text.trim() ? Parser.parse(now.text, parseCtx(to)) : [];
      added = items.length;
      putParsed(t, items);
      t.set("days", k, "closed", true);
    });
    s.close();
    closing = null;
    toast(
      [
        `${k === D.today() ? "Day" : D.DAY[D.dow(k) - 1]} closed`,
        moved && `${plural(moved, "block")} moved to ${word()}`,
        kept && `${kept} kept in Later`,
        added && `${added} added for ${word()}`,
      ]
        .filter(Boolean)
        .join(". "),
      { undo: x, ms: 9000 },
    );
  };
  const s = sheet(
    () => (k === D.today() ? "Close the day" : `Close ${D.DAY[D.dow(k) - 1]}`),
    me => {
      const did = blocksOn(k).filter(x => x.done),
        n = scoreOn(k),
        rest = open(),
        land = landing(going("next"), to),
        j = entry(k) || {},
        items = now.text.trim() ? Parser.parse(now.text, ctx(land)) : [],
        plan = blocksOn(to),
        sp = splitOn(to),
        there = plan.map(x => `${x.title} ${D.time(x.start)}`).concat(!isRest(sp) ? [dayType(sp).low] : []);
      const fate = x => {
        const l = land.find(y => y.b.id === x.id);
        return stay(x)
          ? `Comes back ${word()} by itself`
          : l
            ? l.later
              ? `No free time ${word()}, so it goes to Later`
              : `${cap(word())} at ${D.time(l.start)}`
            : pick(x) === "later"
              ? "Waits in Later until you give it a time"
              : `Stays where it is, not done`;
      };
      return h(
        "form",
        { class: "stack close", onsubmit: finish },
        h(
          "section",
          h(
            "div",
            { class: "row" },
            h("h3", "What got done"),
            h("span", { class: "sp" }),
            n !== null && h("span", { class: "muted num" }, "Day score ", h("b", String(n))),
          ),
          h(
            "p",
            { class: "num", style: "text-wrap:pretty" },
            dayWords(k).length ? cap(listText(dayWords(k))) + "." : "Nothing was ticked today.",
          ),
          did.length > 0 &&
            h(
              "ul",
              { class: "chips" },
              did.map(x => h("li", { class: "chip", key: x.id }, icon("check"), h("span", { class: "clip" }, x.title))),
            ),
        ),
        rest.length > 0 &&
          h(
            "section",
            h("h3", "What didn't"),
            h(
              "ul",
              { class: "stack", style: "gap:6px" },
              rest.map(x =>
                h(
                  "li",
                  { class: "tile cl", key: x.id },
                  tick(false, `${x.title}, I did this`, () => tickBlock(x.id)),
                  h(
                    "div",
                    { style: "flex:1;min-width:0" },
                    h("b", { class: "clip" }, x.title),
                    h("p", { class: "muted small num" }, fate(x)),
                  ),
                  !stay(x) &&
                    seg(
                      `What to do with ${x.title}`,
                      pick(x),
                      [
                        ["next", cap(word())],
                        ["later", "Later"],
                        ["stay", "Leave"],
                      ],
                      v => {
                        now.pick[x.id] = v;
                        me.draw();
                      },
                    ),
                ),
              ),
            ),
          ),
        h(
          "section",
          h(
            "label",
            { class: "lab" },
            h("h3", `Plan ${word()} in one sentence`),
            h("input", {
              class: "field",
              value: now.text,
              maxlength: 600,
              autocomplete: "off",
              placeholder: "Gym at 7, deep work 9 to 12",
              oninput: e => {
                now.text = e.currentTarget.value;
                me.draw();
              },
            }),
          ),
          items.length > 0 && parsedChips(items),
          there.length > 0 &&
            h("p", { class: "muted small num", style: "text-wrap:pretty" }, `Already there: ${listText(there)}.`),
        ),
        h(
          "section",
          h(
            "label",
            { class: "lab" },
            h("h3", "One line for the journal"),
            h("input", {
              class: "field",
              value: j.highlight || "",
              maxlength: 1000,
              autocomplete: "off",
              placeholder: "The one thing worth keeping from this day",
              oninput: e => setEntry(k, "highlight", e.currentTarget.value, typing1("jh" + k)),
            }),
          ),
          picker("Mood", MOODS, face, j.mood, v => setEntry(k, "mood", v)),
        ),
        h(
          "div",
          { class: "row" },
          h("span", { class: "sp" }),
          h(
            "button",
            { class: "btn primary", type: "submit" },
            k === D.today() ? "Close the day" : `Close ${D.DAY[D.dow(k) - 1]}`,
          ),
        ),
      );
    },
    { wide: true },
  );
}
/* One quiet line on Today when it is time for either */
function ritual() {
  const k = closeDue(),
    m = reviewDue(),
    y = k ? null : NewYear.due(); /* the last day of the old year comes first */
  if (y)
    return h(
      "div",
      { class: "notice glass", key: "ritual" },
      h("span", { style: "flex:1;min-width:150px" }, `${y} is ready to look back on.`),
      h("button", { class: "btn sm", onclick: () => NewYear.open(y) }, `Look back at ${y}`),
      h("button", { class: "btn sm quiet", onclick: () => NewYear.seen(y) }, "Not now"),
    );
  if (!k && !m) return null;
  const [d, n] = k ? doneOf(k) : [0, 0],
    tonight = k === D.today();
  const text = !k
    ? weekOff(m)
      ? "Last week is ready to look back on."
      : "Your week is ready to look back on."
    : tonight
      ? !n
        ? "The day is nearly over."
        : d === n
          ? n === 1
            ? "Your one block is done."
            : `${allOf(n)} blocks done.`
          : `${d} of ${plural(n, "block")} done.`
      : `${D.DAY[D.dow(k) - 1]} is still open.`;
  return h(
    "div",
    { class: "notice glass", key: "ritual" },
    h("span", { style: "flex:1;min-width:150px" }, text),
    k &&
      h(
        "button",
        { class: "btn sm", onclick: () => closeDay(k) },
        tonight ? "Close the day" : `Close ${D.DAY[D.dow(k) - 1]}`,
      ),
    m && h("button", { class: "btn sm", onclick: () => openReview(m) }, "Review the week"),
    h(
      "button",
      {
        class: "btn sm quiet",
        onclick: () =>
          act(
            "Not now",
            t => {
              if (k) t.set("days", k, "quiet", true);
              else t.set("days", D.add(m, 6), "reviewed", true);
            },
            { undo: false },
          ),
      },
      "Not now",
    ),
  );
}

Pages.week = {
  enter() {
    ui.wdrag = null;
  },
  view() {
    const m = D.monday(ui.day),
      days = D.week(m),
      off = weekOff(m),
      all = sum(days, k => doneOf(k)[1]),
      d = sum(days, k => doneOf(k)[0]),
      wish = dayRec(D.add(m, -1)).change,
      past = days[6] < D.today(),
      tps = Object.keys(S().templates).length;
    return [
      h(
        "div",
        { class: "head", key: "head" },
        h(
          "div",
          h(
            "div",
            { class: "over num" },
            Math.abs(off) <= 1 ? datesText(m, days[6]) : off > 0 ? `In ${off} weeks` : `${-off} weeks ago`,
          ),
          h("h1", { class: "title", tabindex: -1 }, weekName(m)),
        ),
        all > 0 && h("span", { class: "aside num" }, `${d} of ${plural(all, "block")} done`),
        h(
          "div",
          { class: "right" },
          off !== 0 && h("button", { class: "btn sm", key: "back", onclick: () => go("week") }, "This week"),
          ib("left", "The week before", () => go("week", D.add(m, -7)), "solid"),
          ib("right", "The week after", () => go("week", D.add(m, 7)), "solid"),
          h("button", { class: "btn sm", onclick: () => templateSheet(m) }, icon("copy"), "Templates"),
          !past &&
            h("button", { class: "btn sm primary", onclick: () => newBlock(off === 0 ? D.today() : m) }, "New block"),
        ),
      ),
      !all &&
        !past &&
        h(
          "div",
          { class: "notice glass", key: "none" },
          h(
            "span",
            { style: "flex:1;min-width:220px;text-wrap:pretty" },
            tps
              ? "Nothing planned yet. Use a template, or press + under a day."
              : "Nothing planned yet. Press + under a day to add a block. Once a week works for you, save it as a template.",
          ),
          tps > 0 && h("button", { class: "btn sm", onclick: () => templateSheet(m) }, "Use a template"),
        ),
      wish &&
        !past &&
        h("p", { class: "wish on-sky", key: "wish" }, h("span", "What you want to change: "), h("b", wish)),
      h(
        "p",
        { class: "sr", id: "wk-help", key: "help" },
        "Left and right arrows move a block to another day, up and down change its time by 15 minutes. Space ticks it, Enter edits it, Delete removes it.",
      ),
      h("div", { class: "wk-grid", key: "grid" }, days.map(weekCol)),
      m <= D.today() &&
        h(
          "section",
          { class: "card glass", key: "review", "aria-label": "The week in numbers" },
          h(
            "div",
            { class: "card-h" },
            h("h2", off === 0 ? (D.dow(D.today()) === 7 ? "Sunday review" : "This week so far") : "How that week went"),
          ),
          reviewBody(m),
        ),
    ];
  },
};
