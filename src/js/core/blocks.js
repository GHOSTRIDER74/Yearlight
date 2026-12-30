/* ==================================================================
   DOMAIN: blocks, water, habits, workouts and the day score
   ================================================================== */
const S = () => Store.s;
const dayRec = k => S().days[k] || {};

/* ---- blocks. A repeating block exists only as a rule until a day of it is touched;
        then that day is stored under the id "rule@day". ---- */
const blockIndex = memo(() => {
  const m = new Map();
  for (const b of Object.values(S().blocks)) {
    if (b.gone) continue;
    if (!m.has(b.day)) m.set(b.day, []);
    m.get(b.day).push(b);
  }
  return m;
});
const repeatHits = (r, k) => k >= r.from && (!r.until || k <= r.until) && Parser.matches(r, k);
const fromRepeat = (r, k) => ({
  id: `${r.id}@${k}`,
  title: r.title,
  day: k,
  start: r.start,
  end: r.end,
  done: false,
  rid: r.id,
});
const blocksOn = memo(k => {
  const out = (blockIndex().get(k) || []).slice();
  for (const r of Object.values(S().repeats))
    if (repeatHits(r, k) && !S().blocks[`${r.id}@${k}`]) out.push(fromRepeat(r, k));
  return out.sort((a, b) => a.start - b.start || a.end - b.end || (a.id < b.id ? -1 : 1));
});
const getBlock = id => {
  const b = S().blocks[id];
  if (b) return b.gone ? null : b;
  const i = id.indexOf("@");
  if (i < 0) return null;
  const r = S().repeats[id.slice(0, i)],
    k = id.slice(i + 1);
  return r && D.valid(k) && repeatHits(r, k) ? fromRepeat(r, k) : null;
};
const putBlock = (t, id, patch) => {
  const b = getBlock(id);
  if (!b) return;
  const n = { ...b, ...patch };
  if (n.day !== b.day && b.rid && !b.orig) n.orig = b.day;
  t.set("blocks", id, n);
};
const dropBlock = (t, id) => {
  const b = getBlock(id);
  if (!b) return;
  if (b.rid && S().repeats[b.rid]) t.set("blocks", id, { ...b, gone: true });
  else t.del("blocks", id);
};
const addBlock = (t, x) => {
  const id = uid();
  if (x.repeat) {
    t.set("repeats", id, { id, title: x.title, start: x.start, end: x.end, from: x.day, ...x.repeat });
    return `${id}@${x.day}`;
  }
  t.set("blocks", id, { id, title: x.title, day: x.day, start: x.start, end: x.end, done: false });
  return id;
};
/* Ends a series from day k on. Days already ticked stay as they were. */
const endRepeat = (t, rid, k) => {
  const r = S().repeats[rid];
  if (!r) return;
  for (const b of Object.values(S().blocks))
    if (b.rid === rid && (b.orig || b.day) >= k && !b.done) t.del("blocks", b.id);
  if (k <= r.from) t.del("repeats", rid);
  else t.set("repeats", rid, "until", D.add(k, -1));
};
/* Rewrites a series from one of its days on, or from the start date that was typed. Days already ticked or deleted stay so. */
const changeSeries = (t, b, x) => {
  const r = S().repeats[b.rid];
  const moved = x.day !== b.day,
    from = moved ? x.day : b.orig || b.day,
    kept = Object.values(S().blocks)
      .filter(o => o.rid === b.rid && (o.done || o.gone) && (o.orig || o.day) >= from)
      .map(o => o.orig || o.day);
  endRepeat(t, b.rid, from);
  if (b.done && !moved) t.set("blocks", b.id, { ...b, title: x.title, start: x.start, end: x.end });
  if (!x.repeat) {
    if (!b.done || moved) addBlock(t, x);
    return;
  }
  const id = addBlock(t, x).split("@")[0];
  if (r && r.ics) t.set("repeats", id, "ics", r.ics); /* so importing its calendar file again finds the newest piece */
  for (const k of kept) dropBlock(t, `${id}@${k}`);
};
const dropSeries = (t, b) => {
  endRepeat(t, b.rid, b.orig || b.day);
  if (b.done) t.del("blocks", b.id);
};
/* Turns one block into a series. A tick stays with its day. */
const startSeries = (t, b, x) => {
  const id = addBlock(t, x);
  if (b.ics) t.set("repeats", id.split("@")[0], "ics", b.ics);
  if (b.done && !getBlock(id)) return;
  t.del("blocks", b.id);
  if (b.done) putBlock(t, id, { done: true, doneAt: b.doneAt });
};
const parseCtx = day => {
  const s = S().settings;
  return { today: D.today(), now: Clock.min(), day: day || D.today(), set: s, busy: blocksOn };
};
const putParsed = (t, items) => {
  let n = Date.now();
  for (const it of items)
    if (it.later) {
      const id = uid();
      t.set("later", id, { id, title: it.title, len: it.len, order: n++ });
    } else {
      const id = addBlock(t, it);
      if (!it.repeat && it.day < D.today()) putBlock(t, id, { done: true, doneAt: Clock.ms() });
    }
};
const addParsed = items =>
  act(items.length === 1 ? `Added ${items[0].title}` : `Added ${items.length} items`, t => putParsed(t, items));

/* ---- water ---- */
const waterOn = k => sum(dayRec(k).water || [], w => w.ml);
const waterGoal = k => dayRec(k).goal || S().settings.water;
const waterMet = k => waterOn(k) >= waterGoal(k) - 0.5;
const addWater = (ml, k = D.today()) =>
  act(`Added ${U.water(ml)}`, t => {
    if (!dayRec(k).goal) t.set("days", k, "goal", S().settings.water); /* so a new goal never rewrites old days */
    t.set("days", k, "water", (dayRec(k).water || []).concat({ ml, at: Clock.ms() }));
  });
const waterStreak = memo(today => {
  let n = waterMet(today) ? 1 : 0;
  for (let k = D.add(today, -1); waterMet(k); k = D.add(k, -1)) n++;
  return n;
});

