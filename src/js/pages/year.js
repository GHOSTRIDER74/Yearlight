/* ==================================================================
   YEAR: one star a day, twelve constellations, and patterns
   ================================================================== */
/* The figure of each month in a box of 100 by 70: a list of strokes. A stroke that starts or ends on
   an earlier point shares that star. The days run along the strokes in order. */
const FIGURES = [
  [
    [
      [6, 20],
      [20, 27],
      [38, 40],
      [54, 57],
      [66, 62],
    ],
    [
      [66, 62],
      [72, 48],
      [94, 16],
      [76, 21],
      [56, 24],
      [38, 24],
      [20, 27],
    ],
  ],
  [
    [
      [4, 46],
      [17, 34],
      [33, 25],
      [47, 19],
      [56, 25],
      [65, 18],
      [71, 28],
    ],
    [
      [56, 25],
      [66, 40],
      [78, 50],
      [95, 55],
    ],
    [
      [33, 25],
      [31, 41],
      [22, 55],
      [27, 66],
    ],
  ],
  [
    [
      [26, 24],
      [18, 13],
      [7, 14],
      [5, 26],
      [14, 32],
      [26, 24],
      [42, 38],
      [58, 52],
      [72, 63],
    ],
    [
      [72, 63],
      [78, 45],
      [83, 28],
    ],
    [
      [83, 28],
      [76, 17],
      [84, 6],
      [94, 14],
      [83, 28],
    ],
  ],
  [
    [
      [4, 52],
      [11, 37],
      [27, 22],
      [46, 18],
      [68, 24],
      [84, 34],
      [95, 50],
    ],
    [
      [46, 18],
      [52, 34],
      [48, 50],
    ],
    [
      [68, 24],
      [74, 40],
      [70, 56],
    ],
  ],
  [
    [
      [5, 5],
      [21, 22],
      [36, 35],
      [46, 45],
      [53, 36],
      [66, 21],
      [84, 4],
    ],
    [
      [46, 45],
      [62, 52],
      [78, 55],
      [96, 65],
    ],
    [
      [62, 52],
      [58, 66],
    ],
  ],
  [
    [
      [26, 5],
      [28, 21],
      [25, 38],
      [15, 64],
    ],
    [
      [25, 38],
      [35, 51],
      [38, 66],
    ],
    [
      [28, 21],
      [47, 25],
      [66, 20],
    ],
    [
      [70, 4],
      [66, 20],
      [69, 38],
      [62, 64],
    ],
    [
      [69, 38],
      [80, 50],
      [86, 65],
    ],
    [
      [66, 20],
      [82, 26],
      [92, 22],
    ],
    [
      [28, 21],
      [14, 27],
      [6, 22],
    ],
  ],
  [
    [
      [50, 3],
      [48, 20],
      [51, 33],
      [36, 46],
      [20, 57],
      [6, 64],
    ],
    [
      [51, 33],
      [66, 43],
      [79, 53],
      [95, 58],
    ],
    [
      [48, 20],
      [34, 12],
      [20, 15],
    ],
  ],
  [
    [
      [30, 9],
      [20, 5],
      [11, 13],
      [14, 25],
      [25, 32],
      [28, 50],
    ],
    [
      [28, 50],
      [48, 52],
      [66, 54],
      [95, 60],
      [76, 35],
      [52, 31],
      [25, 32],
    ],
  ],
  [
    [
      [4, 14],
      [20, 21],
      [35, 28],
      [51, 26],
      [66, 14],
      [82, 5],
    ],
    [
      [35, 28],
      [38, 43],
      [54, 47],
      [51, 26],
    ],
    [
      [38, 43],
      [24, 54],
      [9, 63],
    ],
    [
      [54, 47],
      [70, 54],
      [84, 50],
      [96, 60],
    ],
  ],
  [
    [
      [50, 5],
      [26, 24],
      [76, 26],
      [50, 5],
    ],
    [
      [26, 24],
      [19, 42],
      [15, 63],
    ],
    [
      [76, 26],
      [82, 44],
      [87, 63],
    ],
  ],
  [
    [
      [12, 4],
      [7, 17],
      [12, 30],
    ],
    [
      [7, 17],
      [24, 21],
      [34, 28],
      [41, 40],
      [46, 53],
      [58, 63],
      [74, 65],
      [88, 58],
      [92, 45],
      [84, 38],
      [76, 42],
    ],
  ],
  [
    [
      [52, 11],
      [36, 23],
      [40, 43],
      [62, 42],
      [66, 22],
      [52, 11],
    ],
    [
      [36, 23],
      [22, 33],
      [7, 26],
    ],
    [
      [22, 33],
      [20, 48],
      [40, 43],
    ],
    [
      [66, 22],
      [80, 19],
      [93, 30],
      [84, 44],
      [62, 42],
    ],
    [
      [84, 44],
      [88, 60],
    ],
  ],
];
/* A steady pseudo-random number for a whole number, so the sky looks the same every time */
const dice = n => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
/* Where the days of a month sit in its box, and which pairs are joined by a line */
const monthStars = (() => {
  const seen = {};
  return (m, n) => {
    const key = m * 100 + n;
    if (seen[key]) return seen[key];
    const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.5,
      known = [],
      runs = FIGURES[m - 1].map(pts => {
        const len = [0];
        for (let i = 1; i < pts.length; i++)
          len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
        const a = known.some(p => near(p, pts[0])),
          last = pts[pts.length - 1],
          z = known.concat(pts.slice(0, -1)).some(p => near(p, last));
        for (const p of pts) known.push(p);
        return { pts, len, all: len[len.length - 1], a, z, least: pts.length - (a ? 1 : 0) - (z ? 1 : 0) };
      });
    /* share the days out by length, but at least one per corner */
    const total = sum(runs, r => r.all);
    for (const r of runs) r.n = Math.max(r.least, Math.round((n * r.all) / total));
    let off = n - sum(runs, r => r.n);
    while (off) {
      const s = Math.sign(off),
        r = runs.filter(x => s > 0 || x.n > x.least).sort((x, y) => s * (y.all / (y.n + 1) - x.all / (x.n + 1)))[0];
      r.n += s;
      off -= s;
    }
    const stars = [],
      lines = [],
      find = p => stars.findIndex(q => near(q.at, p));
    for (const r of runs) {
      const gaps = r.n - 1 + (r.a ? 1 : 0) + (r.z ? 1 : 0),
        spots = Array.from({ length: gaps + 1 }, (_, i) => (r.all * i) / Math.max(1, gaps)),
        held = new Set([0, gaps]);
      for (const s of r.len.slice(1, -1)) {
        let b = -1;
        for (let i = 1; i < gaps; i++)
          if (!held.has(i) && (b < 0 || Math.abs(spots[i] - s) < Math.abs(spots[b] - s))) b = i;
        if (b > 0) {
          spots[b] = s;
          held.add(b);
        }
      }
      spots.sort((x, y) => x - y);
      let prev = -1;
      spots.forEach((s, i) => {
        let j = 1;
        while (j < r.len.length - 1 && r.len[j] < s - 1e-9) j++;
        const t = (s - r.len[j - 1]) / (r.len[j] - r.len[j - 1] || 1),
          A = r.pts[j - 1],
          B = r.pts[j],
          at = [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t];
        let me;
        if ((i === 0 && r.a) || (i === gaps && r.z)) me = find(at);
        else {
          me = stars.length;
          const w = held.has(i) ? 0.9 : 1.7;
          stars.push({
            at,
            x: at[0] + (dice(key * 40 + me) - 0.5) * w * 2,
            y: at[1] + (dice(key * 41 + me + 7) - 0.5) * w * 2,
          });
        }
        if (prev >= 0 && me >= 0) lines.push([prev, me]);
        prev = me;
      });
    }
    return (seen[key] = { stars, lines });
  };
})();

