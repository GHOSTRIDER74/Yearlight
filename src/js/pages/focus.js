/* ==================================================================
   FOCUS: the timer. State holds timestamps only, so it is right after
   a reload and in a background tab.
   ================================================================== */
const Focus = (() => {
  const cur = () => S().timers.focus || null,
    quiet = { undo: false };
  const spent = f => clamp(f.acc + (f.running ? Clock.ms() - f.startedAt : 0), 0, f.dur);
  const left = f => (f.dur - spent(f)) / 1000;
  const own = () => Sound.own(cur().own); /* only the tab that last started or resumed it makes sound */
  const start = (min, o = {}) =>
    (cur() && cur().kind === "focus" && end(false),
    act(
      "Focus started",
      t =>
        t.set("timers", "focus", {
          id: uid(),
          own: uid(),
          kind: o.kind || "focus",
          dur: min * 6e4,
          startedAt: Clock.ms(),
          acc: 0,
          running: true,
          day: D.today(),
          ...(o.label ? { label: o.label } : {}),
          ...(o.bid ? { bid: o.bid } : {}),
        }),
      quiet,
    )) && own();
  const pause = () => {
    const f = cur();
    if (f && f.running) act("Paused", t => t.set("timers", "focus", { ...f, acc: spent(f), running: false }), quiet);
  };
  const resume = () => {
    const f = cur();
    if (f && !f.running)
      act(
        "Resumed",
        t => t.set("timers", "focus", { ...f, own: uid(), startedAt: Clock.ms(), running: true }),
        quiet,
      ) && own();
  };
  /* Ends the session and logs the minutes really spent. The session id stops two tabs logging it twice. */
  function end(full) {
    Store.syncIn();
    const f = cur();
    if (!f) return null;
    const at = full ? Math.min(Clock.ms(), f.startedAt + f.dur - f.acc) : Clock.ms(),
      min = Math.round(spent(f) / 6e3) / 10,
      log = f.kind === "focus" && min >= 1;
    act(
      "Focus ended",
      t => {
        t.del("timers", "focus");
        const list = dayRec(f.day).focus || [];
        if (log && !list.some(x => x.id === f.id))
          t.set(
            "days",
            f.day,
            "focus",
            list.concat({
              min,
              at,
              id: f.id,
              ...(f.label ? { label: f.label } : {}),
              ...(f.bid ? { bid: f.bid } : {}),
            }),
          );
      },
      quiet,
    );
    if (full) finished(f, min);
    else if (log) toast(`Logged ${D.len(min)} of focus`);
    else if (f.kind === "focus") toast("Under a minute, so nothing was logged");
    return f;
  }
  function finished(f, min) {
    if (S().settings.chime) Sound.chime();
    if (f.kind === "break") {
      if (!away()) toast("Break over");
      return;
    }
    const say1 = () => {
      const b = f.bid && getBlock(f.bid);
      if (b && !b.done)
        toast(`${D.len(min)} of focus done. Tick off ${b.title}?`, {
          action: ["Tick it", () => tickBlock(b.id, true)],
          ms: 60000,
          cls: "pb",
        });
      else
        toast(`${D.len(min)} of focus done`, {
          action: [`${S().settings.breakLen} min break`, () => start(S().settings.breakLen, { kind: "break" })],
          ms: 20000,
          cls: "pb",
        });
    };
    if (away()) addEventListener("focus", () => setTimeout(say1, 300), { once: true });
    else say1();
  }
  function beatFocus() {
    const f = cur(),
      rest = S().timers.rest;
    if (f && f.running && left(f) <= 0) end(true);
    const g = cur();
    document.title = g
      ? `${D.mmss(Math.ceil(left(g)))} ${g.kind === "break" ? "Break" : g.running ? "Focus" : "Paused"}`
      : rest && rest.endsAt > Clock.ms()
        ? `${D.mmss(Math.ceil((rest.endsAt - Clock.ms()) / 1000))} Rest`
        : "Yearlight";
    if (g && g.running)
      for (const el of document.querySelectorAll("[data-focus-left]")) el.textContent = D.mmss(Math.ceil(left(g)));
    if (g && g.running) {
      const x = 1 - (left(g) * 1000) / g.dur;
      for (const el of document.querySelectorAll("[data-focus-arc]")) {
        if (el.getAttribute("stroke-dashoffset") === SunPath.gone(x)) continue;
        el.setAttribute("stroke-dashoffset", SunPath.gone(x));
        el.style.opacity = SunPath.step(x) ? "1" : "0";
      }
      for (const el of document.querySelectorAll("[data-focus-sun]")) el.setAttribute("transform", SunPath.turn(x));
    }
  }
  return { cur, spent, left, start, pause, resume, end, beat: beatFocus };
})();
/* A ring drawn as one dashed circle. x is 0..1 */
const ring = (x, inner, o = {}) => {
  const r = 46,
    C = 2 * Math.PI * r;
  return h(
    "div",
    { class: "ring" + (o.cls ? " " + o.cls : "") },
    h(
      "svg",
      {
        class: "arc",
        viewBox: "0 0 100 100",
        fill: "none",
        "stroke-width": o.w || 5,
        "stroke-linecap": "round",
        "aria-hidden": "true",
      },
      h("circle", { class: "rail", cx: 50, cy: 50, r }),
      h("circle", {
        class: "fill",
        cx: 50,
        cy: 50,
        r,
        "stroke-dasharray": C,
        style: { "stroke-dashoffset": String(C * (1 - clamp(x, 0, 1))), opacity: x > 0.002 ? "1" : "0" },
      }),
    ),
    inner,
  );
};

