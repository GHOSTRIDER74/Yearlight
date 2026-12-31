/* ==================================================================
   STORE: saving, loading, snapshots, undo and two tabs at once
   ================================================================== */
/* Equal in content; the order of keys does not matter */
const same = (a, b) => {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => same(v, b[i]));
  if (!isObj(a) || !isObj(b)) return false;
  return Object.keys({ ...a, ...b }).every(k => same(a[k], b[k]));
};
/* Applies one change (from -> to) to `cur`, which another tab may have changed in the meantime. Records and lists are
   joined piece by piece, so only what this change did is done or undone. Where both touched the same value, `mine` decides. */
function join(cur, from, to, mine) {
  const none = v => v === undefined,
    list = v => none(v) || Array.isArray(v),
    rec = v => none(v) || isObj(v);
  if (same(from, to) || same(cur, to)) return cur;
  if (same(cur, from)) return to;
  if (Array.isArray(cur) && list(from) && list(to)) return joinLists(cur, from || [], to || [], mine);
  if (isObj(cur) && rec(from) && isObj(to)) {
    const out = { ...cur };
    for (const k of Object.keys({ ...from, ...to })) {
      const v = join(cur[k], (from || {})[k], to[k], mine);
      if (none(v)) delete out[k];
      else out[k] = v;
    }
    return out;
  }
  return mine ? to : cur;
}
function joinLists(cur, from, to, mine) {
  const at = (l, v) => l.findIndex(x => same(x, v)),
    put = (l, v, i) => l.splice(i === to.length - 1 ? l.length : Math.min(i, l.length), 0, v);
  if ([cur, from, to].every(l => l.every(v => isObj(v) && v.id !== undefined))) {
    const find = (l, v) => l.find(x => x.id === v.id),
      out = [];
    for (const v of cur) {
      const f = find(from, v),
        t = find(to, v);
      if (f && t) out.push(join(v, f, t, mine));
      else if (!f || (!mine && !same(v, f))) out.push(v);
    }
    to.forEach((v, i) => {
      if (!find(from, v) && !find(cur, v)) put(out, v, i);
    });
    return out;
  }
  if (cur.length === from.length && from.length === to.length) return cur.map((v, i) => join(v, from[i], to[i], mine));
  const out = cur.slice(),
    came = to.slice();
  for (const v of from) {
    const i = at(came, v);
    if (i >= 0) came.splice(i, 1);
    else {
      const j = at(out, v);
      if (j >= 0) out.splice(j, 1);
    }
  }
  /* What carries a time happened once, however often it is told */
  const once = v => (v && typeof v === "object" ? v.at > 0 && at(out, v) >= 0 : out.includes(v));
  for (const v of came) if (!once(v)) put(out, v, to.indexOf(v));
  return out;
}

/* Where the copies live once they are safe there: IndexedDB, which has far more room than localStorage. The planner itself is
   never only in here, but for the changes of the last hours, which the browser may not have put on the disk yet. Every step
   may fail or hang (private windows, blocked storage, a damaged profile), so each has a time limit, and a copy counts as
   stored only after it was read back and found the same. */
function makeVault(name, idb, wait = 8000) {
  const STORES = ["heads", "texts"];
  let db = null;
  const soon = p => {
    let t;
    return Promise.race([
      p,
      new Promise((_, no) => {
        t = setTimeout(() => no(new Error("too slow")), wait);
      }),
    ]).finally(() => clearTimeout(t));
  };
  const open = () =>
    db ||
    (db = soon(
      new Promise((ok, no) => {
        const r = idb().open(name, 1);
        r.onupgradeneeded = () => STORES.forEach(s => r.result.createObjectStore(s));
        r.onsuccess = () => {
          const d = r.result;
          d.onversionchange = () => {
            d.close();
            db = null;
          };
          d.onclose = () => {
            db = null;
          };
          ok(d);
        };
        r.onerror = () => no(r.error);
        r.onblocked = () => no(new Error("blocked"));
      }),
    ).catch(e => {
      db = null; /* the next try starts afresh */
      throw e;
    }));
  const run = async (mode, fn) => {
    const d = await open();
    return soon(
      new Promise((ok, no) => {
        const t = d.transaction(STORES, mode, { durability: "strict" }),
          got = fn(t.objectStore("heads"), t.objectStore("texts"));
        t.oncomplete = () => ok(got.map(r => r.result));
        t.onabort = t.onerror = () => no(t.error || new Error("not stored"));
      }),
    );
  };
  const get = async k => (await run("readonly", (_, texts) => [texts.get(k)]))[0];
  const range = pre => IDBKeyRange.bound(pre, pre + "\uffff");
  return {
    get,
    /* The last saves, each with what it changed. They have no head, so they are never taken for a copy. Only those with a
       name that is wanted are read, the others come without a value. */
    async log(pre, want = () => true) {
      const found = new Map();
      const [ks] = await run("readonly", (_, texts) => {
        const all = texts.getAllKeys(range(pre));
        all.onsuccess = () => {
          for (const k of all.result.filter(want)) texts.get(k).onsuccess = e => found.set(k, e.target.result);
        };
        return [all];
      });
      return ks.map(k => [k, found.get(k)]);
    },
    note: (rows, gone) =>
      run("readwrite", (_, texts) => rows.map(([k, v]) => texts.put(v, k)).concat(gone.map(k => texts.delete(k)))),
    /* [[key, head]] without reading the copies themselves */
    async list() {
      const [ks, vs] = await run("readonly", heads => [heads.getAllKeys(), heads.getAll()]);
      return ks.map((k, i) => [k, vs[i]]);
    },
    async put(k, head, text) {
      await run("readwrite", (heads, texts) => [heads.put(head, k), texts.put(text, k)]);
      if ((await get(k)) !== text) throw new Error("not stored");
    },
    del: ks => run("readwrite", (heads, texts) => ks.flatMap(k => [heads.delete(k), texts.delete(k)])),
  };
}

