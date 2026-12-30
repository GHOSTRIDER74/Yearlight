/* ==================================================================
   DOMAIN: blocks, water, habits, workouts and the day score
   ================================================================== */
const S = () => Store.s;
const dayRec = k => S().days[k] || {};

/* ---- blocks. A repeating block exists only as a rule until a day of it is touched;
        then that day is stored under the id "rule@day". ---- */
const blockIndex = memo(() => {
  const m = new Map();
  for (const b of Object.values(S().blocks)) {
    if (b.gone) continue;
    if (!m.has(b.day)) m.set(b.day, []);
    m.get(b.day).push(b);
  }
  return m;
});
const repeatHits = (r, k) => k >= r.from && (!r.until || k <= r.until) && Parser.matches(r, k);
const fromRepeat = (r, k) => ({
  id: `${r.id}@${k}`,
  title: r.title,
  day: k,
  start: r.start,
  end: r.end,
  done: false,
  rid: r.id,
});
const blocksOn = memo(k => {
  const out = (blockIndex().get(k) || []).slice();
  for (const r of Object.values(S().repeats))
    if (repeatHits(r, k) && !S().blocks[`${r.id}@${k}`]) out.push(fromRepeat(r, k));
  return out.sort((a, b) => a.start - b.start || a.end - b.end || (a.id < b.id ? -1 : 1));
});
const getBlock = id => {
  const b = S().blocks[id];
  if (b) return b.gone ? null : b;
  const i = id.indexOf("@");
  if (i < 0) return null;
  const r = S().repeats[id.slice(0, i)],
    k = id.slice(i + 1);
  return r && D.valid(k) && repeatHits(r, k) ? fromRepeat(r, k) : null;
};
const putBlock = (t, id, patch) => {
  const b = getBlock(id);
  if (!b) return;
  const n = { ...b, ...patch };
  if (n.day !== b.day && b.rid && !b.orig) n.orig = b.day;
  t.set("blocks", id, n);
};
const dropBlock = (t, id) => {
  const b = getBlock(id);
  if (!b) return;
  if (b.rid && S().repeats[b.rid]) t.set("blocks", id, { ...b, gone: true });
  else t.del("blocks", id);
};
const addBlock = (t, x) => {
  const id = uid();
  if (x.repeat) {
    t.set("repeats", id, { id, title: x.title, start: x.start, end: x.end, from: x.day, ...x.repeat });
    return `${id}@${x.day}`;
  }
  t.set("blocks", id, { id, title: x.title, day: x.day, start: x.start, end: x.end, done: false });
  return id;
};
/* Ends a series from day k on. Days already ticked stay as they were. */
const endRepeat = (t, rid, k) => {
  const r = S().repeats[rid];
  if (!r) return;
  for (const b of Object.values(S().blocks))
    if (b.rid === rid && (b.orig || b.day) >= k && !b.done) t.del("blocks", b.id);
  if (k <= r.from) t.del("repeats", rid);
  else t.set("repeats", rid, "until", D.add(k, -1));
};
/* Rewrites a series from one of its days on, or from the start date that was typed. Days already ticked or deleted stay so. */
const changeSeries = (t, b, x) => {
  const moved = x.day !== b.day,
    from = moved ? x.day : b.orig || b.day,
    kept = Object.values(S().blocks)
      .filter(o => o.rid === b.rid && (o.done || o.gone) && (o.orig || o.day) >= from)
      .map(o => o.orig || o.day);
  endRepeat(t, b.rid, from);
  if (b.done && !moved) t.set("blocks", b.id, { ...b, title: x.title, start: x.start, end: x.end });
  if (!x.repeat) {
    if (!b.done || moved) addBlock(t, x);
    return;
  }
  const id = addBlock(t, x).split("@")[0];
  for (const k of kept) dropBlock(t, `${id}@${k}`);
};
const dropSeries = (t, b) => {
  endRepeat(t, b.rid, b.orig || b.day);
  if (b.done) t.del("blocks", b.id);
};
/* Turns one block into a series. A tick stays with its day. */
const startSeries = (t, b, x) => {
  const id = addBlock(t, x);
  if (b.done && !getBlock(id)) return;
  t.del("blocks", b.id);
  if (b.done) putBlock(t, id, { done: true, doneAt: b.doneAt });
};
const parseCtx = day => {
  const s = S().settings;
  return { today: D.today(), now: Clock.min(), day: day || D.today(), set: s, busy: blocksOn };
};
const putParsed = (t, items) => {
  let n = Date.now();
  for (const it of items)
    if (it.later) {
      const id = uid();
      t.set("later", id, { id, title: it.title, len: it.len, order: n++ });
    } else {
      const id = addBlock(t, it);
      if (!it.repeat && it.day < D.today()) putBlock(t, id, { done: true, doneAt: Clock.ms() });
    }
};
const addParsed = items =>
  act(items.length === 1 ? `Added ${items[0].title}` : `Added ${items.length} items`, t => putParsed(t, items));

