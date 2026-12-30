/* ---- goals. Numbers that count by themselves run from January 1 of the goal's year. ---- */
const goalList = memo(() => Object.values(S().goals).sort(byOrder));
const goalYear = g => g.year || Math.max(2027, D.parts(g.created)[0]);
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
    const cash = x => withUnit(x, new RegExp(`^${MONEY}`).test(unit) ? unit[0] : ""),
      jan = `${y}-01-01`,
      auto = g.count !== "none",
      hb = habitOf(g),
      from = [jan, auto ? (hb ? habitBorn(hb.id) : S().profile.created || jan) : g.created].sort().pop(),
      early = auto && today < jan,
      first = early ? jan : today;
    if (hb === null) return "The habit this counted is gone. Choose something else to count.";
    if (due && due < today)
      return `${month} has passed with ${[all && d < all && `${d} of ${plural(all, "step")}`, has && now < g.target && `${num(now)} of ${num(g.target)}`].filter(Boolean).join(" and ") || "this still open"}${parts.length ? " done" : ""}. Pick a later month if you still want it.`;
    const left = due ? D.diff(first, due) + 1 : 0,
      togo = left >= 21 ? `${Math.round(left / 7)} weeks` : plural(left, "day");
    if (!has || now >= g.target) return !due || !all ? "" : `${plural(all - d, "step")} left and ${togo} to go.`;
    const need = show(g.target - now) / (left / 7),
      slow = need < 0.5 && left > 45,
      by = slow ? 30.44 : 7,
      per = slow ? "month" : "week",
      lived = today < from ? 0 : D.diff(from, today) + 1,
      avg = lived >= 7 ? show(now) / (lived / by) : null,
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
function goalFrom(text) {
  let s = text.trim().replace(/\s+/g, " ");
  const out = { name: "", target: null, unit: "", count: "none", month: null },
    by = new RegExp(
      ` (?:by|before|in) (?:the )?(?:end of )?(${D.MON.map(m => m.slice(0, 3)).join("|")})(?:${D.MON.map(m =>
        m.slice(3),
      )
        .filter(Boolean)
        .join("|")}|t)?(?: 20\\d\\d)?\\.?$`,
      "i",
    ).exec(s);
  if (by) {
    out.month = D.MON.findIndex(m => m.slice(0, 3).toLowerCase() === by[1].toLowerCase()) + 1;
    s = s.slice(0, by.index);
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

