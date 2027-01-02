/* ==================================================================
   COMMAND BAR: Ctrl+K jumps anywhere and logs anything
   Cmd.find(text) returns rows: { id, icon, label, sub, run } or a hint
   row { id, icon, label, sub, fill } that puts text back in the field.
   ================================================================== */
const Cmd = (() => {
  const hintKeys = () => S().settings.keys && !phone();
  const low = s => s.toLowerCase().trim(),
    starts = (name, q) =>
      low(name)
        .split(/\s+/)
        .some((_, i, a) => a.slice(i).join(" ").startsWith(q)),
    FEEL = {
      awful: 1,
      terrible: 1,
      rough: 1,
      bad: 2,
      low: 2,
      okay: 3,
      ok: 3,
      fine: 3,
      meh: 3,
      good: 4,
      great: 5,
      amazing: 5,
    },
    POWER = { empty: 1, low: 2, steady: 3, okay: 3, ok: 3, high: 4, good: 4, full: 5 };
  const min = t => {
    const m = /(\d+(?:\.\d+)?)\s*(h|hrs?|hours?|m|mins?|minutes?)?\b(?:\s*(\d+)\s*(?:m|mins?)?)?/.exec(t);
    return m ? Math.round(/^h/.test(m[2] || "") ? +m[1] * 60 + +(m[3] || 0) : +m[1]) : null;
  };
  /* Which day a plain date, weekday or "tomorrow" means */
  const dayOf = q => {
    if (D.valid(q)) return q;
    const m = /^(?:go to |open |show )?(.+)$/.exec(q)[1];
    if (/\d\s*(am|pm|:)/.test(m)) return null;
    if (/^(today|now)$/.test(m)) return D.today();
    if (m === "yesterday") return D.add(D.today(), -1);
    const last = /^last (\w+)$/.exec(m),
      P = Parser.parse(`x ${last ? last[1] : m} at 12:00`, { ...parseCtx(), busy: () => [] });
    if (
      P.length !== 1 ||
      P[0].title !== "X" ||
      P[0].repeat ||
      P[0].start !== 720 ||
      (P[0].day === D.today() && !P[0].flags.length)
    )
      return null;
    let k = P[0].day;
    if (last) {
      k = D.add(k, -7);
      while (k >= D.today()) k = D.add(k, -7);
    }
    return k;
  };
  const water = ml => ({
    id: "water",
    icon: "drop",
    label: `Add ${U.water(ml)} of water`,
    sub: `${U.water(waterOn(D.today()) + ml)} of ${U.water(waterGoal(D.today()))}`,
    run: () => logWater(ml),
  });
  const page = ([id, name], i) => ({
    id: "p-" + id,
    icon: id,
    label: `Open ${name}`,
    sub: hintKeys() ? `Key ${i + 1}` : "",
    run: () => go(id),
  });
  const focusRow = (n, label) => {
    const f = Focus.cur();
    return f
      ? {
          id: "focus",
          icon: "focus",
          label: f.running ? "Pause focus" : "Resume focus",
          sub: `${D.mmss(Math.ceil(Focus.left(f)))} left`,
          run: () => (f.running ? Focus.pause() : Focus.resume()),
        }
      : {
          id: "focus",
          icon: "focus",
          label: `Focus for ${n} minutes${label ? ` on ${label}` : ""}`,
          sub: `Until ${D.time((Clock.min() + n) % 1440)}`,
          run: () => {
            startFocus(n, label ? { label } : undefined);
            toast(`Focusing for ${n} minutes`);
          },
        };
  };
  const habitRow = (hb, n) => {
    const k = D.today(),
      r = ruleOn(hb, k),
      now = habitN(hb, k),
      many = r.target > 1,
      to = n === null ? r.target : many ? now + n : r.target,
      done = habitDone(hb, k);
    if (done && n === null)
      return {
        id: "h-" + hb.id,
        icon: "habits",
        label: `${hb.name} is done today`,
        sub: "Marks it not done",
        run: () => {
          flipHabit(hb, k);
          toast(`${hb.name} not done`, { undo: Store.last() });
        },
      };
    return {
      id: "h-" + hb.id,
      icon: "habits",
      label: many && n !== null ? `Add ${amount(hb.unit, n)} to ${hb.name}` : `Mark ${hb.name} done`,
      sub: many ? `${U.trim(to, 2)} of ${amount(hb.unit, r.target)}` : onText(r),
      run: () => {
        setHabit(hb, k, to);
        toast(habitDone(hb, k) ? `${hb.name} done` : `${hb.name}, ${U.trim(to, 2)} of ${amount(hb.unit, r.target)}`, {
          undo: Store.last(),
        });
      },
    };
  };
  const blockRow = b => ({
    id: "b-" + b.id,
    icon: b.done ? "undo" : "check",
    label: b.done ? `Untick ${b.title}` : `Tick off ${b.title}`,
    sub: D.span(b.start, b.end),
    run: () => {
      tickBlock(b.id);
      const x = Store.last();
      if (doneOf(b.day)[0] < doneOf(b.day)[1] || b.done)
        toast(b.done ? `${b.title} not done` : `${b.title} done`, { undo: x });
    },
  });
  /* name, words that find it, icon, small print, what it does */
  const ACTIONS = () => {
    const k = D.today(),
      left = blocksOn(k).filter(b => !b.done && !b.sent).length,
      act1 = Store.canUndo && Store.last(),
      w = workoutOn(k),
      type = dayType(w.split);
    return [
      ["New block", "new block add plan", "plus", hintKeys() ? "Key N" : "", () => newBlock(k)],
      [
        "Close the day",
        "close day evening shutdown wrap end of day",
        "moon",
        "Look back, move what is left, plan tomorrow",
        () => closeDay(),
      ],
      ["Review the week", "review week sunday", "week", "Against the week before", () => openReview()],
      left && [
        "Running late: push everything by 15 minutes",
        "running late push delay 15",
        "late",
        `${plural(left, "block")} left today`,
        () => runLate(k, 15),
      ],
      left && [
        "Running late: push everything by 30 minutes",
        "running late push delay 30",
        "late",
        `${plural(left, "block")} left today`,
        () => runLate(k, 30),
      ],
      left && [
        "Running late: push everything by 60 minutes",
        "running late push delay 60 hour",
        "late",
        `${plural(left, "block")} left today`,
        () => runLate(k, 60),
      ],
      [
        "Open the full timeline",
        "timeline schedule full day later tray",
        "expand",
        "",
        () => {
          go("today");
          openPlan(k);
        },
      ],
      w.items.length &&
        !w.finished &&
        !(w.total && w.done >= w.total) && [
          w.done
            ? "Continue the workout"
            : `Start ${w.split && !dayType(w.split).lost ? dayType(w.split).low : "the workout"}`,
          "start workout training gym",
          "workout",
          w.done ? `${w.done} of ${w.total} sets done` : `${w.total} sets planned`,
          () => go("workout"),
        ],
      !w.items.length &&
        !isRest(w.split) &&
        !trained(k) && [
          `Log ${type.low}`,
          "start log workout training",
          DAY_ICON[type.type],
          usual(type),
          () => (type.type === "time" && type.min ? logTime(k, Math.round(type.min * 60), type.id) : go("workout")),
        ],
      Rest.on && ["Skip the rest", "skip rest timer", "skip", "", () => Rest.skip()],
      Focus.cur() && ["End this session", "end stop focus session break", "stop", "", () => Focus.end(false)],
      !Focus.cur() && [
        `Take a ${S().settings.breakLen} minute break`,
        "break pause rest",
        "clock",
        "",
        () => startFocus(S().settings.breakLen, { kind: "break" }),
      ],
      act1 && [`Undo: ${act1.label}`, "undo", "undo", phone() ? "" : "Ctrl Z", undoLast],
      [
        "Create a custom workout day",
        "create new custom workout day training",
        "plus",
        "Arms day, cycling, yoga",
        () => dayBuilder(),
      ],
      ["Edit the training plan", "edit training plan week workout days split", "workout", "", () => planSheet()],
      ["Plate calculator", "plate calculator plates bar", "plates", "", () => plateSheet()],
      [
        "Week templates",
        "templates week save reuse",
        "copy",
        "",
        () => templateSheet(D.monday(ui.page === "week" ? ui.day : k)),
      ],
      [
        "Save my year as a picture",
        "save sky picture png image export year",
        "image",
        "",
        () => savePicture(ui.page === "year" ? ui.year : D.parts(k)[0]),
      ],
      [
        "Export a copy of everything",
        "export backup save copy download json",
        "down2",
        "Downloads one JSON file",
        exportNow,
      ],
      [
        S().settings.still ? "Let the sky move" : "Keep the sky still",
        "still sky aurora motion light",
        "spark",
        "",
        () => setMany("Changed the sky", { still: !S().settings.still }),
      ],
      ["Keyboard shortcuts", "keyboard shortcuts keys help ?", "more", hintKeys() ? "Key ?" : "", shortcutSheet],
    ]
      .filter(Boolean)
      .map(([label, words, ic, sub, run]) => ({ id: "a-" + label, icon: ic, label, sub, words, run }));
  };

  function find(text) {
    const q = low(text),
      out = [],
      add = (...x) => out.push(...x.filter(Boolean));
    let m;
    if (!q)
      return ACTIONS()
        .filter(a => /^(New block|Close the day|Start |Continue|End this)/.test(a.label))
        .concat(
          water(U.sip),
          focusRow(S().settings.focusLen),
          PAGES.filter(p => Pages[p[0]] && p[0] !== ui.page).map(p => page(p, PAGES.indexOf(p))),
        )
        .slice(0, 12);
    /* water 500, 16 oz, drink 0.5 l */
    if (
      (m = /^(?:water|drink|drank)(?:\s+(\d+(?:\.\d+)?)\s*(ml|l|oz|litres?|liters?)?)?(?:\s+(?:of\s+)?water)?$/.exec(
        q,
      )) ||
      (m = /^(\d+(?:\.\d+)?)\s*(ml|oz|l)(?:\s+(?:of\s+)?water)?$/.exec(q)) ||
      (m = /^(\d+(?:\.\d+)?)\s*()water$/.exec(q))
    ) {
      const v = +m[1],
        ml = !m[1]
          ? U.sip
          : m[2] === "oz"
            ? v * U.OZ
            : m[2] === "ml"
              ? v
              : /^l/.test(m[2] || "") || (v <= 5 && U.v === "ml")
                ? v * 1000
                : U.toMl(v);
      if (ml > 0 && ml <= 10000) add(water(ml));
      if (!m[1])
        add({
          id: "eg",
          icon: "edit",
          label: "Another amount",
          sub: `Type it, like water ${U.v === "oz" ? 16 : 500}`,
          fill: "water ",
        });
    }
    /* focus 50 on thesis, break 10 */
    if ((m = /^(?:focus|timer|pomodoro)(?:\s+(?:for\s+)?(\d.*?))?(?:\s+(?:on|for)\s+(.+))?$/.exec(q))) {
      const n = m[1] ? min(m[1]) : S().settings.focusLen;
      if (n >= 1 && n <= 600) add(focusRow(n, m[2] ? cap(text.trim().slice(-m[2].length)) : ""));
    }
    if ((m = /^break\s+(\d+)\s*(?:m|mins?|minutes?)?$/.exec(q)) && +m[1] >= 1 && +m[1] <= 120) {
      const n = +m[1];
      add({
        id: "break",
        icon: "clock",
        label: `Take ${plural(n, "minute")} off`,
        sub: "",
        run: () => startFocus(n, { kind: "break" }),
      });
    }
    /* yoga 45 min, cycling 20 km 48:00: before a habit of the same name, because this says how long */
    const ql = quickLog(
        text,
        workoutOn(D.today()).items.map(i => i.ex),
      ),
      logRow = () => ({
        id: "log",
        icon: ql.kind === "time" ? "clock" : ql.kind === "run" ? "route" : "workout",
        label: `Log ${ql.name}`,
        sub: ql.hint,
        run: () => runQuick(ql, D.today()),
      });
    if (ql.ok && ql.act) add(logRow());
    /* habit read, read 20 */
    const hq = /^(?:habit|did|done)\s+(.+)$/.exec(q),
      ht = hq ? hq[1] : q,
      hm = /^(.*?)(?:\s+(\d+(?:\.\d+)?))?(?:\s+[a-z]+)?$/.exec(ht);
    const habits = habitList().filter(x => starts(x.name, ht));
    if (habits.length) add(...habits.slice(0, 4).map(x => habitRow(x, null)));
    else if (hm && hm[1] && hm[2])
      add(
        ...habitList()
          .filter(x => starts(x.name, hm[1]))
          .slice(0, 3)
          .map(x => habitRow(x, +hm[2])),
      );
    if (q === "habit" || q === "habits")
      add(
        ...habitList()
          .filter(x => !habitDone(x, D.today()))
          .slice(0, 6)
          .map(x => habitRow(x, null)),
      );
    if (hq && !habits.length && !out.length && q.startsWith("habit"))
      add({
        id: "nohabit",
        icon: "plus",
        label: `Add “${cap(text.trim().slice(-hq[1].length))}” as a new habit`,
        sub: "",
        run: () => {
          go("habits");
          putHabit(null, habitFrom(text.trim().slice(-hq[1].length)));
        },
      });
    /* bench 80x5, run 5k 24:39 */
    if (ql.ok && !ql.act) add(logRow());
    /* mood good, energy 4 */
    if ((m = /^(mood|energy)(?:\s+(\w+))?$/.exec(q))) {
      const names = m[1] === "mood" ? MOODS : ENERGY,
        words = m[1] === "mood" ? FEEL : POWER,
        n = m[2] && (+m[2] >= 1 && +m[2] <= 5 ? Math.round(+m[2]) : words[m[2]]);
      const key = m[1];
      for (const i of n ? [n] : [5, 4, 3, 2, 1])
        add({
          id: key + i,
          icon: "journal",
          label: `${cap(key)} today: ${names[i - 1].toLowerCase()}`,
          sub: `${i} of 5`,
          run: () => toast(`${cap(key)}: ${names[i - 1].toLowerCase()}`, { undo: setEntry(D.today(), key, i) }),
        });
    }
    const rest = re => {
        const x = re.exec(text.trim());
        return x && cap(x[1]);
      },
      line = rest(/^(?:journal|note|diary)\s+(\S.*)$/i),
      wait = rest(/^later\s+(\S.*)$/i),
      aim = rest(/^goal\s+(\S.*)$/i);
    if (line)
      add({
        id: "note",
        icon: "journal",
        label: `Write in today's journal`,
        sub: line,
        run: () => {
          const old = (entry(D.today()) || {}).text;
          toast("Added to your journal", { undo: setEntry(D.today(), "text", old ? `${old}\n${line}` : line) });
        },
      });
    if (wait)
      add({
        id: "later",
        icon: "tray",
        label: `Keep “${wait}” in Later`,
        sub: "No time yet",
        run: () => {
          const id = uid();
          toast(`${wait} is in Later`, {
            undo: act(`Added ${wait}`, t =>
              t.set("later", id, { id, title: wait.slice(0, 200), len: Parser.lengthOf(wait), order: Date.now() }),
            ),
          });
        },
      });
    /* Asked now, before the page changes: the app's quick-add box and the other pages have no year in sight */
    const on = ui.page === "goals" ? ui.goalYear : null;
    const goal = aim && goalFrom(aim),
      mine = aim ? goalList().filter(g => goalYear(g) >= goalHome()) : [],
      have = mine.find(g => low(g.name) === low(goal.name) && (!goal.year || goal.year === goalYear(g)));
    if (have)
      add({
        id: "goal",
        icon: "goals",
        label: "You already have that goal",
        sub: have.name,
        run: () => {
          ui.goal = have.id;
          go("goals");
        },
      });
    else if (aim && !mine.some(g => starts(g.name, low(aim))))
      add({
        id: "goal",
        icon: "goals",
        label: `Add the goal “${goal.name}”`,
        sub: "",
        run: () => {
          go("goals");
          addGoal(aim, on);
        },
      });
    /* pages, dates, actions, blocks and goals by name */
    const pg = q.replace(/^(?:go to|open|show)\s+/, ""),
      k = dayOf(q);
    if (pg) add(...PAGES.filter(p => Pages[p[0]] && low(p[1]).startsWith(pg)).map(p => page(p, PAGES.indexOf(p))));
    if (k && k !== D.today())
      add(
        { id: "day", icon: "week", label: `Open ${D.long(k)}`, sub: k.slice(0, 4), run: () => go("today", k) },
        {
          id: "dweek",
          icon: "week",
          label: "Open that week",
          sub: datesText(D.monday(k), D.add(D.monday(k), 6)),
          run: () => go("week", k),
        },
      );
    const words = q.split(/\s+/);
    add(
      ...ACTIONS()
        .filter(a =>
          words.every(w =>
            a.words
              .split(" ")
              .concat(low(a.label).split(" "))
              .some(v => v.startsWith(w)),
          ),
        )
        .sort((a, b) => low(b.label).startsWith(q) - low(a.label).startsWith(q)),
    );
    if (q.length > 1) {
      const bq = q.replace(/^(?:tick|done|did|finish)(?:\s+off)?\s+/, "");
      add(
        ...blocksOn(D.today())
          .filter(b => starts(b.title, bq))
          .slice(0, 4)
          .map(blockRow),
      );
      add(
        ...goalList()
          .filter(g => starts(g.name, q.replace(/^goal\s+/, "")))
          .slice(0, 4)
          .map(g => ({
            id: "g-" + g.id,
            icon: "goals",
            label: `Open the goal ${g.name}`,
            sub: [goalInfo(g.id).line, goalYear(g) !== D.parts(D.today())[0] && goalYear(g)].filter(Boolean).join(", "),
            run: () => {
              ui.goal = g.id;
              go("goals");
            },
          })),
      );
    }
    if (!ql.ok && ql.ex && q.length > 2 && (/\d/.test(q) || !out.length))
      add({ id: "log", icon: "workout", label: `Log ${ql.name}`, sub: ql.hint, fill: text.trim() + " " });
    else if (ql.kind && !ql.ok && !ql.ex)
      add({
        id: "log",
        icon: ql.kind === "time" ? "clock" : "route",
        label: ql.act ? `Log ${ql.name}` : "Log a run",
        sub: ql.hint,
        fill: text.trim() + " ",
      });
    /* arms day, make today leg day */
    const dq = q.replace(/^(?:make|change|switch)?\s*(?:today|it)?\s*(?:to|into)?\s*/, ""),
      cur = workoutOn(D.today()).split;
    if (dq.length > 2)
      add(
        ...Object.keys(BUILTIN)
          .concat(myDays().map(c => c.id))
          .filter(id => id !== cur && starts(dayType(id).name, dq))
          .slice(0, 3)
          .map(id => ({
            id: "day-" + id,
            icon: DAY_ICON[dayType(id).type],
            label: `Make today ${dayType(id).low}`,
            sub: cur ? `Instead of ${dayType(cur).low}` : daySize(dayType(id)),
            run: () => changeDay(D.today(), id),
          })),
      );
    /* and anything else is a plan in one sentence */
    const items = q.length > 1 ? Parser.parse(text, parseCtx(ui.page === "today" ? ui.day : D.today())) : [],
      named = items.length && !items.every(i => i.flags.includes("noname")),
      sure =
        named &&
        !aim &&
        /\d|\b(noon|midnight|after|before|every|tomorrow|tonight|later)\b/.test(q) &&
        !ql.ok &&
        !out.some(x => /^(water|focus|day|break|goal|note|later|nohabit)$/.test(x.id));
    if (named) {
      const x = {
        id: "plan",
        icon: "plus",
        label: items.length === 1 ? `Plan ${items[0].title}` : `Plan ${items.length} blocks`,
        sub:
          items
            .slice(0, 3)
            .map(
              i =>
                `${items.length > 1 ? i.title + ", " : ""}${i.repeat ? repeatText(i.repeat) + ", " + D.span(i.start, i.end) : chipWhen(i)}`,
            )
            .join("; ") + (items.length > 3 ? `; ${items.length - 3} more` : ""),
        run: () =>
          toast(items.length === 1 ? `Added ${items[0].title}, ${chipWhen(items[0])}` : `Added ${items.length} items`, {
            undo: addParsed(items),
          }),
      };
      const at = sure ? out.findIndex(r => r.fill || !/^(log|h-|b-)/.test(r.id)) : -1;
      if (at >= 0) out.splice(at, 0, x);
      else out.push(x);
    }
    if (q.length > 2 && Object.values(S().days).some(d => d.journal)) {
      const n = journalFind(text, null).length;
      if (n)
        out.push({
          id: "find",
          icon: "search",
          label: `Find “${text.trim()}” in your journal`,
          sub: plural(n, "entry", "entries"),
          run: () => {
            ui.jq = text.trim();
            ui.jmood = null;
            go("journal");
          },
        });
    }
    const seen = new Set();
    return out.filter(x => !seen.has(x.id) && seen.add(x.id)).slice(0, 9);
  }

  /* The field and the list under it. o: draw() after a change, choose(row, text), close() */
  function picker(o, seed = "") {
    let text = seed,
      at = 0,
      input = null,
      list = [];
    const pick = i => {
      const x = list[i];
      if (!x) return;
      if (x.fill !== undefined && !x.run) {
        text = x.fill;
        input.value = text;
        at = 0;
        o.draw();
        input.focus();
        return;
      }
      o.choose(x, text);
    };
    const keys = e => {
      const to = { ArrowDown: at + 1, ArrowUp: at - 1 }[e.key];
      if (to !== undefined && list.length) {
        e.preventDefault();
        at = (to + list.length) % list.length;
        o.draw();
        const el = document.getElementById("cmd-" + at);
        if (el) el.scrollIntoView({ block: "nearest" });
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (!e.isComposing) pick(at);
      }
    };
    const view = () => {
      list = find(text);
      at = clamp(at, 0, Math.max(0, list.length - 1));
      return [
        h(
          "div",
          { class: "cmd-in", key: "in" },
          icon("search"),
          h("input", {
            class: "field",
            role: "combobox",
            "aria-expanded": "true",
            "aria-controls": "cmd-list",
            "aria-autocomplete": "list",
            "aria-activedescendant": list.length ? "cmd-" + at : null,
            "aria-label": "Jump anywhere, log anything",
            placeholder: "water 500, bench 80x5, focus 50, a page or a date",
            autocomplete: "off",
            autocapitalize: "off",
            spellcheck: "false",
            enterkeyhint: "go",
            maxlength: 600,
            "data-focus": true,
            value: text,
            ref: el => {
              input = el;
            },
            oninput: e => {
              text = e.currentTarget.value;
              at = 0;
              o.draw();
            },
            onkeydown: keys,
          }),
          h("button", { class: "ib", "aria-label": "Close", onclick: () => o.close() }, icon("x")),
        ),
        list.length
          ? h(
              "ul",
              { class: "cmd-l", id: "cmd-list", role: "listbox", "aria-label": "Results", key: "l" },
              list.map((x, i) =>
                h(
                  "li",
                  {
                    role: "option",
                    id: "cmd-" + i,
                    key: x.id,
                    "aria-selected": String(i === at),
                    class: i === at ? "on" : null,
                    onpointermove: () => {
                      if (at !== i) {
                        at = i;
                        o.draw();
                      }
                    },
                    onclick: () => pick(i),
                  },
                  icon(x.icon),
                  h("span", { class: "clip" }, x.label),
                  h("small", { class: "clip num" }, x.sub || ""),
                ),
              ),
            )
          : h(
              "p",
              { class: "muted", key: "no", style: "padding:14px 18px 18px" },
              "Nothing matches. Try a page, a date, water 500 or a plan like gym at 7.",
            ),
      ];
    };
    return {
      view,
      clear() {
        text = "";
        at = 0;
        if (input) {
          input.value = "";
          input.focus();
        }
      },
    };
  }
  let open = null;
  function show(seed = "") {
    if (open) {
      open.close();
      return;
    }
    const p = picker(
      {
        draw: () => open.draw(),
        close: () => open.close(),
        choose: x => {
          open.close();
          x.run();
        },
      },
      seed,
    );
    open = sheet("Jump anywhere, log anything", () => p.view(), {
      bare: true,
      closed: () => {
        open = null;
      },
    });
  }
  /* For the app's quick-add box, which only looks things up: does the same thing here and says what happened */
  function run(text, id) {
    const was = [ui.page, ui.day];
    ui.page = "today";
    ui.day = D.today();
    let x;
    try {
      x = find(text).find(r => r.id === id && r.run);
    } finally {
      [ui.page, ui.day] = was;
    }
    if (!x) return { say: "That has changed meanwhile. Please try again.", show: false };
    const now = () => [location.hash, Sheets.length, !!ui.plan].join(),
      then = now();
    said = "";
    x.run();
    return { say: said || x.label, show: /^(?:p-|g-|day$|dweek$|find$)/.test(id) || now() !== then };
  }
  return {
    find,
    show,
    picker,
    run,
    get open() {
      return !!open;
    },
  };
})();
/* Used by the W key and the command bar: the Water card may be out of sight, so say what happened */
const logWater = (ml, k = D.today()) => {
  const met = waterMet(k),
    x = addWater(ml, k);
  Wave.slosh(ml);
  toast(
    !met && waterMet(k) ? "Water goal met" : `Added ${U.water(ml)}. ${U.water(waterOn(k))} of ${U.water(waterGoal(k))}`,
    { undo: x },
  );
};
const shortcutSheet = () =>
  sheet("Keyboard shortcuts", () =>
    h(
      "div",
      { class: "stack", style: "gap:14px" },
      shortcutList(),
      h(
        "p",
        { class: "muted small", style: "text-wrap:pretty" },
        "On the full timeline and in Week, arrow keys move the block you have selected, Space ticks it and Enter edits it. You can turn the single keys off in Settings.",
      ),
    ),
  );