/* ---- water ---- */
const waterOn = k => sum(dayRec(k).water || [], w => w.ml);
const waterGoal = k => dayRec(k).goal || S().settings.water;
const waterMet = k => waterOn(k) >= waterGoal(k) - 0.5;
const addWater = (ml, k = D.today()) =>
  act(`Added ${U.water(ml)}`, t => {
    if (!dayRec(k).goal) t.set("days", k, "goal", S().settings.water); /* so a new goal never rewrites old days */
    t.set("days", k, "water", (dayRec(k).water || []).concat({ ml, at: Clock.ms() }));
  });
const waterStreak = memo(today => {
  let n = waterMet(today) ? 1 : 0;
  for (let k = D.add(today, -1); waterMet(k); k = D.add(k, -1)) n++;
  return n;
});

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

/* ---- workouts ---- */
const BUILTIN = {
  push: ["Push day", "sets"],
  pull: ["Pull day", "sets"],
  legs: ["Leg day", "sets"],
  upper: ["Upper body", "sets"],
  lower: ["Lower body", "sets"],
  full: ["Full body", "sets"],
  run: ["Easy run", "distance"],
  rest: ["Rest", "rest"],
};
/* The one place that knows what a workout day is. Every name, type and exercise list goes through here, whether the day is
   built in, the user's own, deleted by the user (it keeps its name for old workouts), or an id nobody knows any more.
   type: "sets" | "distance" | "time" | "rest". Own days also have km and min, the usual distance and minutes. */
