/* ==================================================================
   DATES: local clock, day keys, weeks that start on Monday
   ================================================================== */
const Clock = (() => {
  let offset = 0,
    fixed = null,
    bad = false;
  /* the sample planner lives on June 16 of whatever year it really is */
  const raw = QS.get("now") || (MODE === "demo" ? `${new Date().getFullYear()}-06-16T17:40` : null);
  if (raw) {
    const m = /^(\d{4})-(\d\d)-(\d\d)(?:[T ](\d\d):?(\d\d)(?::?(\d\d))?)?$/.exec(raw.trim());
    const d = m && new Date(+m[1], m[2] - 1, +m[3], m[4] ? +m[4] : 9, +(m[5] || 0), +(m[6] || 0));
    /* February 29 in a year without one would quietly become March 1 */
    if (d && d.getMonth() === m[2] - 1 && d.getDate() === +m[3]) offset = d.getTime() - Date.now();
    else bad = true;
  }
  return {
    ms: () => (fixed === null ? Date.now() + offset : fixed),
    now: () => new Date(fixed === null ? Date.now() + offset : fixed),
    min() {
      const d = this.now();
      return d.getHours() * 60 + d.getMinutes();
    },
    freeze(x) {
      fixed = x === null ? null : +x;
    },
    get faked() {
      return !!offset;
    },
    bad,
  };
})();

const D = (() => {
  const p2 = n => String(n).padStart(2, "0");
  const MON = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
  ];
  const DAY = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  /* A key is always built from the local year, month and day. */
  const key = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
  const parts = k => [+k.slice(0, 4), +k.slice(5, 7), +k.slice(8, 10)];
  const date = (k, min = 720) => {
    const [y, m, d] = parts(k);
    return new Date(y, m - 1, d, 0, min);
  };
  const num = k => {
    const [y, m, d] = parts(k);
    return Math.round(Date.UTC(y, m - 1, d) / 864e5);
  };
  const fromNum = n => {
    const d = new Date(n * 864e5);
    return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`;
  };
  const add = (k, n) => fromNum(num(k) + n);
  const dow = k => ((((num(k) + 3) % 7) + 7) % 7) + 1; /* 1 Monday ... 7 Sunday */
  const monday = k => add(k, 1 - dow(k));
  const valid = k => typeof k === "string" && /^\d{4}-\d\d-\d\d$/.test(k) && fromNum(num(k)) === k;
  return {
    MON,
    DAY,
    key,
    date,
    num,
    fromNum,
    add,
    dow,
    monday,
    valid,
    parts,
    today: () => key(Clock.now()),
    diff: (a, b) => num(b) - num(a),
    range: (a, b) => {
      const o = [];
      for (let i = num(a), e = num(b); i <= e; i++) o.push(fromNum(i));
      return o;
    },
    week: k => {
      const m = monday(k);
      return [0, 1, 2, 3, 4, 5, 6].map(i => add(m, i));
    },
    monthEnd: (y, m) => key(new Date(y, m, 0, 12)) /* m is 1..12 */,
    at: ms => {
      const d = new Date(ms);
      return { day: key(d), min: d.getHours() * 60 + d.getMinutes() };
    },
    ms: (k, min) => date(k, min).getTime(),
    short: k => {
      const [, m, d] = parts(k);
      return `${MON[m - 1].slice(0, 3)} ${d}`;
    },
    long: k => {
      const [, m, d] = parts(k);
      return `${DAY[dow(k) - 1]}, ${MON[m - 1]} ${d}${D.tail(k)}`;
    },
    /* ", 2025" for a day of another year. Around New Year the day is close enough to be clear without it. */
    tail: k =>
      k.slice(0, 4) !== D.today().slice(0, 4) && Math.abs(D.diff(D.today(), k)) > 31 ? `, ${+k.slice(0, 4)}` : "",
    /* short, with that year when it needs one */
    dated: k => D.short(k) + D.tail(k),
    dd: k => DAY[dow(k) - 1].slice(0, 3),
    dayNum: k => parts(k)[2],
    rel(k, t = D.today()) {
      const n = D.diff(t, k);
      return n === 0
        ? "Today"
        : n === 1
          ? "Tomorrow"
          : n === -1
            ? "Yesterday"
            : n > 1 && n < 7
              ? DAY[dow(k) - 1]
              : `${DAY[dow(k) - 1].slice(0, 3)}, ${D.dated(k)}`;
    },
    /* minutes from midnight to text */
    time(min, bare) {
      min = Math.round(min);
      const hh = Math.floor(min / 60) % 24,
        mm = p2(((min % 60) + 60) % 60);
      if (D.h24()) return `${p2(min >= 1440 && min % 1440 === 0 ? 24 : hh)}:${mm}`;
      return `${hh % 12 || 12}:${mm}${bare ? "" : hh < 12 ? " AM" : " PM"}`;
    },
    span(a, b) {
      return D.h24() ? `${D.time(a)}–${D.time(b)}` : `${D.time(a, a < 720 === b % 1440 < 720)}–${D.time(b)}`;
    },
    hhmm: min => `${p2(Math.floor(min / 60) % 24)}:${p2(min % 60)}`,
    fromHHMM: s => {
      const m = /^(\d\d?):(\d\d)/.exec(s || "");
      return m ? +m[1] * 60 + +m[2] : null;
    },
    len(min) {
      min = Math.round(min);
      const a = Math.floor(min / 60),
        b = min % 60;
      return a ? (b ? `${a} h ${b} min` : `${a} h`) : `${b} min`;
    },
    mmss(sec) {
      sec = Math.max(0, Math.round(sec));
      const a = Math.floor(sec / 3600),
        b = Math.floor(sec / 60) % 60,
        c = p2(sec % 60);
      return a ? `${a}:${p2(b)}:${c}` : `${b}:${c}`;
    },
    h24: () => false,
  };
})();
const up15 = m => Math.ceil(m / 15) * 15,
  near15 = m => Math.round(m / 15) * 15;