/* A focus session as the sun's way over the horizon: it rises at the start, stands
   highest half way and sets at the end. x is the part that is over, 0..1
   The way behind it grows in 360 steps, each about two pixels long, and the sun covers its end. Drawing it every second, with a
   transition, took a third of a processor core for as long as the session ran. */
const SunPath = {
  FROM: 150,
  SWEEP: 240,
  R: 44,
  len: (240 / 180) * Math.PI * 44,
  turn: x => `rotate(${(SunPath.FROM + SunPath.SWEEP * clamp(x, 0, 1)).toFixed(2)} 50 50)`,
  step: x => Math.floor(clamp(x, 0, 1) * 360 + 1e-6) / 360,
  gone: x => (SunPath.len * (1 - SunPath.step(x))).toFixed(2),
};
const sunPath = (x, inner, o = {}) => {
  const at = deg => [
      50 + SunPath.R * Math.cos((deg * Math.PI) / 180),
      50 + SunPath.R * Math.sin((deg * Math.PI) / 180),
    ],
    [ax, ay] = at(SunPath.FROM),
    [bx, by] = at(SunPath.FROM + SunPath.SWEEP),
    d = `M${ax.toFixed(2)} ${ay.toFixed(2)}A${SunPath.R} ${SunPath.R} 0 1 1 ${bx.toFixed(2)} ${by.toFixed(2)}`;
  return h(
    "div",
    { class: "ring sun" + (o.live ? " live" : "") + (o.big ? " big" : "") },
    h(
      "svg",
      { viewBox: "0 0 100 100", fill: "none", "stroke-linecap": "round", "aria-hidden": "true" },
      h("path", { class: "way", d }),
      h("path", {
        class: "past",
        d,
        "stroke-dasharray": SunPath.len.toFixed(2),
        "data-focus-arc": o.live ? "1" : null,
        "stroke-dashoffset": SunPath.gone(x),
        style: { opacity: SunPath.step(x) ? "1" : "0" },
      }),
      h("path", { class: "ground", d: `M${(ax - 9).toFixed(1)} ${ay.toFixed(2)}H${(bx + 9).toFixed(1)}` }),
      h(
        "g",
        { "data-focus-sun": o.live ? "1" : null, transform: SunPath.turn(x) },
        h("circle", { class: "halo", cx: 50 + SunPath.R, cy: 50, r: o.big ? 6 : 9 }),
        h("circle", { class: "disc", cx: 50 + SunPath.R, cy: 50, r: o.big ? 2.7 : 4.4 }),
      ),
    ),
    inner,
    o.below && h("span", { class: "below muted num" }, o.below),
  );
};

