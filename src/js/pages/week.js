/* ==================================================================
   WEEK: seven columns, dragging between days, templates
   ================================================================== */
const onDay = k => {
  const r = D.rel(k);
  return ["Today", "Tomorrow", "Yesterday"].includes(r) ? r.toLowerCase() : r;
};
const datesText = (a, b) => {
  const [, m1, d1] = D.parts(a),
    [, m2, d2] = D.parts(b);
  return `${D.MON[m1 - 1]} ${d1} to ${m1 === m2 ? "" : D.MON[m2 - 1] + " "}${d2}${D.tail(b)}`;
};
const weekOff = m => D.diff(D.monday(D.today()), m) / 7;
const weekName = m => ({ 0: "This week", 1: "Next week", "-1": "Last week" })[weekOff(m)] || datesText(m, D.add(m, 6));
const focusBlk = id =>
  setTimeout(() => {
    const el = document.querySelector(`[data-b="${CSS.escape(id)}"]`);
    if (el) el.focus({ preventScroll: true });
  }, 0);

/* Moves a block to another day at the same hour */
function moveDay(id, to, keep) {
  const b = getBlock(id);
  if (!b || b.day === to) return;
  const x = act(`Moved ${b.title}`, t => putBlock(t, id, { day: to }));
  if (keep && D.monday(to) !== D.monday(b.day)) go("week", D.monday(to));
  if (keep) focusBlk(id);
  const c = blocksOn(to).find(y => y.id !== id && y.start < b.end && y.end > b.start);
  toast(`${b.title} moved to ${onDay(to)}${c ? `. It overlaps ${c.title}` : ""}`, { undo: x });
}
/* The page itself scrolls while a block is dragged near its edge, which matters on a phone */
const winScroll = {
  getBoundingClientRect: () => ({ left: 0, right: innerWidth, top: 0, bottom: innerHeight - (phone() ? 84 : 0) }),
  get scrollTop() {
    return scrollY;
  },
  set scrollTop(v) {
    scrollTo(0, v);
  },
};
function grabWeek(e, b) {
  if (e.target.closest(".tick")) return;
  let ghost = null;
  const place = v => {
    ghost.style.transform = `translate(${v.clientX + 12}px, ${v.clientY + 10}px)`;
    const at = document.elementFromPoint(v.clientX, v.clientY),
      col = at && at.closest("[data-day]"),
      to = col ? col.dataset.day : null;
    if (!ui.wdrag || ui.wdrag.to !== to) {
      ui.wdrag = { id: b.id, to };
      render();
    }
  };
  dragFrom(e, {
    scroll: winScroll,
    start: v => {
      ghost = VDOM.make(h("div", { id: "ghost" }, b.title));
      document.body.appendChild(ghost);
      place(v);
    },
    move: place,
    end: (v, ok) => {
      ghost.remove();
      const d = ui.wdrag;
      ui.wdrag = null;
      if (ok && d && d.to) moveDay(b.id, d.to);
      render();
    },
  });
}
function weekKeys(e, b) {
  const step = e.target === e.currentTarget && { ArrowLeft: -1, ArrowRight: 1 }[e.key];
  if (!step) {
    blockKeys(e, b);
    return;
  }
  e.preventDefault();
  const now = getBlock(b.id);
  if (now) moveDay(b.id, D.add(now.day, step), true);
}
function weekCol(k) {
  const b = blocksOn(k),
    n = scoreOn(k),
    today = k === D.today(),
    split = splitOn(k),
    dr = ui.wdrag,
    from = dr && getBlock(dr.id),
    over = from && dr.to === k && from.day !== k;
  return h(
    "section",
    { class: `glass wk${today ? " now" : ""}${over ? " over" : ""}`, key: k, "data-day": k, "aria-label": D.long(k) },
    h(
      "button",
      {
        class: "wk-h num",
        title: "Open this day",
        "aria-label": `Open ${D.long(k)}${n === null ? "" : `, day score ${n}`}`,
        onclick: () => go("today", k),
      },
      h("span", D.dd(k)),
      h("b", String(D.dayNum(k))),
      n !== null && h("i", { title: "Day score" }, String(n)),
    ),
    split &&
      h(
        "button",
        { class: "wk-w" + (wrapped(k) ? " done" : ""), title: "Open this workout", onclick: () => go("workout", k) },
        icon(wrapped(k) ? "check" : DAY_ICON[dayType(split).type]),
        h("span", { class: "clip" }, workName(k)),
      ),
    h(
      "div",
      { class: "wk-l" },
      b.map(x =>
        h(
          "div",
          {
            class: `wk-b${x.done ? " done" : ""}${dr && dr.id === x.id ? " off" : ""}`,
            key: x.id,
            "data-b": x.id,
            tabindex: 0,
            role: "group",
            "aria-label": `${x.title}, ${D.span(x.start, x.end)}${x.done ? ", done" : ""}`,
            "aria-describedby": "wk-help",
            onpointerdown: e => grabWeek(e, x),
            onkeydown: e => weekKeys(e, x),
            onclick: e => {
              if (!e.target.closest(".tick")) editBlock(x.id);
            },
          },
          tick(x.done, x.title, () => tickBlock(x.id)),
          h(
            "div",
            h("b", x.title),
            h("small", { class: "num" }, D.time(x.start), x.rid && S().repeats[x.rid] && icon("repeat")),
          ),
        ),
      ),
      over && h("div", { class: "wk-drop", key: "drop" }, "Drop here"),
      !b.length && !over && h("p", { class: "wk-0", key: "none" }, k < D.today() ? "Nothing planned" : "Free"),
    ),
    h(
      "button",
      {
        class: "wk-add",
        "aria-label": `Add a block on ${D.long(k)}`,
        title: "Add a block",
        onclick: () => newBlock(k),
      },
      icon("plus"),
    ),
  );
}

