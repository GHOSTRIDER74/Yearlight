/* ==================================================================
   YOUR YEAR: one year beside another, bests, on this day, and the
   look back at a finished year with its picture
   ================================================================== */
const dateOf = md => `${D.MON[+md.slice(0, 2) - 1]} ${+md.slice(3)}`;

/* ---- "same time last year", one quiet line for Habits, Workout and Goals ---- */
function sameTimeLine(id) {
  const t = Compare.sameTime(id, D.today());
  if (!t) return null;
  const count = (x, one) => (x === 1 ? `1 ${one}` : `${Compare.words(id, x)} ${one}s`),
    [was, is] =
      id === "habits"
        ? [`${t.then} of habits kept`, t.is === null ? "nothing due yet" : t.now]
        : id === "goals"
          ? [`${count(t.was, "goal")} finished`, t.now]
          : [count(t.was, "workout"), t.now];
  return h(
    "p",
    { class: "muted small num on-sky", key: "ly" },
    t.late
      ? `From ${dateOf(t.from)} to ${dateOf(t.to)} last year: ${was}. Same dates this year: ${is}.`
      : `Same time last year: ${was}. This year so far: ${is}.`,
    t.undated
      ? ` Last year, ${t.was ? plural(t.undated, "more was", "more were") : plural(t.undated, "was", "were")} finished without a date.`
      : "",
  );
}

/* ---- on this day ---- */
/* What was done and written on this date in earlier years. Null when there is nothing. */
function OnThisDay(k) {
  const all = Compare.onThisDay(k, D.today()).filter(d => {
    const j = entry(d) || {};
    return j.highlight || j.text || j.mood || j.energy || dayWords(d, true).length;
  });
  if (!all.length) return null;
  return h(
    "section",
    { class: "card glass", key: "otd", "aria-label": "On this day" },
    h("div", { class: "card-h" }, h("h2", "On this day")),
    h(
      "div",
      { class: "stack", style: "gap:10px" },
      all.map(d => {
        const j = entry(d) || {},
          w = dayWords(d, true),
          did = blocksOn(d)
            .filter(b => b.done)
            .map(b => b.title),
          names = [...new Set(did)];
        return h(
          "button",
          { class: "ago", key: d, onclick: () => go("journal", d) },
          h("span", { class: "muted small num" }, D.long(d)),
          j.highlight && h("b", j.highlight),
          j.text && h("p", snippet(j.text)),
          w.length > 0 && h("span", { class: "small num" }, cap(listText(w))),
          names.length > 0 &&
            h(
              "span",
              { class: "muted small" },
              `Done: ${names.slice(0, 5).join(", ")}${names.length > 5 ? ` and ${names.length - 5} more` : ""}`,
            ),
          (j.mood || j.energy) && h("span", { class: "feels muted small" }, feel(j)),
        );
      }),
    ),
  );
}

/* ---- one year beside another ---- */
/* Two bars a month, the earlier year first. A month with too little in it has no bar. */
function monthPairs(row, a, b) {
  const top = Math.max(...row.by.flat().map(x => x.v || 0));
  if (!top) return null;
  const say = (m, i) => {
    const l = [
      [b, m[1]],
      [a, m[0]],
    ].filter(([, x]) => x.v !== null);
    return l.length ? `${D.MON[i]}: ${l.map(([y, x]) => `${x.text} in ${y}`).join(", ")}` : "";
  };
  return h(
    "svg",
    {
      class: "yy-c",
      viewBox: "0 0 240 73",
      role: "img",
      "aria-label": `${row.label} by month. ${row.by.map(say).filter(Boolean).join(". ")}`,
    },
    h("path", { d: "M0 36.5H240", stroke: "currentColor", "stroke-opacity": 0.3 }),
    row.by.map((m, i) =>
      h(
        "g",
        { key: i },
        h("title", say(m, i) || `${D.MON[i]}: nothing to show`),
        h("rect", { x: i * 20, y: 0, width: 20, height: 73, fill: "transparent" }),
        [m[1], m[0]].map((x, n) => {
          const tall = x.v ? Math.max(1.5, (x.v / top) * 34) : 0;
          return (
            tall > 0 &&
            h("rect", {
              class: n ? "yy-a" : "yy-b",
              x: i * 20 + 5,
              y: n ? 36 - tall : 37,
              width: 10,
              height: tall,
              rx: 1,
            })
          );
        }),
      ),
    ),
  );
}
/* Which dates are counted, in whole sentences */
function spanWords(p) {
  const run = Math.max(p.a, p.b),
    old = Math.min(p.a, p.b),
    out = [];
  if (p.none)
    return `${p.late.slice(0, 4)} starts on ${dateOf(p.from)}, and ${run} has only reached ${dateOf(p.to)}, so there are no dates to compare yet.`;
  if (p.late)
    out.push(
      `Your first entry is from ${dateOf(p.from)}, ${p.late.slice(0, 4)}, so both years are counted from that date.`,
    );
  if (p.cut) {
    const other = D.parts(D.today())[0] === p.a ? p.b : p.a,
      end = Compare.on(other, p.to).slice(5);
    out.push(
      `${D.parts(D.today())[0]} is still running, so both years are counted only up to ${dateOf(p.to)}${end === p.to ? "" : `, which is ${dateOf(end)} in ${other}`}.`,
    );
  } else if (!p.late) out.push(`${old} and ${run}, both from January 1 to December 31.`);
  return out.join(" ");
}
/* Why a row has no change beside it */
const thinWords = (r, p) =>
  r.kind === "goals"
    ? `No goals in ${r.na ? p.b : p.a} to compare with.`
    : r.kind === "sum" || !p.enough
      ? "Too little to compare."
      : `Too little to compare: ${plural(r.na, "day")} in ${p.a} and ${r.nb} in ${p.b}. It takes ${Compare.DAYS} in each.`;
