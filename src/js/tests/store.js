/* CHECKS: saving, undo, two tabs, export, import and damaged data */
Tests.add(({ T, group, at, mem }) => {
  group("Saving, undo and two tabs", () => {
    at("2026-12-30", "20:00");
    const ls = mem(),
      A = makeStore("k", ls);
    T("A new planner starts empty", A.load(), "new");
    A.act("a", t => {
      t.set("profile", "name", "Asha");
      t.set("blocks", "b", { id: "b", title: "Gym", day: "2026-12-30", start: 420, end: 480, done: false });
    });
    A.save();
    const B = makeStore("k", ls);
    T("Reload finds everything", [B.load(), B.s.profile.name, B.s.blocks.b.title], ["ok", "Asha", "Gym"]);
    A.act("Deleted Gym", t => t.del("blocks", "b"));
    A.undo();
    T("Undo a delete", A.s.blocks.b.title, "Gym");
    A.redo();
    T("Redo it", A.s.blocks.b === undefined, true);
    A.undo();
    A.act("n", t => t.set("profile", "name", "Asha B"));
    A.save();
    T("The second tab picks up the change", [B.syncIn(), B.s.profile.name], [true, "Asha B"]);
    B.act("w", t => t.set("days", "2026-12-30", "water", [{ ml: 250, at: 1, id: "w" }]));
    B.save();
    A.act("l", t => t.set("later", "z", { id: "z", title: "z", len: 30, order: 1 }));
    A.save();
    B.syncIn();
    T("Changes from both tabs are kept", [B.s.days["2026-12-30"].water.length, B.s.later.z.title], [1, "z"]);
    const note = (s, id) => s.act(id, t => t.set("later", id, { id, title: id, len: 30, order: 1 })),
      held = s => Object.keys(s.s.later).sort().join(" ");
    note(A, "a1");
    note(B, "b1");
    A.save();
    B.save();
    A.syncIn();
    T("Unsaved work in both tabs at once is joined", [held(A), held(B)], ["a1 b1 z", "a1 b1 z"]);
    const day = "2026-12-31",
      sip = (s, ml) =>
        s.act("w", t => t.set("days", day, "water", ((s.s.days[day] || {}).water || []).concat({ ml, at: ml }))),
      mls = s => ((s.s.days[day] || {}).water || []).map(w => w.ml),
      swap = () => {
        A.save();
        B.syncIn();
        B.save();
        A.syncIn();
      };
    sip(A, 250);
    swap();
    sip(B, 500);
    swap();
    A.undo();
    T("Undo in one tab keeps what the other tab logged", mls(A), [500]);
    swap();
    T("The other tab sees the same", mls(B), [500]);
    A.redo();
    T("Redo puts it back beside it", mls(A).sort(), [250, 500]);
    swap();
    B.undo();
    T("Each tab undoes its own", mls(B), [250]);
    swap();
    A.act("add", t => t.set("later", "k", { id: "k", title: "Buy milk", len: 30, order: 1 }));
    swap();
    B.act("edit", t => t.set("later", "k", "title", "Buy oat milk"));
    swap();
    T(
      "Undoing an add leaves it alone once the other tab has changed it",
      [!!A.undo().kept, A.s.later.k.title],
      [true, "Buy oat milk"],
    );
    A.act("gone", t => t.del("later", "k"));
    swap();
    sip(A, 100);
    sip(B, 200);
    A.save();
    B.save();
    A.syncIn();
    T("Two drinks logged in the same moment in two tabs both count", mls(A).sort(), [100, 200, 250]);
    swap();
    /* the same instant: each tab saves before it has heard of the other */
    const was = new Map(ls.m);
    note(A, "a2");
    A.save();
    const fromA = ls.getItem("k");
    ls.m.clear();
    for (const [k, v] of was) ls.m.set(k, v);
    note(B, "b2");
    B.save();
    const fromB = ls.getItem("k");
    A.clash(fromB);
    B.clash(fromA);
    A.syncIn();
    B.syncIn();
    A.syncIn();
    T("Saves in the same instant are joined too", [held(A), held(B)], ["a1 a2 b1 b2 z", "a1 a2 b1 b2 z"]);
    const x = A.act("1", t => t.set("profile", "name", "One"));
    A.act("2", t => t.set("profile", "name", "Two"));
    T("An older undo cannot wipe newer work", [A.undo(x).blocked, A.s.profile.name], [true, "Two"]);
    for (let i = 1; i <= 9; i++) {
      at(D.add("2027-01-01", i));
      A.snapshot();
    }
    T(
      "One copy a day, the last 7 are kept",
      A.snapshots().map(s => s.day.slice(8)),
      ["10", "09", "08", "07", "06", "05", "04"],
    );
    T("A copy opens again", A.readSnap(A.snapshots()[6].key).profile.name, "Two");
  });

  group("Export, import and damaged data", () => {
    at("2026-12-30", "20:00");
    const ls = mem(),
      A = makeStore("k", ls);
    A.load();
    A.act("a", t => {
      t.set("profile", { name: "Zoë 🌌", created: "2026-12-30" });
      t.set("blocks", "b", {
        id: "b",
        title: '<b>Gym</b> & "tea"',
        day: "2026-12-30",
        start: 420,
        end: 480,
        done: true,
      });
      t.set("days", "2026-12-30", {
        journal: { mood: 4, energy: 3, highlight: "Line one\nLine two", text: "日本", at: 5 },
        water: [{ ml: 473.17, at: 1, id: "w" }],
      });
    });
    const text = A.exportText(),
      got = A.readImport(text),
      again = makeStore("n", mem());
    again.load();
    again.replace(got.state, "Before import");
    T("The file says what it holds", [got.about.blocks, got.about.journal, got.days], [1, 1, ["2026-12-30"]]);
    T(
      "Export, import, export gives the same planner",
      JSON.stringify(sanitize(JSON.parse(again.exportText()).state).days) + JSON.stringify(again.s.blocks),
      JSON.stringify(sanitize(A.s).days) + JSON.stringify(sanitize(A.s).blocks),
    );
    A.replace(got.state, "Before import");
    T("A copy is taken before an import", A.snapshots().filter(s => s.label === "Before import").length, 1);
    T(
      "Files that are not planner exports are refused",
      ["hello", "", "[]", '{"a":1}', "null"].map(s => !!A.readImport(s).error),
      [true, true, true, true, true],
    );
    T(
      "Impossible values in a file are left out",
      Object.keys(
        A.readImport(
          JSON.stringify({
            v: 1,
            settings: { water: "x" },
            days: { bad: {}, "2027-02-30": { change: "x" } },
            blocks: { a: { day: "nope" }, b: { day: "2027-01-01", start: 900, end: 10, title: { x: 1 } } },
          }),
        ).state.blocks,
      ),
      ["b"],
    );
    A.snapshot();
    ls.setItem("k", '{"v":1,"blocks":{broken');
    const C = makeStore("k", ls);
    T(
      "Damaged data: the latest good copy comes back, the damaged text is kept, and you are told",
      [C.load(), C.s.profile.name, [...ls.m.keys()].filter(k => k.startsWith("k.corrupt")).length, C.notices[0].id],
      ["restored", "Zoë 🌌", 1, "corrupt"],
    );
    ls.max = 1500;
    C.act("big", t => t.set("days", "2027-01-01", { journal: { text: "x".repeat(5000) } }));
    T("Full storage is reported, not hidden", [C.save(), C.notices.some(n => n.id === "full")], [false, true]);
    const big = JSON.stringify(
      Array.from({ length: 4000 }, (_, i) => ["Deep work " + ((i * 7919) % 1000), "日本 🌌 é", i]),
    );
    T(
      "Copies are packed and unpacked without a changed letter",
      ["", "a", "a".repeat(999), big].map(s => Zip.unpack(Zip.pack(s)) === s),
      [true, true, true, true],
    );
  });
});
