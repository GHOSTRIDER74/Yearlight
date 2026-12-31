/* ==================================================================
   YEAR: every day a sliver of light on the horizon, last year in the water
   ================================================================== */
const SEASON = [
  "#8fb8ff",
  "#93c9f7",
  "#84dcd6",
  "#74e6b2",
  "#b6f08e",
  "#ffe27a",
  "#ffd062",
  "#ffbd62",
  "#ff9f5c",
  "#f58763",
  "#d79a9e",
  "#a3a9ee",
].map(c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)));
const seasonOf = (m, d) => {
  const t = m - 1 + (d - 15) / 30,
    a = Math.floor(t),
    f = t - a,
    A = SEASON[(a + 12) % 12],
    B = SEASON[(a + 13) % 12];
  return A.map((v, i) => Math.round(v + (B[i] - v) * f));
};
const yearBefore = k => {
  const y = +k.slice(0, 4) - 1,
    p = y + k.slice(4);
  if (!D.valid(p)) return null;
  if (hasLog(p)) return scoreOn(p);
  return null;
};
const beforeKnown = memo(y =>
  Array.from({ length: 12 }, (_, m) =>
    D.range(`${y}-${String(m + 1).padStart(2, "0")}-01`, D.monthEnd(y, m + 1)).map(yearBefore),
  ),
);

