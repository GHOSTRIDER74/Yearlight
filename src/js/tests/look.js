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
});
