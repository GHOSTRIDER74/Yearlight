/* ==================================================================
   PARSER: "gym at 7, deep work 9 to 12, call mom after lunch"
   Pure function. ctx = { today, now, day, set, busy(day) }
     today  day key          now   minutes since midnight
     day    the day a sentence without a day name belongs to
     set    { wake, lunchA, lunchB, dinnerA, dinnerB, bed }
     busy   existing blocks of a day: [{ start, end, title }]
   Returns [{ title, day, start, end, repeat, later, flags }]
   ================================================================== */
const Parser = (() => {
  const DN = { mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6, sun: 7 };
  const LONG = "monday|tuesday|wednesday|thursday|friday|saturday|sunday",
    SHORT = "mon|tues?|weds?|thurs?|thur|fri|sat|sun";
  const ANY = `(?:${LONG}|${SHORT})`;
  const MONTHS =
    "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
  const H = "(?:2[0-4]|[01]?\\d)",
    MER = "(?:\\s*[ap]\\.?m\\b\\.?)";
  const T = `(?:noon|midday|midnight|${H}(?:[:.][0-5]\\d)?${MER}?)`;
  const NOT =
    "(?!\\s*(?:%|x\\b|pages?|pgs?|reps?|sets?|kms?\\b|k\\b|mi\\b|miles?|kgs?|lbs?|ml\\b|oz\\b|people|books?|chapters?|times|things?|items?|min(?:ute)?s?\\b|m\\b|h\\b|hrs?\\b|hours?|days?|weeks?|months?|years?|more|percent|steps?|laps?|litres?|liters?|cups?|glasses|emails?|tasks?|questions?|problems?|(?:st|nd|rd|th)\\b))(?![\\d:])";
  const RX = (s, f = "i") => new RegExp(s, f);
  const RANGE = RX(
    `(?:\\b(?:from|between|at)\\s+|@\\s*)?(?<![\\w:.\\-–])(${T})\\s*(?:-|–|—|\\bto\\b|\\buntil\\b|\\btill?\\b)\\s*(${T})${NOT}(?![-–]\\d)(?!\\w)`,
  );
  const AT = RX(
    `(?:\\b(?:at|around|by|from|starting(?:\\s+at)?|about)\\s+|@\\s*)(\\d{4}\\b|${T})(?:\\s*o'?clock|ish)?${NOT}(?!\\w)`,
  );
  const LOOSE = RX(`(?<![\\w:.\\-–])(${H}:[0-5]\\d${MER}?|${H}(?:[:.][0-5]\\d)?${MER}|noon|midday|midnight)(?!\\w)`);
  const UNTIL = RX(`\\b(?:until|till?)\\s+(${T})${NOT}(?!\\w)`);
  const NW = {
    a: 1,
    an: 1,
    one: 1,
    two: 2,
    three: 3,
    four: 4,
    five: 5,
    six: 6,
    ten: 10,
    fifteen: 15,
    twenty: 20,
    thirty: 30,
    forty: 40,
    "forty-five": 45,
  };
  const CNT = "(?:\\d+(?:\\.\\d+)?|an?|one|two|three|four|five|six|ten|fifteen|twenty|thirty|forty(?:-five)?)";
  const DUR = [
    [RX("\\b(?:for\\s+)?(?:about\\s+)?half\\s+(?:an?\\s+)?hour\\b"), () => 30],
    [RX("\\b(?:for\\s+)?(?:an?|one)\\s+hour\\s+and\\s+a\\s+half\\b"), () => 90],
    [
      RX("\\b(?:for\\s+)?(\\d+)\\s*(?:h|hrs?|hours?)\\s*(?:and\\s+)?(\\d{1,2})(?:\\s*(?:m|mins?|minutes?))?\\b(?!:)"),
      m => +m[1] * 60 + +m[2],
    ],
    [RX("\\b(?:for\\s+)?(?:about\\s+)?\\d+\\s*[-–]\\s*(\\d+)\\s*(?:mins?|minutes?)\\b"), m => +m[1]],
    [RX(`\\b(?:for\\s+)?(?:about\\s+)?(${CNT})[\\s-]*(?:hours?|hrs?)\\b`), m => n(m[1]) * 60],
    [RX("\\b(?:for\\s+)?(?:about\\s+)?(\\d+(?:\\.\\d+)?)\\s*h\\b"), m => +m[1] * 60],
    [RX(`\\b(?:for\\s+)?(?:about\\s+)?(${CNT})[\\s-]*(?:minutes?|mins?)\\b`), m => n(m[1])],
    [RX("\\b(?:for\\s+)?(?:about\\s+)?(\\d+)\\s*m\\b"), m => +m[1]],
  ];
  const n = s => (/^\d/.test(s) ? +s : NW[s.toLowerCase()] || 0);
  const EVENING = /\b(dinner|supper|movies?|film|cinema|party|drinks?|concert|gig)\b/i;
  const ANCHOR =
    /\b(?:right\s+|straight\s+|just\s+)?(after|before)\s+(lunch|dinner|supper|bed(?:time)?|sleep(?:ing)?|waking(?:\s+up)?|i\s+wake(?:\s+up)?)\b/i;
  const MEAL_AT = /\b(?:at|over|during)\s+(lunch|dinner)(?:\s*time)?\b/i;
  const PERIOD = "(?:\\s+(morning|afternoon|evening|night))?";
  const NUMBERED =
    /\b(chapter|ch|page|pg|part|step|lesson|room|unit|day|week|level|no|number|episode|ep|season|module|task|set|problem|question|quiz|exam|test|lab|phase|sprint|version|v|act|book|volume|vol|section|assignment|hw|homework|gate|bus|line|route|floor|top|week|grade|class|iphone|ps)\.?$/i;

  const readT = raw => {
    const s = raw.toLowerCase().replace(/\s+/g, "");
    if (s === "noon" || s === "midday") return { m: 720, sure: true };
    if (s === "midnight") return { m: 1440, sure: true, midnight: true };
    if (/^\d{4}$/.test(s)) {
      const m = +s.slice(0, 2) * 60 + +s.slice(2);
      return +s.slice(0, 2) < 25 && +s.slice(2) < 60 ? { m, sure: true } : null;
    }
    const x = /^(\d{1,2})(?:[:.](\d\d))?([ap])?/.exec(s);
    if (!x) return null;
    const hh = +x[1],
      mm = +(x[2] || 0);
    if (hh * 60 + mm > 1440) return null;
    if (x[3])
      return hh > 12
        ? { m: hh * 60 + mm, sure: true }
        : { m: (hh % 12) * 60 + mm + (x[3] === "p" ? 720 : 0), sure: true, mer: x[3] };
    if (hh > 12 || hh === 0 || (x[1].length === 2 && x[1][0] === "0")) return { m: hh * 60 + mm, sure: true };
    return { h: hh, mm, sure: false };
  };
  /* Bare hours: 1-5 pm, 6-11 am, 12 noon. Evening words push 6-11 to pm. */
  const bare = (t, lean) => {
    const b = (t.h % 12) * 60 + t.mm;
    if (t.h === 12) return 720 + t.mm;
    if (lean === "am") return b;
    return t.h <= 5 || lean === "pm" ? b + 720 : b;
  };
  const lengthOf = s =>
    /^\s*(?:call|phone|ring)\b/i.test(s)
      ? 15
      : /\b(gym|work\s?-?out|training|lifting|(?:leg|push|pull|upper|lower)\s+day)\b/i.test(s)
        ? 60
        : /\b(breakfast|brunch|lunch|dinner|supper|meal)\b/i.test(s)
          ? 60
          : /\b(call|phone|ring)\b/i.test(s)
            ? 15
            : 30;
  const trailing = s => {
    const m = /^(.*\S)\s+(\d{1,2})\s*$/.exec(s);
    return m && +m[2] >= 1 && +m[2] <= 12 && !NUMBERED.test(m[1]) && !/[\d$€£#x×*]$/i.test(m[1]) ? m : null;
  };
  const timed = s =>
    RANGE.test(s) ||
    AT.test(s) ||
    LOOSE.test(s) ||
    ANCHOR.test(s) ||
    MEAL_AT.test(s) ||
    UNTIL.test(s) ||
    DUR.some(d => d[0].test(s)) ||
    !!trailing(s);

  function split(text) {
    let s = text.replace(/[\u2018\u2019]/g, "'").replace(/\u00a0/g, " ");
    s = s.replace(RX(`\\b(between)\\s+(${T})\\s+and\\s+(${T})`, "gi"), "from $2 to $3");
    s = s.replace(
      RX(`\\bevery\\s+(${ANY}s?(?:\\s*(?:,|and|&|\\+|/)\\s*(?:and\\s+)?${ANY}s?)+)\\b`, "gi"),
      (m, a) =>
        "every " +
        a
          .split(/\s*(?:,|and|&|\+|\/)\s*/i)
          .filter(Boolean)
          .join("+"),
    );
    s = s.replace(/\b(hour)\s+and\s+(a\s+half)\b/gi, "$1 $2");
    const out = [];
    for (const piece of s.split(/[,;\n]+|\b(?:and\s+)?then\b/i)) {
      const bits = piece.split(/\s+and\s+/i);
      let cur = bits[0];
      for (let i = 1; i < bits.length; i++) {
        const rest = bits.slice(i).join(" and ");
        if (timed(cur) && timed(rest)) {
          out.push(cur);
          cur = bits[i];
        } else cur += " and " + bits[i];
      }
      out.push(cur);
    }
    return out.map(x => x.trim()).filter(x => /[\p{L}\p{N}]/u.test(x));
  }

  function segment(text, ctx, carry) {
    let s = ` ${text} `;
    const it = { flags: [], lean: null, day: null, repeat: null };
    const take = rx => {
      const m = rx.exec(s);
      if (m) s = s.slice(0, m.index) + " " + s.slice(m.index + m[0].length);
      return m;
    };
    const period = p => {
      if (!p) return;
      p = p.toLowerCase();
      it.period = p;
      it.lean = p === "morning" ? "am" : "pm";
    };
    let m;
    if (take(/^\s*(?:later|someday|sometime)\b\s*[:,]?/i) || take(/\b(?:later|someday|sometime|whenever)\s*$/i))
      it.later = true;
    /* repeats */
    if (
      (m = take(
        RX(
          `\\bevery\\s+(?:single\\s+)?(week\\s?days?|work\\s?days?|weekends?|day|morning|afternoon|evening|night|${ANY}s?(?:\\+${ANY}s?)*)\\b${PERIOD}`,
        ),
      ))
    ) {
      const w = m[1].toLowerCase();
      period(m[2]);
      if (/^w(eek|ork)\s?day/.test(w)) it.repeat = { type: "weekdays" };
      else if (/^weekend/.test(w)) it.repeat = { type: "days", days: [6, 7] };
      else if (/^(day|morning|afternoon|evening|night)$/.test(w)) {
        it.repeat = { type: "daily" };
        if (w !== "day") period(w);
      } else it.repeat = { type: "days", days: [...new Set(w.split("+").map(x => DN[x.slice(0, 3)]))].sort() };
    } else if ((m = take(/\b(?:on\s+)?(weekdays|weekends)\b/i)))
      it.repeat = /day/i.test(m[1]) ? { type: "weekdays" } : { type: "days", days: [6, 7] };
    else if (take(/\b(?:daily|everyday)\b/i)) it.repeat = { type: "daily" };
    else if ((m = take(RX(`\\b(?:on\\s+)?(${LONG})s\\b${PERIOD}`)))) {
      it.repeat = { type: "days", days: [DN[m[1].slice(0, 3).toLowerCase()]] };
      period(m[2]);
    }
    /* days */
    let at = -1;
    const day = (rx, f) => {
      const q = rx.exec(s);
      if (!q) return false;
      at = q.index;
      const k = f(q);
      if (!k) return false;
      s = s.slice(0, q.index) + " " + s.slice(q.index + q[0].length);
      it.day = k;
      return true;
    };
    const wd = q => {
      const w = DN[q[2].slice(0, 3).toLowerCase()],
        cur = D.dow(ctx.today);
      let add = (w - cur + 7) % 7 || 7;
      if (/next/i.test(q[1] || "")) add = w - cur + 7;
      period(q[3]);
      return D.add(ctx.today, add);
    };
    if (!it.repeat) {
      day(/\b(?:the\s+)?day\s+after\s+(?:tomorrow|tmrw|tmr)\b/i, () => D.add(ctx.today, 2)) ||
        day(RX(`\\b(?:tomorrow|tomorow|tommorow|tommorrow|tmrw|tmr|tmw)\\b${PERIOD}`), q => {
          period(q[1]);
          return D.add(ctx.today, 1);
        }) ||
        day(/\btonight\b/i, () => {
          period("night");
          return ctx.today;
        }) ||
        day(/\btoday\b/i, () => ctx.today) ||
        day(/\bthis\s+(morning|afternoon|evening)\b/i, q => {
          period(q[1]);
          return ctx.today;
        }) ||
        day(
          RX(`\\b(?:on\\s+)?(?:the\\s+)?(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${MONTHS})\\b(?:\\s+(20\\d\\d))?`),
          q => dated(ctx, q[2], +q[1], q[3]),
        ) ||
        day(
          RX(`\\b(?:on\\s+)?(${MONTHS})\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:\\s+(20\\d\\d))?(?!\\s*(?:[ap]m\\b|:))`),
          q => dated(ctx, q[1], +q[2], q[3]),
        ) ||
        day(RX(`\\b(on\\s+|next\\s+|this\\s+|by\\s+|coming\\s+)?(${LONG})\\b${PERIOD}`), wd) ||
        day(RX(`\\b(on\\s+|next\\s+|this\\s+|by\\s+)(${SHORT})\\b${PERIOD}`), wd) ||
        day(
          RX(`\\b()(${SHORT})\\b(?=\\s*$|\\s+(?:at|from|@|for|morning|afternoon|evening|night|\\d)|\\s*:)${PERIOD}`),
          wd,
        );
      if (it.day && s.slice(0, at).trim() === "" && !/^\s*$/.test(s)) it.leads = true;
    }
    /* now, in 20 minutes */
    if ((m = take(RX(`\\bin\\s+(half\\s+an?|${CNT})\\s*(hours?|hrs?|h|minutes?|mins?|m)\\b`)))) {
      const x = /^half/i.test(m[1]) ? 30 : n(m[1]) * (/^h/i.test(m[2]) ? 60 : 1);
      it.start = Math.ceil((ctx.now + x) / 5) * 5;
      it.sure = true;
      it.day = ctx.today;
    } else if (take(/\b(?:right\s+)?now\b/i)) {
      it.start = Math.floor(ctx.now / 5) * 5;
      it.sure = true;
      it.day = ctx.today;
      it.isNow = true;
    }
    /* spoken times */
    s = s
      .replace(/\bhalf\s+past\s+(\d{1,2})\b/i, "at $1:30")
      .replace(/\bquarter\s+past\s+(\d{1,2})\b/i, "at $1:15")
      .replace(/\bquarter\s+to\s+(\d{1,2})\b/i, (q, x) => `at ${((+x + 10) % 12) + 1}:45`)
      .replace(/\bat\s+at\b/i, "at");
    const evening = EVENING.test(s);
    for (const [rx, f] of DUR)
      if ((m = rx.exec(s))) {
        const v = Math.round(f(m));
        if (v > 0) {
          it.len = Math.min(v, 1440);
          take(rx);
          break;
        }
      }
    if (it.start === undefined && (m = take(RANGE))) {
      it.a = readT(m[1]);
      it.b = readT(m[2]);
    }
    if (it.start === undefined && !it.a && (m = take(AT))) it.a = readT(m[1]);
    if (it.start === undefined && !it.a && (m = take(LOOSE))) it.a = readT(m[1]);
    if (!it.a && it.start === undefined && (m = take(UNTIL))) it.until = readT(m[1]);
    if (!it.a && it.start === undefined && (m = take(ANCHOR))) it.anchor = [m[1].toLowerCase(), m[2].toLowerCase()];
    if (!it.a && it.start === undefined && !it.anchor && s.replace(MEAL_AT, "").trim() && (m = take(MEAL_AT)))
      it.anchor = ["at", m[1].toLowerCase()];
    if (!it.a && it.start === undefined && !it.anchor && (m = trailing(s.trim()))) {
      it.a = readT(m[2]);
      s = m[1];
    }
    if (!it.period && (m = take(/\b(?:in\s+the|at)\s+(morning|afternoon|evening|night)\b/i))) period(m[1]);
    if (!it.lean && evening) it.lean = "pm";
    /* what is left is the title */
    s = s.replace(/\s+/g, " ").trim();
    for (let p = ""; p !== s;) {
      p = s;
      s = s
        .replace(/^(?:[-–:.@&+]+|(?:and|at|on|for|from|by)\b)\s*/i, "")
        .replace(/\s*(?:[-–:.@&+]+|\b(?:and|at|on|for|from|by|in|around|about|the))$/i, "")
        .trim();
    }
    it.title = cap(s) || "";
    if (!it.title) {
      it.title = "Block";
      it.flags.push("noname");
    }
    if (it.len === undefined) it.len = null;
    if (carry && !it.day && !it.repeat) it.day = carry;
    return it;
  }
  function dated(ctx, mon, d, y) {
    const mm =
        ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"].indexOf(
          mon.slice(0, 3).toLowerCase(),
        ) + 1,
      p = x => String(x).padStart(2, "0");
    let yy = y ? +y : +ctx.today.slice(0, 4),
      k = `${yy}-${p(mm)}-${p(d)}`;
    /* the next time that date comes round: for February 29 that can be years away */
    for (let i = 0; !y && i < 8 && (k < ctx.today || !D.valid(k)); i++) k = `${++yy}-${p(mm)}-${p(d)}`;
    return D.valid(k) ? k : null;
  }
  const matches = (r, k) => {
    const w = D.dow(k);
    return r.type === "daily" || (r.type === "weekdays" ? w < 6 : (r.days || []).includes(w));
  };

  /* Turns the words of one item into minutes. */
  function resolve(it, ctx) {
    const today = it.day === ctx.today,
      set = ctx.set,
      passed = x => today && !it.repeat && x < ctx.now;
    if (it.start !== undefined) {
      it.end = it.start + (it.len || lengthOf(it.title));
      return;
    }
    if (!it.a) return;
    const { a, b } = it;
    let s, e;
    if (a.sure) s = a.midnight ? 0 : a.m;
    else if (b && b.sure && b.mer) {
      const hi = (a.h % 12) * 60 + a.mm + (b.mer === "p" ? 720 : 0),
        lo = (a.h % 12) * 60 + a.mm;
      s = hi < b.m ? hi : lo < b.m ? lo : lo + 720;
    } else if (b && b.sure) {
      s = bare(a, it.lean);
      if (s >= b.m) s = (a.h % 12) * 60 + a.mm;
    } else s = bare(a, it.lean);
    if (b) {
      if (b.sure) e = b.m <= s ? b.m + 1440 : b.m;
      else {
        e = (b.h % 12) * 60 + b.mm;
        while (e <= s) e += 720;
      }
    } else e = s + (it.len || lengthOf(it.title));
    /* "10 to 11" said at ten past ten is going on right now */
    const running = !!b && passed(s) && e > ctx.now;
    /* an unmarked morning time that is already gone means this evening, if there is still an evening */
    if (!a.sure && !(b && b.sure) && s < 720 && it.lean !== "am" && passed(s) && !running) {
      const S2 = s + 720,
        E2 = e + 720;
      if (S2 < set.bed && (!b || E2 <= set.bed)) {
        s = S2;
        e = E2;
      }
    }
    if (passed(s) && !running) it.flags.push("passed");
    if (s >= 1440) {
      s -= 1440;
      e -= 1440;
    }
    if (e > 1440) {
      e = 1440;
      it.flags.push("cut");
    }
    it.start = s;
    it.end = e;
  }

  function parse(text, ctx) {
    const items = [];
    let carry = null;
    for (const seg of split(text)) {
      const it = segment(seg, ctx, carry);
      if (it.leads) carry = it.day;
      items.push(it);
    }
    const taken = new Map(),
      base = ctx.day || ctx.today;
    const busy = k => {
      if (!taken.has(k))
        taken.set(
          k,
          (ctx.busy ? ctx.busy(k) : []).map(b => ({ start: b.start, end: b.end, title: b.title || "" })),
        );
      return taken.get(k);
    };
    const hit = (k, s, e) => busy(k).filter(b => b.start < e && b.end > s);
    const floor = k => (k === ctx.today ? ctx.now : ctx.set.wake);
    const gap = (k, from, len, limit = 1440) => {
      let t = up15(from);
      for (let i = 0; i < 400; i++) {
        const x = hit(k, t, t + len);
        if (!x.length) return t + len <= limit ? t : null;
        t = up15(Math.max(...x.map(b => b.end)));
      }
      return null;
    };
    const claim = it => busy(it.day).push({ start: it.start, end: it.end, title: it.title });
    for (const it of items) {
      if (it.repeat) {
        let k = base < ctx.today ? ctx.today : base;
        for (let i = 0; i < 8 && !matches(it.repeat, k); i++) k = D.add(k, 1);
        it.day = k;
      }
      if (!it.day) it.day = base;
      if (it.later) continue;
      resolve(it, ctx);
      if (it.repeat && it.start !== undefined && it.day === ctx.today && it.start < ctx.now) {
        do it.day = D.add(it.day, 1);
        while (!matches(it.repeat, it.day));
      }
      if (it.start !== undefined) {
        const over = hit(it.day, it.start, it.end);
        if (over.length) {
          it.flags.push("overlap");
          it.over = over[0].title;
        }
        claim(it);
      }
    }
    const find = (k, word) =>
      busy(k)
        .filter(b => RX(`\\b${word}\\b`).test(b.title))
        .sort((a, b) => a.start - b.start)[0];
    /* then the ones tied to a meal, to bed, or to another block */
    for (const it of items) {
      if (it.start !== undefined || it.later) continue;
      const set = ctx.set;
      let side = null,
        at;
      if (!it.anchor && !it.until) {
        const m = /^(.+?)\s+(after|before)\s+(.+)$/i.exec(it.title),
          o = m && busy(it.day).find(b => b.title && b.title.toLowerCase() === m[3].toLowerCase());
        if (o) {
          side = m[2].toLowerCase();
          at = side === "after" ? o.end : o.start;
          it.title = m[1];
        } else if (!it.period && /^(lunch|dinner|supper)\b/i.test(it.title)) {
          side = "after";
          at = /^lunch/i.test(it.title) ? set.lunchA : set.dinnerA;
          if (it.day === ctx.today && at < ctx.now) side = null;
        }
      } else if (it.anchor) {
        const [w, what] = it.anchor,
          meal = /lunch/.test(what) ? "lunch" : /dinner|supper/.test(what) ? "dinner" : null,
          o = meal && find(it.day, meal);
        side = w === "before" ? "before" : "after";
        at = meal
          ? o
            ? w === "after"
              ? o.end
              : o.start
            : w === "after"
              ? set[meal + "B"]
              : set[meal + "A"]
          : /bed|sleep/.test(what)
            ? set.bed
            : set.wake;
      }
      if (!side) continue;
      const len = it.len || lengthOf(it.title),
        low = it.day === ctx.today && !it.repeat ? ctx.now : 0;
      let s;
      if (side === "after") {
        s = gap(it.day, Math.max(at, low), len);
        if (s === null) s = Math.min(at, 1440 - len);
      } else {
        s = at - len;
        for (let i = 0; i < 40; i++) {
          const x = hit(it.day, s, s + len);
          if (!x.length) break;
          s = Math.min(...x.map(b => b.start)) - len;
        }
        if (s < low || s < 0) {
          s = Math.max(0, at - len);
          if (s < low) it.flags.push("passed");
        }
      }
      it.start = s;
      it.end = Math.min(1440, s + len);
      claim(it);
    }
    /* and the rest go, in order, into the first free gaps */
    const cursor = {};
    for (const it of items) {
      if (it.start !== undefined || it.later) continue;
      const len = it.len || lengthOf(it.title),
        P = {
          morning: [ctx.set.wake, 720],
          afternoon: [720, 1080],
          evening: [1080, ctx.set.bed],
          night: [Math.max(1080, ctx.set.bed - 180), ctx.set.bed],
        }[it.period];
      const past = it.day < ctx.today,
        from = Math.max(past ? ctx.set.wake : floor(it.day), P ? P[0] : 0, cursor[it.day] || 0);
      let s = gap(it.day, from, it.until ? 5 : len, Math.max(ctx.set.bed, P ? P[1] : 0)),
        e;
      if (it.until && s !== null) {
        let u = it.until.sure ? it.until.m : bare(it.until, it.lean);
        if (u <= s && !it.until.sure) u += 720;
        e = u;
        if (u <= s) s = null;
      }
      if (s === null) {
        it.later = true;
        it.flags.push("full");
        continue;
      }
      it.start = s;
      it.end = e || s + len;
      if (it.end > 1440) it.end = 1440;
      claim(it);
      cursor[it.day] = it.end;
    }
    return items.map(it => ({
      title: it.title,
      day: it.day,
      start: it.later ? null : it.start,
      end: it.later ? null : it.end,
      len: it.later ? it.len || lengthOf(it.title) : it.end - it.start,
      repeat: it.repeat,
      later: !!it.later,
      over: it.over,
      flags: it.start >= ctx.set.bed && !it.later ? it.flags.concat("night") : it.flags,
    }));
  }
  const FLAG = {
    passed: "already passed",
    cut: "ends at midnight",
    overlap: "overlaps",
    noname: "needs a name",
    full: "no free time left today",
    fullThen: "no free time left that day",
    night: "after bedtime",
  };
  return {
    parse,
    matches,
    lengthOf,
    FLAG,
    note: it =>
      it.flags
        .map(f =>
          f === "overlap" ? `overlaps ${it.over}` : FLAG[f === "full" && it.day !== D.today() ? "fullThen" : f],
        )
        .join(", "),
  };
})();
