/* CHECKS: what the desktop app needs from this page */
Tests.add(({ T, group, at, reset, mem }) => {
  group("What the desktop app needs from this page", () => {
    at("2027-01-05", "10:00");
    reset();
    const day = D.today(),
      ids = () => comingUp().map(e => `${e.kind} ${e.title} ${D.time(D.at(e.at).min)}`);
    T(
      "Nothing planned: nothing to announce, and no tray words before the first start",
      [
        ids(),
        (() => {
          reset({ profile: { name: "", created: null } });
          return trayWords().water;
        })(),
      ],
      [[], ""],
    );
    reset();
    act("x", t => {
      t.set("blocks", "a", { id: "a", title: "Early", day, start: 540, end: 570, done: false });
      t.set("blocks", "b", { id: "b", title: "Deep work", day, start: 660, end: 720, done: false });
      t.set("blocks", "c", { id: "c", title: "Ticked", day, start: 700, end: 720, done: true });
      t.set("blocks", "d", { id: "d", title: "Run", day: D.add(day, 1), start: 420, end: 480, done: false });
    });
    T("Announces blocks still to start, today and tomorrow, not past or ticked ones", ids(), [
      "block Deep work 11:00 AM",
      "block Run 7:00 AM",
    ]);
    const id0 = comingUp()[0].id;
    act("m", t => putBlock(t, "b", { start: 675, end: 735 }));
    T(
      "A block that was moved is announced again at its new time",
      [comingUp()[0].id !== id0, ids()[0]],
      [true, "block Deep work 11:15 AM"],
    );
    T("The tray says what is next", trayWords().next, "Next: 11:15 AM, Deep work");
    at("2027-01-05", "11:20");
    T("And what is going on now", trayWords().next, "Now: Deep work, until 12:15 PM");
    at("2027-01-05", "13:00");
    T("And when the day is through", trayWords().next, "Nothing else planned today");
    at("2027-01-05", "13:00");
    Focus.start(25, { label: "Essay" });
    T(
      "A focus session ends with a notification",
      comingUp()
        .filter(e => e.kind === "focus")
        .map(e => [e.title, e.body, D.time(D.at(e.at).min)]),
      [["25 min of focus done", "Essay", "1:25 PM"]],
    );
    T("The tray offers to pause it", trayWords().focus, "Pause focus, ends at 1:25 PM");
    Focus.pause();
    T(
      "Paused: nothing to announce",
      comingUp().filter(e => e.kind === "focus"),
      [],
    );
    Focus.end(false);
    act("r", t => t.set("timers", "rest", { endsAt: Clock.ms() + 9e4, dur: 9e4 }));
    T(
      "So does a rest",
      comingUp()
        .filter(e => e.kind === "rest")
        .map(e => e.at - Clock.ms()),
      [90000],
    );
    act("r", t => t.del("timers", "rest"));
    const f = (rev, savedAt) => JSON.stringify({ v: 2, rev, savedAt, days: {}, blocks: {}, settings: {} });
    T(
      "The file wins only when it is newer, or when there is nothing else",
      [
        [f(5, 1), f(4, 9)],
        [f(4, 9), f(5, 1)],
        [f(4, 2), f(4, 1)],
        [f(4, 1), f(4, 1)],
        [f(1, 1), null],
        [f(1, 1), "{broken"],
        [null, f(1, 1)],
        ["{broken", null],
      ].map(([a, b]) => laterThan(weigh(a), weigh(b))),
      [true, false, true, false, true, true, false, false],
    );
    const ls = mem(),
      A = makeStore("k", ls),
      heard = [];
    A.load();
    A.saved = t => heard.push(JSON.parse(t).rev);
    A.act("n", t => t.set("profile", "name", "Asha"));
    A.save();
    A.act("n", t => t.set("profile", "name", "Asha B"));
    A.save();
    T("Every save is passed on", heard, [1, 2]);
    const B = makeStore("k", mem());
    B.adopt(ls.getItem("k"), 2);
    T("A planner put in place from the file opens", [B.load(), B.s.profile.name, B.s.rev], ["ok", "Asha B", 2]);
    at("2027-01-05", "10:00");
    reset();
    T(
      "Quick add does the thing and says so",
      [Cmd.run("water 500", "water").say, waterOn(D.today())],
      ["Added 500 ml. 500 ml of 2,500 ml", 500],
    );
    T(
      "Quick add plans for today, whatever day the planner shows",
      (() => {
        const was = ui.day;
        ui.day = "2027-01-20";
        const r = Cmd.run("dentist at 4", "plan");
        ui.day = was;
        return [r.show, blocksOn(D.today()).map(b => b.title)];
      })(),
      [false, ["Dentist"]],
    );
    T("A row that is gone is not guessed at", [Cmd.run("zzz", "water").show, waterOn(D.today())], [false, 500]);
    T(
      "In a browser nothing of the app shows",
      DESK ? "in the app" : [Desk, document.getElementById("bar")],
      DESK ? "in the app" : [null, null],
    );
  });
  group("The planner of the old app, when both have been used", async () => {
    at("2027-01-05", "10:00");
    reset();
    act("n", t => t.set("profile", "name", "Maya"));
    const file = "C:\\Users\\Asha\\2027 Planner\\planner.json",
      other = JSON.stringify({ ...S(), profile: { ...S().profile, name: "Asha" } }),
      n = apartNotice(file, async () => ({ text: other, name: "2027 Planner" }));
    T(
      "The notice about newer entries names their file and does not send anybody to the old app, which may be gone",
      [n.text.includes(file), /open 2027 Planner|Export/.test(n.text), NOTICE[n.act][0]],
      [true, false, "Look at the other one"],
    );
    await NOTICE[n.act][1](n);
    const s = Sheets[Sheets.length - 1],
      words = s ? s.el.textContent : "";
    T(
      "Its button shows the other planner and changes nothing by itself",
      [words.includes("Belongs to Asha"), S().profile.name],
      [true, "Maya"],
    );
    if (s) s.close();
  });
  group("Dialogs, lists and fields", async () => {
    at("2027-01-05", "10:00");
    reset();
    const wait = ms => new Promise(done => setTimeout(done, ms)),
      press = el => {
        el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
        el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      };
    toast("Added Gym");
    toast("Brought in 1 block");
    $("toasts").className = "sky"; /* where Today shows it: in the middle, on the open sky */
    let picked = 0;
    const s = sheet("Try", () =>
      choice(
        "Day",
        1,
        [
          { v: 1, label: "One" },
          { v: 2, label: "Two" },
        ],
        v => (picked = v),
      ),
    );
    T(
      "Of the messages from before only the newest comes along, and it does not lie over the words of the dialog",
      [$("toasts").className, [...$("toasts").children].map(x => x.textContent)],
      ["", ["Brought in 1 block"]],
    );
    await wait(450); /* a dialog ignores presses in its first moment */
    const open = () => !!s.el.querySelector(".pop");
    s.el.querySelector(".choice").click();
    const was = open();
    press(s.el);
    T(
      "A press beside an open list closes the list, not the dialog below it",
      [was, open(), Sheets.includes(s), picked],
      [true, false, true, 0],
    );
    press(s.el);
    T("The next one closes the dialog", Sheets.includes(s), false);
    if (Sheets.includes(s)) s.close();
    T(
      "An import says one day as one day",
      [coversText([]), coversText(["2026-12-31"]), coversText(["2026-12-30", "2026-12-31", "2027-01-02"])],
      ["", "Covers Dec 31, 2026. ", "Covers Dec 30, 2026 to Jan 2, 2027. "],
    );
    let got = 0;
    const box = document.createElement("div");
    document.body.appendChild(box);
    VDOM.render(box, numField("Water goal", "2500", "ml", 100, 20000, v => (got = v)));
    const el = box.querySelector("input");
    el.focus();
    el.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    await wait(30);
    T("Enter in a number field keeps the keyboard there", [document.activeElement === el, got], [true, 0]);
    box.remove();
  });
});
