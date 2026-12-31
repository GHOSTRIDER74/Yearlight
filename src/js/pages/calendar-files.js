/* ==================================================================
   CALENDAR FILES: the import preview and the export choices
   ================================================================== */
const CalendarFiles = (() => {
  /* Everything here that came from a calendar file, under the event it came from */
  const known = memo(() => {
    const m = new Map(),
      at = ics => {
        const [uid, key] = Ics.splitId(ics);
        if (!m.has(uid)) m.set(uid, { reps: [], blks: new Map() });
        return [m.get(uid), key];
      };
    for (const r of Object.values(S().repeats))
      if (r.ics) {
        const [x, key] = at(r.ics);
        x.reps.push({ key, r });
      }
    for (const b of Object.values(S().blocks))
      if (b.ics) {
        const [x, key] = at(b.ics);
        x.blks.set(key, b);
      }
    return m;
  });
  /* The same for one event. A file this planner wrote names its own blocks and repeats, which are found by their id. */
  const find = uid => {
    const m = known().get(uid) || { reps: [], blks: new Map() },
      id = uid.endsWith(Ics.OWN) ? uid.slice(0, -Ics.OWN.length) : "",
      own = list =>
        id && Object.hasOwn(list, id) ? list[id] : null /* the id comes from the file: it may be "constructor" */,
      r = own(S().repeats),
      b = own(S().blocks);
    return {
      reps: r && r.ics !== uid ? m.reps.concat({ key: "", r }) : m.reps,
      blks: b && b.ics !== uid ? new Map([...m.blks, ["", b]]) : m.blks,
    };
  };
  /* The stored days of each repeat. Looking through every block once for each repeat took seconds with a big calendar. */
  const daysOfRepeat = memo(() => {
    const m = new Map();
    for (const b of Object.values(S().blocks))
      if (b.rid) {
        if (!m.has(b.rid)) m.set(b.rid, []);
        m.get(b.rid).push(b);
      }
    return m;
  });
  const live = b => !!(b.rid && S().repeats[b.rid]);
  const lastHit = r => {
    if (!r.until) return null;
    let k = r.until;
    for (let i = 0; i < 6 && !Parser.matches(r, k); i++) k = D.add(k, -1);
    return k;
  };
  const firstHit = r => {
    let k = r.from;
    for (let i = 0; i < 6 && !Parser.matches(r, k); i++) k = D.add(k, 1);
    return k;
  };
  const dayName = k =>
    `${D.dd(k)}, ${D.short(k)}${k.slice(0, 4) === D.today().slice(0, 4) ? "" : ", " + k.slice(0, 4)}`;
  const blockText = b => `${dayName(b.day)}, ${D.span(b.start, b.end)}`;
  const repText = r =>
    `${repeatText(r)}, ${D.span(r.start, r.end)}, from ${dayName(r.from)}${r.until ? ` to ${dayName(lastHit(r))}` : ""}`;

  let serial = 0;
  const newId = () => uid() + (serial++).toString(36); /* thousands may be made in one instant */

  /* What importing one event would do here: { state, ops, was }. Nothing is changed yet.
     The file decides about names, days and hours. A tick given here is never taken away, and days before ev.from stay. */
  function plan(ev) {
    const ops = [],
      set = (kind, id, v) => ops.push([kind, id, v]);
    let uid = ev.uid,
      have = find(uid),
      was = "",
      inside = false;
    if (ev.part && ev.repeats[0]) {
      /* Only a stretch of a series was written. If the whole series is still here, the stretch belongs to it. */
      const x = find(ev.part),
        a = ev.repeats[0],
        whole = x.reps.find(({ r }) => r.from <= a.from && (!r.until || lastHit(r) >= lastHit(a)));
      if (whole) {
        uid = ev.part;
        have = { reps: [whole], blks: x.blks };
        inside = true;
      }
    }
    const found = have.reps.length + have.blks.size > 0,
      seen = new Set(),
      keys = new Set(ev.over); /* a day that is over is still in the file, and may have been put off here */
    const mark = key => Ics.idOf(uid, key);
    const daysAfter = (rid, k) => (daysOfRepeat().get(rid) || []).filter(b => b.id.slice(b.id.indexOf("@") + 1) >= k);
    const stop = (r, k) => {
      for (const b of daysAfter(r.id, k)) if (!b.done) set("blocks", b.id);
      if (r.from >= k) set("repeats", r.id);
      else set("repeats", r.id, { ...r, until: D.add(k, -1) });
    };

    for (const rep of ev.repeats) {
      const rule = { title: rep.title, type: rep.type, start: rep.start, end: rep.end };
      if (rep.type === "days") rule.days = rep.days;
      const same = have.reps.filter(x => x.key === rep.key).sort((a, b) => (a.r.from > b.r.from ? -1 : 1)),
        old = same.length ? same[0].r : null,
        make = () => {
          const id = newId();
          set("repeats", id, {
            id,
            ...rule,
            from: rep.from,
            ...(rep.until ? { until: rep.until } : {}),
            ics: mark(rep.key),
          });
          return id;
        };
      for (const x of same) seen.add(x.r);
      let id = old && old.id,
        fresh = !old;
      const kept = new Set();
      if (!old) id = make();
      else {
        const like =
          old.title === rep.title &&
          old.start === rep.start &&
          old.end === rep.end &&
          Ics.daysOf(old).join() === Ics.daysOf(rep).join();
        if (!like) {
          was = was || repText(old);
          if (inside || old.from >= rep.from) {
            const { days, ...rest } = old;
            set("repeats", id, {
              ...rest,
              ...rule,
              ...(inside ? {} : { from: rep.from, until: rep.until || undefined }),
            });
          } else {
            /* The days so far stay as they were, and the new hours begin with this import */
            for (const b of daysAfter(old.id, rep.from))
              if (b.done || (b.gone && !b.ics)) kept.add(b.id.slice(b.id.indexOf("@") + 1));
            stop(old, rep.from);
            id = make();
            fresh = true;
          }
        } else if (!inside) {
          const a = firstHit(old),
            from = rep.first > a || a > rep.from ? rep.from : old.from;
          if (from !== old.from || lastHit(old) !== lastHit(rep)) {
            was = was || repText(old);
            if (rep.until) for (const b of daysAfter(id, D.add(rep.until, 1))) if (!b.done) set("blocks", b.id);
            set("repeats", id, { ...old, from, until: rep.until || undefined });
          }
        }
      }
      /* An earlier piece of the same series, from a change made here, ends where the series from the file begins */
      if (!inside)
        for (const { r } of same.slice(1))
          if (!r.until || lastHit(r) >= rep.from) {
            was = was || repText(r);
            for (const b of daysAfter(r.id, rep.from)) if (b.done) kept.add(b.id.slice(b.id.indexOf("@") + 1));
            stop(r, rep.from);
          }
      for (const k of kept)
        if (Parser.matches(rep, k) && (!rep.until || k <= rep.until) && (fresh || !S().blocks[`${id}@${k}`]))
          set("blocks", `${id}@${k}`, { ...rule, id: `${id}@${k}`, day: k, done: false, rid: id, gone: true });
      const named = new Set();
      for (const [k, d] of Object.entries(rep.odd)) {
        named.add(d.key);
        keys.add(d.key);
        const bid = `${id}@${k}`,
          cur = fresh ? null : S().blocks[bid];
        if (kept.has(k) || (cur && cur.done) || (d.done && !fresh)) continue;
        const b = {
          id: bid,
          title: d.title || rep.title,
          day: d.day || k,
          start: d.start ?? rep.start,
          end: d.end ?? rep.end,
          done: !!d.done,
          rid: id,
          ics: mark(d.key),
        };
        if (b.day !== k) b.orig = k;
        if (d.gone) b.gone = true;
        if (d.sent) b.sent = true;
        if (cur && !!cur.gone === !!b.gone && (b.gone || alike(cur, b))) continue;
        if (cur && !cur.gone) was = was || blockText(cur);
        set("blocks", bid, b);
      }
      /* A day the file used to change, and now leaves to the rule again */
      if (!fresh && !inside)
        for (const b of daysAfter(id, rep.from))
          if (b.ics && !b.done) {
            const [base, key] = Ics.splitId(b.ics);
            if (base === uid && !named.has(key)) set("blocks", b.id);
          }
    }

    for (const b of ev.blocks) {
      keys.add(b.key);
      const old = have.blks.get(b.key),
        { key, orig, ...x } = b;
      if (old) {
        if (!old.gone && alike(old, b)) continue;
        if (!old.gone) was = was || blockText(old);
        const { gone, ...n } = old;
        Object.assign(n, { title: b.title, day: b.day, start: b.start, end: b.end });
        if (live(n) && !n.orig && n.day !== old.id.slice(old.id.indexOf("@") + 1))
          n.orig = old.id.slice(old.id.indexOf("@") + 1);
        set("blocks", old.id, n);
        continue;
      }
      /* It was made into a series here, so it stays one */
      const turned = !b.key && !ev.repeats.length && have.reps.find(y => y.key === "");
      if (turned) {
        seen.add(turned.r);
        continue;
      }
      const home = orig && have.reps.find(y => repeatHits(y.r, orig));
      if (home) {
        const id = `${home.r.id}@${orig}`,
          cur = S().blocks[id];
        if (cur && (cur.done || (!cur.gone && alike(cur, b)))) continue;
        was = was || blockText(getBlock(id) || { ...home.r, day: orig });
        set("blocks", id, {
          ...x,
          id,
          done: false,
          rid: home.r.id,
          ics: mark(key),
          ...(b.day !== orig ? { orig } : {}),
        });
        continue;
      }
      const id = newId();
      set("blocks", id, { id, done: false, ...x, ics: mark(key) });
    }

    for (const g of ev.gone) {
      const b = have.blks.get(g.key),
        home = have.reps.find(y => repeatHits(y.r, g.day)),
        cur = b || (home && getBlock(`${home.r.id}@${g.day}`));
      if (!cur || cur.done || cur.gone) continue;
      was = was || blockText(cur);
      set("blocks", cur.id, live(cur) ? { ...cur, gone: true, ics: mark(g.key) } : undefined);
    }
    /* What an earlier import made and the file no longer has. A file with only some days of a series says nothing about the rest. */
    if (!ev.partial && !inside) {
      for (const { r } of have.reps)
        if (!seen.has(r) && (!r.until || lastHit(r) >= ev.from)) {
          was = was || repText(r);
          stop(r, r.from > ev.from ? r.from : ev.from);
        }
      for (const [key, b] of have.blks)
        if (!keys.has(key) && !live(b) && !b.done && !b.gone && b.day >= ev.from && (!ev.to || b.day <= ev.to)) {
          was = was || blockText(b);
          set("blocks", b.id);
        } else if (live(b) && !keys.has(key) && !b.done && !b.gone && b.orig < ev.from && b.day >= ev.from) {
          /* A day that is over by the rule, but was moved ahead, and the file has dropped it. It must not come back as it was. */
          was = was || blockText(b);
          set("blocks", b.id, { ...b, gone: true });
        }
    }
    const state = ops.length ? (!found ? "new" : ev.cancel ? "remove" : "change") : found ? "same" : "none";
    return { state, ops, was };
  }
  const alike = (a, b) => a.title === b.title && a.day === b.day && a.start === b.start && a.end === b.end;

  /* Everything in one step, so one undo takes it all back. What comes from the file passes the same check as any other file. */
  function bring(events, label) {
    const ops = events.flatMap(ev => plan(ev).ops),
      raw = { blocks: {}, repeats: {} };
    for (const [kind, id, v] of ops) if (v) raw[kind][id] = v;
    const clean = sanitize({ ...blankState(), ...raw });
    return act(label, t => {
      for (const [kind, id, v] of ops) {
        if (!v) t.del(kind, id);
        else if (clean[kind][id]) t.set(kind, id, clean[kind][id]);
      }
    });
  }

  /* ---- the preview ---- */
  const when = ev => {
    const main = ev.repeats.filter(r => !r.key.endsWith("~2")),
      l = ev.blocks.filter(b => !b.key.endsWith("~2"));
    if (main.length) return cap(main.slice(0, 2).map(repText).join("; then ") + (main.length > 2 ? "; and so on" : ""));
    if (!l.length) return ev.blocks.length ? blockText(ev.blocks[0]) : "";
    if (l.length === 1) return ev.allDay ? dayName(l[0].day) : blockText(l[0]);
    return `${l.length} days, the first ${blockText(l[0])}, the last ${dayName(l[l.length - 1].day)}`;
  };
  const NOTE = {
    first: () => "It lasts several days. Only the first one is added.",
    long: () => "It lasts longer than a day, so only its start is added, as 15 minutes.",
    zero: () => "It has no length in the file, so it gets 15 minutes.",
    split: () => "It goes past midnight, so it becomes two blocks, one on each day.",
    shift: () => "The clocks change on other days there than here, so its hour here changes with them.",
    window: ev => `Added up to ${dayName(ev.to)}. Import the file again later for more.`,
    zone: ev => `Its time zone, “${ev.lost.slice(0, 60)}”, is not known here, so its hours are taken as written.`,
  };
  const GROUPS = [
    ["change", "Changed since the last import"],
    ["remove", "Cancelled, so they would be removed here"],
    ["repeat", "Repeating"],
    ["days", "Repeating, each day as a block of its own"],
    ["once", "Once"],
    ["allday", "All day"],
  ];
  /* "~2" marks the part after midnight. More than one day without a rule the planner knows, like every two weeks. */
  const kindOf = ({ state, ev }) =>
    state !== "new"
      ? state
      : ev.repeats.length
        ? "repeat"
        : ev.allDay
          ? "allday"
          : ev.blocks.filter(b => !b.key.endsWith("~2")).length > 1
            ? "days"
            : "once";

  function preview(text, name) {
    const off = new Set() /* what was unticked, also when the file is read again */,
      shown = {};
    let got = null,
      items = [],
      same = 0,
      skipped = [],
      part = 0,
      err = "",
      past = null,
      turn = 0,
      gen = -1;
    const sort = () => {
      /* again after any change, as another tab may have imported the same file */
      gen = Store.gen;
      const all = got.events.map(ev => ({ ev, ...plan(ev) })),
        dead = all.filter(x => x.state === "none" || (x.state === "same" && x.ev.cancel));
      items = all.filter(x => /^(new|change|remove)$/.test(x.state));
      same = all.filter(x => x.state === "same" && !x.ev.cancel).length;
      skipped = got.skipped.concat(
        dead.length ? { why: "It was cancelled", n: dead.length, titles: dead.slice(0, 20).map(x => x.ev.title) } : [],
      );
    };
    const load = () => {
      const mine = ++turn;
      got = null;
      part = 0;
      if (past === null)
        past = /^PRODID[^\r\n]*yearlight/im.test(text.slice(0, 2000)); /* a file from here comes back whole */
      const o = { today: D.today(), past, allDay: Math.min(1425, S().settings.wake) };
      Ics.readSlowly(text, o, x => {
        if (mine !== turn) return false;
        if (x - part > 0.05) {
          part = x;
          s.draw();
        }
        return true;
      })
        .then(x => {
          if (mine !== turn || !x) return;
          if (x.error) err = x.error;
          else {
            got = x;
            sort();
          }
          s.draw();
        })
        .catch(() => {
          if (mine !== turn) return;
          err = "Something in this file could not be read, so nothing was changed.";
          s.draw();
        });
    };
    const flip = (list, on) => {
      for (const x of list) {
        if (on) off.delete(x.ev.uid);
        else off.add(x.ev.uid);
      }
      s.draw();
    };
    const box = (on, label, set) =>
      h("input", { type: "checkbox", checked: on, "aria-label": label, onchange: e => set(e.currentTarget.checked) });
    const row = x =>
      h(
        "li",
        { key: x.ev.uid },
        h(
          "label",
          { class: "row cal-row" },
          box(!off.has(x.ev.uid), x.ev.title, on => flip([x], on)),
          h(
            "span",
            { class: "cal-t" },
            h("b", x.ev.title),
            h("span", { class: "muted small num" }, when(x.ev)),
            x.was && h("span", { class: "muted small num" }, `Here it is ${x.was}`),
            x.state === "change" &&
              !x.was &&
              h("span", { class: "muted small" }, "Some of its days are new or different."),
            x.ev.notes.filter(n => NOTE[n]).map(n => h("span", { class: "muted small", key: n }, NOTE[n](x.ev))),
          ),
        ),
      );
    const group = ([id, title]) => {
      const list = items.filter(x => kindOf(x) === id),
        max = shown[id] || 60;
      if (!list.length) return null;
      return h(
        "section",
        { key: id, "aria-label": title },
        h(
          "label",
          { class: "row cal-row" },
          box(
            list.every(x => !off.has(x.ev.uid)),
            `All in ${title}`,
            on => flip(list, on),
          ),
          h("h3", `${title}, ${list.length}`),
        ),
        id === "allday" &&
          h(
            "p",
            { class: "muted small" },
            `The planner has no all-day blocks, so each becomes 15 minutes at ${D.time(Math.min(1425, S().settings.wake))}, when you wake up.`,
          ),
        h("ul", { class: "cal-l" }, list.slice(0, max).map(row)),
        list.length > max &&
          h(
            "button",
            {
              class: "btn sm",
              onclick: e => {
                const l = e.currentTarget.previousSibling;
                shown[id] = max + 200;
                s.draw();
                l.children[max].querySelector("input").focus();
              },
            },
            `Show more, ${list.length - max} left`,
          ),
      );
    };
    const done = me => {
      const on = items.filter(x => !off.has(x.ev.uid)),
        n = k => on.filter(x => x.state === k).length,
        said = listText(
          [
            n("new") && `added ${n("new")}`,
            n("change") && `changed ${n("change")}`,
            n("remove") && `removed ${n("remove")}`,
          ].filter(Boolean),
        ),
        x = bring(
          on.map(y => y.ev),
          `Imported ${plural(on.length, "event")}`,
        );
      me.close();
      toast(x ? `${cap(said)} from the calendar file` : "Nothing had to change", { undo: x || undefined });
    };
    const body = me => {
      if (err) return h("p", { class: "err", role: "alert" }, err);
      if (!got)
        return h(
          "div",
          { class: "stack", style: "gap:16px" },
          h("p", { class: "muted num", role: "status" }, `Reading the file, ${Math.round(part * 100)}%`),
          h("p", { class: "muted small" }, "A big file takes a few seconds. Nothing is added until you say so."),
          h(
            "div",
            { class: "row" },
            h("span", { class: "sp" }),
            h("button", { class: "btn quiet", onclick: () => me.close() }, "Cancel"),
          ),
        );
      if (gen !== Store.gen) sort();
      const n = items.filter(x => !off.has(x.ev.uid)).length;
      return h(
        "div",
        { class: "stack", style: "gap:16px" },
        h(
          "p",
          { class: "muted", style: "text-wrap:pretty" },
          `${name ? name + ". " : ""}${got.name && !got.ours ? `The calendar is called ${got.name}. ` : ""}Names and hours are brought in${got.zone ? `, shown on the clock of ${got.zone.replace(/_/g, " ")}` : ""}. Places, notes, guests and alarms stay in the file.`,
        ),
        pref(
          "Also add what is over",
          toggle("Also add what is over", past, v => {
            past = v;
            load();
            s.draw();
          }),
          got.ours
            ? "Days before today, with their ticks."
            : "Days before today, up to 5 years back for repeats. Single blocks are ticked as done.",
        ),
        got.skipped.some(x => /^The file holds more/.test(x.why)) &&
          h(
            "p",
            { style: "text-wrap:pretty" },
            "This file holds more than can be read in one go, so only a part of it is here. For the rest, export a shorter time from your calendar.",
          ),
        same > 0 &&
          h("p", { class: "num" }, `${plural(same, "event")} ${same === 1 ? "is" : "are"} already here and unchanged.`),
        !items.length && h("p", same ? "There is nothing new to add." : "There is nothing to add from this file."),
        GROUPS.map(group),
        skipped.length > 0 &&
          h(
            "details",
            { key: "skip", open: !items.length || null },
            h("summary", `Left out, ${sum(skipped, x => x.n)}`),
            h(
              "ul",
              { class: "cal-l" },
              skipped.map(x =>
                h(
                  "li",
                  { key: x.why },
                  h("b", { class: "num" }, `${x.why}: ${x.n}`),
                  x.titles.length > 0 &&
                    h(
                      "p",
                      { class: "muted small" },
                      x.titles.join(", ") + (x.n > x.titles.length ? `, and ${x.n - x.titles.length} more` : ""),
                    ),
                ),
              ),
            ),
          ),
        h(
          "div",
          { class: "row" },
          h("span", { class: "sp" }),
          h("button", { class: "btn quiet", onclick: () => me.close() }, "Cancel"),
          h(
            "button",
            { class: "btn primary num", disabled: !n, onclick: () => done(me) },
            n ? `Import ${plural(n, "event")}` : "Import",
          ),
        ),
      );
    };
    const s = sheet("Import from a calendar", body, { wide: true, closed: () => turn++ });
    load();
    return s;
  }

  let bad = "";
  function pickFile(e) {
    const el = e.currentTarget,
      f = el.files[0];
    if (!f) return;
    const fail = text => {
      bad = text;
      render();
      say(text);
    };
    bad = "";
    if (f.size > Ics.LIMIT.bytes) fail("This file is too big to read safely, so nothing was changed.");
    else {
      const r = new FileReader();
      r.onload = () => {
        let text;
        try {
          text = Ics.decode(r.result);
        } catch (x) {
          fail("This file could not be read, so nothing was changed.");
          return;
        }
        preview(text, f.name);
        render();
      };
      r.onerror = () => fail("The browser could not read that file, so nothing was changed.");
      r.readAsArrayBuffer(f);
    }
    el.value = "";
  }

  /* ---- writing a file ---- */
  function exportSheet() {
    const f = { what: "next", from: D.today(), to: D.add(D.today(), 30), theirs: false };
    let last = "",
      out = null;
    const make = () => {
      const o = {
        from: f.what === "all" ? null : f.what === "next" ? D.today() : f.from,
        to: f.what === "range" ? f.to : null,
        theirs: f.theirs,
        now: Clock.ms(),
      };
      const k = JSON.stringify([o.from, o.to, o.theirs, Store.gen]);
      if (k !== last) out = Ics.write(S(), o);
      last = k;
      return out;
    };
    const date = (key, label) =>
      h(
        "label",
        { class: "lab" },
        label,
        h("input", {
          class: "field",
          type: "date",
          required: true,
          value: f[key],
          onchange: e => {
            if (!D.valid(e.currentTarget.value)) return;
            f[key] = e.currentTarget.value;
            if (f.to < f.from) f[key === "from" ? "to" : "from"] = f[key];
            s.draw();
          },
        }),
      );
    const s = sheet("Export to a calendar", me => {
      const x = make(),
        n = x.blocks + x.repeats;
      return h(
        "div",
        { class: "stack", style: "gap:16px" },
        seg(
          "Which days",
          f.what,
          [
            ["next", "From today on"],
            ["all", "Everything"],
            ["range", "Choose days"],
          ],
          v => {
            f.what = v;
            me.draw();
          },
        ),
        f.what === "range" && h("div", { class: "grid2" }, date("from", "From"), date("to", "To")),
        (x.theirs > 0 || f.theirs) &&
          pref(
            "Also what came from a calendar",
            toggle("Also what came from a calendar", f.theirs, v => {
              f.theirs = v;
              me.draw();
            }),
            "If you add the file to the calendar it came from, those events will be there twice.",
          ),
        h(
          "p",
          { class: "num", role: "status" },
          n
            ? `${listText([x.blocks && plural(x.blocks, "single block"), x.repeats && plural(x.repeats, "repeat")].filter(Boolean))} will be in the file.`
            : "There is nothing to write for these days.",
        ),
        h(
          "p",
          { class: "muted small", style: "text-wrap:pretty" },
          "Only blocks are written. Habits, goals, workouts and your journal are not. The hours carry your time zone, so other calendars show them right.",
        ),
        h(
          "div",
          { class: "row" },
          h("span", { class: "sp" }),
          h("button", { class: "btn quiet", onclick: () => me.close() }, "Cancel"),
          h(
            "button",
            {
              class: "btn primary",
              disabled: !n,
              "data-focus": true,
              onclick: () => {
                download(`yearlight-calendar-${D.today()}.ics`, make().text, "text/calendar");
                me.close();
                saved("Saved the calendar file to your downloads");
              },
            },
            "Save the file",
          ),
        ),
      );
    });
    return s;
  }

  /* The part of Settings about calendar files */
  const card = () =>
    h(
      "section",
      { class: "card glass", key: "ics", "aria-label": "Calendar files" },
      h("div", { class: "card-h" }, h("h2", "Calendar files")),
      h(
        "p",
        { class: "muted", style: "margin-bottom:12px;text-wrap:pretty" },
        "Bring in events from Google Calendar, Outlook or Apple Calendar, or take your blocks there, with an .ics file. You see everything before it is added, and importing the same file again updates it.",
      ),
      h(
        "div",
        { class: "row wrap" },
        h(
          "label",
          { class: "btn filebtn" },
          icon("up2"),
          "Import .ics",
          h("input", { type: "file", accept: ".ics,.ical,text/calendar", class: "sr", onchange: pickFile }),
        ),
        h("button", { class: "btn", onclick: exportSheet }, icon("down2"), "Export .ics"),
      ),
      bad && h("p", { class: "err", role: "alert" }, bad),
    );
  return { card, plan, bring, preview, exportSheet };
})();