/* What is where. Five years of heavy use are about 11 million characters, and localStorage holds about 5 million.
     key              this month, the last one, everything ahead and all that has no date, as plain JSON. `parts` in it names
                      the older months
     key.part.NAME    one older month, packed. A changed month gets a new name, so key always points at whole months, and
                      writing key is the one moment a save counts
     key.rev          the number of the last save, for the other tabs
     key.copy.DAY, key.saved.TIME   copies to go back to: a head, the packed key, and the names of the months they share with it
     key.snap.DAY, key.extra.TIME   the same, made by version 1.0.0. An old tab may still write, replace or drop these, so
                      it must never meet the new ones under its own names
   All of this is written at once, also while the tab closes. The vault holds the copies, with their months inside, and
     key.log.REV.TAB.TIME  what one save changed, or a run of them that wrote on in one text. Browsers write localStorage to
                      the disk late, a big planner only after many minutes, and lose the rest when they are killed or the
                      power fails. These are on the disk at once. The next start puts back whatever is missing. `seen` in
                      key says which saves are in it.
   Version 1.0.0 of this page sees data of a newer version under key, says so and writes nothing over it. */
function makeStore(key, ls, vault = null) {
  let S = blankState(),
    base = 0,
    dirty = false,
    timer = 0,
    saved1 = 0,
    gen = 0,
    seq = 0,
    frozen = false,
    lastSnap = 0;
  /* Changes not saved yet, and the last saves of this tab, [{ rev, name, steps }]. They are replayed if another tab saved at
     the same moment. last: the text under key as this tab wrote or read it, so it notices when somebody else has been there. */
  let pending = [],
    sent = [],
    last = null,
    whole = false,
    carried = false,
    after = null;
  /* The older months as they are stored: { "2027-03": name }, the same one save earlier, and the months changed since */
  let parts = {},
    before = {},
    stale = new Set(),
    making = [];
  /* Months that could not be read, whether the whole planner was missing, and copies that wait for the vault */
  let gaps = {},
    absent = "",
    shelf = new Map(),
    busy = null,
    again = false;
  const held = new Map(),
    ours = new Set();
  const TAB = uid();
  /* seen: the last save of each tab that is in here, { tab: rev }. "*" stands for all of them, up to that rev: only the
     latest 60 tabs are named.
     news: what this tab changed since its last save, as it came out. early: what it changed before the log was read.
     over: earlier saves that news holds once more. refused: those of them that this tab could not save. run: its last row in
     the log, which goes on while one text is being written. anew: what is there now was chosen on purpose, so the log adds nothing.
     jots, spent, jotted: rows of the log that wait for the vault, names of rows a later one replaced, and [name, time] of
     those in it. */
  let seen = {},
    news = [],
    early = [],
    over = [],
    refused = [],
    run = null,
    anew = false,
    checked = false,
    jots = [],
    spent = [],
    jotting = null,
    jotted = [];
  const undoStack = [],
    redoStack = [],
    subs = new Set(),
    notices = [];
  const get = k => {
    try {
      return ls.getItem(k);
    } catch (e) {
      return null;
    }
  };
  const keys = pre => {
    const o = [];
    try {
      for (let i = 0; i < ls.length; i++) {
        const k = ls.key(i);
        if (k.startsWith(pre)) o.push(k);
      }
    } catch (e) {
      /* storage blocked */
    }
    return o.sort();
  };
  const emit = why => {
    gen++;
    subs.forEach(f => f(why));
  };
  const revOf = () => +(get(key + ".rev") || 0);

  /* ---- older months ---- */
  const partKey = name => `${key}.part.${name}`;
  const fail = (text, newer) => Object.assign(new Error(text), { newer });
  /* Deals the days and blocks out by month. The last month stays open, because yesterday is still being written. */
  function deal(x) {
    const edge = D.add(D.today().slice(0, 8) + "01", -1).slice(0, 7),
      open = { days: {}, blocks: {} },
      old = {},
      home = day => {
        const m = day.slice(0, 7);
        return m < edge ? old[m] || (old[m] = { days: {}, blocks: {} }) : open;
      };
    for (const k of Object.keys(x.days)) home(k).days[k] = x.days[k];
    for (const id of Object.keys(x.blocks)) home(String(x.blocks[id].day)).blocks[id] = x.blocks[id];
    return { open, old };
  }
  const seenBy = rev => {
    const { "*": floor = 0, ...tabs } = { ...seen, [TAB]: rev },
      all = Object.entries(tabs).sort((a, b) => b[1] - a[1]),
      most = Math.max(floor, all[60] ? all[60][1] : 0); /* the latest one that is no longer named */
    return { ...Object.fromEntries(all.slice(0, 60)), ...(most ? { "*": most } : {}) };
  };
  const learn = x => {
    seen = {};
    for (const [tab, rev] of Object.entries(isObj(x.seen) ? x.seen : { "*": x.rev })) if (rev > 0) seen[tab] = +rev;
    if (typeof x.by === "string" && x.by) seen[x.by] = Math.max(seen[x.by] || 0, +x.rev || 0);
  };
  /* The text for key, the names of its months, and the months that have to be written first */
  function cut(x, known) {
    const { open, old } = deal(x),
      index = {},
      made = {};
    for (const m of Object.keys(old).sort()) {
      if (known[m] && !stale.has(m) && get(partKey(known[m])) !== null) {
        index[m] = known[m];
        continue;
      }
      const text = JSON.stringify(old[m]),
        z = Zip.pack(text),
        twin = [known[m], before[m]].find(n => n && get(partKey(n)) === z);
      if (twin) index[m] = twin; /* a restored copy or an undo: it is stored already */
      else if (Zip.unpack(z) === text) made[(index[m] = `${m}.${uid()}`)] = z;
      else
        for (const k of ["days", "blocks"])
          Object.assign(open[k], old[m][k]); /* never trust a bad copy: leave it open */
    }
    for (const m of Object.keys(gaps)) if (!old[m]) index[m] = gaps[m]; /* still looking for it */
    const more = Object.keys(index).length ? { parts: index } : {};
    return { text: JSON.stringify({ ...x, ...open, ...more, by: TAB, seen: seenBy(x.rev) }), index, made };
  }
  const unmake = made => Object.keys(made).forEach(n => ls.removeItem(partKey(n)));
  function lay(made) {
    making = Object.keys(made);
    const ok = making.every(n => ours.add(n) && put(partKey(n), made[n]) && get(partKey(n)) === made[n]);
    if (!ok) unmake(made);
    return ok;
  }
  /* Months first, then key. If anything fails on the way, key still points at the months it had. Returns the new names. */
  function commit(x, known) {
    const { text, index, made } = cut(x, known),
      ok = lay(made) && (put(key, text) || (unmake(made), false));
    making = [];
    if (ok) last = text;
    return ok ? index : null;
  }
  /* Removes months nothing points at. Another tab may be between writing its months and writing key, so young ones stay. */
  function sweep() {
    const needed = new Set([...Object.values(parts), ...Object.values(before), ...making]),
      need = index => Object.values(index || {}).forEach(name => needed.add(name));
    let n = 0;
    try {
      const x = JSON.parse(get(key));
      if (x && x.v > VERSION) return 0;
      need(x && x.parts);
    } catch (e) {
      return 0; /* damaged: whatever is there may still be needed */
    }
    for (const k of copies())
      try {
        need(headOf(get(k)).parts);
      } catch (e) {
        /* a copy without a readable head cannot be opened anyway */
      }
    for (const k of keys(partKey(""))) {
      const name = k.slice(partKey("").length),
        age = Date.now() - parseInt(name.slice(8, 16), 36); /* uid() begins with the time */
      if (needed.has(name) || !(ours.has(name) || age > 1e4)) continue;
      ls.removeItem(k);
      ours.delete(name);
      n++;
    }
    return n;
  }
  /* Puts a text of key and its months together again. find: where to look for a month; lost: takes the ones that are damaged */
  function whole1(raw, find = n => get(partKey(n)), lost = null) {
    const x = JSON.parse(raw);
    if (!looksLikeState(x)) throw fail("not a planner state");
    if (x.v > VERSION) throw fail("made by a newer version of this planner", true);
    const index = isObj(x.parts) ? x.parts : {},
      out = { days: {}, blocks: {} };
    for (const m of Object.keys(index).sort())
      try {
        const p = find(index[m], m),
          o = isObj(p) ? p : JSON.parse(Zip.unpack(p));
        for (const k of ["days", "blocks"]) Object.assign(out[k], o[k]);
      } catch (e) {
        if (!lost || !lost(m, index[m])) throw fail("a month is damaged");
      }
    for (const k of ["days", "blocks"]) x[k] = Object.assign(out[k], x[k]);
    delete x.parts;
    return [x, index];
  }
  /* The whole planner as one JSON text, the way the app keeps it in its file. If a month is damaged it is no JSON, so nobody
     takes it for the whole, but everything there is stands in it. */
  function rawAll() {
    const raw = get(key);
    let x;
    try {
      x = JSON.parse(raw);
    } catch (e) {
      return raw;
    }
    if (!isObj(x) || !isObj(x.parts) || x.v > VERSION) return raw;
    try {
      return JSON.stringify(whole1(raw)[0]);
    } catch (e) {
      return withParts(raw, x.parts);
    }
  }
  const withParts = (text, index) =>
    [text, ...Object.values(index || {}).map(n => `${n} ${get(partKey(n)) ?? ""}`)].join("\n");

  function read1(raw, find, lost) {
    const [x, index] = whole1(raw, find, lost);
    return [sanitize(upgrade(x)), index, x.v, x];
  }
  /* Takes what is stored under key as the state. live: another tab wrote it just now, so months it did not touch are the ones here */
  function take(raw, live) {
    let next, index, v, x;
    const mine = live && deal(S).old;
    if (live)
      [next, index, v, x] = read1(
        raw,
        (n, m) => (parts[m] === n && !stale.has(m) && mine[m]) || get(partKey(n)),
        (m, n) => gaps[m] === n,
      );
    else
      [next, index, v, x] = read1(raw, undefined, (m, n) => {
        gaps[m] = n;
        return true;
      });
    if (live && v < VERSION) next = carry(next, v);
    learn(x);
    last = raw;
    before = parts;
    parts = index;
    stale.clear();
    return next;
  }
  /* An older copy of this page, still open in another tab, saves without the parts it has never heard of. They are put back.
     v is the version of that copy: what it did know and left out was taken out on purpose. */
  const CUSTOM = 2;
  function carry(next, v) {
    let some = v < CUSTOM && Object.keys(S.customDays).length > 0;
    if (some) carryDays(next);
    /* Version 2 would file every goal of 2028 under 2027 */
    const back = (to, k, x) => {
      if (x === undefined || same(to[k], x)) return;
      to[k] = clone(x);
      some = true;
    };
    for (const [part, names] of [
      ["goals", ["year", "from"]],
      ["blocks", ["ics"]],
      ["repeats", ["ics"]],
    ])
      for (const id of Object.keys(next[part]))
        if (S[part][id]) for (const k of names) back(next[part][id], k, S[part][id][k]);
    back(next, "years", S.years);
    back(next.settings, "theme", S.settings.theme);
    if (!some) return next;
    addNotice({
      id: "old",
      text: "An older copy of this planner is open in another tab. Close or reload that tab, so both can save the same things.",
    });
    carried = true;
    return next;
  }
  function carryDays(next) {
    const uses = w => w.weekPlans.some(p => Object.values(p.map).some(id => S.customDays[id]));
    next.customDays = { ...S.customDays, ...next.customDays };
    if (uses(S) && !uses(next)) next.weekPlans = S.weekPlans;
    for (const k of Object.keys(S.days)) {
      const w = S.days[k].workout,
        sp = S.days[k].split;
      if (sp && S.customDays[sp]) next.days[k] = { ...next.days[k], split: sp };
      if (w && (S.customDays[w.split] || w.timed || w.runs.some(r => r.act)))
        next.days[k] = { ...next.days[k], workout: w };
    }
  }
  /* A newer copy saved while this one was open. Nothing more is written here, or its data would be cut down to what this copy knows. */
  function outgrown() {
    frozen = true;
    addNotice({
      id: "newer",
      text: "A newer version of the planner saved your data in another tab. Reload this page to go on. Until then nothing is saved here.",
      act: "reload",
    });
    return false;
  }
  function put(k, v) {
    for (let tries = 0; ; tries++) {
      try {
        ls.setItem(k, v);
        return true;
      } catch (e) {
        if (sweep()) continue;
        const spare = extras().concat(dailies().slice(0, -1));
        if (!spare.length || tries > 40) return false;
        if (vault)
          try {
            held.set(spare[0], bundle(spare[0])); /* it goes to the vault from here */
            if (held.size > 10) held.delete(held.keys().next().value);
          } catch (e2) {
            /* its months are gone, so there is nothing to hold on to */
          }
        ls.removeItem(spare[0]);
      }
    }
  }
  function save() {
    clearTimeout(timer);
    timer = 0;
    if (!dirty || frozen) return true;
    saved1 = Date.now();
    const there = get(key);
    if (!whole && there !== null && (revOf() > base || there !== last))
      try {
        rebase(there, pending);
      } catch (e) {
        if (e.newer) return outgrown();
        whole = true; /* theirs is unreadable, so ours stands */
      }
    S.rev = Math.max(S.rev, revOf()) + 1;
    S.savedAt = Clock.ms();
    const index = commit(S, parts),
      ok = !!index && put(key + ".rev", String(S.rev));
    const name = jot(!!index);
    if (after) after(JSON.stringify({ ...S, by: TAB, seen: seenBy(S.rev) }));
    if (index) {
      const moved = !same(index, parts);
      before = parts;
      parts = index;
      stale.clear();
      if (moved) sweep();
      /* The data is in, even if the number beside it was refused */
      sent.push({ rev: S.rev, name, steps: whole ? null : pending });
      if (sent.length > 200) sent.shift();
      whole = false;
      pending = [];
      news = [];
      over = [];
      refused = [];
    } else if (name) {
      over = over.concat(name); /* the next row holds all of this one again */
      refused.push(name);
    }
    if (ok) {
      dirty = false;
      base = S.rev;
      dropNotice("full");
    } else
      addNotice({
        id: "full",
        text: "The browser refused to save because its storage is full or blocked. Export a copy now so nothing is lost.",
        act: "export",
      });
    return ok;
  }

  /* ---- the log of the last hours ---- */
  const LOG = key + ".log.",
    HOURS = 3 * 36e5; /* the longest a browser may take, with room to spare */
  const logName = () => `${LOG}${String(S.rev).padStart(16, "0")}.${TAB}.${Date.now()}`;
  /* Whether a save is in what is stored here, by its number and tab, or by the name of its row */
  const inside = (by, rev) => by === TAB || Math.max(seen[by] || 0, seen["*"] || 0) >= rev,
    partsOf = k => k.slice(LOG.length).split("."),
    insideRow = k => inside(partsOf(k)[1], +partsOf(k)[0]);
  /* Several changes to one thing, such as typing, become one. src: the row and step a change was put back from. It stays, so
     that two tabs which put back the same work do not count as two pieces of work. */
  const brief = steps => {
    const out = [];
    for (const [p, was, now, src] of steps) {
      const last = out[out.length - 1];
      if (last && last[3] === src && same(last[0], p)) last[2] = now;
      else out.push(src ? [p, was, now, src] : [p, was, now]);
    }
    return out;
  };
  /* Whether a -> b -> c may be told as a -> c to a planner that has a, b or c. Not when something is back at what it was:
     a -> a would leave b standing. Nor with lists that changed, which are joined piece by piece. */
  const skips = (a, b, c) => {
    if (same(b, c)) return true;
    if (same(a, c) || [a, b, c].some(Array.isArray)) return false;
    if (![a, b, c].some(isObj)) return true;
    const of = (o, k) => (isObj(o) ? o[k] : undefined);
    return (
      [a, b, c].every(v => v === undefined || isObj(v)) &&
      Object.keys({ ...a, ...b, ...c }).every(k => skips(of(a, k), of(b, k), of(c, k)))
    );
  };
  /* The changes of the last row and these as one, or null */
  const onward = (from, steps) =>
    from &&
    from.length === steps.length &&
    from.every(([p, a, b], i) => same(p, steps[i][0]) && same(b, steps[i][1]) && skips(a, b, steps[i][2]))
      ? from.map(([p, a], i) => [p, a, steps[i][2]])
      : null;
  /* Writes a row for this save. Writing on in one text replaces the row before, or an hour of it would fill the log with
     thousands of copies of that text. Returns the name of the row, or null if it also holds earlier saves. */
  function jot(stored) {
    if (!vault) return null;
    const name = logName(),
      steps = whole ? null : brief(news),
      more = stored && steps && run ? onward(run.steps, steps) : null,
      row = { rev: S.rev, by: TAB, at: Date.now(), over: more ? [...new Set(run.over.concat(over))] : over };
    spent = spent.concat(refused, more ? run.name : []);
    refused = [];
    jots = jots.filter(([k]) => !spent.includes(k));
    jots.push([name, { ...row, ...(steps ? { steps: more || steps } : { text: JSON.stringify(S) }) }]);
    if (stored) run = steps && { name, over: row.over, steps: more || steps };
    jotting = jotting || write1();
    return more ? null : name;
  }
  async function write1() {
    await null; /* until this save is over, so it is known whether it worked */
    while (jots.length) {
      const rows = jots,
        old = spent;
      jots = [];
      spent = [];
      const gone = old.concat(dirty ? [] : jotted.filter(([, at]) => at < Date.now() - HOURS).map(([k]) => k));
      try {
        await vault.note(rows, gone);
        jotted = jotted.filter(([k]) => !gone.includes(k)).concat(rows.map(([k, e]) => [k, e.at]));
      } catch (e) {
        /* the next save tries again */
        spent = old.concat(spent);
        jots = rows
          .filter(([k]) => !spent.includes(k))
          .concat(jots)
          .slice(-300);
        break;
      }
    }
    jotting = null;
  }
  /* After a start: puts back what was saved but never reached the disk, and goes on from there */
  async function catchUp() {
    let rows;
    for (let tries = 0; tries < 3; tries++) {
      rows = await vault.log(LOG, k => !insideRow(k));
      syncIn(); /* another tab may have done it already */
      if (rows.every(([k, e]) => e !== undefined || insideRow(k))) break;
    }
    if (frozen || checked) return;
    checked = true;
    const steps1 = l => Array.isArray(l) && l.every(x => Array.isArray(x) && Array.isArray(x[0])),
      good = ([, e]) =>
        isObj(e) && typeof e.by === "string" && e.rev > 0 && (typeof e.text === "string" || steps1(e.steps));
    const found = rows.filter(r => good(r) && !inside(r[1].by, r[1].rev)),
      again = new Set(
        found.flatMap(([, e]) => e.over || []),
      ) /* put back once before, by a start that was lost as well */,
      lost = found
        .filter(([k]) => !again.has(k))
        .map(([k, e]) =>
          e.steps ? { ...e, steps: e.steps.map(([p, was, now, src], i) => [p, was, now, src || `${k} ${i}`]) } : e,
        );
    jotted = rows.map(([k, e]) => [k, (e && e.at) || +partsOf(k)[2] || 0]).concat(jotted);
    const mine = early;
    early = [];
    if (!lost.length) return;
    if (anew) {
      for (const [, e] of found) seen["*"] = Math.max(seen["*"] || 0, e.rev);
      S.rev = Math.max(S.rev, seen["*"]);
      dirty = whole = true;
      save();
      return;
    }
    lost.sort((a, b) => a.rev - b.rev || a.at - b.at);
    const full = lost.findLastIndex(e => e.text),
      top = lost[lost.length - 1].rev,
      back = new Set(),
      put1 = (p, was, now, over, src) => {
        if (back.has(src)) return;
        if (src) back.add(src);
        const cur = clone(read(p)),
          v = clone(join(cur, was, now, over));
        if (same(cur, v)) return;
        write(p, v);
        pending.push([p, cur, clone(v), src]);
        news.push([p, cur, clone(v), src]);
      };
    const old = clone({ ...S }),
      was = [pending.length, news.length];
    try {
      if (full >= 0) {
        S = sanitize(upgrade(JSON.parse(lost[full].text)));
        parts = {};
        whole = true;
      }
      for (const e of lost.slice(full + 1))
        /* what they have done here since the start is newer still */
        for (const [p, was, now, src] of e.steps)
          put1(p, was, now, !(full < 0 && mine.some(([q]) => meets(p, q))), src);
      if (full >= 0) for (const [p, was, now] of mine) put1(p, was, now, true);
      const { rev } = S;
      S = { ...sanitize(S), rev };
    } catch (e) {
      S = old; /* a log that makes no sense changes nothing */
      parts = {};
      [pending.length, news.length] = was;
      return;
    }
    over = over.concat(found.map(([k]) => k));
    for (const [, e] of found) seen[e.by] = Math.max(seen[e.by] || 0, e.rev);
    S.rev = Math.max(S.rev, old.rev, top);
    absent = "";
    dirty = true;
    save();
    emit("sync");
  }
  const touch = () => {
    dirty = true;
    /* A single change is saved right after it is drawn, a stream of them, like typing, five times a second */
    if (!timer) timer = setTimeout(save, Date.now() - saved1 > 1000 ? 30 : 200);
    emit("change");
  };
  function addNotice(n) {
    dropNotice(n.id, true);
    notices.push(n);
    emit("notice");
  }
  function dropNotice(id, quiet) {
    const i = notices.findIndex(n => n.id === id);
    if (i >= 0) {
      notices.splice(i, 1);
      if (!quiet) emit("notice");
    }
  }

  /* ---- snapshots ---- */
  const used = s =>
    !!(
      s.profile.name ||
      Object.keys(s.days).length ||
      Object.keys(s.blocks).length ||
      Object.keys(s.habits).length ||
      Object.keys(s.goals).length ||
      Object.keys(s.later).length ||
      Object.keys(s.repeats).length ||
      s.weekPlans.length
    );
  const about = s => ({
    days: Object.keys(s.days).length,
    blocks: Object.values(s.blocks).filter(b => !b.gone).length,
    habits: Object.keys(s.habits).length,
    goals: Object.keys(s.goals).length,
    workouts: Object.values(s.days).filter(d => didTrain(d.workout)).length,
    journal: Object.values(s.days).filter(d => d.journal).length,
  });
  const headOf = raw => JSON.parse(raw.slice(0, raw.indexOf("\n")));
  /* Oldest first. What follows the name is the day or the time. */
  const tail = k => k.slice(key.length).split(".")[2],
    oldFirst = ks => ks.sort((a, b) => (tail(a) < tail(b) ? -1 : tail(a) > tail(b) ? 1 : 0)),
    kinds =
      (a, b) =>
      (all = keys(key + ".")) =>
        oldFirst([a, b].flatMap(x => all.filter(k => k.startsWith(key + x)))),
    dailies = kinds(".snap.", ".copy."),
    extras = kinds(".extra.", ".saved.");
  const copies = () => dailies().concat(extras());
  function snapshot(label) {
    if (!used(S) || frozen) return false;
    save();
    const { text, index, made } = cut(S, parts),
      day = D.today(),
      head = JSON.stringify({ at: Clock.ms(), day, label: label || "", about: about(S), parts: index }),
      ok = lay(made) && put(label ? `${key}.saved.${Clock.ms()}` : `${key}.copy.${day}`, head + "\n" + Zip.pack(text));
    making = [];
    lastSnap = Date.now();
    const old = dailies().slice(0, -7).concat(extras().slice(0, -3));
    for (const k of old) ls.removeItem(k);
    if (old.length) sweep();
    tidy();
    return ok;
  }
  function snapshots() {
    const all = new Map([...shelf].filter(([k]) => !k.startsWith(key + ".corrupt.")));
    const add = (k, raw) => {
      try {
        all.set(k, { ...headOf(raw), size: raw.length });
      } catch (e) {
        /* damaged: leave it out */
      }
    };
    for (const [k, raw] of held) add(k, raw);
    for (const k of copies()) add(k, get(k));
    return [...all].map(([k, h]) => Object.assign({}, h, { key: k })).sort((a, b) => b.at - a.at);
  }
  /* A copy with its months inside, so it needs nothing else to be opened */
  function bundle(k) {
    const raw = get(k);
    if (k.startsWith(key + ".corrupt.") || raw.split("\n").length > 2) return raw;
    const index = headOf(raw).parts;
    for (const n of Object.values(index || {}))
      if (get(partKey(n)) === null || Object.values(gaps).includes(n)) throw fail("a month is missing or damaged");
    return withParts(raw, index);
  }
  function readBundle(raw) {
    const [, z, ...rest] = raw.split("\n"),
      inside = new Map(rest.map(l => [l.slice(0, l.indexOf(" ")), l.slice(l.indexOf(" ") + 1)]));
    return read1(Zip.unpack(z), n => inside.get(n) ?? get(partKey(n)));
  }
  const openBundle = raw => readBundle(raw)[0];
  /* readSnap: a copy that is still at hand. openCopy: any copy, also from the vault. */
  const readSnap = k => openBundle(get(k) ?? held.get(k));
  async function openCopy(k) {
    try {
      return readSnap(k);
    } catch (e) {
      return openBundle(await vault.get(k));
    }
  }

  /* ---- the vault: moves the copies out of localStorage, and brings back what went missing there ---- */
  function tidy() {
    if (!vault || frozen) return Promise.resolve(false);
    if (busy) {
      again = true;
      return busy;
    }
    const go = async () => {
      let ok;
      do {
        again = false;
        ok = await move().catch(() => false);
      } while (again && ok);
      busy = null;
      emit("notice"); /* the list of copies in Settings */
      return ok;
    };
    return (busy = go());
  }
  async function move() {
    shelf = new Map(await vault.list());
    if (absent && used(S)) anew = true; /* they have begun again */
    if (absent) await comeBack();
    if (Object.keys(gaps).length) await fill();
    if (!checked) await catchUp();
    const todo = new Set([...held.keys(), ...copies(), ...keys(key + ".corrupt.")]);
    for (const k of todo) {
      const src = get(k);
      let text, head;
      try {
        text = src === null ? held.get(k) : bundle(k);
        head = k.startsWith(key + ".corrupt.") ? { at: 0 } : headOf(text);
      } catch (e) {
        continue; /* cannot be packed whole, so it stays where it is */
      }
      if (!text) continue;
      const there = shelf.get(k);
      if (!there || there.at !== head.at) {
        /* never twice: a month may have been damaged here since */
        head.size = text.length;
        await vault.put(k, head, text);
        shelf.set(k, head);
      }
      if (held.get(k) === text || src !== null) held.delete(k);
      /* The newest copy also stays here: it can be read at once when the planner turns out to be damaged */
      const stay = dailies().pop() === k || notices.some(n => n.key === k);
      if (src !== null && !stay && get(k) === src) ls.removeItem(k);
    }
    const all = [...shelf.keys()],
      old = dailies(all).slice(0, -7).concat(extras(all).slice(0, -3));
    if (old.length) await vault.del(old);
    for (const k of old) shelf.delete(k);
    sweep();
    return true;
  }
  /* The best copy to go back to is the newest, but an old tab may have made a later copy of older data */
  const best = list => list.sort((a, b) => !!b.parts - !!a.parts || b.at - a.at);
  const onShelf = () => best(snapshots().filter(s => shelf.has(s.key))).map(s => s.key);
  /* localStorage was emptied or damaged beyond repair, but the vault still has copies */
  async function comeBack() {
    for (const k of onShelf()) {
      let x, all;
      try {
        [x, , , all] = readBundle(await vault.get(k));
      } catch (e) {
        continue;
      }
      if (!absent || used(S)) break; /* they have begun again: the copies wait in Settings */
      const rev = Math.max(S.rev, revOf(), x.rev);
      S = x;
      learn(all);
      S.rev = rev;
      parts = {};
      sent = [];
      pending = [];
      dirty = whole = true;
      save();
      const h = shelf.get(k);
      addNotice({
        ...(notices.find(n => n.id === "corrupt") || { act: "export" }),
        id: "corrupt",
        text: `Your saved data was ${absent === "new" ? "missing" : "damaged"}, so the planner went back to the copy from ${D.long(h.day)}, ${D.time(D.at(h.at).min)}.`,
      });
      emit("load");
      break;
    }
    absent = "";
  }
  const monthText = m => `${D.MON[+m.slice(5) - 1]} ${m.slice(0, 4)}`;
  const gapNotice = (ms, text) => {
    const kept = keys(key + ".corrupt.").find(k => ms.some(m => get(k).startsWith(m + ".")));
    addNotice({
      id: "gap",
      text: `${listText(ms.map(monthText))} could not be read, because the saved data was damaged. ${text}`,
      ...(kept ? { act: "raw", key: kept } : { act: "export" }),
    });
  };
  /* Older months that were damaged: the very same month from a copy, or else the newest one a copy has */
  async function fill() {
    const want = Object.keys(gaps),
      got = {},
      near = {};
    for (const k of onShelf())
      try {
        const raw = await vault.get(k);
        for (const m of want) {
          const line = !got[m] && raw.split("\n").find(l => l.startsWith(gaps[m] + " "));
          if (line) got[m] = JSON.parse(Zip.unpack(line.slice(line.indexOf(" ") + 1)));
        }
        if (want.every(m => got[m])) break;
        const old = deal(openBundle(raw)).old;
        for (const m of want) if (!near[m] && old[m]) near[m] = old[m];
      } catch (e) {
        /* try the next one */
      }
    syncIn();
    const found = want.filter(m => gaps[m] && (got[m] || near[m])),
      none = want.filter(m => gaps[m] && !got[m] && !near[m]);
    for (const m of found) {
      const x = sanitize({ ...blankState(), ...(got[m] || near[m]) });
      for (const k of ["days", "blocks"]) S[k] = { ...x[k], ...S[k] };
      stale.add(m);
    }
    gaps = {};
    dirty = true;
    save();
    if (found.length) gapNotice(found, "The planner brought it back from a copy.");
    if (none.length) gapNotice(none, "There was no copy to bring it back from.");
    emit("load");
  }
  function replace(next, label) {
    save();
    snapshot(label);
    const rev = S.rev;
    S = next;
    S.rev = rev;
    news = [];
    anew = !checked;
    before = parts;
    parts = {};
    gaps = {};
    absent = "";
    undoStack.length = redoStack.length = 0;
    pending = [];
    dirty = whole = true;
    const ok = save();
    emit("replace");
    return ok;
  }

  /* ---- boot ---- */
  /* The older copy in the other tab may also have saved after this one was closed. The latest snapshot still has the parts it dropped. */
  function mend(next, raw) {
    const { v } = JSON.parse(raw);
    if (v >= VERSION) return next;
    for (const s of snapshots())
      try {
        if (v >= CUSTOM && !s.parts) continue; /* made by the older version itself: it has nothing more */
        S = readSnap(s.key);
        carried = false;
        const all = carry(next, v);
        if (!carried) continue;
        dirty = whole = true;
        return all;
      } catch (e) {
        /* try the next one */
      }
    return next;
  }
  function load() {
    const raw = get(key);
    checked = anew = false;
    early = [];
    seen = {};
    if (raw === null) {
      S = blankState();
      absent = "new";
      emit("load");
      return "new";
    }
    try {
      S = mend(take(raw), raw);
      base = S.rev = Math.max(S.rev, revOf());
      if (!used(S)) absent = "new"; /* begun, but nothing in it: perhaps closed before a copy could come back */
      const bad = Object.keys(gaps);
      if (bad.length) {
        for (const m of bad) if (get(partKey(gaps[m])) !== null) keep(`${gaps[m]} ${get(partKey(gaps[m]))}`);
        gapNotice(bad, vault ? "The planner is looking for it in its copies." : "Everything else is here.");
        if (!vault) gaps = {};
      }
      if (dirty) save();
      emit("load");
      return "ok";
    } catch (e) {
      if (e.newer) {
        const x = JSON.parse(raw),
          kept = keep(isObj(x.parts) ? withParts(raw, x.parts) : raw);
        frozen = true;
        S = blankState();
        addNotice({
          id: "newer",
          text: "This data was made by a newer version of the planner. Nothing will be saved here until you open it with that version.",
          act: "keep",
          key: kept,
        });
        emit("load");
        return "newer";
      }
      let got = null;
      for (const s of best(snapshots())) {
        try {
          const [x, , , all] = readBundle(get(s.key) ?? held.get(s.key));
          S = x;
          learn(all);
          got = s;
          break;
        } catch (e2) {
          /* try the next one */
        }
      }
      if (!got) {
        S = blankState();
        absent = "lost";
      }
      const kept = keep(raw);
      dirty = true;
      save(); /* read the good copy first: storing the raw one may need its room */
      addNotice({
        id: "corrupt",
        text:
          (got
            ? `Your saved data was damaged, so the planner went back to the copy from ${D.long(got.day)}, ${D.time(D.at(got.at).min)}.`
            : "Your saved data was damaged and there was no earlier copy to go back to.") +
          (get(kept) === null ? "" : " The damaged data is kept."),
        act: "raw",
        key: kept,
      });
      emit("load");
      return got ? "restored" : "lost";
    }
  }
  /* Puts damaged data, or a newer version's, aside. The same text is kept only once. */
  function keep(raw) {
    const old = keys(key + ".corrupt.").find(k => get(k) === raw),
      k = old || `${key}.corrupt.${Clock.ms()}`;
    for (let n = 1, free = k; !old; free = `${k}.${n++}`)
      if (get(free) === null) {
        put(free, raw);
        return free;
      }
    return k;
  }
  /* Another tab saved: take its version. Work this tab has not saved yet is put on top of it. */
  function rebase(raw, changes) {
    const { rev } = S,
      gone = missing(JSON.parse(raw));
    if (gone.some(e => !e.steps)) {
      /* what they did not know of was an import or a restored copy: that stands as it is */
      whole = true;
      return;
    }
    S = take(raw, true);
    S.rev = Math.max(S.rev, rev);
    if (gone.length) {
      sent = sent.filter(e => !gone.includes(e));
      over = over.concat(gone.map(e => e.name).filter(Boolean));
      pending = changes = gone.flatMap(e => e.steps).concat(changes);
      dirty = true;
    }
    news = changes.map(([p, was, now, src]) => {
      const cur = clone(read(p)),
        v = clone(join(cur, was, now, true));
      write(p, v);
      return [p, cur, clone(v), src];
    });
    emit("sync");
  }
  function syncIn() {
    if (frozen || revOf() <= base) return false;
    if (dirty) return save();
    try {
      carried = false;
      rebase(get(key), []);
      base = S.rev;
      if (dirty || whole) {
        dirty = true;
        return save();
      }
      if (carried) {
        dirty = whole = true;
        save();
      }
      return true;
    } catch (e) {
      return e.newer ? outgrown() : false;
    }
  }
  /* Another tab wrote key. If it did not know of a save of this tab, because both saved in the same instant, that save is gone
     from there. Every tab looks after its own: it puts back what is missing, on top of what the other one wrote. */
  function clash() {
    const raw = get(key);
    if (frozen || whole || raw === null || raw === last) return false;
    let x;
    try {
      x = JSON.parse(raw);
    } catch (e) {
      return false;
    }
    if (!isObj(x) || x.by === TAB || !missing(x).length) return false;
    dirty = true;
    return save();
  }
  const missing = x => (isObj(x.seen) ? sent.filter(e => e.rev > Math.max(+x.seen[TAB] || 0, +x.seen["*"] || 0)) : []);

  /* ---- changes: every write goes through set(path, value), which records how to undo it ---- */
  const read = p => {
    let o = S;
    for (const k of p) {
      if (o === null || o === undefined) return undefined;
      o = o[k];
    }
    return o;
  };
  /* Remembers which month a write touches, so only that one is packed again. A block may move from one month to another. */
  const mark = p => {
    if (p[0] !== "days" && p[0] !== "blocks") return;
    if (p.length === 1) parts = {}; /* all of it was replaced */
    else stale.add(String(p[0] === "days" ? p[1] : (S.blocks[p[1]] || {}).day).slice(0, 7));
  };
  const write = (p, v) => {
    mark(p);
    change(p, v);
    mark(p);
  };
  const change = (p, v) => {
    let o = S;
    if (v === undefined && read(p) === undefined) return;
    for (let i = 0; i < p.length - 1; i++) {
      if (!isObj(o[p[i]]) && !Array.isArray(o[p[i]])) o[p[i]] = {};
      o = o[p[i]];
    }
    const k = p[p.length - 1];
    if (v !== undefined) o[k] = v;
    else if (Array.isArray(o)) o.splice(k, 1);
    else delete o[k];
  };
  function act(label, fn, o = {}) {
    syncIn();
    const steps = []; /* [path, value before, value after] */
    const t = {
      set(...a) {
        const v = clone(a.pop()),
          p = a,
          x = [p, clone(read(p)), clone(v)];
        write(p, v);
        steps.push(x);
        pending.push(x.slice());
        news.push(x.slice());
        if (vault && !checked) early.push(x.slice());
        gen++;
      },
      del(...p) {
        t.set(...p, undefined);
      },
      get: (...p) => read(p),
    };
    fn(t);
    if (!steps.length) return null;
    const last = undoStack[undoStack.length - 1],
      at = p => p.join("|");
    if (o.merge && last && last.merge === o.merge) {
      /* more typing in the same field: one step to undo, not one per key */
      for (const e of steps) {
        const i = last.steps.map(x => at(x[0])).lastIndexOf(at(e[0]));
        if (i < 0) last.steps.push(e);
        else last.steps[i] = [e[0], last.steps[i][1], e[2]];
      }
      touch();
      return last;
    }
    const x = { id: ++seq, label, steps, merge: o.merge };
    if (o.undo !== false) {
      undoStack.push(x);
      if (undoStack.length > 80) undoStack.shift();
      redoStack.length = 0;
    }
    touch();
    return x;
  }
  const meets = (a, b) => {
    for (let j = 0; j < Math.min(a.length, b.length); j++) if (a[j] !== b[j]) return false;
    return true;
  };
  function undo(x) {
    x = x || undoStack[undoStack.length - 1];
    const i = undoStack.indexOf(x);
    if (i < 0) return null;
    /* An older action may only be undone out of turn if nothing since has touched the same data */
    if (undoStack.slice(i + 1).some(y => y.steps.some(([q]) => x.steps.some(([p]) => meets(p, q)))))
      return { blocked: true, label: x.label };
    undoStack.splice(i, 1);
    return walk(
      x,
      x.steps
        .slice()
        .reverse()
        .map(([p, was, now]) => [p, now, was]),
      redoStack,
    );
  }
  function redo() {
    const x = redoStack.pop();
    return x ? walk(x, x.steps, undoStack) : null;
  }
  /* Takes one action back, or does it again, beside whatever another tab has done since */
  function walk(x, steps, stack) {
    syncIn();
    let hit = false;
    for (const [p, from, to] of steps) {
      const cur = clone(read(p)),
        v = clone(join(cur, from, to));
      if (same(cur, v)) continue;
      hit = true;
      write(p, v);
      pending.push([p, cur, clone(v)]);
      news.push([p, cur, clone(v)]);
      if (vault && !checked) early.push([p, cur, clone(v)]);
    }
    if (!hit && steps.some(e => !same(e[1], e[2]))) return { kept: true, label: x.label };
    stack.push(x);
    touch();
    return x;
  }

  /* ---- export and import ---- */
  const exportText = () => {
    save();
    return JSON.stringify({ app: "planner-2027", exportedAt: new Date(Clock.ms()).toString(), state: S }, null, 1);
  };
  function readImport(text) {
    let x;
    try {
      x = JSON.parse(text);
    } catch (e) {
      return { error: "This file is not readable JSON, so nothing was changed." };
    }
    const st = isObj(x) && x.app === "planner-2027" ? x.state : x;
    if (!looksLikeState(st))
      return { error: "This file is JSON, but it is not a planner export, so nothing was changed." };
    if (st.v > VERSION)
      return { error: "This file was made by a newer version of the planner, so nothing was changed." };
    const state = sanitize(upgrade(st));
    return { state, about: about(state), days: Object.keys(state.days).sort() };
  }
  return {
    get s() {
      return S;
    },
    get frozen() {
      return frozen;
    },
    get gen() {
      return gen;
    },
    get notices() {
      return notices;
    },
    get dirty() {
      return dirty;
    },
    key,
    load,
    save,
    act,
    undo,
    redo,
    syncIn,
    clash,
    snapshot,
    snapshots,
    readSnap,
    openCopy,
    tidy,
    replace,
    exportText,
    readImport,
    about,
    dropNotice,
    addNotice,
    get canUndo() {
      return undoStack.length;
    },
    last: () => undoStack[undoStack.length - 1],
    raw: k => (k === key ? rawAll() : get(k)),
    /* Characters in use, copies included */
    get size() {
      const here = [key, key + ".rev", ...keys(partKey("")), ...copies(), ...keys(key + ".corrupt.")];
      return (
        sum(here, k => (get(k) === null ? 0 : k.length + get(k).length)) +
        sum(
          [...shelf].filter(([k]) => get(k) === null),
          ([, h]) => h.size,
        )
      );
    },
    sub: f => {
      subs.add(f);
      return () => subs.delete(f);
    },
    /* For the app, which also keeps the planner in a file: hears every save, and may put that file in place before load() */
    set saved(f) {
      after = f;
    },
    adopt(raw, rev) {
      let ok = false;
      try {
        const x = JSON.parse(raw);
        /* An older version's text goes in as it is, so load() knows it for one, unless it does not fit */
        if (looksLikeState(x) && x.v <= VERSION)
          ok = (x.v < VERSION && put(key, raw)) || (learn(x), !!commit(sanitize(upgrade(x)), {}));
        else ok = put(key, raw);
      } catch (e) {
        ok = put(key, raw); /* load() deals with it */
      }
      return ok && put(key + ".rev", String(Math.max(rev, revOf())));
    },
    keep: raw => get(keep(raw)) !== null,
    bump: () => emit("clock"),
    snapIfStale(ms) {
      if (Date.now() - lastSnap > ms) return snapshot();
    },
    wipe() {
      for (const k of keys(key)) ls.removeItem(k);
      S = blankState();
      base = 0;
      parts = {};
      before = {};
      gaps = {};
      absent = "";
      stale.clear();
      held.clear();
      dirty = whole = false;
      pending = [];
      news = [];
      over = [];
      refused = [];
      run = null;
      sent = [];
      last = null;
      undoStack.length = redoStack.length = 0;
      emit("load");
    },
  };
}
const safeLS = (() => {
  try {
    if (MODE === "quick") throw 0;
    localStorage.getItem("x");
    return localStorage;
  } catch (e) {
    const m = new Map();
    return {
      getItem: k => (m.has(k) ? m.get(k) : null),
      setItem: (k, v) => void m.set(k, String(v)),
      removeItem: k => void m.delete(k),
      key: i => [...m.keys()][i] ?? null,
      get length() {
        return m.size;
      },
      fake: true,
    };
  }
})();
const Store = makeStore(KEY, safeLS, MODE === "real" && !safeLS.fake ? makeVault(KEY, () => indexedDB) : null);
const act = (label, fn, o) => Store.act(label, fn, o);
D.h24 = () => Store.s.settings.clock === "24";

/* A derived value, recomputed only when the state changes */
const memo = f => {
  let g = -1,
    c = new Map();
  return (...a) => {
    if (g !== Store.gen) {
      g = Store.gen;
      c = new Map();
    }
    const k = a.join("|");
    if (!c.has(k)) c.set(k, f(...a));
    return c.get(k);
  };
};
