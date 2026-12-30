/* CHECKS: dates, midnight, blocks and repeats */
Tests.add(({ T, group, at, reset }) => {
  group("Dates and midnight", () => {
    reset();
    T("Five past midnight is already the new day here", D.key(new Date(2027, 0, 1, 0, 5)), "2027-01-01");
    T("One minute to midnight is still the old one", D.key(new Date(2026, 11, 31, 23, 59)), "2026-12-31");
    T("The week of Dec 30 starts on Monday and crosses the year", D.week("2026-12-30"), [
      "2026-12-28",
      "2026-12-29",
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
      "2027-01-03",
    ]);
    T(
      "Weekdays: Dec 30, Jan 1, Jan 3, Jan 4",
      ["2026-12-30", "2027-01-01", "2027-01-03", "2027-01-04"].map(D.dow),
      [3, 5, 7, 1],
    );
    T("2027 has 365 different days", new Set(D.range("2027-01-01", "2027-12-31")).size, 365);
    T(
      "Feb 28 plus one day in 2027 and 2028",
      [D.add("2027-02-28", 1), D.add("2028-02-28", 1)],
      ["2027-03-01", "2028-02-29"],
    );
    T(
      "7 AM is 7 AM on every day of the year, clock changes included",
      D.range("2027-01-01", "2027-12-31").filter(k => D.at(D.ms(k, 420)).min !== 420 || D.at(D.ms(k, 420)).day !== k),
      [],
    );
    T("Dates that do not exist are refused", ["2027-02-29", "2027-13-01", "2027-1-1", "x"].map(D.valid), [
      false,
      false,
      false,
      false,
    ]);
    at("2026-12-31", "23:59");
    beat();
    ui.day = ui.today;
    const before = [ui.today, blocksOn(D.today()).length];
    at("2027-01-01", "00:00");
    beat();
    T(
      "Open at midnight on New Year's Eve, it moves to January 1",
      [before[0], ui.today, ui.day],
      ["2026-12-31", "2027-01-01", "2027-01-01"],
    );
    ui.day = "2026-12-25";
    at("2027-01-02", "00:00");
    beat();
    T("If you are looking at another day, that day stays open", [ui.today, ui.day], ["2027-01-02", "2026-12-25"]);
    ui.day = ui.today;
  });

  group("Blocks, repeats and moving", () => {
    at("2026-12-30", "20:00");
    reset();
    addParsed(Parser.parse("every weekday standup at 9:30, buy stamps later", { ...parseCtx("2026-12-30"), now: 390 }));
    const on = k => blocksOn(k).length,
      days = ["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03", "2027-01-04"],
      id = blocksOn("2026-12-31")[0].id,
      rid = id.split("@")[0];
    T("Every weekday: Wed Thu Fri Sat Sun Mon", days.map(on), [1, 1, 1, 0, 0, 1]);
    T(
      "Something for later goes to the tray",
      Object.values(S().later).map(x => x.title),
      ["Buy stamps"],
    );
    act("tick", t => putBlock(t, id, { done: true }));
    T(
      "Ticking one day leaves the others",
      [blocksOn("2026-12-31")[0].done, blocksOn("2027-01-01")[0].done],
      [true, false],
    );
    act("move", t => putBlock(t, `${rid}@2027-01-01`, { day: "2027-01-02" }));
    T("Moving one day moves only that day", days.map(on), [1, 1, 0, 1, 0, 1]);
    act("drop", t => dropBlock(t, `${rid}@2027-01-04`));
    T("Deleting one day", on("2027-01-04"), 0);
    Store.undo();
    T("Undo brings it back", on("2027-01-04"), 1);
    act("end", t => endRepeat(t, rid, "2027-01-05"));
    T("Ending the series keeps the days before", ["2027-01-04", "2027-01-05", "2027-01-06"].map(on), [1, 0, 0]);
    const names = k => blocksOn(k).map(b => `${b.title} ${D.hhmm(b.start)}${b.done ? " done" : ""}`),
      gym = (o = {}) => {
        reset();
        at("2027-01-05", "09:00");
        let id;
        act("x", t => {
          id = addBlock(t, { title: "Gym", day: "2027-01-05", start: 420, end: 480, repeat: { type: "daily" } });
        });
        act("tick", t => putBlock(t, id, { done: true, ...o }));
        return getBlock(id);
      },
      series = () => [names("2027-01-05"), names("2027-01-06")];
    let g0 = gym();
    act("later days", t =>
      changeSeries(t, g0, { title: "Gym", day: "2027-01-05", start: 480, end: 540, repeat: { type: "daily" } }),
    );
    T("Changing a series from a ticked day does not double that day", series(), [["Gym 08:00 done"], ["Gym 08:00"]]);
    g0 = gym();
    act("stop", t => changeSeries(t, g0, { title: "Gym", day: "2027-01-05", start: 420, end: 480 }));
    T("Ending the repeat on a ticked day keeps the tick", series(), [["Gym 07:00 done"], []]);
    g0 = gym();
    act("drop", t => dropSeries(t, g0));
    T("Deleting these days includes the ticked one that is open", series(), [[], []]);
    reset();
    let one;
    act("x", t => {
      one = addBlock(t, { title: "Walk", day: "2027-01-05", start: 420, end: 480 });
      putBlock(t, one, { done: true });
    });
    act("daily", t =>
      startSeries(t, getBlock(one), {
        title: "Walk",
        day: "2027-01-05",
        start: 420,
        end: 480,
        repeat: { type: "daily" },
      }),
    );
    T(
      "Making a ticked block repeat keeps the tick",
      [names("2027-01-05"), names("2027-01-06")],
      [["Walk 07:00 done"], ["Walk 07:00"]],
    );
    reset();
    at("2027-01-05", "09:00");
    act("x", t => {
      addBlock(t, { title: "A", day: "2027-01-05", start: 600, end: 660 });
      addBlock(t, { title: "B", day: "2027-01-05", start: 1410, end: 1440 });
      const c = addBlock(t, { title: "C", day: "2027-01-05", start: 480, end: 540 });
      putBlock(t, c, { done: true });
    });
    runLate("2027-01-05", 30);
    T(
      "Running late moves what is not done and stops at midnight",
      blocksOn("2027-01-05").map(b => `${b.title} ${D.hhmm(b.start)}`),
      ["C 08:00", "A 10:30", "B 23:30"],
    );
    at("2027-01-06", "07:00");
    T(
      "Yesterday's unfinished blocks are offered",
      leftovers("2027-01-05").map(b => b.title),
      ["A", "B"],
    );
    carry(leftovers("2027-01-05"), "2027-01-06", "Brought over");
    T(
      "Brought over at the same hours",
      blocksOn("2027-01-06").map(b => `${b.title} ${D.hhmm(b.start)}`),
      ["A 10:30", "B 23:30"],
    );
    T("And only once", leftovers("2027-01-05").length, 0);
    const land = busy => {
      reset();
      act("x", t => {
        for (const [a, b] of busy) addBlock(t, { title: "busy", day: "2027-01-07", start: a, end: b });
      });
      const r = landing([{ id: "q", title: "Q", start: 1200, end: 1230 }], "2027-01-07")[0];
      return r.later ? "Later" : D.hhmm(r.start);
    };
    T(
      "If 8 PM is taken: next gap that evening, then the morning, then Later",
      [land([]), land([[1170, 1260]]), land([[1200, 1440]]), land([[0, 1440]])],
      ["20:00", "21:00", "07:00", "Later"],
    );
  });
});
