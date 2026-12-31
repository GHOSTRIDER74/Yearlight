/* ==================================================================
   NEW YEAR: the first open of a new year looks back at the old one
   and offers, once, to carry unfinished goals over
   ================================================================== */
const NewYear = (() => {
  const thisYear = () => D.parts(D.today())[0];
  let last = thisYear();
  const logged = y =>
    Object.keys(S().days)
      .concat([...blockIndex().keys()])
      .some(k => k.startsWith(`${y}-`) && hasLog(k));
  /* The latest finished year that holds anything. Usually last year, but the planner may have been left alone for longer. */
  const lastKept = memo(now => {
    const years = new Set(goalList().map(goalYear));
    for (const k in S().days) years.add(+k.slice(0, 4));
    for (const b of Object.values(S().blocks)) if (b.done) years.add(+b.day.slice(0, 4));
    return (
      [...years]
        .filter(y => y < now)
        .sort((a, b) => b - a)
        .find(y => goalsIn(y).length || logged(y)) || null
    );
  });
  /* The year waiting to be looked back on, or null */
  const due = () => {
    if (!S().profile.created || Store.frozen) return null;
    const y = lastKept(thisYear());
    return y && !(S().years[y] || {}).asked ? y : null;
  };
  const seen = y => act(`Looked back at ${y}`, t => t.set("years", String(y), "asked", true), { undo: false });
  let showing = false;
  const free = () => !Sheets.length && !typing(document.activeElement);
  /* Several windows may start together, or be open at midnight. The browser gives this name to one of them, which keeps it
     while the look back is on the screen. The others wait their turn, and by then it has been seen. */
  const alone = async (y, locks) => {
    const name = `${KEY}.newyear`,
      look = () => due() === y && free() && new Promise(done => open(y, done));
    try {
      const waits = await locks.request(name, { ifAvailable: true }, async lock => {
        if (!lock) return true;
        Store.syncIn();
        await look();
      });
      if (!waits) return;
      await locks.request(name, async () => {
        /* The other window has just closed it. The browser may take a moment to pass that on. */
        for (let i = 0; i < 10 && due() === y; i++) {
          await new Promise(done => setTimeout(done, 100));
          Store.syncIn();
        }
        await look();
      });
    } catch (e) {
      if (due() === y && free()) open(y); /* no such names here: better twice than never */
    }
  };
  function open(y, done = () => {}) {
    if (showing) return done();
    showing = true;
    const now = thisYear(),
      off = new Set(); /* the goals they do not want to take along */
    let said = null;
    const row = g => {
      const on = !off.has(g.id),
        auto = g.count !== "none" && g.target > 0;
      return h(
        "li",
        { class: "tile cl", key: g.id },
        tick(on, `Carry over ${g.name}`, () => {
          if (on) off.add(g.id);
          else off.delete(g.id);
          me.draw();
        }),
        h(
          "div",
          { style: "flex:1;min-width:0" },
          h("b", { class: "clip" }, g.name),
          h(
            "p",
            { class: "muted small num" },
            [goalInfo(g.id).line, auto && `the count starts again in ${now}`].filter(Boolean).join(", "),
          ),
        ),
      );
    };
    const me = sheet(
      `Your ${y}`,
      s => {
        const left = goalsLeft(y),
          take = left.filter(g => !off.has(g.id)).map(g => g.id);
        return h(
          "div",
          { class: "stack", style: "gap:18px" },
          YourYear.body(y),
          left.length > 0 &&
            h(
              "section",
              { class: "stack", "aria-label": "Unfinished goals" },
              h("h3", `Take these along into ${now}?`),
              h(
                "p",
                { class: "muted small", style: "text-wrap:pretty" },
                `${left.length === 1 ? "This goal was" : "These goals were"} not finished. ${y} keeps its own copy either way, and you can still carry a goal over later, from the goals of ${y}.`,
              ),
              h("ul", { class: "stack", style: "gap:6px" }, left.map(row)),
            ),
          h(
            "div",
            { class: "row wrap" },
            h("span", { class: "sp" }),
            take.length > 0 && h("button", { class: "btn", onclick: () => s.close() }, "Leave them"),
            h(
              "button",
              {
                class: "btn primary",
                onclick: () => {
                  if (take.length) said = carryGoals(take, now);
                  s.close();
                },
              },
              take.length ? `Carry over ${plural(take.length, "goal")}` : "Done",
            ),
          ),
        );
      },
      {
        wide: true,
        /* however it was closed, it has been shown */
        closed: () => {
          showing = false;
          seen(y);
          Store.save(); /* before another window may look */
          done();
          if (said) toast(said.label, { undo: said });
        },
      },
    );
  }
  return {
    due,
    open,
    seen,
    /* Called at start-up and at midnight. Shows the look back when it is due, but never on top of something being typed or
       another dialog: then the line on Today offers it. */
    check(locks = MODE === "test" ? null : navigator.locks) {
      const now = thisYear();
      if (now !== last) {
        /* the planner stayed open into the new year: the pages that showed the old one as "now" move on */
        if (ui.year === last) ui.year = now;
        if (ui.goalYear === last) ui.goalYear = now;
        last = now;
        render();
      }
      const y = due();
      if (y && free()) {
        if (locks) alone(y, locks);
        else open(y);
      }
    },
  };
})();