const dayType = id => {
  if (id && Object.hasOwn(BUILTIN, id)) {
    const [name, type] = BUILTIN[id];
    return {
      id,
      name,
      low: name.toLowerCase(),
      type,
      run: type === "distance",
      items: (S().plans[id] || PLANS[id]).items,
    };
  }
  if (id && Object.hasOwn(S().customDays, id)) {
    const c = S().customDays[id];
    return { ...c, low: c.name, own: true };
  }
  return {
    id: id || "",
    name: id ? "Removed day" : "Workout",
    low: id ? "a removed day" : "a workout",
    type: "sets",
    items: [],
    lost: true,
  };
};
const myDays = memo(() =>
  Object.values(S().customDays)
    .filter(c => !c.gone)
    .sort(byOrder)
    .map(c => dayType(c.id)),
);
/* What a planned day comes to on day k. A deleted one is a rest day from the day it was deleted. */
const standing = (id, k) => {
  if (!id) return id;
  const d = dayType(id);
  return d.lost || (d.gone && k >= d.gone) ? "rest" : id;
};
const isRest = id => !id || dayType(id).type === "rest";
const EX = (() => {
  const o = {},
    add = (id, name, type, main, side, ...alias) => {
      o[id] = { id, name, type, main: main.split(" "), side: side ? side.split(" ") : [], alias };
    };
  add("bench", "Bench press", "barbell", "chest", "triceps frontdelt", "bench", "bp", "flat bench");
  add(
    "ohp",
    "Overhead press",
    "barbell",
    "frontdelt",
    "sidedelt triceps traps",
    "ohp",
    "press",
    "shoulder press",
    "military press",
  );
  add(
    "incline",
    "Incline dumbbell press",
    "dumbbell",
    "chest",
    "frontdelt triceps",
    "incline",
    "incline press",
    "incline bench",
  );
  add("lateral", "Lateral raise", "dumbbell", "sidedelt", "traps", "lateral", "laterals", "side raise", "lat raise");
  add("pushdown", "Triceps pushdown", "machine", "triceps", "", "pushdown", "tricep pushdown", "rope pushdown");
  add("dip", "Dips", "bodyweight", "triceps chest", "frontdelt", "dip");
  add("pushup", "Push-ups", "bodyweight", "chest", "triceps frontdelt abs", "push up", "pushup", "press up");
  add("fly", "Cable fly", "machine", "chest", "frontdelt", "fly", "flies", "pec deck");
  add("skull", "Skull crusher", "barbell", "triceps", "", "skullcrusher", "tricep extension");
  add("pullup", "Pull-ups", "bodyweight", "lats", "biceps upperback forearms", "pull up", "pullup");
  add("chinup", "Chin-ups", "bodyweight", "lats biceps", "upperback forearms", "chin up", "chinup");
  add("row", "Barbell row", "barbell", "upperback lats", "biceps reardelt lowerback", "row", "bent over row");
  add("pulldown", "Lat pulldown", "machine", "lats", "biceps upperback", "pulldown", "lat pull");
  add("cablerow", "Seated cable row", "machine", "upperback", "lats biceps reardelt", "cable row", "seated row");
  add("dbrow", "Dumbbell row", "dumbbell", "lats", "upperback biceps", "db row", "one arm row");
  add("facepull", "Face pull", "machine", "reardelt", "upperback traps", "facepull");
  add("curl", "Biceps curl", "dumbbell", "biceps", "forearms", "curl", "bicep curl", "dumbbell curl");
  add("bbcurl", "Barbell curl", "barbell", "biceps", "forearms", "bar curl", "ez curl");
  add("hammer", "Hammer curl", "dumbbell", "forearms biceps", "", "hammer");
  add("shrug", "Shrug", "dumbbell", "traps", "forearms");
  add("squat", "Squat", "barbell", "quads glutes", "hamstrings adductors lowerback", "back squat");
  add("frontsquat", "Front squat", "barbell", "quads", "glutes abs upperback");
  add(
    "deadlift",
    "Deadlift",
    "barbell",
    "hamstrings glutes lowerback",
    "quads traps upperback forearms",
    "dead lift",
    "dl",
  );
  add("rdl", "Romanian deadlift", "barbell", "hamstrings", "glutes lowerback", "rdl", "romanian");
  add("legpress", "Leg press", "machine", "quads", "glutes adductors", "legpress");
  add("lunge", "Lunge", "dumbbell", "quads glutes", "hamstrings adductors", "walking lunge", "split squat");
  add("legext", "Leg extension", "machine", "quads", "", "leg ext");
  add("legcurl", "Leg curl", "machine", "hamstrings", "calves", "ham curl", "hamstring curl");
  add("hipthrust", "Hip thrust", "barbell", "glutes", "hamstrings");
  add("adduction", "Hip adduction", "machine", "adductors", "", "adductor");
  add("calfraise", "Calf raise", "machine", "calves", "", "calf", "calves");
  add("crunch", "Cable crunch", "machine", "abs", "obliques", "crunch");
  add("legraise", "Hanging leg raise", "bodyweight", "abs", "obliques", "leg raise", "knee raise");
  add("twist", "Russian twist", "dumbbell", "obliques", "abs", "twist");
  add("backext", "Back extension", "bodyweight", "lowerback", "glutes hamstrings", "hyperextension");
  add("wrist", "Wrist curl", "dumbbell", "forearms", "");
  return o;
})();
const PLANS = (() => {
  const p = s => ({
    items: s
      ? s.split(" ").map(x => {
          const [ex, n, r] = x.split(":");
          return { ex, sets: +n, reps: +r };
        })
      : [],
  });
  return {
    push: p("bench:4:5 ohp:3:6 incline:3:10 lateral:2:15 pushdown:2:12"),
    pull: p("pullup:3:8 row:4:8 cablerow:3:10 facepull:2:15 curl:2:12"),
    legs: p("squat:4:5 rdl:3:8 legpress:3:10 legcurl:2:12 calfraise:2:15"),
    upper: p("bench:3:6 row:3:8 ohp:3:8 pulldown:3:10 curl:2:12 pushdown:2:12"),
    lower: p("squat:3:6 rdl:3:8 lunge:3:10 calfraise:3:15 legraise:2:12"),
    full: p("squat:3:5 bench:3:5 row:3:8 ohp:2:8 legraise:2:12"),
    run: p(""),
    rest: p(""),
  };
})();
const exOf = id =>
  S().exercises[id] || EX[id] || { id, name: "Removed exercise", type: "machine", main: [], side: [], alias: [] };
