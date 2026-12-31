/* CHECKS: one year beside another, bests, on this day, and the picture of a year */
Tests.add(({ T, group, at, reset, lift, habit }) => {
  const run = km => ({ split: "run", items: [], runs: [{ km, sec: km * 300, at: 1 }] }),
    water = ml => [{ ml, at: 1 }];
  /* Writes one record for each day of a span; f gives the record, or nothing to skip the day */
  const fill = (a, b, f) =>
      act("fill", t =>
        D.range(a, b).forEach((k, i) => Object.entries(f(k, i) || {}).forEach(([x, v]) => t.set("days", k, x, v))),
      ),
    row = (p, id) => p.rows.find(r => r.id === id),
    pair = (a, b) => Compare.pair(a, b, D.today()),
    goal = (id, o) =>
      act("g", t =>
        t.set("goals", id, {
          id,
          name: id,
          why: "",
          steps: [],
          target: null,
          unit: "",
          count: "none",
          manual: 0,
          month: null,
          order: 1,
          created: `${o.year}-01-01`,
          ...o,
        }),
      );

  group("Year on year: which dates", () => {
    at("2028-06-16");
    reset();
    fill("2027-01-01", "2028-06-16", () => ({ workout: run(5) }));
    let p = pair(2028, 2027);
    T(
      "A running year stops both at the same date",
      [p.from, p.to, p.cut, p.days],
      ["01-01", "06-16", true, [168, 167]],
    );
    T(
      "What came after that date last year is not counted",
      [row(p, "workouts").a, row(p, "workouts").b],
      ["168", "167"],
    );
    T("The page says so", spanWords(p), "2028 is still running, so both years are counted only up to June 16.");
    T(
      "Months after it stay empty",
      row(p, "workouts").by.map(m => m[1].v),
      [31, 28, 31, 30, 31, 16, null, null, null, null, null, null],
    );
    at("2028-02-29");
    p = pair(2028, 2027);
    T(
      "On February 29 the other year stops at the 28th, and says so",
      [p.days, spanWords(p)],
      [
        [60, 59],
        "2028 is still running, so both years are counted only up to February 29, which is February 28 in 2027.",
      ],
    );
    at("2029-02-28");
    p = pair(2029, 2028);
    T("On February 28 the 29th of a leap year is left out", p.days, [0, 59]);
    at("2029-05-01");
    reset();
    fill("2027-01-01", "2028-12-31", () => ({ workout: run(5) }));
    p = pair(2028, 2027);
    T(
      "Two finished years are whole, 366 days beside 365",
      [p.cut, p.days, row(p, "workouts").change.text],
      [false, [366, 365], "up 1"],
    );
    at("2028-12-31");
    T("On December 31 the year is whole too", pair(2028, 2027).cut, false);
    reset();
    fill("2027-06-01", "2028-12-31", () => ({ workout: run(5) }));
    p = pair(2028, 2027);
    T(
      "A first year that starts in June is compared from June",
      [p.from, p.days, row(p, "workouts").change.text, spanWords(p)],
      [
        "06-01",
        [214, 214],
        "the same",
        "Your first entry is from June 1, 2027, so both years are counted from that date.",
      ],
    );
    at("2028-03-01");
    p = pair(2028, 2027);
    T(
      "And before June there is nothing to compare",
      [p.none, p.rows, spanWords(p)],
      [true, [], "2027 starts on June 1, and 2028 has only reached March 1, so there are no dates to compare yet."],
    );
    reset();
    fill("2028-02-29", "2029-12-31", () => ({ workout: run(5) }));
    at("2030-01-01");
    T("A first entry on February 29 starts the next year on March 1", pair(2029, 2028).days, [306, 307]);
  });

  group("Year on year: the numbers", () => {
    at("2029-01-10");
    reset();
    /* 2027: 100 days, 2028: 50 days with twice the water, so a total would fall and the average doubles */
    fill("2027-01-01", "2027-04-10", (k, i) => ({
      water: water(1000),
      focus: [{ min: 60, at: 1, id: k }],
      journal: { mood: 2, at: 1 },
      workout: i % 2 ? { split: "push", items: [lift("bench", 5, [[100, 5]])], runs: [] } : run(10),
    }));
    fill("2028-01-01", "2028-02-19", (k, i) => ({
      water: water(2000),
      focus: [{ min: 60, at: 1, id: k }],
      ...(i < 20 ? { journal: { mood: 3, at: 1 } } : {}),
      ...(i < 10 ? { workout: { split: "push", items: [lift("bench", 5, [[100, 5]])], runs: [] } } : {}),
    }));
    let p = pair(2028, 2027);
    const c = id => {
      const r = row(p, id);
      return [r.b, r.a, r.change && r.change.text, r.change && r.change.share];
    };
    T("A total is added up", c("focus"), ["100 hours", "50 hours", "down 50 hours", "50%"]);
    T("Water is an average of the days with water, not a total", c("water"), [
      "1,000 ml",
      "2,000 ml",
      "up 1,000 ml",
      "100%",
    ]);
    T("Mood is an average, with no percentage on a scale from 1 to 5", c("mood"), ["2.0", "3.0", "up 1.0", ""]);
    T("Weight", c("kg"), ["25,000 kg", "5,000 kg", "down 20,000 kg", "80%"]);
    T("Down to nothing is 100%", c("km"), ["500 km", "0 km", "down 500 km", "100%"]);
    T("Every distance is listed only if it differs from running", row(p, "far"), undefined);
    const raw = row(p, "kg").by[0][1].v;
    for (const [k, v] of [
      ["weight", "lb"],
      ["distance", "mi"],
      ["volume", "oz"],
    ])
      act("u", t => t.set("settings", k, v));
    p = pair(2028, 2027);
    T("The same in lb, mi and oz, with the same percentages", ["kg", "km", "water"].map(c), [
      ["55,116 lb", "11,023 lb", "down 44,093 lb", "80%"],
      ["310.7 mi", "0 mi", "down 310.7 mi", "100%"],
      ["34 oz", "68 oz", "up 34 oz", "100%"],
    ]);
    T("The months follow the unit", Math.round(row(p, "kg").by[0][1].v), Math.round(raw / U.LB));
    /* the other way round: from nothing */
    reset();
    fill("2027-01-01", "2027-03-01", () => ({ water: water(1000) }));
    fill("2028-01-01", "2028-03-01", (k, i) => ({ water: water(1000), ...(i < 30 ? { workout: run(5) } : {}) }));
    p = pair(2028, 2027);
    T(
      "From zero there is no percentage",
      [c("workouts"), row(p, "workouts").change.pct],
      [["0", "30", "up 30", ""], null],
    );
    T("Equal is the same", c("water"), ["1,000 ml", "1,000 ml", "the same", ""]);
    T(
      "Nothing in either year is not listed",
      [row(p, "kg"), row(p, "mood"), row(p, "focus")],
      [undefined, undefined, undefined],
    );
    T(
      "Drawn without endless or missing numbers",
      /NaN|Infinity|undefined/.test(JSON.stringify([p, compareCard(2028)])),
      false,
    );
    act("b", t => t.set("days", "2027-01-01", "workout", run(5)));
    p = pair(2028, 2027);
    T("Thirty times as many still gives the number, not a percentage of thousands", c("workouts"), [
      "1",
      "30",
      "up 29",
      "",
    ]);
  });

  group("Year on year: habits and goals", () => {
    at("2029-01-10");
    reset();
    fill("2027-01-01", "2028-12-31", () => ({ water: water(500) }));
    habit("read", {}, "2027-01-01", {});
    act("h", t => {
      for (const k of D.range("2027-01-01", "2027-12-31"))
        if (D.dayNum(k) % 2) t.set("days", k, "habits", "read", { n: 1 });
      for (const k of D.range("2028-01-01", "2028-12-31"))
        if (D.dayNum(k) % 4) t.set("days", k, "habits", "read", { n: 1 });
      t.set("days", "2027-01-02", "habits", "read", { n: 0, skip: true });
    });
    const p = pair(2028, 2027),
      r = row(p, "habits"),
      odd = D.range("2027-01-01", "2027-12-31").filter(k => D.dayNum(k) % 2).length;
    T(
      "Habits are kept out of due, a skipped day is not due, and the change is in points",
      [r.b, r.a, r.change.text, r.change.pct],
      [`${Math.round((odd / 364) * 100)}%`, "77%", "up 26 points", null],
    );
    at("2028-03-31");
    reset();
    fill("2027-01-01", "2028-03-31", () => ({ workout: run(5) }));
    const ms = k => D.ms(k, 600);
    goal("a27", { year: 2027, target: 80, count: "workouts" }); /* reached on March 21 */
    goal("b27", { year: 2027, target: 200, count: "workouts" }); /* reached in July */
    goal("c27", { year: 2027, doneAt: ms("2028-01-05") }); /* late: ticked off in the next year */
    goal("d27", { year: 2027, steps: [{ id: "s", text: "s", done: true }] }); /* finished, nobody knows when */
    goal("e27", { year: 2027, target: 10, manual: 4 });
    goal("a28", { year: 2028, target: 50, count: "distance" });
    goal("b28", { year: 2028, doneAt: ms("2028-03-01") });
    T("The day a number was reached", [Compare.goalDay("a27"), Compare.goalDay("a28")], ["2027-03-21", "2028-01-10"]);
    T(
      "Finished without a date, and not finished",
      [Compare.goalDay("d27"), Compare.goalDay("e27") === undefined],
      [null, true],
    );
    let g = row(pair(2028, 2027), "goals");
    T("Up to March 31: one goal then, two now, one without a date left out", [g.b, g.a, g.undated], ["1", "2", [0, 1]]);
    T(
      "By month",
      [g.by.map(m => m[1].v).slice(0, 4), g.by.map(m => m[0].v).slice(0, 4)],
      [
        [0, 0, 1, null],
        [1, 0, 1, null],
      ],
    );
    at("2029-02-01");
    g = row(pair(2028, 2027), "goals");
    T("Whole years count every finished goal, in the year it belongs to", [g.b, g.a, g.undated], ["4", "2", null]);
    act("x", t => ["a27", "b27", "c27", "d27", "e27"].forEach(id => t.del("goals", id)));
    const r2 = row(pair(2028, 2027), "goals");
    T(
      "A year without goals is not a year with none finished",
      [r2.change, thinWords(r2, pair(2028, 2027))],
      [null, "No goals in 2027 to compare with."],
    );
  });

  group("Year on year: too little to say", () => {
    at("2028-12-31");
    reset();
    T("An empty planner", [Compare.years(D.today()), compareCard(2028).c.length > 0], [[], true]);
    fill("2028-01-01", "2028-03-31", () => ({ water: water(1000), journal: { mood: 3, at: 1 } }));
    T(
      "Only one year: no comparison, and it says so",
      [Compare.years(D.today()), JSON.stringify(compareCard(2028)).includes("Once a second year has entries")],
      [[2028], true],
    );
    const none = pair(2028, 2027);
    T("An empty year gives no change at all", [none.enough, none.rows.every(r => r.change === null)], [false, true]);
    fill("2027-01-01", "2027-02-05", () => ({ water: water(500) }));
    T(
      "36 days of a whole year are less than one in ten",
      [pair(2028, 2027).least, pair(2028, 2027).enough],
      [37, false],
    );
    T(
      "Then the number is shown without a change",
      [row(pair(2028, 2027), "water").b, row(pair(2028, 2027), "water").change],
      ["500 ml", null],
    );
    fill("2027-02-06", "2027-02-06", () => ({ water: water(500) }));
    T("37 are enough", [pair(2028, 2027).enough, row(pair(2028, 2027), "water").change.text], [true, "up 500 ml"]);
    fill("2027-01-01", "2027-01-13", () => ({ journal: { mood: 5, at: 1 } }));
    const m = row(pair(2028, 2027), "mood");
    T(
      "A mood on 13 days is no average to compare",
      [m.change, thinWords(m, pair(2028, 2027))],
      [null, "Too little to compare: 91 days in 2028 and 13 in 2027. It takes 14 in each."],
    );
    fill("2027-01-14", "2027-01-14", () => ({ journal: { mood: 5, at: 1 } }));
    T("On 14 it is", row(pair(2028, 2027), "mood").change.text, "down 2.0");
    act("x", t => t.set("days", "2027-05-01", "journal", { mood: 1, at: 1 }));
    T("One day is no month", row(pair(2028, 2027), "mood").by.map(x => x[1].v)[4], null);
    const words = JSON.stringify(compareCard(2028));
    T("No words of cause", /because|thanks to|due to|led to|caused|made you|helped/i.test(words), false);
  });

  group("Two years worked out by hand", () => {
    /* The clock stands at March 10, 2028, so both years count from January 1 to March 10.
       2027: water, focus, mood and the habit on January 1 to 20, the habit alone on February 1 to 3.
       2028: the same on January 1 to 20, the habit alone on February 1 to 26. */
    at("2028-03-10");
    reset();
    const bench = kg => ({ split: "", items: [lift("bench", 10, [[kg, 10]])], runs: [] }),
      far = km => ({ split: "", items: [], runs: [{ km, sec: km * 300, at: 1 }] }),
      month = (y, ml, min, gym) =>
        fill(`${y}-01-01`, `${y}-01-20`, (k, i) => ({
          goal: 2500,
          water: water(ml),
          focus: [{ min, at: 1, id: k }],
          journal: { mood: (y === 2027 ? 3 : 4) - (i < 10 ? 0 : 1), at: 1 },
          ...(gym[i + 1] ? { workout: gym[i + 1] } : {}),
        }));
    month(2027, 2000, 30, { 2: bench(60), 4: bench(60), 6: bench(60), 8: far(8) });
    month(2028, 2500, 45, { 2: bench(75), 4: bench(75), 6: bench(75), 8: bench(75), 9: far(10), 10: far(2) });
    const log = {};
    for (const [a, b] of [
      ["2027-01-01", "2027-01-20"],
      ["2027-02-01", "2027-02-03"],
      ["2028-01-01", "2028-01-20"],
      ["2028-02-01", "2028-02-26"],
    ])
      for (const k of D.range(a, b)) log[k] = 1;
    habit("read", {}, "2027-01-01", log);
    /* After March 10 last year. None of it may count. */
    fill("2027-03-11", "2027-06-30", k => ({
      water: water(9000),
      focus: [{ min: 600, at: 1, id: k }],
      journal: { mood: 5, at: 1 },
      workout: far(100),
    }));
    goal("a", { year: 2027, doneAt: D.ms("2027-02-01", 600) });
    goal("b", { year: 2027, doneAt: D.ms("2027-05-01", 600) });
    goal("c", { year: 2027 });
    goal("d", { year: 2028, doneAt: D.ms("2028-01-15", 600) });
    goal("e", { year: 2028, doneAt: D.ms("2028-03-10", 500) });
    ui.cmp = null;
    const page = VDOM.make(h("div", compareCard(2028))),
      rows = [...page.querySelectorAll(".yy > li")].map(li => [
        li.querySelector("h3").textContent,
        ...[...li.querySelectorAll("p")].map(p => p.textContent),
      ]);
    /* Score of a day: habit 25, water 15, workout 20, over the parts there are. 2027: 4 days of (25 + 20 + 12) / 60 = 95,
       16 of (25 + 12) / 40 = 93, 3 of 25 / 40 = 63, together 2,057 / 23 = 89. 2028: 20 of 100 and 26 of 63, 3,638 / 46 = 79. */
    T("Every number on the page", rows, [
      ["Day score", "79 in 2028", "89 in 2027", "Down 10 (12%)"],
      ["Workouts", "6 in 2028", "4 in 2027", "Up 2 (50%)"],
      ["Weight lifted", "3,000 kg in 2028", "1,800 kg in 2027", "Up 1,200 kg (67%)"],
      ["Distance run", "12 km in 2028", "8 km in 2027", "Up 4 km (50%)"],
      ["Focus", "15 hours in 2028", "10 hours in 2027", "Up 5 hours (50%)"],
      ["Habits kept", "67% in 2028", "33% in 2027", "Up 34 points"],
      ["Water a day", "2,500 ml in 2028", "2,000 ml in 2027", "Up 500 ml (25%)"],
      ["Mood", "3.5 in 2028", "2.5 in 2027", "Up 1.0"],
      ["Goals finished", "2 in 2028", "1 in 2027", "Up 1 (100%)"],
    ]);
    T(
      "The days behind them, with the dates they stand for",
      /Days logged in that time: 46 in 2028, 23 in 2027\./.test(page.textContent),
      true,
    );
    /* January 20 of 31, February 3 of 28 and 26 of 29. Today is not over, so its habit is not missed yet: 0 of 9, then 0 of 10. */
    const by = id => row(pair(2028, 2027), id).by.map(m => [m[0].text, m[1].text]);
    T(
      "Month by month",
      [by("habits").slice(0, 4), by("workouts").slice(0, 4), by("goals").slice(0, 4)],
      [
        [
          ["65%", "65%"],
          ["90%", "11%"],
          ["0%", "0%"],
          ["–", "–"],
        ],
        [
          ["6", "4"],
          ["0", "0"],
          ["0", "0"],
          ["–", "–"],
        ],
        [
          ["1", "0"],
          ["0", "1"],
          ["1", "0"],
          ["–", "–"],
        ],
      ],
    );
    const small = Compare.tally("habits", 2028, "03-10", "03-10", D.today());
    T("A habit that is still open today is not missed", [small.v, small.n], [null, 0]);
  });

  group("What the other version got wrong", () => {
    const card = y => {
        ui.cmp = null;
        return VDOM.make(h("div", compareCard(y))).textContent;
      },
      done = (id, year) => goal(id, { year, steps: [{ id: "s", text: "s", done: true }] });
    /* A finished year with data, and nothing yet in the new one */
    at("2027-01-02");
    reset();
    fill("2026-01-01", "2026-10-27", () => ({ water: water(500) }));
    T("One year with entries is called by its own name", /is from 2026\./.test(card(2026)), true);
    fill("2026-10-28", "2026-12-31", () => ({ water: water(500) }));
    fill("2027-01-01", "2027-01-05", () => ({ water: water(500) }));
    at("2027-01-05");
    T(
      "In early January the days counted are not given as those of the whole year",
      /Days logged in that time: 5 in 2027, 5 in 2026\. That is too little/.test(card(2027)),
      true,
    );

    at("2027-06-16");
    reset();
    fill("2025-01-01", "2025-02-09", () => ({ water: water(500) }));
    fill("2026-01-01", "2026-02-09", () => ({ water: water(500) }));
    ["a", "b", "c"].forEach(id => done(id, 2026));
    goal("open", { year: 2025 });
    const g = row(pair(2026, 2025), "goals");
    T(
      "Goals finished on an unknown day are in the total, in no month, and that is said",
      [g.a, g.by.map(m => m[0].v), /count in the total and in no month: 3 in 2026, 0 in 2025\./.test(card(2026))],
      ["3", Array(12).fill(null), true],
    );
    goal("now", { year: 2027, steps: [{ id: "s", text: "s", done: true }] });
    const line = sameTimeLine("goals").c.join("");
    T(
      "Same time last year: undated goals of last year are named, and those of this year are surely done by now",
      line,
      "Same time last year: 0 goals finished. This year so far: 1. Last year, 3 were finished without a date.",
    );

    /* Two years with a gap between them */
    reset();
    fill("2024-01-01", "2024-02-29", () => ({ water: water(500) }));
    fill("2027-01-01", "2027-03-01", () => ({ water: water(500) }));
    const page = VDOM.make(h("div", ((ui.cmp = null), compareCard(2025))));
    T("On a year without entries the two years that have them are chosen", [ui.cmp.a, ui.cmp.b], [2027, 2024]);
    T("And no picker is left without a year", /Choose/.test(page.textContent), false);

    /* On this day says what was done, never what was not */
    reset();
    act("x", t => {
      for (const n of [1, 2, 3])
        t.set("blocks", "b" + n, {
          id: "b" + n,
          title: "Plan " + n,
          day: "2026-06-16",
          start: n * 60,
          end: n * 60 + 30,
        });
      t.set("days", "2026-06-16", "water", water(200));
      t.set("days", "2025-06-16", "journal", { mood: 4, at: 1 });
    });
    habit("walk", {}, "2026-01-01", {});
    habit("cook", {}, "2026-01-01", {});
    const text = () => VDOM.make(h("div", OnThisDay("2027-06-16"))).textContent;
    T(
      "A day on which nothing planned was done is left out, and a mood alone is shown as a mood",
      [/2026/.test(text()), /0 of/.test(text()), /2025/.test(text()), /Good/.test(text())],
      [false, false, true, true],
    );
    act("x", t => t.set("days", "2026-06-16", "habits", "walk", { n: 1 }));
    T("With one habit kept only that is said", [/1 of 2 habits/.test(text()), /0 of 3/.test(text())], [true, false]);
    act("x", t => t.del("days", "2025-06-16"));
    act("x", t => t.del("days", "2026-06-16", "habits"));
    T("And with nothing left there is no card", OnThisDay("2027-06-16"), null);

    /* Which years the Year page can reach */
    at("2027-11-16");
    reset();
    const next = () => {
      ui.year = 2027;
      ui.month = 0;
      const b = VDOM.make(h("div", Pages.year.view())).querySelector('[aria-label="Your 2028"]');
      return !!b && !b.disabled;
    };
    act("r", t => addBlock(t, { title: "x", day: "2027-11-01", start: 60, end: 90, repeat: { type: "daily" } }));
    const endless = next();
    act("r", t =>
      addBlock(t, {
        title: "y",
        day: "2027-11-01",
        start: 60,
        end: 90,
        repeat: { type: "daily", until: "2028-03-01" },
      }),
    );
    T(
      "Next year is there when a plan reaches into it, not for a repeat without an end",
      [endless, next()],
      [false, true],
    );

    /* Exercises that are gone, and names of emoji */
    reset();
    act("w", t => {
      t.set("days", "2027-01-02", "workout", { split: "", runs: [], items: [lift("gone1", 5, [[50, 5]])] });
      t.set("days", "2027-01-03", "workout", { split: "", runs: [], items: [lift("gone2", 5, [[50, 5]])] });
      t.set("days", "2027-01-04", "workout", { split: "", runs: [], items: [lift("bench", 5, [[60, 5]])] });
    });
    const names = [...VDOM.make(h("div", bestsCard(2027))).querySelectorAll("th[scope=row]")].map(x => x.textContent);
    T(
      "Exercises that no longer exist are not listed as bests",
      [names.filter(x => x === "Removed exercise").length, names.includes("Bench press")],
      [0, true],
    );
    const drawn = [],
      pen = new Proxy(
        {},
        {
          get: (o, k) =>
            k === "fillText"
              ? t => drawn.push(t)
              : k === "measureText"
                ? t => ({ width: t.length * 10 })
                : k in o
                  ? o[k]
                  : () => ({ addColorStop() {} }),
        },
      );
    YourYear.paint(pen, 2027, { name: "\u{1F389}".repeat(60) }, "sans-serif");
    T(
      "A long name of emoji is cut between two of them",
      [drawn.some(t => /…$/.test(t)), drawn.some(t => /[\ud800-\udbff](?![\udc00-\udfff])/.test(t))],
      [true, false],
    );
    ui.year = null;
    ui.cmp = null;
  });

  group("Same time last year", () => {
    at("2028-04-10");
    reset();
    fill("2028-01-01", "2028-04-10", () => ({ workout: run(5) }));
    const line = id => {
      const l = sameTimeLine(id);
      return l && l.c.join("");
    };
    T("No line without a last year", ["habits", "workouts", "goals"].map(line), [null, null, null]);
    fill("2027-01-01", "2027-12-31", (k, i) => ({ water: water(500), ...(i % 2 ? {} : { workout: run(5) }) }));
    T(
      "Up to the same date, not the whole year",
      line("workouts"),
      "Same time last year: 50 workouts. This year so far: 101.",
    );
    habit("read", {}, "2027-01-01", {});
    fill("2027-01-01", "2027-01-25", () => ({ habits: { read: { n: 1 } } }));
    T("Habits", line("habits"), "Same time last year: 25% of habits kept. This year so far: 0%.");
    goal("a", { year: 2027, target: 10, count: "workouts" });
    goal("b", { year: 2027, steps: [{ id: "s", text: "s", done: true }] });
    T(
      "Goals, with the ones nobody dated",
      line("goals"),
      "Same time last year: 1 goal finished. This year so far: 0. Last year, 1 more was finished without a date.",
    );
    act("x", t => D.range("2027-01-01", "2027-03-10").forEach(k => t.del("days", k)));
    T(
      "A last year that began in March says which dates it means",
      line("workouts"),
      "From March 11 to April 10 last year: 15 workouts. Same dates this year: 31.",
    );
  });

  group("Bests and on this day", () => {
    at("2028-03-01");
    reset();
    const push = sets => ({ split: "push", items: [lift("bench", 5, sets)], runs: [] });
    act("w", t => {
      t.set("days", "2027-05-01", "workout", push([[100, 5]]));
      t.set("days", "2027-06-01", "workout", push([[100, 5]]));
      t.set(
        "days",
        "2028-01-01",
        "workout",
        push([
          [90, 5],
          [80, 3],
        ]),
      );
      t.set("days", "2027-07-01", "workout", { split: "run", items: [], runs: [{ km: 5, sec: 1500, at: 1 }] });
      t.set("days", "2028-02-01", "workout", {
        split: "run",
        items: [],
        runs: [
          { km: 5, sec: 1400, at: 1 },
          { km: 12, sec: 4000, at: 1 },
        ],
      });
      t.set("days", "2028-02-02", "focus", [{ min: 90, at: 1, id: "f" }]);
    });
    const b = (y, key) => {
      const x = Compare.bests(y, D.today())[key];
      return x ? [...bestWords(x), x.day] : null;
    };
    T(
      "The heaviest set of each year and of all time, the first of two equal ones",
      [2027, 2028, 0].map(y => b(y, "lift bench")),
      [
        ["Bench press", "100 kg × 5", "2027-05-01"],
        ["Bench press", "90 kg × 5", "2028-01-01"],
        ["Bench press", "100 kg × 5", "2027-05-01"],
      ],
    );
    T(
      "For a time, less is better",
      [2027, 0].map(y => b(y, "fast |5.0")),
      [
        ["Run, 5 km", "25:00", "2027-07-01"],
        ["Run, 5 km", "23:20", "2028-02-01"],
      ],
    );
    T(
      "Farthest, focus and lifted in a day",
      ["far ", "focus", "kg"].map(k => b(2028, k)),
      [
        ["Run, farthest", "12 km", "2028-02-01"],
        ["Focus in a day", "1 h 30 min", "2028-02-02"],
        ["Lifted in a day", "690 kg", "2028-01-01"],
      ],
    );
    T("A year without any", Object.keys(Compare.bests(2026, D.today())), []);
    reset();
    fill("2024-02-28", "2024-02-29", () => ({ water: water(500) }));
    act("j", t => {
      t.set("days", "2027-02-28", "journal", { highlight: "Snow", at: 1 });
      t.set("days", "2026-02-28", "closed", true);
      t.set("blocks", "x", { id: "x", title: "Paint the door", day: "2025-02-28", start: 540, end: 600, done: true });
    });
    at("2028-03-01");
    T("Earlier years only, newest first, without empty days", Compare.onThisDay("2028-02-28", D.today()), [
      "2027-02-28",
      "2025-02-28",
      "2024-02-28",
    ]);
    T("February 29 finds February 29", Compare.onThisDay("2028-02-29", D.today()), ["2024-02-29"]);
    T("In a year without one, the 28th shows it", Compare.onThisDay("2027-02-28", D.today()), [
      "2025-02-28",
      "2024-02-29",
      "2024-02-28",
    ]);
    const seen = JSON.stringify(OnThisDay("2028-02-28"));
    T(
      "What was written and what was done",
      [seen.includes("Snow"), seen.includes("Done: Paint the door")],
      [true, true],
    );
    T("Nothing to show is no card", OnThisDay("2028-07-07"), null);
  });

  group("Your year and its picture", () => {
    at("2028-01-02");
    reset();
    fill("2027-01-01", "2027-12-31", (k, i) => ({
      water: water(2000),
      focus: [{ min: 60, at: 1, id: k, label: "SECRET label" }],
      journal: { mood: 4, energy: 3, highlight: "SECRET highlight", text: "SECRET text", at: 1 },
      change: "SECRET change",
      workout:
        i % 2 ? run(5) : { split: "push", items: [{ ...lift("bench", 5, [[100, 5]]), note: "SECRET note" }], runs: [] },
    }));
    act("b", t =>
      t.set("blocks", "x", { id: "x", title: "SECRET block", day: "2027-03-03", start: 540, end: 600, done: true }),
    );
    goal("g", {
      year: 2027,
      name: "Read more",
      why: "SECRET why",
      steps: [{ id: "s", text: "SECRET step", done: true }],
    });
    goal("open", { year: 2027, name: "SECRET unfinished" });
    const today = D.today(),
      ids = Compare.PARTS.map(p => p[0]),
      show = l => act("s", t => t.set("years", "2027", "show", l));
    T(
      "From the start, mood, names of goals and your own name are off",
      ["mood", "names", "name"].filter(x => Compare.chosen(2027, today).includes(x)),
      [],
    );
    show(ids);
    const all = Compare.pictureOf(2027, today);
    T("Everything switched on", Object.keys(all).sort(), ids.filter(x => x !== "habits").sort());
    T(
      "No journal text, notes, reasons, blocks or steps in its data",
      JSON.stringify([all, Compare.picture(2027, today)]).includes("SECRET"),
      false,
    );
    /* a canvas that only writes down the words put on it */
    const words = has => {
      const out = [],
        g = new Proxy(
          {},
          {
            get: (o, k) =>
              k === "fillText"
                ? t => out.push(t)
                : k === "measureText"
                  ? t => ({ width: t.length * 10 })
                  : /Gradient$/.test(String(k))
                    ? () => ({ addColorStop() {} })
                    : k in o
                      ? o[k]
                      : () => {},
            set: (o, k, v) => ((o[k] = v), true),
          },
        );
      YourYear.paint(g, 2027, has, "sans-serif");
      return out;
    };
    const drawn = words(all);
    T(
      "Nor in what is drawn",
      [drawn.join("|").includes("SECRET"), ["My 2027", "365", "Read more", "Test"].every(x => drawn.includes(x))],
      [false, true],
    );
    const spots = has => {
      const out = [],
        g = document.createElement("canvas").getContext("2d");
      g.fillText = (t, x, y) => out.push({ t, x, y, size: +/([\d.]+)px/.exec(g.font)[1] });
      YourYear.paint(g, 2027, has, "sans-serif");
      return out;
    };
    T(
      "With ten numbers the small words keep clear of the tails above them, and there are three rows",
      (() => {
        const ten = { ...all, habits: { num: "85%", under: "of habits kept" } },
          nums = ids.map(id => ten[id]).filter(x => x && x.num),
          l = spots(ten),
          at = nums.map(x => l.findIndex(y => y.t === x.num));
        return [
          nums.length,
          at.every(i => l[i + 1].y - l[i + 1].size * 0.75 >= l[i].y + l[i].size * 0.2 + 4),
          new Set(at.map(i => l[i].y)).size,
        ];
      })(),
      [10, true, 3],
    );
    show(["days"]);
    T("Only what was chosen is drawn", words(Compare.pictureOf(2027, today)), ["My 2027", "365", "days logged"]);
    show([]);
    T(
      "Nothing chosen leaves the title, and stays nothing",
      [words(Compare.pictureOf(2027, today)), sanitize(clone(S())).years["2027"].show],
      [["My 2027"], []],
    );
    show(["text", "highlight", "__proto__", "constructor", "days"]);
    T("Made-up choices from a file do nothing", Compare.chosen(2027, today), ["days"]);
    const long = words({ names: ["a very long name of a goal ".repeat(20)] });
    T(
      "A long name is cut to fit",
      long.every(t => t.length * 10 <= 960),
      true,
    );
    /* the ground line is the thin one from side to side */
    const ground = () => {
      const g = document.createElement("canvas").getContext("2d");
      let at = 0;
      g.fillRect = (x, y, w, h) => (at = w === 960 && h > 2 && h < 3 ? y / 560 : at);
      YourYear.paint(g, 2027, { stars: true }, "sans-serif");
      return at.toFixed(2);
    };
    T("A first year has no empty water under its lights", ground(), "0.88");
    act("w", t => t.set("days", "2026-05-05", { water: water(2000) }));
    T("A year with one before it has", ground(), "0.64");
    /* the picture behind the year, from a sky made here: dark blue, with a green lump where the sun is mirrored */
    const behind = (w, h, shore, look, k = 1) => {
      const real = ["canvas", "sun"].map(k => [k, Object.getOwnPropertyDescriptor(Sky, k)]),
        sky = document.createElement("canvas"),
        c = document.createElement("canvas"),
        s = sky.getContext("2d"),
        g = c.getContext("2d", { willReadFrequently: true }),
        put = (k, value) => Object.defineProperty(Sky, k, { configurable: true, value });
      [sky.width, sky.height, c.width, c.height] = [w, h, 1200, 600];
      s.fillStyle = "#101828";
      s.fillRect(0, 0, w, h);
      s.fillStyle = "#a0d8b8";
      s.beginPath();
      s.arc(w / 2, h * (shore + 0.138), h * 0.018, 0, 7);
      s.fill();
      const draw = g.drawImage.bind(g);
      let at = 0;
      g.drawImage = (i, x, y, dw, dh) => {
        at = (y + dh * shore) / 600;
        draw(i, x, y, dw, dh);
      };
      try {
        put("canvas", sky);
        put("sun", { x: 0.5, y: shore - 0.15, k });
        LightYear.backdrop(g, 1200, 600, 0.62);
        return look(
          g,
          at,
          (Math.max(1200 / w, (600 * 0.62) / (h * (shore - 0.017)), (600 * 0.38) / (h * (0.997 - shore))) * h) / 600,
        );
      } finally {
        for (const [k, d] of real) Object.defineProperty(Sky, k, d);
      }
    };
    T(
      "The shore stands on the line, from a tall window and from a wide one",
      [
        [390, 844, 0.451],
        [1440, 900, 0.517],
      ].map(x => behind(...x, (g, at) => at.toFixed(2))),
      ["0.62", "0.62"],
    );
    T(
      "A sun behind the mountains leaves its glow and no disc on them",
      behind(1440, 900, 0.517, (g, at, tall) => {
        const red = y => g.getImageData(600, Math.round((0.62 - (0.15 - y) * tall) * 600), 1, 1).data[0];
        return red(0) - red(0.035) < 12 && red(0) - red(0.2) > 20;
      }),
      true,
    );
    T(
      "The sun in the water is warm, and no lump with an edge, also when it has hardly any fire yet",
      [1, 0.03].map(k =>
        behind(
          1440,
          900,
          0.517,
          (g, at, tall) => {
            const px = y => [...g.getImageData(600, Math.round(y * 600), 1, 1).data],
              mid = 0.62 + 0.138 * tall,
              [r, green, b] = px(mid),
              edge = Math.abs(px(mid + 0.015 * tall)[1] - px(mid + 0.021 * tall)[1]);
            return [r > green && green > b, edge < 12];
          },
          k,
        ),
      ),
      [
        [true, true],
        [false, true],
      ],
    );
    T(
      "The year is not saved while the sky is still a sketch",
      (() => {
        const later = window.setTimeout,
          blob = HTMLCanvasElement.prototype.toBlob,
          real = Object.getOwnPropertyDescriptor(Sky, "state"),
          sky = busy => Object.defineProperty(Sky, "state", { configurable: true, value: { busy } });
        let made = 0;
        try {
          window.setTimeout = () => 0;
          HTMLCanvasElement.prototype.toBlob = () => made++;
          sky(true);
          savePicture(2027);
          const first = made;
          sky(false);
          savePicture(2027);
          return [first, made];
        } finally {
          window.setTimeout = later;
          HTMLCanvasElement.prototype.toBlob = blob;
          Object.defineProperty(Sky, "state", real);
        }
      })(),
      [0, 1],
    );
    T("The look back never holds journal text either", JSON.stringify(YourYear.body(2027)).includes("SECRET"), false);
    act("d", t => t.del("goals", "open"));
    T("An empty year", YourYear.body(2019).c, ["Nothing was logged in 2019, so there is nothing to look back on."]);
  });
});