/* Real days mostly score between 40 and 100, so that range gets most of the brightness */
const shine = n => Math.pow(clamp((n - 15) / 85, 0, 1), 1.9);
/* Draws a whole year. The page and the saved picture both use this. Returns where each day is. */
function paintSky(g, W, H, year, o = {}) {
  const cols = o.cols || 4,
    rows = 12 / cols,
    cw = W / cols,
    ch = H / rows,
    s = Math.min((cw * 0.84) / 100, ((ch - (o.label || 26)) * 0.82) / 70),
    u = o.unit || 1,
    today = D.today(),
    out = [];
  g.lineCap = "round";
  g.textAlign = "center";
  for (let m = 1; m <= 12; m++) {
    const n = D.dayNum(D.monthEnd(year, m)),
      { stars, lines } = monthStars(m, n),
      x0 = ((m - 1) % cols) * cw + (cw - 100 * s) / 2,
      y0 = Math.floor((m - 1) / cols) * ch + (ch - 70 * s - (o.label || 26)) / 2,
      pre = `${year}-${String(m).padStart(2, "0")}-`;
    const day = stars.map((p, i) => {
      const k = pre + String(i + 1).padStart(2, "0");
      return { k, x: x0 + p.x * s, y: y0 + p.y * s, n: k > today ? null : scoreOn(k), ahead: k > today };
    });
    for (const [a, b] of lines) {
      const lit = day[a].n !== null && day[b].n !== null ? (day[a].n + day[b].n) / 200 : -1;
      g.strokeStyle = lit < 0 ? "rgba(168, 200, 222, .17)" : `rgba(176, 232, 226, ${0.22 + lit * 0.34})`;
      g.lineWidth = (lit < 0 ? 0.8 : 1) * u;
      g.beginPath();
      g.moveTo(day[a].x, day[a].y);
      g.lineTo(day[b].x, day[b].y);
      g.stroke();
    }
    for (const d of day) {
      if (d.n === null) {
        g.fillStyle = d.ahead ? "rgba(176, 198, 216, .42)" : "rgba(176, 198, 216, .30)";
        g.beginPath();
        g.arc(d.x, d.y, (d.ahead ? 1.5 : 1.3) * u, 0, 7);
        g.fill();
      } else {
        const t = shine(d.n),
          r = (1.15 + 2.05 * t) * u,
          R = r * (2.4 + 3.2 * t),
          halo = g.createRadialGradient(d.x, d.y, 0, d.x, d.y, R);
        halo.addColorStop(0, `rgba(170, 255, 226, ${0.06 + 0.6 * t * t})`);
        halo.addColorStop(0.4, `rgba(94, 242, 192, ${0.02 + 0.2 * t * t})`);
        halo.addColorStop(1, "rgba(94, 242, 192, 0)");
        g.fillStyle = halo;
        g.beginPath();
        g.arc(d.x, d.y, R, 0, 7);
        g.fill();
        if (d.n >= 90)
          for (const [dx, dy] of [
            [1, 0],
            [0, 1],
          ]) {
            const L = r * (2.8 + (d.n - 90) * 0.14),
              f = g.createLinearGradient(d.x - dx * L, d.y - dy * L, d.x + dx * L, d.y + dy * L);
            f.addColorStop(0, "rgba(220, 255, 245, 0)");
            f.addColorStop(0.5, "rgba(235, 255, 250, .85)");
            f.addColorStop(1, "rgba(220, 255, 245, 0)");
            g.strokeStyle = f;
            g.lineWidth = 0.9 * u;
            g.beginPath();
            g.moveTo(d.x - dx * L, d.y - dy * L);
            g.lineTo(d.x + dx * L, d.y + dy * L);
            g.stroke();
          }
        const mix = (a, b) => Math.round(a + (b - a) * t);
        g.fillStyle = `rgba(${mix(132, 252)}, ${mix(158, 255)}, ${mix(182, 253)}, ${0.6 + 0.4 * t})`;
        g.beginPath();
        g.arc(d.x, d.y, r, 0, 7);
        g.fill();
      }
      if (d.k === today && !o.picture) {
        g.strokeStyle = "#fff";
        g.lineWidth = 1.4 * u;
        g.beginPath();
        g.arc(d.x, d.y, 7 * u, 0, 7);
        g.stroke();
      }
      if (d.k === o.at) {
        g.strokeStyle = "#5ef2c0";
        g.lineWidth = 2 * u;
        g.beginPath();
        g.arc(d.x, d.y, 10 * u, 0, 7);
        g.stroke();
      }
    }
    const now = today.startsWith(pre) && !o.picture;
    g.fillStyle = now ? "#fff" : "rgba(236, 244, 247, .80)";
    g.font = `${now ? 600 : 400} ${(o.font || 13) * u}px ${o.face}`;
    g.fillText(D.MON[m - 1], Math.floor((m - 1) % cols) * cw + cw / 2, y0 + 70 * s + (o.label || 26) * 0.82);
    out.push(...day);
  }
  return out;
}
const fontFace = () => getComputedStyle(document.body).fontFamily;