const splitOn = k => {
  const r = dayRec(k);
  if (r.workout) return r.workout.split;
  if (r.split) return standing(r.split, k);
  let m = null;
  for (const w of S().weekPlans) if (w.from <= k) m = w.map;
  return m ? standing(m[D.dow(k)], k) : null;
};
/* exercise -> every day it was done, oldest first */
const exDays = memo(() => {
  const m = {};
  for (const k of Object.keys(S().days).sort()) {
    const w = S().days[k].workout;
    if (w)
      for (const it of w.items) {
        const sets = it.sets.filter(s => s.done && s.r > 0);
        if (sets.length) (m[it.ex] = m[it.ex] || []).push({ day: k, sets, reps: it.reps, planned: it.sets.length });
      }
  }
  return m;
});
const lastTime = (ex, before) => {
  const a = exDays()[ex] || [];
  for (let i = a.length - 1; i >= 0; i--) if (a[i].day < before) return a[i];
  return null;
};
const hitAll = last => !!last && last.sets.length >= last.planned && last.sets.every(s => s.r >= last.reps);
/* What to put on the bar: last time's weight, plus one small step if every target rep was hit */
const buildItem = (x, k) => {
  const last = lastTime(x.ex, k),
    body = exOf(x.ex).type === "bodyweight",
    up = hitAll(last),
    sets = [];
  for (let i = 0; i < x.sets; i++) {
    const s = last && (last.sets[i] || last.sets[last.sets.length - 1]),
      w = s ? s.w : 0;
    sets.push({ w: up && w > 0 ? w + U.step() : w, r: body && up && !w ? last.reps + 1 : x.reps, done: false });
  }
  return { ex: x.ex, reps: x.reps, sets };
};
const workoutOn = memo(k => {
  const rec = dayRec(k).workout,
    split = splitOn(k),
    items = rec ? rec.items : dayType(split).items.map(x => buildItem(x, k)),
    runs = rec ? rec.runs : [],
    timed = (rec && rec.timed) || [];
  /* km is what was run, and counts for goals. far is every distance, cycling too. */
  return {
    split,
    items,
    runs,
    timed,
    saved: !!rec,
    finished: !!(rec && rec.finishedAt),
    total: sum(items, i => i.sets.length),
    done: sum(items, i => i.sets.filter(s => s.done).length),
    kg: sum(items, i => sum(i.sets, s => (s.done ? s.w * s.r : 0))),
    km: sum(runs.filter(isRun), r => r.km),
    far: sum(runs, r => r.km),
    sec: sum(timed, r => r.sec),
  };
});
/* A logged distance or time: act is the id of an own day, or nothing for a plain run */
const isRun = r => !r.act || !!dayType(r.act).run,
  actName = r => (r.act ? dayType(r.act).name : "Run");
