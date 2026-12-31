/* ==================================================================
   TODAY: greeting, sentence input, what is now and next, cards, day strip
   ================================================================== */
const greeting = () => {
  const m = Clock.min(),
    n = S().profile.name;
  return `Good ${m >= 240 && m < 720 ? "morning" : m >= 720 && m < 1020 ? "afternoon" : "evening"}${n ? ", " + n : ""}`;
};
const doneOf = k => {
  const b = blocksOn(k);
  return [b.filter(x => x.done).length, b.length];
};

const allOf = n => (n === 2 ? "Both" : `All ${n}`);

function tickBlock(id, on) {
  const b = getBlock(id);
  if (!b) return;
  if (on === undefined) on = !b.done;
  act(on ? `${b.title} done` : `${b.title} not done`, t =>
    putBlock(t, id, { done: on, doneAt: on ? Clock.ms() : undefined }),
  );
  say(on ? `${b.title}, done` : `${b.title}, not done`);
  const [d, n] = doneOf(b.day);
  if (on && b.day === D.today() && d === n && !dayRec(b.day).party) {
    act("Every block done", t => t.set("days", b.day, "party", true), { undo: false });
    toast(n === 1 ? "That was the whole plan. Done." : `${allOf(n)} blocks done`, { cls: "pb" });
    confetti();
  }
}
function confetti() {
  if (calm()) return;
  const c = document.createElement("canvas"),
    g = c.getContext("2d"),
    W = innerWidth,
    H = innerHeight,
    r = Math.min(2, devicePixelRatio || 1),
    t0 = performance.now(),
    hue = ["#5ef2c0", "#d9fff2", "#ffffff", "#9b8cff", "#38d57e"];
  c.id = "confetti";
  c.width = W * r;
  c.height = H * r;
  g.scale(r, r);
  document.body.appendChild(c);
  const P = Array.from({ length: 130 }, () => {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.5,
      v = 480 + Math.random() * 620;
    return {
      x: W * 0.5 + (Math.random() - 0.5) * 160,
      y: H * 0.72,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      s: 4 + Math.random() * 5,
      a: Math.random() * 6,
      w: (Math.random() - 0.5) * 11,
      c: hue[(Math.random() * 5) | 0],
    };
  });
  let last = t0;
  (function f(t) {
    const dt = Math.min(0.04, (t - last) / 1000),
      age = (t - t0) / 2600;
    last = t;
    g.clearRect(0, 0, W, H);
    for (const p of P) {
      p.vy += 980 * dt;
      p.vx *= 1 - 1.1 * dt;
      p.vy *= 1 - 0.5 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.a += p.w * dt;
      g.save();
      g.translate(p.x, p.y);
      g.rotate(p.a);
      g.globalAlpha = clamp(2.2 - 2.2 * age, 0, 1);
      g.fillStyle = p.c;
      g.fillRect(-p.s / 2, -p.s / 4, p.s, (p.s / 2) * Math.abs(Math.cos(p.a * 1.3)) + 1);
      g.restore();
    }
    if (age < 1) requestAnimationFrame(f);
    else c.remove();
  })(t0);
}

/* ---- sentence input ---- */
let sayEl = null,
  draft = "";
const chipWhen = it => {
  if (it.repeat && !it.later) return `${repeatText(it.repeat)}, ${D.span(it.start, it.end)}`;
  const day = it.day === D.today() ? "" : D.rel(it.day).replace(/^(Tomorrow|Yesterday)$/, x => x.toLowerCase()) + " ";
  return it.later ? "later" : `${day}${D.span(it.start, it.end)}`;
};
const repeatText = r =>
  r.type === "daily"
    ? "every day"
    : r.type === "weekdays"
      ? "every weekday"
      : "every " + listText(r.days.map(d => D.DAY[d - 1].slice(0, 3)));
const parsedChips = items =>
  h(
    "div",
    { class: "chips", "aria-live": "polite", "aria-label": "Will be added" },
    items.map((it, i) =>
      h(
        "span",
        { class: "chip num", key: "c" + i },
        icon(it.repeat ? "repeat" : it.later ? "tray" : "clock"),
        h("b", { class: "clip" }, it.title),
        h("span", chipWhen(it)),
        it.flags.length > 0 && h("span", { class: "flag" }, Parser.note(it)),
      ),
    ),
  );
