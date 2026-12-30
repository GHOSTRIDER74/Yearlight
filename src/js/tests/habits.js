/* CHECKS: habits, streaks and the day score */
Tests.add(({ T, group, at, reset, habit }) => {
  group("Habits and streaks", () => {
    at("2026-12-30", "20:00");
    reset();
    const st = id => {
      const x = habitStats(id, D.today());
      return `${x.cur} now, ${x.best} best, in ${x.unit}s`;
    };
    habit("daily", {}, "2026-12-26", { "2026-12-26": 1, "2026-12-27": 1, "2026-12-28": 1, "2026-12-29": 1 });
    T("Today is not a miss until it ends", st("daily"), "4 now, 4 best, in days");
    habit("missed", {}, "2026-12-25", { "2026-12-25": 1, "2026-12-26": 1, "2026-12-27": 1, "2026-12-29": 1 });
    T("A missed day breaks the streak", st("missed"), "1 now, 3 best, in days");
    habit("skipped", {}, "2026-12-26", { "2026-12-26": 1, "2026-12-27": 1, "2026-12-28": "skip", "2026-12-29": 1 });
    T("A skipped day protects it", st("skipped"), "3 now, 3 best, in days");
    habit("chosen", { type: "days", days: [1, 3, 5] }, "2026-12-23", {
      "2026-12-23": 1,
      "2026-12-25": 1,
      "2026-12-28": 1,
    });
    T("Days that are not scheduled never break it", st("chosen"), "3 now, 3 best, in days");
    habit("weekly", { type: "weekly", n: 3 }, "2026-12-14", {
      "2026-12-14": 1,
      "2026-12-16": 1,
      "2026-12-18": 1,
      "2026-12-21": 1,
      "2026-12-22": 1,
      "2026-12-27": 1,
      "2026-12-28": 1,
    });
    T("Three times a week counts whole weeks, and this week is still open", st("weekly"), "2 now, 2 best, in weeks");
    habit("pages", { target: 20 }, "2026-12-28", { "2026-12-28": 20, "2026-12-29": 8 });
    T("8 of 20 pages is not done", st("pages"), "0 now, 1 best, in days");
    reset();
    habit("across", {}, "2026-12-30", { "2026-12-30": 1, "2026-12-31": 1, "2027-01-01": 1, "2027-01-02": 1 });
    at("2027-01-02");
    T("A streak runs across New Year", st("across"), "4 now, 4 best, in days");
    const hf = s => {
      const o = habitFrom(s);
      return [o.name, o.target, o.unit, onText(o)].filter(Boolean).join(", ");
    };
    T("Typed: read 20 pages", hf("read 20 pages"), "Read, 20, pages, Every day");
    T("Typed: gym 3 times a week", hf("gym 3 times a week"), "Gym, 1, 3 times a week");
    T("Typed: stretch on mon and thu", hf("stretch on mon and thu"), "Stretch, 1, Mon and Thu");
    T("Typed: put on sunscreen", hf("put on sunscreen"), "Put on sunscreen, 1, Every day");
    T("Typed: drink 2 liters of water", hf("drink 2 liters of water"), "Drink water, 2, liters, Every day");
    T("Typed: 50 push ups", hf("50 push ups"), "Push ups, 50, Every day");
    T("Typed: walk 10,000 steps", hf("walk 10,000 steps"), "Walk, 10000, steps, Every day");
    at("2027-01-31", "20:00");
    reset();
    const log = {};
    for (let i = 0; i < 30; i++) if (i % 2) log[D.add("2027-01-01", i)] = 1;
    habit("swapped", { type: "daily" }, "2027-01-01", log);
    act("r", t =>
      t.set(
        "habits",
        "swapped",
        "rules",
        S().habits.swapped.rules.concat({ from: "2027-01-31", type: "weekly", days: [], n: 1, target: 1 }),
      ),
    );
    T(
      "A switch from days to weeks starts the count again, and says when",
      () => {
        const x = habitStats("swapped", D.today());
        return [x.cur, x.best, x.unit, x.chances, x.since];
      },
      [1, 1, "week", 1, "2027-01-31"],
    );
    reset();
    habit("old", {}, "2027-01-29", { "2027-01-29": 1 });
    const was = [scoreOn("2027-01-29"), scoreOn("2027-01-30")];
    act("a", t => {
      t.set("habits", "old", "archived", true);
      t.set("habits", "old", "ended", "2027-01-31");
    });
    T(
      "Archiving a habit leaves the days before it alone",
      [[scoreOn("2027-01-29"), scoreOn("2027-01-30")], scoreOn("2027-01-31")],
      [was, null],
    );
    reset();
    habit("water", { target: 8 }, "2027-01-30", { "2027-01-30": "skip" });
    setHabit(S().habits.water, "2027-01-30", 0);
    T("A skipped day stays skipped at 0", habitSkipped(S().habits.water, "2027-01-30"), true);
    setHabit(S().habits.water, "2027-01-30", 8);
    T("And counts once it is done", habitDone(S().habits.water, "2027-01-30"), true);
    skipHabit(S().habits.water, "2027-01-30", true);
    T(
      "Skipping a day that was done takes the tick off",
      [habitDone(S().habits.water, "2027-01-30"), habitSkipped(S().habits.water, "2027-01-30")],
      [false, true],
    );
  });

  group("Day score", () => {
    at("2026-12-30", "20:00");
    reset();
    const today = D.today();
    T("Nothing planned or logged has no score", scoreOn(today), null);
    act("b", t => {
      for (let i = 0; i < 4; i++) {
        const id = addBlock(t, { title: "b" + i, day: today, start: 540 + i * 60, end: 600 + i * 60 });
        if (i < 3) putBlock(t, id, { done: true });
      }
      t.set("weekPlans", [
        { from: "2026-12-21", map: { 1: "rest", 2: "rest", 3: "rest", 4: "rest", 5: "rest", 6: "rest", 7: "rest" } },
      ]);
    });
    for (let i = 0; i < 4; i++) habit("h" + i, {}, today, i < 2 ? { [today]: 1 } : {});
    addWater(2500);
    T("3 of 4 blocks, 2 of 4 habits, rest day, water goal met", scoreOn(today), 72);
    T("A day ahead has no score", scoreOn("2027-01-05"), null);
    T(
      "Only blocks: the other parts drop out",
      scoreFrom({ blocks: 0.5, habits: null, workout: null, water: null }),
      50,
    );
    T("Everything done is 100", scoreFrom({ blocks: 1, habits: 1, workout: 1, water: 1 }), 100);
    T("Water streak", waterStreak(today), 1);
    Store.undo();
    T("Water can be undone", [waterOn(today), waterStreak(today)], [0, 0]);
  });
});