/* The star map on the page */
const StarMap = (() => {
  let el = null,
    year = 0,
    at = null,
    days = [],
    key = "",
    watch = null,
    kind = "mouse";
  const paint = force => {
    if (!el || !el.isConnected) return;
    const W = el.clientWidth,
      H = el.clientHeight,
      r = Math.min(3, devicePixelRatio || 1),
      now = [W, H, r, year, at, Store.gen, D.today()].join();
    if (!W || (now === key && !force)) return;
    key = now;
    if (el.width !== Math.round(W * r) || el.height !== Math.round(H * r)) {
      el.width = Math.round(W * r);
      el.height = Math.round(H * r);
    }
    const g = el.getContext("2d");
    g.setTransform(r, 0, 0, r, 0, 0);
    g.clearRect(0, 0, W, H);
    days = paintSky(g, W, H, year, { cols: W < 620 ? 2 : W < 900 ? 3 : 4, at, face: fontFace() });
  };
  const near = (e, far) => {
    const b = el.getBoundingClientRect(),
      x = e.clientX - b.left,
      y = e.clientY - b.top;
    let best = null,
      bd = far;
    for (const d of days) {
      const q = Math.hypot(d.x - x, d.y - y);
      if (q < bd) {
        bd = q;
        best = d;
      }
    }
    return best;
  };
  const words = k => {
    const n = scoreOn(k),
      w = dayWords(k),
      j = entry(k);
    return [
      D.long(k),
      k > D.today()
        ? blocksOn(k).length
          ? `${plural(blocksOn(k).length, "block")} planned`
          : "Still ahead"
        : n === null
          ? "Nothing logged"
          : `Day score ${n}`,
      k <= D.today() && n !== null && w.length ? cap(listText(w)) : "",
      j && j.highlight ? `“${j.highlight.length > 90 ? j.highlight.slice(0, 88) + "…" : j.highlight}”` : "",
    ].filter(Boolean);
  };
  const pick = (k, tip) => {
    at = k;
    paint();
    const d = k && days.find(x => x.k === k);
    if (!d || !tip) {
      Tip.hide();
      return;
    }
    const b = el.getBoundingClientRect(),
      x = b.left + d.x,
      y = b.top + d.y;
    Tip.show(
      { getBoundingClientRect: () => ({ left: x, right: x, width: 0, height: 0, top: y - 10, bottom: y + 10 }) },
      words(k).join("\n"),
    );
  };
  return {
    mount(c, y) {
      el = c;
      year = y;
      at = null;
      key = "";
      if (watch) watch.disconnect();
      watch = new ResizeObserver(() => paint());
      watch.observe(el);
      paint();
    },
    update(y) {
      if (y !== year) {
        year = y;
        at = null;
      }
      paint();
    },
    words,
    down(e) {
      kind = e.pointerType;
    },
    move(e) {
      if (e.pointerType === "touch") return;
      const d = near(e, 16);
      if ((d && d.k) !== at) pick(d ? d.k : null, true);
      el.style.cursor = d ? "pointer" : "";
    },
    leave() {
      if (document.activeElement !== el) pick(null);
    },
    /* a mouse click opens the day; a tap shows it first, because a star is smaller than a finger */
    click(e) {
      const touch = kind === "touch",
        d = near(e, touch ? 26 : 16);
      if (!d) return;
      if (touch) {
        pick(d.k);
        ui.star = d.k;
        render();
        say(words(d.k).join(". "));
      } else {
        Tip.hide();
        go("today", d.k);
      }
    },
    keys(e) {
      const k = at || (D.today().startsWith(String(year)) ? D.today() : `${year}-01-01`),
        step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, PageUp: -30, PageDown: 30 }[e.key];
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        Tip.hide();
        go("today", k);
        return;
      }
      if (!step && e.key !== "Home" && e.key !== "End") return;
      e.preventDefault();
      const to = e.key === "Home" ? `${year}-01-01` : e.key === "End" ? `${year}-12-31` : at ? D.add(k, step) : k;
      if (to.slice(0, 4) !== String(year)) return;
      pick(to, true);
      say(words(to).join(". "));
    },
    focus() {
      if (el.matches(":focus-visible") && !at)
        pick(D.today().startsWith(String(year)) ? D.today() : `${year}-01-01`, true);
    },
    blur() {
      pick(null);
    },
  };
})();