function sayBar(day, o = {}) {
  const items = draft.trim() ? Parser.parse(draft, parseCtx(day)) : [];
  const add = e => {
    e.preventDefault();
    const now = draft.trim() ? Parser.parse(draft, parseCtx(day)) : [];
    if (!now.length) {
      sayEl.focus();
      return;
    }
    const x = addParsed(now),
      off = now.filter(i => !i.later && i.day !== day);
    draft = "";
    sayEl.value = "";
    toast(
      now.length === 1
        ? `Added ${now[0].title}, ${chipWhen(now[0])}`
        : `Added ${plural(now.length, "item")}${off.length ? `, ${off.length} on another day` : ""}`,
      { undo: x },
    );
  };
  return [
    h(
      "form",
      { class: "say glass", key: "say", onsubmit: add },
      h("input", {
        class: "field",
        "aria-label": o.label || "Type your day in one sentence",
        placeholder: o.label || "Write your day: run at 7, report 9 to 12, call Dad",
        autocomplete: "off",
        enterkeyhint: "done",
        maxlength: 600,
        value: draft,
        ref: el => {
          sayEl = el;
        },
        oninput: e => {
          draft = e.currentTarget.value;
          render();
        },
      }),
      h("button", { class: "btn primary", type: "submit" }, "Add"),
    ),
    items.length > 0 && parsedChips(items),
  ];
}

/* ---- yesterday's leftovers, offered once ---- */
const leftovers = k =>
  blocksOn(k).filter(
    b => !b.done && !b.sent && !(b.rid && S().repeats[b.rid] && repeatHits(S().repeats[b.rid], D.add(k, 1))),
  );
/* Where blocks would land on another day: at the same hour if that is free and still ahead, else in the next gap before bed, else in the first gap, else in Later */
function landing(blocks, to) {
  const ctx = parseCtx(to),
    taken = blocksOn(to).map(b => [b.start, b.end]),
    free = (a, b) => !taken.some(x => x[0] < b && x[1] > a),
    low = to === ctx.today ? ctx.now : 0,
    gap = (from, len, end) => {
      let s = up15(from);
      while (s + len <= end && !free(s, s + len)) s += 15;
      return s + len <= end ? s : null;
    };
  return blocks.map(b => {
    const len = b.end - b.start;
    let s = b.start;
    if (s < low || !free(s, s + len))
      s = gap(Math.max(low, s), len, ctx.set.bed) ?? gap(to === ctx.today ? low : ctx.set.wake, len, 1440) ?? 1440;
    if (s + len > 1440) return { b, title: b.title, len, later: true };
    taken.push([s, s + len]);
    return { b, title: b.title, len, day: to, start: s, end: s + len };
  });
}
/* The originals stay where they were, marked as sent, so the old day stays truthful */
const carryIn = (t, blocks, to) => {
  const list = landing(blocks, to);
  putParsed(t, list);
  for (const x of list) putBlock(t, x.b.id, { sent: true });
  return list;
};
const carry = (blocks, to, label, also) =>
  act(label, t => {
    if (also) also(t);
    carryIn(t, blocks, to);
  });
function bringOver() {
  const today = D.today(),
    y = D.add(today, -1),
    left = leftovers(y);
  if (!left.length || dayRec(today).asked || dayRec(y).closed) return null;
  const answered = t => t.set("days", today, "asked", true);
  return h(
    "div",
    { class: "notice glass", key: "bring" },
    h(
      "span",
      { style: "flex:1;min-width:200px" },
      `Not finished yesterday: ${listText(
        left
          .slice(0, 3)
          .map(b => b.title)
          .concat(left.length > 3 ? [`${left.length - 3} more`] : []),
      )}.`,
    ),
    h(
      "button",
      {
        class: "btn sm",
        onclick: () =>
          toast(`Brought over ${plural(left.length, "block")}`, { undo: carry(left, today, "Brought over", answered) }),
      },
      "Bring over",
    ),
    h("button", { class: "btn sm quiet", onclick: () => act("Left in yesterday", answered) }, "Leave"),
  );
}

