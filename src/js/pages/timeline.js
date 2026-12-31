/* ==================================================================
   TIMELINE: the full day, dragging, Later, Running late, the editor
   ================================================================== */
const HOUR = 72,
  PX = HOUR / 60;
/* Drag with a mouse or pen, or press and hold on a touch screen. Until the hold, touch scrolls as usual. */
function dragFrom(e, o) {
  if (e.button) return;
  const id = e.pointerId,
    x0 = e.clientX,
    y0 = e.clientY,
    touch = e.pointerType === "touch" && !o.now,
    box = o.scroll;
  let on = false,
    last = e,
    raf = 0;
  const begin = () => {
    on = true;
    document.body.classList.add("dragging");
    if (touch && navigator.vibrate) navigator.vibrate(12);
    o.start(last);
    roll();
  };
  const roll = () => {
    if (!on) return;
    if (box) {
      const r = box.getBoundingClientRect(),
        y = last.clientY,
        d =
          last.clientX < r.left || last.clientX > r.right
            ? 0
            : y < r.top + 44
              ? y - r.top - 44
              : y > r.bottom - 44
                ? y - r.bottom + 44
                : 0;
      if (d) {
        box.scrollTop += clamp(d, -44, 44) * 0.28;
        o.move(last);
      }
    }
    raf = requestAnimationFrame(roll);
  };
  const hold = touch ? setTimeout(begin, 300) : 0;
  const mv = v => {
    if (v.pointerId !== id) return;
    last = v;
    if (!on) {
      if (Math.hypot(v.clientX - x0, v.clientY - y0) < (touch ? 9 : 4)) return;
      if (touch) return stop(false);
      begin();
    }
    o.move(v);
  };
  const up = v => {
      if (v.pointerId === id) stop(v.type === "pointerup");
    },
    tm = v => {
      if (on) v.preventDefault();
    },
    esc = v => {
      if (v.key === "Escape" && on) {
        v.preventDefault();
        v.stopPropagation();
        stop(false, true);
      }
    };
  const stop = (ok, held) => {
    clearTimeout(hold);
    cancelAnimationFrame(raf);
    removeEventListener("pointermove", mv);
    removeEventListener("pointerup", up);
    removeEventListener("pointercancel", up);
    removeEventListener("touchmove", tm);
    removeEventListener("keydown", esc, true);
    if (!on) return;
    on = false;
    document.body.classList.remove("dragging");
    const eat = v => {
      v.stopPropagation();
      v.preventDefault();
    };
    addEventListener("click", eat, { capture: true, once: true });
    const over = () => setTimeout(() => removeEventListener("click", eat, true), 60);
    if (held) addEventListener("pointerup", over, { capture: true, once: true });
    else over();
    o.end(last, ok);
  };
  addEventListener("pointermove", mv);
  addEventListener("pointerup", up);
  addEventListener("pointercancel", up);
  addEventListener("touchmove", tm, { passive: false });
  addEventListener("keydown", esc, true);
}
/* Overlapping blocks share the width: each takes the first free column of its cluster */
function lanes(list) {
  const out = new Map();
  let group = [],
    end = -1;
  const flush = () => {
    const cols = Math.max(0, ...group.map(g => g.col)) + 1;
    for (const g of group) out.set(g.b.id, { col: g.col, cols });
    group = [];
  };
  for (const b of list.slice().sort((a, c) => a.start - c.start || c.end - a.end)) {
    if (b.start >= end) {
      flush();
      end = -1;
    }
    const busy = new Set(group.filter(g => g.b.end > b.start).map(g => g.col));
    let col = 0;
    while (busy.has(col)) col++;
    group.push({ b, col });
    end = Math.max(end, b.end);
  }
  flush();
  return out;
}
const openPlan = k => {
  ui.plan = true;
  ui.day = k;
  draw();
  scrollTo(0, 0);
  const t = document.querySelector("#main h1");
  if (t) t.focus({ preventScroll: true });
};
const closePlan = () => {
  ui.plan = false;
  draw();
};
const firstFree = (k, len) => {
  const today = k === D.today(),
    b = blocksOn(k);
  let s = up15(today ? Clock.min() : S().settings.wake);
  while (s + len <= 1440 && b.some(x => x.start < s + len && x.end > s)) s += 15;
  return s + len <= 1440 ? s : null;
};
const moveTo = (id, start, end) => {
  const b = getBlock(id);
  if (!b || (b.start === start && b.end === end)) return;
  act(`Moved ${b.title}`, t => putBlock(t, id, { start, end }));
  say(`${b.title}, ${D.span(start, end)}`);
};
const scheduleLater = (id, k, start) => {
  const l = S().later[id];
  if (!l) return;
  const end = Math.min(1440, start + l.len);
  const x = act(`Scheduled ${l.title}`, t => {
    t.del("later", id);
    addBlock(t, { title: l.title, day: k, start, end });
  });
  toast(`${l.title}, ${D.span(start, end)}`, { undo: x });
};
function runLate(k, by) {
  const b = blocksOn(k).filter(x => !x.done && !x.sent);
  if (!b.length) {
    toast("Nothing left to push");
    return;
  }
  let stuck = 0;
  const x = act(`Pushed ${plural(b.length, "block")} by ${by} min`, t => {
    for (const v of b) {
      const m = Math.min(by, 1440 - v.end);
      if (m < by) stuck++;
      if (m > 0) putBlock(t, v.id, { start: v.start + m, end: v.end + m });
    }
  });
  if (x)
    toast(`Pushed ${plural(b.length, "block")} by ${by} min${stuck ? `. ${stuck} stopped at midnight` : ""}`, {
      undo: x,
    });
  else toast("Everything left already ends at midnight");
}
const lateButton = k =>
  h(
    "button",
    {
      class: "btn sm",
      "aria-haspopup": "menu",
      "aria-expanded": "false",
      onclick: e =>
        menu(
          e.currentTarget,
          [15, 30, 60].map(m => ({ label: `${m} minutes`, icon: "late", run: () => runLate(k, m) })),
          "Push everything unfinished by",
        ),
    },
    icon("late"),
    "Running late",
  );

