/* ==================================================================
   CALENDAR FILES: reading and writing .ics text
   Pure functions: text in, plain objects out. Nothing is saved from here.

   A "wall" is a clock reading written as a number: the milliseconds from 1970 to that date and time, as if it were UTC.
   Repeats are worked out on the clock of the event's own time zone and only then moved to the clock here, because a
   9 o'clock meeting in New York stays at 9 there and shifts here when the two places change their clocks on different days.

   Ics.read gives events = [{ uid, title, repeats, blocks, notes, ... }]. Every block and every repeat has a key that
   stays the same from one reading to the next, so a second import can find what the first one made.
   ================================================================== */
const Ics = (() => {
  const DAY = 864e5,
    MIN = 6e4,
    LIMIT = { bytes: 20e6, events: 20000, line: 1e5, dates: 5000, add: 5000, clocks: 5e4, work: 8e5, ops: 1e6 };
  /* ops: the steps one rule or one time zone may take, far more than a real one needs. It keeps each turn short.
     work: the same for a whole file, where one is a start worked out or OPS steps. It is a few seconds, and then it stops.
     clocks: the clock changes that all time zones of a file may list one by one. One zone may list as many as `dates`. */
  const OPS = 50;
  const SHORT = 15; /* minutes given to an event that has no length, or none that fits a day */
  const PRODID = "-//Yearlight//Yearlight 2//EN",
    OWN = "@yearlight";
  const dayNo = w => Math.floor(w / DAY),
    /* The date of a day number, counted in years that begin on March 1. Ten times faster than a Date for each day of a rule. */
    ymd = n => {
      const z = n + 719468,
        era = Math.floor(z / 146097),
        e = z - era * 146097,
        y = Math.floor((e - Math.floor(e / 1460) + Math.floor(e / 36524) - Math.floor(e / 146096)) / 365),
        d = e - (365 * y + Math.floor(y / 4) - Math.floor(y / 100)),
        p = Math.floor((5 * d + 2) / 153),
        m = p < 10 ? p + 3 : p - 9;
      return [y + era * 400 + (m < 3 ? 1 : 0), m, d - Math.floor((153 * p + 2) / 5) + 1];
    },
    numOf = (y, m, d) => Date.UTC(y, m - 1, d) / DAY,
    dow = n => ((((n + 3) % 7) + 7) % 7) + 1 /* 1 Monday ... 7 Sunday, as in D */,
    monthLen = (y, m) => numOf(y, m + 1, 1) - numOf(y, m, 1),
    p2 = n => String(n).padStart(2, "0"),
    stampDay = n => D.fromNum(n).replace(/-/g, ""),
    stamp = w => `${stampDay(dayNo(w))}T${p2(Math.floor((w % DAY) / 36e5))}${p2(Math.floor((w % 36e5) / MIN))}00`;

  /* ---------------- time zones ---------------- */
  /* off(ms): how far the clocks there are ahead of UTC at that moment. Most days have one answer, so it is kept per day. */
  function zoneOf(name, look) {
    const days = new Map();
    const off = ms => {
      const n = dayNo(ms);
      let x = days.get(n);
      if (x === undefined) {
        const a = look(n * DAY),
          b = look((n + 1) * DAY - 1);
        days.set(n, (x = a === b ? a : null));
      }
      return x === null ? look(ms) : x;
    };
    return {
      name,
      off,
      wall: ms => ms + off(ms),
      /* An hour that comes twice means the first one. An hour that is skipped is read with the clock from before the change. */
      utc(w) {
        const a = off(w - DAY),
          b = off(w + DAY);
        return a !== b && off(w - a) !== a && off(w - b) === b ? w - b : w - a;
      },
    };
  }
  const UTC = zoneOf("UTC", () => 0);
  const named = new Map();
  function intlZone(name) {
    if (named.has(name)) return named.get(name);
    let z = null;
    try {
      const f = new Intl.DateTimeFormat("en-US", {
        timeZone: name,
        hourCycle: "h23",
        year: "numeric",
        month: "numeric",
        day: "numeric",
        hour: "numeric",
        minute: "numeric",
        second: "numeric",
      });
      z = zoneOf(name, ms => {
        const o = {};
        for (const p of f.formatToParts(ms)) o[p.type] = +p.value;
        return Date.UTC(o.year, o.month - 1, o.day, o.hour, o.minute, o.second) - Math.floor(ms / 1000) * 1000;
      });
    } catch (e) {
      /* not a name the browser knows */
    }
    if (named.size > 500) named.clear();
    named.set(name, z);
    return z;
  }
  /* The clock of this computer */
  function home() {
    let name = "";
    try {
      name = Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch (e) {
      /* then without its name */
    }
    /* Browsers still say some old names. Calendars write the new ones. */
    name =
      { "Asia/Calcutta": "Asia/Kolkata", "Asia/Katmandu": "Asia/Kathmandu", "Asia/Saigon": "Asia/Ho_Chi_Minh" }[name] ||
      name;
    return (name && intlZone(name)) || zoneOf("", ms => -new Date(ms).getTimezoneOffset() * MIN);
  }
  /* Windows has names of its own for time zones, and Outlook writes them. From the Unicode CLDR list. */
  const WINDOWS = new Map(
    `Dateline=Etc/GMT+12|UTC-11=Etc/GMT+11|Aleutian=America/Adak|Hawaiian=Pacific/Honolulu
      |Marquesas=Pacific/Marquesas|Alaskan=America/Anchorage|UTC-09=Etc/GMT+9|Pacific=America/Los_Angeles
      |Pacific Standard Time (Mexico)=America/Tijuana|UTC-08=Etc/GMT+8|US Mountain=America/Phoenix
      |Mountain=America/Denver|Mountain Standard Time (Mexico)=America/Mazatlan|Yukon=America/Whitehorse
      |Central America=America/Guatemala|Central=America/Chicago|Central Standard Time (Mexico)=America/Mexico_City
      |Easter Island=Pacific/Easter|Canada Central=America/Regina|SA Pacific=America/Bogota|Eastern=America/New_York
      |Eastern Standard Time (Mexico)=America/Cancun|Haiti=America/Port-au-Prince|Cuba=America/Havana
      |US Eastern=America/Indiana/Indianapolis|Turks And Caicos=America/Grand_Turk|Atlantic=America/Halifax
      |Venezuela=America/Caracas|SA Western=America/La_Paz|Central Brazilian=America/Cuiaba
      |Pacific SA=America/Santiago|Paraguay=America/Asuncion|Newfoundland=America/St_Johns
      |E. South America=America/Sao_Paulo|SA Eastern=America/Cayenne|Argentina=America/Argentina/Buenos_Aires
      |Tocantins=America/Araguaina|Greenland=America/Nuuk|Montevideo=America/Montevideo
      |Magallanes=America/Punta_Arenas|Saint Pierre=America/Miquelon|Bahia=America/Bahia|UTC-02=Etc/GMT+2
      |Azores=Atlantic/Azores|Cape Verde=Atlantic/Cape_Verde|UTC=UTC|GMT=Europe/London|Greenwich=Atlantic/Reykjavik
      |Sao Tome=Africa/Sao_Tome|Morocco=Africa/Casablanca|W. Europe=Europe/Berlin|Central Europe=Europe/Budapest
      |Romance=Europe/Paris|Central European=Europe/Warsaw|W. Central Africa=Africa/Lagos|Namibia=Africa/Windhoek
      |Jordan=Asia/Amman|GTB=Europe/Bucharest|Middle East=Asia/Beirut|Egypt=Africa/Cairo|E. Europe=Europe/Chisinau
      |Syria=Asia/Damascus|West Bank=Asia/Hebron|South Africa=Africa/Johannesburg|FLE=Europe/Kiev
      |Israel=Asia/Jerusalem|Jerusalem=Asia/Jerusalem|South Sudan=Africa/Juba|Kaliningrad=Europe/Kaliningrad
      |Sudan=Africa/Khartoum|Libya=Africa/Tripoli|Arabic=Asia/Baghdad|Turkey=Europe/Istanbul|Arab=Asia/Riyadh
      |Belarus=Europe/Minsk|Russian=Europe/Moscow|E. Africa=Africa/Nairobi|Volgograd=Europe/Volgograd
      |Iran=Asia/Tehran|Arabian=Asia/Dubai|Astrakhan=Europe/Astrakhan|Azerbaijan=Asia/Baku
      |Russia Time Zone 3=Europe/Samara|Mauritius=Indian/Mauritius|Saratov=Europe/Saratov|Georgian=Asia/Tbilisi
      |Caucasus=Asia/Yerevan|Afghanistan=Asia/Kabul|West Asia=Asia/Tashkent|Qyzylorda=Asia/Qyzylorda
      |Ekaterinburg=Asia/Yekaterinburg|Pakistan=Asia/Karachi|India=Asia/Kolkata|Sri Lanka=Asia/Colombo
      |Nepal=Asia/Kathmandu|Central Asia=Asia/Bishkek|Bangladesh=Asia/Dhaka|Omsk=Asia/Omsk|Myanmar=Asia/Yangon
      |SE Asia=Asia/Bangkok|Altai=Asia/Barnaul|W. Mongolia=Asia/Hovd|North Asia=Asia/Krasnoyarsk
      |N. Central Asia=Asia/Novosibirsk|Tomsk=Asia/Tomsk|China=Asia/Shanghai|North Asia East=Asia/Irkutsk
      |Singapore=Asia/Singapore|W. Australia=Australia/Perth|Taipei=Asia/Taipei|Ulaanbaatar=Asia/Ulaanbaatar
      |Aus Central W.=Australia/Eucla|Transbaikal=Asia/Chita|Tokyo=Asia/Tokyo|North Korea=Asia/Pyongyang
      |Korea=Asia/Seoul|Yakutsk=Asia/Yakutsk|Cen. Australia=Australia/Adelaide|AUS Central=Australia/Darwin
      |E. Australia=Australia/Brisbane|AUS Eastern=Australia/Sydney|West Pacific=Pacific/Port_Moresby
      |Tasmania=Australia/Hobart|Vladivostok=Asia/Vladivostok|Lord Howe=Australia/Lord_Howe
      |Bougainville=Pacific/Bougainville|Russia Time Zone 10=Asia/Srednekolymsk|Magadan=Asia/Magadan
      |Norfolk=Pacific/Norfolk|Sakhalin=Asia/Sakhalin|Central Pacific=Pacific/Guadalcanal
      |Russia Time Zone 11=Asia/Kamchatka|New Zealand=Pacific/Auckland|UTC+12=Etc/GMT-12|Fiji=Pacific/Fiji
      |Chatham Islands=Pacific/Chatham|UTC+13=Etc/GMT-13|Tonga=Pacific/Tongatapu|Samoa=Pacific/Apia
      |Line Islands=Pacific/Kiritimati|Kamchatka=Asia/Kamchatka|Mid-Atlantic=Etc/GMT+2|Mexico=America/Mexico_City
      |Armenian=Asia/Yerevan`
      .split(/\s*\|/)
      .map(x => {
        const i = x.lastIndexOf("=");
        return [x.slice(0, i).toLowerCase(), x.slice(i + 1)];
      }),
  );
  const windowsZone = id => {
    const k = id.trim().toLowerCase(),
      name = WINDOWS.get(k) || WINDOWS.get(k.replace(/ (standard|daylight|summer) time$/, ""));
    return name ? intlZone(name) : null;
  };
  /* A zone the file describes itself. subs: { w, from, to, rule, more }, one for each kind of clock change.
     Its rules are worked out once for each stretch of a year. A made-up zone could still keep the page busy for minutes, so
     there is a limit: past it `over` is set, and what is said about the clock no longer counts. */
  function fileZone(name, subs, spend) {
    if (!subs.length) return null;
    const fixed = [],
      rules = subs.filter(s => s.rule),
      years = new Map(),
      YEAR = 366 * DAY;
    let ops = 0;
    const starts = (s, lo, hi) => {
      if (z.over) return { list: [], last: null };
      const x = expand(s.rule, s.w, lo, hi);
      const n = 100 + x.ops + x.list.length * 10;
      spend(n);
      if ((ops += n) > LIMIT.ops) z.over = true;
      return x;
    };
    const last = (list, ms) => {
      let lo = 0,
        hi = list.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (list[mid][0] <= ms) lo = mid + 1;
        else hi = mid;
      }
      return lo ? list[lo - 1] : null;
    };
    const yearOf = ms => {
      const n = Math.floor(ms / YEAR);
      if (!years.has(n)) {
        const lo = n * YEAR - 800 * DAY,
          l = rules
            .filter(s => s.rule.until === null || s.rule.until >= lo)
            .flatMap(s => starts(s, lo, (n + 1) * YEAR + 2 * DAY).list.map(w => [w - s.from, s.to]));
        years.set(
          n,
          l.reverse().sort((a, b) => a[0] - b[0]),
        ); /* of two at one moment the first in the file counts */
      }
      return years.get(n);
    };
    const z = zoneOf(name, ms => {
      const a = last(fixed, ms),
        b = last(yearOf(ms), ms);
      return b && (!a || b[0] > a[0]) ? b[1] : a ? a[1] : fixed[0][2];
    });
    for (const s of subs) for (const w of [s.w, ...s.more]) fixed.push([w - s.from, s.to, s.from]);
    for (const s of rules)
      if (s.rule.until !== null || s.rule.count) {
        const end = starts(s, s.rule.until === null ? s.w : s.rule.until - 800 * DAY, Infinity);
        if (end.last !== null) fixed.push([end.last - s.from, s.to, s.from]);
      }
    fixed.sort((a, b) => a[0] - b[0]);
    return z;
  }

  /* ---------------- repeat rules ---------------- */
  const DAYS = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"];
  const ints = (s, a, b) => {
    const l = s.split(",").map(Number);
    return l.length <= 400 && l.every(n => Number.isInteger(n) && n && n >= a && n <= b) ? l : null;
  };
  /* The rule as numbers, or { bad: why it cannot be read }. A part nobody here understands is never skipped in silence. */
  function readRule(text, w0) {
    const r = { freq: "", int: 1, count: 0, until: null, untilText: "", byday: null, monthday: null, month: null };
    r.setpos = null;
    r.wkst = 1;
    const bad = why => ({ bad: why }),
      odd = bad("It repeats by a rule this planner cannot read");
    for (const part of text.trim().split(";")) {
      if (!part) continue;
      const i = part.indexOf("="),
        k = part.slice(0, i).trim().toUpperCase(),
        v = part
          .slice(i + 1)
          .trim()
          .toUpperCase();
      if (i < 1) return odd;
      if (k === "FREQ") r.freq = v;
      else if (k === "INTERVAL") {
        if (!/^\d{1,4}$/.test(v) || !+v) return odd;
        r.int = +v;
      } else if (k === "COUNT") {
        if (!/^\d{1,9}$/.test(v) || !+v) return odd;
        r.count = +v;
      } else if (k === "UNTIL") r.untilText = v;
      else if (k === "WKST") {
        r.wkst = DAYS.indexOf(v) + 1;
        if (!r.wkst) return odd;
      } else if (k === "BYDAY") {
        const l = v.split(",").map(x => /^([+-]?\d{1,2})?(MO|TU|WE|TH|FR|SA|SU)$/.exec(x.trim()));
        if (l.length > 400 || !l.every(Boolean)) return odd;
        r.byday = l.map(m => ({ n: +(m[1] || 0), d: DAYS.indexOf(m[2]) + 1 }));
      } else if (k === "BYMONTHDAY") {
        if (!(r.monthday = ints(v, -31, 31))) return odd;
      } else if (k === "BYMONTH") {
        if (!(r.month = ints(v, 1, 12))) return odd;
      } else if (k === "BYSETPOS") {
        if (!(r.setpos = ints(v, -366, 366))) return odd;
      } else if (k === "BYHOUR" || k === "BYMINUTE" || k === "BYSECOND") {
        /* Some programs repeat the hour of the event here, which changes nothing */
        const own = { BYHOUR: 36e5, BYMINUTE: MIN, BYSECOND: 1000 }[k],
          of = k === "BYHOUR" ? 24 : 60;
        if (!/^\d+$/.test(v) || +v !== Math.floor(w0 / own) % of) return bad("It repeats several times a day");
      } else return odd;
    }
    if (/^(HOURLY|MINUTELY|SECONDLY)$/.test(r.freq)) return bad("It repeats several times a day");
    if (!/^(DAILY|WEEKLY|MONTHLY|YEARLY)$/.test(r.freq)) return odd;
    if (r.byday && /^(DAILY|WEEKLY)$/.test(r.freq) && r.byday.some(x => x.n)) return odd;
    /* Is that the second Friday of the month or of the year? Programs disagree. */
    if (r.freq === "YEARLY" && r.monthday && !r.month && r.byday && r.byday.some(x => x.n)) return odd;
    if ((r.monthday && r.freq === "WEEKLY") || (r.setpos && r.freq === "DAILY")) return odd;
    return r;
  }
  /* The days of one month that a rule names */
  function monthDays(r, y, m, own) {
    const a = numOf(y, m, 1),
      len = monthLen(y, m),
      out = [];
    const md = r.monthday || (r.byday ? null : [own]);
    for (let d = 1; d <= len; d++) {
      if (md && !md.includes(d) && !md.includes(d - len - 1)) continue;
      if (r.byday) {
        const w = dow(a + d - 1),
          up = Math.ceil(d / 7),
          down = -Math.ceil((len - d + 1) / 7);
        if (!r.byday.some(x => x.d === w && (!x.n || x.n === up || x.n === down))) continue;
      }
      out.push(a + d - 1);
    }
    return out;
  }
  /* Every start of a rule from lo to hi, as walls. more: it goes on after hi. last: the last one counted. over: it gave up.
     odd: the event's own date is not one the rule names. It still takes place, and still counts. */
  function expand(r, w0, lo, hi) {
    const s0 = dayNo(w0),
      tod = w0 - s0 * DAY,
      from = dayNo(lo),
      to = hi === Infinity ? Infinity : dayNo(hi),
      [y0, m0, d0] = ymd(s0),
      week0 = s0 - ((dow(s0) - r.wkst + 7) % 7),
      wd = r.byday ? r.byday.map(x => x.d) : [dow(s0)];
    const cost =
      { DAILY: 1, WEEKLY: 7, MONTHLY: 31, YEARLY: 366 }[r.freq] * (3 + wd.length + (r.monthday || []).length);
    const inMonth = n => !r.month || r.month.includes(ymd(n)[1]);
    const period = p => {
      const i = p * r.int;
      let at, l;
      if (r.freq === "DAILY") {
        at = s0 + i;
        const [y, m, d] = r.monthday ? ymd(at) : [0, 0, 0];
        l = [at].filter(
          n =>
            inMonth(n) &&
            (!r.byday || wd.includes(dow(n))) &&
            (!r.monthday || r.monthday.includes(d) || r.monthday.includes(d - monthLen(y, m) - 1)),
        );
      } else if (r.freq === "WEEKLY") {
        at = week0 + i * 7;
        l = [0, 1, 2, 3, 4, 5, 6].map(x => at + x).filter(n => wd.includes(dow(n)) && inMonth(n));
      } else if (r.freq === "MONTHLY") {
        const m = m0 - 1 + i,
          y = y0 + Math.floor(m / 12);
        at = numOf(y, (m % 12) + 1, 1);
        l = !r.month || r.month.includes((m % 12) + 1) ? monthDays(r, y, (m % 12) + 1, d0) : [];
      } else {
        const y = y0 + i;
        at = numOf(y, 1, 1);
        if (r.byday && !r.month && !r.monthday) {
          const end = numOf(y + 1, 1, 1);
          l = [];
          for (let n = at; n < end; n++) {
            const up = Math.floor((n - at) / 7) + 1,
              down = -Math.floor((end - 1 - n) / 7) - 1;
            if (r.byday.some(x => x.d === dow(n) && (!x.n || x.n === up || x.n === down))) l.push(n);
          }
        } else {
          const ms = r.month || (r.monthday ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] : [m0]);
          l = [...new Set(ms)].sort((a, b) => a - b).flatMap(m => monthDays(r, y, m, d0));
        }
      }
      if (r.setpos) l = l.filter((_, k) => r.setpos.includes(k + 1) || r.setpos.includes(k - l.length));
      return [at, l];
    };
    const o = { list: [], more: false, last: null, over: false, odd: false, ops: 0 };
    if (r.until !== null && w0 > r.until) return o; /* a series that ended before it began has no days at all */
    o.odd = !period(0)[1].includes(s0);
    let n = o.odd ? 1 : 0,
      p = 0;
    if (o.odd) o.last = w0;
    if (r.count && n >= r.count) return o;
    if (!r.count && from > s0) {
      const [y, m] = ymd(from),
        gone = {
          DAILY: from - s0,
          WEEKLY: (from - week0) / 7,
          MONTHLY: (y - y0) * 12 + m - m0,
          YEARLY: y - y0,
        }[r.freq];
      p = Math.max(0, Math.floor(gone / r.int));
    }
    for (; ; p++) {
      const [at, l] = period(p);
      if (!(at <= to)) {
        o.more = r.until === null || at * DAY + tod <= r.until;
        return o;
      }
      for (const d of l) {
        const w = d * DAY + tod;
        if (d < s0) continue;
        if (r.until !== null && w > r.until) return o;
        if (d > to) {
          o.more = true;
          return o;
        }
        n++;
        o.last = w;
        if (d >= from) o.list.push(w);
        if (r.count && n >= r.count) return o;
      }
      if (r.until !== null && at * DAY > r.until) return o;
      if ((o.ops += cost) > LIMIT.ops || !isFinite(at)) {
        o.over = o.more = true;
        return o;
      }
    }
  }

  /* ---------------- reading the text ---------------- */
  /* Bytes to text. Some programs fold a line in the middle of a letter, so lines are joined before the letters are read. */
  function decode(buf) {
    const b = new Uint8Array(buf);
    if (b.length > 1 && ((b[0] === 255 && b[1] === 254) || (b[0] === 254 && b[1] === 255)))
      return new TextDecoder(b[0] === 255 ? "utf-16le" : "utf-16be").decode(b);
    const o = new Uint8Array(b.length);
    let n = 0;
    for (let i = 0; i < b.length; i++) {
      const j = b[i] === 13 && b[i + 1] === 10 ? i + 2 : b[i] === 10 ? i + 1 : 0;
      if (j && (b[j] === 32 || b[j] === 9)) i = j;
      else o[n++] = b[i];
    }
    const t = o.subarray(0, n);
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(t);
    } catch (e) {
      return new TextDecoder("windows-1252").decode(t); /* what old programs on Windows write */
    }
  }
  /* NAME;PARAM="a:b":value */
  function property(line) {
    const o = { name: "", p: {}, v: "" };
    let i = line.search(/[;:]/);
    if (i < 1) return null;
    o.name = line.slice(0, i).trim().toUpperCase();
    while (line[i] === ";") {
      let q = false,
        j = i + 1;
      for (; j < line.length; j++) {
        const c = line[j];
        if (c === '"') q = !q;
        else if (!q && (c === ";" || c === ":")) break;
      }
      const [k, ...v] = line.slice(i + 1, j).split("=");
      o.p[k.trim().toUpperCase()] = v.join("=").replace(/"/g, "").trim();
      i = j;
    }
    if (line[i] !== ":") return null;
    o.v = line.slice(i + 1);
    return o;
  }
  const unescape = s => s.replace(/\\([\\;,nN])/g, (_, c) => (c === "n" || c === "N" ? "\n" : c));
  const words = (s, max = 400) =>
    unescape(s)
      .replace(/[\s\x00-\x1f\x7f]+/g, " ")
      .trim()
      .slice(0, max)
      .replace(/[\ud800-\udbff]$/, "");
  /* 20270105, 20270105T090000 or 20270105T090000Z: { w, date, utc }, or null if there is no such day */
  function moment(s) {
    const m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)?(Z)?)?$/i.exec(s.trim());
    if (!m || +m[1] < 1000) return null;
    const n = numOf(+m[1], +m[2], +m[3]),
      [y, mo, d] = ymd(n);
    if (y !== +m[1] || mo !== +m[2] || d !== +m[3] || +(m[4] || 0) > 23 || +(m[5] || 0) > 59 || +(m[6] || 0) > 60)
      return null;
    return {
      w: n * DAY + (m[4] ? m[4] * 36e5 + m[5] * MIN + (m[6] || 0) * 1000 : 0),
      date: !m[4],
      utc: !!m[7],
    };
  }
  /* P1W, P1DT2H30M: days follow the clock on the wall, hours are real hours */
  function duration(s) {
    const m = /^([+-])?P(?:(\d{1,5})W)?(?:(\d{1,5})D)?(?:T(?:(\d{1,6})H)?(?:(\d{1,7})M)?(?:(\d{1,9})S)?)?$/i.exec(
      s.trim(),
    );
    if (!m) return null;
    if (m[1] === "-") return { n: 0, x: 0 };
    return {
      n: (+(m[2] || 0) * 7 + +(m[3] || 0)) * DAY,
      x: +(m[4] || 0) * 36e5 + +(m[5] || 0) * MIN + +(m[6] || 0) * 1000,
    };
  }
  const offset = s => {
    const m = /^([+-])(\d\d):?(\d\d)(\d\d)?$/.exec(s.trim());
    return m ? (m[1] === "-" ? -1 : 1) * (m[2] * 36e5 + m[3] * MIN + (m[4] || 0) * 1000) : null;
  };
  const EVENT = new Set(
    "UID SUMMARY DTSTART DTEND DURATION RRULE RDATE EXDATE EXRULE RECURRENCE-ID STATUS SEQUENCE DTSTAMP LAST-MODIFIED X-MICROSOFT-CDO-ALLDAYEVENT X-YEARLIGHT-STATE X-YEARLIGHT-DONE X-YEARLIGHT-PART".split(
      " ",
    ),
  );
  /* The calendar as lists of raw properties. It yields now and then, so whoever runs it can let the page breathe. */
  function* scan(text) {
    const cal = {
      found: false,
      name: "",
      prodid: "",
      method: "",
      zones: new Map(),
      events: [],
      todos: 0,
      lost: 0,
      clocks: 0,
    };
    if (!text.includes("\n")) text = text.replace(/\r/g, "\n");
    const stack = [];
    let ev = null,
      zone = null,
      sub = null,
      lines = 0,
      mark = 0;
    const take = line => {
      const head = /^([A-Za-z0-9-]+)[;:]/.exec(line);
      if (!head) return;
      const name = head[1].toUpperCase(),
        top = stack[stack.length - 1];
      if (name === "BEGIN") {
        const c = line.slice(6).trim().toUpperCase();
        if (c === "VCALENDAR") cal.found = true;
        if (c === "VEVENT") {
          if (ev) {
            cal.events.push({ ...ev, cut: true });
            while (stack.length && stack.pop() !== "VEVENT");
          }
          ev = { rdate: [], exdate: [], rules: 0 };
        } else if (c === "VTIMEZONE") zone = { id: "", loc: "", subs: [], n: 0, big: false };
        else if (zone && top === "VTIMEZONE") sub = { rdate: [] };
        else if (c === "VTODO") cal.todos++;
        if (stack.length < 60) stack.push(c);
        return;
      }
      if (name === "END") {
        const c = line.slice(4).trim().toUpperCase();
        if (!stack.includes(c)) return;
        while (stack.pop() !== c);
        if (c === "VEVENT" && ev) {
          if (cal.events.length < LIMIT.events) cal.events.push(ev);
          else cal.lost++;
          ev = null;
        } else if (c === "VTIMEZONE" && zone) {
          if (zone.id && cal.zones.size < 500) cal.zones.set(zone.id, zone);
          zone = sub = null;
        } else if (sub && top === c) {
          if (zone && zone.subs.length < 400) zone.subs.push(sub);
          sub = null;
        }
        return;
      }
      if (top === "VEVENT" && ev && EVENT.has(name)) {
        const p = property(line);
        if (!p) return;
        if (line.length >= LIMIT.line && name !== "SUMMARY") ev.big = true;
        if (name === "RDATE" || name === "EXDATE") {
          for (const v of p.v.split(",")) {
            if (ev[name.toLowerCase()].length >= LIMIT.dates) {
              ev.big = true;
              break;
            }
            if (v.trim()) ev[name.toLowerCase()].push({ p: p.p, v });
          }
        } else {
          if (name === "RRULE") ev.rules++;
          if (!ev[name] || name === "RRULE") ev[name] = p;
        }
      } else if (sub && stack.length && top !== "VTIMEZONE") {
        const p = property(line);
        if (p && name === "RDATE") {
          const l = p.v.split(",");
          if (zone.big || zone.n + l.length > LIMIT.dates || cal.clocks + l.length > LIMIT.clocks) zone.big = true;
          else {
            zone.n += l.length;
            cal.clocks += l.length;
            for (const v of l) sub.rdate.push(v);
          }
        } else if (p) sub[name] = p.v;
      } else if (zone && top === "VTIMEZONE") {
        const p = property(line);
        if (p && name === "TZID") zone.id = p.v.trim();
        if (p && name === "X-LIC-LOCATION") zone.loc = p.v.trim();
      } else if (top === "VCALENDAR") {
        const p = property(line);
        if (p && name === "X-WR-CALNAME") cal.name = words(p.v, 120);
        if (p && name === "PRODID") cal.prodid = p.v;
        if (p && name === "METHOD") cal.method = p.v.trim().toUpperCase();
      }
    };
    for (let i = text.charCodeAt(0) === 0xfeff ? 1 : 0; i < text.length;) {
      const parts = [];
      let len = 0;
      do {
        if (len) i++; /* the space that marks a folded line */
        let j = text.indexOf("\n", i);
        if (j < 0) j = text.length;
        const piece = text.slice(i, Math.min(j, i + LIMIT.line)).replace(/\r$/, "");
        if (len < LIMIT.line) parts.push(piece);
        len += piece.length + 1;
        i = j + 1;
        if (++lines % 2000 === 0 || i - mark > 3e5) {
          mark = i;
          yield Math.min(1, i / text.length);
        }
      } while (text[i] === " " || text[i] === "\t");
      take(parts.join("").slice(0, LIMIT.line));
    }
    if (ev) cal.events.push({ ...ev, cut: true });
    return cal;
  }

  /* ---------------- from raw events to blocks and repeats ---------------- */
  const hash = s => {
    let a = 5381,
      b = 52711;
    for (let i = 0; i < s.length; i++) {
      a = (a * 33) ^ s.charCodeAt(i);
      b = (b * 31) ^ s.charCodeAt(i);
    }
    return (a >>> 0).toString(36) + (b >>> 0).toString(36);
  };
  const shortId = s => (s.length > 220 ? `${s.slice(0, 190)}~${hash(s)}` : s);
  /* The ics field of a block or a repeat: the event it came from, and which part of it */
  const idOf = (uid, key) => (key ? `${uid} #${key}` : uid);
  const splitId = id => {
    const i = id.lastIndexOf(" #");
    return i < 0 ? [id, ""] : [id.slice(0, i), id.slice(i + 2)];
  };
  const typeOf = days =>
    days.length === 7 ? { type: "daily" } : days.join() === "1,2,3,4,5" ? { type: "weekdays" } : { type: "days", days };
  const daysOf = r => (r.type === "daily" ? [1, 2, 3, 4, 5, 6, 7] : r.type === "weekdays" ? [1, 2, 3, 4, 5] : r.days);

  /* o: { zone: name of the time zone here, today: "2027-01-05", past: also what is over, allDay: minute of the day } */
  function* build(cal, o) {
    const here = (o.zone && intlZone(o.zone)) || home(),
      ours = /yearlight/i.test(cal.prodid),
      today = D.num(o.today),
      from = o.past ? -Infinity : today,
      out = { name: cal.name, zone: here.name, ours, events: [], skipped: [], count: cal.events.length },
      why = new Map(),
      cache = new Map(),
      asked = new Set(); /* the time zones of the event being read */
    let work = 0,
      owed = 0 /* work done where the page cannot be given a turn: in the rules of a time zone. The next breath counts it. */,
      steps = 0,
      total = 0;
    const skip = (title, reason, n = 1) => {
      if (!why.has(reason)) {
        why.set(reason, { why: reason, n: 0, titles: [] });
        out.skipped.push(why.get(reason));
      }
      const x = why.get(reason);
      x.n += n;
      if (title && x.titles.length < 20) x.titles.push(title);
    };

    const known = id => {
      const def = cal.zones.get(id);
      /* A short name like CST means different places, so the file's own description goes first */
      if (def && !id.includes("/") && !/^(utc|gmt)$/i.test(id) && !windowsZone(id)) return described(def) || byName(id);
      return byName(id) || (def && (byName(def.loc) || described(def))) || null;
    };
    const byName = id => {
      if (!id) return null;
      if (/^(utc|z|gmt|etc\/utc|tzone:\/\/microsoft\/utc)$/i.test(id)) return UTC;
      const bits = id.split("/"); /* some programs put their own name in front: /mozilla.org/2005/Europe/Berlin */
      return (
        intlZone(id) ||
        windowsZone(id) ||
        (bits.length > 3 && intlZone(bits.slice(-3).join("/"))) ||
        (bits.length > 2 && intlZone(bits.slice(-2).join("/"))) ||
        null
      );
    };
    const spend = n => (owed += n / OPS);
    const described = def => {
      if (def.big)
        return Object.assign(
          zoneOf(def.id, () => 0),
          { over: true },
        );
      spend(def.n * 10);
      const subs = [];
      for (const s of def.subs) {
        const at = moment(s.DTSTART || ""),
          a = offset(s.TZOFFSETFROM || ""),
          b = offset(s.TZOFFSETTO || "");
        let rule = null;
        if (!at || a === null || b === null) return null;
        if (s.RRULE) {
          rule = readRule(s.RRULE, at.w);
          if (rule.bad) return null;
          if (rule.untilText) {
            const u = moment(rule.untilText);
            if (!u) return null;
            rule.until = u.utc ? u.w + a : u.date ? u.w + DAY - 1 : u.w;
          }
        }
        const more = s.rdate.map(moment);
        if (more.includes(null)) return null;
        subs.push({ w: at.w, from: a, to: b, rule, more: more.map(x => (x.utc ? x.w + a : x.w)) });
      }
      return fileZone(def.id, subs, spend);
    };
    /* { w, date, zone }. zone is null for a floating time: the same reading of the clock everywhere. */
    const when = x => {
      const m = moment(x.v);
      if (!m) return null;
      if (m.date) return { w: m.w, date: true, zone: null };
      if (m.utc) return { w: m.w, date: false, zone: UTC };
      const id = x.p.TZID;
      if (!id) return { w: m.w, date: false, zone: null };
      if (!cache.has(id)) cache.set(id, known(id));
      const zone = cache.get(id);
      if (zone) asked.add(zone);
      return { w: m.w, date: false, zone, lost: zone ? "" : id };
    };

    /* What one VEVENT says about its own time */
    const read = raw => {
      const e = { raw, title: raw.SUMMARY ? words(raw.SUMMARY.v) : "", notes: new Set() };
      if (raw.cut) return { ...e, bad: "The file breaks off in the middle of it" };
      if (raw.big) return { ...e, bad: "It is too big to read safely" };
      if (!raw.DTSTART) return { ...e, bad: "It has no start" };
      const a = when(raw.DTSTART);
      if (!a) return { ...e, bad: "Its date cannot be read" };
      const [end, len] = [raw.DTEND && when(raw.DTEND), raw.DURATION && duration(raw.DURATION.v)];
      if (raw.DTEND && !end) return { ...e, bad: "Its end cannot be read" };
      if (raw.DURATION && !raw.DTEND && !len) return { ...e, bad: "Its length cannot be read" };
      e.w = a.w;
      e.zone = a.zone;
      e.date = a.date;
      if (a.lost) e.lost = a.lost;
      /* Outlook marks an all-day event this way and still writes midnight to midnight */
      const flag = raw["X-MICROSOFT-CDO-ALLDAYEVENT"];
      if (flag && /true/i.test(flag.v) && a.w % DAY === 0) {
        e.date = true;
        e.zone = null;
      }
      const utc = x => (x.zone ? x.zone.utc(x.w) : x.w);
      /* The hours between the two on the clock, unless the zone says that some were skipped or came twice */
      const plain = end && (a.date !== end.date || !a.zone !== !end.zone || (sameClock(a) && sameClock(end)));
      e.dur = end ? { n: 0, x: plain ? end.w - a.w : utc(end) - utc(a) } : len || { n: a.date ? DAY : 0, x: 0 };
      if (end && e.dur.x <= 0) e.dur.x = end.w - a.w; /* it starts in an hour the clocks skip */
      if (e.dur.x < 0) e.dur = { n: 0, x: 0 };
      const st = raw["X-YEARLIGHT-STATE"];
      if (ours && st && /^(DONE|SENT)$/.test(st.v.trim())) e.state = st.v.trim().toLowerCase();
      return e;
    };
    /* Is the clock of the event the clock here? A planner's own file is then taken word for word, skipped hours included. */
    const sameClock = e => !e.zone || (e.zone.name === here.name && ours);
    const wallHere = (e, w) => (sameClock(e) ? w : here.wall(e.zone.utc(w)));
    const norm = (e, w) => (sameClock(e) ? w : e.zone.wall(e.zone.utc(w)));
    /* One start of an event as the blocks it becomes here: [{ day, start, end }] with days as numbers */
    const parts = (e, w) => {
      const day0 = dayNo(wallHere(e, w));
      if (e.date) {
        e.notes.add("allday");
        if (e.dur.n + e.dur.x > DAY) e.notes.add("first");
        return [{ day: day0, start: o.allDay, end: Math.min(1440, o.allDay + SHORT) }];
      }
      const ws = wallHere(e, w),
        len = e.dur.n + e.dur.x;
      let we = sameClock(e) ? ws + len : here.wall(e.zone.utc(w + e.dur.n) + e.dur.x);
      if (we <= ws) we = ws + len;
      const a = Math.min(1435, Math.floor((ws - day0 * DAY) / MIN));
      if (!len || len > DAY) {
        e.notes.add(len ? "long" : "zero");
        return [{ day: day0, start: a, end: Math.min(1440, a + SHORT) }];
      }
      const z = Math.ceil((we - day0 * DAY) / MIN);
      if (z <= 1440) return [{ day: day0, start: a, end: Math.min(1440, Math.max(z, a + 5)) }];
      e.notes.add("split");
      return [
        { day: day0, start: a, end: 1440 },
        { day: day0 + 1, start: 0, end: Math.min(1440, Math.max(5, z - 1440)) },
      ];
    };
    const track = (key, t) => (t ? `${key}~${t + 1}` : key);

    /* It yields inside the long loops as well, as one event alone can hold thousands of dates */
    const TIRED = {};
    const breathe = function* (n = 1) {
      n += owed;
      owed = 0;
      if ((work += n) > LIMIT.work) throw TIRED;
      if ((steps += n) > 200) {
        steps = 0;
        yield;
      }
    };
    function* series(uid, list) {
      asked.clear();
      const all = [];
      for (const raw of list) {
        all.push(read(raw));
        yield* breathe(2);
      }
      const master = all.find(e => !e.raw["RECURRENCE-ID"]),
        moved = all.filter(e => e.raw["RECURRENCE-ID"]),
        lead = master || moved[0],
        title = lead.title || "Event without a name";
      const dead = e => cal.method === "CANCEL" || (e.raw.STATUS && /^cancelled$/i.test(e.raw.STATUS.v.trim()));
      const ev = { uid, title, repeats: [], blocks: [], notes: [], from: null, to: null, start: null, gone: [] };
      ev.over = []; /* the keys of days the file has, and that are left out because they are over */
      ev.partial = !master; /* only some days of a series are in the file */
      ev.from = o.past ? "1000-01-01" : o.today;
      if (master && dead(master)) return { ...ev, cancel: true };
      const broken = all.find(e => e.bad);
      if (broken) return skip(title, broken.bad);
      const range = moved.some(e => /^THISANDFUTURE$/i.test(e.raw["RECURRENCE-ID"].p.RANGE || ""));
      if (range) return skip(title, "It changes all later days of a series at once, which this planner cannot read");
      if (all.some(e => e.raw.EXRULE) || lead.raw.rules > 1) return skip(title, "It has more than one repeat rule");

      const m = lead,
        w0 = m.w,
        s0 = dayNo(w0),
        tod = w0 - s0 * DAY,
        notes = m.notes;
      ev.start = D.fromNum(dayNo(wallHere(m, w0)));
      if (ours && m.raw["X-YEARLIGHT-PART"]) ev.part = shortId(words(m.raw["X-YEARLIGHT-PART"].v, 5000));
      /* Any moment in the file as a reading of this event's clock */
      const toWall = x => {
        if (x.date || !x.zone || x.zone === m.zone) return x.w;
        const ms = x.zone.utc(x.w);
        return m.zone ? m.zone.wall(ms) : here.wall(ms);
      };
      const spot = (x, loose) => {
        const w = toWall(x); /* loose: Outlook leaves out days by their midnight */
        return norm(m, x.date || (loose && w % DAY === 0) ? dayNo(w) * DAY + tod : m.date ? dayNo(w) * DAY : w);
      };

      /* ---- days that differ from the rule ---- */
      const except = new Map();
      for (const x of m.raw.exdate) {
        yield* breathe();
        const t = master && when(x);
        if (master && !t) return skip(title, "A date in it cannot be read");
        if (t) except.set(spot(t, true), { gone: true });
      }
      for (const e of moved) {
        yield* breathe(2);
        const t = when({ ...e.raw["RECURRENCE-ID"] });
        if (!t) return skip(title, "A date in it cannot be read");
        if (!master && dead(e))
          ev.gone.push({ key: stampDay(dayNo(spot(t))), day: D.fromNum(dayNo(wallHere(m, spot(t)))) });
        except.set(spot(t), dead(e) ? { gone: true } : { e, w: spot(t), put: new Set() });
        if (e.lost) m.lost = e.lost;
      }
      const doneDays = m.raw["X-YEARLIGHT-DONE"];
      if (ours && doneDays)
        for (const x of doneDays.v.split(",")) {
          const t = moment(x);
          if (t && !except.has(spot({ ...t, date: true }))) except.set(spot({ ...t, date: true }), { done: true });
        }
      const name = e => e.title || title;
      const block = (part, key, e = m) => {
        if (part.day < from) {
          ev.over.push(key);
          return;
        }
        const b = { key, title: name(e), day: D.fromNum(part.day), start: part.start, end: part.end };
        if (e.state === "done" || (!ours && part.day < today)) b.done = true;
        if (e.state === "sent") b.sent = true;
        ev.blocks.push(b);
      };
      const nights = []; /* days a change of the clocks sets apart from their repeat, and that are over */
      const used = new Map();
      const keyOf = w => {
        const k = stampDay(dayNo(w));
        if (!used.has(k)) used.set(k, w);
        return used.get(k) === w ? k : `${k}T${stamp(w).slice(9, 13)}`;
      };
      /* One start as blocks. only: just that part of it, when the other part is in a repeat */
      const single = (w, only, key = keyOf(w)) => {
        const x = except.get(norm(m, w));
        if (x && x.gone) return;
        const e = x && x.e ? x.e : m;
        parts(e, x && x.e ? e.w : w).forEach((p, t) => {
          if (only !== undefined && t !== only) return;
          if (x && x.e) x.put.add(t);
          block(p, track(key, t), e);
        });
      };

      const extra = [];
      for (const x of master ? m.raw.rdate : []) {
        yield* breathe();
        const [a, b] = x.v.split("/"),
          t = when({ v: a, p: x.p });
        if (!t || (b && x.p.VALUE !== "PERIOD")) return skip(title, "A date in it cannot be read");
        if (b) {
          /* a period has a length of its own */
          const l = /^P/i.test(b) ? duration(b) : when({ v: b, p: x.p });
          if (!l) return skip(title, "A date in it cannot be read");
          const e = { ...m, w: t.w, zone: t.zone, date: t.date };
          e.dur = l.w === undefined ? l : { n: 0, x: Math.max(0, l.w - t.w) };
          const at = spot(t);
          if (!except.has(at)) except.set(at, { e, w: at, put: new Set() });
          extra.push(at);
        } else extra.push(spot(t));
      }

      if (master && !m.raw.RRULE && !extra.length) single(w0, undefined, "");
      else if (master) {
        const year = Math.max(+o.today.slice(0, 4), +ev.start.slice(0, 4)) + 1,
          hiDay = numOf(year, 12, 31),
          hi = (hiDay + 1) * DAY - 1;
        ev.to = D.fromNum(hiDay);
        let rule = null,
          ex = null,
          lo = Math.max(w0, (o.past ? today - 5 * 366 : today - 400) * DAY);
        if (m.raw.RRULE) {
          rule = readRule(m.raw.RRULE.v, w0);
          if (rule.bad) return skip(title, rule.bad);
          if (rule.untilText) {
            const u = moment(rule.untilText);
            if (!u) return skip(title, "The end of its repeat cannot be read");
            if (u.date) rule.until = u.w + DAY - 1;
            else if (m.date)
              rule.until =
                u.utc && u.w % DAY ? dayNo(here.wall(u.w)) * DAY : dayNo(u.w) * DAY; /* only the day counts */
            else rule.until = u.utc ? (m.zone ? m.zone.wall(u.w) : here.wall(u.w)) : u.w;
          }
          ex = expand(rule, w0, lo, hi);
          yield* breathe(ex.ops / OPS);
          if (ex.over) return skip(title, "Its repeat is too long to count");
          if (ex.odd) extra.push(w0);
        } else extra.push(w0);
        const regular =
          rule && rule.int === 1 && /^(DAILY|WEEKLY)$/.test(rule.freq) && !rule.month && !rule.monthday && !rule.setpos;
        const plain = new Set((ex ? ex.list : []).map(w => norm(m, w)));
        if (!regular) {
          for (const w of ex ? ex.list : []) {
            single(w);
            yield* breathe();
          }
          if (ex && ex.more) notes.add("window");
        } else {
          const list = ex.list,
            P = [],
            shift = (i, t) => P[i][t].day - dayNo(list[i]),
            pattern = rule.byday ? rule.byday.map(x => x.d) : rule.freq === "DAILY" ? [1, 2, 3, 4, 5, 6, 7] : [dow(s0)],
            still = sameClock(m) || m.zone.name === here.name;
          let tail = null;
          for (const w of list) {
            P.push(parts(m, w));
            yield* breathe(sameClock(m) ? 0.4 : 1); /* without a time zone to work out it is soon done */
          }
          for (let t = 0; t < 2; t++) {
            /* Stretches in which every start looks the same on the clock here */
            const runs = [];
            P.forEach((p, i) => {
              if (!p[t]) return;
              const sig = `${p[t].start}|${p[t].end}|${shift(i, t)}`,
                r = runs[runs.length - 1];
              if (r && r.sig === sig && r.b === i - 1) r.b = i;
              else runs.push({ sig, a: i, b: i, off: [] });
            });
            /* One or two odd days between two equal stretches are exceptions, as on the night the clocks change */
            const main = [];
            for (let j = 0; j < runs.length; j++) {
              const r = runs[j];
              for (let k = j + 1; k < runs.length && runs[k].a - r.b <= 3; k++)
                if (runs[k].sig === r.sig) {
                  for (let i = r.b + 1; i < runs[k].a; i++) r.off.push(i);
                  r.b = runs[k].b;
                  j = k;
                }
              main.push(r);
            }
            const constant = main.length === 1 && (still || !main[0].off.length);
            if (!constant && main.length) notes.add("shift");
            if (!constant && main.length && ex.more) notes.add("window");
            for (const r of main) {
              yield* breathe();
              const p = P[r.a][t],
                sh = shift(r.a, t),
                on = ex.more && constant;
              if (r.a === r.b && !on && !ours) {
                single(list[r.a], t);
                continue;
              }
              const rep = {
                key: track(constant ? "" : `s${stampDay(P[r.a][t].day)}`, t),
                title,
                ...typeOf([...new Set(pattern.map(d => ((d - 1 + sh + 7) % 7) + 1))].sort()),
                start: p.start,
                end: p.end,
                first: constant && !ex.odd ? s0 + sh : p.day,
                until: P[r.b][t].day,
                odd: {} /* days that differ from the rule: { "2027-01-05": { gone } or { title, day, start, end } } */,
              };
              if (on) {
                const far = rule.until === null ? !rule.count || rule.count > 40000 : rule.until > hi + 36525 * DAY;
                if (!tail) {
                  tail = far ? { over: true, ops: 0 } : expand(rule, w0, hi, Infinity);
                  yield* breathe(tail.ops / OPS);
                }
                rep.until = tail.over ? null : dayNo(tail.last) + sh; /* more than a century is as good as no end */
              }
              for (const i of r.off) if (P[i][t] && P[i][t].day < from) nights.push([list[i], t]);
              const has = n => n >= rep.first && (rep.until === null || n <= rep.until) && daysOf(rep).includes(dow(n));
              if (rep.until !== null && rep.until < from) continue;
              rep.from = Math.max(rep.first, from);
              while (!has(rep.from)) rep.from++;
              const put = (w, x) => {
                const n = dayNo(w) + sh;
                if (!has(n) || n < rep.from) return false;
                rep.odd[D.fromNum(n)] = { key: track(keyOf(w), t), ...x };
                return true;
              };
              const as = (q, e) => ({
                title: name(e),
                day: D.fromNum(q.day),
                start: q.start,
                end: q.end,
                ...(e.state ? { [e.state]: true } : {}),
              });
              for (const i of r.off) put(list[i], P[i][t] ? as(P[i][t], m) : { gone: true });
              for (const [w, x] of except) {
                yield* breathe(0.2);
                if (norm(m, dayNo(w) * DAY + tod) !== w) continue;
                if (x.gone) put(w, { gone: true });
                else if (x.done) put(w, { ...as({ ...p, day: dayNo(w) + sh }, m), done: true });
                else {
                  const q = parts(x.e, x.e.w)[t];
                  if (put(w, q ? as(q, x.e) : { gone: true })) x.put.add(t);
                }
              }
              rep.first = D.fromNum(rep.first);
              rep.from = D.fromNum(rep.from);
              rep.until = rep.until === null ? null : D.fromNum(rep.until);
              for (const [k, d] of Object.entries(rep.odd))
                if (!d.gone && !d.done && !d.sent && d.day === k && d.start === p.start && d.end === p.end)
                  if (d.title === title) delete rep.odd[k];
              ev.repeats.push(rep);
            }
          }
        }
        for (const w of new Set(extra)) {
          yield* breathe();
          if (!plain.has(norm(m, w)) && w <= hi) single(w);
        }
      }
      /* Changed days that belong to nothing above: the rest of the series is not in the file, or lies in the past */
      const last = ev.to ? D.num(ev.to) : Infinity;
      for (const [w, x] of except) {
        yield* breathe();
        if (x.done) ev.over.push(keyOf(w), track(keyOf(w), 1));
        if (x.e)
          parts(x.e, x.e.w).forEach((p, t) => {
            if (x.put.has(t) || p.day > last) return;
            const n = ev.blocks.length;
            block(p, track(keyOf(x.w), t), x.e);
            if (ev.partial && ev.blocks.length > n) ev.blocks[n].orig = D.fromNum(dayNo(wallHere(m, x.w)) + t);
          });
      }

      for (const [w, t] of nights) ev.over.push(track(keyOf(w), t));

      const seen = new Set();
      ev.blocks = ev.blocks.filter(b => !seen.has(b.key) && seen.add(b.key));
      ev.blocks.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : a.start - b.start));
      for (const e of moved) for (const n of e.notes) notes.add(n);
      if (m.lost) notes.add("zone");
      ev.notes = [...notes];
      ev.lost = m.lost || "";
      ev.allDay = !!m.date;
      yield* breathe(0);
      if ([...asked].some(z => z.over)) return skip(title, "Its time zone is too long to work out");
      const size = ev.blocks.length + sum(ev.repeats, r => 1 + Object.keys(r.odd).length);
      if (!size && !ev.gone.length)
        return skip(title, o.past ? "It has no days left" : "It was before today, or has no days left");
      if (total + size > LIMIT.add) return skip(title, "The file holds more than can be added in one go");
      total += size;
      return ev;
    }

    /* ---- the same event can be in a file more than once ---- */
    const groups = new Map();
    let seenRaw = 0;
    for (const raw of cal.events) {
      if (++seenRaw % 1000 === 0) yield 0;
      const id = raw.UID ? words(raw.UID.v, LIMIT.line) : "";
      raw.id = shortId(id || "x-" + hash([raw.SUMMARY, raw.DTSTART, raw.RRULE].map(x => (x ? x.v : "")).join("|")));
      if (!groups.has(raw.id)) groups.set(raw.id, new Map());
      const g = groups.get(raw.id),
        k = raw["RECURRENCE-ID"] ? raw["RECURRENCE-ID"].v.trim() : "";
      if (!g.has(k)) g.set(k, []);
      g.get(k).push(raw);
    }
    const age = r => [+(r.SEQUENCE ? r.SEQUENCE.v : 0) || 0, (r["LAST-MODIFIED"] || r.DTSTAMP || { v: "" }).v];
    const newer = (a, b) => {
      const [x, y] = [age(a), age(b)];
      return x[0] - y[0] || (x[1] < y[1] ? -1 : x[1] > y[1] ? 1 : 0);
    };
    let i = 0;
    events: for (const [uid, g] of groups) {
      const sets = [[]];
      for (const [k, l] of g) {
        l.sort(newer);
        const top = l[l.length - 1],
          equal = l.filter(r => !newer(r, top)),
          starts = new Map(equal.map(r => [r.DTSTART ? r.DTSTART.v : "", r]));
        /* Some programs give every event the same id. Those are different events, and are kept apart by their start. */
        if (!k && g.size === 1 && starts.size > 1) {
          sets.length = 0;
          for (const [s, r] of starts) sets.push([shortId(`${uid}~${s}`), r]);
        } else {
          sets[0].push(top);
          if (l.length > 1)
            skip(words((top.SUMMARY || { v: "" }).v), "An older copy of it is in the same file", l.length - 1);
        }
      }
      for (const s of sets) {
        const apart = typeof s[0] === "string";
        const it = series(apart ? s[0] : uid, apart ? s.slice(1) : s);
        let x;
        try {
          for (x = it.next(); !x.done; x = it.next()) yield i / groups.size;
        } catch (e) {
          if (e !== TIRED) throw e;
          skip("", "The file holds more than can be read in one go", groups.size - i);
          break events;
        }
        const ev = x.value;
        if (ev) out.events.push(ev);
        yield i / groups.size;
      }
      i++;
    }
    if (cal.todos) skip("", "A to-do, not an event", cal.todos);
    if (cal.lost) skip("", "The file holds more than can be read in one go", cal.lost);
    return out;
  }

  /* What a file that is no calendar probably is, and what to do about it */
  const instead = text => {
    const head = text
      .replace(/^\ufeff/, "")
      .trimStart()
      .slice(0, 400);
    if (!head) return "This file is empty.";
    if (head.startsWith("PK\u0003\u0004"))
      return "This is a zip file. Google Calendar packs its export like this. Open the zip first, then choose the .ics file inside it.";
    if (head[0] === "<")
      return "This is a web page, not a calendar file. The link may have needed you to sign in first.";
    if (head[0] === "{" && text.includes('"planner-2027"'))
      return "This is a copy of a planner, not a calendar file. Open it with Import under Your data.";
    return "This is not a calendar file, so nothing was changed. Those end in .ics.";
  };
  function* reading(text, o) {
    if (text.length > LIMIT.bytes) return { error: "This file is too big to read safely, so nothing was changed." };
    const it = scan(text);
    let x = it.next();
    for (; !x.done; x = it.next()) yield x.value / 2;
    if (!x.value.found) return { error: instead(text) };
    const b = build(x.value, o);
    let y = b.next();
    for (; !y.done; y = b.next()) yield 0.5 + y.value / 2;
    return y.value;
  }
  /* All at once: for the checks, and for small files */
  function read(text, o) {
    const it = reading(text, o);
    for (;;) {
      const x = it.next();
      if (x.done) return x.value;
    }
  }
  /* In short turns, so the page goes on answering however big the file is. tell(0..1) may return false to stop. */
  const readSlowly = (text, o, tell) =>
    new Promise((ok, no) => {
      const it = reading(text, o);
      const turn = () => {
        try {
          const end = performance.now() + 12;
          for (;;) {
            const x = it.next();
            if (x.done) return ok(x.value);
            if (performance.now() > end) {
              if (tell(x.value) === false) return ok(null);
              setTimeout(turn, 0);
              return;
            }
          }
        } catch (e) {
          no(e);
        }
      };
      turn();
    });

  /* ---------------- writing ---------------- */
  const esc = s =>
    String(s)
      .replace(/\\/g, "\\\\")
      .replace(/\r\n?|\n/g, "\\n")
      .replace(/[\x00-\x08\x0b-\x1f\x7f]/g, "")
      .replace(/([;,])/g, "\\$1");
  /* No line may be longer than 75 bytes, and no letter may be cut in two */
  const fold = line => {
    let out = "",
      n = 0;
    for (const c of line) {
      const u = c.codePointAt(0),
        size = u < 0x80 ? 1 : u < 0x800 ? 2 : u < 0x10000 ? 3 : 4;
      if (n + size > 75) {
        out += "\r\n ";
        n = 1;
      }
      out += c;
      n += size;
    }
    return out;
  };
  const offText = ms => {
    const s = Math.round(Math.abs(ms) / 1000),
      x = p2(Math.floor(s / 3600)) + p2(Math.floor(s / 60) % 60) + (s % 60 ? p2(s % 60) : "");
    return (ms < 0 ? "-" : "+") + x;
  };
  /* The clock changes of a time zone, for calendars that do not know its name */
  function zoneLines(z, y1, y2) {
    const list = [];
    for (let n = numOf(y1 - 1, 1, 1), end = numOf(y2 + 1, 1, 1); n < end; n++) {
      const a = z.off(n * DAY),
        b = z.off((n + 1) * DAY);
      if (a === b) continue;
      let lo = n * DAY,
        hi = lo + DAY;
      while (hi - lo > 1000) {
        const mid = Math.floor((lo + hi) / 2000) * 1000;
        if (z.off(mid) === a) lo = mid;
        else hi = mid;
      }
      const w = hi + a,
        [y, m, d] = ymd(dayNo(w));
      list.push({
        w,
        a,
        b,
        y,
        m,
        tod: w % DAY,
        dow: dow(dayNo(w)),
        nth: Math.ceil(d / 7),
        end: d + 7 > monthLen(y, m),
      });
    }
    const out = ["BEGIN:VTIMEZONE", `TZID:${z.name}`];
    const sub = (x, rule) =>
      out.push(
        ...(x.b >= x.a && x.b !== x.a ? ["BEGIN:DAYLIGHT"] : ["BEGIN:STANDARD"]),
        `DTSTART:${stamp(x.w)}`,
        `TZOFFSETFROM:${offText(x.a)}`,
        `TZOFFSETTO:${offText(x.b)}`,
        ...(rule ? [rule] : []),
        x.b > x.a ? "END:DAYLIGHT" : "END:STANDARD",
      );
    const kinds = new Map();
    for (const x of list) {
      const k = [x.a, x.b, x.m, x.tod, x.dow].join();
      if (!kinds.has(k)) kinds.set(k, []);
      kinds.get(k).push(x);
    }
    const years = y2 - y1 + 2,
      yearly = [...kinds.values()].every(
        l => l.length === years && (l.every(x => x.end) || l.every(x => x.nth === l[0].nth)),
      );
    if (!list.length) {
      const a = z.off(numOf(y1, 1, 1) * DAY);
      sub({ w: 0, a, b: a });
    } else if (yearly)
      for (const l of kinds.values())
        sub(
          l[0],
          `RRULE:FREQ=YEARLY;BYMONTH=${l[0].m};BYDAY=${l.every(x => x.end) ? -1 : l[0].nth}${DAYS[l[0].dow - 1]}`,
        );
    else for (const x of list) sub(x);
    out.push("END:VTIMEZONE");
    return out;
  }
  const isOwn = ics => !!ics && ics.endsWith(OWN);
  /* s: the planner's state. o: { from, to: days or null, theirs: also what came from another calendar, zone, now }
     Times carry the name and the rules of the time zone here. A time without a zone would be read as UTC, or as the
     reader's own clock, by some calendars, and then show the wrong hour. */
  function write(s, o) {
    const z = (o.zone && intlZone(o.zone)) || home(),
      tz = z.name ? `;TZID=${z.name}` : "",
      lines = [],
      got = { blocks: 0, repeats: 0, theirs: 0 };
    let y1 = Infinity,
      y2 = 0;
    const at = (k, min) => {
      const y = +k.slice(0, 4);
      y1 = Math.min(y1, y);
      y2 = Math.max(y2, y);
      return stamp(D.num(k) * DAY + min * MIN);
    };
    const uidOf = x => (isOwn(x.ics) ? x.ics : x.id + OWN),
      wanted = x => o.theirs || !x.ics || isOwn(splitId(x.ics)[0]),
      inside = k => (!o.from || k >= o.from) && (!o.to || k <= o.to);
    const taken = new Set();
    const event = (uid, b, more = []) =>
      lines.push(
        "BEGIN:VEVENT",
        `UID:${esc(uid)}`,
        `DTSTAMP:${stamp(o.now).slice(0, 13)}${p2(Math.floor(o.now / 1000) % 60)}Z`,
        `DTSTART${tz}:${at(b.day, b.start)}`,
        `DTEND${tz}:${at(b.day, b.end)}`,
        `SUMMARY:${esc(b.title)}`,
        `SEQUENCE:${s.rev || 0}`,
        ...(b.done || b.sent ? [`X-YEARLIGHT-STATE:${b.done ? "DONE" : "SENT"}`] : []),
        ...more,
        "END:VEVENT",
      );
    const own = new Map(),
      alone = [];
    for (const b of Object.values(s.blocks)) {
      const r = b.rid && s.repeats[b.rid],
        k = b.id.slice(b.id.indexOf("@") + 1);
      if (r && D.valid(k) && repeatHits(r, k)) {
        if (!own.has(r.id)) own.set(r.id, new Map());
        own.get(r.id).set(k, b);
      } else if (!b.gone) alone.push(b);
    }
    /* Two pieces of one series may carry the same id. The later one keeps it. */
    for (const r of Object.values(s.repeats).sort((x, y) => (x.from > y.from ? -1 : 1))) {
      if (!wanted(r)) {
        got.theirs++;
        continue;
      }
      const days = own.get(r.id) || new Map(),
        cut = !!o.to; /* with an end chosen, only that stretch of the repeat is written */
      let a = cut && o.from && o.from > r.from ? o.from : r.from,
        b = cut && (!r.until || o.to < r.until) ? o.to : r.until || null;
      if (!cut && o.from && r.until && r.until < o.from) {
        for (const x of days.values()) if (!x.gone && inside(x.day)) alone.push(x);
        continue;
      }
      for (const [k, x] of days) if ((k < a || (b && k > b)) && !x.gone && inside(x.day)) alone.push(x);
      for (let i = 0; i < 7 && !repeatHits(r, a); i++) a = D.add(a, 1);
      if (!repeatHits(r, a) || (b && a > b)) continue;
      const clipped = cut && (a !== r.from || b !== (r.until || null)),
        mine = uidOf(r),
        uid = clipped ? `${r.id}~${a}~${b}${OWN}` : taken.has(mine) ? r.id + OWN : mine,
        list = daysOf(r);
      taken.add(uid);
      if (b) y2 = Math.max(y2, +b.slice(0, 4));
      const rule =
        (list.length === 7 ? "FREQ=DAILY" : `FREQ=WEEKLY;BYDAY=${list.map(d => DAYS[d - 1]).join()}`) +
        (b ? `;UNTIL=${z.name ? stamp(z.utc(D.num(b) * DAY + 1439 * MIN)) + "Z" : at(b, 1439)}` : "");
      if (!b) y2 = Math.max(y2, +a.slice(0, 4) + 10, new Date(o.now).getUTCFullYear() + 10);
      const inRun = [...days].filter(([k]) => k >= a && (!b || k <= b)).sort((x, y) => (x[0] < y[0] ? -1 : 1)),
        asRule = (k, x) => x.day === k && x.start === r.start && x.end === r.end && x.title === r.title && !x.sent;
      const gone = inRun.filter(([, x]) => x.gone).map(([k]) => at(k, r.start)),
        done = inRun.filter(([k, x]) => !x.gone && x.done && asRule(k, x)).map(([k]) => k.replace(/-/g, ""));
      event(uid, { ...r, day: a }, [
        `RRULE:${rule}`,
        ...(gone.length ? [`EXDATE${tz}:${gone.join()}`] : []),
        ...(done.length ? [`X-YEARLIGHT-DONE:${done.join()}`] : []),
        ...(clipped ? [`X-YEARLIGHT-PART:${esc(mine)}`] : []),
      ]);
      got.repeats++;
      for (const [k, x] of inRun) if (!x.gone && !asRule(k, x)) event(uid, x, [`RECURRENCE-ID${tz}:${at(k, r.start)}`]);
    }
    for (const b of alone) {
      if (!inside(b.day)) continue;
      if (!wanted(b)) {
        got.theirs++;
        continue;
      }
      let uid = uidOf(b);
      if (taken.has(uid)) uid = b.id + OWN;
      taken.add(uid);
      event(uid, b);
      got.blocks++;
    }
    const zone = z.name && y2 ? zoneLines(z, y1, Math.min(y2, y1 + 60)) : [];
    const head = ["BEGIN:VCALENDAR", "VERSION:2.0", `PRODID:${PRODID}`, "CALSCALE:GREGORIAN", "METHOD:PUBLISH"];
    const text =
      [
        ...head,
        "X-WR-CALNAME:Yearlight",
        ...(z.name ? [`X-WR-TIMEZONE:${z.name}`] : []),
        ...zone,
        ...lines,
        "END:VCALENDAR",
      ]
        .map(fold)
        .join("\r\n") + "\r\n";
    return { text, ...got };
  }
  return { read, reading, readSlowly, decode, write, LIMIT, OWN, idOf, splitId, daysOf, fold };
})();