/* g: context; W, H: size. One wide horizon, or twelve rows on a phone. Returns where each day stands. */
function paintYear(g, W, H, year, o = {}) {
  const out = [],
    today = D.today(),
    u = o.unit || 1,
    now = +today.slice(5, 7),
    dayOf = (m, d) => `${year}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`,
    ink = a => `rgba(236,244,247,${a})`,
    face = o.face || "sans-serif",
    before = beforeKnown(year);
  const beam = (x, w, y, up, tall, n, c, a, at) => {
    const s = Math.pow(clamp((n - 8) / 92, 0, 1), 1.25),
      L = Math.max(4 * u, tall * (0.06 + 0.94 * s)),
      rgb = c.join(","),
      hot = c.map(v => Math.round(v + (255 - v) * (0.1 + 0.55 * s))).join(",");
    const G = g.createLinearGradient(0, y, 0, y - up * L);
    G.addColorStop(0, `rgba(${rgb},${0.2 * a})`);
    G.addColorStop(0.5, `rgba(${rgb},${(0.52 + 0.28 * s) * a})`);
    G.addColorStop(1, `rgba(${hot},${(0.75 + 0.25 * s) * a})`);
    if (a > 0.6 && s > 0.3) {
      /* a good day throws a little light around it */
      const R = (6 + 15 * s) * u + w * 0.9,
        ty = y - up * L,
        q = g.createRadialGradient(x, ty + R * 0.25, 0, x, ty + R * 0.25, R);
      q.addColorStop(0, `rgba(${hot},${0.34 * s})`);
      q.addColorStop(0.35, `rgba(${rgb},${0.13 * s})`);
      q.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = q;
      g.fillRect(x - R, ty - R, R * 2, R * 2.5);
    }
    if (w > 5 * u) {
      /* seen closely a light has a thin core and a soft body */
      const q = g.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
      q.addColorStop(0, `rgba(${rgb},0)`);
      q.addColorStop(0.5, `rgba(${rgb},${0.34 * a})`);
      q.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = q;
      g.fillRect(x - w / 2, Math.min(y, y - up * L), w, L);
      w = 3.4 * u;
    }
    g.fillStyle = G;
    g.fillRect(x - w / 2, Math.min(y, y - up * L), w, L);
    return y - up * L;
  };
  g.textBaseline = "alphabetic";
  g.globalCompositeOperation = "source-over";
  if (o.rows) {
    /* phone: a line for each month */
    const rh = H / 12,
      x0 = 42 * u,
      pitch = (W - x0 - 2) / 31;
    for (let m = 1; m <= 12; m++) {
      const y = (m - 1) * rh + rh * 0.7,
        last = D.dayNum(D.monthEnd(year, m)),
        up = rh * 0.6,
        dn = rh * 0.2,
        cur = dayOf(m, 1).slice(0, 7) === today.slice(0, 7);
      g.textAlign = "left";
      g.font = `${cur ? 650 : 500} ${13.5 * u}px ${face}`;
      g.fillStyle = cur ? "#fff" : ink(0.86);
      g.fillText(D.MON[m - 1].slice(0, 3), 0, y);
      g.fillStyle = ink(0.16);
      g.fillRect(x0, y, W - x0, 1);
      for (let d = 1; d <= last; d++) {
        const k = dayOf(m, d),
          x = x0 + pitch * (d - 0.5),
          n = k > today ? null : scoreOn(k),
          c = seasonOf(m, d),
          b = before[m - 1][d - 1];
        if (b !== null && b !== undefined) beam(x, pitch * 0.62, y + 2, -1, dn, b, c, 0.42);
        if (n !== null) beam(x, pitch * 0.8, y, 1, up, n, c, 1);
        else {
          g.fillStyle = ink(k > today ? 0.3 : 0.4);
          g.fillRect(x - 1, y - 3, 2, 3);
        }
        if (k === today) {
          g.fillStyle = "#fff";
          g.beginPath();
          g.arc(x, y + 7, 2.6, 0, 7);
          g.fill();
        }
        if (k === o.at) {
          g.strokeStyle = "#5ef2c0";
          g.lineWidth = 1.5;
          g.strokeRect(x - pitch / 2, y - up - 2, pitch, up + 4);
        }
        out.push({ k, x, y: y - up / 2, l: x - pitch / 2, r: x + pitch / 2, t: y - rh * 0.7, b: y + rh * 0.3 });
      }
    }
    return out;
  }
  const L = o.left || 0,
    wide = W - L * 2,
    y = Math.round(H * (o.line || 0.62)),
    up = y - (o.head || 34) * u,
    dn = (H - y) * 0.62,
    open = o.month || 0,
    total = D.num(`${year}-12-31`) - D.num(`${year}-01-01`) + 1,
    gap = 5 * u,
    room = wide - gap * 11,
    on = open ? D.dayNum(D.monthEnd(year, open)) : 0,
    pOn = open ? Math.min(17.5 * u, (room * 0.44) / on) : 0,
    p = open ? (room - pOn * on) / (total - on) : room / total;
  for (const v of [50, 100]) {
    const s = Math.pow((v - 8) / 92, 1.25),
      yy = Math.round(y - up * (0.06 + 0.94 * s));
    g.fillStyle = ink(0.1);
    g.fillRect(L, yy, wide, 1);
    if (!o.picture) {
      g.fillStyle = ink(0.8);
      g.font = `500 ${12 * u}px ${face}`;
      g.textAlign = "left";
      g.fillText(String(v), 6, yy + 4);
    }
  }
  let x = L;
  for (let m = 1; m <= 12; m++) {
    const last = D.dayNum(D.monthEnd(year, m)),
      big = m === open,
      w = big ? pOn : p,
      x0 = x,
      cur = year === +today.slice(0, 4) && m === now;
    if (big) {
      const q = g.createLinearGradient(0, y - up, 0, y);
      q.addColorStop(0, "rgba(255,255,255,0)");
      q.addColorStop(1, "rgba(255,255,255,.055)");
      g.fillStyle = q;
      g.fillRect(x0 - gap / 2, y - up, w * last + gap, up);
    }
    for (let d = 1; d <= last; d++) {
      const k = dayOf(m, d),
        xx = x + w / 2,
        n = k > today ? null : scoreOn(k),
        c = seasonOf(m, d),
        b = before[m - 1][d - 1],
        bw = Math.max(1.1 * u, w * (big ? 0.86 : 0.66));
      if (b !== null && b !== undefined) beam(xx, bw, y + 2 * u, -1, dn, b, c, 0.4);
      if (n !== null) beam(xx, bw, y, 1, up, n, c, 1);
      else {
        g.fillStyle = ink(k > today ? 0.34 : 0.45);
        g.fillRect(xx - bw / 2, y - 4 * u, bw, 4 * u);
      }
      if (big && !o.picture) {
        const td = k === today;
        g.textAlign = "center";
        g.font = `${td ? 700 : 500} ${11.5 * u}px ${face}`;
        if (w >= 17 || td || (d % 2 && k !== D.add(today, 1) && k !== D.add(today, -1))) {
          g.fillStyle = "rgba(4,9,18,.55)";
          g.fillRect(xx - w / 2, y + 5, w, 17);
          g.fillStyle = td ? "#5ef2c0" : ink(0.92);
          g.fillText(String(d), xx, y + 18);
        }
      }
      if (k === today && !o.picture) {
        g.fillStyle = "#fff";
        const ty = n === null ? y - 14 : y - up * (0.06 + 0.94 * Math.pow(clamp((n - 8) / 92, 0, 1), 1.25)) - 12;
        g.beginPath();
        g.moveTo(xx - 4.5, ty - 5);
        g.lineTo(xx + 4.5, ty - 5);
        g.lineTo(xx, ty + 2);
        g.fill();
        g.font = `650 12.5px ${face}`;
        g.textAlign = "center";
        g.fillText("Today", xx, ty - 11);
      }
      if (k === o.at) {
        g.strokeStyle = "#fff";
        g.lineWidth = 1.5;
        g.strokeRect(xx - Math.max(4, w / 2 + 1), y - up, Math.max(8, w + 2), up + 2);
      }
      out.push({ k, x: xx, y: y - up * 0.5, l: x, r: x + w, t: 0, b: H });
      x += w;
    }
    const mid = (x0 + x) / 2,
      name = big ? D.MON[m - 1] : D.MON[m - 1].slice(0, 3),
      a = o.avg && o.avg[m - 1];
    g.textAlign = "center";
    g.font = `${big || cur ? 650 : 500} ${(big ? 15 : 13.5) * u}px ${face}`;
    g.fillStyle = big || cur ? "#fff" : ink(0.88);
    g.fillText(name, mid, H - (o.foot || 14) * u - (a && !o.picture ? 0 : 0));
    x += gap;
  }
  const lineG = g.createLinearGradient(L, 0, W - L, 0);
  lineG.addColorStop(0, ink(0));
  lineG.addColorStop(0.05, ink(0.5));
  lineG.addColorStop(0.95, ink(0.5));
  lineG.addColorStop(1, ink(0));
  g.fillStyle = lineG;
  g.fillRect(L, y, wide, 1.2 * u);
  return out;
}
const fontFace = () => getComputedStyle(document.body).fontFamily;

