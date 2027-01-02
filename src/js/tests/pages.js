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
    T(
      "Today counts the habits that are due, as the Habits page does",
      one("[aria-label='Habits'] .r").textContent,
      "0 of 1",
    );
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
      const c = getComputedStyle(e)
        .color.match(/[\d.]+/g)
        .map(Number);
      return (c[0] + c[1] + c[2]) / 3 > 128;
    };
    show("habits");
    T("In the light look the words below the habits are light on the dark sky", bright(one(".key li")), true);
    closeDay();
    T(
      "In the light look what you did today is dark on a pale chip",
      bright(document.querySelector(".close .chip")),
      false,
    );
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
      all(".heat").every(x =>
        all(".heat text").every(t => t.getBBox().x + t.getBBox().width <= x.viewBox.baseVal.width + 0.5),
      ),
      true,
    );
  });

  group("Goals, moved blocks and the phone's sheets", async () => {
    const show = (id, plan) => {
        ui.page = id;
        ui.day = D.today();
        if (Pages[id].enter) Pages[id].enter();
        ui.plan = !!plan;
        draw();
      },
      one = css => document.querySelector("#main " + css),
      top = css => document.querySelector("dialog[open] " + css),
      soon = () => new Promise(done => setTimeout(done, 20)),
      note = $("toasts"),
      shut = () => {
        for (const x of Sheets.slice()) x.close();
        note.textContent = "";
      },
      names = k => blocksOn(k).map(b => `${b.title} ${D.hhmm(b.start)}`),
      write = (el, text) => {
        el.value = text;
        el.dispatchEvent(new Event("input", { bubbles: true }));
      },
      /* a copy of something on the page, laid out as on a phone 390 wide */
      small = (el, read) => {
        const f = document.createElement("iframe");
        f.style.cssText = "position:fixed;left:0;top:0;width:390px;height:844px;visibility:hidden";
        document.body.appendChild(f);
        const d = f.contentDocument;
        d.body.style.padding = "14px";
        for (const x of document.querySelectorAll("style")) d.head.appendChild(d.importNode(x, true));
        d.body.appendChild(d.importNode(el, true));
        const got = read(css => [...d.querySelectorAll(css)]);
        f.remove();
        return got;
      };
    for (const day of ["2026-12-30", "2027-01-04"]) {
      at(day, "10:10");
      reset();
      act("g", t =>
        t.set("goals", "g", {
          id: "g",
          name: "Read 12 books",
          why: "",
          steps: [],
          target: 12,
          unit: "books",
          count: "none",
          manual: 0,
          month: 0,
          order: 1,
          created: day,
        }),
      );
      T(
        `${day}, a goal typed again says that it is already there`,
        Cmd.find("goal read 12 books")[0].label,
        "You already have that goal",
      );
    }
    reset();
    addParsed(Parser.parse("deep work 10 to 12", parseCtx()));
    show("today");
    one(".dials button.go").click();
    const f = Focus.cur() || {};
    T(
      "Focus started from Today belongs to the block of now",
      [f.label, f.bid === blocksOn(D.today())[0].id],
      ["Deep work", true],
    );
    if (f.id) Focus.end(false);

    at("2027-01-04", "21:30");
    reset();
    addParsed(Parser.parse("essay at 6pm, gym at 7pm", parseCtx()));
    carry(leftovers(D.today()), "2027-01-05", "Closed");
    T(
      "A week template holds a moved block once, where it went",
      weekOwn("2027-01-04").map(b => `${b.title} ${b.day}`),
      ["Essay 2027-01-05", "Gym 2027-01-05"],
    );
    runLate(D.today(), 30);
    T("Running late leaves blocks that moved to tomorrow alone", names(D.today()), ["Essay 18:00", "Gym 19:00"]);
    T(
      "And the command bar does not offer it for them",
      Cmd.find("running late").some(x => /push/.test(x.label)),
      false,
    );
    at("2027-01-10", "21:30");
    reset();
    addParsed(Parser.parse("essay at 6pm", parseCtx()));
    carry(leftovers(D.today()), "2027-01-11", "Closed");
    T(
      "A block that moved out of the week stays in its template",
      weekOwn("2027-01-04").map(b => b.title),
      ["Essay"],
    );

    at("2027-01-04", "07:10");
    reset();
    addParsed(Parser.parse("a at 8am, b at 9am, c at 10am", parseCtx()));
    show("today", true);
    [...document.querySelectorAll("#main .blk")].pop().focus();
    for (const key of ["Delete", "Delete"]) {
      const o = { key, bubbles: true, cancelable: true };
      document.activeElement.dispatchEvent(new KeyboardEvent("keydown", o));
      await soon();
      document.activeElement.dispatchEvent(new KeyboardEvent("keyup", o));
      await soon();
    }
    T(
      "Deleting the last block selects the block before it, and the keys go on working",
      [names(D.today()), document.activeElement.className],
      [["A 08:00"], "blk short"],
    );
    write(one(".later input"), "call the plumber");
    closePlan();
    openPlan(D.today());
    T(
      "What was typed for later is still there after the timeline closed",
      one(".later input").value,
      "call the plumber",
    );
    one(".later form").requestSubmit();
    await soon();
    T(
      "It is added once and the field is empty again",
      [Object.values(S().later).map(x => x.title), one(".later input").value],
      [["Call the plumber"], ""],
    );
    note.textContent = "";

    show("today");
    const high = () => ["h2", ".big"].map(x => one(".t-water " + x).offsetTop),
      dry = high();
    addWater(250);
    draw();
    T("The words of the water card do not move with the first drink", high(), dry);
    runQuick(quickLog("bench 80x5", []), D.today());
    show("today");
    const word = document.createRange();
    word.selectNodeContents(one(".t-work .big"));
    T("The word Workout is never broken in two", [word.toString(), word.getClientRects().length], ["Workout", 1]);
    note.textContent = "";

    write(one(".say input"), "report 9 to 12, standup every weekday at 10am");
    await soon();
    T(
      "On a phone a preview shows the whole short name",
      small(one(".chips"), all => all("b").map(b => b.scrollWidth <= b.clientWidth)),
      [true, true],
    );
    write(one(".say input"), "");
    editBlock(blocksOn(D.today())[0].id);
    toast("Added Read");
    T(
      "On a phone the date of a block has a row of its own",
      small(top(".sheet-in"), all => {
        const [day, from, to] = all("input[type=date],input[type=time]").map(x => x.getBoundingClientRect());
        return [day.width > 250, day.bottom < from.top, from.top === to.top];
      }),
      [true, true, true],
    );
    T(
      "On a phone the buttons of a dialog are 44 high and a note is at the top",
      small(document.querySelector("dialog[open]"), all => [
        Math.min(...all(".btn").map(x => x.offsetHeight)),
        all("#toasts")[0].getBoundingClientRect().top < 40,
      ]),
      [44, true],
    );
    shut();

    at("2027-01-04", "23:58");
    reset();
    addParsed([{ title: "Essay", day: D.today(), start: 1080, end: 1140 }]);
    closeDay();
    at("2027-01-05", "00:02");
    beat();
    draw();
    T("The evening sheet open over midnight says today", top(".cl p").textContent, "Today at 6:00 PM");
    top("form").requestSubmit();
    await soon();
    T(
      "And so does its note",
      note.lastChild.querySelector("span").textContent,
      "Monday closed. 1 block moved to today",
    );
    shut();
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
