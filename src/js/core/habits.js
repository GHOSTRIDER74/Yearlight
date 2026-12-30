/* ---- habits. A rule applies from its own date on, so changing a schedule leaves the past alone. ---- */
const habitList = memo(() =>
  Object.values(S().habits)
    .filter(x => !x.archived)
    .sort(byOrder),
);
const ruleOn = (hb, k) => {
  let r = hb.rules[0];
  for (const x of hb.rules) if (x.from <= k) r = x;
  return r;
};
const habitLog = (hb, k) => (dayRec(k).habits || {})[hb.id] || {};
const habitN = (hb, k) => habitLog(hb, k).n || 0;
const habitDone = (hb, k) => habitN(hb, k) >= ruleOn(hb, k).target - 1e-9;
const habitSkipped = (hb, k) => !!habitLog(hb, k).skip && !habitDone(hb, k);
const habitBorn = memo(id => {
  let k = S().habits[id].created;
  for (const d of Object.keys(S().days)) if (d < k && (S().days[d].habits || {})[id]) k = d;
  return k;
});
const habitDue = (hb, k) => {
  if (habitDone(hb, k)) return true;
  if (k < habitBorn(hb.id) || habitSkipped(hb, k)) return false;
  const r = ruleOn(hb, k);
  if (r.type === "daily") return true;
  if (r.type === "days") return r.days.includes(D.dow(k));
  /* N times a week: only due once every remaining day is needed */
  const got = D.week(k).filter(d => d < k && habitDone(hb, d)).length;
  return r.n - got >= 8 - D.dow(k);
};
const habitWeek = (hb, k) => {
  const r = ruleOn(hb, k);
  return { done: D.week(k).filter(d => habitDone(hb, d)).length, n: r.n };
};
const habitStats = memo((id, today) => {
  /* Days and weeks cannot share one streak, so a switch between them starts the count again */
  const hb = S().habits[id],
    first = habitBorn(id),
    weekly = ruleOn(hb, today).type === "weekly",
    turn = hb.rules
      .filter(
        (x, i) =>
          i && x.from > first && x.from <= today && (x.type === "weekly") !== (hb.rules[i - 1].type === "weekly"),
      )
      .pop(),
    born = turn ? turn.from : first;
  let run = 0,
    best = 0,
    hits = 0,
    chances = 0;
  const hit = () => {
      run++;
      hits++;
      chances++;
      best = Math.max(best, run);
    },
    miss = () => {
      run = 0;
      chances++;
    };
  if (!weekly)
    for (const k of D.range(born, today)) {
      const r = ruleOn(hb, k),
        done = habitDone(hb, k),
        on = r.type === "daily" || (r.type === "days" ? r.days.includes(D.dow(k)) : done);
      if (!on || habitSkipped(hb, k)) continue;
      if (done) hit();
      else if (k !== today) miss();
    }
  else
    for (let m = D.monday(born); m <= today; m = D.add(m, 7)) {
      const days = D.week(m).filter(k => k >= first && k <= today),
        r = ruleOn(hb, days[days.length - 1]),
        room = D.week(m).filter(k => k >= born).length;
      const need = Math.min(room, r.type === "weekly" ? r.n : r.type === "daily" ? 7 : r.days.length),
        got = days.filter(k => habitDone(hb, k)).length,
        skips = days.filter(k => habitSkipped(hb, k)).length;
      if (got >= need) hit();
      else if (m === D.monday(today) || got + skips >= need) continue;
      else miss();
    }
  return {
    cur: run,
    best,
    unit: weekly ? "week" : "day",
    rate: chances ? hits / chances : null,
    hits,
    chances,
    since: turn ? born : null,
  };
});
const setHabit = (hb, k, n, label) =>
  act(label || (n >= ruleOn(hb, k).target ? `${hb.name} done` : `${hb.name}: ${U.trim(n, 2)}`), t => {
    const skip = habitSkipped(hb, k) && n < ruleOn(hb, k).target;
    if (n > 0 || skip) t.set("days", k, "habits", hb.id, skip ? { n, skip } : { n });
    else t.del("days", k, "habits", hb.id);
  });

/* Numbers as people type them: 2,500 and 1,00,000 and 3 100 are thousands, 2,5 is two and a half */
const NUMBER = "\\d[\\d,]*(?:\\.\\d+)?",
  MONEY = "[$\u20ac\u00a3\u20b9\u00a5]";
const toNum = text => {
  const x = String(text).replace(/\s/g, "").replace(/,$/, "");
  return /^(\d+\.?\d*|\.\d+)$/.test(x)
    ? +x
    : /^[1-9]\d{0,2}(,\d{2,3})*,\d{3}(\.\d+)?$/.test(x)
      ? +x.replace(/,/g, "")
      : /^\d+,\d+$/.test(x)
        ? +x.replace(",", ".")
        : NaN;
};
const readNum = text =>
  toNum(
    String(text)
      .trim()
      .replace(/[^\d.,\s].*$/, ""),
  );
