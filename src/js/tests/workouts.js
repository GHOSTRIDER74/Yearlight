/* CHECKS: workouts, the coach, and your own workout days */
/* The page as it is, in a window as wide as a phone */
const asPhone = (wide, look) => {
  const box = document.createElement("iframe");
  box.style.cssText = `position:fixed;left:0;top:0;width:${wide}px;height:800px`;
  document.body.appendChild(box);
  const d = box.contentDocument;
  d.open();
  d.write("<!doctype html><title>phone</title><body></body>");
  d.close();
  for (const s of document.querySelectorAll("style")) d.head.appendChild(d.importNode(s, true));
  for (const x of document.body.children) if (x !== box) d.body.appendChild(d.importNode(x, true));
  try {
    return look(d);
  } finally {
    box.remove();
  }
};
Tests.add(({ T, group, at, reset, mem, lift }) => {
  group("Workouts", () => {
    at("2026-12-30", "18:00");
    reset({
      weekPlans: [
        { from: "2026-12-21", map: { 1: "legs", 2: "run", 3: "push", 4: "rest", 5: "pull", 6: "rest", 7: "run" } },
      ],
    });
    const log = (day, reps) =>
      act("w", t =>
        t.set("days", day, "workout", {
          split: "push",
          runs: [],
          items: [
            lift(
              "bench",
              5,
              reps.map(r => [80, r]),
            ),
          ],
        }),
      );
    T("80 kg x 8 gives an estimated one-rep max of", e1rm(80, 8).toFixed(1), "101.3");
    T("Push day plans", `${workoutOn(D.today()).total} sets`, "14 sets");
    log("2026-12-23", [5, 5, 5, 5]);
    T("Every rep done last time: the next step up", U.weight(workoutOn(D.today()).items[0].sets[0].w), "82.5 kg");
    log("2026-12-23", [5, 5, 5, 4]);
    T("One rep short: the same weight again", U.weight(workoutOn(D.today()).items[0].sets[0].w), "80 kg");
    const m = muscleSets(["2026-12-23"]);
    T(
      "Secondary muscles count half: chest, triceps, front delts from 4 sets",
      [m.chest, m.triceps, m.frontdelt],
      [4, 2, 2],
    );
    T("Best set", [bestOf("bench").w, bestOf("bench").r], [80, 5]);
    T("Plates for 100 kg on a 20 kg bar", plateMath(100, 20, "kg").side, [25, 15]);
    T("Plates for 185 lb on a 45 lb bar", plateMath(185, 45, "lb").side, [45, 25]);
    T("81 kg cannot be loaded exactly", plateMath(81, 20, "kg").made, 80);
    T(
      "Every plan uses exercises that exist",
      Object.values(PLANS)
        .flatMap(p => p.items)
        .filter(x => !EX[x.ex]).length,
      0,
    );
  });

  const legs = (o = {}) => {
      at("2026-12-30", "18:00");
      reset({
        weekPlans: [{ from: "2026-12-21", map: { ...STARTER, 3: "legs" } }],
        days: {
          "2026-12-23": {
            workout: {
              split: "legs",
              runs: [],
              items: [
                lift("squat", 5, [
                  [110, 5],
                  [110, 5],
                  [110, 5],
                  [110, 4],
                ]),
                lift("rdl", 8, [
                  [97.5, 8],
                  [97.5, 8],
                  [97.5, 7],
                ]),
              ],
            },
          },
        },
        ...o,
      });
      ui.page = "workout";
      ui.day = D.today();
      Pages.workout.enter();
      draw();
    },
    q = sel => document.querySelector(sel),
    here = () => {
      const e = document.activeElement;
      return e && e !== document.body ? e.getAttribute("aria-label") || e.textContent : "lost";
    },
    press = (sel, detail = 0) => {
      const e = typeof sel === "string" ? q(sel) : sel;
      if (!e) return "missing";
      e.focus();
      e.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail }));
      draw();
      return here();
    };

  group("Sets by keyboard, mouse and thumb", () => {
    legs();
    T("Ticking a set hands the focus to the next one", press(".set.on .set-ok"), "Squat, set 2 done, 110 kg × 5");
    const again = q(".set .tick");
    again.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 2 }));
    T("The second half of a double click does not take the tick away", workoutOn(D.today()).done, 1);
    T("A single click does", (press(again, 1), workoutOn(D.today()).done), 0);
    T(
      "Enter in the weight goes on to the button that ticks the set",
      (() => {
        const f = q(".set.on .step input");
        f.focus();
        f.value = "112.5";
        f.dispatchEvent(new Event("change", { bubbles: true }));
        f.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
        return here();
      })(),
      "Squat, set 1 done, 112.5 kg × 5",
    );
    T(
      "A key held down ticks one set, not all of them",
      (() => {
        const e = new KeyboardEvent("keydown", { key: "Enter", repeat: true, bubbles: true, cancelable: true });
        q(".set.on .set-ok").dispatchEvent(e);
        return e.defaultPrevented;
      })(),
      true,
    );
    legs();
    T("Opening another exercise keeps the focus in it", press("button.nm"), "Romanian deadlift");
    legs();
    T(
      "So do the reps of a later set",
      press(q('[aria-label="Change the reps of set 3"]')),
      phone() ? "Fewer reps" : "Reps of set 3",
    );
    legs();
    press(".set.on .set-ok");
    T("Skip gives the focus to the next set", press(".rest .btn:last-child"), "Squat, set 2 done, 110 kg × 5");
    T("Finish leaves it on the same button", press("[data-end]"), "Finished");
    T(
      "Deleting the only run leaves it on the page",
      (runQuick(quickLog("run 5k 24:39", []), D.today()), draw(), press('[aria-label="Delete this run"]') !== "lost"),
      true,
    );
    legs();
    T(
      "The weekday strip counts one set as one set",
      (() => {
        act("m", t => {
          t.set("customDays", "one", {
            id: "one",
            name: "One",
            type: "sets",
            order: 1,
            items: [{ ex: "curl", sets: 1, reps: 5 }],
          });
          t.set("days", D.today(), "split", "one");
        });
        draw();
        return q(".wkstrip .cur small").textContent;
      })(),
      "1 set",
    );
    /* what the Week page shows for today, and what a screen reader hears in the strip */
    const says = () => {
      const strip = q(".wkstrip .cur").getAttribute("aria-label").endsWith(", done");
      ui.page = "week";
      draw();
      const week = q(".wk.now .wk-w").classList.contains("done");
      ui.page = "workout";
      draw();
      return [workoutOn(D.today()).done > 0, strip, week];
    };
    legs();
    press(".set.on .set-ok");
    T("In the middle of a workout neither Week nor the strip calls it done", says(), [true, false, false]);
    press("[data-end]");
    T("Once it is finished both do", says(), [true, true, true]);
    legs();
    const cut = e => e.scrollWidth > e.clientWidth + 1,
      box = e => e.getBoundingClientRect();
    for (const wide of [320, 360, 390])
      T(
        `On a phone ${wide} wide no name is cut, no button lies on another and nothing sticks out`,
        () =>
          asPhone(wide, d => [
            [...d.querySelectorAll(".ex-row .nm .clip")].filter(cut).map(e => e.textContent),
            box(d.querySelector(".set.on .step .ib:last-child")).right > box(d.querySelector(".set.on .set-ok")).left &&
              box(d.querySelector(".set.on .step .ib:last-child")).bottom > box(d.querySelector(".set.on .set-ok")).top,
            d.documentElement.scrollWidth > wide,
          ]),
        [[], false, false],
      );
    T(
      "The records' switch fits its card on the smallest phone, and a best keeps its date in one piece",
      asPhone(320, d => {
        const e = d.querySelector(".recs");
        return [e.scrollWidth <= e.clientWidth, d.querySelector(".ex .best").textContent.endsWith("Dec\u00a023")];
      }),
      [true, true],
    );
    T(
      "Last time stands above the sets there",
      () =>
        asPhone(390, d => {
          const e = d.querySelector(".last-line");
          return e.offsetHeight > 0 && e.textContent;
        }),
      "Last time: 110 kg × 5, 5, 5, 4",
    );
    T(
      "Different weights are each written out",
      setsText("bench", [
        { w: 80, r: 5 },
        { w: 82.5, r: 3 },
      ]),
      "80 kg × 5, 82.5 kg × 3",
    );
    legs();
    const hint = () => document.getElementById("qhint").textContent;
    T("With sets below, the line says so", hint(), "Exercise, weight, reps. Or tick the sets below.");
    const leg = () => document.querySelector(".map .mus[data-m=quads]");
    leg().focus();
    T(
      "The muscle reached by keyboard has a wide white line, in the light look too",
      ["dark", "light"].map(look => {
        const was = document.documentElement.dataset.look;
        document.documentElement.dataset.look = look;
        const s = getComputedStyle(leg().closest("svg").querySelector(".mfig-ring"));
        const got = [s.stroke, s.strokeWidth];
        document.documentElement.dataset.look = was;
        return got;
      }),
      [
        ["rgb(255, 255, 255)", "4px"],
        ["rgb(255, 255, 255)", "4px"],
      ],
    );
    ui.wtab = "volume";
    draw();
    const bar = document.querySelector(".chart .col"),
      tip = () => !!document.getElementById("tip");
    T(
      "Words over a bar outlast the scroll that brought it into view, a mouse's do not",
      [
        (bar.focus(), dispatchEvent(new Event("scroll")), tip()),
        (bar.blur(), tip()),
        (Tip.show(bar, "x"), dispatchEvent(new Event("scroll")), tip()),
      ],
      [true, false, false],
    );
    delete ui.wtab;
    customEx("Zottman curl", () => 0);
    T(
      "Every kind of exercise fits its box on a phone",
      asPhone(390, d => {
        const seg = d.querySelector(".kinds .seg");
        return seg.scrollWidth <= seg.clientWidth && getComputedStyle(seg).display;
      }),
      "grid",
    );
    Sheets[0].close();
    const told = open => {
      open();
      const s = Sheets[Sheets.length - 1],
        words = () => (s.el.querySelector(".err") || { textContent: "" }).textContent;
      s.el.querySelector("form").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      const first = words(),
        f = s.el.querySelector("input.field");
      f.value = "Something new";
      f.dispatchEvent(new Event("input", { bubbles: true }));
      const then = words();
      s.close();
      return [first, then];
    };
    T(
      "Typing the missing name takes the message away, in a new exercise and in a new day",
      [told(() => customEx("", () => 0)), told(() => dayBuilder())],
      [
        ["Give the exercise a name.", ""],
        ["Give the day a name.", ""],
      ],
    );
    reset();
    draw();
    T("Without a plan there are no sets to tick", hint(), "Exercise, weight, reps.");
    ui.page = "test";
    draw();
  });

  group("Quick log, the ways people write it", () => {
    at("2026-12-30", "18:00");
    reset();
    act("m", t =>
      t.set("customDays", "bike", {
        id: "bike",
        name: "Cycling",
        type: "distance",
        km: 20,
        min: 48,
        items: [],
        order: 1,
      }),
    );
    const read = text => {
      const r = quickLog(text, []);
      return !r.ok
        ? `no: ${r.hint}`
        : r.sets
          ? r.sets.map(x => `${U.num(x.w)}x${x.r}`).join(" ")
          : `${U.trim(r.km, 3)} km ${r.sec} s`;
    };
    for (const [text, want] of [
      ["squat 4x5 80", "80x5 80x5 80x5 80x5"],
      ["bench 3x8 60", "60x8 60x8 60x8"],
      ["curl 3x12 10kg", "10x12 10x12 10x12"],
      ["squat 4x5 82,5", "82.5x5 82.5x5 82.5x5 82.5x5"],
      ["curl 3x12 10", "no: Which one is the weight? Write it like curl 10 x 12 x 3"],
      ["bench 80x5 5", "80x5 80x5"],
      ["squat 80 5x4", "no: Write weight, reps, sets, like squat 80 x 5 x 4"],
      ["squat 4x5 80 80", "no: One of the reps looks like a weight. Write it like squat 80 x 5 x 3"],
      ["squat 82,5 x 5", "82.5x5"],
      ["squat 82,5 5,5,4", "82.5x5 82.5x5 82.5x4"],
      ["squat 100 5,5,4", "100x5 100x5 100x4"],
      ["squat 100 5,5", "100x5 100x5"],
      ["squat 4x5@82,5", "82.5x5 82.5x5 82.5x5 82.5x5"],
      ["pull ups 12,10", "0x12 0x10"],
      ["pull ups 3x8", "0x8 0x8 0x8"],
      ["pull ups 3x8 +10", "10x8 10x8 10x8"],
      ["pull ups +7,5 x 5", "7.5x5"],
      ["run 5,2 km 27:30", "5.2 km 1650 s"],
      ["run 42,195 km 3:45:00", "42.195 km 13500 s"],
      ["run 5k, 27:30", "5 km 1650 s"],
      ["run 5,27:30", "5 km 1650 s"],
      ["run 400m 1:20", "0.4 km 80 s"],
      ["run 1500 metres 6:00", "1.5 km 360 s"],
      ["run 400m 80 sec", "0.4 km 80 s"],
      ["run 5k 25m", "5 km 1500 s"],
      ["run 5k 25 min 30 s", "5 km 1530 s"],
      ["run 5k 5:00/km", "5 km 1500 s"],
      ["run 5k at 5:00", "5 km 1500 s"],
      ["run 5k 5 min per km", "5 km 1500 s"],
      ["run 5k 8:00 /mi", "5 km 1491 s"],
      ["run 5k at 24:39", "5 km 1479 s"],
      ["run 25 min 5k", "5 km 1500 s"],
      ["run 27:30 5k", "5 km 1650 s"],
      ["run 5k in 1h 02", "5 km 3720 s"],
      ["run 21k 1:45", "21 km 6300 s"],
      ["run 5k 5:00", "no: 5 km in 5:00 is faster than anyone runs. If that is your pace, write run 5k 5:00 /km"],
      ["run 400 1:20", "no: 400 km in 1:20:00 is faster than anyone runs. Check the distance and the time."],
      ["run 5m 45:00", "no: 5 m is very short. For miles write mi, like run 3 mi 24:39"],
      ["run 30 min", "no: Add the distance, like run 5k 30 min"],
      ["run 27:30", "no: Add the distance, like run 5k 27:30"],
      ["run 400m", "no: Add the time, like run 400m 2:00"],
      ["run 30 min 10 km/h", "no: Write the distance and the time, like run 5k 24:39"],
      ["run", "no: Add the distance and time, like run 5k 24:39"],
      ["cycling 20,5 km 48:00", "20.5 km 2880 s"],
      ["cycling 20 1:10", "20 km 4200 s"],
    ])
      T(text, () => read(text), want);
    T(
      "What a hint suggests can be typed as it stands",
      [
        "curl 3x12 10",
        "squat 80 5x4",
        "squat 4x5 80 80",
        "run 5k 5:00",
        "run 30 min",
        "run 400m",
        "pull ups 3x8 5",
      ].map(text => {
        const say = quickLog(text, []).hint;
        return quickLog(/(?:like|write) ((?:curl|squat|run|pull ups).*)$/.exec(say)[1], []).ok;
      }),
      Array(7).fill(true),
    );
    act("mi", t => t.set("settings", "distance", "mi"));
    T(
      "With miles in Settings a bare number and a bare pace are miles",
      ["run 3 24:39", "run 3 at 8:00", "run 5k 24:39"].map(read),
      ["4.828 km 1479 s", "4.828 km 1440 s", "5 km 1479 s"],
    );
  });

  group("Your own workout days", () => {
    const wed = "2026-12-30",
      fri = "2027-01-01",
      E = (ex, sets, reps) => ({ ex, sets, reps }),
      mk = (id, o) => act("m", t => t.set("customDays", id, { id, name: id, order: 1, items: [], ...o })),
      week = o => act("p", t => putWeek(t, { ...STARTER, ...o }));
    const fresh = () => {
        at(wed, "18:00");
        reset();
        mk("arms", { name: "Arms day", type: "sets", items: [E("curl", 3, 12), E("pushdown", 3, 12)] });
        mk("bike", { name: "Cycling", type: "distance", km: 20, min: 48, order: 2 });
        mk("yoga", { name: "Yoga", type: "time", min: 45, order: 3 });
      },
      line = k => {
        const w = workoutOn(k);
        return `${workName(k)}: ${w.total ? `${w.done} of ${w.total} sets` : didFar(w) || "nothing yet"}`;
      },
      tickOne = k =>
        act("s", t => {
          own(t, k);
          t.set("days", k, "workout", "items", 0, "sets", 0, { w: 12, r: 12, done: true, at: 1 });
        });
    fresh();
    T(
      "A new day joins the list, after the built-in ones",
      dayChoices(() => 0)
        .filter(x => x.label)
        .map(x => x.label)
        .slice(7),
      ["Rest", "Arms day", "Cycling", "Yoga", "Create custom day"],
    );
    week({ 5: "arms" });
    T("Arms day on Friday, two exercises of 3 sets", line(fri), "Arms day: 0 of 6 sets");
    T(
      "The other weekdays keep what they had",
      [1, 2, 3, 4, 6, 7].map(i => weekMap()[i]),
      ["pull", "run", "legs", "rest", "run", "rest"],
    );
    at(fri, "18:00");
    tickOne(fri);
    T(
      "One set done: the card, the score and the muscle map",
      [line(fri), Math.round(dayParts(fri).workout * 100), muscleSets([fri]).biceps],
      ["Arms day: 1 of 6 sets", 17, 1],
    );
    T("Its exercises have personal bests like any other", [bestOf("curl").w, historyRows("arms").length], [12, 1]);
    const say2 = text => {
      const q = quickLog(text, [], dayType(splitOn(D.today())));
      return `${q.act || q.kind || "?"}: ${q.hint}`;
    };
    for (const [text, want] of [
      ["yoga 45 min", "yoga: 45 min"],
      ["Yoga 1h 15", "yoga: 1 h 15 min"],
      ["yoga 1:30", "yoga: 1 h 30 min"],
      ["yoga", "yoga: Add the minutes, like yoga 45 min"],
      ["cycling 20 km 48:00", "bike: 20 km in 48:00, 25 km/h"],
      ["cyc 20 1:10", "bike: 20 km in 1:10:00, 17.1 km/h"],
      ["cycling 20", "bike: Add the time, like cycling 20 24:39"],
      ["run 5k 24:39", "run: 5 km in 24:39, 4:56 /km"],
      ["cricket 45 min", '?: Nothing called "cricket" yet. Create it as a custom day, and this logs it.'],
    ])
      T(`Quick log: ${text}`, () => say2(text), want);
    fresh();
    week({ 3: "yoga" });
    T(
      "A yoga day asks for minutes, not sets",
      [line(wed), dayParts(wed).workout, say2("45")],
      ["Yoga: nothing yet", 0, "yoga: 45 min"],
    );
    runQuick(quickLog("yoga 45 min", []), wed);
    T(
      "Time only: logged, scored and in the history",
      [line(wed), dayParts(wed).workout, historyRows("yoga")[0].sub, trained(wed)],
      ["Yoga: 45 min", 1, "45 min", true],
    );
    runQuick(quickLog("yoga 60 min", []), wed);
    T("The longest session is the best", lasted(timeBest().yoga.sec), "1 h");
    fresh();
    week({ 3: "bike" });
    act("g", t => {
      for (const c of ["workouts", "distance"])
        t.set("goals", c, {
          id: c,
          name: c,
          why: "",
          steps: [],
          target: 100,
          unit: "",
          count: c,
          manual: 0,
          month: null,
          order: 1,
          created: "2027-01-01",
        });
    });
    at("2027-01-06", "18:00");
    const jan = D.today();
    runQuick(quickLog("cycling 20 km 48:00", []), jan);
    T(
      "Distance: 20 km, and it counts as a workout but not as running",
      [line(jan), goalNow("workouts"), goalNow("distance"), workoutOn(jan).km],
      ["Cycling: 20 km", 1, 0, 0],
    );
    act("r", t => t.set("customDays", "bike", "run", true));
    T("Unless the day counts as running", goalNow("distance"), 20);
    fresh();
    week({ 4: "yoga" });
    at("2026-12-31", "09:00");
    act("x", t => putDay(t, D.today(), "rest"));
    runQuick(quickLog("yoga 30 min", []), D.today());
    T(
      "Yoga on a rest day is called Yoga and counts",
      [line(D.today()), dayParts(D.today()).workout],
      ["Yoga: 30 min", 1],
    );
    fresh();
    week({ 3: "arms", 5: "arms" });
    tickOne(wed);
    at("2026-12-31", "09:00");
    const x = dropDay("arms");
    T(
      "Deleted: gone from the lists, Friday becomes Rest",
      [myDays().some(c => c.id === "arms"), workName(fri), dayLive(weekMap()[5])],
      [false, "Rest", "rest"],
    );
    T(
      "Old workouts keep their name and numbers",
      [line(wed), historyRows("arms").length, bestOf("curl").w],
      ["Arms day: 1 of 6 sets", 1, 12],
    );
    T(
      "The same after a save and a reload",
      (() => {
        const s = sanitize(JSON.parse(JSON.stringify(S())));
        return [s.customDays.arms.name, s.customDays.arms.gone, s.days[wed].workout.split];
      })(),
      ["Arms day", "2026-12-31", "arms"],
    );
    Store.undo(x);
    T("Undo brings it back everywhere", [myDays().length, line(fri)], [3, "Arms day: 0 of 6 sets"]);
    act("u", t => {
      t.set("weekPlans", [{ from: "2026-12-28", map: { ...STARTER, 5: "nobody" } }]);
      t.set("days", "2026-12-29", "workout", { split: "constructor", items: [], runs: [{ km: 5, sec: 1500, at: 1 }] });
    });
    T(
      "An id nobody knows is a rest day, and an old workout still shows",
      [workName(fri), dayParts(fri).workout, line("2026-12-29"), dayParts("2026-12-29").workout],
      ["Rest", null, "Removed day: 5 km", 1],
    );
    fresh();
    week({ 5: "arms" });
    runQuick(quickLog("yoga 45 min", []), wed);
    runQuick(quickLog("cycling 20 km 48:00", []), wed);
    const text = Store.exportText(),
      ls = mem(),
      A = makeStore("k", ls),
      B = makeStore("k", ls),
      pick = s => [s.customDays, s.days[wed].workout.timed, s.days[wed].workout.runs, s.weekPlans];
    A.load();
    A.replace(A.readImport(text).state, "Import");
    T(
      "Export, import, reload: days, minutes, kilometers and the week are all there",
      [same(pick(A.s), pick(S())), B.load(), same(pick(B.s), pick(S())), pick(B.s)[1][0].act],
      [true, "ok", true, "yoga"],
    );
    const one = {
        v: 1,
        rev: 7,
        savedAt: 5,
        profile: { name: "Old", created: "2026-12-01" },
        settings: { weight: "lb" },
        blocks: {},
        days: { "2026-12-29": { workout: { split: "run", items: [], runs: [{ km: 5, sec: 1479, at: 1 }] } } },
        plans: { push: { items: [E("bench", 5, 5)] } },
        /* the week version 1.0.0 offered */
        weekPlans: [
          { from: "2026-12-28", map: { 1: "legs", 2: "run", 3: "push", 4: "rest", 5: "pull", 6: "rest", 7: "run" } },
        ],
      },
      old = mem();
    old.setItem("k", JSON.stringify(one));
    const C = makeStore("k", old);
    T(
      "Version 1 data opens with everything in it",
      [
        C.load(),
        C.s.v,
        C.s.profile.name,
        C.s.days["2026-12-29"].workout.runs[0].km,
        C.s.plans.push.items[0].sets,
        C.s.weekPlans[0].map[1],
        C.s.customDays,
      ],
      ["ok", VERSION, "Old", 5, 5, "legs", {}],
    );
    T(
      "So does a version 1 export",
      [
        C.readImport(JSON.stringify({ app: "planner-2027", state: one })).about.workouts,
        C.readImport(JSON.stringify(one)).error,
      ],
      [1, undefined],
    );
    T(
      "After a save it is the newest version",
      (C.act("n", t => t.set("profile", "name", "New")), C.save(), JSON.parse(old.getItem("k")).v),
      VERSION,
    );
    T(
      "Data from a newer version is refused, and kept",
      (() => {
        const n = mem(),
          N = makeStore("k", n),
          raw = JSON.stringify({ ...one, v: VERSION + 1 });
        n.setItem("k", raw);
        const how = N.load();
        N.act("n", t => t.set("profile", "name", "x"));
        N.save();
        return [how, n.getItem("k") === raw, !!N.readImport(raw).error];
      })(),
      ["newer", true, true],
    );
    T(
      "A newer copy saving in another tab stops this one from writing over it",
      (() => {
        const n = mem(),
          N = makeStore("k", n);
        N.load();
        N.act("a", t => t.set("profile", "name", "a"));
        N.save();
        const raw = JSON.stringify({ ...one, v: VERSION + 1, rev: 50 });
        n.setItem("k", raw);
        n.setItem("k.rev", "50");
        N.act("b", t => t.set("profile", "name", "b"));
        N.save();
        return [n.getItem("k") === raw, N.notices.map(x => x.id)];
      })(),
      [true, ["newer"]],
    );
    T(
      "An older copy saving in another tab does not take your days away",
      (() => {
        const n = mem(),
          N = makeStore("k", n);
        N.load();
        N.act("a", t => {
          t.set("customDays", "arms", {
            id: "arms",
            name: "Arms day",
            type: "sets",
            order: 1,
            items: [E("curl", 3, 12)],
          });
          t.set("weekPlans", [{ from: "2026-12-28", map: { ...STARTER, 5: "arms" } }]);
          t.set("days", wed, "workout", {
            split: "yoga",
            items: [],
            runs: [],
            timed: [{ sec: 60, at: 1, act: "yoga" }],
          });
        });
        N.save();
        n.setItem("k", JSON.stringify({ ...one, rev: 60 }));
        n.setItem("k.rev", "60");
        N.syncIn();
        const s = JSON.parse(n.getItem("k"));
        return [s.v, s.profile.name, s.customDays.arms.name, s.weekPlans[0].map[5], s.days[wed].workout.timed.length];
      })(),
      [VERSION, "Old", "Arms day", "arms", 1],
    );
    T(
      "Impossible days in a file are repaired or left out",
      (() => {
        const s = C.readImport(
          JSON.stringify({
            ...one,
            v: 2,
            customDays: {
              rest: { name: "x" },
              a: { name: "  ", type: "zzz", items: [{ ex: "curl", sets: 99, reps: 0 }, 5] },
              b: 7,
              c: { name: "x".repeat(90), type: "time", min: -3, items: [E("curl", 1, 1)] },
            },
          }),
        ).state.customDays;
        return [Object.keys(s), s.a, s.c.name.length, s.c.min, s.c.items];
      })(),
      [
        ["a", "c"],
        { id: "a", name: "My day", type: "sets", order: 0, items: [{ ex: "curl", sets: 20, reps: 1 }] },
        40,
        1,
        [],
      ],
    );
    fresh();
    for (const [q, want] of [
      ["yoga 45 min", "Log Yoga"],
      ["cycling 20 km 48:00", "Log Cycling"],
      ["arms day", "Make today Arms day"],
      ["leg day", "Make today leg day"],
    ])
      T(`Ctrl K: ${q}`, () => Cmd.find(q)[0].label, want);
  });
});