/* When a key press takes away the very thing that had the focus, such as a deleted block, the focus goes
   to what comes next, and not back to the top of the page */
const KeepFocus = (() => {
  const CAN = 'button:not([disabled]),input:not([disabled]),textarea,a[href],[tabindex="0"]',
    reach = root => [...root.querySelectorAll(CAN)].filter(x => x.tabIndex >= 0),
    lost = () => !document.activeElement || document.activeElement === document.body;
  let was = null;
  const check = () => {
    if (!was || was.el.isConnected) return;
    const { all, up, at, home } = was;
    was = null;
    if (!lost()) return;
    /* where the focus was. A dialog that is just closing counts for nothing. */
    const root = home.isConnected ? home : Sheets.length ? Sheets[Sheets.length - 1].el : $("main"),
      near = up.find(p => p.isConnected && root && root !== p && root.contains(p) && all.some(x => p.contains(x)));
    const left = near ? all.map((x, i) => [x, i]).filter(([x]) => near.contains(x) && x.getClientRects().length) : [],
      last = left[left.length - 1],
      /* the one before is the whole block, not the last button in it */
      next = left.find(([, i]) => i > at) || (last && left.find(([x]) => x.contains(last[0]))),
      to = next ? next[0] : root && root.querySelector("h1,button");
    if (to) to.focus();
  };
  const note = e => {
    check();
    let el = document.activeElement;
    if (openMenu && !$("main")?.contains(el) && openMenu.anchor) el = openMenu.anchor;
    was = null;
    if (lost() || (typing(el) && e.key !== "Enter" && e.key !== "Escape")) return;
    const root = el.closest("dialog") || $("main"),
      up = [];
    if (!root) return;
    for (let p = el.parentElement; p && p !== root; p = p.parentElement) up.push(p);
    const all = reach(root);
    was = { el, up, all, home: root, at: all.findLastIndex(x => x === el || x.compareDocumentPosition(el) & 4) };
  };
  addEventListener("keydown", note, true);
  addEventListener("keydown", () => setTimeout(check, 0));
  addEventListener(
    "keyup",
    () => {
      setTimeout(check, 0);
      setTimeout(check, 230); /* a note goes a moment after its button was pressed */
    },
    true,
  );
})();