const UNITS =
  /^(pages?|chapters?|words?|lines?|articles?|verses?|poems?|min|mins|minutes?|hours?|hrs?|h|sec|secs|seconds?|km|kms|k|kilomet\w+|mi|miles?|m|met(er|re)s?|yards?|steps?|laps?|l|lit(er|re)s?|ml|cups?|glass(es)?|bottles?|oz|ounces?|g|grams?|kg|kgs|lbs?|pounds?|cal|cals|kcal|calories|servings?|portions?|pieces?|reps?|sets?|rounds?|times?|problems?|questions?|exercises?|cards?|lessons?|songs?|breaths?|emails?|calls?|commits?)$/i;
/* Reads "read 20 pages", "gym 3 times a week", "stretch on mon and thu" */
function habitFrom(text) {
  let s = " " + text.trim().replace(/\s+/g, " ") + " ",
    m;
  const out = { name: "", unit: "", type: "daily", days: [], n: 3, target: 1 };
  const cut = re => {
    const x = re.exec(s);
    if (x) s = s.slice(0, x.index) + " " + s.slice(x.index + x[0].length);
    return x;
  };
  const word = { once: 1, one: 1, twice: 2, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7 },
    DN = "(?:mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?|sun)(?:days?|s)?";
  if (
    (m = cut(
      / (\d|once|twice|one|two|three|four|five|six|seven)(?: ?x| times?| days?)? (?:a|per|each|every) week(?= )/i,
    ))
  ) {
    out.type = "weekly";
    out.n = clamp(word[m[1].toLowerCase()] || +m[1], 1, 7);
  } else if (cut(/ (?:every |on |each )?weekdays?(?= )/i)) {
    out.type = "days";
    out.days = [1, 2, 3, 4, 5];
  } else if (cut(/ (?:every |on |each |at )?(?:the )?weekends?(?= )/i)) {
    out.type = "days";
    out.days = [6, 7];
  } else if ((m = cut(new RegExp(` (?:on|every|each) (${DN}(?:(?:,? and |, ?| & | )${DN})*)(?=[ ,])`, "i")))) {
    out.type = "days";
    out.days = [
      ...new Set(
        m[1]
          .toLowerCase()
          .match(new RegExp(DN, "g"))
          .map(x => "montuewedthufrisatsun".indexOf(x.slice(0, 3)) / 3 + 1),
      ),
    ].sort();
  } else cut(/ (?:every ?day|daily|each day|a day|per day)(?= )/i);
  const num = new RegExp(`( (?:at|by|before|until|after))? (${NUMBER}) ?([a-z]+)(?=[ ,])`, "i").exec(s),
    many = num ? toNum(num[2]) : 0;
  if (many > 0 && !num[1] && !/^(am|pm|x|st|nd|rd|th|days?|hard)$/i.test(num[3])) {
    /* "50 push ups" keeps its words, "2 liters of water" becomes water counted in liters */
    const before = s.slice(0, num.index).trim().replace(/^do$/i, ""),
      after = s.slice(num.index + num[0].length).trim(),
      known = UNITS.test(num[3]),
      name = known
        ? `${before} ${after.replace(/^of /i, "")}`.trim()
        : after
          ? `${before} ${num[3]} ${after}`.trim()
          : before || (/^ do /i.test(s) ? num[3] : "");
    if (name) {
      out.target = clamp(many, 0.01, 100000);
      out.unit = known || (!after && before) ? num[3] : "";
      s = name;
    }
  }
  out.name = cap(
    s
      .replace(/\s+/g, " ")
      .trim()
      .replace(/[,;]+$/, ""),
  ).slice(0, 120);
  return out;
}
const onText = r =>
  r.type === "daily"
    ? "Every day"
    : r.type === "weekly"
      ? r.n === 1
        ? "Once a week"
        : `${r.n} times a week`
      : { 12345: "Weekdays", 67: "Weekends" }[r.days.join("")] || listText(r.days.map(d => D.DAY[d - 1].slice(0, 3)));
const amount = (unit, n) => `${U.trim(n, 2)}${unit ? " " + unit : ""}`;
const skipHabit = (hb, k, on) =>
  act(on ? `Skipped ${hb.name}` : `${hb.name} not skipped`, t => {
    const n = habitDone(hb, k) ? 0 : habitN(hb, k);
    if (on) t.set("days", k, "habits", hb.id, { n, skip: true });
    else if (n) t.set("days", k, "habits", hb.id, { n });
    else t.del("days", k, "habits", hb.id);
  });

