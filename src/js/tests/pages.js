/* CHECKS: reviews, the command bar, and every page drawn once */
Tests.add(({ T, group, at, reset }) => {
  group("Year, reviews and command bar", () => {
    T(
      "One light for every day, wide and on a phone: 2027 and 2028",
      [2027, 2028].flatMap(y =>
        [false, true].map(rows => {
          const g = document.createElement("canvas").getContext("2d"),
            days = g
              ? paintYear(g, 1000, 600, y, { rows, month: rows ? 0 : 2 }).map(d => d.k)
              : D.range(`${y}-01-01`, `${y}-12-31`);
          return [new Set(days).size, days[0], days[days.length - 1]].join(" ");
        }),
      ),
      [
        "365 2027-01-01 2027-12-31",
        "365 2027-01-01 2027-12-31",
        "366 2028-01-01 2028-12-31",
        "366 2028-01-01 2028-12-31",
      ],
    );
    T(
      "This week against the last",
      reviewRows(
        {
          score: 70.4,
          done: 9,
          blocks: 12,
          hDone: 0,
          hAll: 0,
          workouts: 0,
          kg: 0,
          km: 5,
          focus: 120,
          water: 4,
          mood: 4,
        },
        {
          score: 60,
          done: 5,
          blocks: 10,
          hDone: 0,
          hAll: 0,
          workouts: 0,
          kg: 0,
          km: 5,
          focus: 150,
          water: 5,
          mood: null,
        },
      ).map(r => `${r[0]}: ${r[3] || "nothing to compare"}`),
      [
        "Day score: up 10",
        "Blocks done: up 25",
        "Distance run: same",
        "Focus: down 30 min",
        "Water goal met: down 1 day",
        "Mood: nothing to compare",
      ],
    );
    at("2027-03-01");
    reset();
    const day = i => D.add("2027-02-01", i),
      fill = n =>
        act("p", t => {
          for (let i = 0; i < n; i++) {
            const train = i % 2 === 0;
            t.set("days", day(i), "journal", {
              mood: train ? 4 + (i % 4 === 0) : 3,
              energy: 3,
              highlight: "",
              text: "",
              at: 1,
            });
            if (train)
              t.set("days", day(i), "workout", { split: "run", items: [], runs: [{ km: 5, sec: 1500, at: 1 }] });
          }
        });
    fill(13);
    T("No patterns before 14 days", [patterns(D.today()).days, patterns(D.today()).list], [13, []]);
    fill(20);
    T(
      "Then plain averages with the day count",
      patterns(D.today()).list.includes("Mood averages 4.5 on training days and 3.0 on others (20 days)."),
      true,
    );
    at("2027-01-05", "10:00");
    reset({
      habits: {
        r: {
          id: "r",
          name: "Read",
          unit: "",
          order: 1,
          created: "2027-01-01",
          rules: [{ from: "2027-01-01", type: "daily", days: [], n: 3, target: 1 }],
        },
      },
    });
    for (const [q, want] of [
      ["water 500", "Add 500 ml of water"],
      ["bench 80x5", "Log Bench press"],
      ["focus 50", "Focus for 50 minutes"],
      ["habit read", "Mark Read done"],
      ["journal", "Open Journal"],
      ["jan 20", "Open Wednesday, January 20"],
      ["dentist at 4 tomorrow", "Plan Dentist"],
      ["goal read 12 books", "Add the goal “Read 12 books”"],
      ["note met Sam at 5", "Write in today's journal"],
      ["later call Dad at 5", "Keep “Call Dad at 5” in Later"],
      ["habit draw 20 minutes", "Add “Draw 20 minutes” as a new habit"],
    ])
      T(`Ctrl K: ${q}`, () => Cmd.find(q)[0].label, want);
  });

  group("Small things on the way through a day", async () => {
    const show = (id, plan) => {
        ui.page = id;
        ui.day = D.today();
        if (Pages[id].enter) Pages[id].enter();
        ui.plan = !!plan;
        draw();
      },
      all = css => [...document.querySelectorAll("#main " + css)],
      one = css => all(css)[0],
      soon = () => new Promise(done => setTimeout(done, 20)),
      press = async key => {
        const o = { key, bubbles: true, cancelable: true };
        document.activeElement.dispatchEvent(new KeyboardEvent("keydown", o));
        await soon();
        document.activeElement.dispatchEvent(new KeyboardEvent("keyup", o));
        await soon();
      },
      held = () => {
        const e = document.activeElement;
        return e.getAttribute("aria-label") || e.textContent;
      };
    at("2027-01-05", "10:00");
    reset();
    act("x", t => {
      for (let i = 0; i < 8; i++) {
        const id = addBlock(t, { title: "B" + i, day: D.today(), start: 600 + i * 30, end: 630 + i * 30 });
        if (i < 6) putBlock(t, id, { done: true });
      }
      const weekly = { from: "2027-01-01", type: "weekly", days: [], n: 2, target: 1 };
      t.set("habits", "w", { id: "w", name: "Cook", unit: "", order: 1, created: "2027-01-01", rules: [weekly] });
      t.set("habits", "d", {
        id: "d",
        name: "Walk",
        unit: "",
        order: 2,
        created: "2027-01-01",
        rules: [{ ...weekly, type: "daily" }],
      });
    });
    show("today");
    T(
      "Six of eight done never looks like all of them in the day strip",
      [all(".strip [aria-current] .dots i").length, all(".strip [aria-current] .dots i.on").length],
      [5, 4],
    );
    T("Today counts the habits that are due, as the Habits page does", one("[aria-label='Habits'] .r").textContent, "0 of 1");
    act("shut", t => {
      addBlock(t, { title: "Old", day: "2027-01-04", start: 600, end: 660 });
      t.set("days", "2027-01-04", "closed", true);
    });
    ui.day = "2027-01-04";
    draw();
    T("A day that was closed has one button for its full plan", all(".l-all").length, 1);
    show("today", true);
    toast("Something happened");
    const note = $("toasts"),
      tall = note.getBoundingClientRect().height;
    T("On the full timeline a note stays low and covers no buttons", phone() || tall < 200, true);
    note.textContent = "";
    all(".blk")[2].focus();
    await press("Delete");
    T("After a block is deleted with the keyboard, the next one has the focus", held().split(",")[0], "B3");
    document.activeElement.blur();
    await press("Escape");
    T("Escape closes the full timeline wherever the focus is", ui.plan, false);
    note.textContent = "";
    at("2027-01-05", "10:00");
    act("two", t => {
      for (const b of blocksOn(D.today())) dropBlock(t, b.id);
      for (const x of ["A", "B"]) addBlock(t, { title: x, day: D.today(), start: 700, end: 710 });
    });
    for (const b of blocksOn(D.today())) tickBlock(b.id, true);
    T("Two blocks are both, not all 2", note.lastChild.textContent, "Both blocks done");
    const paper = $("confetti");
    if (paper) paper.remove();
    act("light", t => t.set("settings", "theme", "light"));
    applyLook();
    const bright = e => {
      const c = getComputedStyle(e).color.match(/[\d.]+/g).map(Number);
      return (c[0] + c[1] + c[2]) / 3 > 128;
    };
    show("habits");
    T("In the light look the words below the habits are light on the dark sky", bright(one(".key li")), true);
    closeDay();
    T("In the light look what you did today is dark on a pale chip", bright(document.querySelector(".close .chip")), false);
    const sheet = document.querySelector("dialog[open]");
    if (sheet) sheet.close();
    act("dark", t => t.set("settings", "theme", "dark"));
    applyLook();
    show("focus");
    one(".dial .btn.primary").focus();
    one(".dial .btn.primary").click();
    await soon();
    T("Starting a session keeps the focus on the same button", held(), "Pause");
    Focus.end(false);
    addParsed(Parser.parse("yoga every monday at 6pm", parseCtx()));
    T(
      "A repeating block says when it repeats, not only its first day",
      chipWhen(Parser.parse("yoga every monday at 6pm", parseCtx())[0]),
      "every Mon, 6:00–6:30 PM",
    );
    note.textContent = "";
    show("habits");
    T(
      "No month name runs out of the 12-month map",
      all(".heat").every(x => all(".heat text").every(t => t.getBBox().x + t.getBBox().width <= x.viewBox.baseVal.width)),
      true,
    );
  });

  group("Every page draws, and typed text stays text", () => {
    const nasty = '<img src=x onerror="window.hacked=1"><b>x</b>',
      pages = PAGES.map(p => p[0]),
      all = () =>
        pages
          .map(id => {
            ui.page = id;
            ui.day = D.today();
            if (Pages[id].enter) Pages[id].enter();
            draw();
            return document.querySelector("#main h1") ? "ok" : id;
          })
          .filter(x => x !== "ok");
    at("2026-12-30");
    reset();
    T("All 9 pages when nothing has been entered", all, []);
    loadDemo();
    at("2027-06-16", "17:40");
    T("All 9 pages with half a year of data", all, []);
    reset();
    at("2027-01-05", "10:00");
    act("x", t => {
      t.set("profile", "name", nasty);
      addBlock(t, { title: nasty, day: D.today(), start: 660, end: 720 });
      t.set("later", "l", { id: "l", title: nasty, len: 30, order: 1 });
      t.set("habits", "h", {
        id: "h",
        name: nasty,
        unit: nasty,
        order: 1,
        created: "2027-01-01",
        rules: [{ from: "2027-01-01", type: "daily", days: [], n: 3, target: 5 }],
      });
      t.set("goals", "g", {
        id: "g",
        name: nasty,
        why: nasty,
        steps: [{ id: "s", text: nasty, done: false }],
        target: 5,
        unit: nasty,
        count: "none",
        manual: 0,
        month: 3,
        order: 1,
        created: "2027-01-01",
      });
      t.set("days", D.today(), "journal", { mood: 3, energy: 3, highlight: nasty, text: nasty, at: 1 });
    });
    let made = 0;
    T(
      "Typed HTML is shown as text on every page",
      () => {
        for (const id of pages) {
          ui.page = id;
          ui.goal = "g";
          if (Pages[id].enter) Pages[id].enter();
          draw();
          made += document.querySelectorAll("#app img, #app b > b").length;
        }
        return [made, window.hacked === undefined];
      },
      [0, true],
    );
  });

  group("Offline and separate", () => {
    T(
      "Nothing was loaded from the network",
      performance
        .getEntriesByType("resource")
        .map(e => e.name)
        .filter(n => /^(https?|wss?):/.test(n)),
      [],
    );
    T(
      "No outside scripts, styles, fonts or images in the page",
      [...document.querySelectorAll("script[src], link, img, iframe, audio, video")]
        .map(e => e.src || e.href || e.tagName)
        .filter(u => !u.startsWith("data:")),
      [],
    );
    T("This test uses its own storage", KEY, "planner2027.test");
  });
});