function compareCard(year) {
  const today = D.today(),
    all = Compare.years(today);
  if (all.length < 2)
    return h(
      "section",
      { class: "card glass", key: "cmp", "aria-label": "Year on year" },
      h("div", { class: "card-h" }, h("h2", "Year on year")),
      h(
        "p",
        { class: "muted", style: "text-wrap:pretty" },
        all.length
          ? `Everything you logged is from ${all[0]}. Once a second year has entries, the two are compared here.`
          : "Once two years have entries, they are compared here.",
      ),
    );
  /* Follows the year on the page until they pick another pair */
  if (!ui.cmp || ui.cmp.of !== year) {
    const a = all.includes(year) ? year : all[all.length - 1],
      i = all.indexOf(a);
    ui.cmp = { of: year, a, b: all[i ? i - 1 : 1] };
  }
  const c = ui.cmp;
  /* a year that was undone away while the card was open */
  if (!all.includes(c.a) || !all.includes(c.b) || c.a === c.b) {
    c.a = all[all.length - 1];
    c.b = all[all.length - 2];
  }
  const p = Compare.pair(Math.max(c.a, c.b), Math.min(c.a, c.b), today),
    opts = all.map(y => ({ v: y, label: String(y) })),
    pick = (me, other) => v => {
      if (v === c[other]) c[other] = c[me];
      c[me] = v;
      render();
    };
  const missing = p.rows.find(r => r.undated && r.undated[0] + r.undated[1] > 0),
    loose = p.rows.find(r => r.loose);
  return h(
    "section",
    { class: "card glass", key: "cmp", "aria-label": "Year on year" },
    h(
      "div",
      { class: "card-h yy-h" },
      h("h2", "Year on year"),
      h(
        "div",
        { class: "row r" },
        choice("First year", c.a, opts, pick("a", "b"), { key: "a" }),
        h("span", { class: "muted small" }, "and"),
        choice("Second year", c.b, opts, pick("b", "a"), { key: "b" }),
      ),
    ),
    h("p", { class: "muted small num", role: "status", style: "text-wrap:pretty" }, spanWords(p)),
    !p.none &&
      h(
        "p",
        { class: "small num" },
        `Days logged${p.cut || p.late ? " in that time" : ""}: ${p.days[0]} in ${p.a}, ${p.days[1]} in ${p.b}.`,
        !p.enough && ` That is too little to speak of a change. It takes ${p.least} days in each year.`,
      ),
    p.rows.length > 0 && [
      h(
        "p",
        { class: "row small muted num", "aria-hidden": "true", key: "key" },
        h("i", { class: "yy-k yy-a" }),
        `${p.a}, above the line`,
        h("i", { class: "yy-k yy-b" }),
        `${p.b}, below it`,
      ),
      h(
        "ul",
        { class: "yy num", key: "rows" },
        p.rows.map(r =>
          h(
            "li",
            { key: r.id },
            h("h3", r.label),
            h(
              "div",
              h("p", h("b", r.a), h("span", { class: "muted small" }, ` in ${p.a}`)),
              h("p", { class: "muted small" }, `${r.b} in ${p.b}`),
            ),
            h(
              "p",
              { class: r.change ? "" : "muted small" },
              r.change
                ? [
                    r.change.dir !== 0 && icon(r.change.dir > 0 ? "up" : "down"),
                    cap(r.change.text),
                    r.change.share && ` (${r.change.share})`,
                  ]
                : thinWords(r, p),
            ),
            r.change ? monthPairs(r, p.a, p.b) : h("span"),
          ),
        ),
      ),
    ],
    missing &&
      h(
        "p",
        { class: "muted small", key: "nodate" },
        `Goals finished without a date are left out here: ${missing.undated[0]} in ${p.a}, ${missing.undated[1]} in ${p.b}.`,
      ),
    loose &&
      h(
        "p",
        { class: "muted small", key: "loose", style: "text-wrap:pretty" },
        `Goals finished on an unknown day, or in another year, count in the total and in no month: ${loose.loose[0]} in ${p.a}, ${loose.loose[1]} in ${p.b}.`,
      ),
    p.rows.length > 0 &&
      h(
        "p",
        { class: "muted small", key: "why", style: "text-wrap:pretty" },
        "These are the numbers of two years side by side. They do not show why something changed.",
      ),
  );
}

