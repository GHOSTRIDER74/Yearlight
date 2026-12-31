/* ---- goals. Numbers that count by themselves run from January 1 of the goal's year. ---- */
const goalList = memo(() => Object.values(S().goals).sort(byOrder));
const goalYear = g => g.year || D.parts(g.created)[0];
const goalsIn = memo(y => goalList().filter(g => goalYear(g) === y));
/* The year to open Goals on: this one, unless the goals are already waiting in the next */
const goalHome = memo(() => {
  const [y, m] = D.parts(D.today());
  return !goalsIn(y).length && (m === 12 || goalsIn(y + 1).length) ? y + 1 : y;
});
/* The goal of a later year that carries this one on */
const goalNext = id => goalList().find(g => g.from === id);
const goalsLeft = y => goalsIn(y).filter(g => goalInfo(g.id).frac < 1 - 1e-9 && !goalNext(g.id));
/* "Read 24 books in 2027" goes on as "Read 24 books in 2028". Not in "Read the books published in 2027": there the year
   says which books. */
const goalNameIn = (g, to) =>
  g.name.replace(/(\S+)( (?:in|during) )(20\d\d)(\.?)$/i, (all, word, by, y, dot) =>
    +y !== goalYear(g) || /(ed|written|made|taken|bought|born|begun|sold|held|won|built|sent)$/i.test(word)
      ? all
      : word + by + to + dot,
  );
/* Copies unfinished goals into a later year. Steps and numbers counted by hand go on from where they were; numbers that
   count by themselves start again, because they belong to their year. The old goal stays as it ended. */
