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
  for (const v of came) if (typeof v === "object" || !out.includes(v)) put(out, v, to.indexOf(v));
  return out;
}

function makeStore(key, ls) {
  let S = blankState(),
    base = 0,
    dirty = false,
    timer = 0,
    gen = 0,
    seq = 0,
    frozen = false,
    lastSnap = 0;
  /* Changes not saved yet, and those of the last save. They are replayed if another tab saved at the same moment. */
  let pending = [],
    recent = [],
    whole = false,
    carried = false,
    after = null;
  const TAB = uid();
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

  function parse(raw, live) {
    /* live: another tab wrote it just now */
    const x = JSON.parse(raw);
    if (!looksLikeState(x)) throw new Error("not a planner state");
    if (x.v > VERSION) {
      const e = new Error("made by a newer version of this planner");
      e.newer = true;
      throw e;
    }
    const next = sanitize(upgrade(x));
    return live && x.v < VERSION ? carry(next) : next;
  }
  /* An older copy of this page, still open in another tab, saves without the parts it has never heard of. They are put back. */
  function carry(next) {
    const mine = JSON.stringify(Object.keys(S.customDays)),
      uses = w => w.weekPlans.some(p => Object.values(p.map).some(id => S.customDays[id]));
    if (mine === "[]") return next;
    next.customDays = { ...S.customDays, ...next.customDays };
    if (uses(S) && !uses(next)) next.weekPlans = S.weekPlans;
    for (const k of Object.keys(S.days)) {
      const w = S.days[k].workout,
        sp = S.days[k].split;
      if (sp && S.customDays[sp]) next.days[k] = { ...next.days[k], split: sp };
      if (w && (S.customDays[w.split] || w.timed || w.runs.some(r => r.act)))
        next.days[k] = { ...next.days[k], workout: w };
    }
    addNotice({
      id: "old",
      text: "An older copy of this planner is open in another tab. Close or reload that tab, so both can save the same things.",
    });
    carried = true;
    return next;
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
        const spare = keys(key + ".extra.").concat(keys(key + ".snap.").slice(0, -1));
        if (!spare.length || tries > 12) return false;
        ls.removeItem(spare[0]);
      }
    }
  }
  function save() {
    clearTimeout(timer);
    timer = 0;
    if (!dirty || frozen) return true;
    if (!whole && revOf() > base)
      try {
        rebase(get(key), pending);
      } catch (e) {
        if (e.newer) return outgrown(); /* or theirs is unreadable, so ours stands */
      }
    S.rev = Math.max(S.rev, revOf()) + 1;
    S.savedAt = Clock.ms();
    const text = JSON.stringify({ ...S, by: TAB }),
      ok = put(key, text) && put(key + ".rev", String(S.rev));
    if (after) after(text);
    if (ok) {
      dirty = whole = false;
      base = S.rev;
      recent = pending;
      pending = [];
      dropNotice("full");
    } else
      addNotice({
        id: "full",
        text: "The browser refused to save because its storage is full or blocked. Export a copy now so nothing is lost.",
        act: "export",
      });
    return ok;
  }
  const touch = () => {
    dirty = true;
    if (!timer) timer = setTimeout(save, 200);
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
  function snapshot(label) {
    if (!used(S)) return false;
    const day = D.today(),
      head = JSON.stringify({ at: Clock.ms(), day, label: label || "", about: about(S) });
    const ok = put(
      label ? `${key}.extra.${Clock.ms()}` : `${key}.snap.${day}`,
      head + "\n" + Zip.pack(JSON.stringify(S)),
    );
    lastSnap = Date.now();
    const snaps = keys(key + ".snap.");
    while (snaps.length > 7) ls.removeItem(snaps.shift());
    const extra = keys(key + ".extra.");
    while (extra.length > 3) ls.removeItem(extra.shift());
    return ok;
  }
  function snapshots() {
    return keys(key + ".snap.")
      .concat(keys(key + ".extra."))
      .map(k => {
        try {
          const raw = get(k);
          return Object.assign(JSON.parse(raw.slice(0, raw.indexOf("\n"))), { key: k, size: raw.length });
        } catch (e) {
          return null;
        }
      })
      .filter(Boolean)
      .sort((a, b) => b.at - a.at);
  }
  const readSnap = k => {
    const raw = get(k);
    return parse(Zip.unpack(raw.slice(raw.indexOf("\n") + 1)));
  };
  function replace(next, label) {
    save();
    snapshot(label);
    const rev = S.rev;
    S = next;
    S.rev = rev;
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
    if (JSON.parse(raw).v >= VERSION) return next;
    for (const s of snapshots())
      try {
        const x = readSnap(s.key);
        if (!Object.keys(x.customDays).length) continue;
        S = x;
        const all = carry(next);
        dirty = whole = true;
        return all;
      } catch (e) {
        /* try the next one */
      }
    return next;
  }
  function load() {
    const raw = get(key);
    if (raw === null) {
      S = blankState();
      emit("load");
      return "new";
    }
    try {
      S = mend(parse(raw), raw);
      base = S.rev = Math.max(S.rev, revOf());
      if (dirty) save();
      emit("load");
      return "ok";
    } catch (e) {
      const keep = `${key}.corrupt.${Clock.ms()}`;
      if (e.newer) {
        put(keep, raw);
        frozen = true;
        S = blankState();
        addNotice({
          id: "newer",
          text: "This data was made by a newer version of the planner. Nothing will be saved here until you open it with that version.",
          act: "keep",
          key: keep,
        });
        emit("load");
        return "newer";
      }
      let got = null;
      for (const s of snapshots()) {
        try {
          S = readSnap(s.key);
          got = s;
          break;
        } catch (e2) {
          /* try the next one */
        }
      }
      if (!got) S = blankState();
      put(keep, raw);
      dirty = true;
      save(); /* read the good copy first: storing the raw one may need its room */
      addNotice({
        id: "corrupt",
        text: got
          ? `Your saved data was damaged, so the planner went back to the copy from ${D.long(got.day)}, ${D.time(D.at(got.at).min)}. The damaged data is kept.`
          : "Your saved data was damaged and there was no earlier copy to go back to. The damaged data is kept.",
        act: "raw",
        key: keep,
      });
      emit("load");
      return got ? "restored" : "lost";
    }
  }
  /* Another tab saved: take its version. Work this tab has not saved yet is put on top of it. */
  function rebase(raw, changes) {
    const next = parse(raw, true);
    S = next;
    for (const [p, was, now] of changes) write(p, clone(join(read(p), was, now, true)));
    emit("sync");
  }
  function syncIn() {
    if (frozen || revOf() <= base) return false;
    if (dirty) return save();
    try {
      carried = false;
      S = parse(get(key), true);
      base = S.rev;
      emit("sync");
      if (carried) {
        dirty = whole = true;
        save();
      }
      return true;
    } catch (e) {
      return e.newer ? outgrown() : false;
    }
  }
  /* Two tabs saved in the same instant, neither knowing of the other. One of them, always the same one, joins both. */
  function clash(raw) {
    let x;
    try {
      x = JSON.parse(raw);
    } catch (e) {
      return false;
    }
    if (frozen || whole || !isObj(x) || !x.by || x.by === TAB || x.rev !== base || TAB < x.by) return false;
    const mine = recent.concat(pending);
    try {
      rebase(raw, mine);
    } catch (e) {
      return false;
    }
    pending = mine;
    dirty = true;
    return save();
  }

  /* ---- changes: every write goes through set(path, value), which records how to undo it ---- */
  const read = p => {
    let o = S;
    for (const k of p) {
      if (o === null || o === undefined) return undefined;
      o = o[k];
    }
    return o;
  };
  const write = (p, v) => {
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
  function undo(x) {
    x = x || undoStack[undoStack.length - 1];
    const i = undoStack.indexOf(x);
    if (i < 0) return null;
    /* An older action may only be undone out of turn if nothing since has touched the same data */
    const meets = (a, b) => {
      for (let j = 0; j < Math.min(a.length, b.length); j++) if (a[j] !== b[j]) return false;
      return true;
    };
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
    raw: k => get(k),
    sub: f => {
      subs.add(f);
      return () => subs.delete(f);
    },
    /* For the app, which also keeps the planner in a file: hears every save, and may put that file in place before load() */
    set saved(f) {
      after = f;
    },
    adopt: (raw, rev) => put(key, raw) && put(key + ".rev", String(Math.max(rev, revOf()))),
    keep: raw => put(`${key}.corrupt.${Clock.ms()}`, raw),
    bump: () => emit("clock"),
    snapIfStale(ms) {
      if (Date.now() - lastSnap > ms) return snapshot();
    },
    wipe() {
      for (const k of keys(key)) ls.removeItem(k);
      S = blankState();
      base = 0;
      dirty = whole = false;
      pending = [];
      recent = [];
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
const Store = makeStore(KEY, safeLS);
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
