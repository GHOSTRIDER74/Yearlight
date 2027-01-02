/* ==================================================================
   STATE: the shape of everything the planner keeps, its versions, and
   the check that rebuilds it from a file nobody can trust
   2 added customDays, and workouts that are timed or have an activity.
   3 gave every goal its own year, and added years, settings.theme and
     the calendar id (ics) of imported blocks and repeats.
   ================================================================== */
const VERSION = 3;
const KEY = {
  real: "planner2027",
  demo: "planner2027.demo",
  test: "planner2027.test",
  clock: "planner2027.clock",
  quick: "planner2027.quick",
}[MODE];

const blankState = () => ({
  v: VERSION,
  rev: 0,
  savedAt: 0,
  profile: { name: "", created: null },
  settings: {
    weight: "kg",
    distance: "km",
    volume: "ml",
    clock: "12",
    wake: 420,
    lunchA: 780,
    lunchB: 840,
    dinnerA: 1200,
    dinnerB: 1260,
    bed: 1380,
    water: 2500,
    rest: 120,
    still: false,
    chime: true,
    bar: 20,
    focusLen: 50,
    breakLen: 10,
    sound: "none",
    volumeLevel: 0.5,
    keys: true,
    theme: "dark",
  },
  blocks: {},
  later: {},
  repeats: {},
  days: {},
  habits: {},
  goals: {},
  templates: {},
  exercises: {},
  plans: {},
  customDays: {},
  weekPlans: [],
  timers: {},
  years: {} /* "2027": { asked: the look back was shown, show: what they put on the picture of that year } */,
});
/* One step for every version since the first, so older data and older exports still open */
const MIGRATE = {
  1: x => ({ ...x, customDays: {} }),
  /* Version 2 showed every goal under 2027, or under the year it was written in if that was later. It keeps that year. */
  2: x => {
    const goals = {};
    for (const [id, g] of Object.entries(isObj(x.goals) ? x.goals : {}))
      goals[id] = isObj(g) ? { ...g, year: Math.max(2027, D.valid(g.created) ? D.parts(g.created)[0] : 0) } : g;
    return { ...x, goals, years: {} };
  },
};
const upgrade = x => {
  while (x.v < VERSION) {
    const v = Math.max(1, Math.floor(x.v));
    x = { ...MIGRATE[v](x), v: v + 1 };
  }
  return x;
};

