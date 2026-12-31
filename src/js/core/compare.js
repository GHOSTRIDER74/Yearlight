/* ==================================================================
   COMPARE: one year beside another, bests, and what was logged a year ago
   Only numbers and short texts in here, no drawing. Pure functions over S().

   Two kinds of numbers. A "sum" adds up (workouts, weight, distance, focus). A "mean" is an average over the days that
   have a value (day score, water, mood), and a "share" is kept out of due (habits). Goals are counted by their own year.

   What counts as enough to speak of a change, in both years and between the same dates:
   - DAYS: at least 14 logged days, the same number the Patterns card asks for. An average also needs 14 days of its own.
   - PART: and at least one day in ten, so two busy weeks do not stand for a whole year.
   - MONTH: a month's average needs 3 days, or it is left out of the chart.
   Below that the numbers are shown without a change. */
const Compare = (() => {
  const DAYS = 14,
    PART = 0.1,
    MONTH = 3,
    WEEK1 = "01-07"; /* a first entry up to here still counts as a start on January 1 */
  const text = (x, dp) => x.toLocaleString("en-US", { maximumFractionDigits: dp });
  /* of: the value of a day, or null. conv: to the unit on screen. dp: decimals shown. say: the number in words. */
  const LIST = [
    { id: "score", label: "Day score", kind: "mean", of: k => (hasLog(k) ? scoreOn(k) : null) },
    { id: "workouts", label: "Workouts", kind: "sum", of: k => (trained(k) ? 1 : 0) },
    {
      id: "kg",
      label: "Weight lifted",
      kind: "sum",
      of: k => (trained(k) ? workoutOn(k).kg : 0),
      conv: x => U.fromKg(x),
      say: x => `${text(x, 0)} ${U.w}`,
    },
    {
      id: "km",
      label: "Distance run",
      kind: "sum",
      dp: 1,
      of: k => (trained(k) ? workoutOn(k).km : 0),
      conv: x => U.fromKm(x),
      say: x => `${text(x, 1)} ${U.d}`,
    },
    {
      id: "far",
      label: "Distance, every activity",
      kind: "sum",
      dp: 1,
      of: k => (trained(k) ? workoutOn(k).far : 0),
      conv: x => U.fromKm(x),
      say: x => `${text(x, 1)} ${U.d}`,
    },
    {
      id: "focus",
      label: "Focus",
      kind: "sum",
      dp: 1,
      of: focusOn,
      conv: x => x / 60,
      say: x => `${text(x, 1)} ${x === 1 ? "hour" : "hours"}`,
    },
    {
      id: "habits",
      label: "Habits kept",
      kind: "share",
      of: k => {
        /* Today is not over, so what is still open is not missed. The Habits page counts it the same way. */
        const due = habitsAt(k).filter(hb => k !== D.today() || habitDone(hb, k));
        return due.length ? [due.filter(hb => habitDone(hb, k)).length, due.length] : null;
      },
      conv: x => x * 100,
      say: x => `${x}%`,
      gap: x => plural(x, "point"),
    },
    {
      id: "water",
      label: "Water a day",
      kind: "mean",
      of: k => waterOn(k) || null,
      conv: x => U.fromMl(x),
      say: x => `${text(x, 0)} ${U.v}`,
    },
    {
      id: "mood",
      label: "Mood",
      kind: "mean",
      dp: 1,
      of: k => (entry(k) || {}).mood || null,
      say: x => x.toFixed(1),
    },
    { id: "goals", label: "Goals finished", kind: "goals" },
  ];
  const measure = id => LIST.find(m => m.id === id);
  const shown = (m, x) => (x === null ? null : +(m.conv ? m.conv(x) : x).toFixed(m.dp || 0)),
    words = (m, x) => (x === null ? "–" : (m.say || (n => text(n, m.dp || 0)))(shown(m, x)));
  /* The habits that were due on a day, exactly as the day score sees them */
  const habitsAt = k =>
    Object.values(S().habits).filter(x => (!x.archived || habitN(x, k) || (x.ended && k < x.ended)) && habitDue(x, k));

  /* ---- which days ---- */
  /* Every year with something logged in it, oldest first */
  const allDays = memo(() =>
    [...new Set(Object.keys(S().days).concat([...blockIndex().keys()]))].filter(hasLog).sort(),
  );
  const years = memo(today => [
    ...new Set(
      allDays()
        .filter(k => k <= today)
        .map(k => +k.slice(0, 4)),
    ),
  ]);
  /* February 29 stands for the 28th at the end of a span and for March 1 at its start, in a year that has no 29th */
  const on = (year, md, start) =>
    md === "02-29" && !D.valid(`${year}-02-29`) ? `${year}-${start ? "03-01" : "02-28"}` : `${year}-${md}`;
  /* The dates two years are compared between, as month and day.
     cut: one of them is still running, so both stop at today's date.
     late: the first year of all began after its first week, so both start on that date. */
  const span = memo((a, b, today) => {
    const now = D.parts(today)[0],
      cut = (a === now || b === now) && today.slice(5) !== "12-31",
      first = allDays()[0] || "",
      begun = [a, b].includes(+first.slice(0, 4)) && first.slice(5) > WEEK1,
      from = begun ? first.slice(5) : "01-01",
      to = cut ? today.slice(5) : "12-31";
    return { from, to, cut, late: begun ? first : null, none: from > to };
  });
  const rangeOf = (year, from, to, today) => {
    const a = on(year, from, true),
      z = on(year, to),
      end = z < today ? z : today;
    return a > end ? [] : D.range(a, end);
  };
  const logged = memo((year, from, to, today) => rangeOf(year, from, to, today).filter(hasLog).length);

  /* ---- one measure over one span ---- */
  /* { v: the raw number or null, n: days behind it, by: the same for each month, null where there is too little } */
  const tally = memo((id, year, from, to, today) => {
    const m = measure(id);
    if (m.kind === "goals") return goalTally(year, to, today);
    const got = Array.from({ length: 12 }, () => ({ x: 0, of: 0, n: 0, days: 0 }));
    for (const k of rangeOf(year, from, to, today)) {
      const o = got[+k.slice(5, 7) - 1],
        v = m.of(k);
      o.days++;
      if (v === null) continue;
      o.x += m.kind === "share" ? v[0] : v;
      o.of += m.kind === "share" ? v[1] : 1;
      if (m.kind !== "sum" || v) o.n++;
    }
    const all = { x: sum(got, o => o.x), of: sum(got, o => o.of), n: sum(got, o => o.n) },
      value = o => (m.kind === "sum" ? o.x : o.of ? o.x / o.of : null);
    return {
      v: value(all),
      n: all.n,
      by: got.map(o => (!o.days || (m.kind !== "sum" && o.n < MONTH) ? null : value(o))),
    };
  });
  /* The day a goal was finished: null if it is finished but nothing says when, undefined if it is not finished.
     A goal that counts by itself was finished on the day its number was reached. */
  const goalDay = memo(id => {
    const g = S().goals[id];
    if (goalInfo(id).frac < 1 - 1e-9) return undefined;
    if (g.count !== "none" && g.target > 0 && !g.steps.length) {
      const hb = habitOf(g),
        y = String(goalYear(g)),
        one = {
          workouts: k => (trained(k) ? 1 : 0),
          distance: k => (trained(k) ? workoutOn(k).km : 0),
          focus: k => focusOn(k) / 60,
        }[g.count];
      const of = one || (k => (countsUp(hb) ? habitN(hb, k) : habitDone(hb, k) ? 1 : 0));
      let n = 0;
      for (const k of Object.keys(S().days)
        .filter(x => x.startsWith(y))
        .sort())
        if ((n += of(k)) >= g.target * (1 - 1e-9)) return k;
    }
    return g.doneAt ? D.at(g.doneAt).day : null;
  });
  const goalsOf = year => goalList().filter(g => goalYear(g) === year);
  /* Up to the same date only goals with a known finish date can be told apart, so the others are left out of both years.
     A whole year holds them all. loose: those in no month, as their day is unknown or in another year. */
  function goalTally(year, to, today) {
    const all = goalsOf(year),
      done = all.map(g => goalDay(g.id)).filter(k => k !== undefined),
      part = to !== "12-31",
      end = on(year, to),
      in1 = done.filter(k => k && k.startsWith(String(year)) && k <= end);
    return {
      v: part ? done.filter(k => k && k <= end).length : done.length,
      n: all.length,
      undated: done.filter(k => !k).length,
      loose: part ? 0 : done.length - in1.length,
      by: D.MON.map((_, i) => {
        if (i + 1 > +to.slice(0, 2) || `${year}-${String(i + 1).padStart(2, "0")}-01` > today) return null;
        const n = in1.filter(k => +k.slice(5, 7) === i + 1).length;
        return n || part || done.every(Boolean) ? n : null; /* it may hold one that nobody dated */
      }),
    };
  }

  /* ---- the change ---- */
  /* From y to x. The difference is taken between the numbers on screen, so it always adds up for the reader. The percentage
     is null where it would mislead: from zero, ten times or more, a share (its difference is in points) and mood (1 to 5,
     where 0 does not exist). */
  const change = (m, x, y) => {
    const a = shown(m, x),
      b = shown(m, y),
      d = +(a - b).toFixed(m.dp || 0),
      dir = Math.sign(d);
    let pct = null;
    if (dir && y > 0 && m.kind !== "share" && m.id !== "mood") {
      const p = ((x - y) / y) * 100;
      if (Math.abs(p) < 1000) pct = Math.round(p);
    }
    const by = (m.gap || m.say || (n => text(n, m.dp || 0)))(Math.abs(d)),
      share = pct === null ? "" : pct === 0 ? "less than 1%" : `${text(Math.abs(pct), 0)}%`;
    return { d, dir, pct, share, text: dir ? `${dir > 0 ? "up" : "down"} ${by}` : "the same" };
  };
  /* Year a beside year b. Rows with nothing in either year are left out. */
  const pair = memo((a, b, today) => {
    const w = span(a, b, today),
      days = [a, b].map(y => logged(y, w.from, w.to, today)),
      long = rangeOf(a, w.from, w.to, today).length,
      least = Math.max(DAYS, Math.ceil(long * PART)),
      enough = !w.none && days.every(n => n >= least),
      rows = [];
    for (const m of w.none ? [] : LIST) {
      const [x, y] = [a, b].map(t => tally(m.id, t, w.from, w.to, today));
      if (!x.v && !y.v && !(m.kind === "goals" && x.undated + y.undated)) continue;
      if (
        m.id === "far" &&
        Math.abs(x.v - tally("km", a, w.from, w.to, today).v) < 0.05 &&
        Math.abs(y.v - tally("km", b, w.from, w.to, today).v) < 0.05
      )
        continue; /* only runs: said already */
      const ok = m.kind === "goals" ? x.n > 0 && y.n > 0 : enough && (m.kind === "sum" || (x.n >= DAYS && y.n >= DAYS));
      rows.push({
        id: m.id,
        label: m.label,
        kind: m.kind,
        a: words(m, x.v),
        b: words(m, y.v),
        na: x.n,
        nb: y.n,
        undated: m.kind === "goals" && w.to !== "12-31" ? [x.undated, y.undated] : null,
        loose: m.kind === "goals" && x.loose + y.loose ? [x.loose, y.loose] : null,
        change: ok ? change(m, x.v, y.v) : null,
        by: D.MON.map((_, i) =>
          [x.by[i], y.by[i]].map(v => ({ v: v === null ? null : m.conv ? m.conv(v) : v, text: words(m, v) })),
        ),
      });
    }
    return { a, b, ...w, days, least, enough, rows };
  });

  /* This year up to today beside the same dates of last year, for one measure. Null until last year has enough in it. */
  const sameTime = memo((id, today) => {
    const now = D.parts(today)[0],
      m = measure(id),
      w = span(now, now - 1, today);
    if (w.none) return null;
    const was = tally(id, now - 1, w.from, w.to, today),
      long = rangeOf(now - 1, w.from, w.to, today).length;
    if (m.kind === "goals") {
      if (!was.n) return null;
    } else if (
      logged(now - 1, w.from, w.to, today) < Math.max(DAYS, Math.ceil(long * PART)) ||
      (m.kind !== "sum" && was.n < DAYS)
    )
      return null;
    const is = tally(id, now, w.from, w.to, today),
      v = is.v + (w.to === "12-31" ? 0 : is.undated || 0); /* a goal of this year that is finished is finished by now */
    return {
      ...w,
      is: is.v === null ? null : v,
      was: was.v,
      now: words(m, is.v === null ? null : v),
      then: words(m, was.v),
      undated: w.to === "12-31" ? 0 : was.undated || 0,
    };
  });

  /* ---- bests ---- */
  /* The best of each thing in one year, or of all time without one: { key, kind, name, day, ... }. The first day wins a tie. */
  const bests = memo((year, today) => {
    const o = {},
      pre = year ? String(year) : "",
      put = (key, x, wins) => {
        if (!o[key] || wins(x, o[key])) o[key] = { key, ...x };
      },
      more = (x, y) => x.v > y.v + 1e-9;
    /* An exercise that is gone has no name any more, and several of them would look like one listed twice */
    for (const ex of Object.keys(exDays()).filter(id => S().exercises[id] || EX[id]))
      for (const d of exDays()[ex])
        if (d.day.startsWith(pre) && d.day <= today)
          for (const s of d.sets) put(`lift ${ex}`, { kind: "lift", ex, w: s.w, r: s.r, day: d.day }, better);
    for (const k of allDays()) {
      if (!k.startsWith(pre) || k > today) continue;
      const w = trained(k) ? dayRec(k).workout : null,
        score = scoreOn(k);
      if (score > 0) put("score", { kind: "score", v: score, day: k }, more);
      if (focusOn(k) > 0) put("focus", { kind: "focus", v: focusOn(k), day: k }, more);
      if (!w) continue;
      if (workoutOn(k).kg > 0) put("kg", { kind: "kg", v: workoutOn(k).kg, day: k }, more);
      for (const r of w.runs) {
        put(`far ${r.act || ""}`, { kind: "far", act: r.act, v: r.km, day: k }, more);
        put(`fast ${farKey(r)}`, { kind: "fast", act: r.act, km: r.km, v: r.sec, day: k }, (x, y) => x.v < y.v);
      }
      for (const r of w.timed || []) put(`long ${r.act || ""}`, { kind: "long", act: r.act, v: r.sec, day: k }, more);
    }
    return o;
  });

  /* ---- on this day ---- */
  /* The same date in every earlier year with something in it, newest first. On February 28 of a year without a 29th,
     the 29ths are shown as well, or they would wait four years. */
  const onThisDay = memo((k, today) => {
    const [y, m, d] = D.parts(k),
      md = m === 2 && d === 28 && !D.valid(`${y}-02-29`) ? ["02-29", "02-28"] : [k.slice(5)];
    return years(today)
      .filter(x => x < y)
      .reverse()
      .flatMap(x => md.map(t => `${x}-${t}`))
      .filter(x => D.valid(x) && hasLog(x));
  });

  /* ---- a whole year, for the look back and its picture ---- */
  const whole = (id, year, today) => tally(id, year, "01-01", "12-31", today);
  /* What can go on the picture: [id, the words beside its switch, on from the start]. What says most about a person is off. */
  const PARTS = [
    ["stars", "A light for every day", true],
    ["days", "Days logged", true],
    ["score", "Average day score", true],
    ["workouts", "Workouts", true],
    ["kg", "Weight lifted", true],
    ["km", "Distance run", true],
    ["focus", "Focus hours", true],
    ["habits", "Habits kept", true],
    ["water", "Water a day", true],
    ["mood", "Average mood", false],
    ["goals", "Number of goals finished", true],
    ["names", "Names of the goals you finished", false],
    ["lifts", "Best lifts", true],
    ["name", "Your name", false],
  ];
  const UNDER = {
    score: "average day score",
    kg: "lifted",
    km: "run",
    focus: "of focus",
    habits: "of habits kept",
    water: "of water a day",
    mood: "average mood, out of 5",
  };
  const finished = year => goalsOf(year).filter(g => goalInfo(g.id).frac >= 1 - 1e-9);
  /* Everything the picture may draw and nothing else. It is built from numbers, names of goals and names of exercises,
     and never opens the text of a journal entry. */
  const picture = memo((year, today) => {
    const n = logged(year, "01-01", "12-31", today),
      out = { days: { num: text(n, 0), under: n === 1 ? "day logged" : "days logged" } };
    if (!n) delete out.days;
    else out.stars = true;
    for (const m of LIST) {
      const t = whole(m.id, year, today);
      if (!t.v || m.id === "far") continue;
      const one = shown(m, t.v) === 1;
      out[m.id] = {
        num: words(m, t.v),
        under:
          UNDER[m.id] ||
          { workouts: one ? "workout" : "workouts", goals: one ? "goal finished" : "goals finished" }[m.id],
      };
    }
    const names = finished(year).map(g => g.name);
    if (names.length) out.names = names;
    const lifts = Object.values(bests(year, today))
      .filter(x => x.kind === "lift" && x.w > 0)
      .sort((x, y) => e1rm(y.w, y.r) - e1rm(x.w, x.r))
      .slice(0, 4);
    if (lifts.length) out.lifts = lifts.map(x => `${exOf(x.ex).name} ${U.lift(x.w, x.r)}`);
    if (S().profile.name) out.name = S().profile.name;
    return out;
  });
  /* The ids that are on: what they chose, or the usual ones. Something with nothing to show is never on. */
  const chosen = (year, today) => {
    const has = picture(year, today),
      show = (S().years[year] || {}).show || PARTS.filter(p => p[2]).map(p => p[0]);
    return PARTS.map(p => p[0]).filter(id => has[id] && show.includes(id));
  };
  const pictureOf = (year, today) => {
    const has = picture(year, today),
      o = {};
    for (const id of chosen(year, today)) o[id] = has[id];
    return o;
  };

  return {
    DAYS,
    PARTS,
    years,
    span,
    on,
    logged,
    tally,
    whole,
    label: id => measure(id).label,
    words: (id, x) => words(measure(id), x),
    pair,
    sameTime,
    goalDay,
    finished,
    bests,
    onThisDay,
    picture,
    chosen,
    pictureOf,
  };
})();
