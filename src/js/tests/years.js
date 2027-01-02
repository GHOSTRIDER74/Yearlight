/* CHECKS: goals by year, the change of year, and data from versions 1 and 2 */
Tests.add(({ T, group, at, reset, mem, plan }) => {
  const YEARS = [2026, 2027, 2028, 2029, 2030, 2031, 2032],
    goal = (id, year, o = {}) => ({
      id,
      name: cap(id),
      why: "",
      steps: [],
      target: null,
      unit: "",
      count: "none",
      manual: 0,
      month: null,
      year,
      order: 1,
      created: `${year}-01-01`,
      ...o,
    }),
    goals = (...l) => Object.fromEntries(l.map(g => [g.id, g])),
    run = km => ({ split: "run", items: [], runs: [{ km, sec: km * 300, at: 1 }] }),
    head = () => {
      draw();
      return document.querySelector("#main h1").textContent;
    },
    open = page => {
      ui.page = page;
      if (Pages[page].enter) Pages[page].enter();
      return head();
    },
    top = () => Sheets[Sheets.length - 1],
    press = (el, text) => {
      const b = [...el.querySelectorAll("button")].find(x => x.textContent.trim() === text);
      if (!b) throw new Error(`no button "${text}"`);
      b.click();
    },
    close = () => {
      for (const s of Sheets.slice()) s.close();
    },
    fresh = () => {
      close();
      ui.year = ui.goalYear = undefined;
      ui.goal = null;
      ui.day = ui.today = D.today();
      if (document.activeElement) document.activeElement.blur();
    };

  /* A page without real dialogs, like the one these checks also run in without a browser, still opens and closes them */
  const box = HTMLDialogElement.prototype;
  if (!box.showModal) {
    box.showModal = function () {
      this.open = true;
    };
    box.close = function () {
      this.open = false;
    };
  }

  group("Any year: dates from 2026 to 2032", () => {
    T(
      "Every year has its own number of days, and 366 in 2028 and 2032",
      YEARS.map(y => D.range(`${y}-01-01`, `${y}-12-31`).length),
      [365, 365, 366, 365, 365, 365, 366],
    );
    T(
      "February 29 is a day only in a leap year",
      YEARS.map(y => D.valid(`${y}-02-29`)),
      [false, false, true, false, false, false, true],
    );
    T(
      "The week of January 1 is seven days in a row from a Monday, in both years",
      YEARS.filter(y => {
        const w = D.week(`${y}-01-01`);
        return !(
          D.dow(w[0]) === 1 &&
          w[0] <= `${y}-01-01` &&
          w[6] >= `${y}-01-01` &&
          D.diff(w[0], w[6]) === 6 &&
          D.monday(w[6]) === w[0] &&
          D.week(`${y - 1}-12-31`).includes(`${y - 1}-12-31`)
        );
      }),
      [],
    );
    T(
      "Around New Year both years agree on the week",
      YEARS.filter(y => {
        const a = D.week(`${y}-12-31`),
          b = D.week(`${y + 1}-01-01`);
        return (
          a.some((k, i) => k !== D.add(a[0], i)) ||
          (D.dow(`${y + 1}-01-01`) === 1 ? D.add(a[0], 7) !== b[0] : a.join() !== b.join())
        );
      }),
      [],
    );
    T(
      "7 AM is 7 AM on every one of these days, clock changes included",
      D.range("2026-01-01", "2032-12-31").filter(k => D.at(D.ms(k, 420)).min !== 420 || D.at(D.ms(k, 420)).day !== k),
      [],
    );
    T("The last minute of February 29 is still February 29", D.at(D.ms("2032-02-29", 1439)).day, "2032-02-29");
    T(
      "Midnight on every December 31: the planner moves to January 1",
      YEARS.filter(y => {
        at(`${y}-12-31`, "23:59");
        beat();
        ui.day = ui.today;
        at(`${y + 1}-01-01`, "00:00");
        beat();
        return ui.today !== `${y + 1}-01-01` || ui.day !== ui.today;
      }),
      [],
    );
    T(
      "A goal for February is due on its last day",
      YEARS.map(y => {
        at(`${y}-02-10`);
        reset({ goals: goals(goal("g", y, { month: 2 })) });
        return goalInfo("g").due.slice(8);
      }),
      ["28", "28", "29", "28", "28", "28", "29"],
    );
    T(
      "Half of 52 by July 1 is enough in every year",
      YEARS.filter(y => {
        at(`${y}-07-01`);
        reset({ goals: goals(goal("g", y, { target: 52, manual: 26, unit: "books", month: 12 })) });
        return !goalInfo("g").pace.endsWith("You are averaging 1, which is enough.");
      }),
      [],
    );
    at("2027-01-10");
    reset();
    T(
      "feb 29, typed in January 2027, means the next one there is",
      plan("feb 29 dentist at 4"),
      "dentist 16:00-16:30 on Feb 29",
    );
    T("And that is in 2028", Parser.parse("feb 29 dentist at 4", parseCtx(D.today()))[0].day, "2028-02-29");
    at("2028-02-29");
    T("On the day itself it is today", Parser.parse("feb 29 dentist at 4", parseCtx(D.today()))[0].day, "2028-02-29");
    T(
      "The day after it is four years away",
      (at("2028-03-01"), Cmd.find("feb 29")[0].label),
      "Open Sunday, February 29, 2032",
    );
    at("2027-06-16");
    T(
      "A day of another year says which, unless it is only days away",
      [D.long("2026-06-16"), D.long("2027-12-31"), D.rel("2026-03-02"), datesText("2025-12-29", "2026-01-04")],
      ["Tuesday, June 16, 2026", "Friday, December 31", "Mon, Mar 2, 2026", "December 29 to January 4, 2026"],
    );
    at("2027-01-02");
    T("Two days after New Year, December needs no year", D.long("2026-12-31"), "Thursday, December 31");
  });

  group("Any year: weeks and days across New Year", () => {
    for (const y of [2027, 2028, 2032]) {
      const eve = `${y - 1}-12-31`,
        day = `${y}-01-01`,
        mon = D.monday(day);
      at(day, "20:00");
      reset();
      act("x", t => {
        for (const k of [mon, eve, day])
          t.set("days", k, { workout: run(5), focus: [{ min: 30, at: 1, id: "f" + k }], water: [{ ml: 2500, at: 1 }] });
      });
      const logged = new Set([mon, eve, day]).size;
      T(
        `The week of New Year ${y} counts both sides`,
        [weekStats(mon, day).workouts, weekStats(mon, day).km, weekStats(mon, day).focus],
        [logged, logged * 5, logged * 30],
      );
      T(
        `And each day belongs to one year only`,
        [yearNumbers(y - 1).lit, yearNumbers(y).lit, yearsKept()],
        [logged - 1, 1, [y - 1, y]],
      );
    }
    at("2027-12-30");
    reset();
    act("r", t =>
      t.set("repeats", "r", { id: "r", title: "Gym", start: 420, end: 480, type: "weekdays", from: "2027-12-30" }),
    );
    T(
      "A repeating block runs on into the new year and over February 29",
      ["2027-12-31", "2028-01-01", "2028-01-03", "2028-02-29"].map(k => blocksOn(k).length),
      [1, 0, 1, 1],
    );
    reset({
      habits: {
        h: {
          id: "h",
          name: "Read",
          unit: "",
          order: 1,
          created: "2028-02-27",
          rules: [{ from: "2028-02-27", type: "daily", days: [], n: 3, target: 1 }],
        },
      },
    });
    at("2028-03-01");
    act("h", t => {
      for (const k of ["2028-02-27", "2028-02-28", "2028-02-29", "2028-03-01"])
        t.set("days", k, "habits", { h: { n: 1 } });
    });
    T("A streak counts February 29", habitStats("h", "2028-03-01").cur, 4);
  });

  group("Goals belong to a year", () => {
    at("2027-06-16");
    reset();
    const gf = x => {
      const g = goalFrom(x);
      return [g.name, g.target, g.month, g.year];
    };
    for (const [a, b] of [
      ["Run a marathon by march 2028", ["Run a marathon", null, 3, 2028]],
      ["Read 30 books by the end of 2028", ["Read 30 books", 30, null, 2028]],
      ["Save $5000 by June, 2029", ["Save $5000", 5000, 6, 2029]],
      ["learn to sail in 2030.", ["Learn to sail in 2030", null, null, 2030]],
      ["learn to sail by 2030", ["Learn to sail", null, null, 2030]],
      ["learn to sail in the end of 2030", ["Learn to sail", null, null, 2030]],
      ["read 12 books published in 2027", ["Read 12 books published in 2027", 12, null, 2027]],
      ["beat the marathon time I set in 2025", ["Beat the marathon time I set in 2025", null, null, null]],
      ["beat the time I ran in april 2025", ["Beat the time I ran in april 2025", null, null, null]],
      ["read the report they wrote in march 2027", ["Read the report they wrote in march 2027", null, null, null]],
      ["read 12 books by june 2027", ["Read 12 books", 12, 6, 2027]],
      ["Move house before 2029", ["Move house", null, null, 2028]],
      ["100 workouts next year", ["100 workouts", 100, null, 2028]],
      ["ship it by may next year", ["Ship it", null, 5, 2028]],
      ["Finish the 2027 taxes by april", ["Finish the 2027 taxes", null, 4, null]],
      ["File the taxes for 2026", ["File the taxes for 2026", null, null, null]],
      ["Read 12 books", ["Read 12 books", 12, null, null]],
    ])
      T(`Typed: ${a}`, gf(a), b);
    const add = (day, text, page = "goals", view) => {
      fresh();
      at(day);
      reset();
      open(page);
      if (view) ui.goalYear = view;
      addGoal(text);
      const asked = Sheets.length,
        y = goalYear(goalList()[0]);
      close();
      return [y, asked];
    };
    T("In June a goal is for this year, and nothing is asked", add("2027-06-16", "Read 12 books"), [2027, 0]);
    T("By a month that has passed means the next one", add("2027-06-16", "Read 12 books by march"), [2028, 0]);
    T("By this month still means this year", add("2027-06-16", "Read 12 books by june"), [2027, 0]);
    T("Added while looking at 2029, it is for 2029", add("2027-06-16", "Read 12 books", "goals", 2029), [2029, 0]);
    T("A year that is over gets no new goals", add("2027-06-16", "Read 12 books", "goals", 2026), [2027, 0]);
    T("On November 30 nothing is asked", add("2027-11-30", "Read 12 books")[1], 0);
    T("On December 1 it asks", add("2027-12-01", "Read 12 books")[1], 1);
    T(
      "On December 31 too, and closing it without an answer keeps the goal",
      add("2027-12-31", "Read 12 books"),
      [2028, 1],
    );
    T("Not when the words say it", add("2027-12-31", "Read 12 books by march"), [2028, 0]);
    T("Not even in the last days", add("2027-12-31", "Read 12 books this year"), [2027, 0]);

    fresh();
    at("2027-12-10");
    reset({ goals: goals(goal("old", 2027)) });
    open("goals");
    addGoal("Read 12 books");
    T("The question", top().el.querySelector("h2").textContent, "This year or next?");
    const held = new KeyboardEvent("keydown", { key: "Enter", repeat: true, bubbles: true, cancelable: true }),
      pressed = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }),
      answer = top().el.querySelector("[data-focus]");
    T(
      "An Enter key still held down does not answer it, a new press does",
      [answer.dispatchEvent(held), answer.dispatchEvent(pressed)],
      [false, true],
    );
    press(top().el, "Next year, 2028");
    T(
      "Next year: the goal moves there and the page follows",
      [goalYear(goalList().find(g => g.id !== "old")), Sheets.length, head()],
      [2028, 0, "Your goals for 2028"],
    );
    Store.undo();
    T("One undo takes back the goal and the answer together", Object.keys(S().goals), ["old"]);

    fresh();
    at("2027-06-16");
    reset({
      goals: goals(
        goal("a", 2026, { count: "distance", target: 100 }),
        goal("b", 2027, { count: "distance", target: 100, month: 12 }),
        goal("c", 2028, { count: "distance", target: 100, month: 2 }),
      ),
    });
    act("x", t => {
      for (const [k, km] of [
        ["2026-12-31", 7],
        ["2027-01-01", 5],
        ["2027-06-01", 4],
      ])
        t.set("days", k, "workout", run(km));
    });
    T("Numbers count only inside the goal's own year", ["a", "b", "c"].map(goalNow), [7, 9, 0]);
    T(
      "By February 2028 ends on the 29th, and counting waits for January",
      [goalInfo("c").due, goalInfo("c").pace.slice(0, 32)],
      ["2028-02-29", "Counting starts on January 1. Yo"],
    );
    T(
      "A finished year says how it ended, not what is left to do",
      goalInfo("a").pace,
      "2026 ended with 7 of 100 done.",
    );
    T("Goals opens on this year", open("goals"), "Your goals for 2027");
    const arrow = name => document.querySelector(`#main [aria-label="${name}"]`);
    arrow("Goals of 2026").click();
    T(
      "The year before can still be read, without a box to add to it",
      [head(), document.querySelectorAll("#main .goal").length, !!document.querySelector('[aria-label="Add a goal"]')],
      ["Your goals for 2026", 1, false],
    );
    T("There is nothing before the first year", arrow("Goals of 2025").disabled, true);
    act("tick", t =>
      t.set("blocks", "w", { id: "w", title: "Walk", day: "2025-03-03", start: 540, end: 570, done: true }),
    );
    head();
    T("Unless a year before it holds a plan that was ticked off", arrow("Goals of 2025").disabled, false);
    fresh();
    ui.goalYear = 2026;
    ui.page = "today";
    Cmd.find("goal wash the car")
      .find(x => x.id === "goal")
      .run();
    T(
      "From another page a goal is for this year, whatever Goals was left on",
      goalList()
        .filter(g => g.name === "Wash the car")
        .map(goalYear),
      [2027],
    );
    ui.page = "goals";
    ui.goalYear = 2028;
    const quick = Cmd.run("goal plant a tree", "goal");
    T(
      "Quick add too, with the planner left on another year",
      [goalYear(goalList().find(g => g.name === "Plant a tree")), quick.say],
      [2027, "Added Plant a tree"],
    );
    const trees = () => goalList().filter(g => g.name === "Plant a tree").length,
      again = text => {
        const x = Cmd.find(text)[0];
        ui.page = "today";
        x.run();
        return [x.label, ui.page, trees()];
      };
    T("A goal typed again says so, opens Goals and adds nothing", again("goal plant a tree"), [
      "You already have that goal",
      "goals",
      1,
    ]);
    T("With a month at the end it is still the same goal", again("goal Plant a tree by october"), [
      "You already have that goal",
      "goals",
      1,
    ]);
    T(
      "For another year it can be added",
      Cmd.find("goal plant a tree by 2029")[0].label,
      "Add the goal “Plant a tree”",
    );
    goalDraft = "a long goal I am still writing";
    Cmd.run("goal call Sam", "goal");
    T("and what was being written on the page stays", goalDraft, "a long goal I am still writing");
    goalDraft = "";
    history.replaceState(null, "", location.pathname + location.search);
    fresh();
    at("2026-12-30");
    reset({ goals: goals(goal("b", 2027)) });
    T("Goals already waiting for next year are shown, not an empty page", open("goals"), "Your goals for 2027");
    fresh();
    at("2028-05-01");
    reset();
    fresh();
    T("Only the real year is named", [open("goals"), open("year")], ["Your goals for 2028", "Your 2028"]);
    T(
      "No heading says 2027 in 2028",
      PAGES.map(p => open(p[0])).filter(x => x.includes("2027")),
      [],
    );
    T("Nor does the title of the tab", (Focus.beat(), document.title), "Yearlight");
  });

  group("Carrying goals into a new year", () => {
    fresh();
    at("2028-01-03");
    reset({
      goals: goals(
        goal("steps", 2027, {
          steps: [
            { id: "1", text: "a", done: true },
            { id: "2", text: "b", done: false },
          ],
          month: 9,
        }),
        goal("runs", 2027, { count: "workouts", target: 10 }),
        goal("money", 2027, { target: 5000, unit: "$", manual: 3200, month: 12 }),
        goal("won", 2027, { target: 5, manual: 5 }),
        goal("ticked", 2027, { doneAt: 5 }),
      ),
    });
    act("x", t => t.set("days", "2027-03-03", "workout", run(5)));
    T(
      "Only unfinished goals are offered",
      goalsLeft(2027).map(g => g.id),
      ["money", "runs", "steps"],
    );
    const before = JSON.stringify(S().goals),
      x = carryGoals(["money", "runs", "steps"], 2028),
      now = id => S().goals[goalNext(id).id];
    T(
      "Steps and hand-counted numbers go on, a count by itself starts again",
      [now("steps").steps.map(s => s.done), now("money").manual, goalNow(goalNext("runs").id), goalNow("runs")],
      [[true, false], 3200, 0, 1],
    );
    T(
      "The copy belongs to the new year and knows where it came from",
      [now("steps").year, now("steps").month, now("steps").from, now("steps").created],
      [2028, 9, "steps", "2028-01-03"],
    );
    T("The old goal stays as it ended", JSON.stringify(S().goals.money), JSON.stringify(JSON.parse(before).money));
    T("And says where it went", goalInfo("steps").pace, "2027 ended with 1 of 2 steps done. It goes on in 2028.");
    T("Nothing is offered twice", [goalsLeft(2027).length, carryGoals(["steps"], 2028)], [0, null]);
    at("2028-01-24");
    T(
      "What was saved before is not counted as this year's pace",
      goalInfo(goalNext("money").id).pace.endsWith("You are averaging $0."),
      true,
    );
    T(
      "It survives saving and opening",
      (({ year, from, month, steps }) => [year, from, month, steps.length])(
        sanitize(clone(S())).goals[goalNext("steps").id],
      ),
      [2028, "steps", 9, 2],
    );
    Store.undo(x);
    T("One undo takes them all back", JSON.stringify(S().goals), before);
    at("2028-04-10");
    carryGoals(["steps"], 2028);
    act("m", t => t.set("goals", "steps", "month", 2));
    T("A month still ahead is kept", now("steps").month, 9);
    act("d", t => t.del("goals", goalNext("steps").id));
    carryGoals(["steps"], 2028);
    T("A month already gone is left open", now("steps").month, null);
    const names = [
      "Read 24 books in 2027",
      "Run a marathon in 2027",
      "Swim during 2027.",
      "Read the books published in 2027",
      "File the taxes for 2027",
      "Beat my time in 2025",
      "Flat 2027",
    ];
    reset({ goals: goals(...names.map(n => goal(n, 2027))) });
    carryGoals(names, 2028);
    T(
      "A name that ends in its year gets the new one, unless the year says which books or taxes",
      names.map(n => now(n).name),
      ["Read 24 books in 2028", "Run a marathon in 2028", "Swim during 2028.", ...names.slice(3)],
    );
    T(
      "The old goals keep their names",
      names.map(n => S().goals[n].name),
      names,
    );
  });

  group("The first open of a new year", async () => {
    const start = (day, hm) => {
        fresh();
        at("2027-12-31", "22:00");
        reset({ goals: goals(goal("a", 2027), goal("b", 2027), goal("done", 2027, { doneAt: 3 })) });
        act("x", t => t.set("days", "2027-12-31", "water", [{ ml: 500, at: 1 }]));
        ui.page = "today";
        at(day, hm);
        Store.bump();
        ui.today = ui.day = D.today();
      },
      mine = y => goalsIn(y).map(g => g.name);
    start("2027-12-31", "23:59");
    NewYear.check();
    T("On December 31 nothing is shown yet", [NewYear.due(), Sheets.length], [null, 0]);
    ui.year = ui.goalYear = 2027;
    at("2028-01-01", "00:00");
    Store.bump();
    NewYear.check();
    T(
      "At midnight the look back opens",
      [NewYear.due(), top().el.querySelector("h2").textContent],
      [2027, "Your 2027"],
    );
    T("And pages left on this year move on with it", [ui.year, ui.goalYear], [2028, 2028]);
    T(
      "It holds the numbers of the old year and only the unfinished goals",
      [
        YourYear.body(2027).c.length > 0,
        [...top().el.querySelectorAll('[role="checkbox"]')].map(b => b.getAttribute("aria-label")),
      ],
      [true, ["Carry over A", "Carry over B"]],
    );
    NewYear.check();
    T("Asking again while it is open does not open a second one", Sheets.length, 1);
    top().el.querySelector('[role="checkbox"]').click();
    top().draw();
    press(top().el, "Carry over 1 goal");
    T("Only the goals still ticked go along", [mine(2028), mine(2027)], [["B"], ["A", "B", "Done"]]);
    NewYear.check();
    T("It is offered once", [S().years[2027], NewYear.due(), Sheets.length], [{ asked: true }, null, 0]);
    Store.undo();
    T("Undo takes the goals back, not the look back", [mine(2028), NewYear.due()], [[], null]);
    T("Saved with the rest", sanitize(clone(S())).years, { 2027: { asked: true } });

    start("2028-01-02", "09:00");
    NewYear.check();
    close();
    T("Closing it any way counts as seen, and carries nothing", [mine(2028), NewYear.due()], [[], null]);

    start("2028-01-02", "09:00");
    const line1 = [],
      locks = { request: (name, o, f) => (line1.push(name), Promise.resolve({ name }).then(f)) };
    NewYear.check(locks);
    act("s", t => t.set("years", "2027", "asked", true), { undo: false });
    await null;
    await null;
    T("A window that waited its turn does not show it again", [line1.length, Sheets.length], [1, 0]);
    act("s", t => t.del("years", "2027"), { undo: false });
    NewYear.check(locks);
    await null;
    await null;
    T("The one whose turn it is does", Sheets.length, 1);
    close();
    start("2028-01-02", "09:00");
    /* The other window closed it, but the browser has not passed that on yet */
    NewYear.check({
      request: async (name, ...o) => (o.length > 1 ? o[1](null) : new Promise(done => setTimeout(done, 80)).then(o[0])),
    });
    await new Promise(done => setTimeout(done, 130));
    act("s", t => t.set("years", "2027", "asked", true), { undo: false });
    await new Promise(done => setTimeout(done, 1300));
    T("A window that waited gives the news a moment to arrive", Sheets.length, 0);
    close();
    start("2028-01-02", "09:00");
    NewYear.check({
      request: async () => {
        throw new Error("SecurityError");
      },
    });
    await new Promise(done => setTimeout(done));
    T("Without turns in this browser it is shown as well", Sheets.length, 1);
    close();

    start("2028-01-02", "09:00");
    const other = sheet("Something else", () => h("p", "x"));
    NewYear.check();
    T("It does not cover another dialog", Sheets.length, 1);
    other.close();
    draw();
    const line = document.querySelector("#main .notice");
    T("Then Today offers it in a line", line.textContent.startsWith("2027 is ready to look back on."), true);
    press(line, "Not now");
    T("Not now is an answer", NewYear.due(), null);

    start("2030-05-05", "09:00");
    T("After two years away it is still the last year with something in it", NewYear.due(), 2027);
    fresh();
    at("2028-01-01");
    reset();
    T("Someone new is not shown an empty year", NewYear.due(), null);
    act("f", t => t.set("days", "2028-01-01", "water", [{ ml: 500, at: 1 }]));
    T("Nor the year they are in", NewYear.due(), null);
    reset({ profile: { name: "", created: null }, goals: goals(goal("a", 2027)) });
    T("Nor someone who has not started", NewYear.due(), null);
    close();
  });

  group("Data from versions 1 and 2", () => {
    at("2028-03-01");
    const old = (v, more) => ({
        v,
        rev: 3,
        savedAt: 5,
        profile: { name: "Asha", created: "2026-12-30" },
        settings: { weight: "lb" },
        blocks: { b: { id: "b", title: "Gym", day: "2028-02-29", start: 420, end: 480, done: true } },
        days: { "2026-12-31": { water: [{ ml: 250, at: 1 }] }, "2028-02-29": { water: [{ ml: 500, at: 1 }] } },
        goals: {
          a: { id: "a", name: "Early", created: "2026-12-30", month: 3 },
          b: { id: "b", name: "In it", created: "2027-05-01" },
          c: { id: "c", name: "Later", created: "2028-02-29" },
          d: { id: "d", name: "Broken", created: "2027-02-29" },
        },
        ...more,
      }),
      years = s => ["a", "b", "c", "d"].map(id => s.goals[id].year);
    for (const v of [1, 2]) {
      const raw = JSON.stringify(old(v, v === 2 ? { customDays: {} } : {})),
        ls = mem();
      ls.setItem("k", raw);
      const A = makeStore("k", ls);
      T(
        `Version ${v} opens, and every goal keeps the year it was shown under`,
        [A.load(), A.s.v, years(A.s)],
        ["ok", 3, [2027, 2027, 2028, 2027]],
      );
      T(
        "Its days are all there, February 29 too",
        [Object.keys(A.s.days), A.s.blocks.b.day, A.s.settings.weight],
        [["2026-12-31", "2028-02-29"], "2028-02-29", "lb"],
      );
      const x = A.readImport(JSON.stringify({ app: "planner-2027", state: old(v) }));
      T(`An export of version ${v} imports the same`, [x.error, years(x.state)], [undefined, [2027, 2027, 2028, 2027]]);
      A.act("n", t => t.set("profile", "name", "Asha B"));
      A.save();
      const B = makeStore("k", ls);
      B.load();
      T("Saved and opened again, nothing moves", [B.s.v, years(B.s), B.s.years], [3, [2027, 2027, 2028, 2027], {}]);
    }
    const s = sanitize({
      goals: { a: { name: "x", year: 2031 }, b: { name: "y", year: 99999 }, c: { name: "z" } },
      years: { 2027: { asked: true, evil: 1 }, x: { asked: true }, __proto__: { asked: true }, 2028: 5 },
    });
    T(
      "A goal without a date gets one in its own year, and a year that cannot be is cut down",
      [s.goals.a.created, s.goals.b.year, s.goals.c.year, s.years],
      ["2031-01-01", 2100, 2028, { 2027: { asked: true } }],
    );
  });

  group("The sample planner follows the year", () => {
    const at1740 = y => at(`${y}-06-16`, "17:40");
    T(
      "It starts on the Monday of the week with January 1 and opens on a leg day, just begun",
      YEARS.filter(y => {
        at1740(y);
        const st = demoState(),
          first = D.monday(`${y}-01-01`),
          mine = Object.keys(st.days).filter(k => k >= first),
          w = st.days[`${y}-06-16`].workout;
        return !(
          mine.length === D.diff(first, `${y}-06-16`) + 1 &&
          mine.sort()[0] === first &&
          w.split === "legs" &&
          sum(w.items, x => x.sets.filter(s => s.done).length) === 2
        );
      }),
      [],
    );
    T(
      "Every year has a lighter one before it, looked back on already",
      YEARS.filter(y => {
        at1740(y);
        const st = demoState(),
          was = Object.keys(st.days).filter(k => k.startsWith(`${y - 1}-`));
        return !(
          was.length > 200 &&
          was.length < 330 &&
          was.includes(`${y - 1}-06-16`) &&
          new Set(was.map(k => k.slice(5, 7))).size === 12 &&
          !Object.keys(st.days).some(k => k < `${y - 1}-01-01`) &&
          st.years[y - 1].asked &&
          Object.values(st.goals).some(g => g.year === y - 1)
        );
      }),
      [],
    );
    for (const k of ["2026-12-31", "2027-01-01", "2028-02-29", "2032-12-31"]) {
      at(k, "17:40");
      const a = demoState(),
        b = JSON.stringify(demoState());
      T(
        `On ${k}: the same twice, nothing from the future, and nothing lost to the checks`,
        [
          JSON.stringify(a) === b,
          Object.keys(a.days).filter(d => d > k).length,
          Object.keys(sanitize(clone(a)).days).length === Object.keys(a.days).length,
          Object.values(a.goals).filter(g => g.from && !a.goals[g.from]).length,
        ],
        [true, 0, true, 0],
      );
    }
    at("2027-06-16", "00:10");
    const late = demoState().days["2027-06-16"];
    T(
      "Just after midnight, nothing of today has happened",
      [late.water.length, late.focus.length, Object.keys(late.habits).length, !!late.workout],
      [0, 0, 0, false],
    );
    at1740(2027);
    fresh();
    loadDemo();
    T(
      "The sample of this year stays, one from another year or day is made again",
      ["2027-06-16", "2027-06-17", "2028-06-16", "2026-06-16", "2027-11-01"].map(k => {
        at(k, "17:40");
        return demoStale();
      }),
      [false, false, true, true, true],
    );
    act("n", t => t.set("profile", "name", "Asha"));
    T("Never under someone else's name", demoStale(), false);
    at1740(2028);
    loadDemo();
    T(
      "Both years can be opened",
      [
        yearsKept(),
        open("year"),
        ((ui.year = 2027), head()),
        document.querySelector('[aria-label="Your 2026"]').disabled,
      ],
      [[2027, 2028], "Your 2028", "Your 2027", true],
    );
    fresh();
    reset();
  });
});
