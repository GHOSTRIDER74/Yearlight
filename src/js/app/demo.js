/* ==================================================================
   DEMO: a made-up planner for ?demo, under its own storage key. It always
   lives in the current year: every day from the Monday of the week with
   January 1 up to today, after a lighter year before it to compare with.
   The same date gives the same sample every time.
   ================================================================== */
const DEMO_TRIP = [97, 102]; /* a week away in April, counted in days from the first one */
const demoYear = () => D.parts(D.today())[0];
const demoFirst = y => D.monday(`${y}-01-01`);
/* Alex began in the second week of last January, so no third year shows up */
const demoBegan = y => D.add(demoFirst(y - 1), 7);
function demoState() {
  let seed = 20270616; /* only a number to start the luck from, not a date */
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    chance = p => rnd() < p,
    pick = a => a[Math.floor(rnd() * a.length)],
    between = (a, b) => a + (b - a) * rnd(),
    r5 = (a, b) => Math.round(between(a, b) / 5) * 5;
  const st = blankState(),
    today = D.today(),
    y = demoYear(),
    first = demoFirst(y),
    began = demoBegan(y),
    all = D.range(first, today),
    /* The week turns so that June 16, the day the sample opens on, is always a leg day */
    turn = D.dow(`${y}-06-16`) - 3,
    onDow = w => ((w - 1 + turn + 7) % 7) + 1,
    week = Object.fromEntries(Object.entries(STARTER).map(([w, x]) => [onDow(+w), x])),
    yogaDay = onDow(7),
    /* Nothing of today may have happened later than the clock says. In the afternoon that leaves out nothing. */
    past = min => min <= Clock.min();
  let id = 0;
  const nid = p => p + (++id).toString(36);
  st.profile = { name: "Alex", created: began };
  st.weekPlans = [{ from: first, map: week }];
  st.settings.sound = "rain";
  const rule = (type, o) => [{ from: first, type, days: [], n: 3, target: 1, ...o }],
    habit = (key, name, order, rules, unit = "") => {
      st.habits[key] = { id: key, name, unit, order, created: first, rules };
    };
  habit("read", "Read", 1, rule("daily", { target: 20 }), "pages");
  habit("walk", "Walk outside", 2, rule("daily"));
  habit("stretch", "Stretch", 3, rule("days", { days: [1, 3, 5] }));
  habit("cook", "Cook at home", 4, rule("weekly", { n: 4 }));
  const start = {
      bench: 62.5,
      ohp: 37.5,
      incline: 20,
      lateral: 8,
      pushdown: 25,
      pullup: 0,
      row: 55,
      cablerow: 50,
      facepull: 20,
      curl: 12,
      squat: 80,
      rdl: 70,
      legpress: 120,
      legcurl: 35,
      calfraise: 60,
    },
    gain = {
      bench: 20,
      ohp: 10,
      incline: 8,
      lateral: 3,
      pushdown: 10,
      row: 17.5,
      cablerow: 15,
      facepull: 7.5,
      curl: 5,
      squat: 32.5,
      rdl: 27.5,
      legpress: 60,
      legcurl: 12.5,
      calfraise: 30,
    },
    plate = x => Math.round(x / 2.5) * 2.5;
  const good = [
      "Bench finally moved. Felt strong all evening.",
      "Long walk by the river with Sam after lunch.",
      "Shipped the thing I had been avoiding for two weeks.",
      "Cooked the good pasta. Ate it on the balcony.",
      "Slept eight hours and it showed.",
      "Dad laughed so hard on the phone he had to put it down.",
      "Two hours of quiet work before anyone was awake.",
      "Ran the hill without stopping.",
      "Finished the book in one sitting.",
      "Said no to a meeting and nobody minded.",
    ],
    fine = [
      "An ordinary day, done on time.",
      "Rain, laundry, one good conversation.",
      "Got the small things out of the way.",
      "Slow start, decent finish.",
      "Too many tabs, but the report is out.",
      "Coffee with Maya between meetings.",
    ],
    hard = [
      "Slept badly and it followed me around.",
      "Everything took twice as long.",
      "Skipped training, watched the rain.",
      "Snapped at someone who did not deserve it. Said sorry.",
      "Too much screen, not enough air.",
    ];
  const more = [
    "Want to keep mornings free of the phone, it changes the whole day.",
    "The first hour is still the best hour.",
    "Note to self: eat before the afternoon slump, not during it.",
    "Thinking about the trip in September. Should look at trains.",
    "It helps to write the plan the night before.",
    "Less coffee after three.",
  ];
  const DAYS = {
    1: ["Deep work 540 660", "Team meeting 690 735", "Email and admin 840 885"],
    2: ["Deep work 540 690", "One to one with Maya 780 810", "Write the report 840 930"],
    3: ["Deep work 540 720", "Dentist 855 885", "Call the landlord 960 975", "Groceries 1200 1230"],
    4: ["Deep work 540 660", "Design review 840 900", "Dinner with Sam 1200 1290"],
    5: ["Deep work 540 690", "Plan next week 960 990"],
    6: ["Clean the flat 600 660", "Farmers market 690 750"],
    7: ["Call Dad 1020 1035", "Prep lunches 1080 1140"],
  };
  const gym = { legs: "Leg day", push: "Push day", pull: "Pull day", run: "Run" };
  /* One day of their own: yoga on a rest day since April. Its luck comes from its own seed, so the rest of the sample stays as it was. */
  let luck = 7;
  const yoga = D.add(first, 98);
  if (yoga <= today) {
    st.customDays.yoga = { id: "yoga", name: "Yoga", type: "time", order: 1, items: [], min: 45 };
    st.weekPlans.push({ from: yoga, map: { ...week, [yogaDay]: "yoga" } });
  }
  all.forEach((k, i) => {
    const w = D.dow(k),
      now = k === today,
      split = week[w],
      p = i <= 170 ? i / 170 : 1 + (i - 170) / 900 /* half a year of quick gains, then slow ones */,
      d = {},
      trip = i >= DEMO_TRIP[0] && i <= DEMO_TRIP[1],
      form = trip ? 0.3 : clamp(0.5 + p * 0.16 + 0.16 * Math.sin(i / 9) + between(-0.34, 0.3), 0.08, 0.96),
      put = (title, a, b, done) => {
        const x = nid("b");
        st.blocks[x] = { id: x, title, day: k, start: a, end: b, done, ...(done ? { doneAt: D.ms(k, b) } : {}) };
      };
    const trains = split !== "rest" && (now || chance(trip ? 0 : 0.56 + form * 0.42));
    if (!trip)
      for (const x of DAYS[w]) {
        if (w < 6 && !now && chance(0.12)) continue;
        const m = /^(.+) (\d+) (\d+)$/.exec(x);
        if (!(now && m[1] === "Dentist"))
          put(m[1], +m[2], +m[3], now ? +m[3] <= 980 && past(+m[3]) : chance(form + (m[2] < 720 ? 0.14 : -0.06)));
      }
    if (split !== "rest" && !trip)
      put(gym[split], now ? 1050 : w > 5 ? 480 : 420, now ? 1125 : (w > 5 ? 480 : 420) + 60, !now && trains);
    if (now || (chance(0.7) && !trip)) put("Read before bed", 1350, 1380, !now && chance(form));
    const cups = now ? 7 : Math.round(between(3, 6.4) + form * 4),
      water = [];
    for (let c = 0; c < cups; c++) water.push({ ml: chance(0.2) ? 500 : 250, at: D.ms(k, 480 + c * 75) });
    d.water = now ? water.filter((_, c) => past(480 + c * 75)) : water;
    d.goal = 2500;
    const h = {};
    if (now && past(600)) {
      h.read = { n: 8 };
      h.walk = { n: 1 };
      h.stretch = { n: 1 };
    } else if (now) {
      /* too early for any habit */
    } else if (trip) {
      h.walk = { n: 1 };
      h.read = { n: 0, skip: true };
      h.stretch = { n: 0, skip: true };
    } else {
      const n = chance(form + 0.12) ? 20 + Math.floor(rnd() * 14) : Math.floor(rnd() * 18);
      if (n) h.read = { n };
      if (chance(form + 0.1)) h.walk = { n: 1 };
      if ([1, 3, 5].includes(w) && chance(form + 0.1)) h.stretch = { n: 1 };
      if (chance(0.62)) h.cook = { n: 1 };
    }
    d.habits = h;
    if (trains && split === "run") {
      const km = Math.round((3.6 + p * 4.6 + (w === 7 ? 2.2 : 0) + between(-0.6, 0.6)) * 10) / 10;
      d.workout = {
        split,
        items: [],
        runs: [{ km, sec: Math.round(km * (352 - p * 48 + between(-9, 9))), at: D.ms(k, 480) }],
      };
    } else if (trains && (!now || past(1059))) {
      let n = 0;
      d.workout = {
        split,
        runs: [],
        startedAt: D.ms(k, now ? 1052 : 425),
        items: PLANS[split].items.map(x => {
          const kg =
            x.ex === "pullup" ? 0 : plate(start[x.ex] + (gain[x.ex] || 0) * Math.min(1, p * 1.05 + (now ? 0.02 : 0)));
          return {
            ex: x.ex,
            reps: x.reps,
            sets: Array.from({ length: x.sets }, () => {
              const on = now ? n < 2 : chance(0.95);
              n++;
              return {
                w: kg,
                r: on && !now && chance(0.14) ? x.reps - 1 : x.reps,
                done: on,
                ...(on ? { at: D.ms(k, (now ? 1052 : 425) + n * 3) } : {}),
              };
            }),
          };
        }),
      };
      if (!now) d.workout.finishedAt = D.ms(k, 480);
    }
    if (now || (w < 6 && !trip && chance(0.86))) {
      const n = now ? 2 : 1 + Math.floor(rnd() * 3),
        f = [];
      for (let c = 0; c < n; c++)
        if (!now || past(650 + c * 80 + 40))
          f.push({ min: pick([25, 50, 50, 90]), at: D.ms(k, 600 + c * 80), id: nid("f"), label: "Deep work" });
      d.focus = f;
    }
    if (!now && (chance(0.68) || i > all.length - 4)) {
      const mood = clamp(
          Math.round(
            2.35 +
              form * 1.3 +
              (trains ? 0.75 : 0) +
              (sum(d.focus || [], f => f.min) >= 60 ? 0.25 : 0) +
              (trip ? 1.4 : 0) +
              between(-0.95, 0.95),
          ),
          1,
          5,
        ),
        energy = clamp(Math.round(2 + form * 1.7 + (trains ? 0.3 : 0) + between(-1, 1)), 1, 5);
      d.journal = {
        mood,
        energy,
        highlight: trip
          ? pick([
              "Swam before breakfast. The water was freezing and perfect.",
              "Got lost in the old town on purpose.",
              "Read on the train with my feet up.",
              "Grilled fish, no plans, early night.",
            ])
          : pick(mood > 3 ? good : mood === 3 ? fine : hard),
        at: D.ms(k, 1305),
      };
      if (chance(0.45)) d.journal.text = pick(more);
    }
    if (w === 7 && !now) {
      d.reviewed = true;
      d.change = pick([
        "Phone stays out of the bedroom",
        "Lunch away from the desk",
        "Start deep work before opening email",
        "Two early nights",
        "Groceries on Saturday, not Sunday night",
      ]);
    }
    if (!now) d.closed = true;
    st.days[k] = d;
    if (w === yogaDay && k >= yoga && !now && !trip) {
      luck = (luck * 48271) % 2147483647;
      const on = luck % 10 < 8,
        x = nid("y"),
        from = w > 5 ? 525 : 1080; /* on a weekday it has to wait for the evening */
      st.blocks[x] = {
        id: x,
        title: "Yoga",
        day: k,
        start: from,
        end: from + 45,
        done: on,
        ...(on ? { doneAt: D.ms(k, from + 45) } : {}),
      };
      if (on)
        d.workout = {
          split: "yoga",
          items: [],
          runs: [],
          timed: [{ sec: [2700, 2700, 3600, 1800][luck % 4], at: D.ms(k, from + 45), act: "yoga" }],
          finishedAt: D.ms(k, from + 46),
        };
    }
  });
  /* Goals are as far along as the year is */
  const share = Math.min(1, all.length / 171),
    steps = a =>
      a.map((x, i) => ({ id: "s" + i, text: x.replace("*", ""), done: x[0] === "*" && i < Math.ceil(share * 3) })),
    goal = (key, name, order, o) => {
      st.goals[key] = {
        id: key,
        name,
        why: "",
        steps: [],
        target: null,
        unit: "",
        count: "none",
        manual: 0,
        month: null,
        year: y,
        order,
        created: first,
        ...o,
      };
    };
  goal("hut", "Walk from hut to hut in the Alps", 1, {
    why: "Five days with only what fits in a rucksack. I have wanted this since the photo in Dad's hallway.",
    steps: steps(["*Choose the route", "*Walk 20 km in one day", "*Break in the new boots", "Book the four huts"]),
    month: 7,
    from: "hut0",
  });
  goal("run", "Run 600 km", 2, {
    steps: steps([
      "*Run 5 km without stopping",
      "*Run before work once a week",
      "Run 15 km",
      "Run along the whole river",
    ]),
    target: 600,
    count: "distance",
    month: 10,
  });
  goal("books", "Read 24 books", 3, {
    target: 24,
    unit: "books",
    manual: Math.min(24, Math.round((11 * all.length) / 171)),
    month: 12,
  });
  goal("train", "150 workouts", 4, { target: 150, count: "workouts", month: 12 });
  goal("trip", "Take Mum to Lisbon", 5, {
    steps: steps(["*Pick the week", "Book the train", "Find a place near the river"]),
    month: 9,
  });
  [
    ["Fix the bike light", 15],
    ["Renew passport", 30],
    ["Birthday present for Maya", 30],
  ].forEach(([title, len], i) => {
    const x = nid("l");
    st.later[x] = { id: x, title, len, order: i };
  });
  const tomorrow = D.add(today, 1),
    rep = nid("r");
  st.repeats[rep] = { id: rep, title: "Stand-up", start: 570, end: 585, type: "weekdays", from: tomorrow };
  [
    ["Deep work", 1, 600, 720],
    ["Design review", 1, 840, 900],
    ["Dinner with Sam", 1, 1200, 1290],
    ["Push day", 2, 420, 480],
    ["Plan next week", 2, 960, 990],
    ["Long run", 3, 480, 555],
    ["Call Dad", 4, 1020, 1035],
  ].forEach(([title, n, a, b]) => {
    const x = nid("b");
    st.blocks[x] = { id: x, title, day: D.add(today, n), start: a, end: b, done: false };
  });
  st.templates.normal = {
    id: "normal",
    name: "Normal week",
    at: D.ms(first, 600),
    blocks: [1, 2, 3, 4, 5]
      .map(dow => ({ dow, title: "Deep work", start: 540, end: 660 }))
      .concat([
        { dow: 6, title: "Farmers market", start: 690, end: 750 },
        { dow: 7, title: "Call Dad", start: 1020, end: 1035 },
      ]),
  };
  demoBefore(st, y);
  return st;
}
/* The year before: fewer habits, lighter weights and shorter runs, and many days with nothing at all. No blocks, and only
   a line here and there, so the sample stays small. Its luck is its own, so the current year does not depend on it. */