/* ---- cards ---- */
const reopenDay = k => act("Opened the day again", t => t.set("days", k, "closed", false));
function leadRow(b, now, today) {
  const late = today && !b.done && b.end <= now;
  return h(
    "li",
    { class: "l-row" + (b.done ? " did" : late ? " late" : ""), key: b.id },
    tick(b.done, b.title, () => tickBlock(b.id)),
    h(
      "button",
      { class: "name clip" + (b.done ? " struck" : ""), title: b.title, onclick: () => editBlock(b.id) },
      b.title,
    ),
    h("span", { class: "when num" }, late ? "from " + D.time(b.start) : D.time(b.start)),
  );
}
const lenWords = m => (m < 60 ? `${m} min` : D.len(m));
/* Letters in the longest word. The styles use it to make a large name smaller rather than break a word in two. */
const longest = name => Math.max(...name.split(/[\s/-]+/).map(w => [...w].length));
function leadCard(k) {
  const today = k === D.today(),
    now = Clock.min(),
    all = blocksOn(k),
    [d, n] = doneOf(k),
    later = Object.keys(S().later).length,
    shut = !!dayRec(k).closed,
    evening = now >= 960 && !closeDue(),
    open = all.filter(b => !b.done),
    cur = today ? open.filter(b => b.start <= now && b.end > now).sort((a, b) => b.start - a.start)[0] : null,
    next = today ? open.filter(b => b.start > now).sort((a, b) => a.start - b.start)[0] : null,
    room = phone() ? 5 : 5;
  let list;
  if (today) {
    const rest = open.filter(b => b !== cur),
      late = rest.filter(b => b.end <= now),
      ahead = rest.filter(b => b.end > now);
    const keep = late.slice(-Math.min(late.length, ahead.length ? 2 : room)),
      a = ahead.slice(0, room - keep.length),
      did = all
        .filter(b => b.done)
        .slice(-(Math.max(0, Math.min(2, room - keep.length - a.length)) || 99999))
        .slice(0, Math.max(0, Math.min(2, room - keep.length - a.length)));
    list = keep.concat(a, did);
  } else list = all.slice(0, room);
  const more = n - list.length - (cur ? 1 : 0),
    full = h(
      "button",
      { class: "btn sm quiet l-all", onclick: () => openPlan(k) },
      icon("expand"),
      more > 0 && !phone() ? `All ${n}` : "Full plan",
    );
  let big;
  if (!n)
    big = [
      h("p", { class: "l-k" }, today ? "Now" : D.rel(k)),
      h("h2", { class: "l-t" }, k < D.today() ? "Nothing was planned" : today && shut ? "Day closed" : "A free day"),
      h(
        "p",
        { class: "l-m" },
        k < D.today()
          ? "You can still add what you did."
          : "Type your day in the bar above, like gym at 7, deep work 9 to 12.",
      ),
      h(
        "div",
        { class: "l-b" },
        later > 0 && h("button", { class: "btn", onclick: () => openPlan(k) }, icon("tray"), `${later} in Later`),
        full,
      ),
    ];
  else if (!today)
    big = [
      h("p", { class: "l-k" }, D.rel(k)),
      h("h2", { class: "l-t num" }, k < D.today() ? `${d} of ${n} done` : plural(n, "block")),
      h("p", { class: "l-m num" }, `From ${D.time(all[0].start)} to ${D.time(Math.max(...all.map(b => b.end)))}`),
      h("div", { class: "l-b" }, full),
    ];
  else if (shut)
    big = [
      h("p", { class: "l-k on" }, "Day closed"),
      h("h2", { class: "l-t num" }, d === n ? "Everything done" : `${d} of ${n} done`),
      h("p", { class: "l-m" }, "Rest well. Tomorrow is ready when you are."),
      h(
        "div",
        { class: "l-b" },
        h("button", { class: "btn", onclick: () => reopenDay(k) }, "Open it again"),
        h("button", { class: "btn quiet", onclick: () => go("today", D.add(k, 1)) }, "See tomorrow"),
      ),
    ];
  else if (cur) {
    const p = (now - cur.start) / (cur.end - cur.start);
    big = [
      h("p", { class: "l-k on num" }, h("i"), "Now"),
      h(
        "h2",
        { class: "l-t clip2", style: { "--letters": longest(cur.title) } },
        h("button", { onclick: () => editBlock(cur.id), title: "Edit " + cur.title }, cur.title),
      ),
      h(
        "p",
        { class: "l-m num" },
        h("b", `${lenWords(cur.end - now)} left`),
        " ",
        h("span", { class: "nw" }, D.span(cur.start, cur.end)),
      ),
      h(
        "div",
        { class: "l-p", "aria-hidden": "true" },
        h("i", { style: { width: Math.max(2, p * 100).toFixed(1) + "%" } }),
      ),
      h(
        "div",
        { class: "l-b" },
        h("button", { class: "btn primary", onclick: () => tickBlock(cur.id) }, icon("check"), "Done"),
        evening && h("button", { class: "btn quiet", onclick: () => closeDay(k) }, "Close the day"),
      ),
    ];
  } else
    big = [
      h("p", { class: "l-k" + (d === n ? " on" : "") }, "Now"),
      h(
        "h2",
        { class: "l-t num" },
        d === n ? "All done" : next ? `Free until ${D.time(next.start).replace(" ", "\u00a0")}` : "Plan is over",
      ),
      h(
        "p",
        { class: "l-m num" },
        next
          ? [h("b", `${lenWords(next.start - now)}`), ` until ${next.title}`]
          : d === n
            ? `${plural(n, "block")} finished today.`
            : `${plural(n - d, "block")} still open.`,
      ),
      h(
        "div",
        { class: "l-b" },
        next &&
          !Focus.cur() &&
          h("button", { class: "btn", onclick: once(() => startFocus()) }, icon("play"), "Start focus"),
        (!next || evening) &&
          h("button", { class: "btn" + (next ? " quiet" : " primary"), onclick: () => closeDay(k) }, "Close the day"),
      ),
    ];
  return h(
    "section",
    { key: "lead", class: "card glass lead" + (n ? "" : " bare"), "aria-label": today ? "Now and next" : "Plan" },
    h("div", { class: "l-now" }, big),
    n > 0 &&
      h(
        "div",
        { class: "l-next" },
        h(
          "div",
          { class: "card-h" },
          h("h3", today && !shut ? "Next" : "Plan"),
          h("span", { class: "r num" }, `${d} of ${n} done`),
        ),
        list.length
          ? h(
              "ol",
              { class: "l-list" },
              list.map(b => leadRow(b, now, today)),
            )
          : h("p", { class: "muted l-none" }, "Nothing else today."),
        h(
          "div",
          { class: "l-f" },
          more > 0 && h("span", { class: "muted num" }, `${more} more`),
          later > 0 && h("span", { class: "muted num" }, `${later} in Later`),
          today && full,
        ),
      ),
  );
}
const dials = k =>
  h(
    "div",
    { class: "dials glass", key: "dials" },
    focusCard(),
    h("i", { class: "dv", "aria-hidden": "true" }),
    scoreCard(k),
  );