/* The picture to keep: the same stars over a drawn night */
function skyPicture(year) {
  const c = document.createElement("canvas"),
    W = (c.width = 3000),
    H = (c.height = 2100),
    g = c.getContext("2d"),
    face = fontFace(),
    y = yearNumbers(year);
  let f = g.createLinearGradient(0, 0, 0, H);
  [
    [0, "#050917"],
    [0.45, "#0a1730"],
    [0.78, "#0c3038"],
    [1, "#07161c"],
  ].forEach(([a, b]) => f.addColorStop(a, b));
  g.fillStyle = f;
  g.fillRect(0, 0, W, H);
  for (const [x, yy, r, a] of [
    [W * 0.2, H * 0.98, W * 0.42, 0.3],
    [W * 0.62, H * 1.04, W * 0.5, 0.26],
    [W * 0.9, H * 0.95, W * 0.3, 0.16],
  ]) {
    f = g.createRadialGradient(x, yy, 0, x, yy, r);
    f.addColorStop(0, `rgba(60, 230, 140, ${a})`);
    f.addColorStop(0.5, `rgba(40, 190, 150, ${a * 0.35})`);
    f.addColorStop(1, "rgba(40, 160, 150, 0)");
    g.fillStyle = f;
    g.fillRect(0, 0, W, H);
  }
  f = g.createRadialGradient(W * 0.8, H * 0.1, 0, W * 0.8, H * 0.1, W * 0.5);
  f.addColorStop(0, "rgba(110, 90, 190, .20)");
  f.addColorStop(1, "rgba(90, 80, 170, 0)");
  g.fillStyle = f;
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 1500; i++) {
    g.fillStyle = `rgba(214, 228, 244, ${0.05 + dice(i * 3 + 2) * 0.22})`;
    g.beginPath();
    g.arc(dice(i * 3) * W, dice(i * 3 + 1) * H * 0.95, 0.7 + dice(i + 9000) * 1.5, 0, 7);
    g.fill();
  }
  [
    [0.915, 70, "#0a2228"],
    [0.95, 60, "#061419"],
  ].forEach(([base, tall, ink], l) => {
    g.fillStyle = ink;
    g.beginPath();
    g.moveTo(0, H);
    for (let x = 0; x <= W; x += 6) {
      let v = 0;
      for (let k = 1; k < 7; k++) {
        const p = (x / W) * 5 * 2 ** (k - 1) + l * 37,
          a = Math.floor(p),
          t = p - a;
        v += ((dice(a + k * 100) * (1 - t) + dice(a + 1 + k * 100) * t - 0.5) * 2.4) / 1.9 ** k;
      }
      g.lineTo(x, H * base - v * tall * 1.7);
    }
    g.lineTo(W, H);
    g.fill();
  });
  g.textAlign = "left";
  g.fillStyle = "#f5f9fa";
  g.font = `300 124px ${face}`;
  g.fillText(`My ${year} sky`, 120, 210);
  g.save();
  g.translate(60, 270);
  paintSky(g, W - 120, 1520, year, { cols: 4, unit: 2.3, label: 64, font: 15.5, face, picture: true });
  g.restore();
  g.textAlign = "right";
  g.fillStyle = "rgba(236, 244, 247, .86)";
  g.font = `400 42px ${face}`;
  g.fillText(y.lit ? `${plural(y.lit, "day")} logged, average score ${y.avg}` : "One star for every day", W - 120, 200);
  return c;
}
function savePicture(year) {
  skyPicture(year).toBlob(b => {
    if (!b) {
      toast("The browser could not make the picture. Close some tabs and try again.");
      return;
    }
    download(`my-${year}-sky.png`, b);
    saved("Saved the picture to your downloads");
  }, "image/png");
}