/* ---- sound, all made here with Web Audio: four noises and one chime ---- */
const Sound = (() => {
  const AC = window.AudioContext || window.webkitAudioContext,
    LEN = 12,
    FADE = 1.5,
    bufs = {};
  let ctx = null,
    master = null,
    cur = null,
    armed = null,
    preview = null,
    previewT = 0;
  /* Browsers only allow sound after a click or key press on the page */
  const ready = () => {
    if (!AC || (!DESK && navigator.userActivation && !navigator.userActivation.hasBeenActive)) return false;
    if (!ctx) {
      ctx = new AC();
      master = ctx.createGain();
      master.connect(ctx.destination);
      master.gain.value = loud();
    }
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return true;
  };
  const loud = () => Math.pow(S().settings.volumeLevel, 1.6);
  /* Twelve seconds of noise whose end is blended into its start, so the loop has no seam */
  function noise(kind) {
    if (bufs[kind]) return bufs[kind];
    const sr = ctx.sampleRate,
      n = (sr * LEN) | 0,
      f = sr | 0,
      b = ctx.createBuffer(2, n, sr);
    for (let c = 0; c < 2; c++) {
      const x = new Float32Array(n + f),
        w = () => Math.random() * 2 - 1;
      if (kind === "brown") {
        let y = 0;
        for (let i = 0; i < x.length; i++) {
          y = (y + 0.02 * w()) / 1.02;
          x[i] = y * 3.1;
        }
      } else {
        /* pink noise, after Paul Kellet's filter */
        let a = 0,
          d = 0,
          e = 0,
          g = 0,
          lo = 0;
        for (let i = 0; i < x.length; i++) {
          const v = w();
          a = 0.99765 * a + v * 0.099046;
          d = 0.963 * d + v * 0.2965164;
          e = 0.57 * e + v * 1.0526913;
          g = (a + d + e + v * 0.1848) * 0.16;
          if (kind === "rain") {
            lo += (g - lo) * 0.045;
            x[i] = (g - lo) * 0.95 + lo * 0.28;
          } else x[i] = g;
        }
        if (kind === "rain")
          for (let j = 0, m = LEN * 46; j < m; j++) {
            const at = (Math.random() * n) | 0,
              hz = 1400 + Math.random() * 4200,
              tau = sr * (0.002 + Math.random() * 0.006),
              v = 0.03 + Math.pow(Math.random(), 5) * 0.22,
              end = Math.min(x.length, (at + tau * 6) | 0);
            for (let i = at; i < end; i++)
              x[i] += Math.sin((((i - at) * hz) / sr) * 6.283) * Math.exp((at - i) / tau) * v;
          }
      }
      const o = b.getChannelData(c);
      for (let i = 0; i < n; i++) {
        const p = i / f;
        o[i] = p < 1 ? x[i] * Math.sin(p * 1.5708) + x[n + i] * Math.cos(p * 1.5708) : x[i];
      }
    }
    return (bufs[kind] = b);
  }
  function off() {
    if (!cur) return;
    const c = cur,
      t = ctx.currentTime;
    cur = null;
    c.gain.gain.cancelScheduledValues(t);
    c.gain.gain.setValueAtTime(c.gain.gain.value, t);
    c.gain.gain.linearRampToValueAtTime(0, t + 0.8);
    for (const n of c.nodes) n.stop(t + 0.9);
  }
  function on(kind) {
    if (cur && cur.kind === kind) return;
    off();
    const src = ctx.createBufferSource(),
      gain = ctx.createGain(),
      t = ctx.currentTime,
      nodes = [src];
    /* slow swells: each moves one knob up and down, hz times a second */
    const sway = list => {
      for (const [hz, amt, to] of list) {
        const l = ctx.createOscillator(),
          a = ctx.createGain();
        l.frequency.value = hz;
        a.gain.value = amt;
        l.connect(a);
        a.connect(to);
        l.start(t);
        nodes.push(l);
      }
    };
    src.buffer = noise(kind === "waves" ? "brown" : kind);
    src.loop = true;
    if (kind === "wind") {
      /* the filter and the level both move */
      const bp = ctx.createBiquadFilter(),
        sw = ctx.createGain();
      bp.type = "bandpass";
      bp.frequency.value = 420;
      bp.Q.value = 0.75;
      sw.gain.value = 1.5;
      sway([
        [0.071, 190, bp.frequency],
        [0.193, 90, bp.frequency],
        [0.053, 0.55, sw.gain],
        [0.131, 0.3, sw.gain],
      ]);
      src.connect(bp);
      bp.connect(sw);
      sw.connect(gain);
    } else if (kind === "waves") {
      /* a wave about every ten seconds, some larger than others, and never quite silent */
      const sw = ctx.createGain();
      sw.gain.value = 0.55;
      sway([
        [0.1, 0.35, sw.gain],
        [0.037, 0.12, sw.gain],
      ]);
      src.connect(sw);
      sw.connect(gain);
    } else src.connect(gain);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(1, t + FADE);
    gain.connect(master);
    src.start(t);
    cur = { kind, gain, nodes };
  }
  /* A soft bell: three rising notes, each with a quiet overtone */
  function bell(at) {
    const t = ctx.currentTime + at,
      nodes = [],
      out = ctx.createGain();
    out.gain.value = 0.5;
    out.connect(ctx.destination);
    [
      [523.25, 0],
      [783.99, 0.16],
      [1046.5, 0.34],
    ].forEach(([hz, d]) => {
      for (const [m, v] of [
        [1, 0.24],
        [2.76, 0.035],
      ]) {
        const o = ctx.createOscillator(),
          g = ctx.createGain();
        o.frequency.value = hz * m;
        g.gain.setValueAtTime(0, t + d);
        g.gain.linearRampToValueAtTime(v, t + d + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t + d + 2.6 / m);
        o.connect(g);
        g.connect(out);
        o.start(t + d);
        o.stop(t + d + 2.7);
        nodes.push(o);
      }
    });
    return nodes;
  }
  const mine = f => {
    if (Desk) return true;
    try {
      return sessionStorage.getItem("focus") === f.own;
    } catch (e) {
      return true;
    }
  };
  /* The end chime is handed to the audio clock when the session starts, because timers run late in a hidden tab */
  function arm(f) {
    const key = f && f.running && S().settings.chime && mine(f) ? `${f.id}|${f.startedAt}` : "";
    if (armed && armed.key === key) return;
    if (armed && armed.at > Date.now() + 50) for (const n of armed.nodes) n.stop();
    if (armed && !key && armed.at <= Date.now() + 50) return;
    armed = null;
    if (key && Focus.left(f) > 0.3 && ready())
      armed = { key, at: Date.now() + Focus.left(f) * 1000, nodes: bell(Focus.left(f)) };
  }
  return {
    chime() {
      if (armed && armed.at <= Date.now() + 50 && armed.at > Date.now() - 90000) {
        armed = null;
        return;
      }
      if (ready()) bell(0);
    },
    /* Called on every change and once a second: makes what is heard match the state */
    sync() {
      const f = Focus.cur(),
        kind = preview || (f && f.running && f.kind === "focus" && mine(f) ? S().settings.sound : "none");
      arm(f);
      if (kind === "none") off();
      else if (ready()) on(kind);
      if (master && Math.abs(master.gain.value - loud()) > 0.004)
        master.gain.setTargetAtTime(loud(), ctx.currentTime, 0.05);
    },
    own(id) {
      preview = null;
      clearTimeout(previewT);
      try {
        sessionStorage.setItem("focus", id);
      } catch (e) {
        /* a single tab is fine */
      }
    },
    taste(kind) {
      clearTimeout(previewT);
      preview = kind === "none" ? null : kind;
      this.sync();
      previewT = setTimeout(() => {
        preview = null;
        Sound.sync();
      }, 6000);
    },
    get playing() {
      return cur ? cur.kind : null;
    },
    get armedIn() {
      return armed ? armed.at - Date.now() : null;
    },
    get state() {
      return ctx ? ctx.state : "none";
    },
  };
})();
Tickers.add(() => Sound.sync());