function carryGoals(ids, to) {
  const now = D.parts(D.today());
  return act(`Carried over ${plural(ids.length, "goal")}`, t => {
    for (const id of ids) {
      const { doneAt, ...g } = S().goals[id] || {};
      if (!g.id || goalNext(id)) continue; /* gone, or already carried over in another tab */
      const n = uid(),
        gone = to === now[0] && g.month && g.month < now[1];
      t.set("goals", n, {
        ...g,
        id: n,
        name: goalNameIn(g, to),
        year: to,
        month: gone ? null : g.month,
        created: D.today(),
        from: id,
      });
    }
  });
}
const habitOf = g => (g.count.startsWith("habit:") ? S().habits[g.count.slice(6)] || null : undefined);
const countsUp = hb => hb.rules.some(r => r.target > 1);
const goalUnit = g => {
  const hb = habitOf(g);
  return g.count === "workouts"
    ? "workouts"
    : g.count === "distance"
      ? U.d
      : g.count === "focus"
        ? "hours"
        : hb
          ? countsUp(hb)
            ? hb.unit
            : "days"
          : hb === null
            ? ""
            : g.unit;
};
const nice = x => {
  const s = U.trim(x, Math.abs(x) < 100 ? 1 : 0);
  return x >= 1000 ? Math.round(x).toLocaleString("en-US") : s;
};
const goalNow = memo(id => {
  const g = S().goals[id];
  if (g.count === "none") return g.manual;
  const y = goalYear(g),
    hb = habitOf(g),
    days = Object.keys(S().days).filter(k => k >= `${y}-01-01` && k <= `${y}-12-31` && k <= D.today());
  if (g.count === "workouts") return days.filter(trained).length;
  if (g.count === "distance") return sum(days, k => workoutOn(k).km);
  if (g.count === "focus") return sum(days, focusOn) / 60;
  return !hb ? 0 : countsUp(hb) ? sum(days, k => habitN(hb, k)) : days.filter(k => habitDone(hb, k)).length;
});
/* { frac 0..1, steps: [done, all], now, line, due, pace } */
const goalInfo = memo(id => {
  const g = S().goals[id],
    all = g.steps.length,
    d = g.steps.filter(x => x.done).length,
    has = g.target > 0,
    now = has ? goalNow(id) : 0,
    parts = [],
    show = x => (g.count === "distance" ? U.fromKm(x) : x),
    unit = goalUnit(g),
    num = x => withUnit(show(x), new RegExp(`^${MONEY}`).test(unit) ? unit[0] : "");
  if (all) parts.push(d / all);
  if (has) parts.push(clamp(now / g.target, 0, 1));
  const frac = parts.length ? sum(parts) / parts.length : g.doneAt ? 1 : 0,
    y = goalYear(g),
    today = D.today(),
    due = g.month ? D.monthEnd(y, g.month) : null,
    month = g.month && D.MON[g.month - 1];
  const line = [
    all && `${d} of ${plural(all, "step")}`,
    has && `${num(now)} of ${withUnit(show(g.target), unit)}`,
    !parts.length && g.doneAt && "Done",
    month && `by ${month}`,
  ]
    .filter(Boolean)
    .join(", ");
  return {
    frac,
    steps: [d, all],
    now,
    has,
    line,
    due,
    pace: frac >= 1 - 1e-9 ? (parts.length ? "You made it." : "") : pace(),
  };
  function pace() {
    const missing = [
      all && d < all && `${d} of ${plural(all, "step")}`,
      has && now < g.target && `${num(now)} of ${num(g.target)}`,
    ]
      .filter(Boolean)
      .join(" and ");
    if (y < D.parts(today)[0]) {
      const next = goalNext(id);
      return `${y} ended with ${missing ? missing + " done" : "this still open"}.${next ? ` It goes on in ${goalYear(next)}.` : ""}`;
    }
    const cash = x => withUnit(x, new RegExp(`^${MONEY}`).test(unit) ? unit[0] : ""),
      jan = `${y}-01-01`,
      auto = g.count !== "none",
      hb = habitOf(g),
      from = [jan, auto ? (hb ? habitBorn(hb.id) : S().profile.created || jan) : g.created].sort().pop(),
      early = auto && today < jan,
      first = early ? jan : today;
    if (hb === null) return "The habit this counted is gone. Choose something else to count.";
    if (due && due < today)
      return `${month} has passed with ${missing ? missing + " done" : "this still open"}. Pick a later month if you still want it.`;
    const left = due ? D.diff(first, due) + 1 : 0,
      togo = left >= 21 ? `${Math.round(left / 7)} weeks` : plural(left, "day");
    if (!has || now >= g.target) return !due || !all ? "" : `${plural(all - d, "step")} left and ${togo} to go.`;
    const need = show(g.target - now) / (left / 7),
      slow = need < 0.5 && left > 45,
      by = slow ? 30.44 : 7,
      per = slow ? "month" : "week",
      lived = today < from ? 0 : D.diff(from, today) + 1,
      /* what an earlier year already brought says nothing about the pace of this one */
      had = !auto && g.from && S().goals[g.from] ? Math.min(now, S().goals[g.from].manual) : 0,
      avg = lived >= 7 ? show(now - had) / (lived / by) : null,
      up = Math.ceil((show(g.target - now) / (left / by)) * 10 - 1e-6) / 10;
    if (!due)
      return avg === null ? "" : `You are averaging ${cash(avg)} a ${per}. Pick a month to see if that is enough.`;
    if (early) return `Counting starts on January 1. You will need ${cash(up)} a ${per} to make it.`;
    return `You need ${cash(up)} a ${per} to make it. ${avg === null ? "It is too early to say how you are doing." : `You are averaging ${cash(avg)}${avg >= up - 0.05 ? ", which is enough" : ""}.`}`;
  }
});
/* "read 12 books by march", "100 workouts", "run 500 km" */
const goalNumber = text => {
  const m = new RegExp(`^\\s*(${MONEY})?\\s*(${NUMBER})(k(?= *$| (?!runs?\\b|races?\\b)))?\\s*(.*)$`, "i").exec(text),
    n = m ? toNum(m[2]) * (m[3] ? 1000 : 1) : 0;
  if (!(n > 0)) return null;
  const rest = m[4].trim(),
    sign = m[1] || (new RegExp(`^${MONEY}$`).test(rest) ? rest : "");
  return {
    target: Math.min(n, 1e9),
    unit: (sign && sign !== rest && rest ? `${sign} ${rest}` : sign || rest).slice(0, 60),
  };
};
/* 5,000 pages, $5,000, $5,000 saved */
const withUnit = (n, unit) => {
  const sign = new RegExp(`^${MONEY}`).test(unit) ? unit[0] : "",
    rest = unit.slice(sign.length).trim();
  return sign + nice(n) + (rest ? " " + rest : "");
};
/* year is null unless the words name one */
function goalFrom(text) {
  let s = text.trim().replace(/\s+/g, " ");
  const out = { name: "", target: null, unit: "", count: "none", month: null, year: null },
    [now, thisMonth] = D.parts(D.today()),
    which = x => (/^next/i.test(x) ? now + 1 : /^this/i.test(x) ? now : +x),
    by = new RegExp(
      ` (?:by|before|in) (?:the )?(?:end of )?(${D.MON.map(m => m.slice(0, 3)).join("|")})(?:${D.MON.map(m =>
        m.slice(3),
      )
        .filter(Boolean)
        .join("|")}|t)?(?:,? (?:of )?(20\\d\\d|(?:next|this) year))?\\.?$`,
      "i",
    ).exec(s);
  const month = by ? D.MON.findIndex(m => m.slice(0, 3).toLowerCase() === by[1].toLowerCase()) + 1 : 0,
    year = by && by[2] ? which(by[2]) : null;
  /* A month that is over is part of the name, as in "beat the time I ran in april 2025" */
  if (by && (!year || year > now || (year === now && month >= thisMonth))) {
    out.month = month;
    out.year = year;
    s = s.slice(0, by.index);
  } else {
    /* "by the end of next year", "next year". Before 2028 means by the end of 2027. A year already over is part of the
       name, as in "file the taxes for 2026". "in 2028" counts too, but its words stay: "books published in 2027" reads
       just like it. */
    const y =
      / (by|before|in|for|during) (?:the )?(?:end of )?(20\d\d|(?:next|this) year)\.?$/i.exec(s) ||
      / ()((?:next|this) year)\.?$/i.exec(s);
    const to = y && which(y[2]) - (/^before$/i.test(y[1]) && !/end of/i.test(y[0]) ? 1 : 0);
    if (y && to >= now) {
      out.year = to;
      s =
        /^(in|for|during)$/i.test(y[1]) && /^2/.test(y[2]) && !/end of/i.test(y[0])
          ? s.replace(/\.$/, "")
          : s.slice(0, y.index);
    }
  }
  const cash = new RegExp(`(?:^| )(${MONEY}) ?(${NUMBER})(k\\b)?(?= |$)`, "i").exec(s),
    m = cash
      ? null
      : [...s.matchAll(/(^| )(\d[\d,]*(?:\.\d+)?) ([a-z]+)/gi)].find(
          x => !/^20[2-4]\d$/.test(x[2]) && !/^(am|pm|and|or|in|by|to|of)$/i.test(x[3]),
        );
  if (cash) {
    const n = toNum(cash[2]) * (cash[3] ? 1000 : 1);
    if (n > 0) {
      out.target = Math.min(n, 1e9);
      out.unit = cash[1];
    }
  }
  if (m) {
    const n = toNum(m[2]),
      u = m[3].toLowerCase();
    if (n > 0) {
      out.target = n;
      out.unit = u;
      if (/^workouts?$/.test(u)) out.count = "workouts";
      else if (/^(km|kms|kilomet\w+|mi|miles?)$/.test(u) && /\b(run|running|jog)\b/i.test(s)) {
        out.count = "distance";
        out.target = /^k/.test(u) ? n : n * U.MI;
      } else if (/^(hours?|hrs?|h)$/.test(u) && /\b(focus|deep work)/i.test(s)) out.count = "focus";
    }
  }
  out.name = cap(s).slice(0, 200);
  return out;
}