const yearNumbers = memo(year => {
  const by = {},
    [a, z] = [`${year}-01-01`, `${year}-12-31`],
    today = D.today(),
    all = [];
  if (a > today) return { lit: 0, avg: null, by: [], best: null };
  for (const k of D.range(a, z < today ? z : today)) {
    const n = scoreOn(k);
    if (n !== null && hasLog(k)) {
      all.push(n);
      const m = +k.slice(5, 7);
      (by[m] = by[m] || []).push(n);
    }
  }
  const mean = l => Math.round(sum(l) / l.length);
  return {
    lit: all.length,
    avg: all.length ? mean(all) : null,
    by: D.MON.map((_, i) => (by[i + 1] ? { n: by[i + 1].length, avg: mean(by[i + 1]) } : null)),
  };
});

/* ---- patterns: plain averages from the user's own days. Nothing here says why. ---- */
const hasLog = k => {
  const r = dayRec(k);
  return !!(
    r.water ||
    r.habits ||
    r.journal ||
    trained(k) ||
    focusOn(k) ||
    (blockIndex().get(k) || []).some(b => b.done)
  );
};
const patterns = memo(today => {
  const days = Object.keys(S().days)
      .concat([...blockIndex().keys()])
      .filter((k, i, a) => a.indexOf(k) === i && k < today && hasLog(k))
      .sort(),
    out = [],
    j = k => entry(k) || {};
  if (days.length < 14) return { days: days.length, list: out };
  const mean = a => sum(a) / a.length,
    one = x => (Math.round(x * 10) / 10).toFixed(1),
    whole = x => String(Math.round(x));
  /* Keeps a difference only if both groups have at least 5 days and it is larger than the day-to-day noise */
  const pair = (value, yes, least, text) => {
    const a = [],
      b = [];
    for (const k of days) {
      const v = value(k);
      if (v === null || v === undefined) continue;
      const y = yes(k);
      if (y !== null) (y ? a : b).push(v);
    }
    if (a.length < 5 || b.length < 5) return;
    const A = mean(a),
      B = mean(b),
      v = (sum(a, x => (x - A) ** 2) + sum(b, x => (x - B) ** 2)) / (a.length + b.length - 2),
      t = Math.abs(A - B) / Math.sqrt((v + 1e-9) * (1 / a.length + 1 / b.length));
    if (Math.abs(A - B) >= least && t >= 1.8) out.push({ t, text: `${text(A, B)} (${a.length + b.length} days).` });
  };
  const mood = k => j(k).mood,
    energy = k => j(k).energy,
    rate = k => {
      const [d, n] = doneOf(k);
      return n ? (d / n) * 100 : null;
    };
  pair(mood, trained, 0.2, (a, b) => `Mood averages ${one(a)} on training days and ${one(b)} on others`);
  pair(energy, trained, 0.2, (a, b) => `Energy averages ${one(a)} on training days and ${one(b)} on others`);
  pair(
    mood,
    k => focusOn(k) >= 60,
    0.2,
    (a, b) => `Mood averages ${one(a)} on days with an hour or more of focus and ${one(b)} on others`,
  );
  pair(
    mood,
    waterMet,
    0.2,
    (a, b) => `Mood averages ${one(a)} on days you met your water goal and ${one(b)} on others`,
  );
  for (const hb of habitList())
    pair(
      mood,
      k =>
        k < habitBorn(hb.id) || (ruleOn(hb, k).type === "days" && !ruleOn(hb, k).days.includes(D.dow(k)))
          ? null
          : habitDone(hb, k),
      0.2,
      (a, b) => `Mood averages ${one(a)} on days you kept “${hb.name}” and ${one(b)} on days you did not`,
    );
  pair(focusOn, trained, 10, (a, b) => `You focus ${D.len(a)} on training days and ${D.len(b)} on others`);
  const sizes = days
      .map(k => doneOf(k)[1])
      .filter(Boolean)
      .sort((a, b) => a - b),
    mid = sizes[Math.floor(sizes.length / 2)];
  if (mid)
    pair(
      rate,
      k => doneOf(k)[1] <= mid,
      6,
      (a, b) =>
        `You finish ${whole(a)}% of your blocks on days with up to ${mid} planned and ${whole(b)}% on fuller days`,
    );
  const part = (k, a, b) => {
      const l = blocksOn(k).filter(x => x.start >= a && x.start < b);
      return l.length ? (l.filter(x => x.done).length / l.length) * 100 : null;
    },
    am = days.filter(k => part(k, 0, 720) !== null && part(k, 1080, 1440) !== null);
  if (am.length >= 10) {
    const A = mean(am.map(k => part(k, 0, 720))),
      B = mean(am.map(k => part(k, 1080, 1440)));
    if (Math.abs(A - B) >= 10)
      out.push({
        t: Math.abs(A - B) / 12,
        text: `You finish ${whole(A)}% of morning blocks and ${whole(B)}% of evening ones (${am.length} days).`,
      });
  }
  const dow = [1, 2, 3, 4, 5, 6, 7]
    .map(w => {
      const l = days.filter(k => D.dow(k) === w && scoreOn(k) !== null).map(scoreOn);
      return { w, n: l.length, avg: l.length ? mean(l) : 0 };
    })
    .filter(x => x.n >= 4)
    .sort((a, b) => b.avg - a.avg);
  if (dow.length >= 4) {
    const a = dow[0],
      b = dow[dow.length - 1];
    if (a.avg - b.avg >= 8)
      out.push({
        t: (a.avg - b.avg) / 7,
        text: `${D.DAY[a.w - 1]} is your strongest day, with an average score of ${whole(a.avg)}. ${D.DAY[b.w - 1]} averages ${whole(b.avg)} (${sum(dow, x => x.n)} days).`,
      });
  }
  return {
    days: days.length,
    list: out
      .sort((a, b) => b.t - a.t)
      .slice(0, 5)
      .map(x => x.text),
  };
});
function patternCard() {
  const p = patterns(D.today()),
    left = 14 - p.days;
  return h(
    "section",
    { class: "card glass", "aria-label": "Patterns" },
    h(
      "div",
      { class: "card-h" },
      h("h2", "Patterns"),
      h("span", { class: "r num" }, p.days >= 14 ? `From ${p.days} days` : ""),
    ),
    left > 0
      ? h(
          "div",
          { class: "stack", style: "gap:12px" },
          h(
            "p",
            { class: "muted", style: "text-wrap:pretty" },
            `Once you have logged 14 days, this shows what tends to go together in your own numbers, like mood on training days. ${p.days ? `${plural(left, "day")} to go.` : ""}`,
          ),
          bar(p.days / 14, "Days logged toward the first patterns"),
        )
      : p.list.length
        ? [
            h(
              "ul",
              { class: "pats num" },
              p.list.map((x, i) => h("li", { key: i }, x)),
            ),
            h(
              "p",
              { class: "muted small", style: "margin-top:12px;text-wrap:pretty" },
              "These show what tends to happen together. They do not show why.",
            ),
          ]
        : h(
            "p",
            { class: "muted", style: "text-wrap:pretty" },
            "Nothing stands out yet. When a difference is bigger than the usual ups and downs, it shows up here.",
          ),
  );
}