/* Single keys do nothing while something is being typed, a dialog or a menu is open, or a modifier is held */
addEventListener("keydown", e => {
  if (!S().profile.created) return;
  const key = e.key.toLowerCase(),
    mod = e.ctrlKey || e.metaKey;
  if (mod && !e.altKey && key === "k") {
    e.preventDefault();
    if (Cmd.open || !Sheets.length) {
      if (openMenu) openMenu.close();
      Cmd.show();
    }
    return;
  }
  if (mod && !e.altKey && (key === "z" || key === "y") && !typing(document.activeElement) && !Sheets.length) {
    e.preventDefault();
    if (key === "y" || e.shiftKey) {
      const x = Store.redo();
      toast(!x ? "Nothing to redo" : x.kept ? KEPT : `Redid: ${x.label}`);
    } else undoLast();
    return;
  }
  /* The timeline hears Escape itself while the focus is in it */
  if (key === "escape" && ui.page === "today" && ui.plan && !ui.drag && !Sheets.length && !openMenu) {
    if (!e.defaultPrevented) closePlan();
    return;
  }
  if (
    mod ||
    e.altKey ||
    e.repeat ||
    e.defaultPrevented ||
    !S().settings.keys ||
    typing(document.activeElement) ||
    Sheets.length ||
    openMenu ||
    document.body.classList.contains("dragging")
  )
    return;
  const near = (ui.page === "today" || ui.page === "week") && ui.day >= D.today() ? ui.day : D.today();
  const run = {
    n: () => newBlock(near),
    w: () => logWater(U.sip, ui.page === "today" && ui.day <= D.today() ? ui.day : D.today()),
    "?": shortcutSheet,
    f: () => {
      if (ui.page !== "focus") {
        go("focus");
        setTimeout(() => {
          const b = document.querySelector(".dial .btn.primary");
          if (b) b.focus({ preventScroll: true });
        }, 0);
        return;
      }
      const f = Focus.cur();
      if (!f) startFocus();
      else if (f.running) Focus.pause();
      else Focus.resume();
    },
  }[e.key.length === 1 ? key : ""];
  if (run) {
    e.preventDefault();
    run();
    return;
  }
  if (/^[1-9]$/.test(e.key)) {
    const p = PAGES[+e.key - 1];
    if (p && Pages[p[0]]) {
      e.preventDefault();
      go(p[0]);
    }
  }
});