function workoutCard(k) {
  const w = workoutOn(k),
    split = w.split,
    type = dayType(split),
    off = isRest(split),
    sets = type.type === "sets",
    lv = {};
  for (const it of w.items) {
    const e = exOf(it.ex),
      d = it.sets.some(s => s.done);
    for (const m of e.main) lv[m] = Math.max(lv[m] || 0, d ? 1 : 0.5);
    for (const m of e.side) lv[m] = Math.max(lv[m] || 0, d ? 0.4 : 0.16);
  }
  const line =
    off && trained(k)
      ? `${[w.done && plural(w.done, "set"), didFar(w)].filter(Boolean).join(", ")} logged`
      : !split
        ? "No week planned yet"
        : off
          ? "Nothing to do today"
          : !sets
            ? didFar(w)
              ? `${didFar(w)} done`
              : usual(type)
                ? `${usual(type)} planned`
                : type.own
                  ? "Nothing logged yet"
                  : "No run logged yet"
            : w.finished
              ? `${w.done} of ${w.total} sets, finished`
              : w.done
                ? `${w.done} of ${w.total} sets done`
                : `${w.total} sets planned`;
  const name = split || trained(k) ? workName(k) : "Not set";
  const act1 = !split
    ? "Plan my week"
    : off || w.finished
      ? "Open"
      : w.done
        ? "Continue"
        : !sets
          ? didFar(w)
            ? "Open"
            : type.own
              ? "Log it"
              : "Log run"
          : "Start";
  return h(
    "section",
    { class: "card glass", "aria-label": "Workout" },
    h(
      "div",
      { class: "t-work" },
      h("div", { class: "fig" }, typeof figure === "function" && figure("front", lv)),
      h(
        "div",
        { class: "txt" },
        h("div", { class: "card-h" }, h("h2", "Workout")),
        h("div", { class: "big clip2", style: { "--letters": longest(name) } }, name),
        h("p", { class: "muted num", style: "margin-top:4px" }, line),
        h("div", { class: "sp" }),
        h(
          "div",
          h("button", { class: "btn" + (act1 === "Open" ? "" : " primary"), onclick: () => go("workout", k) }, act1),
        ),
      ),
    ),
  );
}
const pourWater = (ml, k) => {
  const met = waterMet(k),
    x = addWater(ml, k);
  Wave.slosh(ml);
  if (!met && waterMet(k)) toast("Water goal met", { undo: x });
  say(`${U.water(waterOn(k))} of ${U.water(waterGoal(k))}`);
};
const undoWater = k => {
  const l = dayRec(k).water || [];
  if (l.length) {
    act(`Removed ${U.water(l[l.length - 1].ml)}`, t => t.set("days", k, "water", l.slice(0, -1)));
    Wave.slosh(-l[l.length - 1].ml);
  }
};
function waterMenu(e, k) {
  const list = U.v === "oz" ? [4, 12, 16, 24, 32].map(o => o * U.OZ) : [100, 330, 500, 750, 1000];
  menu(
    e.currentTarget,
    list
      .map(ml => ({ label: U.water(ml), icon: "drop", run: () => pourWater(ml, k) }))
      .concat({
        label: "Another amount",
        icon: "edit",
        run: () => {
          const s = sheet("Add water", () =>
            h(
              "form",
              {
                class: "stack",
                onsubmit: e2 => {
                  e2.preventDefault();
                  const v = parseFloat(e2.currentTarget.elements.ml.value);
                  if (v > 0) {
                    pourWater(clamp(U.toMl(v), 1, 10000), k);
                    s.close();
                  }
                },
              },
              h(
                "label",
                { class: "lab" },
                `How much, in ${U.v}`,
                h("input", {
                  class: "field num",
                  name: "ml",
                  type: "number",
                  inputmode: "decimal",
                  min: 1,
                  step: "any",
                  required: true,
                  "data-focus": true,
                }),
              ),
              h(
                "div",
                { class: "row" },
                h("span", { class: "sp" }),
                h("button", { class: "btn primary" }, "Add water"),
              ),
            ),
          );
        },
      }),
    "Add water",
  );
}
function waterCard(k) {
  const ml = waterOn(k),
    goal = waterGoal(k),
    n = waterStreak(D.today()),
    has = (dayRec(k).water || []).length > 0;
  return h(
    "section",
    { class: "card glass t-water", "aria-label": "Water" },
    h("canvas", {
      opaque: true,
      role: "img",
      "aria-label": `${U.water(ml)} of ${U.water(goal)}`,
      ref: el => Wave.mount(el),
      upd: () => Wave.level(ml / goal),
    }),
    h(
      "div",
      { class: "txt" },
      h(
        "div",
        { class: "card-h" },
        h("h2", "Water"),
        h("span", { class: "r" }, has && ib("undo", "Take back the last drink", () => undoWater(k), "sm")),
      ),
      h("div", { class: "big" }, U.waterNum(ml)),
      h("p", { class: "muted num small", style: "margin-top:3px" }, `of ${U.water(goal)}`),
      n > 0 && h("p", { class: "muted small num" }, `${n} day streak`),
      h("div", { class: "sp" }),
      k <= D.today() &&
        h(
          "div",
          { class: "row", style: "gap:4px" },
          h(
            "button",
            { class: "btn sm water num", style: "flex:1;padding:0 6px", onclick: () => pourWater(U.sip, k) },
            `+${U.water(U.sip)}`,
          ),
          ib("more", "Other amounts", e => waterMenu(e, k), "sm solid", { "aria-haspopup": "menu" }),
        ),
    ),
  );
}
const bumpHabit = (hb, k, by) => {
  const r = ruleOn(hb, k),
    n = Math.max(0, habitN(hb, k) + by);
  setHabit(hb, k, n);
  say(n >= r.target ? `${hb.name}, done` : `${hb.name}, ${U.trim(n, 2)} of ${r.target}`);
};
const flipHabit = (hb, k) => {
  const on = habitDone(hb, k);
  setHabit(hb, k, on ? 0 : ruleOn(hb, k).target, on ? `${hb.name} not done` : null);
  say(`${hb.name}, ${on ? "not done" : "done"}`);
};
function habitsCard(k) {
  const all = habitList(),
    due = all.filter(
      x => habitDue(x, k) || (ruleOn(x, k).type === "weekly" && k >= habitBorn(x.id) && !habitSkipped(x, k)),
    ),
    now = due.filter(x => habitDue(x, k)),
    d = now.filter(x => habitDone(x, k)).length,
    future = k > D.today();
  return h(
    "section",
    { class: "card glass", "aria-label": "Habits" },
    h(
      "div",
      { class: "card-h" },
      h("h2", "Habits"),
      h(
        "span",
        { class: "r num" },
        now.length > 0 && `${d} of ${now.length}`,
        ib("right", "Open habits", () => go("habits"), "sm"),
      ),
    ),
    due.length
      ? h(
          "div",
          { class: "t-rows", style: "overflow:auto;scrollbar-width:thin" },
          due.map(x => {
            const r = ruleOn(x, k),
              n = habitN(x, k),
              st = habitStats(x.id, D.today());
            return h(
              "div",
              { class: "t-row", key: x.id },
              tick(habitDone(x, k), x.name, () => flipHabit(x, k), { off: future }),
              h("span", { class: "name clip", title: x.name }, x.name),
              r.target > 1 &&
                !habitDone(x, k) &&
                !future &&
                h(
                  "button",
                  {
                    class: "when num",
                    "aria-label": `Add one to ${x.name}, ${U.trim(n, 2)} of ${r.target}`,
                    onclick: () => bumpHabit(x, k, 1),
                  },
                  `${U.trim(n, 2)}/${r.target} +`,
                ),
              h(
                "span",
                {
                  class: "when num",
                  title: `${plural(st.cur, st.unit)} streak`,
                  "aria-label": `${plural(st.cur, st.unit)} streak`,
                },
                st.cur,
              ),
            );
          }),
        )
      : h(
          "div",
          { class: "t-none" },
          h("p", all.length ? "No habits are due on this day." : "Pick one small thing to do every day."),
          !all.length && h("button", { class: "btn sm", onclick: () => go("habits") }, "Add a habit"),
        ),
  );
}
function focusCard() {
  const f = Focus.cur(),
    len = S().settings.focusLen,
    setLen = m => act("Focus length", t => t.set("settings", "focusLen", m), { undo: false });
  return h(
    "section",
    { class: "card glass t-ring", "aria-label": "Focus" },
    sunPath(
      f ? 1 - (Focus.left(f) * 1000) / f.dur : 0,
      f
        ? h(
            "button",
            {
              class: "go",
              "aria-label": f.running ? "Pause" : "Resume",
              onclick: once(() => (Focus.cur().running ? Focus.pause() : Focus.resume())),
            },
            h(
              "span",
              { class: "n", style: "font-size:25px", "data-focus-left": true },
              D.mmss(Math.ceil(Focus.left(f))),
            ),
            h("span", { class: "s" }, f.running ? (f.kind === "break" ? "Break" : "Focus") : "Paused"),
          )
        : h(
            "button",
            { class: "go", "aria-label": `Start ${len} minutes of focus`, onclick: once(() => startFocus(len)) },
            h("span", { class: "n" }, icon("play"), String(len)),
            h("span", { class: "s" }, "Focus"),
          ),
      { live: !!f },
    ),
    f
      ? h(
          "div",
          { class: "minis" },
          h("button", { style: "padding:0 12px", onclick: once(() => Focus.end(false)) }, "End"),
        )
      : h(
          "div",
          { class: "minis", role: "group", "aria-label": "Focus length in minutes" },
          [25, 50, 90].map(m =>
            h(
              "button",
              { "aria-pressed": String(m === len), "aria-label": `${m} minutes`, onclick: () => setLen(m) },
              String(m),
            ),
          ),
        ),
  );
}
function scoreCard(k) {
  const n = scoreOn(k),
    p = dayParts(k),
    why = [
      p.b[1] && `Blocks ${p.b[0]} of ${p.b[1]}`,
      p.h[1] && `Habits ${p.h[0]} of ${p.h[1]}`,
      p.workout !== null && `Workout ${Math.round(clamp(p.workout, 0, 1) * 100)}%`,
      p.water !== null && `Water ${Math.round(clamp(p.water, 0, 1) * 100)}%`,
    ].filter(Boolean);
  return h(
    "section",
    { class: "card glass t-ring", "aria-label": "Day score", title: why.join("\n") },
    ring(
      (n || 0) / 100,
      h(
        "div",
        h("div", { class: "n" }, n === null ? "–" : String(n)),
        h("div", { class: "s" }, n === null ? "No score" : "of 100"),
      ),
    ),
    h("div", { class: "small muted", style: "min-height:30px;display:grid;place-items:center" }, "Day score"),
  );
}
function dayStrip() {
  const from = ui.strip || D.today(),
    days = D.range(from, D.add(from, 13)),
    move = n => {
      ui.strip = D.add(from, n);
      render();
    };
  return h(
    "nav",
    { class: "strip glass", "aria-label": "Days" },
    ib("left", "A week earlier", () => move(-7)),
    h(
      "ol",
      days.map((k, i) => {
        const b = blocksOn(k),
          d = b.filter(x => x.done).length,
          dots = Math.min(b.length, 5),
          /* five dots stand for a longer day, and only a finished one fills them all */
          lit = b.length < 6 || d === b.length ? d : d && clamp(Math.round((d / b.length) * 5), 1, 4);
        return h(
          "li",
          { key: k },
          h(
            "button",
            {
              class: "d" + (k === ui.day ? " sel" : ""),
              "aria-current": k === D.today() ? "date" : null,
              "aria-label": `${D.long(k)}, ${b.length ? `${d} of ${b.length} done` : "nothing planned"}`,
              onclick: () => go("today", k),
            },
            h(
              "small",
              k === D.today()
                ? "Today"
                : D.dd(k) + (D.dayNum(k) === 1 || (i === 0 && k !== D.today()) ? ", " + D.short(k).slice(0, 3) : ""),
            ),
            h("b", String(D.dayNum(k))),
            h(
              "span",
              { class: "dots", "aria-hidden": "true" },
              Array.from({ length: dots }, (_, n) => h("i", { class: n < lit ? "on" : "" })),
            ),
          ),
        );
      }),
    ),
    ib("right", "A week later", () => move(7)),
  );
}