let scroller = null,
  laterText = ""; /* typed under Later and not added yet, kept while the timeline is closed */
const laneMin = y => {
  const r = scroller.querySelector(".tl-lane").getBoundingClientRect();
  return (y - r.top) / PX;
};
function grabBlock(e, b, size) {
  if (!size && e.target.closest("button:not(.t)")) return;
  if (size) e.stopPropagation();
  const len = b.end - b.start;
  let off = 0;
  dragFrom(e, {
    scroll: scroller,
    now: size,
    start: () => {
      off = laneMin(e.clientY) - (size ? b.end : b.start);
      ui.drag = { id: b.id, start: b.start, end: b.end };
      render();
    },
    move: v => {
      const m = near15(laneMin(v.clientY) - off);
      ui.drag = size
        ? { id: b.id, start: b.start, end: clamp(m, b.start + 15, 1440) }
        : { id: b.id, start: clamp(m, 0, 1440 - len), end: clamp(m, 0, 1440 - len) + len };
      render();
    },
    end: (v, ok) => {
      const d = ui.drag;
      ui.drag = null;
      if (ok && d) moveTo(b.id, d.start, d.end);
      render();
    },
  });
}
function grabLater(e, l, k) {
  if (e.target.closest("button")) return;
  let ghost = null;
  const place = v => {
    ghost.style.transform = `translate(${v.clientX + 12}px, ${v.clientY + 10}px)`;
    const r = scroller.getBoundingClientRect(),
      over = v.clientX > r.left && v.clientX < r.right && v.clientY > r.top && v.clientY < r.bottom,
      st = clamp(near15(laneMin(v.clientY)), 0, 1440 - l.len);
    ui.drag = over ? { id: "later", title: l.title, start: st, end: st + l.len } : null;
    ghost.hidden = over;
    render();
  };
  dragFrom(e, {
    scroll: scroller,
    start: v => {
      ghost = VDOM.make(h("div", { id: "ghost" }, l.title));
      document.body.appendChild(ghost);
      place(v);
    },
    move: place,
    end: (v, ok) => {
      ghost.remove();
      const d = ui.drag;
      ui.drag = null;
      if (ok && d) scheduleLater(l.id, k, d.start);
      render();
    },
  });
}
function blockKeys(e, b) {
  if (e.target !== e.currentTarget || !(b = getBlock(b.id))) return;
  const len = b.end - b.start,
    up = e.key === "ArrowUp" ? -15 : e.key === "ArrowDown" ? 15 : 0;
  if (up) {
    if (e.shiftKey) moveTo(b.id, b.start, clamp(b.end + up, b.start + 15, 1440));
    else {
      const s = clamp(b.start + up, 0, 1440 - len);
      moveTo(b.id, s, s + len);
    }
  } else if (e.key === "Enter") editBlock(b.id);
  else if (e.key === " ") tickBlock(b.id);
  else if (e.key === "Delete" || e.key === "Backspace") remove(`Deleted ${b.title}`, t => dropBlock(t, b.id));
  else return;
  e.preventDefault();
  e.stopPropagation();
}
function planPage(k) {
  const today = k === D.today(),
    now = Clock.min(),
    dr = ui.drag,
    list = blocksOn(k).map(b => (dr && dr.id === b.id ? { ...b, ...dr } : b)),
    ghost = dr && dr.id === "later" ? { ...dr, done: false } : null,
    all = ghost ? list.concat(ghost) : list,
    pos = lanes(all),
    [d, n] = doneOf(k),
    later = Object.values(S().later).sort(byOrder),
    shut = h("button", { class: "btn sm primary shut", key: "shut", onclick: closePlan }, "Close");
  const first = list.length ? list[0].start : S().settings.wake,
    at = (Math.min(today ? now : first, Math.max(first, today ? now - 120 : 0)) - 60) * PX;
  return h(
    "div",
    {
      class: "plan",
      key: "plan",
      onkeydown: e => {
        if (e.key === "Escape" && !ui.drag) {
          e.preventDefault();
          closePlan();
        }
      },
    },
    h(
      "div",
      { class: "head" },
      h(
        "div",
        h("div", { class: "over num" }, D.long(k)),
        h(
          "h1",
          { class: "title", tabindex: -1 },
          D.rel(k) === D.long(k) || Math.abs(D.diff(D.today(), k)) > 6 ? D.short(k) : D.rel(k),
        ),
      ),
      h("span", { class: "aside num" }, n ? `${d} of ${n} done` : ""),
      phone() && shut,
      h(
        "div",
        { class: "right" },
        ib(
          "left",
          "Previous day",
          () => {
            ui.day = D.add(k, -1);
            draw();
          },
          "solid",
        ),
        ib(
          "right",
          "Next day",
          () => {
            ui.day = D.add(k, 1);
            draw();
          },
          "solid",
        ),
        lateButton(k),
        h("button", { class: "btn sm", onclick: () => newBlock(k) }, icon("plus"), "New block"),
        !phone() && shut,
      ),
    ),
    h(
      "div",
      { class: "plan-grid" },
      h(
        "section",
        { class: "glass tl", "aria-label": "Timeline" },
        h(
          "p",
          { class: "sr", id: "blk-help" },
          "Arrow keys move a block by 15 minutes. Shift and arrow keys change its length. Space ticks it, Enter edits it, Delete removes it.",
        ),
        h(
          "div",
          {
            class: "tl-scroll",
            key: k,
            ref: el => {
              scroller = el;
              el.scrollTop = at;
            },
          },
          h(
            "div",
            { class: "tl-grid", style: { "background-size": "calc(100% - 62px) 100%" } },
            Array.from({ length: 25 }, (_, i) =>
              h(
                "span",
                { class: "hr", key: "h" + i, style: { top: i * HOUR + "px" } },
                D.h24() ? `${String(i).padStart(2, "0")}:00` : `${i % 12 || 12} ${i % 24 < 12 ? "AM" : "PM"}`,
              ),
            ),
            h(
              "div",
              {
                class: "tl-lane",
                key: "lane",
                onclick: e => {
                  if (e.target === e.currentTarget)
                    newBlock(k, clamp(Math.floor(laneMin(e.clientY) / 15) * 15, 0, 1410));
                },
              },
              all.map(b => {
                const p = pos.get(b.id),
                  short = b.end - b.start < 40,
                  me = dr && dr.id === b.id;
                return h(
                  "div",
                  {
                    key: b.id,
                    class: `blk${b.done ? " done" : ""}${short ? " short" : ""}${me ? " drag" : ""}${today && !b.done && b.start <= now && b.end > now ? " live" : ""}`,
                    tabindex: 0,
                    role: "group",
                    "aria-label": `${b.title}, ${D.span(b.start, b.end)}${b.done ? ", done" : ""}`,
                    "aria-describedby": "blk-help",
                    style: {
                      top: b.start * PX + "px",
                      height: Math.max(18, (b.end - b.start) * PX - 2) + "px",
                      left: (p.col / p.cols) * 100 + "%",
                      width: `calc(${100 / p.cols}% - 4px)`,
                    },
                    onpointerdown: b.id === "later" ? null : e => grabBlock(e, b),
                    onkeydown: e => blockKeys(e, b),
                    onclick: e => {
                      if (b.id !== "later" && !e.target.closest("button")) editBlock(b.id);
                    },
                  },
                  tick(b.done, b.title, () => tickBlock(b.id)),
                  h(
                    "button",
                    { type: "button", class: "t clip", tabindex: -1, onclick: () => editBlock(b.id) },
                    b.title,
                    h(
                      "small",
                      D.span(b.start, b.end) +
                        (b.rid && S().repeats[b.rid] ? `, ${repeatText(S().repeats[b.rid])}` : ""),
                    ),
                  ),
                  h("span", { class: "grip", onpointerdown: e => grabBlock(e, b, true) }),
                );
              }),
            ),
            today && h("div", { class: "tl-now", key: "now", style: { top: now * PX + "px" } }, h("b", D.time(now))),
          ),
        ),
      ),
      h(
        "aside",
        { class: "stack", style: "gap:14px;min-height:0" },
        h("div", { class: "stack" }, sayBar(k)),
        h(
          "section",
          { class: "card glass later", "aria-label": "Later", style: "overflow:auto;min-height:0" },
          h("div", { class: "card-h" }, h("h2", "Later"), h("span", { class: "r num" }, later.length || "")),
          later.length
            ? h(
                "ul",
                later.map(l =>
                  h(
                    "li",
                    { key: l.id, class: "tile", onpointerdown: e => grabLater(e, l, k) },
                    h("span", { class: "clip", style: "flex:1;font-weight:500", title: l.title }, l.title),
                    h("span", { class: "small muted num" }, D.len(l.len)),
                    ib(
                      "clock",
                      `Put ${l.title} in the first free slot`,
                      () => {
                        const s = firstFree(k, l.len);
                        if (s === null) toast("There is no free slot left on this day");
                        else scheduleLater(l.id, k, s);
                      },
                      "sm",
                    ),
                    ib(
                      "x",
                      `Delete ${l.title}`,
                      () => remove(`Deleted ${l.title}`, t => t.del("later", l.id)),
                      "sm danger",
                    ),
                  ),
                ),
              )
            : null,
          h(
            "form",
            {
              class: "row",
              style: later.length ? "margin-top:12px" : "",
              onsubmit: e => {
                e.preventDefault();
                const i = e.currentTarget.elements.what,
                  v = i.value.trim();
                if (!v) return;
                laterText = "";
                const id = uid();
                act(`Added ${v}`, t =>
                  t.set("later", id, { id, title: cap(v), len: Parser.lengthOf(v), order: Date.now() }),
                );
                i.value = "";
              },
            },
            h("input", {
              class: "field",
              name: "what",
              "aria-label": "Something for later",
              placeholder: "Something for later",
              autocomplete: "off",
              maxlength: 200,
              value: laterText,
              oninput: e => {
                laterText = e.currentTarget.value;
              },
            }),
            ib("plus", "Add to Later", null, "solid", { type: "submit" }),
          ),
          h(
            "p",
            { class: "small muted", style: "margin-top:10px" },
            later.length
              ? "Drag one onto the timeline, or press its clock."
              : "Tasks without a time wait here. Drag one onto the timeline when you know when.",
          ),
        ),
      ),
    ),
  );
}