/* ---- bests of a year and of all time ---- */
const bestWords = x =>
  x.kind === "lift"
    ? [exOf(x.ex).name, liftText(x.ex, x)]
    : x.kind === "score"
      ? ["Day score", String(x.v)]
      : x.kind === "focus"
        ? ["Focus in a day", D.len(x.v)]
        : x.kind === "kg"
          ? ["Lifted in a day", U.total(x.v)]
          : x.kind === "far"
            ? [`${actName(x)}, farthest`, U.dist(x.v)]
            : x.kind === "long"
              ? [`${actName(x)}, longest`, lasted(x.v)]
              : [`${actName(x)}, ${U.dist(x.km)}`, D.mmss(x.v)];
const RANK = ["score", "focus", "kg", "far", "long", "fast", "lift"];
const bestOrder = (a, b) => RANK.indexOf(a.kind) - RANK.indexOf(b.kind) || (bestWords(a)[0] < bestWords(b)[0] ? -1 : 1);
function bestsCard(year) {
  const today = D.today(),
    ever = Compare.bests(0, today),
    mine = Compare.bests(year, today),
    keys = Object.values(ever).sort(bestOrder);
  return h(
    "section",
    { class: "card glass", key: "bests", "aria-label": "Personal bests" },
    h("div", { class: "card-h" }, h("h2", "Personal bests"), h("span", { class: "r num" }, `${year} and all time`)),
    keys.length
      ? h(
          "div",
          { class: "scroll", tabindex: 0, role: "group", "aria-label": "Personal bests" },
          h(
            "table",
            { class: "num yy-t" },
            h(
              "thead",
              h("tr", h("td", ""), h("th", { scope: "col" }, String(year)), h("th", { scope: "col" }, "All time")),
            ),
            h(
              "tbody",
              keys.map(e => {
                const m = mine[e.key],
                  [name, text] = bestWords(e);
                return h(
                  "tr",
                  { key: e.key },
                  h("th", { scope: "row" }, name),
                  h("td", m ? [h("b", bestWords(m)[1]), h("small", { class: "muted" }, ` ${D.short(m.day)}`)] : "–"),
                  h("td", h("b", text), h("small", { class: "muted" }, ` ${D.short(e.day)}, ${e.day.slice(0, 4)}`)),
                );
              }),
            ),
          ),
        )
      : h(
          "p",
          { class: "muted" },
          "Your best day, longest run and heaviest sets collect here, for each year and for all time.",
        ),
  );
}

/* Everything of this file that belongs on the Year page */
const yearMore = year => {
  const today = D.today();
  return [
    compareCard(year),
    h(
      "div",
      { class: "y-grid", key: "yy2" },
      bestsCard(Math.min(year, D.parts(today)[0])) /* next year has none yet */,
      year < D.parts(today)[0] &&
        Compare.logged(year, "01-01", "12-31", today) > 0 &&
        h(
          "section",
          { class: "card glass", key: "yours", "aria-label": `Your ${year}` },
          h("div", { class: "card-h" }, h("h2", `Your ${year}`)),
          h(
            "p",
            { class: "muted", style: "margin-bottom:12px;text-wrap:pretty" },
            "Look back at the whole year, and make a picture of it to share. You choose what goes on it.",
          ),
          h("button", { class: "btn", onclick: () => YourYear.open(year) }, icon("image"), `Open your ${year}`),
        ),
    ),
  ];
};