/* ---- the water glass: a spring-driven surface on a small canvas ---- */
/* The water of the day fills its card like a lake at first light. The canvas is as big as the card. */
const Wave = (() => {
  let el = null,
    g = null,
    W = 0,
    H = 0,
    lvl = 0,
    want = 0,
    tilt = 0,
    vt = 0,
    amp = 0,
    last = 0,
    flow = 0,
    calmAt = 0,
    on = false,
    rests = false;
  /* the sun on the water, one row for each ripple: shift, width, strength */
  const GLINTS = [
    [0, 34, 0.42],
    [-11, 15, 0.3],
    [9, 25, 0.3],
    [-3, 9, 0.22],
    [13, 14, 0.18],
    [-6, 7, 0.12],
  ];
  function paint(t) {
    if (!W || !H) return;
    const r = el.width / W,
      light = document.documentElement.dataset.look === "light";
    g.setTransform(r, 0, 0, r, 0, 0);
    g.clearRect(0, 0, W, H);
    if (lvl <= 0.004) return;
    /* A first sip already shows. Up to the goal the water stays below the title, and with the goal it rises over it:
       a surface that stops in between would run through the word. */
    const y0 = H - 6 - (H - 52) * clamp(lvl, 0, 1) - 34 * clamp((lvl - 0.97) / 0.03, 0, 1),
      surf = (x, ph, k) =>
        y0 +
        (tilt * (x - W / 2)) / (W / 2) +
        Math.sin(x * 0.042 + t * 0.0013 * k + ph) * (1.5 + amp) +
        Math.sin(x * 0.023 - t * 0.0009 * k + ph) * (1.2 + amp * 0.6);
    for (const [ph, k, top, deep] of light
      ? [
          [1.7, -1, "rgba(120,186,226,.5)", "rgba(92,160,212,.5)"],
          [0, 1, "rgba(150,206,238,.72)", "rgba(96,164,214,.8)"],
        ]
      : [
          [1.7, -1, "rgba(74,150,214,.4)", "rgba(20,64,120,.5)"],
          [0, 1, "rgba(38,104,166,.8)", "rgba(8,34,74,.92)"],
        ]) {
      g.beginPath();
      g.moveTo(0, H);
      for (let x = 0; x <= W + 3; x += 4) g.lineTo(x, surf(x, ph, k) - (k < 0 ? 4 : 0));
      g.lineTo(W, H);
      g.closePath();
      const q = g.createLinearGradient(0, y0 - 6, 0, Math.max(y0 + 90, H));
      q.addColorStop(0, top);
      q.addColorStop(1, deep);
      g.fillStyle = q;
      g.fill();
    }
    /* the light of the horizon lies on the water, brightest on one side */
    g.beginPath();
    for (let x = 0; x <= W + 3; x += 4) g[x ? "lineTo" : "moveTo"](x, surf(x, 0, 1));
    const s = g.createLinearGradient(0, 0, W, 0);
    s.addColorStop(0, "rgba(255,214,160,.25)");
    s.addColorStop(0.72, light ? "rgba(255,250,240,.95)" : "rgba(255,226,184,.95)");
    s.addColorStop(1, "rgba(255,214,160,.35)");
    g.strokeStyle = s;
    g.lineWidth = 1.5;
    g.stroke();
    g.lineWidth = 1.4;
    g.lineCap = "round";
    GLINTS.forEach(([dx, w, a], i) => {
      const y = y0 + 8 + i * 7 + i * i * 1.1;
      if (y > H - 4) return;
      const wide = w + Math.sin(t * 0.0011 + i * 1.9) * 4,
        x = W * 0.72 + dx + Math.sin(t * 0.0007 + i * 2.3) * 4;
      g.strokeStyle = `rgba(${light ? "255,252,244" : "255,220,172"},${a})`;
      g.beginPath();
      g.moveTo(x - wide / 2, y);
      g.lineTo(x + wide / 2, y);
      g.stroke();
    });
  }
  function step(t) {
    if (!el || !el.isConnected) {
      on = false;
      return;
    }
    if (t - last > 31) {
      const dt = Math.min(0.05, (t - last) / 1000 || 0.03);
      last = t;
      const still = calm() || S().settings.still;
      lvl += (want - lvl) * (still ? 1 : 1 - Math.exp(-5.5 * dt));
      vt += (-95 * tilt - 3.1 * vt) * dt;
      tilt += vt * dt;
      amp *= Math.exp(-1.7 * dt);
      if (still) {
        tilt = vt = amp = 0;
      }
      /* The ripples die down some seconds after the last drink. Then nothing is painted any more, and the computer rests too.
         Without graphics help, where every frame is hard work, they stop at once. */
      const pace = still || rests ? 0 : clamp((calmAt - t) / 4000, 0, 1);
      flow += dt * 1000 * pace;
      paint(flow);
      if (Math.abs(want - lvl) < 0.001 && !pace && (still || (Math.abs(tilt) < 0.2 && amp < 0.05))) {
        lvl = want;
        on = false;
        return;
      }
      setTimeout(() => requestAnimationFrame(step), 24);
      return; /* asleep between its frames, like the sky */
    }
    requestAnimationFrame(step);
  }
  const run = () => {
    calmAt = performance.now() + 9000;
    if (!on && el) {
      on = true;
      requestAnimationFrame(step);
    }
  };
  return {
    rest(x) {
      rests = x;
      run();
    },
    mount(c) {
      el = c;
      g = c.getContext("2d");
      lvl = want;
      new ResizeObserver(() => {
        const r = Math.min(2, devicePixelRatio || 1);
        if (el !== c || !c.clientWidth) return;
        W = c.clientWidth;
        H = c.clientHeight;
        c.width = Math.round(W * r);
        c.height = Math.round(H * r);
        paint(flow);
        run();
      }).observe(c);
    },
    level(x) {
      const to = Math.max(0, x);
      if (to === want && lvl === want) return;
      want = to;
      run();
    },
    retint: run /* the other look has other water */,
    slosh(ml) {
      vt += clamp(ml / 3, -190, 190);
      amp = Math.min(5, amp + 2.6);
      run();
    },
  };
})();
