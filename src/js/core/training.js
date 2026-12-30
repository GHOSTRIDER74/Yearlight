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

