/* CHECKS: focus and rest timers */
Tests.add(({ T, group, at, reset }) => {
  group("Timers", () => {
    at("2027-01-05", "10:00");
    reset();
    const set = o =>
      act(
        "f",
        t =>
          t.set("timers", "focus", {
            id: "f1",
            kind: "focus",
            dur: 50 * 6e4,
            startedAt: Clock.ms(),
            acc: 0,
            running: true,
            day: D.today(),
            ...o,
          }),
        { undo: false },
      );
    set();
    at("2027-01-05", "10:20");
    T("After 20 minutes in a background tab, 50 becomes", D.mmss(Focus.left(Focus.cur())), "30:00");
    Store.save();
    Store.load();
    T("The same after a reload", D.mmss(Focus.left(Focus.cur())), "30:00");
    Focus.pause();
    at("2027-01-05", "11:00");
    T("Paused time does not count", D.mmss(Focus.left(Focus.cur())), "30:00");
    Focus.end(false);
    T("Ending early logs the time really spent", focusOn(D.today()), 20);
    at("2027-01-05", "23:50");
    set({ id: "f2", dur: 25 * 6e4 });
    at("2027-01-06", "00:20");
    setMany("quiet", { chime: false });
    Focus.beat();
    T(
      "A session over midnight ends by itself and belongs to the day it began",
      [focusOn("2027-01-05"), focusOn("2027-01-06"), Focus.cur()],
      [45, 0, null],
    );
    reset();
    at("2027-01-05", "10:00");
    set();
    at("2027-01-05", "10:20");
    Focus.start(10, { kind: "break" });
    T(
      "Starting a break during a session logs the minutes spent",
      [focusOn(D.today()), Focus.cur().kind],
      [20, "break"],
    );
    reset();
    at("2027-01-05", "10:00");
    const one = (id, m) => {
      set({ id });
      at("2027-01-05", m);
      Focus.end(false);
    };
    one("a1", "10:20");
    const gone = act("Deleted a session", t => t.set("days", D.today(), "focus", []));
    one("a2", "10:50");
    Store.undo(gone);
    T(
      "Undo a deleted session, and the one logged since stays",
      dayRec(D.today())
        .focus.map(f => `${f.id} ${f.min}`)
        .sort(),
      ["a1 20", "a2 30"],
    );
  });
  group("The sound of a focus session", () => {
    at("2027-01-05", "10:00");
    reset();
    go("focus");
    draw();
    const buttons = () => [...document.querySelectorAll('[role="group"][aria-label="Sound"] button')],
      chosen = () =>
        buttons()
          .filter(b => b.getAttribute("aria-pressed") === "true")
          .map(b => b.textContent);
    for (const name of buttons().map(b => b.textContent)) {
      buttons()
        .find(b => b.textContent === name)
        .click();
      Store.save();
      Store.load();
      draw();
      T(`${name} is still chosen after a reload`, chosen(), [name]);
    }
    T("Waves can be chosen", buttons().some(b => b.textContent === "Waves"), true);
    Sound.taste("none");
    go("today");
  });
});