/* what a day was, in a few short lines */
const dayLines = k => {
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
        : `Score ${n}`,
    k <= D.today() && n !== null && w.length ? cap(listText(w)) : "",
    j && j.highlight ? `“${j.highlight.length > 90 ? j.highlight.slice(0, 88) + "…" : j.highlight}”` : "",
  ].filter(Boolean);
};

/* How far down the scene its shore lies. A tall window has more water in it. */
const shoreOf = (w, h) => (w < h ? 0.451 : 0.517);
const LightYear = (() => {
  let el = null,
    year = 0,
    at = null,
    days = [],
    key = "",
    kind = "mouse",
    watch = null,
    gen = 0;
  const rows = () => innerWidth <= 820,
    size = () => {
      const r = rows();
      return [
        el.clientWidth || (r ? innerWidth - 28 - 24 : Math.min(innerWidth, 1720) - 96 - 60),
        el.clientHeight || (r ? 780 : clamp(innerHeight - 250, 420, 700)),
      ];
    };
  const paint = force => {
    if (!el) return;
    const [W, H] = size(),
      r = Math.min(2, devicePixelRatio || 1),
      now = [W, H, r, year, at, ui.month, Store.gen, D.today(), gen].join();
    if (now === key && !force) return;
    key = now;
    el.width = Math.round(W * r);
    el.height = Math.round(H * r);
    const g = el.getContext("2d");
    if (!g) return;
    g.setTransform(r, 0, 0, r, 0, 0);
    const line = 0.62;
    if (!rows()) backdrop(g, W, H, line);
    days = paintYear(g, W, H, year, { rows: rows(), at, month: ui.month, face: fontFace(), left: 34, line, head: 58 });
  };
  let dip = null;
  /* one point of the scene, off to a side by a part of its height */
  const dot = (c, x, y, off = 0) => {
    dip = dip || document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    dip.drawImage(c, x * c.width + off * c.height, Math.min(c.height - 1, y * c.height), 1, 1, 0, 0, 1, 1);
    return dip.getImageData(0, 0, 1, 1).data;
  };
  /* the colour of the darkened water on both sides of the mirrored sun */
  const waterBeside = (c, x, y) => {
    const a = dot(c, x, y, -0.055),
      b = dot(c, x, y, 0.055);
    return [4, 9, 18].map((v, i) => Math.round(v * 0.62 + ((a[i] + b[i]) / 2) * 0.38)).join();
  };
  function backdrop(g, W, H, line) {
    /* the scene outside, brought down in light, its shore on the line */
    const c = Sky.canvas;
    if (!c || c.width < 2) return;
    const shore = shoreOf(c.width, c.height),
      s = Math.max(
        W / c.width,
        (H * line) / (c.height * (shore - 0.017)),
        (H * (1 - line)) / (c.height * (0.997 - shore)),
      ),
      hy = c.height * shore * s;
    g.save();
    g.globalAlpha = 1;
    g.drawImage(c, (W - c.width * s) / 2, H * line - hy, c.width * s, c.height * s);
    g.fillStyle = "rgba(4,9,18,.62)";
    g.fillRect(0, 0, W, H);
    const su = Sky.sun; /* the disc keeps a little of its fire */
    if (su) {
      const X = (W - c.width * s) / 2 + su.x * c.width * s,
        Y = H * line - hy + su.y * c.height * s,
        R = c.height * s * 0.26,
        f = g.createRadialGradient(X, Y, 0, X, Y, R);
      if (Math.min(...dot(c, su.x, su.y).slice(0, 2)) > 200) {
        /* not behind a mountain */
        f.addColorStop(0, "rgba(255,176,96,.62)");
        f.addColorStop(0.07, "rgba(255,164,88,.5)");
      }
      f.addColorStop(0.12, "rgba(255,150,80,.24)");
      f.addColorStop(1, "rgba(255,140,70,0)");
      g.globalCompositeOperation = "lighter";
      g.globalAlpha = su.k;
      g.fillStyle = f;
      g.fillRect(X - R, Y - R, R * 2, Math.min(R * 2, H * line - Y + R));
      /* the same in the water: weaker, wider than tall, and soft where the darkened mirror left a hard edge */
      const D2 = (H * line - Y) * 0.92,
        r = c.height * s * 0.05;
      if (D2 > 0) {
        const pool = (rad, stops) => {
          const w = g.createRadialGradient(0, 0, 0, 0, 0, rad);
          for (const [at, color] of stops) w.addColorStop(at, color);
          g.fillStyle = w;
          g.fillRect(-rad, -rad, rad * 2, rad * 2);
        };
        g.beginPath();
        g.rect(0, H * line, W, H * (1 - line));
        g.clip();
        g.translate(X, H * line + D2);
        g.globalCompositeOperation = "source-over";
        g.globalAlpha = clamp(D2 / (c.height * s * 0.06) - 0.67, 0, 1); /* near the shore it is behind the land */
        const water = waterBeside(c, su.x, shore + (shore - su.y) * 0.92);
        pool(r, [
          [0, `rgba(${water},1)`],
          [0.5, `rgba(${water},.97)`],
          [1, `rgba(${water},0)`],
        ]);
        g.globalAlpha = su.k;
        g.scale(1.6, 0.8);
        g.globalCompositeOperation = "lighter";
        pool(r * 1.3, [
          [0, "rgba(255,164,88,.3)"],
          [0.3, "rgba(255,150,80,.17)"],
          [1, "rgba(255,140,70,0)"],
        ]);
      }
      g.restore();
      g.save();
    }
    const q = g.createLinearGradient(0, 0, 0, H);
    q.addColorStop(0, "rgba(4,9,18,.35)");
    q.addColorStop(0.4, "rgba(4,9,18,0)");
    q.addColorStop(0.7, "rgba(4,9,18,.1)");
    q.addColorStop(1, "rgba(4,9,18,.72)");
    g.fillStyle = q;
    g.fillRect(0, 0, W, H);
    g.restore();
  }
  const near = e => {
    const b = el.getBoundingClientRect(),
      x = e.clientX - b.left,
      y = e.clientY - b.top;
    return days.find(d => x >= d.l && x < d.r && y >= d.t && y < d.b) || null;
  };
  const words = k =>
    dayLines(k).concat(
      yearBefore(k) !== null && yearBefore(k) !== undefined ? `Same date last year: ${yearBefore(k)}` : [],
    );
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
      y = b.top + (rows() ? d.y : 74);
    Tip.show(
      { getBoundingClientRect: () => ({ left: x, right: x, width: 0, height: 0, top: y - 10, bottom: y + 10 }) },
      words(k).join("\n"),
    );
  };
  const chosen = k => {
    ui.star = k;
    ui.month = +k.slice(5, 7);
    at = k;
    render();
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
    scene() {
      gen++;
      if (el && el.isConnected) paint();
    },
    backdrop,
    words,
    down(e) {
      kind = e.pointerType;
    },
    move(e) {
      if (e.pointerType === "touch") return;
      const d = near(e);
      if ((d && d.k) !== at) pick(d ? d.k : null, true);
      el.style.cursor = d ? "pointer" : "";
    },
    leave() {
      if (document.activeElement !== el || !at) pick(ui.star || null);
    },
    /* first click opens the month and shows the day, a second one goes there */
    click(e) {
      const d = near(e);
      if (!d) return;
      Tip.hide();
      if (ui.star === d.k && kind !== "touch") go("today", d.k);
      else {
        chosen(d.k);
        say(words(d.k).join(". "));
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
      chosen(to);
      say(words(to).join(". "));
    },
  };
})();
/* the picture to keep: the same horizon in the light of this hour */
function skyPicture(year) {
  const c = document.createElement("canvas"),
    W = (c.width = 3000),
    H = (c.height = 1800),
    g = c.getContext("2d"),
    y = yearNumbers(year),
    face = fontFace();
  g.fillStyle = "#07101f";
  g.fillRect(0, 0, W, H);
  LightYear.backdrop(g, W, H, 0.66);
  g.save();
  g.translate(120, 330);
  paintYear(g, W - 240, H - 330 - 70, year, {
    unit: 2.4,
    line: (0.66 * H - 330) / (H - 400),
    head: 10,
    foot: 8,
    face,
    picture: true,
  });
  g.restore();
  g.textBaseline = "alphabetic";
  g.fillStyle = "#f5f9fa";
  g.textAlign = "left";
  g.font = `300 132px ${face}`;
  g.fillText(`My ${year}`, 120, 220);
  g.textAlign = "right";
  g.font = `400 44px ${face}`;
  g.fillStyle = "rgba(236,244,247,.9)";
  g.fillText(
    y.lit ? `${plural(y.lit, "day")} logged, average score ${y.avg}` : "One light for every day",
    W - 120,
    212,
  );
  return c;
}
async function savePicture(year) {
  /* the sky starts as a rough sketch, which would look coarse on a large picture */
  if (Sky.state.busy) toast("Making the picture");
  for (let i = 0; i < 80 && Sky.state.busy; i++) await new Promise(done => setTimeout(done, 100));
  skyPicture(year).toBlob(b => {
    if (!b) {
      toast("The browser could not make the picture. Close some tabs and try again.");
      return;
    }
    download(`my-${year}.png`, b);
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
/* Something is planned in that year on purpose. A repeat without an end would plan every year there is, so it does not count. */
const yearPlanned = memo(
  y =>
    [...blockIndex().keys()].some(k => k.startsWith(`${y}-`)) ||
    Object.values(S().repeats).some(r => r.from <= `${y}-12-31` && (r.from >= `${y}-01-01` || r.until >= `${y}-01-01`)),
);
Pages.year = {
  enter() {
    ui.star = null;
    if (!ui.year) ui.year = D.parts(D.today())[0];
    ui.month = innerWidth > 820 && ui.year === +D.today().slice(0, 4) ? +D.today().slice(5, 7) : 0;
  },
  view() {
    const y = ui.year,
      n = yearNumbers(y),
      [now, month] = D.parts(D.today()),
      kept = yearsKept(),
      lo = Math.min(y, now, ...kept),
      hi = Math.max(y, now + (month === 12 || yearPlanned(now + 1) ? 1 : 0)),
      to = v => {
        ui.year = v;
        ui.star = null;
        ui.month = 0;
        handOn(".head .ib:not(:disabled)");
      },
      had = beforeKnown(y).some(m => m.some(v => v !== null)),
      at = ui.star;
    const line =
      y > now
        ? "The first light appears on January 1."
        : !n.lit
          ? y < now
            ? `Nothing was logged in ${y}.`
            : "Nothing logged yet. Tick something today and its light appears."
          : `${plural(n.lit, "day")} logged, average score ${n.avg}`;
    return [
      h(
        "div",
        { class: "head", key: "head" },
        h("h1", { class: "title", tabindex: -1 }, `Your ${y}`),
        h("span", { class: "aside num" }, line),
        h(
          "div",
          { class: "right" },
          lo < hi && [
            ib("left", `Your ${y - 1}`, () => to(y - 1), "solid", { disabled: y <= lo }),
            ib("right", `Your ${y + 1}`, () => to(y + 1), "solid", { disabled: y >= hi }),
          ],
          h("button", { class: "btn", onclick: () => savePicture(y) }, icon("image"), "Save as a picture"),
        ),
      ),
      h(
        "section",
        { class: "glass horizon", key: "sky", "aria-label": `Days of ${y}` },
        h("canvas", {
          opaque: true,
          tabindex: 0,
          role: "group",
          "aria-roledescription": "year chart",
          "aria-label": `${y}, one light for each day, taller for better days. Arrow keys move between days, Enter opens one.`,
          ref: el => LightYear.mount(el, y),
          upd: () => LightYear.update(y),
          onpointerdown: e => LightYear.down(e),
          onpointermove: e => LightYear.move(e),
          onpointerleave: () => LightYear.leave(),
          onclick: e => LightYear.click(e),
          onkeydown: e => LightYear.keys(e),
        }),
        h(
          "div",
          { class: "hz-f" },
          at
            ? h(
                "p",
                { class: "num hz-d" },
                LightYear.words(at).map((t, i) => h(i ? "span" : "b", { key: i }, t)),
              )
            : h(
                "p",
                { class: "hz-k" },
                h("span", "Taller and brighter is a better day."),
                had && h("span", ` In the water: ${y - 1}.`),
              ),
          h("span", { class: "sp" }),
          ui.month > 0 &&
            !phone() &&
            h(
              "button",
              {
                class: "btn quiet",
                onclick: () => {
                  ui.month = 0;
                  ui.star = null;
                  handOn(".horizon canvas");
                },
              },
              "Whole year",
            ),
          at && h("button", { class: "btn", onclick: () => go("today", at) }, "Open this day"),
        ),
      ),
      h(
        "div",
        { class: "y-grid", key: "more" },
        h(
          "section",
          { class: "card glass", "aria-label": "Average score by month" },
          h("div", { class: "card-h" }, h("h2", "Average score by month")),
          barChart(
            `Average day score by month, ${y}`,
            n.by.map((m, i) => ({
              label: D.MON[i].slice(0, 3),
              value: m ? m.avg : 0,
              text: m ? String(m.avg) : "",
              tip: m ? `${D.MON[i]}\nAverage score ${m.avg}, ${plural(m.n, "day")}` : D.MON[i] + "\nNothing logged",
              now: y === now && i + 1 === month,
            })),
            "Each month gets a bar once it has a day with a score.",
          ),
        ),
        patternCard(),
      ),
      yearMore(y),
    ];
  },
};
