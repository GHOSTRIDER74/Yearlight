/* ==================================================================
   TESTS: planner.html?test runs every example in the brief and the rules
   behind the numbers, with a stopped clock and its own storage key.
   The checks are in tests/, one file per subject. Each calls Tests.add with
   a function that gets the helpers below. A group may return a promise.
   ================================================================== */
const Tests = (() => {
  const GROUPS = [];
  let out = null,
    running = false,
    ms = 0,
    list = [];
  const T = (name, got, want) => {
    let g;
    try {
      g = typeof got === "function" ? got() : got;
    } catch (e) {
      g = "Error: " + e.message;
    }
    const show = x => (typeof x === "string" ? x : JSON.stringify(x));
    list.push({ name, ok: JSON.stringify(g) === JSON.stringify(want), got: show(g), want: show(want) });
  };
  const group = (name, fn) => GROUPS.push([name, fn]),
    at = (day, hm = "09:00") => Clock.freeze(D.ms(day, D.fromHHMM(hm)));
  const reset = (o = {}) => {
    Store.wipe();
    act(
      "start",
      t => {
        t.set("profile", { name: "Test", created: "2026-12-01" });
        for (const k in o) t.set(k, o[k]);
      },
      { undo: false },
    );
  };
  /* "gym 07:00-08:00", with the day if it is not today and any note the preview would show */
  const plan = (text, o = {}) =>
    Parser.parse(text, { ...parseCtx(D.today()), busy: () => o.busy || [] })
      .map(
        x =>
          `${x.title.toLowerCase()} ${x.later ? "later" : `${D.hhmm(x.start)}-${x.end === 1440 ? "24:00" : D.hhmm(x.end)}`}${x.day !== D.today() && !x.repeat ? ` on ${D.short(x.day)}` : ""}${x.repeat ? `, ${repeatText(x.repeat)}` : ""}${x.flags.length ? ` (${x.flags.join(", ")})` : ""}`,
      )
      .join("; ");
  const say1 = (hm, text, want, o) => {
    at("2026-12-30", hm);
    T(hm === "06:30" ? text : `At ${hm}: ${text}`, () => plan(text, o), want);
  };
  const mem = () => {
    const m = new Map();
    return {
      max: 0,
      m,
      getItem: k => (m.has(k) ? m.get(k) : null),
      setItem(k, v) {
        v = String(v);
        if (this.max && sum([...m], ([a, b]) => (a === k ? 0 : a.length + b.length)) + k.length + v.length > this.max)
          throw new Error("full");
        m.set(k, v);
      },
      removeItem: k => m.delete(k),
      key: i => [...m.keys()][i] ?? null,
      get length() {
        return m.size;
      },
    };
  };
  const habit = (id, rule, from, log) =>
    act("h", t => {
      t.set("habits", id, {
        id,
        name: cap(id),
        unit: "",
        order: 1,
        created: from,
        rules: [{ from, type: "daily", target: 1, days: [], n: 3, ...rule }],
      });
      for (const k in log) t.set("days", k, "habits", id, log[k] === "skip" ? { n: 0, skip: true } : { n: log[k] });
    });
  const lift = (ex, reps, sets) => ({ ex, reps, sets: sets.map(([w, r]) => ({ w, r, done: true })) });

  const others = () => {
    const o = {};
    for (let i = 0; i < safeLS.length; i++) {
      const k = safeLS.key(i);
      if (!k.startsWith(KEY)) o[k] = safeLS.getItem(k);
    }
    return JSON.stringify(Object.entries(o).sort());
  };
  const kit = { T, group, at, reset, plan, say1, mem, habit, lift };
  return {
    get out() {
      return out;
    },
    get done() {
      return !!out && !running;
    },
    add(checks) {
      if (MODE === "test") checks(kit);
    },
    async run() {
      if (running) return;
      running = true;
      const before = others(),
        t0 = performance.now();
      out = [];
      for (const [name, fn] of GROUPS) {
        list = [];
        try {
          const later = fn();
          if (later) await later;
        } catch (e) {
          list.push({ name: "This group stopped early", ok: false, got: e.message, want: "no error" });
        }
        out.push({ name, list });
      }
      list = out[out.length - 1].list;
      T("Your own planner and the sample were not touched", others() === before, true);
      ms = Math.round(performance.now() - t0);
      for (const s of Sheets.slice()) s.close();
      $("toasts").textContent = "";
      Clock.freeze(null);
      reset();
      Store.save();
      running = false;
      ui.page = "test";
      ui.today = ui.day = D.today();
      draw();
      console.info(
        `Self-test: ${sum(out, g => g.list.filter(x => x.ok).length)} passed, ${sum(out, g => g.list.filter(x => !x.ok).length)} failed`,
      );
    },
    view() {
      if (!out || running)
        return h(
          "div",
          { class: "head" },
          h("h1", { class: "title", tabindex: -1 }, "Self-test"),
          h("span", { class: "aside" }, "Running"),
        );
      const all = sum(out, g => g.list.length),
        bad = sum(out, g => g.list.filter(x => !x.ok).length);
      return [
        h(
          "div",
          { class: "head", key: "head" },
          h("h1", { class: "title", tabindex: -1 }, "Self-test"),
          h(
            "span",
            { class: "aside num", id: "test-sum", role: "status" },
            bad ? `${bad} of ${all} checks failed` : `All ${all} checks passed in ${ms} ms`,
          ),
          h("div", { class: "right" }, h("button", { class: "btn sm", onclick: () => Tests.run() }, "Run again")),
        ),
        h(
          "div",
          { class: "t-grid", key: "grid" },
          out.map(g => {
            const no = g.list.filter(x => !x.ok).length;
            return h(
              "details",
              { class: "card glass t-g", key: g.name, open: no > 0 || g === out[0] || null },
              h(
                "summary",
                h("span", { class: `t-dot${no ? " no" : ""}` }, icon(no ? "x" : "check")),
                h("h2", g.name),
                h("span", { class: "r num" }, no ? `${no} failed` : `${g.list.length} passed`),
              ),
              h(
                "ul",
                { class: "num" },
                g.list.map((x, i) =>
                  h(
                    "li",
                    { key: i, class: x.ok ? null : "no" },
                    icon(x.ok ? "check" : "x"),
                    h(
                      "div",
                      h("p", x.name),
                      h("p", { class: "muted small" }, x.ok ? x.got : `Got ${x.got}`),
                      !x.ok && h("p", { class: "muted small" }, `Expected ${x.want}`),
                    ),
                  ),
                ),
              ),
            );
          }),
        ),
      ];
    },
  };
})();
if (MODE === "test") Pages.test = { view: () => Tests.view() };
