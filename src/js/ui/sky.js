/* ==================================================================
   THE LIVING LIGHT: keeps the scene at the real hour.
   Repaints in short slices once a minute, fades, and then does nothing.
   ================================================================== */
const Sky = (() => {
  let host = null,
    front = null,
    back = null,
    job = 0,
    timer = 0,
    level = 0,
    still = false,
    closed = false,
    hour = null,
    baked = "",
    dirty = false,
    away = false,
    busy = false,
    shown = null,
    sunAt = null,
    film = null,
    turn = 0;
  const instant = MODE === "test"; /* the checks wait for nothing */
  const FADE = 1600,
    MINUTE = 2400;
  const winNow = () => (hour === null ? Clock.min() / 60 : hour);
  const doyOf = k => D.num(k) - D.num(k.slice(0, 4) + "-01-01") + 1;
  const moonAge = k => ((((D.num(k) - 10962.75) / 29.530588) % 1) + 1) % 1; /* 6 January 2000 was a new moon */
  /* closing the day brings the night in, whatever the hour */
  const sceneHour = () => (closed && hour === null ? (winNow() > 21.5 || winNow() < 4 ? winNow() : 22.5) : winNow());
  const box = () => {
    const w = innerWidth,
      h = innerHeight,
      r = Math.min(devicePixelRatio || 1, 2),
      k = Math.min(r, Math.sqrt(1.9e6 / (w * h)));
    return [Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k))];
  };
  const canvas = () => {
    const c = document.createElement("canvas");
    c.setAttribute("aria-hidden", "true");
    c.className = "scene";
    host.insertBefore(c, host.firstChild);
    return c;
  };
  /* runs a generator a few milliseconds at a time */
  function run(gen, id, done, ms = 9) {
    const go = () => {
      if (id !== job) return;
      const t = performance.now();
      let r;
      do r = gen.next();
      while (!r.done && performance.now() - t < ms);
      if (r.done) done();
      else setTimeout(go, 6);
    };
    go();
  }
  /* the glass takes its colour from the sky behind it */
  let lastQ = null;
  function tint(q) {
    lastQ = q;
    const s = document.documentElement.style,
      light = document.documentElement.dataset.look === "light",
      mixc = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k),
      rgb = (c, a) => `rgba(${c.map(v => Math.round(Scene.tone(v))).join(", ")}, ${a})`,
      deep = mixc(q.top, q.mid, 0.35),
      warm = mixc(q.near, [0.9, 1, 0.97], 0.5);
    for (const [k, v] of [
      [
        "--glass-a",
        rgb(
          deep.map((v, i) => v * 0.42 + [0.002, 0.006, 0.007][i]),
          0.6,
        ),
      ],
      [
        "--glass-b",
        rgb(
          deep.map((v, i) => v * 0.14 + [0.001, 0.002, 0.003][i]),
          0.76,
        ),
      ],
      [
        "--solid",
        rgb(
          deep.map(v => v * 0.3 + 0.004),
          1,
        ),
      ],
      ["--edge", rgb(warm, 0.8)],
      ["--edge-2", rgb(warm, 0.26)],
      ["--air", rgb(mixc(q.near, q.far, 0.4), 0.1)],
    ])
      light ? s.removeProperty(k) : s.setProperty(k, v);
  }
  function show(c, ms) {
    const old = front;
    front = c;
    c.style.transition = "none";
    c.style.opacity = "0";
    host.appendChild(c);
    if (still || instant || !ms) c.style.opacity = "1";
    else {
      void c.offsetWidth;
      /* From one minute to the next hardly anything changes, so a few steps are enough. A smooth fade redraws the window at every frame. */
      c.style.transition = `opacity ${ms}ms ${ms === MINUTE ? "steps(12)" : "linear"}`;
      c.style.opacity = "1";
    }
    clearTimeout(turn);
    turn = setTimeout(
      () => {
        if (old && old !== front) {
          old.width = old.height = 1;
          old.remove();
        }
        if (typeof LightYear !== "undefined") LightYear.scene();
      },
      still || instant ? 0 : ms + 60,
    );
  }
  function picture(w, h, lv, hr, id, ms, then, rough) {
    const key = w + "x" + h,
      slice = rough ? 24 : 9 /* the first picture hurries: an empty sky looks broken */,
      k = D.today(),
      go = () => {
        const q = Scene.lightAt(hr, doyOf(k));
        q.moon = moonAge(k);
        q.t = (D.num(k) % 50) * 900 + hr * 240;
        if (closed) q.au = Math.max(q.au, 1);
        const c = canvas();
        c.style.opacity = "0";
        c.width = w;
        c.height = h;
        const g = c.getContext("2d");
        if (!g) {
          busy = false;
          return;
        }
        tint(q);
        sunAt = Scene.sun(q);
        run(
          Scene.paint(
            q,
            (d, ww, n, y) => {
              const im = g.createImageData(ww, n);
              im.data.set(d);
              g.putImageData(im, 0, y);
            },
            lv,
          ),
          id,
          () => {
            show(c, front ? ms : 500);
            shown = [hr, lv, k, key].join();
            then && then();
          },
          slice,
        );
      };
    /* the land of this size may be gone: something else made one, or this one was cut short */
    if (baked === key && Scene.g.W === w && Scene.g.H === h) go();
    else {
      baked = "";
      run(
        Scene.bake(w, h, { quick: rough }),
        id,
        () => {
          baked = key;
          go();
        },
        slice,
      );
    }
  }
  function clean() {
    for (const c of [...host.querySelectorAll("canvas.scene")])
      if (c !== front) {
        c.width = c.height = 1;
        c.remove();
      }
  }
  /* one new picture, or a short film of them when the day is closed */
  function repaint(ms = FADE) {
    if (!host) return;
    if (document.hidden) {
      dirty = true;
      return;
    }
    dirty = false;
    const [w, h] = box(),
      id = ++job,
      target = level,
      hr = sceneHour();
    busy = true;
    clean();
    if (film && !still && !instant) {
      const f = film;
      film = null;
      const step = i => {
        if (id !== job) return;
        const k = i / f.n,
          last = i === f.n,
          at = f.from + (f.to - f.from) * (1 - Math.pow(1 - k, 1.6));
        picture(w, h, f.l0 + (target - f.l0) * k, last ? hr : at, id, last ? 1500 : 950, () => {
          if (last) busy = false;
          else setTimeout(() => step(i + 1), 720);
        });
      };
      step(1);
      return;
    }
    film = null;
    const quick = !front && !instant && w > 700;
    const full = () =>
      picture(w, h, target, hr, id, ms, () => {
        busy = false;
      });
    if (quick)
      picture(
        Math.round(w / 3),
        Math.round(h / 3),
        target,
        hr,
        id,
        400,
        () => setTimeout(() => id === job && full(), 60),
        true,
      );
    else full();
  }
  const soon = (ms = 260, fade) => {
    clearTimeout(timer);
    timer = setTimeout(() => repaint(fade), instant ? 0 : ms);
  };
  const api = {
    ok: true,
    fallbackCSS: "background:linear-gradient(180deg,#0a1f3d,#24465f 34%,#7b6f68 47%,#b98050 51%,#1b2536 53%,#071020);",
    init(el) {
      host = el;
      host.textContent = "";
      closed = isClosed();
      const n = scoreOn(D.today());
      level = closed ? 1 : n === null ? 0.06 : 0.06 + (n / 100) * 0.8;
      repaint(0);
      let size = 0;
      addEventListener("resize", () => {
        clearTimeout(size);
        size = setTimeout(() => repaint(400), 260);
      });
      document.addEventListener("visibilitychange", () => {
        if (!document.hidden) api.minute(true);
      });
      addEventListener("blur", () => {
        away = true;
      });
      addEventListener("focus", () => {
        away = false;
        api.minute(true);
      });
      return false; /* so the water in the glass comes to rest too */
    },
    setLevel(x) {
      const c = isClosed(),
        v = c ? 1 : 0.06 + clamp(x, 0, 1) * 0.8;
      if (c !== closed) {
        const from = sceneHour(),
          l0 = level;
        closed = c;
        level = v;
        const to = sceneHour();
        /* evening runs into night; opening the day again simply returns the light */
        if (c && Math.abs(to - from) > 0.6 && to > from) film = { from, to, l0, n: 6 };
        soon(80);
        return;
      }
      if (Math.abs(v - level) < 0.012) return;
      level = v;
      soon();
    },
    retint() {
      if (lastQ) tint(lastQ);
      Wave.retint();
    },
    setStill(b) {
      still = !!b;
      if (host) host.classList.toggle("still", still);
    },
    minute(force) {
      if (!host || busy) return;
      const hr = sceneHour(),
        last = shown && +shown.split(",")[0];
      if (
        dirty ||
        shown === null ||
        D.today() !== shown.split(",")[2] ||
        Math.abs(hr - last) > (force ? 1 / 90 : away ? 1 / 6 : 1 / 61)
      )
        repaint(still ? 0 : MINUTE);
    },
    hour(h) {
      hour = h === null || h === undefined || !isFinite(h) ? null : ((+h % 24) + 24) % 24;
      soon(0, 700);
    },
    get canvas() {
      return front;
    },
    get sun() {
      return sunAt;
    },
    get state() {
      return { level, closed, hour, busy, shown };
    },
  };
  let min = -1;
  Tickers.add(() => {
    const m = Clock.min();
    if (m !== min) {
      min = m;
      api.minute();
    }
  });
  return api;
})();
const isClosed = () => !!dayRec(D.today()).closed;