/* ---- the block editor ---- */
const newBlock = (k = ui.day, start) => {
  const s = start === undefined ? (firstFree(k, 30) ?? 1410) : start;
  blockSheet({ title: "", day: k, start: s, end: Math.min(1440, s + 30) }, null);
};
const editBlock = id => {
  const b = getBlock(id);
  if (b) blockSheet(b, id);
};
function blockSheet(b, id) {
  const r = b.rid && S().repeats[b.rid],
    f = {
      title: b.title,
      day: b.day,
      start: b.start,
      end: b.end,
      type: r ? r.type : "none",
      days: r && r.days ? r.days.slice() : [D.dow(b.day)],
    };
  let scope = "one",
    err = "";
  const all = () => r && scope === "all",
    hint = () => f.type !== "none" || all();
  const save = e => {
    e.preventDefault();
    const name = f.title.trim();
    err = !name
      ? "Give the block a name."
      : f.end <= f.start
        ? "The end has to be after the start."
        : f.type === "days" && !f.days.length
          ? "Pick at least one day."
          : "";
    if (err) {
      s.draw();
      return;
    }
    const x = {
      title: name,
      day: f.day,
      start: f.start,
      end: f.end,
      ...(f.type !== "none" ? { repeat: f.type === "days" ? { type: "days", days: f.days } : { type: f.type } } : {}),
    };
    act(id ? `Changed ${name}` : `Added ${name}`, t => {
      if (!id) addBlock(t, x);
      else if (r && scope === "one") putBlock(t, id, { title: name, day: f.day, start: f.start, end: f.end });
      else if (r) changeSeries(t, getBlock(id) || b, x);
      else if (x.repeat) startSeries(t, getBlock(id) || b, x);
      else putBlock(t, id, { title: name, day: f.day, start: f.start, end: f.end });
    });
    s.close();
    if (!id) toast(`Added ${name}, ${chipWhen(x)}`, { undo: Store.last() });
  };
  const s = sheet(id ? "Edit block" : "New block", me =>
    h(
      "form",
      { class: "stack", style: "gap:14px", onsubmit: save },
      h(
        "label",
        { class: "lab" },
        "Name",
        h("input", {
          class: "field",
          value: f.title,
          maxlength: 200,
          autocomplete: "off",
          "data-focus": true,
          oninput: e => {
            f.title = e.currentTarget.value;
          },
        }),
      ),
      r &&
        seg(
          "What to change",
          scope,
          [
            ["one", "Just this day"],
            ["all", "This and later days"],
          ],
          v => {
            scope = v;
            me.draw();
          },
        ),
      h(
        "div",
        { class: "grid3 b-when" },
        h(
          "label",
          { class: "lab" },
          all() ? "From" : "Day",
          h("input", {
            class: "field",
            type: "date",
            required: true,
            value: f.day,
            onchange: e => {
              if (D.valid(e.currentTarget.value)) f.day = e.currentTarget.value;
            },
          }),
        ),
        h(
          "label",
          { class: "lab" },
          "Start",
          h("input", {
            class: "field",
            type: "time",
            required: true,
            value: D.hhmm(f.start),
            onchange: e => {
              const v = D.fromHHMM(e.currentTarget.value);
              if (v === null) return;
              const len = f.end - f.start;
              f.start = v;
              f.end = Math.min(1440, v + Math.max(5, len));
              me.draw();
            },
          }),
        ),
        h(
          "label",
          { class: "lab" },
          "End",
          h("input", {
            class: "field",
            type: "time",
            required: true,
            value: D.hhmm(f.end),
            onchange: e => {
              const v = D.fromHHMM(e.currentTarget.value);
              if (v !== null) f.end = v === 0 ? 1440 : v;
            },
          }),
        ),
      ),
      (!r || scope === "all") &&
        h(
          "div",
          { class: "lab" },
          "Repeats",
          choice(
            "Repeats",
            f.type,
            [
              { v: "none", label: r ? "Does not repeat any more" : "Does not repeat" },
              { v: "daily", label: "Every day" },
              { v: "weekdays", label: "Every weekday" },
              { v: "days", label: "On chosen days" },
            ],
            v => {
              f.type = v;
              me.draw();
            },
          ),
        ),
      (!r || scope === "all") &&
        f.type === "days" &&
        days7(f.days, d => {
          f.days = f.days.includes(d) ? f.days.filter(x => x !== d) : f.days.concat(d).sort();
          me.draw();
        }),
      err && h("p", { class: "err", role: "alert" }, err),
      h(
        "div",
        { class: "row wrap" },
        id &&
          h(
            "button",
            {
              type: "button",
              class: "btn danger",
              onclick: () => {
                me.close();
                remove(`Deleted ${b.title}`, t => (all() ? dropSeries(t, getBlock(id) || b) : dropBlock(t, id)));
              },
            },
            icon("trash"),
            all() ? "Delete these days" : "Delete",
          ),
        id &&
          !r &&
          h(
            "button",
            {
              type: "button",
              class: "btn quiet",
              onclick: () => {
                me.close();
                const n = uid(),
                  x = act(`Moved ${b.title} to Later`, t => {
                    dropBlock(t, id);
                    t.set("later", n, { id: n, title: b.title, len: b.end - b.start, order: Date.now() });
                  });
                toast(`${b.title} is in Later`, { undo: x });
              },
            },
            "Move to Later",
          ),
        h("span", { class: "sp" }),
        id &&
          !b.done &&
          b.day === D.today() &&
          !Focus.cur() &&
          h(
            "button",
            {
              type: "button",
              class: "btn",
              onclick: () => {
                me.close();
                Focus.start(clamp(b.end - b.start, 5, 180), { label: b.title, bid: id });
                toast(`Focusing on ${b.title}`);
              },
            },
            icon("focus"),
            "Focus",
          ),
        h("button", { type: "submit", class: "btn primary" }, id ? "Save" : "Add block"),
      ),
    ),
  );
}

