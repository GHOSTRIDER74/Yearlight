/* ==================================================================
   SCENE: one landscape, painted in software and lit by the hour.
   1. land   : a height field with gullies, seen from the water; baked once per size
   2. light  : sky, clouds, sun or moon, shaded land, haze (floats, linear light)
   3. water  : the finished upper half, mirrored and disturbed
   4. aurora : curtains splatted ray by ray; the only part that ever moves
   The picture is repainted about once a minute and rests in between.
   ================================================================== */
const Scene = (() => {
  "use strict";
  const { sin, cos, exp, sqrt, floor, abs, min, max, PI, pow, hypot } = Math;
  const cl = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x),
    ss = (a, b, x) => {
      x = cl((x - a) / (b - a));
      return x * x * (3 - 2 * x);
    },
    mix = (a, b, t) => a + (b - a) * t;

  /* ---- noise ---- */
  const P = new Uint8Array(512),
    V = new Float32Array(256),
    V2 = new Float32Array(256);
  {
    let s = 20273;
    const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 256; i++) {
      P[i] = i;
      V[i] = r();
      V2[i] = r();
    }
    for (let i = 255; i > 0; i--) {
      const j = floor(r() * (i + 1)),
        t = P[i];
      P[i] = P[j];
      P[j] = t;
    }
    for (let i = 0; i < 256; i++) P[i + 256] = P[i];
  }
  let nx = 0,
    ny = 0; // slope of the last noise()
  function noise(x, y) {
    const xi = floor(x),
      yi = floor(y),
      fx = x - xi,
      fy = y - yi,
      X = xi & 255,
      Y = yi & 255,
      u = fx * fx * fx * (fx * (fx * 6 - 15) + 10),
      v = fy * fy * fy * (fy * (fy * 6 - 15) + 10),
      du = 30 * fx * fx * (fx * (fx - 2) + 1),
      dv = 30 * fy * fy * (fy * (fy - 2) + 1),
      A = P[X] + Y,
      B = P[X + 1] + Y,
      a = V[P[A]],
      b = V[P[B]],
      c = V[P[A + 1]],
      d = V[P[B + 1]],
      k1 = b - a,
      k2 = c - a,
      k3 = a - b - c + d;
    nx = du * (k1 + k3 * v);
    ny = dv * (k2 + k3 * u);
    return a + k1 * u + k2 * v + k3 * u * v;
  }
  const fbm = (x, y, n) => {
    let s = 0,
      a = 0.5;
    for (let i = 0; i < n; i++) {
      s += a * noise(x, y);
      const t = 1.6 * x + 1.2 * y + 7.1;
      y = -1.2 * x + 1.6 * y + 3.7;
      x = t;
      a *= 0.5;
    }
    return s;
  };

  /* ---- the land: where the mountains stand (x, z, wide, deep, tall) ---- */
  const MASS = [
    [5.0, 11.2, 2.7, 2.5, 3.0],
    [8.6, 13.5, 3.2, 3.0, 3.3],
    [3.1, 14.6, 1.7, 2.4, 1.75],
    [-6.6, 13.6, 3.2, 2.9, 2.35],
    [-11.5, 14.5, 3.6, 3.2, 3.3],
    [-3.0, 17.5, 2.4, 2.6, 1.75],
    [-6.5, 25, 5.5, 4, 3.4],
    [6.5, 26, 5, 4, 3.3],
    [-0.6, 31, 5, 5, 3.0],
    [14, 30, 8, 5, 4.4],
    [-17, 29, 7, 5, 4.6],
    [0.2, 40, 26, 5, 3.6],
  ];
  function envelope(x, z) {
    let e = 0,
      m = 0;
    for (const q of MASS) {
      const a = (x - q[0]) / q[2],
        b = (z - q[1]) / q[3],
        d = a * a + b * b;
      if (d < 7) {
        const v = q[4] * exp(-d * 0.85);
        m = max(m, v);
        e += v;
      }
    }
    return m * 0.72 + e * 0.28;
  }
  function base(x, z) {
    const env = envelope(x, z),
      big = 1 / (1 + max(0, z - 14) * 0.042); // far ranges are drawn with larger peaks
    x *= big;
    z *= big;
    const wx = x + 0.9 * (noise(x * 0.42 + 9, z * 0.42) - 0.5),
      wz = z + 0.9 * (noise(x * 0.42, z * 0.42 + 31) - 0.5);
    let f = 0.36,
      a = 0.66,
      s = 0,
      w = 1,
      px = wx,
      pz = wz;
    for (let i = 0; i < 4; i++) {
      let n = 1 - abs(2 * noise(px * f + 17 * i, pz * f - 11 * i) - 1);
      n *= n * w;
      s += a * n;
      w = cl(n * 1.7, 0, 1);
      a *= 0.43;
      const t = 0.8 * px + 0.6 * pz;
      pz = -0.6 * px + 0.8 * pz;
      px = t;
      f *= 2.03;
    }
    return env * (0.3 + 1.02 * s) - 0.17 - 0.1 * noise(x * 0.8, z * 0.8);
  }
  /* water cuts: waves that run down the slope, finer and finer (after Clay John's eroded terrain) */
  function gullies(x, z, gx, gz, amp) {
    let H = 0,
      hx = 0,
      hz = 0,
      a = amp,
      f = 1.15;
    for (let o = 0; o < 3; o++) {
      const px = x * f,
        pz = z * f,
        ix = floor(px),
        iz = floor(pz),
        fx = px - ix,
        fz = pz - iz,
        dx = gz + hz * 0.55,
        dz = -(gx + hx * 0.55);
      let va = 0,
        vx = 0,
        vz = 0,
        wt = 0;
      for (let i = -1; i <= 1; i++)
        for (let j = -1; j <= 1; j++) {
          const q = P[P[(ix + i) & 255] + ((iz + j) & 255)],
            qx = fx - i - V[q] * 0.8 - 0.1,
            qz = fz - j - V2[q] * 0.8 - 0.1,
            w = exp(-(qx * qx + qz * qz) * 2.2),
            m = (qx * dx + qz * dz) * 6.283,
            c = cos(m),
            s = sin(m);
          va += c * w;
          vx -= s * dx * w;
          vz -= s * dz * w;
          wt += w;
        }
      H += (a * va) / wt;
      hx += (a * f * 6 * vx) / wt;
      hz += (a * f * 6 * vz) / wt;
      a *= 0.46;
      f *= 2.05;
    }
    return H;
  }

  const Z0 = 7.2,
    Z1 = 46,
    CAM = 0.1;
  let W = 0,
    H = 0,
    hor = 0,
    F = 0,
    cx = 0,
    tall = 1,
    rows = 0,
    G = null;

  /* the heights for cast shadows are the same at every size, so they are worked out once */
  const MW = 260,
    MD = 260,
    maps = new Map();

  /* baking, in slices: yields between columns so a page never waits for it.
     With o.quick the land is measured half as finely, for the small first picture. */
  function* bake(w, h, o = {}) {
    W = w;
    H = h;
    hor = Math.round(h * (o.horizon || (w < h ? 0.44 : 0.5)));
    F = w < h ? h * 0.66 : max(w * 0.66, h * 0.98);
    cx = w * (w < h ? 0.42 : 0.5);
    tall = w < h ? 1.28 : 1;
    rows = min(h, hor + Math.ceil((F * CAM) / Z0) + 3);
    const CC = min(o.quick ? 160 : w, 480) | 0,
      CS = o.quick ? 165 : 330,
      coarse = new Float32Array((CC + 3) * (CS + 1)),
      cb = new Float32Array((CC + 3) * (CS + 1));
    const kz = Math.log(Z1 / Z0) / CS;
    for (let c = 0; c < CC + 3; c++) {
      const ax = (((c - 1) * w) / CC - cx) / F;
      for (let s = 0; s <= CS; s++) {
        const z = Z0 * exp(kz * s),
          x = ax * z,
          b = base(x, z);
        let v = b;
        if (b > -0.12) {
          const e = 0.03,
            gx = (base(x + e, z) - b) / e,
            gz = (base(x, z + e) - b) / e,
            g = sqrt(gx * gx + gz * gz) + 1e-4,
            k = min(1.15, g) / g;
          v = b + gullies(x, z, gx * k * 0.95, gz * k * 0.95, 0.085 * ss(-0.05, 0.5, b) * (0.45 + min(1, g) * 0.75));
        }
        coarse[c * (CS + 1) + s] = v;
        cb[c * (CS + 1) + s] = b;
      }
      if (!(c & 7)) yield 0;
    }
    /* full size: the coarse land plus rock-sized roughness */
    const S = o.steps || (o.quick ? 400 : h > 700 ? 860 : 700),
      fz = Math.log(Z1 / Z0) / S,
      N = w * rows;
    const g = {
      z: new Float32Array(N),
      nx: new Float32Array(N),
      ny: new Float32Array(N),
      nz: new Float32Array(N),
      y: new Float32Array(N),
      t: new Float32Array(N),
      oc: new Float32Array(N),
      cov: new Float32Array(N),
      sh: new Int16Array(w),
      top: new Int16Array(w),
    };
    let A = new Float32Array(S + 1),
      B = new Float32Array(S + 1),
      C = new Float32Array(S + 1),
      OA = new Float32Array(S + 1);
    const zs = new Float32Array(S + 1);
    for (let s = 0; s <= S; s++) zs[s] = Z0 * exp(fz * s);
    const at = (arr, c, s) => {
      // smooth across columns, linear in depth is enough at this pitch
      const ci = floor(c),
        t = c - ci,
        si = min(CS - 1, floor(s)),
        u = s - si,
        n = CS + 1,
        i = min(CC + 1, ci) * n + si;
      const a = arr[i] + (arr[i + 1] - arr[i]) * u,
        b = arr[i + n] + (arr[i + n + 1] - arr[i + n]) * u;
      return a + (b - a) * t;
    };
    const column = (c, out, occ) => {
      const cc = (c * CC) / w + 1,
        ax = (c - cx) / F;
      for (let s = 0; s <= S; s++) {
        const z = zs[s],
          x = ax * z,
          sc = (s * CS) / S,
          v = at(coarse, cc, sc);
        let r = 0;
        if (v > -0.1) {
          let q = noise(x * 9.1 + 3, z * 9.1),
            w1 = 1 - abs(2 * q - 1),
            l = noise(x * 19 + 40, z * 19 + 8),
            f3 = noise(x * 41, z * 41 + 77),
            f4 = z < 17 ? noise(x * 83 + 9, z * 83) : 0.5;
          r = (w1 * 0.026 + (l - 0.5) * 0.024 + (f3 - 0.5) * 0.012 + (f4 - 0.5) * 0.007) * ss(0, 0.45, v);
        }
        out[s] = v * tall + r;
        if (occ) occ[s] = v - at(cb, cc, sc);
      }
    };
    column(-1, A);
    column(0, B, OA);
    for (let c = 0; c < w; c++) {
      const OB = OA;
      OA = new Float32Array(S + 1);
      column(c + 1, C, OA);
      let ytop = rows,
        pY = 1e9,
        first = rows,
        wasUp = false;
      for (let s = 1; s < S; s++) {
        const z = zs[s],
          hgt = B[s];
        if (hgt <= 0) {
          pY = hor + (F * CAM) / z;
          wasUp = false;
          continue;
        }
        const Y = hor - (F * (hgt - CAM)) / z;
        if (Y < ytop) {
          const y0 = max(0, Math.ceil(Y - 0.5)),
            y1 = min(rows - 1, Math.ceil(ytop - 0.5) - 1);
          if (first === rows) first = min(rows - 1, Math.round(hor + (F * CAM) / z));
          const px = z / F,
            gx = (C[s] - A[s]) / (2 * px),
            gz = (B[s + 1] - B[s - 1]) / (zs[s + 1] - zs[s - 1]),
            ox = (c - cx) / F,
            sx = gx,
            sz = gz - 0; // columns fan out: x changes with z along a column
          const zx = sx,
            zz = sz - sx * ox,
            l = 1 / sqrt(zx * zx + zz * zz + 1);
          for (let y = y0; y <= y1; y++) {
            const i = y * w + c;
            g.z[i] = z;
            g.nx[i] = -zx * l;
            g.ny[i] = l;
            g.nz[i] = -zz * l;
            g.y[i] = hgt;
            g.oc[i] = OB[s];
          }
          const r = y0 - 1;
          if (r >= 0) g.cov[r * w + c] = cl(y0 - Y + 0.0);
          ytop = Y;
          wasUp = true;
        } else if (wasUp) wasUp = false;
        pY = Y;
      }
      g.sh[c] = first === rows ? hor + 3 : first;
      g.top[c] = max(0, floor(ytop));
      const t = A;
      A = B;
      B = C;
      C = t;
      if (!(c & 15)) yield 0;
    }
    /* what a slope is made of never changes with the hour: grain, and how open it lies */
    for (let y = 0; y < rows; y++) {
      for (let c = 0; c < w; c++) {
        const i = y * w + c,
          z = g.z[i];
        if (z) {
          const x = ((c - cx) / F) * z;
          g.t[i] = fbm(x * 5 + 3, g.y[i] * 9 + z * 1.4, 3) * 1.14;
        }
      }
      if (!(y & 31)) yield 0;
    }
    /* smooth the shoreline: the mirror needs one calm line */
    const sh = new Float32Array(w);
    const R = Math.round(w / 26);
    let q = 0;
    for (let j = -R; j <= R; j++) q += g.sh[max(0, j)];
    for (let c = 0; c < w; c++) {
      sh[c] = q / (2 * R + 1);
      q += g.sh[min(w - 1, c + R + 1)] - g.sh[max(0, c - R)];
    }
    g.shore = sh;
    g.stars = null;
    /* a small map of the heights, for cast shadows */
    if (!maps.has(tall)) {
      const map = new Float32Array(MW * MD);
      for (let j = 0; j < MD; j++) {
        const z = 6 + (j * 41) / MD;
        for (let i = 0; i < MW; i++) map[j * MW + i] = max(0, base(-30 + (i * 60) / MW, z)) * tall;
        if (!(j & 7)) yield 0;
      }
      maps.set(tall, map);
    }
    g.map = maps.get(tall);
    g.mw = MW;
    g.md = MD;
    G = g;
    return g;
  }

  /* ---- the hours ---- */
  const L = v => (v <= 0.04045 ? v / 12.92 : pow((v + 0.055) / 1.055, 2.4)),
    hex = (s, k = 1) => [1, 3, 5].map(i => L(parseInt(s.slice(i, i + 2), 16) / 255) * k);
  /* top, middle, horizon away from the sun, horizon under the sun, glow, light on the land, light from the sky, haze, clouds lit, clouds dark */
  const key = (top, mid, far, near, glow, gk, sun, sk, amb, ak, hz, cl1, cl2, alt, star, au) => ({
    top: hex(top),
    mid: hex(mid),
    far: hex(far),
    near: hex(near),
    glow: hex(glow, gk),
    sun: hex(sun, sk),
    amb: hex(amb, ak),
    hz,
    lit: hex(cl1),
    dark: hex(cl2),
    alt,
    star,
    au,
  });
  const K = {
    night: key(
      "#050a17",
      "#0a1930",
      "#12304a",
      "#14354a",
      "#1a4a5a",
      0.0,
      "#a9c8ff",
      0.42,
      "#2c4a7c",
      0.26,
      0.026,
      "#1b3148",
      "#0a1524",
      -20,
      1,
      1,
    ),
    predawn: key(
      "#081429",
      "#11315a",
      "#23507c",
      "#56749a",
      "#c77f7a",
      0.12,
      "#7fa4d8",
      0.2,
      "#4b74ad",
      0.42,
      0.045,
      "#56698f",
      "#132641",
      -8,
      0.55,
      0.75,
    ),
    dawn: key(
      "#0a1c3c",
      "#234877",
      "#6d7095",
      "#e79a86",
      "#ff9a7a",
      0.42,
      "#ff9d8c",
      0.75,
      "#6a86bb",
      0.5,
      0.06,
      "#e08d8c",
      "#33446a",
      0.6,
      0.12,
      0.4,
    ),
    gold: key(
      "#0c2647",
      "#275a82",
      "#7b8ca0",
      "#ffbb84",
      "#ffb272",
      0.72,
      "#ffbf86",
      2.3,
      "#6f93c4",
      0.55,
      0.058,
      "#ffc79a",
      "#46597a",
      5,
      0,
      0.18,
    ),
    day: key(
      "#0f2f58",
      "#245a89",
      "#5c90b2",
      "#7ba6c0",
      "#cfe6f2",
      0.1,
      "#fff0dc",
      1.75,
      "#6fa0d2",
      0.5,
      0.034,
      "#a9c4d6",
      "#466a89",
      46,
      0,
      0.05,
    ),
    late: key(
      "#102c4e",
      "#28587c",
      "#6c8ea2",
      "#c8ad8e",
      "#ffd9a0",
      0.35,
      "#ffdcae",
      2.2,
      "#6d97c6",
      0.5,
      0.04,
      "#e2c8ae",
      "#48637f",
      20,
      0,
      0.1,
    ),
    golden: key(
      "#092240",
      "#24506e",
      "#7d8a8e",
      "#ffb066",
      "#ff9c44",
      0.8,
      "#ffae66",
      2.6,
      "#5f86b8",
      0.48,
      0.055,
      "#ffb27c",
      "#3c4c68",
      6.5,
      0,
      0.42,
    ),
    amber: key(
      "#0a1a33",
      "#20405e",
      "#75686f",
      "#ff8c4c",
      "#ff7c3a",
      0.8,
      "#ff8a50",
      1.9,
      "#5473a6",
      0.46,
      0.06,
      "#ff8f62",
      "#323a56",
      1.6,
      0.06,
      0.55,
    ),
    after: key(
      "#081329",
      "#182f52",
      "#4a4a70",
      "#d8705c",
      "#ff6a48",
      0.32,
      "#e07a78",
      0.42,
      "#4a68a0",
      0.46,
      0.055,
      "#c3626a",
      "#222c49",
      -3.5,
      0.35,
      0.75,
    ),
    blue: key(
      "#060d1e",
      "#0e2342",
      "#1f4167",
      "#4c5c80",
      "#9a6472",
      0.1,
      "#87a9dd",
      0.18,
      "#3f659c",
      0.4,
      0.04,
      "#3f4f74",
      "#101d33",
      -9,
      0.8,
      0.95,
    ),
  };
  const winter = doy => 0.5 + 0.5 * cos(((doy + 10) / 365.25) * 2 * PI); // 1 on 21 December, 0 on 21 June
  const sunrise = w => mix(5.8, 6.65, w),
    sunset = w => mix(18.95, 17.95, w);
  function hourKeys(w) {
    const r = sunrise(w),
      s = sunset(w);
    return [
      [r - 1.75, "night"],
      [r - 0.5, "predawn"],
      [r + 0.05, "dawn"],
      [r + 0.75, "gold"],
      [r + 3, "day"],
      [s - 3.6, "day"],
      [s - 2.2, "late"],
      [s - 1.15, "golden"],
      [s - 0.35, "amber"],
      [s + 0.4, "after"],
      [s + 1.15, "blue"],
      [s + 2.2, "night"],
    ];
  }
  const blend = (a, b, t) => {
    const o = {};
    for (const k in a) o[k] = typeof a[k] === "number" ? mix(a[k], b[k], t) : a[k].map((v, i) => mix(v, b[k][i], t));
    return o;
  };
  function lightAt(hour, doy) {
    const w = winter(doy),
      ks = hourKeys(w);
    hour = ((hour % 24) + 24) % 24;
    let q = null;
    if (hour <= ks[0][0] || hour >= ks[ks.length - 1][0]) q = blend(K.night, K.night, 0);
    else
      for (let i = 0; i < ks.length - 1; i++)
        if (hour >= ks[i][0] && hour <= ks[i + 1][0]) {
          const t = (hour - ks[i][0]) / (ks[i + 1][0] - ks[i][0]);
          q = blend(K[ks[i][1]], K[ks[i + 1][1]], t * t * (3 - 2 * t));
          break;
        }
    q.w = w;
    q.doy = doy;
    q.am = hour < (sunrise(w) + sunset(w)) / 2 && hour > 3;
    /* winter light is cooler and rosier, summer light warmer */
    const cool = (w - 0.5) * 0.16;
    for (const k of ["near", "glow", "sun", "lit"]) {
      q[k][0] *= 1 - cool * 0.35;
      q[k][1] *= 1 - cool * 0.5;
      q[k][2] *= 1 + cool * 2.2;
    }
    for (const k of ["top", "mid", "far"]) {
      q[k][0] *= 1 - cool * 0.6;
      q[k][2] *= 1 + cool * 0.5;
    }
    q.hour = hour;
    return q;
  }

  /* linear light to screen, with a soft shoulder */
  const LUT = new Float32Array(4097);
  for (let i = 0; i <= 4096; i++) {
    let v = (i / 4096) * 4;
    v = v < 0.42 ? v : 0.42 + 0.58 * (1 - exp(-(v - 0.42) / 0.58));
    LUT[i] = 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * pow(v, 1 / 2.4) - 0.055);
  }
  const tone = v => LUT[v <= 0 ? 0 : v >= 4 ? 4096 : (v * 1024) | 0];
  const DN = new Float32Array(4096);
  for (let i = 0; i < 4096; i++) DN[i] = Math.random() + Math.random() - 1;

  /* ---- one picture: base (sky, land, water) without the aurora, and the land as a mask ---- */
  let buf = null,
    bW = 0;
  function* paint(q, put, level = 0) {
    const g = G,
      w = W,
      h = H;
    if (!buf || buf.length !== w * h * 3) buf = new Float32Array(w * h * 3);
    const B = buf,
      r0 = rows;
    /* where the sun stands: rises in the left gap, sets in the right one */
    const m = w < h,
      am = q.am,
      sunX = am ? w * (m ? 0.3 : 0.45) : w * (m ? 0.63 : 0.615),
      sAlt = q.alt,
      sunY = hor - F * Math.tan((min(sAlt, 60) * PI) / 180) * 0.92 - 4,
      sunup = ss(-1.5, 1.5, sAlt),
      disc = sAlt > -1 && sAlt < 16,
      SUN = [4, 1.25, 0.5]; /* a low sun is golden. White looks like a moon behind the veil of the other pages */
    const night = ss(-4, -14, sAlt),
      moonX = w * (m ? 0.74 : 0.655),
      moonY = h * (m ? 0.3 : 0.235),
      age = (((q.moon === undefined ? 0.4 : q.moon) % 1) + 1) % 1,
      full = 0.5 - 0.5 * cos(age * 2 * PI);
    /* sky */
    const cw = 0.5 + 0.2 * noise(q.doy * 0.37, 5),
      drift = q.hour * 0.12 + q.doy * 1.7;
    const CX = Math.ceil(w / 2) + 2,
      line = [new Float32Array(CX), new Float32Array(CX)];
    const clouds = (y, out) => {
      const el = max(0.006, (hor - y) / F),
        d = 0.34 / (el + 0.045);
      for (let i = 0; i < CX; i++) {
        const az = (i * 2 - cx) / F,
          x = az * d * 1.0 + drift,
          z = d;
        const wv = noise(x * 0.8, z * 0.8 + 5);
        let n = fbm(x * 0.72 + wv * 0.9, z * 1.9 + wv * 1.1 + drift * 0.2, 6),
          st = fbm(x * 1.7 + 30, z * 7.5 + wv * 2, 4);
        out[i] =
          cl((n * 0.72 + st * 0.3 - (0.635 - cw * 0.17)) * 4.6) * ss(0.012, 0.07, el) * mix(1, 0.55, ss(0.25, 0.5, el));
      }
    };
    const T = q.top,
      M = q.mid,
      FA = q.far,
      NE = q.near,
      GL = q.glow,
      LI = q.lit,
      DK = q.dark;
    const skyAt = (X, y, out) => {
      const e = cl((hor - y) / hor),
        dx = (X - sunX) / w,
        side = exp(-dx * dx * (m ? 2.2 : 5.5)),
        low = exp(-e * 5.4),
        mi = exp(-e * e * 6);
      for (let k = 0; k < 3; k++) {
        const ho = mix(FA[k], NE[k], side);
        let v = mix(T[k], M[k], mi);
        v = mix(v, ho, low * mix(0.8, 1, side));
        out[k] = v;
      }
    };
    const col = [0, 0, 0],
      hz0 = new Float32Array(w * 3),
      yH = hor - 6;
    for (let c = 0; c < w; c++) {
      skyAt(c, yH - h * 0.03, col);
      const dx = (c - sunX) / F,
        gl = exp(-dx * dx * 9) * 0.42 * sunup + exp(-dx * dx * 60) * 0.35 * sunup;
      for (let k = 0; k < 3; k++) hz0[c * 3 + k] = col[k] + GL[k] * gl;
    }
    for (let y = 0; y < r0; y++) {
      const oy = y & 1;
      if (!oy) {
        clouds(y, line[0]);
      }
      if (!oy) clouds(min(y + 2, hor - 1), line[1]);
      const CL0 = line[0],
        CL1 = line[1],
        ty = oy * 0.5,
        e = cl((hor - y) / hor),
        low = exp(-e * 5.4),
        mi = exp(-e * e * 6);
      for (let c = 0; c < w; c++) {
        if (c > 0 && g.z[y * w + c] && !g.cov[y * w + c]) continue;
        const i = (y * w + c) * 3,
          dx = (c - sunX) / w,
          side = exp(-dx * dx * (m ? 2.2 : 5.5));
        const ax = (c - sunX) / F,
          ay = (y - sunY) / F,
          d2 = ax * ax + ay * ay * 1.25,
          gl = exp(-d2 * 13) * 0.17 + exp(-sqrt(d2) * 10) * 0.74;
        const ci = c >> 1,
          ct = (c & 1) * 0.5;
        let k0 = CL0[ci] + (CL0[ci + 1] - CL0[ci]) * ct;
        const k1 = CL1[ci] + (CL1[ci + 1] - CL1[ci]) * ct;
        k0 += (k1 - k0) * ty;
        const thin = k0 * (1 - k0 * 0.45),
          lit =
            cl(0.05 + 0.9 * exp(-d2 * 7) * mix(0.55, 1, sunup) + 0.22 * side + (1 - k0) * 0.22) *
            mix(0.42, 1, exp(-e * 1.5));
        let dsk = 0,
          round = 0;
        if (disc) {
          const dd = sqrt(ax * ax + ay * ay) * F,
            R = min(h * 0.0165, F * 0.0157);
          const seen = sunup * (1 - k0 * 0.7);
          round = ss(R + 1.2, R - 0.6, dd) * seen;
          dsk = exp(-dd / (R * 1.9)) * 0.9 * seen;
        }
        for (let k = 0; k < 3; k++) {
          const ho = mix(FA[k], NE[k], side);
          let v = mix(T[k], M[k], mi);
          v = mix(v, ho, low * mix(0.8, 1, side));
          v += GL[k] * gl;
          const cv = mix(DK[k], LI[k], lit) + GL[k] * gl * 0.5;
          v = mix(v, cv, thin * 0.78);
          B[i + k] = mix(v + GL[k] * dsk + dsk * 0.12 * (k === 2 ? 0.7 : 1), SUN[k], round);
        }
      }
      if (!(y & 31)) yield 0;
    }
    /* stars, the pale river of them, and the moon */
    if (q.star > 0.02) {
      if (!g.stars) {
        g.stars = [];
        let s = 77;
        const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
        const n = Math.round((w * hor) / 560);
        for (let i = 0; i < n; i++) {
          const b = pow(r(), 13);
          let x = r() * w,
            y = r() * hor;
          if (r() < 0.42) {
            const t = r(),
              o = (r() + r() + r() - 1.5) * 0.17;
            x = w * (0.98 - 0.62 * t + o);
            y = hor * (0.02 + t * 0.95 + o * 0.5);
          }
          g.stars.push([x, y, b, r()]);
        }
      }
      for (let y = 0; y < hor; y++)
        for (let c = 0; c < w; c++) {
          const iz = y * w + c;
          if (g.z[iz]) continue;
          const u = c / w,
            v = y / hor,
            ac = (u - 0.98 + 0.65 * v) * 0.82;
          if (abs(ac) > 0.26) continue;
          const b = exp(-ac * ac * 70);
          if (b < 0.02) continue;
          const n = c & 1 || y & 1 ? 0 : 0;
          const f = b * q.star * 0.055 * ss(1, 0.55, v);
          const i = iz * 3,
            k = fbm(u * 9, v * 6, 3) * 1.5 * f + n;
          B[i] += k * 0.62;
          B[i + 1] += k * 0.72;
          B[i + 2] += k * 1.12;
        }
      yield 0;
      for (const [x, y, b, t] of g.stars) {
        const c = x | 0,
          r = y | 0,
          i = r * w + c;
        if (c < 1 || r < 1 || c > w - 2 || g.z[i] || g.z[i + w]) continue;
        const I = q.star * (0.07 + b * 1.6) * ss(1.02, 0.7, y / hor),
          warm = t > 0.75 ? 0.75 : t < 0.35 ? 1.25 : 1;
        const pl = (j, f) => {
          B[j * 3] += I * f * (2 - warm) * 0.95;
          B[j * 3 + 1] += I * f * 0.97;
          B[j * 3 + 2] += I * f * warm;
        };
        pl(i, 1);
        if (b > 0.1) {
          const e = 0.08 + b * 0.24;
          pl(i - 1, e);
          pl(i + 1, e);
          pl(i - w, e);
          pl(i + w, e);
        }
      }
    }
    if (night > 0.05 && full > 0.03) {
      const R = min(h * 0.017, F * 0.0162),
        R2 = h * 0.22,
        ph = cos(age * 2 * PI),
        sg = age < 0.5 ? 1 : -1;
      for (let y = max(0, floor(moonY - R2)); y < min(hor, moonY + R2); y++)
        for (let c = max(0, floor(moonX - R2)); c < min(w, moonX + R2); c++) {
          const i = y * w + c;
          if (g.z[i]) continue;
          const dx = (c - moonX) / R,
            dy = (y - moonY) / R,
            d = sqrt(dx * dx + dy * dy);
          let v = (0.09 * exp(-(d - 1) * 0.55) + 0.022 * exp(-d * 0.16) * ss(12.5, 7, d)) * full * night,
            on = ss(1.05, 0.93, d);
          if (on > 0) {
            const tx = sqrt(max(0, 1 - dy * dy)) * ph,
              lm = ss(tx - 0.09, tx + 0.13, dx * sg),
              mr = 0.72 + 0.5 * noise(dx * 2.2 + 8, dy * 2.2) - 0.2 * noise(dx * 6, dy * 6);
            v = mix(v, (0.02 + lm * 0.95 * mr) * night, on);
          }
          v *= night;
          B[i * 3] += v * 0.96;
          B[i * 3 + 1] += v * 0.98;
          B[i * 3 + 2] += v * 1.03;
        }
    }
    yield 0;
    let gR = 0,
      gG = 0,
      gB = 0;
    if (level > 0 && q.au > 0.01) {
      const A = aurora(level, q.t || q.hour * 40, q.au),
        a = A.a,
        sx = A.w / w;
      let n = 0;
      for (let i = 0; i < a.length; i += 60) {
        gR += a[i];
        gG += a[i + 1];
        gB += a[i + 2];
        n++;
      }
      gR /= n;
      gG /= n;
      gB /= n;
      yield 0;
      for (let y = 0; y < hor; y++) {
        const v = max(0, min(A.h - 1.001, y * sx)),
          b = v | 0,
          ty = v - b,
          fade = ss(1, 0.86, y / hor);
        for (let c = 0; c < w; c++) {
          const i = y * w + c;
          if (g.z[i] && !g.cov[i]) continue;
          const u = min(A.w - 1.001, c * sx),
            d = u | 0,
            tx = u - d,
            p = (b * A.w + d) * 3,
            r = p + A.w * 3,
            o = i * 3;
          for (let k = 0; k < 3; k++) {
            const s =
              (a[p + k] * (1 - tx) + a[p + 3 + k] * tx) * (1 - ty) + (a[r + k] * (1 - tx) + a[r + 3 + k] * tx) * ty;
            B[o + k] += s * fade;
          }
        }
        if (!(y & 31)) yield 0;
      }
    }
    /* land */
    const S = q.sun,
      Am = [q.amb[0] + gR * 0.8, q.amb[1] + gG * 0.8, q.amb[2] + gB * 0.8],
      ws = q.w,
      snowLine = mix(0.95, 0.12, ws),
      dust = ws * 0.8;
    const mo = 1 - sunup; // after sunset the moon, high on the right, takes over
    const SX = ((sunX - cx) / F) * 13,
      SY = sunup > 0.5 ? max(0.9, 13 * Math.tan((min(sAlt, 62) * PI) / 180) * 1.0 + 0.6) : 6,
      SZ = sAlt > 25 ? 5 : mix(12.2, 8, ss(8, 25, sAlt)),
      MX = 3,
      MY = 11,
      MZ = 5;
    const lx0 = mix(SX, MX, mo),
      ly0 = mix(SY, MY, mo),
      lz0 = mix(SZ, MZ, mo),
      mapAt = (x, z) => {
        const i = ((x + 30) * g.mw) / 60,
          j = ((z - 6) * g.md) / 41;
        if (i < 0 || j < 0 || i >= g.mw - 1 || j >= g.md - 1) return 0;
        const a = i | 0,
          b = j | 0,
          t = i - a,
          u = j - b,
          o = b * g.mw + a,
          M = g.map;
        return (M[o] * (1 - t) + M[o + 1] * t) * (1 - u) + (M[o + g.mw] * (1 - t) + M[o + g.mw + 1] * t) * u;
      };
    const SH = 3,
      sw = Math.ceil(w / SH) + 1;
    let sA = new Float32Array(sw),
      sB = new Float32Array(sw);
    const shadow = (yy, out) => {
      for (let i = 0; i < sw; i++) {
        const c = min(w - 1, i * SH),
          y = min(r0 - 1, yy),
          j = y * w + c,
          z = g.z[j];
        if (!z) {
          out[i] = 1;
          continue;
        }
        const x = ((c - cx) / F) * z,
          hy = g.y[j];
        let dx = lx0 - x,
          dy = ly0 - hy,
          dz = lz0 - z;
        const l = 1 / sqrt(dx * dx + dy * dy + dz * dz);
        dx *= l;
        dy *= l;
        dz *= l;
        let s = 1,
          t = 0.12;
        for (let n = 0; n < 22 && s > 0; n++) {
          const a = hy + 0.05 + dy * t - mapAt(x + dx * t, z + dz * t);
          s = min(s, 0.5 + (a * 5) / (0.25 + t * 0.35));
          if (hy + dy * t > 4.6 * tall) break;
          t *= 1.24;
        }
        out[i] = cl(s);
      }
    };
    /* what grows below the snow, by season */
    const doy = q.doy,
      au = ss(255, 290, doy) * ss(345, 315, doy),
      sp = ss(85, 120, doy) * ss(185, 150, doy),
      wood = [
        mix(mix(0.02, 0.024, sp), 0.062, au),
        mix(mix(0.036, 0.054, sp), 0.036, au),
        mix(mix(0.026, 0.022, sp), 0.018, au),
      ];
    const grade = 1;
    for (let y = 0; y < r0; y++) {
      if (y % SH === 0 || y === 0) {
        shadow(y, sA);
        shadow(y + SH, sB);
      }
      const ty = (y % SH) / SH;
      for (let c = 0; c < w; c++) {
        const i = y * w + c,
          z = g.z[i];
        if (!z) continue;
        const x = ((c - cx) / F) * z,
          hy = g.y[i],
          n1 = g.nx[i],
          n2 = g.ny[i],
          n3 = g.nz[i],
          t = g.t[i],
          oc = g.oc[i];
        let dx = lx0 - x,
          dy = ly0 - hy,
          dz = lz0 - z;
        const l = 1 / sqrt(dx * dx + dy * dy + dz * dz);
        const si = (c / SH) | 0,
          st = c / SH - si,
          s0 = sA[si] + (sA[si + 1] - sA[si]) * st,
          s1 = sB[si] + (sB[si + 1] - sB[si]) * st,
          sh = s0 + (s1 - s0) * ty;
        const di = max(0, (n1 * dx + n2 * dy + n3 * dz) * l) * sh;
        /* snow lies where it is flat enough and high enough, and collects in the gullies */
        const hh = hy / tall,
          sn =
            ss(-0.16, 0.2, hh - snowLine + (t - 0.5) * 0.9 - oc * 2.4 + n2 * 0.5 - 0.3) *
            ss(0.4, 0.66, n2 + (t - 0.5) * 0.42 + (hh > 1.6 ? 0.05 : 0)),
          fo = (1 - ss(0.32, 0.78, hh + (t - 0.5) * 0.7)) * ss(0.42, 0.62, n2 + 0.1),
          ro = 0.042 + 0.105 * t * t + 0.02 * (n2 - 0.5),
          sno = max(sn, fo > 0 ? dust * 0.22 * t * fo : 0);
        let a0 = mix(ro * 1.06, wood[0] * (0.5 + t), fo),
          a1 = mix(ro * 1.0, wood[1] * (0.5 + t), fo),
          a2 = mix(ro * 0.98, wood[2] * (0.5 + t), fo);
        a0 = mix(a0, 0.74, sno);
        a1 = mix(a1, 0.78, sno);
        a2 = mix(a2, 0.84, sno);
        const ao = cl(0.62 + oc * 3.2) * (0.42 + 0.58 * n2) * ss(-0.12, 0.5, hh + 0.12),
          k3 = c * 3;
        const fg = 1 - exp(-(z - 6.2) * q.hz * (0.34 + 1.35 * exp(-hh * 1.5))),
          mist = exp(-hh * 13) * 0.3 * (0.5 + 0.9 * noise(x * 0.7 + drift, z * 0.4));
        const f = 1 - (1 - fg) * (1 - mist),
          wrap = sh * 0.1 * sunup;
        const o = i * 3;
        B[o] = mix(a0 * (S[0] * (di + wrap) + Am[0] * ao + hz0[k3] * 0.1), hz0[k3], f);
        B[o + 1] = mix(a1 * (S[1] * (di + wrap) + Am[1] * ao + hz0[k3 + 1] * 0.1), hz0[k3 + 1], f);
        B[o + 2] = mix(a2 * (S[2] * (di + wrap) + Am[2] * ao + hz0[k3 + 2] * 0.1), hz0[k3 + 2], f);
      }
      if (!(y & 15)) yield 0;
    }
    /* soft edges where a ridge stands before the sky or another ridge */
    for (let y = 0; y < r0 - 1; y++)
      for (let c = 0; c < w; c++) {
        const i = y * w + c,
          a = g.cov[i];
        if (a > 0) {
          const o = i * 3,
            u = o + w * 3;
          B[o] += (B[u] - B[o]) * a;
          B[o + 1] += (B[u + 1] - B[o + 1]) * a;
          B[o + 2] += (B[u + 2] - B[o + 2]) * a;
        }
      }
    yield 0;
    yield* water(B, g, q);
    /* to the screen, with a little noise so that nothing bands */
    yield* develop(B, put);
  }
  let rippleX = null,
    rippleY = null;
  function* water(B, g, q) {
    const w = W,
      h = H,
      y0 = hor - 0;
    const T = q.top,
      calmK = 1;
    for (let y = y0; y < h; y++) {
      const dn = max(0.6, y - hor),
        z = ((F * CAM) / dn) * 7,
        near = (y - hor) / (h - hor),
        fr = mix(0.86, 0.3, pow(near, 0.62)),
        px = z / F,
        wob = 1.2 + near * 13,
        blur = 1 + near * 5;
      for (let c = 0; c < w; c++) {
        const i = y * w + c;
        if (y < rows && g.z[i]) continue;
        const s = g.shore[c];
        if (y < s - 0.5 && y < rows && !g.z[i]) {
          /* open water in front of a far shore */
        }
        const x = (c - cx) * px;
        const n = noise(x * 2.2 + 5, z * 9),
          n2 = noise(x * 7 + 11, z * 31),
          n3 = noise(x * 0.5, z * 1.1 + 90),
          rough = ss(0.5, 0.78, n3);
        const off = ((n - 0.5) * 1.5 + (n2 - 0.5)) * wob * (0.6 + rough * 1.8),
          sx = cl(c + (n2 - 0.5) * (1.5 + near * 9), 1, w - 2) | 0;
        let sy = 2 * s - y - 1 + off;
        sy = cl(sy, 0, s - 1);
        const a = sy | 0,
          t = sy - a,
          b2 = max(0, a - (blur | 0) - ((rough * 5) | 0)),
          o = i * 3,
          p = (a * w + sx) * 3,
          u = (min(a + 1, rows - 1) * w + sx) * 3,
          v = (b2 * w + sx) * 3,
          d = fr * (0.8 + 0.12 * rough),
          bk = 1 - fr;
        for (let k = 0; k < 3; k++)
          B[o + k] = ((B[p + k] * (1 - t) + B[u + k] * t) * 0.62 + B[v + k] * 0.38) * d + (T[k] * 0.42 + 0.0012) * bk;
      }
      if (!(y & 31)) yield 0;
    }
    /* mist on the far shore */
    for (let y = hor - 7; y < rows + 6; y++) {
      const a = exp(-pow((y - hor - 3) / 5.5, 2)) * 0.2;
      for (let c = 0; c < w; c++) {
        const o = (y * w + c) * 3;
        const k = a * (0.4 + noise(c * 0.006 + q.hour * 0.1, 4));
        skyMist(B, o, q, k, c);
      }
    }
  }
  const skyMist = (B, o, q, k) => {
    for (let i = 0; i < 3; i++) B[o + i] += (mix(q.far[i], q.near[i], 0.35) - B[o + i]) * k;
  };
  function* develop(B, put) {
    const w = W,
      h = H,
      BAND = 64;
    for (let y0 = 0; y0 < h; y0 += BAND) {
      const n = min(BAND, h - y0),
        d = new Uint8ClampedArray(w * n * 4);
      for (let i = 0, p = y0 * w * 3, e = w * n; i < e; i++, p += 3) {
        const o = i * 4,
          k = ((i * 7919 + y0 * 31) ^ (i >> 5)) & 4095,
          r = DN[k],
          r2 = DN[(k + 1361) & 4095],
          r3 = DN[(k + 2711) & 4095];
        d[o] = tone(B[p]) + r;
        d[o + 1] = tone(B[p + 1]) + r2;
        d[o + 2] = tone(B[p + 2]) + r3;
        d[o + 3] = 255;
      }
      put(d, w, n, y0);
      yield 0;
    }
  }
  /* ---- the aurora: curtains hang along folded lines over the far range; every step along a curtain adds one ray ---- */
  const CURT = [
    { a: [-24, 40], b: [-6, 34], c: [2, 24], d: [9.5, 14], fold: 1.5, n: 2.6, s: 1, tall: 5.2, base: 5.3, k: 1 },
    { a: [-30, 34], b: [-10, 40], c: [8, 30], d: [15, 17], fold: 2.4, n: 2.1, s: 5, tall: 6.5, base: 6.9, k: 0.7 },
    { a: [-4, 40], b: [5, 33], c: [9, 38], d: [26, 30], fold: 2.2, n: 3.0, s: 9, tall: 6.0, base: 4.4, k: 0.6 },
  ];
  let au = null,
    aw = 0,
    ah = 0,
    aq = null,
    ag = null;
  /* level 0..1, t seconds: fills a small float picture, colours in linear light */
  function aurora(level, t, dim) {
    aw = min(560, W >> 1);
    const sc = aw / W;
    ah = Math.ceil(hor * sc);
    if (!au || au.length !== aw * ah * 3) {
      au = new Float32Array(aw * ah * 3);
      aq = new Float32Array(aw * ah * 3);
      ag = new Float32Array(aw * ah * 3);
    } else au.fill(0);
    const N = 3600,
      show = 0.35 + level * 0.65;
    for (let ci = 0; ci < 3; ci++) {
      let lastX = null;
      const q = CURT[ci],
        gain = q.k * ss(ci * 0.22, 0.45 + ci * 0.25, level + 0.12) * dim * (0.52 + 0.78 * level);
      if (gain < 0.004) continue;
      for (let i = 0; i < N; i++) {
        const u = i / N,
          v = 1 - u,
          b0 = v * v * v,
          b1 = 3 * v * v * u,
          b2 = 3 * v * u * u,
          b3 = u * u * u,
          fo =
            q.fold *
            (sin(u * q.n * 6.28 + q.s + t * 0.05) +
              0.5 * sin(u * q.n * 13.7 + q.s * 2 - t * 0.08) +
              0.14 * sin(u * 97 + q.s + t * 0.3)) *
            (0.35 + u),
          x = b0 * q.a[0] + b1 * q.b[0] + b2 * q.c[0] + b3 * q.d[0] + fo * 0.55,
          z = max(6, b0 * q.a[1] + b1 * q.b[1] + b2 * q.c[1] + b3 * q.d[1] + fo);
        const f = (F * sc) / z,
          X = cx * sc + x * f,
          run = lastX === null ? 1 : abs(X - lastX);
        lastX = X;
        if (X < -30 || X > aw + 30) continue;
        const slow = noise(u * 7 + q.s, t * 0.03 + q.s),
          ray = noise(u * 95 + q.s * 7, t * 0.1),
          fine = noise(u * 330 + q.s * 3, t * 0.16),
          I =
            gain *
            (0.22 + 1.5 * slow * slow) *
            (0.35 + 1.0 * ray * ray + 0.45 * fine) *
            ss(0, 0.07, u) *
            ss(1, 0.9, u) *
            0.1 *
            min(1, 0.16 + run * 1.5) *
            mix(0.55, 1, ss(0.18, 0.62, X / aw)),
          hgt = q.tall * (0.55 + 0.75 * ray) * (0.7 + 0.5 * slow) * show,
          Y0 = hor * sc - q.base * f * 1.0,
          Y1 = hor * sc - (q.base + hgt) * f,
          lean = (X - aw * 0.5) * -0.0016,
          n = Y0 - Y1;
        const y0 = min(ah - 1, floor(Y0 + 2)),
          y1 = max(0, floor(Y1));
        for (let y = y0; y >= y1; y--) {
          const k = (Y0 - y) / n,
            xx = X + (Y0 - y) * lean,
            xi = floor(xx),
            fx = xx - xi;
          if (xi < 0 || xi >= aw - 1) continue;
          const foot = k < 0 ? max(0, 1 + k * n * 0.4) : 1,
            g = foot * (0.85 * exp(-k * 3.4) + 1.5 * exp(-k * 17)) * (1 - k * k),
            vi = foot * k * exp(-k * 2.1) * (1 - k) * 1.35,
            o = (y * aw + xi) * 3;
          const r = I * (g * 0.085 + vi * 0.42),
            gg = I * (g * 1.0 + vi * 0.1),
            bb = I * (g * 0.44 + vi * 0.72),
            w0 = 1 - fx;
          au[o] += r * w0;
          au[o + 1] += gg * w0;
          au[o + 2] += bb * w0;
          au[o + 3] += r * fx;
          au[o + 4] += gg * fx;
          au[o + 5] += bb * fx;
        }
      }
    }
    /* the air around it glows */
    const R = max(3, Math.round(aw / 60)),
      tmp = aq;
    for (let pass = 0; pass < 2; pass++) {
      const src = pass ? ag : au;
      for (let y = 0; y < ah; y++)
        for (let k = 0; k < 3; k++) {
          let s = 0;
          const o = y * aw;
          for (let j = -R; j <= R; j++) s += src[(o + cl(j, 0, aw - 1)) * 3 + k];
          for (let c = 0; c < aw; c++) {
            tmp[(o + c) * 3 + k] = s / (2 * R + 1);
            s += src[(o + min(aw - 1, c + R + 1)) * 3 + k] - src[(o + max(0, c - R)) * 3 + k];
          }
        }
      for (let c = 0; c < aw; c++)
        for (let k = 0; k < 3; k++) {
          let s = 0;
          for (let j = -R; j <= R; j++) s += tmp[(cl(j, 0, ah - 1) * aw + c) * 3 + k];
          for (let y = 0; y < ah; y++) {
            const o = (y * aw + c) * 3 + k;
            ag[o] = s / (2 * R + 1);
            s += tmp[(min(ah - 1, y + R + 1) * aw + c) * 3 + k] - tmp[(max(0, y - R) * aw + c) * 3 + k];
          }
        }
    }
    for (let i = 0; i < au.length; i++) au[i] += ag[i] * 0.5;
    return { a: au, w: aw, h: ah };
  }
  const sun = q => {
    const m = W < H;
    return q.alt < -0.5 || q.alt > 16
      ? null
      : {
          x: q.am ? (m ? 0.3 : 0.45) : m ? 0.63 : 0.615,
          y: (hor - F * Math.tan((q.alt * PI) / 180) * 0.92 - 4) / H,
          k: ss(2, 5, q.alt) * ss(16, 9, q.alt),
        };
  };
  return {
    bake,
    paint,
    aurora,
    sun,
    lightAt,
    noise,
    fbm,
    tone,
    get g() {
      return { W, H, hor, F, cx, rows, G };
    },
    winter,
    sunrise,
    sunset,
    hex,
  };
})();