/* ---- the look back ---- */
const YourYear = (() => {
  const W = 1080,
    H = 1350;
  /* What a finished year held, as nodes to show inside any sheet or page. Never holds journal text. */
  function body(year) {
    const today = D.today(),
      n = Compare.logged(year, "01-01", "12-31", today);
    if (!n) return h("p", { class: "muted" }, `Nothing was logged in ${year}, so there is nothing to look back on.`);
    const kept = Compare.years(today).includes(year - 1),
      p = kept ? Compare.pair(year, year - 1, today) : null,
      full = p && p.enough && !p.cut && !p.late /* only then the change is about the same numbers as the ones shown */,
      ids = ["score", "workouts", "kg", "km", "focus", "habits", "water", "mood", "goals"],
      rows = ids
        .map(id => [id, Compare.whole(id, year, today).v])
        .filter(x => x[1])
        .map(([id, v]) => {
          const r = full && p.rows.find(x => x.id === id);
          return [
            Compare.label(id),
            Compare.words(id, v),
            r && r.change ? r.change.text + (r.change.share ? ` (${r.change.share})` : "") : "–",
          ];
        }),
      by = Compare.whole("score", year, today).by.map((v, i) => ({ v, i })),
      month = by.filter(x => x.v !== null).sort((a, b) => b.v - a.v || a.i - b.i),
      goals = Compare.finished(year),
      ever = Compare.bests(0, today),
      records = Object.values(Compare.bests(year, today))
        .filter(x => ever[x.key].day === x.day)
        .sort(bestOrder);
    return h(
      "div",
      { class: "rv" },
      h(
        "table",
        { class: "num" },
        h("caption", { class: "sr" }, `${year} in numbers`),
        h(
          "thead",
          h(
            "tr",
            h("td", ""),
            h("th", { scope: "col" }, String(year)),
            full && h("th", { scope: "col" }, `Against ${year - 1}`),
          ),
        ),
        h(
          "tbody",
          h("tr", h("th", { scope: "row" }, "Days logged"), h("td", h("b", String(n))), full && h("td", "")),
          rows.map(([label, v, d]) =>
            h("tr", { key: label }, h("th", { scope: "row" }, label), h("td", h("b", v)), full && h("td", d)),
          ),
        ),
      ),
      h(
        "div",
        { class: "stack", style: "gap:18px" },
        month.length > 1 &&
          h(
            "div",
            h("h3", "Best month"),
            h("p", `${D.MON[month[0].i]}, with an average day score of ${Math.round(month[0].v)}`),
          ),
        goals.length > 0 &&
          h(
            "div",
            h("h3", "Goals you finished"),
            h(
              "ul",
              goals.map(g => h("li", { key: g.id }, g.name)),
            ),
          ),
        records.length > 0 &&
          h(
            "div",
            h("h3", "All-time bests from this year"),
            h(
              "ul",
              records.slice(0, 6).map(x => h("li", { key: x.key }, bestWords(x).join(": "))),
            ),
            records.length > 6 && h("p", { class: "muted small" }, `And ${records.length - 6} more on the Year page.`),
          ),
      ),
    );
  }

  /* Draws the picture from what Compare.pictureOf gave, and from the day scores if the stars are on */
  function paint(g, year, has, face) {
    const back = g.createLinearGradient(0, 0, 0, H),
      ink = "#f5f9fa",
      soft = "rgba(236, 244, 247, .78)";
    back.addColorStop(0, "#070d1c");
    back.addColorStop(1, "#0b222b");
    g.fillStyle = back;
    g.fillRect(0, 0, W, H);
    /* Smaller letters first, then a cut with dots, so nothing runs off the picture */
    const put = (text, x, y, wide, size, weight, color) => {
      let s = size;
      const font = () => (g.font = `${weight} ${s}px ${face}`);
      font();
      while (g.measureText(text).width > wide && s > size * 0.6) {
        s -= 1;
        font();
      }
      let t = text;
      const all = Array.from(text); /* whole signs, so none is cut in two */
      while (all.length > 1 && g.measureText(t).width > wide) {
        all.pop();
        t = all.join("").trimEnd() + "…";
      }
      g.fillStyle = color;
      g.fillText(t, x, y);
    };
    g.textAlign = "left";
    put(`My ${year}`, 60, 124, 600, 84, 300, ink);
    if (has.name) {
      g.textAlign = "right";
      put(has.name, W - 60, 120, 340, 36, 400, soft);
    }
    let y = 190;
    if (has.stars) {
      g.save();
      g.translate(60, 190);
      /* without a year before there is nothing in the water, so the lights get its room */
      const water = beforeKnown(year).some(m => m.some(v => v !== null));
      paintYear(g, W - 120, 560, year, { unit: 1.7, line: water ? 0.64 : 0.88, head: 6, foot: 6, face, picture: true });
      g.restore();
      y = 790;
    }
    g.textAlign = "left";
    const nums = Compare.PARTS.map(p => has[p[0]]).filter(x => x && x.num),
      lists = [
        ["Goals I finished", has.names],
        ["Best lifts", has.lifts],
      ].filter(x => x[1]),
      floor = H - 60 - (lists.length ? 200 : 0),
      cols = nums.length > 9 ? 4 : nums.length > 4 || has.stars ? 3 : 2,
      rows = Math.ceil(nums.length / cols),
      cw = (W - 120) / cols,
      ch = Math.min(170, (floor - y) / Math.max(1, rows)),
      big = Math.min(56, (ch - 38) / 1.22),
      down = big * 0.22 + 24; /* below the tail of a g, then the small words */
    nums.forEach((x, i) => {
      const at = 60 + (i % cols) * cw,
        top = y + Math.floor(i / cols) * ch;
      put(x.num, at, top + big, cw - 24, big, 600, ink);
      put(x.under, at, top + big + down, cw - 24, 24, 400, soft);
    });
    const lw = (W - 120) / Math.max(1, lists.length);
    lists.forEach(([head, all], i) => {
      const at = 60 + i * lw,
        some = all.length > 4 ? all.slice(0, 3).concat(`and ${all.length - 3} more`) : all;
      put(head, at, floor + 48, lw - 30, 24, 400, soft);
      some.forEach((t, n) => put(t, at, floor + 86 + n * 34, lw - 30, 27, 500, ink));
    });
  }
  const spoken = has => {
    const l = Compare.PARTS.map(([id]) => has[id])
      .filter(x => x && x.num)
      .map(x => `${x.num} ${x.under}`);
    return [
      has.stars && "a light for every day",
      ...l,
      has.names && `goals: ${has.names.join(", ")}`,
      has.lifts && `best lifts: ${has.lifts.join(", ")}`,
      has.name,
    ]
      .filter(Boolean)
      .join("; ");
  };

  /* Opens it in a sheet of its own */
  function open(year) {
    const save = c =>
      c.toBlob(b => {
        if (!b) {
          toast("The browser could not make the picture. Close some tabs and try again.");
          return;
        }
        download(`my-${year}.png`, b);
        saved("Saved the picture to your downloads");
      }, "image/png");
    let canvas = null,
      drawn = "";
    const redraw = el => {
      if (el !== canvas) drawn = "";
      canvas = el;
      const has = Compare.pictureOf(year, D.today()),
        key = JSON.stringify(has) + Store.gen;
      const g = key === drawn ? null : el.getContext("2d");
      drawn = key;
      if (g) paint(g, year, has, fontFace());
    };
    return sheet(
      `Your ${year}`,
      () => {
        const today = D.today(),
          can = Compare.picture(year, today),
          on = Compare.chosen(year, today),
          parts = Compare.PARTS.filter(p => can[p[0]]);
        /* Something with nothing to show yet keeps the choice made for it */
        const flip = (id, yes) => {
          const was = (S().years[year] || {}).show || Compare.PARTS.filter(p => p[2]).map(p => p[0]);
          act(yes ? "Added to the picture" : "Left off the picture", t =>
            t.set("years", String(year), "show", yes ? was.concat(id) : was.filter(x => x !== id)),
          );
        };
        return [
          body(year),
          parts.length > 0 &&
            h(
              "section",
              { key: "pic", "aria-label": "A picture to share" },
              h("h3", "A picture to share"),
              h(
                "p",
                { class: "muted small", style: "text-wrap:pretty" },
                "Choose what goes on it. Text from your journal is never on it. The picture is made on this device and goes nowhere until you share it.",
              ),
              h(
                "div",
                { class: "yy-p" },
                h(
                  "div",
                  parts.map(([id, label]) =>
                    h(
                      "div",
                      { class: "row", key: id, style: "min-height:44px" },
                      h("span", { style: "flex:1" }, label),
                      toggle(label, on.includes(id), v => flip(id, v)),
                    ),
                  ),
                ),
                h("canvas", {
                  opaque: true,
                  width: W,
                  height: H,
                  role: "img",
                  "aria-label": `The picture of ${year}. On it: ${spoken(Compare.pictureOf(year, today)) || "only the title"}.`,
                  ref: redraw,
                  upd: redraw,
                }),
              ),
              h(
                "div",
                { class: "row", style: "justify-content:flex-end" },
                h("button", { class: "btn primary", onclick: () => save(canvas) }, icon("image"), "Save the picture"),
              ),
            ),
        ];
      },
      { wide: true },
    );
  }
  return { body, open, paint };
})();
