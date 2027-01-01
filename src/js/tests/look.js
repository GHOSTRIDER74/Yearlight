/* CHECKS: the light of the hour, the light and dark look, and what is now and next */
Tests.add(({ T, group, at, reset }) => {
  group("The light follows the hour and the season", () => {
    const high = (h, day) => Scene.lightAt(h, day).alt;
    T(
      "The sun is up at noon and down at midnight, all year",
      [1, 80, 172, 265, 355].map(d => [high(12.5, d) > 0, high(0.5, d) < 0]),
      Array(5).fill([true, true]),
    );
    T(
      "Summer days are longer than winter days",
      (() => {
        const len = d => {
          let n = 0;
          for (let h = 0; h < 24; h += 0.25) if (high(h, d) > 0) n++;
          return n / 4;
        };
        return len(172) > len(355) + 1;
      })(),
      true,
    );
    T(
      "Every hour of every season gives real colours",
      (() => {
        for (const d of [1, 100, 200, 300, 366])
          for (let h = 0; h < 24; h++) {
            const q = Scene.lightAt(h, d);
            for (const c of [q.top, q.mid, q.far, q.near])
              if (c.length !== 3 || !c.every(v => isFinite(v) && v >= 0)) return `day ${d}, ${h}:00`;
          }
        return "all fine";
      })(),
      "all fine",
    );
  });
  group("The sun of a focus session", () => {
    at("2027-01-05", "10:00");
    reset();
    go("focus");
    draw();
    const sun = () => document.querySelector(".dial [transform]").getAttribute("transform"),
      drawn = () => +document.querySelector(".dial .past").getAttribute("stroke-dashoffset") / SunPath.len;
    T("Before the start it lies on the horizon", [sun(), drawn().toFixed(2)], ["rotate(150.00 50 50)", "1.00"]);
    Focus.start(50);
    draw();
    at("2027-01-05", "10:25");
    Focus.beat();
    const beat = [sun(), drawn().toFixed(2)];
    draw();
    T(
      "Half way it stands highest, drawn by the clock and drawn anew",
      [beat, sun()],
      [["rotate(270.00 50 50)", "0.50"], "rotate(270.00 50 50)"],
    );
    /* A session goes on for an hour, so the screen must not be drawn for what nobody can see */
    const arc = document.querySelector(".dial .past"),
      set = arc.setAttribute,
      suns = new Set();
    let drawnAgain = 0;
    arc.setAttribute = function (...a) {
      drawnAgain++;
      return set.apply(this, a);
    };
    for (let s = 1; s <= 60; s++) {
      Clock.freeze(D.ms("2027-01-05", 625) + s * 1000);
      Focus.beat();
      suns.add(sun());
    }
    delete arc.setAttribute;
    T("In a minute the sun moves every second, its way only when it can be seen", [suns.size, drawnAgain], [60, 7]);
    T("And nothing goes on moving in between", getComputedStyle(arc).transitionDuration, "0s");
    Focus.end(false);
    go("today");
  });
  group("The veil over the sky", () => {
    const veil = page => (go(page), draw(), getComputedStyle($("sky"), "::after").backgroundImage),
      open = veil("today"),
      others = ["week", "workout", "habits", "goals", "focus", "journal", "year", "settings"].map(veil);
    T(
      "Every page but Today has the same darker sky, and Today has it bright",
      [new Set(others).size, others[0] === open],
      [1, false],
    );
    go("today");
  });
  group("The water comes to rest", () => {
    /* The lake may ask for new frames only while something moves in it, or an idle planner would keep the computer busy */
    at("2027-01-05", "10:00");
    reset();
    go("today");
    draw();
    const c = document.querySelector(".t-water canvas"),
      asked = [],
      was = [window.requestAnimationFrame, window.setTimeout, performance.now];
    let t = 1e6;
    window.requestAnimationFrame = f => asked.push(f);
    window.setTimeout = f => (f(), 0);
    performance.now = () => t;
    const pump = () => {
      let n = 0;
      for (; asked.length && n < 3000; n++) {
        t += 40;
        asked.splice(0).forEach(f => f(t));
      }
      return n;
    };
    Wave.mount(c);
    Wave.rest(false);
    pump();
    pourWater(500);
    draw();
    const after = pump(),
      idle = (draw(), pump());
    [window.requestAnimationFrame, window.setTimeout, performance.now] = was;
    T("It moves for some seconds after a drink, then not at all", [after > 100, after < 600, idle], [true, true, 0]);
  });
  group("Light and dark", () => {
    at("2027-01-05", "10:00");
    reset();
    const look = () => document.documentElement.dataset.look,
      set = v => {
        act("x", t => t.set("settings", "theme", v));
        applyLook();
        return look();
      };
    T("Dark to begin with, then as chosen", [look(), set("light"), set("dark")], ["dark", "light", "dark"]);
    T("A look nobody knows becomes dark", sanitize({ v: 3, settings: { theme: "pink" } }).settings.theme, "dark");
    set("dark");
  });
  group("The sky keeps its own size", async () => {
    if (document.hidden) return; /* nothing is painted in a tab nobody sees */
    at("2027-01-05", "10:00");
    reset();
    const wait = ms => new Promise(done => setTimeout(done, ms));
    const small = Scene.bake(120, 80, { quick: true });
    while (!small.next().done);
    Sky.hour(11);
    await wait(40); /* the land is being made again when the next picture is asked for */
    Sky.hour(12);
    await wait(40);
    for (let i = 0; i < 400 && Sky.state.busy; i++) await wait(50);
    const c = Sky.canvas,
      dot = (x, y) => c.getContext("2d").getImageData(x, y, 1, 1).data[3];
    T(
      "After something smaller was made and a picture was cut short, the next one fills the window",
      [Scene.g.W === c.width, Scene.g.H === c.height, dot(c.width - 2, 2), dot(c.width - 2, c.height - 2)],
      [true, true, 255, 255],
    );
    Sky.hour(null);
  });
  group("The first picture comes soon, and the note covers nothing", () => {
    /* Steps, not seconds: a slow computer must not fail this */
    const land = quick => {
      const g = Scene.bake(120, 80, { quick });
      let r;
      do r = g.next();
      while (!r.done);
      return r.value;
    };
    const rough = land(true),
      fine = land(false),
      top = g => [20, 60, 100].map(c => g.top[c]);
    T("The rough land and the fine land share one shadow map", rough.map === fine.map, true);
    T(
      "The rough skyline is the fine one, give or take a few dots",
      top(rough).every((y, i) => Math.abs(y - top(fine)[i]) <= 6),
      true,
    );
    at("2027-01-05", "10:00");
    reset();
    const gap = id => {
      ui.page = id;
      draw();
      const note = document.querySelector(".ribbon").getBoundingClientRect(),
        page = document.querySelector(".page").getBoundingClientRect();
      return page.top - note.bottom;
    };
    T(
      "Every page starts below the note about sample data",
      PAGES.filter(p => Pages[p[0]] && gap(p[0]) < 0).map(p => p[0]),
      [],
    );
  });
  group("Now and next", () => {
    const words = () => {
        ui.page = "today";
        ui.day = D.today();
        ui.plan = false;
        draw();
        const t = document.querySelector(".lead .l-t");
        return t && t.textContent.replace(/\u00a0/g, " ");
      },
      next = () => [...document.querySelectorAll(".l-row .name")].map(e => e.textContent);
    at("2027-01-05", "10:00");
    reset();
    T("Nothing planned", words(), "A free day");
    act("p", t => {
      addBlock(t, { title: "Essay", day: D.today(), start: 540, end: 660 });
      addBlock(t, { title: "Gym", day: D.today(), start: 1080, end: 1140 });
    });
    T("What is on now, and what comes after", [words(), next()], ["Essay", ["Gym"]]);
    at("2027-01-05", "12:00");
    T(
      "Free until the next one, and the late one stays in sight",
      [words(), next()],
      ["Free until 6:00 PM", ["Essay", "Gym"]],
    );
    act("d", t => {
      for (const b of blocksOn(D.today())) putBlock(t, b.id, { done: true });
    });
    T("Everything done", words(), "All done");
  });
  group("A large name is never broken in the middle of a word", () => {
    const words = () => document.querySelector(".lead .l-t").textContent;
    /* how many lines each word takes, with the name in a space this wide */
    const lines = (sel, wide) => {
      const e = document.querySelector(sel),
        t = document.createTreeWalker(e, NodeFilter.SHOW_TEXT).nextNode(),
        box = e.closest(".l-now, .txt");
      box.style.cssText = `width:${wide}px;flex:none`;
      const r = document.createRange(),
        n = [...t.data.matchAll(/\S+/g)].map(m => {
          r.setStart(t, m.index);
          r.setEnd(t, m.index + m[0].length);
          return new Set([...r.getClientRects()].map(x => Math.round(x.top))).size;
        });
      return [n, parseFloat(getComputedStyle(e).fontSize) >= 16];
    };
    at("2027-01-05", "10:00");
    reset();
    draw();
    const size = () => parseFloat(getComputedStyle(document.querySelector(".lead .l-t")).fontSize) > 30;
    T("Short words stay large", [words(), size()], ["A free day", true]);
    const now = title => {
      act("p", t => {
        for (const b of blocksOn(D.today())) t.del("blocks", b.id);
        addBlock(t, { title, day: D.today(), start: 540, end: 660 });
      });
      draw();
      return lines(".lead .l-t", 230);
    };
    T("What is on now", ["Physiotherapy", "Weiterbildung Mathe", "Gym"].map(now), [
      [[1], true],
      [[1, 1], true],
      [[1], true],
    ]);
    act("w", t =>
      t.set("days", D.today(), {
        ...dayRec(D.today()),
        workout: { split: "", items: [], runs: [{ km: 5, sec: 1680, at: Clock.ms() }] },
      }),
    );
    draw();
    T("The workout beside its figure", lines(".t-work .big", 90), [[1], true]);
  });
});