const lasted = sec => (sec % 60 ? D.mmss(sec) : D.len(sec / 60));
/* "20 km, 45 min" for what was done, "20 km in 45 min" for what is planned */
const didFar = w => [w.far && U.dist(w.far), w.sec && lasted(w.sec)].filter(Boolean).join(", ");
const usual = d => [d.km && U.dist(d.km), d.min && lasted(Math.round(d.min * 60))].filter(Boolean).join(" in ");
/* What to call the workout of a day. Yoga on a rest day is Yoga. */
const workName = k => {
  const w = workoutOn(k),
    a = w.runs.concat(w.timed).filter(r => r.act);
  return a.length && !w.done && isRest(w.split) ? dayType(a[a.length - 1].act).name : dayType(w.split).name;
};
/* Trained, and not still in the middle of it */
const wrapped = k => {
  if (!trained(k)) return false;
  const w = workoutOn(k);
  return k < D.today() || w.finished || (w.total ? w.done === w.total : true);
};
const didTrain = w =>
  !!w && (w.runs.length > 0 || (w.timed || []).length > 0 || w.items.some(i => i.sets.some(s => s.done)));
const trained = k => didTrain(dayRec(k).workout);
/* Sets per muscle over some days. A secondary muscle counts half a set. */
const muscleSets = days => {
  const o = {};
  for (const k of days) {
    const w = dayRec(k).workout;
    if (w)
      for (const it of w.items) {
        const n = it.sets.filter(s => s.done).length,
          e = exOf(it.ex);
        if (n) {
          for (const m of e.main) o[m] = (o[m] || 0) + n;
          for (const m of e.side) o[m] = (o[m] || 0) + n / 2;
        }
      }
  }
  return o;
};
const better = (a, b) => !b || (a.w > 0 || b.w > 0 ? e1rm(a.w, a.r) > e1rm(b.w, b.r) + 1e-6 : a.r > b.r);
const bestOf = (ex, before = "9999") => {
  let b = null;
  for (const d of exDays()[ex] || [])
    if (d.day < before) for (const s of d.sets) if (better(s, b)) b = { w: s.w, r: s.r, day: d.day };
  return b;
};

/* ---- quick log: "bench 80x5x3", "squat 100 5,5,4", "pull ups 12", "run 5k 24:39", "yoga 45 min", "cycling 20 km 48:00" ---- */
const allEx = () =>
  Object.values(EX)
    .filter(e => !S().exercises[e.id])
    .concat(Object.values(S().exercises));