/* ==================================================================
   FOCUS PAGE
   ================================================================== */
const setSet1 = (key, v, label) => act(label || "Changed a setting", t => t.set("settings", key, v), { undo: false });
/* The block a new session would belong to: the one picked, or the one happening now */
const focusBlock = () => {
  if (ui.fblock !== undefined) return ui.fblock && getBlock(ui.fblock);
  const now = Clock.min();
  return blocksOn(D.today()).find(b => !b.done && b.start <= now && b.end > now);
};
/* For a button that turns into another one: the second half of a double click or double tap does nothing,
   and neither does a key that is held down */
let tapAt = -1e9;
const once = f => e => {
  const now = performance.now(),
    quick = now - tapAt < 400,
    again = e.detail > 1 || (e.pointerType ? e.pointerType !== "mouse" && quick : !e.detail && e.isTrusted && quick);
  if (again && !e.pointerType && !e.detail) tapAt = now;
  if (again) return;
  tapAt = now;
  f(e);
};
const startFocus = (min = S().settings.focusLen, o) => {
  const b = o ? null : focusBlock();
  Focus.start(min, o || (b ? { label: b.title, bid: b.id } : {}));
  say(o && o.kind === "break" ? "Break started" : `${min} minutes of focus started`);
};
const SOUNDS = [
  ["none", "Silence"],
  ["rain", "Rain"],
  ["wind", "Wind"],
  ["brown", "Brown noise"],
  ["waves", "Waves"],
];