/* ---- templates: a week of blocks to use again. Repeating blocks are left out, they come back by themselves. ---- */
const weekOwn = m => {
  const all = D.week(m).flatMap(blocksOn),
    /* a block that was moved on counts where it went, unless that is in another week or in Later */
    went = b =>
      b.sent && all.some(x => x.day > b.day && !x.rid && x.title === b.title && x.end - x.start === b.end - b.start);
  return all.filter(b => !(b.rid && S().repeats[b.rid]) && !went(b));
};
function useTemplate(tp, m) {
  const today = D.today(),
    now = Clock.min(),
    days = D.week(m),
    add = [];
  let skip = 0;
  for (const x of tp.blocks) {
    const k = days[x.dow - 1];
    if (
      k < today ||
      (k === today && x.start < now) ||
      blocksOn(k).some(b => b.title === x.title && b.start === x.start)
    )
      skip++;
    else add.push({ title: x.title, day: k, start: x.start, end: x.end });
  }
  if (!add.length) {
    toast("Nothing to add. Those blocks are already there, or their time has passed.");
    return false;
  }
  toast(
    `Added ${plural(add.length, "block")} from ${tp.name}${skip ? `. Left out ${skip} already there or already past` : ""}`,
    { undo: act(`Used ${tp.name}`, t => putParsed(t, add)) },
  );
  return true;
}
function saveTemplate(name, m) {
  const id = uid();
  return act(`Saved ${name}`, t =>
    t.set("templates", id, {
      id,
      name,
      at: Clock.ms(),
      blocks: weekOwn(m).map(b => ({ dow: D.dow(b.day), title: b.title, start: b.start, end: b.end })),
    }),
  );
}
function templateSheet(m) {
  let saved = 0;
  sheet("Week templates", me => {
    const list = Object.values(S().templates).sort((a, b) => b.at - a.at),
      mine = weekOwn(m),
      past = D.add(m, 6) < D.today(),
      where = weekOff(m) === 0 ? "this week" : weekOff(m) === 1 ? "next week" : "that week";
    const save = e => {
      e.preventDefault();
      const i = e.currentTarget.elements.tname,
        again = performance.now() - saved < 700;
      saved = performance.now();
      if (again && !i.value.trim()) return;
      const name = i.value.trim().slice(0, 80) || "Normal week",
        x = saveTemplate(name, m);
      i.value = "";
      toast(`Saved ${name}`, { undo: x });
    };
    return h(
      "div",
      { class: "stack", style: "gap:18px" },
      list.length
        ? h(
            "ul",
            { class: "stack" },
            list.map(tp =>
              h(
                "li",
                { class: "tile tpl", key: tp.id },
                h(
                  "div",
                  { style: "flex:1;min-width:0" },
                  h("b", { class: "clip" }, tp.name),
                  h(
                    "p",
                    { class: "muted small num" },
                    `${plural(tp.blocks.length, "block")} on ${listText([...new Set(tp.blocks.map(b => b.dow))].sort().map(d => D.DAY[d - 1].slice(0, 3)))}`,
                  ),
                ),
                !past &&
                  h(
                    "button",
                    {
                      class: "btn sm",
                      onclick: () => {
                        if (useTemplate(tp, m)) me.close();
                      },
                    },
                    `Use for ${where}`,
                  ),
                ib(
                  "trash",
                  `Delete ${tp.name}`,
                  () => remove(`Deleted ${tp.name}`, t => t.del("templates", tp.id)),
                  "danger",
                ),
              ),
            ),
          )
        : h("p", { class: "muted" }, "Save a week you liked, then use it again in two clicks."),
      list.length > 0 &&
        past &&
        h("p", { class: "muted small" }, "This week is over. Go to this week or a later one to use a template."),
      mine.length
        ? h(
            "form",
            { class: "stack", onsubmit: save },
            h(
              "label",
              { class: "lab" },
              `Save the ${plural(mine.length, "block")} of ${datesText(m, D.add(m, 6))} as`,
              h("input", {
                class: "field",
                name: "tname",
                maxlength: 80,
                placeholder: "Normal week",
                autocomplete: "off",
                "data-focus": !list.length || null,
              }),
            ),
            h(
              "div",
              { class: "row" },
              h(
                "p",
                { class: "muted small", style: "flex:1;text-wrap:pretty" },
                "Repeating blocks are left out because they come back by themselves.",
              ),
              h("button", { class: "btn primary" }, "Save template"),
            ),
          )
        : h("p", { class: "muted small" }, "There are no single blocks in this week to save."),
    );
  });
}