/* Rebuilds a state from untrusted JSON, keeping only known fields of the right type. */
const sanitize = (() => {
  const S = (x, max = 400) => (typeof x === "string" ? x.slice(0, max) : typeof x === "number" ? String(x) : "");
  const N = (x, a, b, d) => (typeof x === "number" && isFinite(x) ? clamp(x, a, b) : d);
  const I = (x, a, b, d) => {
    const n = N(x, a, b, d);
    return typeof n === "number" ? Math.round(n) : n;
  };
  const list = (x, f) => (Array.isArray(x) ? x : []).map(f).filter(Boolean);
  const map = (x, f) => {
    const o = {};
    if (isObj(x))
      for (const k of Object.keys(x)) {
        if (k === "__proto__") continue;
        const v = isObj(x[k]) ? f(x[k], k) : null;
        if (v) o[k] = v;
      }
    return o;
  };
  const days = x => [...new Set(list(x, d => I(d, 1, 7, null)))].sort();
  const T = x => N(x, 0, 9e15, 0);
  const opt = (o, k, v) => {
    if (v !== undefined && v !== null && v !== "" && v !== false) o[k] = v;
    return o;
  };
  const span = (b, o) => {
    o.start = I(b.start, 0, 1435, 540);
    o.end = I(b.end, 5, 1440, 570);
    if (o.end <= o.start) o.end = Math.min(1440, o.start + 15);
    return o;
  };
  const workout = w => {
    if (!isObj(w)) return null;
    const o = {
      split: S(w.split, 40),
      items: list(w.items, it =>
        isObj(it) && it.ex
          ? opt(
              {
                ex: S(it.ex, 60),
                reps: I(it.reps, 1, 1000, 8),
                sets: list(it.sets, s =>
                  isObj(s)
                    ? opt({ w: N(s.w, 0, 2000, 0), r: I(s.r, 0, 10000, 0), done: !!s.done }, "at", T(s.at))
                    : null,
                ),
              },
              "note",
              S(it.note, 200),
            )
          : null,
      ),
      runs: list(w.runs, r =>
        isObj(r) && r.km > 0 && r.sec > 0
          ? opt({ km: N(r.km, 0.01, 1000, 1), sec: N(r.sec, 1, 864000, 60), at: T(r.at) }, "act", S(r.act, 40))
          : null,
      ),
    };
    const timed = list(w.timed, r =>
      isObj(r) && r.sec > 0 ? opt({ sec: N(r.sec, 1, 864000, 60), at: T(r.at) }, "act", S(r.act, 40)) : null,
    );
    if (timed.length) o.timed = timed;
    opt(o, "startedAt", T(w.startedAt));
    opt(o, "finishedAt", T(w.finishedAt));
    opt(o, "swapped", !!w.swapped);
    return o;
  };
  const day = d => {
    const o = {};
    const water = list(d.water, w =>
      isObj(w) && N(w.ml, 1, 10000, 0) ? { ml: N(w.ml, 1, 10000, 0), at: T(w.at) } : null,
    );
    if (water.length) o.water = water;
    opt(o, "goal", N(d.goal, 100, 20000, null));
    const hb = map(d.habits, x => {
      const n = N(x.n, 0, 100000, 0);
      return n || x.skip ? opt({ n }, "skip", !!x.skip) : null;
    });
    if (Object.keys(hb).length) o.habits = hb;
    const w = workout(d.workout);
    if (w) o.workout = w;
    opt(o, "split", S(d.split, 40));
    const f = list(d.focus, x =>
      isObj(x) && N(x.min, 0.1, 1440, 0)
        ? opt(
            opt(opt({ min: N(x.min, 0.1, 1440, 1), at: T(x.at) }, "label", S(x.label, 200)), "id", S(x.id, 40)),
            "bid",
            S(x.bid, 80),
          )
        : null,
    );
    if (f.length) o.focus = f;
    if (isObj(d.journal)) {
      const j = {};
      opt(j, "mood", I(d.journal.mood, 1, 5, null));
      opt(j, "energy", I(d.journal.energy, 1, 5, null));
      opt(j, "highlight", S(d.journal.highlight, 1000));
      opt(j, "text", S(d.journal.text, 100000));
      if (Object.keys(j).length) o.journal = opt(j, "at", T(d.journal.at));
    }
    for (const k of ["party", "asked", "closed", "quiet", "reviewed"]) opt(o, k, !!d[k]);
    opt(o, "change", S(d.change, 1000));
    return Object.keys(o).length ? o : null;
  };
  return raw => {
    const o = blankState(),
      d = o.settings,
      s = isObj(raw.settings) ? raw.settings : {};
    o.rev = I(raw.rev, 0, 9e15, 0);
    o.savedAt = T(raw.savedAt);
    if (isObj(raw.profile)) {
      o.profile.name = S(raw.profile.name, 60);
      o.profile.created = D.valid(raw.profile.created) ? raw.profile.created : null;
    }
    const pick = (k, a) => {
      if (a.includes(s[k])) d[k] = s[k];
    };
    pick("weight", ["kg", "lb"]);
    pick("distance", ["km", "mi"]);
    pick("volume", ["ml", "oz"]);
    pick("clock", ["12", "24"]);
    pick("sound", ["none", "rain", "wind", "brown", "waves"]);
    pick("theme", ["auto", "light", "dark"]);
    for (const k of ["wake", "lunchA", "lunchB", "dinnerA", "dinnerB", "bed"]) d[k] = I(s[k], 0, 1440, d[k]);
    d.water = N(s.water, 100, 20000, d.water);
    d.rest = I(s.rest, 5, 1800, d.rest);
    d.bar = N(s.bar, 0, 100, d.bar);
    d.focusLen = I(s.focusLen, 1, 600, d.focusLen);
    d.breakLen = I(s.breakLen, 1, 120, d.breakLen);
    d.volumeLevel = N(s.volumeLevel, 0, 1, d.volumeLevel);
    d.still = !!s.still;
    d.chime = s.chime !== false;
    d.keys = s.keys !== false;
    o.blocks = map(raw.blocks, (b, id) => {
      if (!D.valid(b.day)) return null;
      const r = span(b, { id, title: S(b.title) || "Block", day: b.day, done: !!b.done });
      opt(r, "rid", S(b.rid, 40));
      opt(r, "gone", !!b.gone);
      opt(r, "sent", !!b.sent);
      opt(r, "doneAt", T(b.doneAt));
      opt(r, "orig", D.valid(b.orig) ? b.orig : null);
      opt(r, "ics", S(b.ics, 300));
      return r;
    });
    o.later = map(raw.later, (b, id) => ({
      id,
      title: S(b.title) || "Task",
      len: I(b.len, 5, 1440, 30),
      order: N(b.order, 0, 9e15, 0),
    }));
    o.repeats = map(raw.repeats, (b, id) => {
      if (!D.valid(b.from)) return null;
      const r = span(b, {
        id,
        title: S(b.title) || "Block",
        type: ["daily", "weekdays", "days"].includes(b.type) ? b.type : "daily",
        from: b.from,
      });
      if (r.type === "days") {
        r.days = days(b.days);
        if (!r.days.length) return null;
      }
      opt(r, "ics", S(b.ics, 300));
      return opt(r, "until", D.valid(b.until) ? b.until : null);
    });
    if (isObj(raw.days))
      for (const k of Object.keys(raw.days))
        if (D.valid(k) && isObj(raw.days[k])) {
          const v = day(raw.days[k]);
          if (v) o.days[k] = v;
        }
    o.habits = map(raw.habits, (b, id) => {
      const rules = list(b.rules, r =>
        isObj(r) && D.valid(r.from)
          ? {
              from: r.from,
              type: ["daily", "days", "weekly"].includes(r.type) ? r.type : "daily",
              days: days(r.days),
              n: I(r.n, 1, 7, 3),
              target: N(r.target, 0.01, 100000, 1),
            }
          : null,
      ).sort((a, c) => (a.from < c.from ? -1 : 1));
      if (!rules.length) return null;
      for (const r of rules) if (r.type === "days" && !r.days.length) r.type = "daily";
      const h = opt(
        {
          id,
          name: S(b.name, 120) || "Habit",
          unit: S(b.unit, 40),
          order: N(b.order, 0, 9e15, 0),
          created: D.valid(b.created) ? b.created : rules[0].from,
          rules,
        },
        "archived",
        !!b.archived,
      );
      if (h.archived && D.valid(b.ended)) h.ended = b.ended;
      return h;
    });
    o.goals = map(raw.goals, (b, id) => {
      const r = {
        id,
        name: S(b.name, 200) || "Goal",
        why: S(b.why, 4000),
        steps: list(b.steps, t =>
          isObj(t) ? { id: S(t.id, 40) || uid(), text: S(t.text, 400), done: !!t.done } : null,
        ),
        target: N(b.target, 0.01, 1e9, null),
        unit: S(b.unit, 60),
        count: /^(none|workouts|distance|focus|habit:.+)$/.test(b.count) ? b.count : "none",
        manual: N(b.manual, 0, 1e9, 0),
        month: I(b.month, 1, 12, null),
        order: N(b.order, 0, 9e15, 0),
      };
      const made = D.valid(b.created) ? b.created : null;
      r.year = I(b.year, 2000, 2100, clamp(D.parts(made || D.today())[0], 2000, 2100));
      r.created = made || `${r.year}-01-01`;
      opt(r, "from", S(b.from, 40)); /* the goal of an earlier year that this one carries on */
      return opt(r, "doneAt", T(b.doneAt));
    });
    if (isObj(raw.years))
      for (const y of Object.keys(raw.years))
        if (/^2[01]\d\d$/.test(y) && isObj(raw.years[y])) {
          const r = opt({}, "asked", !!raw.years[y].asked);
          if (Array.isArray(raw.years[y].show)) r.show = list(raw.years[y].show, x => S(x, 40)).slice(0, 40);
          if (Object.keys(r).length) o.years[y] = r;
        }
    o.templates = map(raw.templates, (b, id) => ({
      id,
      name: S(b.name, 80) || "Week",
      at: T(b.at),
      blocks: list(b.blocks, x =>
        isObj(x) ? span(x, { dow: I(x.dow, 1, 7, 1), title: S(x.title) || "Block" }) : null,
      ),
    }));
    o.exercises = map(raw.exercises, (b, id) => ({
      id,
      name: S(b.name, 80) || "Exercise",
      type: ["barbell", "dumbbell", "machine", "bodyweight"].includes(b.type) ? b.type : "machine",
      main: list(b.main, m => S(m, 20)),
      side: list(b.side, m => S(m, 20)),
    }));
    const todo = b =>
      list(b.items, x =>
        isObj(x) && x.ex ? { ex: S(x.ex, 60), sets: I(x.sets, 1, 20, 3), reps: I(x.reps, 1, 1000, 8) } : null,
      );
    o.plans = map(raw.plans, b => ({ items: todo(b) }));
    o.customDays = map(raw.customDays, (b, id) => {
      if (id.length > 40 || Object.hasOwn(BUILTIN, id)) return null;
      const type = ["sets", "distance", "time"].includes(b.type) ? b.type : "sets";
      const r = {
        id,
        name: S(b.name, 40).trim() || "My day",
        type,
        order: N(b.order, 0, 9e15, 0),
        items: type === "sets" ? todo(b) : [],
      };
      if (type === "distance") {
        opt(r, "km", N(b.km, 0.01, 1000, null));
        opt(r, "run", !!b.run);
      }
      if (type !== "sets") opt(r, "min", N(b.min, 1, 1440, null));
      return opt(r, "gone", D.valid(b.gone) ? b.gone : null);
    });
    o.weekPlans = list(raw.weekPlans, w => {
      if (!isObj(w) || !D.valid(w.from) || !isObj(w.map)) return null;
      const m = {};
      for (let i = 1; i <= 7; i++) m[i] = S(w.map[i], 40) || "rest";
      return { from: w.from, map: m };
    }).sort((a, b) => (a.from < b.from ? -1 : 1));
    if (isObj(raw.timers)) {
      const r = raw.timers.rest,
        f = raw.timers.focus;
      if (isObj(r) && T(r.endsAt))
        o.timers.rest = opt({ endsAt: T(r.endsAt), dur: N(r.dur, 1000, 36e5, 12e4) }, "rang", !!r.rang);
      if (isObj(f) && T(f.startedAt))
        o.timers.focus = opt(
          opt(
            opt(
              {
                id: S(f.id, 40) || uid(),
                kind: f.kind === "break" ? "break" : "focus",
                dur: N(f.dur, 1000, 864e5, 3e6),
                startedAt: T(f.startedAt),
                acc: N(f.acc, 0, 864e5, 0),
                running: !!f.running,
                day: D.valid(f.day) ? f.day : D.at(T(f.startedAt)).day,
              },
              "label",
              S(f.label, 200),
            ),
            "bid",
            S(f.bid, 80),
          ),
          "own",
          S(f.own, 40),
        );
    }
    return o;
  };
})();
const looksLikeState = x =>
  isObj(x) && typeof x.v === "number" && isObj(x.days) && isObj(x.blocks) && isObj(x.settings);
