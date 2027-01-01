/* CHECKS: units, goals and pace */
Tests.add(({ T, group, at, reset, lift }) => {
  group("Units", () => {
    at("2026-12-30");
    reset();
    addWater(2500);
    act("w", t =>
      t.set("days", D.today(), "workout", {
        split: "push",
        items: [lift("bench", 5, [[100, 5]])],
        runs: [{ km: 5, sec: 1479, at: 1 }],
      }),
    );
    const seen = () => [
        U.weight(S().days[D.today()].workout.items[0].sets[0].w),
        U.dist(5),
        U.pace(5, 1479),
        U.water(waterOn(D.today())),
      ],
      raw = () => JSON.stringify(S().days),
      was = raw();
    T("Entries in kg, km and ml", seen(), ["100 kg", "5 km", "4:56 /km", "2,500 ml"]);
    for (const [k, v] of [
      ["weight", "lb"],
      ["distance", "mi"],
      ["volume", "oz"],
    ])
      setUnits(k, v);
    T("The same entries in lb, mi and oz", seen(), ["220.5 lb", "3.11 mi", "7:56 /mi", "84.5 oz"]);
    T("185 lb is stored and read back as 185 lb", U.weight(U.toKg(185)), "185 lb");
    T("The empty bar becomes 45 lb", U.weight(S().settings.bar), "45 lb");
    for (let i = 0; i < 20; i++)
      for (const [k, a, b] of [
        ["weight", "kg", "lb"],
        ["distance", "km", "mi"],
        ["volume", "ml", "oz"],
      ]) {
        setUnits(k, a);
        setUnits(k, b);
      }
    for (const [k, v] of [
      ["weight", "kg"],
      ["distance", "km"],
      ["volume", "ml"],
    ])
      setUnits(k, v);
    T("Switching back and forth 20 times changes nothing", raw() === was && S().settings.bar === 20, true);
    act("c", t => t.set("settings", "clock", "24"));
    T("24 hour clock", [D.time(1050), D.time(0)], ["17:30", "00:00"]);
    act("c", t => t.set("settings", "clock", "12"));
    T("12 hour clock", [D.time(1050), D.time(0), D.time(720)], ["5:30 PM", "12:00 AM", "12:00 PM"]);
  });

  group("The focus on Goals and Year", () => {
    at("2027-02-26");
    const one = id => ({
      id,
      name: "Goal " + id,
      why: "",
      steps: ["a", "b"].map(x => ({ id: x, text: "Step " + x, done: false })),
      target: null,
      unit: "",
      count: "none",
      manual: 0,
      month: null,
      year: 2027,
      order: id === "g" ? 1 : 2,
      created: "2027-01-01",
    });
    reset({ goals: { g: one("g"), z: one("z") } });
    const show = (page, o) => {
        ui.page = page;
        Object.assign(ui, o);
        draw();
      },
      press = label => {
        const e = [...document.querySelectorAll("#main button")].find(
          x => (x.getAttribute("aria-label") || x.textContent) === label,
        );
        if (!e) return "missing";
        e.focus();
        e.click();
        draw();
        const f = document.activeElement;
        return f && f !== document.body && !f.disabled ? f.getAttribute("aria-label") || f.textContent : "lost";
      };
    show("goals", { goal: "g", goalYear: 2027 });
    const long = "Buy a cap and goggles that do not leak at all, not even after an hour in the water";
    act("l", t => t.set("goals", "g", "steps", 0, "text", long));
    draw();
    for (const wide of [320, 360, 390, 1200])
      T(
        `On a screen ${wide} wide a long step shows all its words, a short one is one line, and the X stays inside the goal`,
        () =>
          asPhone(wide, d => {
            const e = d.querySelector(".steps .plain"),
              x = d.querySelector(".steps .ib").getBoundingClientRect(),
              goal = d.querySelector(".goal.open").getBoundingClientRect();
            return [
              e.value,
              e.scrollWidth <= e.clientWidth && e.scrollHeight <= e.clientHeight,
              d.querySelectorAll(".steps .plain")[1].offsetHeight,
              x.right <= goal.right - 8,
            ];
          }),
        [long, true, wide > 820 ? 34 : 44, true],
      );
    const field = document.querySelector(".steps .plain");
    field.value = "One\ntwo";
    field.setSelectionRange(5, 5);
    field.dispatchEvent(new Event("input", { bubbles: true }));
    T(
      "Pasted lines stay one step, with the cursor where it was",
      [S().goals.g.steps[0].text, field.value, field.selectionEnd],
      ["One two", "One two", 5],
    );
    act("l", t => t.set("goals", "g", "steps", 0, "text", "Step a"));
    draw();
    T("Deleting a step goes to the next one", press("Delete the step Step a"), "Step b");
    T("Deleting the last step stays on its goal", press("Delete the step Step b").startsWith("Goal g"), true);
    T("Deleting a goal goes to the next one", press("Delete goal").startsWith("Goal z"), true);
    T("At the last year the focus goes to the other arrow", press("Goals of 2028"), "Goals of 2027");
    show("year", { year: 2027, month: 2, star: null });
    /* a phone has no room for this button */
    T("Closing a month goes to the chart", phone() ? press("Whole year") : press("Whole year").slice(0, 15), phone() ? "missing" : "2027, one light");
    ui.goal = null;
    ui.goalYear = 2027;
    ui.month = 0;
    ui.page = "test";
    draw();
  });

  group("Goals", () => {
    const steps = (d, n) => Array.from({ length: n }, (_, i) => ({ id: "s" + i, text: "s", done: i < d })),
      G = (o, day = "2027-02-26") => {
        at(day);
        reset({
          goals: {
            g: {
              id: "g",
              name: "G",
              why: "",
              steps: [],
              target: null,
              unit: "",
              count: "none",
              manual: 0,
              month: null,
              year: 2027,
              order: 1,
              created: "2026-12-30",
              ...o,
            },
          },
        });
        return goalInfo("g");
      };
    T("Collapsed line", G({ steps: steps(2, 4), month: 3 }).line, "2 of 4 steps, by March");
    T("Steps and a number: the average of the two", G({ steps: steps(1, 4), target: 10, manual: 5 }).frac, 0.375);
    T(
      "Honest pace",
      G({ target: 29.6, manual: 11.4, month: 4 }).pace,
      "You need 2 a week to make it. You are averaging 1.4.",
    );
    T(
      "On track says so",
      G({ target: 20, manual: 11.4, month: 4 }).pace,
      "You need 1 a week to make it. You are averaging 1.4, which is enough.",
    );
    T(
      "In December it waits for January",
      G({ target: 52, count: "workouts", month: 12 }, "2026-12-30").pace,
      "Counting starts on January 1. You will need 1 a week to make it.",
    );
    G({});
    act("d", t => {
      t.set("habits", "h", {
        id: "h",
        name: "Read",
        unit: "pages",
        order: 1,
        created: "2026-12-01",
        rules: [{ from: "2026-12-01", type: "daily", days: [], n: 3, target: 20 }],
      });
      for (const k of ["2026-12-31", "2027-01-05", "2027-02-01"]) {
        t.set("days", k, "habits", { h: { n: 20 } });
        t.set("days", k, "focus", [{ min: 90, at: 1, id: "f" + k }]);
        t.set("days", k, "workout", { split: "run", items: [], runs: [{ km: 5, sec: 1500, at: 1 }] });
      }
    });
    const count = c => {
      act("c", t => t.set("goals", "g", { ...S().goals.g, count: c, target: 100 }));
      return goalNow("g");
    };
    T(
      "Counts by itself: workouts, distance, focus hours, a habit",
      ["workouts", "distance", "focus", "habit:h"].map(count),
      [2, 10, 3, 40],
    );
    const num = x => {
      const v = goalNumber(x);
      return v ? withUnit(v.target, v.unit) : "not a number";
    };
    for (const [a, b] of [
      ["$5000", "$5,000"],
      ["\u20b91,00,000", "\u20b9100,000"],
      ["2,5 kg", "2.5 kg"],
      ["12 books", "12 books"],
      ["5k run", "5 k run"],
      ["$10k", "$10,000"],
      ["lots", "not a number"],
      ["0", "not a number"],
    ])
      T(`Number to reach: ${a}`, num(a), b);
    const gf = x => {
      const v = goalFrom(x);
      return [v.name, v.target, v.unit, v.month];
    };
    T("Typed: Save $5000 by June", gf("Save $5000 by June"), ["Save $5000", 5000, "$", 6]);
    T("Typed: get better in marketing", gf("get better in marketing"), ["Get better in marketing", null, "", null]);
    T("Typed: read 12 books by sept", gf("read 12 books by sept"), ["Read 12 books", 12, "books", 9]);
  });

  group("The day a goal was finished", () => {
    at("2027-06-10", "09:00");
    const goal = o => ({
        id: "g",
        name: "G",
        why: "",
        steps: [],
        target: null,
        unit: "",
        count: "none",
        manual: 0,
        month: null,
        year: 2027,
        order: 1,
        created: "2027-01-01",
        ...o,
      }),
      step = (id, done) => ({ id, text: id, done }),
      put = (k, v, o) => goalDo("g", "x", t => t.set("goals", "g", k, v), o),
      day = () => (S().goals.g.doneAt ? D.at(S().goals.g.doneAt).day : null);
    reset({ goals: { g: goal({ steps: [step("a", true), step("b", false)], target: 3, manual: 1 }) } });
    put("manual", 3);
    T("Its number alone is not all of it", day(), null);
    put("steps", [step("a", true), step("b", true)]);
    T(
      "The last step finishes it, and the comparison knows the day",
      [day(), Compare.goalDay("g")],
      ["2027-06-10", "2027-06-10"],
    );
    at("2027-06-20", "09:00");
    put("manual", 5);
    put("name", "Better");
    T("More of it later keeps the first day", day(), "2027-06-10");
    put("target", 1, { merge: "reach1" });
    put("target", 15, { merge: "reach1" });
    T("While a larger number is typed it is open", day(), null);
    put("target", 5, { merge: "reach1" });
    T("and back at the old one it is the old day", day(), "2027-06-10");
    put("manual", 2);
    T("It loses the day when it drops back", [day(), "doneAt" in S().goals.g], [null, false]);
    put("manual", 5);
    T("and gets a new one the next time", day(), "2027-06-20");
    Store.undo();
    T("Undo takes both back", [day(), S().goals.g.manual], [null, 2]);
    reset({ goals: { g: goal({ steps: [step("a", true)], doneAt: Clock.ms() }) } });
    put("steps", []);
    T("Without its only step it is not finished", goalInfo("g").frac, 0);
    reset({ goals: { g: goal({ target: 2, manual: 2 }) } });
    put("why", "Because");
    T("One finished before days were kept is not given a wrong one", day(), null);
    reset({ goals: { g: goal({ target: 0.5, manual: 0, count: "workouts" }) } });
    put("target", 1);
    T("One that counts by itself needs none", day(), null);
  });
});