const yearsKept = memo(() =>
  [
    ...new Set(
      Object.keys(S().days)
        .concat([...blockIndex().keys()])
        .filter(k => k <= D.today() && hasLog(k))
        .map(k => +k.slice(0, 4)),
    ),
  ].sort(),
);
const LEGEND = [20, 45, 65, 82, 100];
Pages.year = {
  enter() {
    ui.star = null;
    if (!ui.year) ui.year = D.parts(D.today())[0];
  },
  view() {
    const y = ui.year,
      n = yearNumbers(y),
      [now, month] = D.parts(D.today()),
      kept = yearsKept(),
      lo = Math.min(y, now, ...kept),
      hi = Math.max(y, now + (month === 12 ? 1 : 0)) /* in December the next one is worth a look */,
      rows = n.by.map((m, i) => ({
        label: D.MON[i].slice(0, 3),
        value: m ? m.avg : 0,
        text: m ? String(m.avg) : "",
        tip: m ? `${D.MON[i]}\nAverage score ${m.avg}, ${plural(m.n, "day")}` : D.MON[i] + "\nNothing logged",
        now: y === now && i + 1 === D.parts(D.today())[1],
      })),
      to = v => {
        ui.year = v;
        ui.star = null;
        render();
      };
    const line =
      y > now
        ? `The first star lights up on January 1. ${kept.includes(now) ? `What you log until then is in your ${now} sky.` : ""}`
        : !n.lit
          ? y < now
            ? `Nothing was logged in ${y}.`
            : "Nothing logged yet. Tick something today and its star lights up."
          : `${plural(n.lit, "star")} lit, average score ${n.avg}`;
    return [
      h(
        "div",
        { class: "head", key: "head" },
        h("h1", { class: "title", tabindex: -1 }, `Your ${y} sky`),
        h("span", { class: "aside num" }, line),
        h(
          "div",
          { class: "right" },
          lo < hi && [
            ib("left", `Your ${y - 1} sky`, () => to(y - 1), "solid", { disabled: y <= lo }),
            ib("right", `Your ${y + 1} sky`, () => to(y + 1), "solid", { disabled: y >= hi }),
          ],
          h("button", { class: "btn sm", onclick: () => savePicture(y) }, icon("image"), "Save as a picture"),
        ),
      ),
      h(
        "section",
        { class: "glass starry", key: "sky", "aria-label": `Stars of ${y}` },
        h("canvas", {
          opaque: true,
          tabindex: 0,
          role: "group",
          "aria-roledescription": "star map",
          "aria-label": `${y}, one star for each day, brighter for better days. Arrow keys move between days, Enter opens one.`,
          ref: el => StarMap.mount(el, y),
          upd: () => StarMap.update(y),
          onpointerdown: e => StarMap.down(e),
          onpointermove: e => StarMap.move(e),
          onpointerleave: () => StarMap.leave(),
          onclick: e => StarMap.click(e),
          onkeydown: e => StarMap.keys(e),
          onfocus: () => StarMap.focus(),
          onblur: () => StarMap.blur(),
        }),
        ui.star &&
          h(
            "div",
            { class: "star-at", key: "at" },
            h(
              "p",
              { class: "num" },
              StarMap.words(ui.star).map((t, i) => h(i ? "span" : "b", t)),
            ),
            h("button", { class: "btn sm", onclick: () => go("today", ui.star) }, "Open this day"),
          ),
        h(
          "div",
          { class: "star-key small", "aria-hidden": "true" },
          "Quiet day",
          LEGEND.map(v => {
            const t = shine(v),
              r = 1.15 + 2.05 * t;
            return h(
              "svg",
              { viewBox: "0 0 24 24" },
              h("circle", { cx: 12, cy: 12, r: r * 2.8, fill: "#5ef2c0", "fill-opacity": 0.03 + 0.22 * t * t }),
              h("circle", { cx: 12, cy: 12, r, fill: "#fff", "fill-opacity": 0.6 + 0.4 * t }),
            );
          }),
          "Great day",
        ),
      ),
      h(
        "div",
        { class: "y-grid", key: "more" },
        h(
          "section",
          { class: "card glass", "aria-label": "Average score by month" },
          h("div", { class: "card-h" }, h("h2", "Average score by month")),
          barChart(`Average day score by month, ${y}`, rows, "Each month gets a bar once it has a day with a score."),
        ),
        patternCard(),
      ),
      yearMore(y),
    ];
  },
};
