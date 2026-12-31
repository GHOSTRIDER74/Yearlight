/* CHECKS: five years of heavy use, and the move to the bigger store */
/* Someone who uses everything, every day: 12 blocks, 10 drinks, 8 habits, 5 focus sessions, a long journal entry, and five
   workouts a week. The same seed gives the same years, so the sizes can be compared. */
function heavyState(first, last) {
  let seed = 20270101,
    n = 0;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    pick = a => a[Math.floor(rnd() * a.length)],
    some = (a, b) => a + Math.floor(rnd() * (b - a + 1)),
    /* as long as a real uid */
    nid = () =>
      (1.8e12 + ++n * 7919).toString(36) +
      Math.floor(rnd() * 60466175)
        .toString(36)
        .padStart(5, "0");
  /* Made-up words in the lengths and with the repeats of real writing, so the copies do not pack better than real ones would */
  const parts = "an be co de el fi ga ho in jo ka li mo ne ou pa qui ra so te un ve wa ye zo ing er th st".split(" "),
    words = Array.from({ length: 4000 }, () => Array.from({ length: some(1, 4) }, () => pick(parts)).join("")),
    word = () => words[Math.floor(4000 * rnd() ** 3)],
    text = size => {
      let s = "";
      while (s.length < size) s += cap(Array.from({ length: some(5, 16) }, word).join(" ")) + ". ";
      return s.trim();
    };
  const st = blankState(),
    titles = Array.from({ length: 300 }, () => cap(Array.from({ length: some(2, 5) }, word).join(" ")));
  st.profile = { name: "Heavy", created: first };
  st.weekPlans = [{ from: first, map: { ...STARTER } }];
  const reps = Array.from({ length: 4 }, (_, i) => {
      const id = nid();
      st.repeats[id] = { id, title: titles[i], start: 480 + i * 60, end: 540 + i * 60, type: "daily", from: first };
      return st.repeats[id];
    }),
    habits = Array.from({ length: 8 }, (_, i) => {
      const id = nid();
      st.habits[id] = {
        id,
        name: titles[20 + i],
        unit: "",
        order: i,
        created: first,
        rules: [{ from: first, type: "daily", days: [], n: 3, target: 1 }],
      };
      return id;
    });
  for (let i = 0; i < 60; i++) {
    const id = nid();
    st.goals[id] = {
      id,
      name: titles[40 + i],
      why: text(300),
      steps: Array.from({ length: 6 }, () => ({ id: nid(), text: text(40), done: true })),
      target: null,
      unit: "",
      count: "none",
      manual: 0,
      month: 1 + (i % 12),
      order: i,
      created: first,
      year: D.parts(first)[0] + Math.floor(i / 12),
    };
  }
  for (const k of D.range(first, last)) {
    const put = b => (st.blocks[b.id] = { ...b, day: k, done: true, doneAt: D.ms(k, b.end) + some(0, 59999) });
    for (const r of reps) put({ id: `${r.id}@${k}`, title: r.title, start: r.start, end: r.end, rid: r.id });
    for (let i = 0; i < 8; i++) put({ id: nid(), title: pick(titles), start: 720 + i * 60, end: 765 + i * 60 });
    const at = m => D.ms(k, m) + some(0, 59999),
      d = {
        water: Array.from({ length: 10 }, (_, i) => ({ ml: pick([250, 250, 330, 500]), at: at(480 + i * 75) })),
        goal: 2500,
        habits: Object.fromEntries(habits.map(id => [id, { n: some(1, 30) }])),
        focus: Array.from({ length: 5 }, (_, i) => ({
          min: 50,
          at: at(600 + i * 90),
          label: pick(titles),
          id: nid(),
          bid: nid(),
        })),
        journal: { mood: some(1, 5), energy: some(1, 5), highlight: text(120), text: text(1500), at: at(1300) },
        closed: true,
      },
      split = STARTER[D.dow(k)];
    if (D.dow(k) < 6)
      d.workout = {
        split,
        items: Array.from({ length: 6 }, (_, i) => ({
          ex: ["bench", "ohp", "incline", "lateral", "pushdown", "row"][i],
          reps: 8,
          sets: Array.from({ length: 4 }, (_, j) => ({
            w: some(10, 60) * 2.5,
            r: some(5, 12),
            done: true,
            at: at(425 + i * 10 + j * 2),
          })),
        })),
        runs: [],
        startedAt: at(420),
        finishedAt: at(490),
      };
    st.days[k] = d;
  }
  return st;
}
Tests.add(({ T, group, at, mem }) => {
  const LIMIT = 5e6 /* what browsers give a page, in characters */,
    held = ls => sum([...ls.m], ([k, v]) => k.length + v.length),
    names = ls => [...ls.m.keys()].filter(k => k.startsWith("k.part.")),
    content = s => JSON.stringify([sorted(s.days), sorted(s.blocks), s.goals, s.habits, s.repeats]),
    sorted = o =>
      Object.keys(o)
        .sort()
        .map(k => [k, o[k]]),
    fresh = (ls, vault) => {
      const x = makeStore("k", ls, vault);
      return [x.load(), x];
    },
    small = () => heavyState("2027-01-01", "2027-06-10"),
    /* a planner with a few old months in it */
    filled = (vault, state = small()) => {
      const ls = mem(),
        [, A] = fresh(ls, vault);
      A.replace(sanitize(state), "Start");
      return [ls, A];
    },
    write = (s, k, text) => s.act("j", t => t.set("days", k, "journal", "text", text)),
    words = (s, k) => s.s.days[k].journal.text;
  /* A vault that keeps its copies in a list, and can be told to fail or to lose what it was given */
  const shelfOf = (o = {}) => {
    const m = new Map(),
      logs = new Map(),
      go =
        f =>
        async (...a) => {
          await null;
          if (o.down) throw new Error("no vault");
          return f(...a);
        };
    return {
      m,
      o,
      logs,
      log: go((pre, want = () => true) =>
        [...logs]
          .filter(([k]) => k.startsWith(pre))
          .sort()
          .map(([k, v]) => [k, want(k) ? structuredClone(v) : undefined]),
      ),
      note: go((rows, gone) => {
        for (const [k, v] of rows) logs.set(k, structuredClone(v));
        for (const k of gone) logs.delete(k);
      }),
      list: go(() => [...m].map(([k, [h]]) => [k, h])),
      get: go(k => (m.get(k) || [])[1]),
      put: go((k, h, t) => {
        if (o.lossy) throw new Error("not stored");
        m.set(k, [h, t]);
      }),
      del: go(ks => ks.forEach(k => m.delete(k))),
    };
  };

  group("Five years of heavy use", async () => {
    at("2031-12-31", "21:00");
    const five = sanitize(heavyState("2027-01-01", "2031-12-31")),
      want = content(five),
      plain = JSON.stringify(five).length,
      ls = mem(),
      vault = shelfOf();
    ls.max = LIMIT;
    const [, A] = fresh(ls, vault);
    T("Written the old way, five years do not fit", plain > 2 * LIMIT, true);
    T("Now they fit", [A.replace(five, "Five"), A.notices.length], [true, 0]);
    T("and open again without a changed letter", content(fresh(ls)[1].s) === want, true);
    const live = held(ls);
    for (let i = 6; i >= 0; i--) {
      at(D.add("2031-12-31", -i), "21:00");
      write(A, D.today(), "Evening " + i);
      A.snapshot();
    }
    const seven = held(ls);
    await A.tidy();
    const tidied = held(ls);
    console.info(
      `Five heavy years, in characters: ${plain} as one text, ${live} stored, ${seven} with 7 copies, ${tidied} once the copies moved to the vault (${sum([...vault.m.values()], v => v[1].length)} there)`,
    );
    T("More than a third stays free, with a week of copies and no vault", seven < LIMIT * 0.65, true);
    T("About half stays free once the copies have moved", tidied < LIMIT * 0.52, true);
    const [how, B] = fresh(ls);
    T("A week of writing later, too", [how, content(B.s) === content(A.s)], ["ok", true]);
    const was = names(ls);
    write(A, "2031-12-31", "Today");
    A.save();
    T("Writing today packs no old month", names(ls).join() === was.join(), true);
    write(A, "2028-02-29", "Leap day");
    A.save();
    T("Writing in an old month packs that one only", names(ls).filter(k => !was.includes(k)).length, 1);
    T("It is there after a reload", words(fresh(ls)[1], "2028-02-29"), "Leap day");
  });

  group("Older months in the store", () => {
    at("2027-06-10", "21:00");
    const [ls, A] = filled(),
      want = content(A.s);
    T("Months before the last one are packed", Object.keys(JSON.parse(ls.getItem("k")).parts), [
      "2027-01",
      "2027-02",
      "2027-03",
      "2027-04",
    ]);
    T("The app gets all of it as one text", content(JSON.parse(A.raw("k"))) === want, true);
    let said = "";
    A.saved = t => (said = t);
    write(A, "2027-02-03", "Hello");
    A.save();
    T(
      "and hears every save whole",
      [JSON.parse(said).days["2027-02-03"].journal.text, "parts" in JSON.parse(said)],
      ["Hello", false],
    );
    const ls2 = mem(),
      C = makeStore("k", ls2);
    ls2.max = said.length; /* the text itself no longer fits */
    T(
      "A file larger than the store can be put in place",
      [C.adopt(said, 70), C.load(), words(C, "2027-02-03"), C.s.rev >= 70],
      [true, "ok", "Hello", true],
    );

    const id = Object.keys(A.s.blocks).find(k => A.s.blocks[k].day === "2027-01-05");
    A.act("move", t => t.set("blocks", id, "day", "2027-03-05"));
    A.save();
    const B = fresh(ls)[1],
      count = m => Object.values(B.s.blocks).filter(b => b.day.startsWith(m)).length;
    T(
      "A block moved between old months is in one of them",
      [B.s.blocks[id].day, count("2027-01"), count("2027-03")],
      ["2027-03-05", 31 * 12 - 1, 31 * 12 + 1],
    );
    A.undo();
    A.save();
    B.syncIn();
    T("and back again after an undo, in the other tab too", B.s.blocks[id].day, "2027-01-05");
    write(A, "2027-02-10", "from A");
    write(B, "2027-02-11", "from B");
    write(B, "2027-04-11", "B again");
    A.save();
    B.save();
    A.syncIn();
    const both = s => ["2027-02-10", "2027-02-11", "2027-04-11"].map(k => words(s, k));
    T(
      "Two tabs writing in the same old month are joined",
      [both(A), both(B)],
      [
        ["from A", "from B", "B again"],
        ["from A", "from B", "B again"],
      ],
    );
    const old = new Map(ls.m);
    write(A, "2027-02-12", "same instant A");
    A.save();
    const fromA = ls.getItem("k"),
      madeByA = [...ls.m].filter(([k]) => k.startsWith("k.part."));
    ls.m.clear();
    for (const [k, v] of [...old, ...madeByA]) ls.m.set(k, v);
    write(B, "2027-02-13", "same instant B");
    B.save();
    const fromB = ls.getItem("k");
    A.clash();
    B.clash();
    A.syncIn();
    B.syncIn();
    A.syncIn();
    const pair = s => ["2027-02-12", "2027-02-13"].map(k => words(s, k));
    T(
      "also when both save in the same instant",
      [pair(A), pair(B)],
      [
        ["same instant A", "same instant B"],
        ["same instant A", "same instant B"],
      ],
    );
    for (let i = 0; i < 40; i++) {
      write(A, "2027-01-20", "typing " + i);
      A.save();
    }
    T("Typing in an old month leaves no pile of old versions behind", names(ls).length < 15, true);
    A.snapshot();
    A.save();
    const stored = names(ls);
    A.replace(A.readSnap(A.snapshots()[0].key), "Before restoring");
    T(
      "Restoring a copy stores no month twice",
      names(ls).filter(n => !stored.includes(n)),
      [],
    );
    at("2027-07-01", "08:00");
    A.act("n", t => t.set("profile", "name", "July"));
    A.save();
    T(
      "A new month packs the one before the last",
      [Object.keys(JSON.parse(ls.getItem("k")).parts).pop(), content(fresh(ls)[1].s) === content(A.s)],
      ["2027-05", true],
    );
  });

  group("A save that is cut short", () => {
    at("2027-06-10", "21:00");
    const [ls, A] = filled(),
      want = content(A.s),
      from = names(ls).length;
    /* The browser dies, or storage fills up, after each single write of a save */
    const results = [];
    for (let stop = 0; stop < 4; stop++) {
      const at1 = new Map(ls.m),
        set = ls.setItem;
      let n = 0;
      ls.setItem = function (k, v) {
        if (n++ >= stop) throw new Error("full");
        set.call(this, k, v);
      };
      const X = makeStore("k", ls);
      X.load();
      X.act("two", t => {
        t.set("days", "2027-01-02", "journal", "text", "changed");
        t.set("days", "2027-02-02", "journal", "text", "changed");
      });
      const ok = X.save();
      ls.setItem = set;
      const [how, Y] = fresh(ls);
      results.push([ok, how, content(Y.s) === (stop < 3 ? want : content(X.s)), X.dirty]);
      ls.m.clear();
      for (const [k, v] of at1) ls.m.set(k, v);
    }
    T("What was stored before stays whole, and nothing is called saved", results, [
      [false, "ok", true, true],
      [false, "ok", true, true],
      [false, "ok", true, true],
      [false, "ok", true, true],
    ]);
    T("No months are left over", names(ls).length, from);
    /* Version 2 data with the copies version 1.0.0 made, in a store with hardly any room */
    const v2 = { ...small(), v: 2 },
      text = JSON.stringify(v2),
      old = mem();
    old.setItem("k", text);
    old.setItem("k.rev", "9");
    for (let i = 1; i < 4; i++)
      old.setItem(
        `k.snap.2027-06-0${i}`,
        JSON.stringify({ at: i, day: `2027-06-0${i}`, label: "", about: {} }) + "\n" + Zip.pack(text),
      );
    old.max = held(old) + 100;
    const [how, U] = fresh(old, shelfOf()),
      untouched = old.getItem("k") === text;
    write(U, "2027-06-10", "after the upgrade");
    T(
      "Version 2 data moves over in a nearly full store",
      [how, untouched, U.save(), content(fresh(old)[1].s) === content(U.s)],
      ["ok", true, true, true],
    );
    T(
      "and all the old copies are still there",
      U.snapshots().map(s => s.day.slice(8)),
      ["03", "02", "01"],
    );
  });

  group("The first start after version 1.0.0", () => {
    const day = "2027-06-10",
      yoga = { id: "yoga", name: "Yoga", type: "time", order: 1, items: [], min: 45 },
      did = (...secs) => ({
        [day]: {
          workout: {
            split: "yoga",
            items: [],
            runs: [],
            timed: secs.map((sec, i) => ({ sec, at: i + 1, act: "yoga" })),
          },
        },
      }),
      v2 = o => ({ ...blankState(), v: 2, profile: { name: "A", created: "2027-01-01" }, ...o }),
      seen = X => [X.s.days[day].workout.timed.map(r => r.sec), Object.keys(X.s.customDays), X.notices.map(n => n.id)];
    at(day, "21:00");
    const ls = mem(),
      copy = v2({ rev: 5, days: did(600), customDays: { yoga, old: { ...yoga, id: "old" } } }),
      now = v2({ rev: 6, days: did(600, 1800), customDays: { yoga } });
    ls.setItem(
      `k.snap.${day}`,
      JSON.stringify({ at: 1, day, label: "", about: {} }) + "\n" + Zip.pack(JSON.stringify(copy)),
    );
    ls.setItem("k", JSON.stringify(now));
    ls.setItem("k.rev", "6");
    const X = fresh(ls)[1];
    T("What was logged or deleted after its last copy stays so", seen(X), [[600, 1800], ["yoga"], []]);
    ls.setItem("k", JSON.stringify({ ...now, rev: 7, days: did(600, 1800, 900) }));
    ls.setItem("k.rev", "7");
    X.syncIn();
    T("also while it is still open in another tab", seen(X), [[600, 1800, 900], ["yoga"], []]);
  });

  group("A copy of version 1.0.0 that saved after this one", () => {
    const day = "2026-12-30";
    at(day, "20:00");
    const ls = mem(),
      goal = {
        id: "g",
        name: "Read",
        why: "",
        steps: [],
        target: null,
        unit: "",
        count: "none",
        manual: 0,
        month: 3,
        order: 1,
        created: "2026-12-05",
        year: 2028,
        from: "last",
      },
      A = fresh(ls)[1];
    A.act("a", t => {
      t.set("profile", { name: "Asha", created: day });
      t.set("goals", "g", goal);
      t.set("years", "2027", { asked: true });
      t.set("settings", "theme", "light");
      t.set("blocks", "b", { id: "b", title: "Call", day, start: 60, end: 90, done: false, ics: "uid-1" });
      t.set("repeats", "r", {
        id: "r",
        title: "Stand-up",
        type: "weekdays",
        from: day,
        start: 570,
        end: 585,
        ics: "uid-2",
      });
    });
    A.save();
    /* What version 2 makes of it: all it does not know is gone */
    const two = { ...JSON.parse(ls.getItem("k")), v: 2, rev: 40, by: "old" };
    for (const [o, ks] of [
      [two, ["years", "seen"]],
      [two.settings, ["theme"]],
      [two.goals.g, ["year", "from"]],
      [two.blocks.b, ["ics"]],
      [two.repeats.r, ["ics"]],
    ])
      for (const k of ks) delete o[k];
    two.goals.g.name = "Read more";
    const put = rev => (ls.setItem("k", JSON.stringify({ ...two, rev })), ls.setItem("k.rev", String(rev))),
      parts = s => [
        s.goals.g.name,
        s.goals.g.year,
        s.goals.g.from,
        s.years,
        s.settings.theme,
        s.blocks.b.ics,
        s.repeats.r.ics,
      ],
      want = ["Read more", 2028, "last", { 2027: { asked: true } }, "light", "uid-1", "uid-2"];
    put(40);
    A.syncIn();
    T("Its work is taken, and what it has never heard of is put back", parts(A.s), want);
    T(
      "You are told to close it, and all of it is saved again",
      [A.notices.map(n => n.id), parts(JSON.parse(ls.getItem("k")))],
      [["old"], want],
    );
    A.snapshot();
    put(60);
    T("The same from the latest copy, when it saved after this page was closed", parts(fresh(ls)[1].s), want);
    const C = makeStore("k", mem());
    C.adopt(JSON.stringify(two), 40);
    T(
      "A plain version 2 planner is brought up to date without a word",
      [C.load(), C.s.goals.g.year, C.notices.length],
      ["ok", 2027, 0],
    );
  });

  group("Copies in the vault", async () => {
    at("2027-06-10", "21:00");
    const days = async (A, n) => {
      for (let i = 0; i < n; i++) {
        at(D.add("2027-06-10", i), "21:00");
        write(A, "2027-01-03", "day " + i); /* each copy has another January */
        A.snapshot();
        await A.tidy();
      }
    };
    const vault = shelfOf(),
      [ls, A] = filled(vault);
    await days(A, 9);
    const here = () => [...ls.m.keys()].filter(k => /^k\.(copy|saved)\./.test(k));
    T(
      "The newest copy stays at hand, 7 days are in the vault",
      [here(), [...vault.m.keys()].filter(k => k.startsWith("k.copy.")).length],
      [["k.copy.2027-06-18"], 7],
    );
    T(
      "The list shows them all",
      A.snapshots().map(s => s.day.slice(8)),
      ["18", "17", "16", "15", "14", "13", "12"],
    );
    const got = await A.openCopy("k.copy.2027-06-12");
    T(
      "An old copy opens with the months of its day",
      [got.days["2027-01-03"].journal.text, got.days["2027-04-04"].journal.text === words(A, "2027-04-04")],
      ["day 2", true],
    );
    T("Its months no longer take room here", names(ls).length < 8, true);

    for (const o of [{ down: true }, { lossy: true }]) {
      at("2027-06-10", "21:00");
      const v = shelfOf(o),
        [l, X] = filled(v);
      await days(X, 3);
      T(
        `Nothing leaves localStorage if the vault ${o.down ? "is missing" : "does not keep what it gets"}`,
        [
          [...l.m.keys()].filter(k => k.startsWith("k.copy.")).length,
          X.snapshots().length,
          X.readSnap("k.copy.2027-06-10").days["2027-01-03"].journal.text,
        ],
        [3, 3, "day 0"],
      );
      o.down = o.lossy = false;
      await X.tidy();
      T(
        "and it moves once the vault works",
        [[...l.m.keys()].filter(k => k.startsWith("k.copy.")).length, v.m.size],
        [1, 3],
      );
    }
  });

  group("A tab with version 1.0.0", async () => {
    at("2027-06-10", "21:00");
    const vault = shelfOf(),
      [ls, A] = filled(vault),
      want = content(A.s);
    A.snapshot();
    await A.tidy();
    /* What 1.0.0 does with its own names: today's copy, only 7 and 3 of them, and all but one gone when storage is full */
    at("2027-06-10", "22:00");
    const old = JSON.stringify({ ...blankState(), v: 2, profile: { name: "Old tab", created: "2027-01-01" } });
    ls.setItem(
      "k.snap.2027-06-10",
      JSON.stringify({ at: Clock.ms(), day: "2027-06-10", label: "", about: {} }) + "\n" + Zip.pack(old),
    );
    T(
      "Its copy stands beside the new one",
      A.snapshots().map(s => A.readSnap(s.key).profile.name),
      ["Old tab", "Heavy"],
    );
    await A.tidy();
    ls.setItem("k", "{");
    T(
      "and is not the one a damaged planner goes back to",
      [fresh(ls)[0], content(fresh(ls)[1].s) === want],
      ["restored", true],
    );
    ls.m.clear();
    const B = fresh(ls, vault)[1];
    await B.tidy();
    T("nor an emptied one", content(B.s) === want, true);
  });

  group("Damage, and the way back", async () => {
    at("2027-06-10", "21:00");
    const vault = shelfOf(),
      [ls, A] = filled(vault),
      want = content(A.s);
    A.snapshot();
    await A.tidy();
    const keep = new Map(ls.m),
      again = () => {
        ls.m.clear();
        for (const [k, v] of keep) ls.m.set(k, v);
        return names(ls).find(k => k.includes("2027-02"));
      };
    let feb = again();
    ls.setItem(feb, ls.getItem(feb).slice(0, 900));
    const X = makeStore("k", ls, vault);
    T("The app is not told that a planner with a damaged month is whole", weigh(X.raw("k")), null);
    T(
      "A damaged month does not stop the rest",
      [X.load(), "2027-02-02" in X.s.days, "2027-03-02" in X.s.days, (X.notices[0] || {}).id],
      ["ok", false, true, "gap"],
    );
    X.act("n", t => t.set("later", "x", { id: "x", title: "meanwhile", len: 30, order: 1 }));
    X.save();
    await X.tidy();
    T(
      "The very same month comes back from the vault",
      [content(X.s) === want, X.s.later.x.title, content(fresh(ls)[1].s) === want],
      [true, "meanwhile", true],
    );
    feb = again();
    ls.removeItem(feb);
    const [how, Y] = fresh(ls);
    write(Y, "2027-06-10", "on we go");
    Y.save();
    const Z = fresh(ls)[1];
    T(
      "Without a vault you are told once, and it goes on",
      [how, (Y.notices[0] || {}).id, words(Z, "2027-06-10"), Z.notices.length],
      ["ok", "gap", "on we go", 0],
    );
    again();
    ls.setItem("k", '{"v":3,"days":{');
    const [how2, W] = fresh(ls);
    T(
      "A damaged planner comes back from the copy at hand, old months too",
      [how2, content(W.s) === want],
      ["restored", true],
    );
    ls.m.clear();
    const [how3, V] = fresh(ls, vault);
    await V.tidy();
    T(
      "An emptied localStorage comes back from the vault",
      [how3, content(V.s) === want, (V.notices[0] || {}).id, content(fresh(ls)[1].s) === want],
      ["new", true, "corrupt", true],
    );
    ls.m.clear();
    const Q = fresh(ls, vault)[1];
    Q.act("n", t => t.set("profile", "name", "New start"));
    await Q.tidy();
    T(
      "but never over something that was begun anew",
      [Q.s.profile.name, Object.keys(Q.s.days).length],
      ["New start", 0],
    );
  });

  group("What never reached the disk", async () => {
    at("2027-06-10", "21:00");
    const rest = () => new Promise(done => setTimeout(done, 5)),
      /* The browser is killed: localStorage is what it was at that moment, the vault has everything */
      killed = (ls, then) => {
        ls.m.clear();
        for (const [k, v] of then) ls.m.set(k, v);
      },
      task = (s, id) => s.act(id, t => t.set("later", id, { id, title: id, len: 30, order: 1 })),
      sip = (s, ml) =>
        s.act("w", t => t.set("days", D.today(), "water", (s.s.days[D.today()].water || []).concat({ ml, at: ml }))),
      drinks = s => s.s.days[D.today()].water.map(w => w.ml).filter(x => x < 100),
      later = s => Object.keys(s.s.later).sort().join(" ");
    const vault = shelfOf(),
      [ls, A] = filled(vault);
    await A.tidy();
    task(A, "gone");
    A.save();
    await rest();
    const disk = [...ls.m];
    for (let i = 1; i < 6; i++) {
      task(A, "t" + i);
      sip(A, i);
      A.save();
    }
    write(A, "2027-02-02", "An old month too");
    A.act("d", t => t.del("later", "gone"));
    write(A, "2027-06-10", "Dear");
    write(A, "2027-06-10", "Dear diary");
    A.save();
    await rest();
    killed(ls, disk);
    const [how, B] = fresh(ls, vault);
    T("After the browser was killed the planner opens as the disk has it", [how, later(B)], ["ok", "gone"]);
    await B.tidy();
    T(
      "and a moment later nothing is missing, not even what was deleted",
      content(B.s) === content(A.s) && later(B),
      "t1 t2 t3 t4 t5",
    );
    T(
      "It is saved again, and nobody is alarmed",
      [content(fresh(ls)[1].s) === content(A.s), B.notices.length],
      [true, 0],
    );
    const [, C] = fresh(ls, vault);
    await C.tidy();
    C.act("d", t => t.del("later", "t1"));
    C.save();
    await rest();
    const [, C2] = fresh(ls, vault);
    await C2.tidy();
    T("Nothing comes back twice, or after it was deleted", [later(C2), drinks(C2)], ["t2 t3 t4 t5", [1, 2, 3, 4, 5]]);

    killed(ls, disk);
    const [, X] = fresh(ls, vault),
      [, Y] = fresh(ls, vault);
    task(X, "mine");
    sip(X, 6);
    write(X, "2027-06-10", "Written meanwhile");
    await Promise.all([X.tidy(), Y.tidy()]);
    for (const s of [X, Y, X, Y]) (s.save(), s.syncIn());
    const all = "mine t2 t3 t4 t5";
    T(
      "What is done before the log is read stays, on top",
      [later(X), drinks(X), words(X, "2027-06-10")],
      [all, [6, 1, 2, 3, 4, 5], "Written meanwhile"],
    );
    T("Two tabs opened again together agree", [later(Y), drinks(Y).length], [all, 6]);

    killed(ls, disk);
    const [, I] = fresh(ls, vault);
    await I.tidy();
    I.replace(sanitize({ ...blankState(), profile: { name: "Imported", created: "2027-01-01" } }), "Import");
    task(I, "after");
    I.save();
    await rest();
    killed(ls, disk);
    const [, J] = fresh(ls, vault);
    await J.tidy();
    T(
      "An import that never reached the disk comes back whole, with the work after it",
      [J.s.profile.name, later(J), Object.keys(J.s.days).length],
      ["Imported", "after", 0],
    );

    killed(ls, disk);
    const [, E] = fresh(ls, vault);
    E.replace(sanitize({ ...blankState(), profile: { name: "Early", created: "2027-01-01" } }), "Import");
    await E.tidy();
    const [, E2] = fresh(ls, vault);
    await E2.tidy();
    T(
      "An import made before the log was read is not touched by it, now or at the next start",
      [E.s.profile.name, later(E), E2.s.profile.name, later(E2)],
      ["Early", "", "Early", ""],
    );
    killed(ls, disk);
    const [, I2] = fresh(ls, vault);
    await I2.tidy();
    I2.replace(sanitize({ ...blankState(), profile: { name: "Imported", created: "2027-01-01" } }), "Import");
    task(I2, "after");
    I2.snapshot();
    await I2.tidy();

    ls.m.clear();
    const [, N] = fresh(ls, vault);
    await N.tidy();
    T(
      "An emptied store comes back from the copy, and then up to the last save",
      [N.s.profile.name, later(N)],
      ["Imported", "after"],
    );

    const new1 = shelfOf(),
      none = mem(),
      [, K] = fresh(none, new1);
    K.act("p", t => t.set("profile", { name: "Asha", created: "2027-06-10" }));
    K.save();
    await rest();
    none.m.clear();
    const [, L] = fresh(none, new1);
    await L.tidy();
    T("Someone new, killed in the first minutes, is still known", L.s.profile.name, "Asha");

    const full = shelfOf(),
      [fl, F] = filled(full);
    await F.tidy();
    fl.setItem = () => {
      throw new Error("full");
    };
    task(F, "no room");
    T("A full store says so", [F.save(), F.notices.map(n => n.id)], [false, ["full"]]);
    await rest();
    delete fl.setItem;
    const [, G] = fresh(Object.assign(mem(), { m: fl.m }), full);
    await G.tidy();
    T("and what it refused is there next time", later(G), "no room");

    const long = shelfOf(),
      [pl, P] = filled(long);
    await P.tidy();
    for (const [k, e] of [...long.logs]) {
      const at = e.at - 4 * 36e5;
      long.logs.delete(k);
      long.logs.set(k.replace(/\d+$/, at), { ...e, at });
    }
    const [, Q] = fresh(pl, long);
    await Q.tidy();
    task(Q, "q");
    Q.save();
    await rest();
    T("The log keeps a few hours, not everything", long.logs.size, 1);
    long.logs.set("k.log.9999.x", { rev: 9999, by: "x", at: 1, steps: [["later"], 5, null] });
    long.logs.set("k.log.9998.x", null);
    const [, R] = fresh(pl, long);
    const fine = await R.tidy();
    T(
      "A damaged log changes nothing, and stops nothing",
      [fine, later(R), Object.keys(R.s.days).length > 100],
      [true, "q", true],
    );
  });

  group("The log over many visits, with no room, and while writing", async () => {
    at("2027-06-10", "21:00");
    const day = "2027-06-10",
      rest = () => new Promise(done => setTimeout(done, 3)),
      begin = async vault => {
        const ls = mem(),
          [, A] = fresh(ls, vault);
        A.act("p", t => t.set("profile", { name: "Asha", created: day }));
        write(A, day, "OLD");
        A.save();
        await rest();
        return [ls, A];
      };
    /* 65 visits, each a new tab. open: the first tab stays open all the time. The log is empty at each visit, as days later. */
    for (const open of [false, true]) {
      const vault = shelfOf(),
        [ls, A] = await begin(vault),
        wrong = [];
      for (let i = 1; i <= 65; i++) {
        if (open) vault.logs.clear();
        const [, V] = fresh(ls, vault);
        await V.tidy();
        if (words(V, day) !== (i > 1 ? "version " + (i - 1) : "OLD")) wrong.push(i);
        write(V, day, "version " + i);
        V.save();
        await rest();
        if (open) (A.clash(), A.syncIn(), V.clash(), V.syncIn());
        if (words(V, day) !== "version " + i) wrong.push(i);
      }
      const [, Z] = fresh(ls, vault);
      await Z.tidy();
      T(
        `65 visits${open ? " beside a tab left open" : ""}: the last words stand`,
        [wrong, words(Z, day)],
        [[], "version 65"],
      );
    }

    const sets = s => s.s.days[day].workout.items[0].sets.length,
      lift1 = s =>
        s.act("set", t => {
          const w = clone(s.s.days[day].workout);
          w.items[0].sets.push({ w: 40, r: 8, done: false });
          t.set("days", day, "workout", w);
        }),
      noRoom = ls => {
        ls.setItem = () => {
          throw new Error("full");
        };
      },
      vault = shelfOf(),
      [ls, F] = await begin(vault);
    F.act("w", t =>
      t.set("days", day, "workout", { split: "push", items: [{ ex: "bench", reps: 8, sets: [] }], runs: [] }),
    );
    F.save();
    await F.tidy();
    noRoom(ls);
    for (let i = 0; i < 4; i++) {
      lift1(F);
      F.save();
      await rest();
    }
    const [, G] = fresh(ls, vault);
    await G.tidy();
    T("Four equal sets that a full store refused are four after a new start", sets(G), 4);
    lift1(G);
    G.save();
    await rest();
    const [, H] = fresh(ls, vault);
    await H.tidy();
    T("and one more makes five", sets(H), 5);
    const [, H1] = fresh(ls, vault),
      [, H2] = fresh(ls, vault);
    await Promise.all([H1.tidy(), H2.tidy()]);
    lift1(H1);
    H1.save();
    H2.save();
    await rest();
    const [, H3] = fresh(ls, vault);
    await H3.tidy();
    T("Two tabs opened together put the same work back once, not twice", [sets(H1), sets(H2), sets(H3)], [6, 5, 6]);
    delete ls.setItem;
    const room = Object.assign(mem(), { m: ls.m }),
      [, I] = fresh(room, vault);
    await I.tidy();
    lift1(I);
    I.save();
    await rest();
    const [, J] = fresh(room, vault);
    await J.tidy();
    T(
      "With room again it is saved, and nothing doubles",
      [sets(J), J.dirty, JSON.parse(room.getItem("k")).days[day].workout.items[0].sets.length],
      [7, false, 7],
    );

    /* The text got in, only the small number beside it did not */
    const half = shelfOf(),
      [hl, K] = await begin(half);
    K.act("w", t =>
      t.set("days", day, "workout", { split: "push", items: [{ ex: "bench", reps: 8, sets: [] }], runs: [] }),
    );
    K.save();
    await K.tidy();
    const set = hl.setItem;
    hl.setItem = function (k, v) {
      if (k === "k.rev") throw new Error("full");
      set.call(this, k, v);
    };
    lift1(K);
    const told = K.save();
    lift1(K);
    K.save();
    await rest();
    hl.setItem = set;
    const [, K2] = fresh(hl, half);
    await K2.tidy();
    T("Half refused: still nothing twice", [told, sets(K2)], [false, 2]);

    /* Writing for a long time. disks: what the disk may have had when the power went, from every moment. */
    const long = shelfOf(),
      [wl, W] = await begin(long),
      mood = v => W.act("j", t => t.set("days", day, "journal", { ...W.s.days[day].journal, mood: v })),
      disks = [[...wl.m]],
      step = async () => (W.save(), await rest(), disks.push([...wl.m]));
    const rows = long.logs.size;
    for (let i = 1; i <= 60; i++) {
      write(W, day, "Dear diary ".repeat(200) + i);
      await step();
    }
    T("Sixty saves of one text are few rows in the log", long.logs.size - rows <= 2, true);
    for (const v of [4, 2, 4]) (mood(v), await step());
    (write(W, day, "x"), await step());
    (write(W, day, "Dear diary, again"), await step());
    (write(W, day, "x"), await step());
    lift1a();
    await step();
    for (const v of [2, 4]) (mood(v), await step());
    (write(W, day, "The end"), await step());
    function lift1a() {
      W.act("w", t => t.set("days", day, "water", (W.s.days[day].water || []).concat({ ml: 100, at: 1 })));
    }
    const want = sanitize(clone({ ...W.s })).days[day],
      kept = [...long.logs],
      off = [];
    for (const [i, d] of disks.entries()) {
      long.logs.clear();
      for (const [k, v] of kept) long.logs.set(k, v);
      const dl = mem();
      for (const [k, v] of d) dl.m.set(k, v);
      const [, X] = fresh(dl, long);
      await X.tidy();
      const got = X.s.days[day];
      if (!same(got, want)) off.push(i);
    }
    T("Whatever moment the disk is from, the last words come back", off, []);
    /* A row that holds two saves, of which another tab has overwritten one in the same instant, and then the power goes */
    const both = shelfOf(),
      [bl, M] = await begin(both),
      back = m => {
        bl.m.clear();
        for (const [k, v] of m) bl.m.set(k, v);
      },
      disk = [...bl.m];
    M.act("j", t => t.set("days", day, "journal", { ...M.s.days[day].journal, mood: 3 }));
    M.save();
    await rest();
    const between = [...bl.m],
      [, O] = fresh(bl, both);
    M.act("j", t => t.set("days", day, "journal", { ...M.s.days[day].journal, text: "Both" }));
    M.save();
    await rest();
    back(between);
    O.act("l", t => t.set("later", "o", { id: "o", title: "o", len: 30, order: 1 }));
    O.save();
    M.clash();
    await rest();
    const now1 = [M.s.days[day].journal.mood, words(M, day), !!M.s.later.o];
    back(disk);
    const [, M2] = fresh(bl, both);
    await M2.tidy();
    T(
      "Nor is the first of two saves in one row lost when the second was overwritten",
      [now1, [M2.s.days[day].journal.mood, words(M2, day), !!M2.s.later.o]],
      [
        [3, "Both", true],
        [3, "Both", true],
      ],
    );
    let read = 0;
    const log = long.log;
    long.log = async (pre, want1) => {
      const l = await log(pre, want1);
      read = l.filter(([, v]) => v !== undefined).length;
      return l;
    };
    const [, Y] = fresh(wl, long);
    await Y.tidy();
    T("Rows that are saved already are not read again", [read, long.logs.size > 0], [0, true]);
  });

  group("Two tabs doing anything at all", async () => {
    at("2027-06-10", "21:00");
    const got = [];
    for (let round = 1; round <= 6; round++) {
      let seed = 20270101 * round,
        cut = null;
      const rnd = n => (seed = (seed * 48271) % 2147483647) % n,
        vault = shelfOf(),
        disk = mem(),
        /* Every tab has its own view of localStorage. What it writes is heard of later by the others, in one order for all. */
        way = [],
        views = [0, 1].map(me => {
          const v = mem(),
            set = v.setItem,
            del = v.removeItem;
          v.mine = new Map(); /* its own writes still on the way: older news about them is not heard */
          const go = (k, x) => (way.push([me, k, x]), v.mine.set(k, (v.mine.get(k) || 0) + 1));
          v.setItem = (k, x) => (set.call(v, k, x), go(k, x));
          v.removeItem = k => (del(k), go(k));
          v.hear = (k, x) => (x === undefined ? del(k) : set.call(v, k, x));
          return v;
        }),
        tabs = views.map(v => fresh(v, vault)[1]),
        deliver = n => {
          for (; n-- > 0 && way.length;) {
            const [me, k, x] = way.shift(),
              other = 1 - me;
            views[me].mine.set(k, views[me].mine.get(k) - 1);
            if (x === undefined) disk.removeItem(k);
            else disk.setItem(k, x);
            if (views[other].mine.get(k)) continue;
            views[other].hear(k, x);
            if (k === "k" && x) tabs[other].clash();
            tabs[other].syncIn();
          }
        },
        day = "2027-06-10",
        want = { water: new Set(), later: new Set() },
        /* what is there, each thing once, in no order */
        plain = s =>
          JSON.stringify([
            (s.s.days[day].water || []).map(w => w.ml).sort((x, y) => x - y),
            Object.keys(s.s.later).sort(),
            s.s.days["2027-02-03"].journal,
          ]);
      for (let i = 1; i <= 150; i++) {
        const n = rnd(2),
          s = tabs[n],
          what = rnd(6),
          id = "x" + i;
        if (what < 2)
          (s.act("w", t => t.set("days", day, "water", ((s.s.days[day] || {}).water || []).concat({ ml: i, at: i }))),
            want.water.add(i));
        else if (what < 4)
          (s.act("l", t => t.set("later", id, { id, title: id, len: 30, order: i })), want.later.add(id));
        else if (what === 4) {
          const k = [...want.later].find(k => s.s.later[k]);
          if (k) (s.act("d", t => t.del("later", k)), want.later.delete(k));
        } else if (n === 0)
          s.act("j", t => t.set("days", "2027-02-03", "journal", { text: "w" + i, at: i }), { merge: "j" });
        if (rnd(3) === 0) s.save();
        if (rnd(3) === 0) deliver(rnd(9));
        if (rnd(9) === 0) await new Promise(done => setTimeout(done));
        if (i === 20 * round) cut = [...disk.m];
      }
      for (let i = 0; i < 8; i++) {
        for (const s of tabs) s.save();
        deliver(1e9);
      }
      await new Promise(done => setTimeout(done, 5));
      const all = JSON.stringify([[...want.water], [...want.later].sort()]),
        two = tabs.map(plain),
        ls = mem();
      for (const [k, v] of cut) ls.m.set(k, v);
      const [, C] = fresh(ls, vault);
      await C.tidy();
      got.push([two[0].startsWith(all.slice(0, -1)), two[0] === two[1], plain(C) === two[0]]);
    }
    T(
      "Nothing is lost or doubled, both show the same, and so does a start after a power cut",
      got,
      Array(6).fill([true, true, true]),
    );
  });

  group("The vault itself", async () => {
    const name = "planner2027.test.vault";
    if (typeof indexedDB === "undefined" || !indexedDB) return;
    const V = makeVault(name, () => indexedDB),
      text = "x\ud800y\u8000 " + "z".repeat(5000);
    await V.put("a", { at: 1 }, text);
    T("IndexedDB gives back what it got", [(await V.get("a")) === text, await V.list()], [true, [["a", { at: 1 }]]]);
    await V.note(
      [
        ["k.log.2", { steps: [["later", "x"], undefined, { id: "x" }] }],
        ["k.log.1", 1],
        ["other", 1],
      ],
      [],
    );
    await V.note([], ["other"]);
    T(
      "The log is read in order, and is no copy",
      [await V.log("k.log."), (await V.list()).length],
      [
        [
          ["k.log.1", 1],
          ["k.log.2", { steps: [["later", "x"], undefined, { id: "x" }] }],
        ],
        1,
      ],
    );
    await V.del(["a"]);
    T("and forgets what it should", await V.list(), []);
    const says = async idb => {
      const v = makeVault(name, idb, 40),
        ls = mem();
      at("2027-06-10", "21:00");
      const A = makeStore("k", ls, v);
      A.load();
      A.replace(sanitize(heavyState("2027-03-01", "2027-03-03")), "Start");
      A.snapshot();
      const ok = await A.tidy();
      return [ok, A.save(), A.snapshots().length, Object.keys(fresh(ls)[1].s.days).length];
    };
    const ask = r => () => ({ open: () => r }),
      late = {};
    setTimeout(() => late.onerror && late.onerror(), 5);
    T(
      "Blocked: the page goes on without it",
      await says(() => {
        throw new Error("SecurityError");
      }),
      [false, true, 1, 3],
    );
    T("Missing", await says(() => undefined), [false, true, 1, 3]);
    T("Refused", await says(ask(late)), [false, true, 1, 3]);
    T("Never answers", await says(ask({})), [false, true, 1, 3]);
    await new Promise(ok => {
      const r = indexedDB.deleteDatabase(name);
      r.onsuccess = r.onerror = r.onblocked = ok;
    });
  });
});