const norm = x =>
  x
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/s\b/g, "");
const findEx = (q, first = []) => {
  const n = norm(q);
  if (n.length < 2) return null;
  let best = null,
    top = 0;
  const words = n.split(" ");
  for (const e of allEx())
    for (const name of [e.name].concat(e.alias || [])) {
      const c = norm(name),
        sc =
          c === n
            ? 100
            : c.startsWith(n)
              ? 80
              : words.every(w => c.split(" ").some(v => v.startsWith(w)))
                ? 60
                : n.length > 3 && c.includes(n)
                  ? 40
                  : 0;
      const v = sc && sc + (first.includes(e.id) ? 15 : 0) - c.length / 50;
      if (v > top) {
        top = v;
        best = e;
      }
    }
  return best;
};
/* Seconds in "45", "45 min", "1h 20", "1.5 hours", "24:39" or "1:02:10". For a plain length, "1:30" is an hour and a half. */
function readSpan(text, plain) {
  const t = text.trim().replace(/^(?:for|in)\s+/, "");
  let m;
  if ((m = /^(?:(\d+):)?(\d{1,3}):(\d\d)$/.exec(t)))
    return plain && m[1] === undefined && +m[2] < 10
      ? m[2] * 3600 + m[3] * 60
      : +(m[1] || 0) * 3600 + m[2] * 60 + +m[3];
  if ((m = /^(\d+(?:\.\d+)?)\s*(?:h|hrs?|hours?)(?:\s*(\d{1,2})\s*(?:m|mins?|minutes?)?)?$/.exec(t)))
    return Math.round(m[1] * 3600) + +(m[2] || 0) * 60;
  if ((m = /^(\d+(?:\.\d+)?)\s*(?:m|mins?|minutes?)?$/.exec(t))) return Math.round(m[1] * 60);
  return 0;
}
function readFar(r, out, word) {
  const like = U.d === "mi" ? `${word} 3 mi 24:39` : `${word} 5k 24:39`,
    d = /(\d+(?:\.\d+)?)\s*(kms?|k|miles?|mi)?(?![\d:.])/.exec(r);
  if (!d) return { ...out, hint: `Add the distance and time, like ${like}` };
  const km = +d[1] * (/^mi/.test(d[2] || "") || (!d[2] && U.d === "mi") ? U.MI : 1),
    rest = r.slice(d.index + d[0].length),
    t = /(?:(\d+):)?(\d{1,3}):(\d\d)(?!\d)/.exec(rest),
    m =
      !t &&
      /\d+(?:\.\d+)?\s*(?:(?:h|hrs?|hours?)(?:\s*\d{1,2}\s*(?:m|mins?|minutes?)?)?|m|mins?|minutes?)\b/.exec(rest);
  let sec = t ? +(t[1] || 0) * 3600 + t[2] * 60 + +t[3] : m ? readSpan(m[0]) : 0;
  if (t && !t[1] && (km / sec) * 3600 > 100) sec *= 60; /* 20 km in 1:10 is an hour and ten */
  if (!(km > 0 && km <= 500)) return { ...out, hint: `Write it like ${like}` };
  if (!sec) return { ...out, hint: `Add the time, like ${word} ${d[0].trim()} 24:39` };
  return { ...out, ok: true, km, sec, hint: `${U.dist(km)} in ${D.mmss(sec)}, ${speed({ act: out.act, km, sec })}` };
}
/* Their own days that are logged by distance or time. on: the day that is open, so there "45 min" is enough. */
function quickDay(raw, first, on) {
  const low = raw.toLowerCase(),
    days = myDays()
      .filter(d => d.type !== "sets")
      .sort((a, b) => b.name.length - a.name.length);
  let d = days.find(x => low.startsWith(x.name.toLowerCase()) && !/^[\p{L}\p{N}]/u.test(raw.slice(x.name.length))),
    cut = d ? d.name.length : 0;
  if (!d && /^\d/.test(raw) && on && (on.type === "time" || on.type === "distance") && !on.lost) d = on;
  if (!d) {
    const m = /^([^\d]+)/.exec(low),
      n = m ? norm(m[1]) : "";
    d =
      n.length > 2 &&
      !/^(run|ran|running|jog|jogged)$/.test(n) &&
      !findEx(n, first) &&
      days.find(x => norm(x.name).startsWith(n));
    if (d) cut = m[1].length;
  }
  if (!d) return null;
  const r = low.slice(cut).trim(),
    word = d.own ? d.name.toLowerCase() : "run",
    out = { kind: d.type === "time" ? "time" : "run", name: d.own ? d.name : "Run", ...(d.own ? { act: d.id } : {}) };
  if (d.type === "distance") return readFar(r, out, word);
  if (!r) return { ...out, hint: `Add the minutes, like ${word} ${lasted((d.min || 45) * 60)}` };
  const sec = readSpan(r, true);
  return sec >= 1 && sec <= 86400
    ? { ...out, ok: true, sec, hint: lasted(sec) }
    : { ...out, hint: `Write it like ${word} 45 min` };
}
function quickLog(text, first, on) {
  const raw = text.trim(),
    eg = `${U.w === "lb" ? 185 : 80} x 5`;
  if (!raw) return { hint: "" };
  const mine = quickDay(raw, first, on);
  if (mine) return mine;
  /* an exercise of their own may be called "Running lunge" or "90 degree hold" */
  const whole = allEx().find(
    e =>
      /^(?:\d|run|ran|jog)/i.test(e.name) &&
      raw.toLowerCase().startsWith(e.name.toLowerCase()) &&
      !/\S/.test(raw.charAt(e.name.length)),
  );
  if (!whole && /^(?:run|ran|running|jog|jogged)\b/i.test(raw)) {
    return readFar(raw.replace(/^\w+\s*/, "").toLowerCase(), { kind: "run", name: "Run" }, "run");
  }
  const cut = whole ? whole.name.length : raw.search(/[\d+@]/),
    said = (cut < 0 ? raw : raw.slice(0, cut)).trim(),
    rest = (cut < 0 ? "" : raw.slice(cut))
      .toLowerCase()
      .replace(/[×*]/g, "x")
      .replace(/\s*reps?$/, "")
      .trim(),
    e = whole || findEx(said, first);
  if (!e)
    return {
      hint:
        said.length < 2
          ? `Start with the exercise, like bench ${eg}`
          : /^\d[\d.:]*\s*(h|m|km?|mi)/.test(rest)
            ? `Nothing called "${said}" yet. Create it as a custom day, and this logs it.`
            : `No exercise called "${said}". Add it with the button below.`,
    };
  const out = { kind: "sets", ex: e.id, name: e.name },
    body = e.type === "bodyweight",
    kg = (x, u) => (u ? (u[0] === "l" ? x * U.LB : +x) : U.toKg(+x)),
    N = "(\\d+(?:\\.\\d+)?)",
    UN = "\\s*(kgs?|lbs?)?",
    list = x =>
      x
        .split(/[\s,]+/)
        .filter(Boolean)
        .map(Number);
  const done = sets =>
    sets.length && sets.length <= 20 && sets.every(x => x.r >= 1 && x.r <= 1000 && x.w <= 1000)
      ? { ...out, ok: true, sets, hint: say(sets) }
      : { ...out, hint: "Those numbers look off. Check the weight, reps and sets." };
  const say = x => {
    const same = x.every(y => y.r === x[0].r),
      w = x[0].w ? ` at ${U.weight(x[0].w)}` : "";
    return x.length === 1
      ? w
        ? U.lift(x[0].w, x[0].r)
        : `${x[0].r} reps`
      : same
        ? `${x.length} sets of ${x[0].r}${w}`
        : `${x.length} sets of ${listText(x.map(y => String(y.r)))}${w}`;
  };
  const rep = (n, w, r) => Array.from({ length: Math.min(+n, 99) }, () => ({ w, r: +r }));
  let m;
  if (body && (m = /^\d+(?:[\s,]+\d+)*$/.exec(rest))) return done(list(rest).map(r => ({ w: 0, r })));
  if (body && (m = /^(\d+)\s*x\s*(\d+)$/.exec(rest))) return done(rep(m[2], 0, m[1]));
  if (body && !rest) return { ...out, hint: `Add the reps, like ${said} 12` };
  const load = rest.replace(/^\+\s*/, "");
  if ((m = new RegExp(`^${N}${UN}\\s*x\\s*(\\d+)\\s*x\\s*(\\d+)$`).exec(load)))
    return done(rep(m[4], kg(m[1], m[2]), m[3]));
  if ((m = new RegExp(`^(\\d+)\\s*x\\s*(\\d+)\\s*(?:@|at)\\s*${N}${UN}$`).exec(load)))
    return done(rep(m[1], kg(m[3], m[4]), m[2]));
  if ((m = new RegExp(`^${N}${UN}(?:\\s*x\\s*|\\s+(?:for\\s+)?)(\\d+(?:[\\s,]+\\d+)*)$`).exec(load)))
    return done(list(m[3]).map(r => ({ w: kg(m[1], m[2]), r })));
  if (!load) return { ...out, hint: `Add the weight and reps, like ${said} ${eg}` };
  if ((m = new RegExp(`^${N}${UN}\\s*x?$`).exec(load))) return { ...out, hint: `Add reps, like ${said} ${m[1]} x 5` };
  return { ...out, hint: `Write it like ${said} ${body ? "12" : eg}` };
}
/* The fastest time for each distance, and the longest session of each timed activity */
const farKey = r => `${r.act || ""}|${(Math.round(r.km * 10) / 10).toFixed(1)}`;
const runBest = memo(() => {
  const o = {};
  for (const k of Object.keys(S().days).sort())
    for (const r of (S().days[k].workout || { runs: [] }).runs) {
      const b = farKey(r);
      if (!o[b] || r.sec < o[b].sec) o[b] = { ...r, day: k };
    }
  return o;
});
const timeBest = memo(() => {
  const o = {};
  for (const k of Object.keys(S().days).sort())
    for (const r of (S().days[k].workout || {}).timed || []) {
      const b = r.act || "";
      if (!o[b] || r.sec > o[b].sec) o[b] = { ...r, day: k };
    }
  return o;
});
/* Pace for a run, speed for anything else */
const speed = r =>
  isRun(r) ? U.pace(r.km, r.sec) : `${U.trim(U.fromKm(r.km) / (r.sec / 3600), 1)} ${U.d === "mi" ? "mph" : "km/h"}`;