Pages.today = {
  view() {
    if (ui.plan) return planPage(ui.day);
    const k = ui.day,
      today = k === D.today();
    const top = h(
      "header",
      { class: "t-top", key: "top" },
      h(
        "div",
        { class: "t-date over num" },
        today
          ? D.long(k)
          : [
              k < D.today() ? "Looking back" : "Coming up",
              h(
                "button",
                {
                  class: "btn sm",
                  onclick: () => {
                    ui.strip = null;
                    go("today");
                  },
                },
                "Back to today",
              ),
            ],
      ),
      h("h1", { class: "title", tabindex: -1 }, today ? greeting() : D.long(k)),
      sayBar(
        k,
        today ? {} : { label: k < D.today() ? "Add what you did that day" : `Plan ${D.rel(k)} in one sentence` },
      ),
      today && !draft && (bringOver() || ritual()),
    );
    const sky = h("div", { class: "t-sky", key: "sky" }),
      strip = h("div", { key: "strip" }, dayStrip());
    if (phone())
      return [
        top,
        sky,
        leadCard(k),
        dials(k),
        h("div", { class: "t-deck", key: "cards" }, workoutCard(k), waterCard(k), habitsCard(k)),
        strip,
      ];
    return [
      h("div", { class: "t-head", key: "head" }, top, dials(k)),
      sky,
      h("div", { class: "t-deck", key: "cards" }, leadCard(k), workoutCard(k), waterCard(k), habitsCard(k)),
      strip,
    ];
  },
  enter(was) {
    if (was !== "today") draft = laterText = "";
    ui.plan = false;
  },
};
Tickers.add(() => Focus.beat());
