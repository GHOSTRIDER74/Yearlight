/* ==================================================================
   DEMO: a made-up half year for ?demo, under its own storage key
   ================================================================== */
function demoState() {
  let seed = 20270616;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    chance = p => rnd() < p,
    pick = a => a[Math.floor(rnd() * a.length)],
    between = (a, b) => a + (b - a) * rnd(),
    r5 = (a, b) => Math.round(between(a, b) / 5) * 5;
  const st = blankState(),
    today = D.today(),
    first = "2026-12-28",
    all = D.range(first, today);
  let id = 0;
  const nid = p => p + (++id).toString(36);
  st.profile = { name: "Alex", created: first };
  st.weekPlans = [{ from: first, map: { ...STARTER } }];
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
  /* One day of their own: yoga on Saturdays since April. Its luck comes from its own seed, so the rest of the sample stays as it was. */
  let luck = 7;
  const yoga = "2027-04-05";
  st.customDays.yoga = { id: "yoga", name: "Yoga", type: "time", order: 1, items: [], min: 45 };
  st.weekPlans.push({ from: yoga, map: { ...STARTER, 6: "yoga" } });
  all.forEach((k, i) => {
    const w = D.dow(k),
      now = k === today,
      split = STARTER[w],
      p = i / 170,
      d = {},
      trip = i > 96 && i < 103,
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
          put(m[1], +m[2], +m[3], now ? +m[3] <= 980 : chance(form + (m[2] < 720 ? 0.14 : -0.06)));
      }
    if (split !== "rest" && !trip)
      put(gym[split], now ? 1050 : w > 5 ? 480 : 420, now ? 1125 : (w > 5 ? 480 : 420) + 60, !now && trains);
    if (now || (chance(0.7) && !trip)) put("Read before bed", 1350, 1380, !now && chance(form));
    const cups = now ? 7 : Math.round(between(3, 6.4) + form * 4),
      water = [];
    for (let c = 0; c < cups; c++) water.push({ ml: chance(0.2) ? 500 : 250, at: D.ms(k, 480 + c * 75) });
    d.water = water;
    d.goal = 2500;
    const h = {};
    if (now) {
      h.read = { n: 8 };
      h.walk = { n: 1 };
      h.stretch = { n: 1 };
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
    } else if (trains) {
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
    if (w < 6 && !trip && (now || chance(0.86))) {
      const n = now ? 2 : 1 + Math.floor(rnd() * 3),
        f = [];
      for (let c = 0; c < n; c++)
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
    if (w === 6 && k >= yoga && !trip) {
      luck = (luck * 48271) % 2147483647;
      const on = luck % 10 < 8,
        x = nid("y");
      st.blocks[x] = {
        id: x,
        title: "Yoga",
        day: k,
        start: 525,
        end: 570,
        done: on,
        ...(on ? { doneAt: D.ms(k, 570) } : {}),
      };
      if (on)
        d.workout = {
          split: "yoga",
          items: [],
          runs: [],
          timed: [{ sec: [2700, 2700, 3600, 1800][luck % 4], at: D.ms(k, 570), act: "yoga" }],
          finishedAt: D.ms(k, 571),
        };
    }
  });
  const steps = a => a.map((x, i) => ({ id: "s" + i, text: x.replace("*", ""), done: x[0] === "*" })),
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
        order,
        created: first,
        ...o,
      };
    };
  goal("app", "Launch the app", 1, {
    why: "It has been in my head for three years. I want to see someone use it.",
    steps: steps(["*Finish the design", "*Build the first version", "*Test with ten people", "Open it to everyone"]),
    month: 7,
  });
  goal("half", "Run a half marathon", 2, {
    steps: steps(["*Buy proper shoes", "*Run 5 km without stopping", "Run 15 km", "Sign up for the race"]),
    target: 600,
    count: "distance",
    month: 10,
  });
  goal("books", "Read 24 books", 3, { target: 24, unit: "books", manual: 11, month: 12 });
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
    ["Pull day", 2, 420, 480],
    ["Plan next week", 2, 960, 990],
    ["Long run", 4, 480, 555],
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
  return st;
}
const loadDemo = () => {
  Store.wipe();
  Store.replace(sanitize(demoState()), "Sample");
};