/* What goes on each side of the bar. Works in the unit on screen. */
const plateMath = (total, barW, unit) => {
  const have = unit === "lb" ? [45, 35, 25, 10, 5, 2.5] : [25, 20, 15, 10, 5, 2.5, 1.25],
    side = [];
  let left = (total - barW) / 2;
  for (const x of have)
    while (left >= x - 1e-6 && side.length < 20) {
      side.push(x);
      left -= x;
    }
  return { side, made: barW + 2 * sum(side), off: Math.max(0, left * 2) };
};

/* ---- goals. Numbers that count by themselves run from January 1 of the goal's year. ---- */
const goalList = memo(() => Object.values(S().goals).sort(byOrder));
const goalYear = g => Math.max(2027, D.parts(g.created)[0]);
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

/* ---- focus and the day score ---- */
const focusOn = k => sum(dayRec(k).focus || [], f => f.min);
const WEIGHTS = { blocks: 40, habits: 25, workout: 20, water: 15 };
/* parts: { blocks: 0..1 or null, ... }. A null part drops out and the rest are rescaled. */
const scoreFrom = parts => {
  let got = 0,
    of = 0;
  for (const p in WEIGHTS)
    if (parts[p] !== null && parts[p] !== undefined) {
      got += WEIGHTS[p] * clamp(parts[p], 0, 1);
      of += WEIGHTS[p];
    }
  return of ? Math.round((got / of) * 100) : null;
};
const dayParts = memo(k => {
  const b = blocksOn(k),
    hs = Object.values(S().habits).filter(
      x => (!x.archived || habitN(x, k) || (x.ended && k < x.ended)) && habitDue(x, k),
    ),
    w = workoutOn(k),
    goal = waterGoal(k);
  const type = dayType(w.split),
    did = trained(k);
  return {
    b: [b.filter(x => x.done).length, b.length],
    h: [hs.filter(x => habitDone(x, k)).length, hs.length],
    blocks: b.length ? b.filter(x => x.done).length / b.length : null,
    habits: hs.length ? hs.filter(x => habitDone(x, k)).length / hs.length : null,
    workout:
      isRest(w.split) || (type.lost && !w.total)
        ? did
          ? 1
          : null
        : type.type !== "sets"
          ? did
            ? 1
            : 0
          : w.total
            ? w.done / w.total
            : did
              ? 1
              : 0,
    water: goal > 0 ? waterOn(k) / goal : null,
  };
});
const dayUsed = k => {
  const p = dayParts(k),
    r = dayRec(k);
  return (
    p.blocks !== null || p.habits !== null || p.workout !== null || waterOn(k) > 0 || focusOn(k) > 0 || !!r.journal
  );
};
const scoreOn = memo(k => (k > D.today() || !dayUsed(k) ? null : scoreFrom(dayParts(k))));