function focusDial() {
  const f = Focus.cur(),
    st = S().settings,
    b = !f && focusBlock(),
    left = f ? Focus.left(f) : st.focusLen * 60,
    ends = f && f.running ? D.at(Clock.ms() + left * 1000) : null,
    rest = f && f.kind === "break";
  return h(
    "section",
    { class: "card glass dial" + (f && f.running ? " live" : ""), "aria-label": "Focus timer" },
    sunPath(
      f ? 1 - (left * 1000) / f.dur : 0,
      h(
        "div",
        { class: "in" },
        h("span", { class: "what clip" }, rest ? "Break" : f ? f.label || "Focus" : b ? b.title : "Focus"),
        h("span", { class: "time num", role: "timer", "data-focus-left": f ? true : null }, D.mmss(Math.ceil(left))),
      ),
      {
        live: !!f,
        big: true,
        below: ends ? `until ${D.time(ends.min)}` : f ? "Paused" : "Ready when you are",
      },
    ),
    h(
      "div",
      { class: "row wrap", style: "justify-content:center" },
      !f
        ? [
            h(
              "button",
              { class: "btn primary big1", key: "main", onclick: once(() => startFocus()) },
              icon("play"),
              "Start focus",
            ),
            h(
              "button",
              { class: "btn", key: "side", onclick: once(() => startFocus(st.breakLen, { kind: "break" })) },
              `Take ${st.breakLen} min off`,
            ),
          ]
        : [
            h(
              "button",
              {
                class: "btn primary big1",
                key: "main",
                onclick: once(() => (Focus.cur().running ? Focus.pause() : Focus.resume())),
              },
              icon(f.running ? "pause" : "play"),
              f.running ? "Pause" : "Resume",
            ),
            h(
              "button",
              { class: "btn", key: "side", onclick: once(() => Focus.end(false)) },
              icon("stop"),
              rest ? "End break" : "End and log",
            ),
          ],
    ),
  );
}
function focusSetup() {
  const f = Focus.cur(),
    st = S().settings,
    b = focusBlock(),
    open = blocksOn(D.today()).filter(x => !x.done),
    own1 = ![25, 50, 90].includes(st.focusLen) || ui.fown,
    row = (label, ...c) => h("div", { class: "frow" }, h("span", label), h("div", c));
  const link = v => {
    if (f) {
      const x = v && getBlock(v),
        n = { ...f };
      delete n.bid;
      delete n.label;
      if (x) {
        n.bid = v;
        n.label = x.title;
      }
      act("Linked", t => t.set("timers", "focus", n), { undo: false });
    } else {
      ui.fblock = v || null;
      render();
    }
  };
  const linked = f ? f.bid || "" : b ? b.id : "";
  return h(
    "section",
    { class: "card glass", "aria-label": f ? "This session" : "Next session" },
    h("div", { class: "card-h" }, h("h2", f ? "This session" : "Next session")),
    !f &&
      row(
        "Length",
        seg(
          "Length in minutes",
          own1 ? "own" : st.focusLen,
          [
            [25, "25"],
            [50, "50"],
            [90, "90"],
            ["own", "Custom"],
          ],
          v => {
            ui.fown = v === "own";
            if (v !== "own") setSet1("focusLen", v);
            render();
          },
        ),
        own1 &&
          h(
            "label",
            { class: "row num", style: "gap:8px" },
            h("input", {
              class: "field num",
              style: "width:76px;text-align:center",
              type: "number",
              inputmode: "numeric",
              min: 1,
              max: 600,
              "aria-label": "Minutes of focus",
              value: st.focusLen,
              onfocus: e => e.currentTarget.select(),
              oninput: e => {
                const v = Math.round(+e.currentTarget.value);
                if (v >= 1 && v <= 600) setSet1("focusLen", v);
              },
              onchange: e => {
                const el = e.currentTarget,
                  v = clamp(Math.round(+el.value) || S().settings.focusLen, 1, 600);
                if (+el.value > 600) say("The longest session is 600 minutes");
                setSet1("focusLen", v);
                el.value = v;
              },
            }),
            "min",
          ),
      ),
    !f &&
      row(
        "Break",
        seg(
          "Break in minutes",
          st.breakLen,
          [
            [5, "5"],
            [10, "10"],
            [15, "15"],
            [20, "20"],
          ].concat([5, 10, 15, 20].includes(st.breakLen) ? [] : [[st.breakLen, String(st.breakLen)]]),
          v => setSet1("breakLen", v),
        ),
      ),
    !(f && f.kind === "break") &&
      row(
        "Work on",
        choice(
          "Work on",
          linked,
          [{ v: "", label: open.length ? "Nothing in particular" : "No open blocks today" }].concat(
            open.map(x => ({ v: x.id, label: x.title, sub: D.time(x.start) })),
            linked && !open.some(x => x.id === linked) ? { v: linked, label: (f && f.label) || "Finished block" } : [],
          ),
          link,
        ),
      ),
    row(
      "Sound",
      h(
        "div",
        { class: "seg grow", role: "group", "aria-label": "Sound" },
        SOUNDS.map(([v, text]) =>
          h(
            "button",
            {
              type: "button",
              "aria-pressed": String(st.sound === v),
              onclick: () => {
                setSet1("sound", v);
                Sound.taste(v);
              },
            },
            text,
          ),
        ),
      ),
    ),
    st.sound !== "none" &&
      row(
        "Volume",
        h("input", {
          type: "range",
          min: 0,
          max: 100,
          step: 1,
          "aria-label": "Volume",
          value: Math.round(st.volumeLevel * 100),
          oninput: e => {
            setSet1("volumeLevel", +e.currentTarget.value / 100);
            Sound.sync();
          },
        }),
      ),
    row(
      "Chime at the end",
      toggle("Chime at the end", st.chime, v => {
        setSet1("chime", v);
        if (v) Sound.chime();
      }),
    ),
  );
}
function focusLog() {
  const k = D.today(),
    days = D.range(D.add(k, -13), k),
    rows = days.map(d => ({
      label: String(D.dayNum(d)),
      value: focusOn(d),
      text: D.len(focusOn(d)),
      tip: `${D.long(d)}\n${focusOn(d) ? D.len(focusOn(d)) + " of focus" : "No focus logged"}`,
      now: d === k,
    })),
    list = dayRec(k).focus || [];
  return h(
    "section",
    { class: "card glass", "aria-label": "Focus so far" },
    h(
      "div",
      { class: "card-h" },
      h("h2", "Last 14 days"),
      h("span", { class: "r num" }, focusOn(k) ? `${D.len(focusOn(k))} today` : "Nothing yet today"),
    ),
    barChart(
      "Minutes of focus per day, last 14 days",
      rows,
      "Finish a session and it shows up here as a bar for the day.",
    ),
    list.length > 0 &&
      h(
        "ul",
        { class: "flist num" },
        list
          .slice()
          .sort((a, b) => b.at - a.at)
          .map((x, i) => {
            const b = x.bid && getBlock(x.bid);
            return h(
              "li",
              { key: x.id || i },
              h("span", { class: "clip", style: "flex:1;font-weight:500" }, x.label || "Focus"),
              b &&
                !b.done &&
                h("button", { class: "btn sm", onclick: () => tickBlock(b.id, true) }, icon("check"), "Tick it off"),
              h("span", D.len(x.min)),
              h("span", { class: "muted small" }, D.time(D.at(x.at).min)),
              ib(
                "x",
                `Delete this ${D.len(x.min)} session`,
                () =>
                  remove(`Deleted ${D.len(x.min)} of focus`, t =>
                    t.set(
                      "days",
                      k,
                      "focus",
                      (dayRec(k).focus || []).filter(y => y.id !== x.id || y.at !== x.at),
                    ),
                  ),
                "sm danger",
              ),
            );
          }),
      ),
  );
}
Pages.focus = {
  enter() {
    ui.fblock = undefined;
    ui.fown = false;
  },
  view() {
    return [
      h("div", { class: "head", key: "head" }, h("h1", { class: "title", tabindex: -1 }, "Focus")),
      h("div", { class: "f-grid", key: "grid" }, focusDial(), h("div", { class: "w-col" }, focusSetup(), focusLog())),
    ];
  },
};