function demoBefore(st, y) {
  let seed = 48271;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    chance = p => rnd() < p,
    first = demoBegan(y),
    days = D.range(first, D.add(demoFirst(y), -1)),
    before = String(y - 1),
    today = D.today();
  st.weekPlans.unshift({
    from: first,
    map: { 1: "push", 2: "rest", 3: "pull", 4: "rest", 5: "rest", 6: "run", 7: "rest" },
  });
  for (const [id, r] of [
    ["read", { type: "daily", n: 3, target: 10 }],
    ["walk", { type: "daily", n: 3, target: 1 }],
    ["cook", { type: "weekly", n: 2, target: 1 }],
  ]) {
    st.habits[id].created = first;
    st.habits[id].rules.unshift({ from: first, days: [], ...r });
  }
  const lines = [
    "First warm evening. Sat outside until dark.",
    "Tidied one drawer and felt like a new person.",
    "A slow day, and that was fine.",
    "Lunch with Maya. We talked about the mountains again.",
    "Tired, but I went for the run anyway.",
    "Found the old photos and called Dad.",
  ];
  days.forEach((k, i) => {
    const p = i / days.length,
      w = D.dow(k),
      split = st.weekPlans[0].map[w],
      twin = k.slice(5) === today.slice(5); /* a year ago today always has something in it */
    if (!twin && !chance(0.62 + p * 0.14)) return;
    const d = {
      goal: 2500,
      water: [{ ml: 1250 + 250 * Math.floor(rnd() * (3 + p * 3)), at: D.ms(k, 1080) }],
      habits: {},
    };
    if (chance(0.45 + p * 0.15)) d.habits.read = { n: 10 + Math.floor(rnd() * 12) };
    if (chance(0.5)) d.habits.walk = { n: 1 };
    if (chance(0.3)) d.habits.cook = { n: 1 };
    if (split !== "rest" && chance(0.72)) {
      const at = D.ms(k, 1110);
      if (split === "run") {
        const km = Math.round((2.4 + p * 1.6 + rnd()) * 10) / 10;
        d.workout = { split, items: [], runs: [{ km, sec: Math.round(km * (392 - p * 34)), at }] };
      } else {
        const lifts =
          split === "push"
            ? [
                ["bench", 47.5, 5],
                ["ohp", 27.5, 6],
              ]
            : [
                ["row", 40, 8],
                ["curl", 8, 12],
              ];
        d.workout = {
          split,
          runs: [],
          finishedAt: at,
          items: lifts.map(([ex, kg, reps]) => ({
            ex,
            reps,
            sets: Array.from({ length: 3 }, () => ({
              w: Math.round((kg * (1 + p * 0.25)) / 2.5) * 2.5,
              r: reps,
              done: true,
              at,
            })),
          })),
        };
      }
    }
    if (w < 6 && chance(0.5))
      d.focus = [{ min: chance(0.5) ? 25 : 50, at: D.ms(k, 600), id: "o" + i, label: "Deep work" }];
    if (twin || chance(0.5)) {
      d.journal = {
        mood: clamp(Math.round(2.6 + p * 0.5 + (d.workout ? 0.5 : 0) + rnd() * 1.6 - 0.8), 1, 5),
        at: D.ms(k, 1290),
      };
      if (twin || chance(0.35)) d.journal.highlight = lines[Math.floor(rnd() * lines.length)];
    }
    st.days[k] = d;
  });
  const goal = (id, name, order, o) => {
      st.goals[id] = {
        id,
        name,
        why: "",
        steps: [],
        target: null,
        unit: "",
        count: "none",
        manual: 0,
        month: null,
        year: y - 1,
        order,
        created: first,
        ...o,
      };
    },
    step = (id, text, done) => ({ id, text, done });
  goal("hut0", "Walk from hut to hut in the Alps", 1, {
    steps: [
      step("a", "Ask Sam how it was", true),
      step("b", "Choose the route", false),
      step("c", "Book the huts", false),
    ],
    month: 11,
  });
  goal("books0", "Read 12 books", 2, { target: 12, unit: "books", manual: 12, month: 12 });
  goal("run0", "Run 80 km", 3, { target: 80, count: "distance", month: 12 });
  st.years[before] = { asked: true }; /* the sample opens on its own day, not on a look back */
}
/* True when there is no sample yet, or the one kept in this browser was made for another day. Someone who has put their own
   name in is using it for something else, so theirs stays. */
function demoStale() {
  const s = S();
  if (!s.profile.created) return true;
  if (s.profile.name !== "Alex") return false;
  const end = Object.keys(s.days)
    .filter(k => s.days[k].closed)
    .sort()
    .pop();
  return s.profile.created !== demoBegan(demoYear()) || (!!end && Math.abs(D.diff(end, D.today())) > 2);
}
const loadDemo = () => {
  Store.wipe();
  Store.replace(sanitize(demoState()), "Sample");
};
