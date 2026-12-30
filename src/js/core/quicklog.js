/* ---- quick log: "bench 80x5x3", "squat 100 5,5,4", "pull ups 12", "run 5k 24:39", "yoga 45 min", "cycling 20 km 48:00" ---- */
const allEx = () =>
  Object.values(EX)
    .filter(e => !S().exercises[e.id])
    .concat(Object.values(S().exercises));
const norm = x =>
  x
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/s\b/g, "");
const findEx = (q, first = []) => {
  const n = norm(q);
  if (n.length < 2) return null;
  let best = null,
    top = 0;
  const words = n.split(" ");
  for (const e of allEx())
    for (const name of [e.name].concat(e.alias || [])) {
      const c = norm(name),
        sc =
          c === n
            ? 100
            : c.startsWith(n)
              ? 80
              : words.every(w => c.split(" ").some(v => v.startsWith(w)))
                ? 60
                : n.length > 3 && c.includes(n)
                  ? 40
                  : 0;
      const v = sc && sc + (first.includes(e.id) ? 15 : 0) - c.length / 50;
      if (v > top) {
        top = v;
        best = e;
      }
    }
  return best;
};
/* Seconds in "45", "45 min", "1h 20", "1.5 hours", "24:39" or "1:02:10". For a plain length, "1:30" is an hour and a half. */
function readSpan(text, plain) {
  const t = text.trim().replace(/^(?:for|in)\s+/, "");
  let m;
  if ((m = /^(?:(\d+):)?(\d{1,3}):(\d\d)$/.exec(t)))
    return plain && m[1] === undefined && +m[2] < 10
      ? m[2] * 3600 + m[3] * 60
      : +(m[1] || 0) * 3600 + m[2] * 60 + +m[3];
  if ((m = /^(\d+(?:\.\d+)?)\s*(?:h|hrs?|hours?)(?:\s*(\d{1,2})\s*(?:m|mins?|minutes?)?)?$/.exec(t)))
    return Math.round(m[1] * 3600) + +(m[2] || 0) * 60;
  if ((m = /^(\d+(?:\.\d+)?)\s*(?:m|mins?|minutes?)?$/.exec(t))) return Math.round(m[1] * 60);
  return 0;
}
function readFar(r, out, word) {
  const like = U.d === "mi" ? `${word} 3 mi 24:39` : `${word} 5k 24:39`,
    d = /(\d+(?:\.\d+)?)\s*(kms?|k|miles?|mi)?(?![\d:.])/.exec(r);
  if (!d) return { ...out, hint: `Add the distance and time, like ${like}` };
  const km = +d[1] * (/^mi/.test(d[2] || "") || (!d[2] && U.d === "mi") ? U.MI : 1),
    rest = r.slice(d.index + d[0].length),
    t = /(?:(\d+):)?(\d{1,3}):(\d\d)(?!\d)/.exec(rest),
    m =
      !t &&
      /\d+(?:\.\d+)?\s*(?:(?:h|hrs?|hours?)(?:\s*\d{1,2}\s*(?:m|mins?|minutes?)?)?|m|mins?|minutes?)\b/.exec(rest);
  let sec = t ? +(t[1] || 0) * 3600 + t[2] * 60 + +t[3] : m ? readSpan(m[0]) : 0;
  if (t && !t[1] && (km / sec) * 3600 > 100) sec *= 60; /* 20 km in 1:10 is an hour and ten */
  if (!(km > 0 && km <= 500)) return { ...out, hint: `Write it like ${like}` };
  if (!sec) return { ...out, hint: `Add the time, like ${word} ${d[0].trim()} 24:39` };
  return { ...out, ok: true, km, sec, hint: `${U.dist(km)} in ${D.mmss(sec)}, ${speed({ act: out.act, km, sec })}` };
}
/* Their own days that are logged by distance or time. on: the day that is open, so there "45 min" is enough. */
function quickDay(raw, first, on) {
  const low = raw.toLowerCase(),
    days = myDays()
      .filter(d => d.type !== "sets")
      .sort((a, b) => b.name.length - a.name.length);
  let d = days.find(x => low.startsWith(x.name.toLowerCase()) && !/^[\p{L}\p{N}]/u.test(raw.slice(x.name.length))),
    cut = d ? d.name.length : 0;
  if (!d && /^\d/.test(raw) && on && (on.type === "time" || on.type === "distance") && !on.lost) d = on;
  if (!d) {
    const m = /^([^\d]+)/.exec(low),
      n = m ? norm(m[1]) : "";
    d =
      n.length > 2 &&
      !/^(run|ran|running|jog|jogged)$/.test(n) &&
      !findEx(n, first) &&
      days.find(x => norm(x.name).startsWith(n));
    if (d) cut = m[1].length;
  }
  if (!d) return null;
  const r = low.slice(cut).trim(),
    word = d.own ? d.name.toLowerCase() : "run",
    out = { kind: d.type === "time" ? "time" : "run", name: d.own ? d.name : "Run", ...(d.own ? { act: d.id } : {}) };
  if (d.type === "distance") return readFar(r, out, word);
  if (!r) return { ...out, hint: `Add the minutes, like ${word} ${lasted((d.min || 45) * 60)}` };
  const sec = readSpan(r, true);
  return sec >= 1 && sec <= 86400
    ? { ...out, ok: true, sec, hint: lasted(sec) }
    : { ...out, hint: `Write it like ${word} 45 min` };
}
function quickLog(text, first, on) {
  const raw = text.trim(),
    eg = `${U.w === "lb" ? 185 : 80} x 5`;
  if (!raw) return { hint: "" };
  const mine = quickDay(raw, first, on);
  if (mine) return mine;
  /* an exercise of their own may be called "Running lunge" or "90 degree hold" */
  const whole = allEx().find(
    e =>
      /^(?:\d|run|ran|jog)/i.test(e.name) &&
      raw.toLowerCase().startsWith(e.name.toLowerCase()) &&
      !/\S/.test(raw.charAt(e.name.length)),
  );
  if (!whole && /^(?:run|ran|running|jog|jogged)\b/i.test(raw)) {
    return readFar(raw.replace(/^\w+\s*/, "").toLowerCase(), { kind: "run", name: "Run" }, "run");
  }
  const cut = whole ? whole.name.length : raw.search(/[\d+@]/),
    said = (cut < 0 ? raw : raw.slice(0, cut)).trim(),
    rest = (cut < 0 ? "" : raw.slice(cut))
      .toLowerCase()
      .replace(/[×*]/g, "x")
      .replace(/\s*reps?$/, "")
      .trim(),
    e = whole || findEx(said, first);
  if (!e)
    return {
      hint:
        said.length < 2
          ? `Start with the exercise, like bench ${eg}`
          : /^\d[\d.:]*\s*(h|m|km?|mi)/.test(rest)
            ? `Nothing called "${said}" yet. Create it as a custom day, and this logs it.`
            : `No exercise called "${said}". Add it with the button below.`,
    };
  const out = { kind: "sets", ex: e.id, name: e.name },
    body = e.type === "bodyweight",
    kg = (x, u) => (u ? (u[0] === "l" ? x * U.LB : +x) : U.toKg(+x)),
    N = "(\\d+(?:\\.\\d+)?)",
    UN = "\\s*(kgs?|lbs?)?",
    list = x =>
      x
        .split(/[\s,]+/)
        .filter(Boolean)
        .map(Number);
  const done = sets =>
    sets.length && sets.length <= 20 && sets.every(x => x.r >= 1 && x.r <= 1000 && x.w <= 1000)
      ? { ...out, ok: true, sets, hint: say(sets) }
      : { ...out, hint: "Those numbers look off. Check the weight, reps and sets." };
  const say = x => {
    const same = x.every(y => y.r === x[0].r),
      w = x[0].w ? ` at ${U.weight(x[0].w)}` : "";
    return x.length === 1
      ? w
        ? U.lift(x[0].w, x[0].r)
        : `${x[0].r} reps`
      : same
        ? `${x.length} sets of ${x[0].r}${w}`
        : `${x.length} sets of ${listText(x.map(y => String(y.r)))}${w}`;
  };
  const rep = (n, w, r) => Array.from({ length: Math.min(+n, 99) }, () => ({ w, r: +r }));
  let m;
  if (body && (m = /^\d+(?:[\s,]+\d+)*$/.exec(rest))) return done(list(rest).map(r => ({ w: 0, r })));
  if (body && (m = /^(\d+)\s*x\s*(\d+)$/.exec(rest))) return done(rep(m[2], 0, m[1]));
  if (body && !rest) return { ...out, hint: `Add the reps, like ${said} 12` };
  const load = rest.replace(/^\+\s*/, "");
  if ((m = new RegExp(`^${N}${UN}\\s*x\\s*(\\d+)\\s*x\\s*(\\d+)$`).exec(load)))
    return done(rep(m[4], kg(m[1], m[2]), m[3]));
  if ((m = new RegExp(`^(\\d+)\\s*x\\s*(\\d+)\\s*(?:@|at)\\s*${N}${UN}$`).exec(load)))
    return done(rep(m[1], kg(m[3], m[4]), m[2]));
  if ((m = new RegExp(`^${N}${UN}(?:\\s*x\\s*|\\s+(?:for\\s+)?)(\\d+(?:[\\s,]+\\d+)*)$`).exec(load)))
    return done(list(m[3]).map(r => ({ w: kg(m[1], m[2]), r })));
  if (!load) return { ...out, hint: `Add the weight and reps, like ${said} ${eg}` };
  if ((m = new RegExp(`^${N}${UN}\\s*x?$`).exec(load))) return { ...out, hint: `Add reps, like ${said} ${m[1]} x 5` };
  return { ...out, hint: `Write it like ${said} ${body ? "12" : eg}` };
}
/* The fastest time for each distance, and the longest session of each timed activity */
const farKey = r => `${r.act || ""}|${(Math.round(r.km * 10) / 10).toFixed(1)}`;
const runBest = memo(() => {
  const o = {};
  for (const k of Object.keys(S().days).sort())
    for (const r of (S().days[k].workout || { runs: [] }).runs) {
      const b = farKey(r);
      if (!o[b] || r.sec < o[b].sec) o[b] = { ...r, day: k };
    }
  return o;
});
const timeBest = memo(() => {
  const o = {};
  for (const k of Object.keys(S().days).sort())
    for (const r of (S().days[k].workout || {}).timed || []) {
      const b = r.act || "";
      if (!o[b] || r.sec > o[b].sec) o[b] = { ...r, day: k };
    }
  return o;
});
/* Pace for a run, speed for anything else */
const speed = r =>
  isRun(r) ? U.pace(r.km, r.sec) : `${U.trim(U.fromKm(r.km) / (r.sec / 3600), 1)} ${U.d === "mi" ? "mph" : "km/h"}`;
/* What goes on each side of the bar. Works in the unit on screen. */
const plateMath = (total, barW, unit) => {
  const have = unit === "lb" ? [45, 35, 25, 10, 5, 2.5] : [25, 20, 15, 10, 5, 2.5, 1.25],
    side = [];
  let left = (total - barW) / 2;
  for (const x of have)
    while (left >= x - 1e-6 && side.length < 20) {
      side.push(x);
      left -= x;
    }
  return { side, made: barW + 2 * sum(side), off: Math.max(0, left * 2) };
};

