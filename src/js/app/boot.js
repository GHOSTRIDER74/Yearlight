/* ==================================================================
   BOOT: load, clock, tabs, midnight
   ================================================================== */
function beat() {
  const day = D.today(),
    min = Clock.min();
  if (day !== ui.today) {
    /* midnight: move to the new day, unless another day is open */
    const follow = ui.day === ui.today;
    ui.today = day;
    ui.minute = min;
    Store.bump();
    Store.snapshot();
    if (follow && ui.page === "journal" && typing(document.activeElement))
      history.replaceState(
        null,
        "",
        location.pathname + location.search + "#journal/" + ui.day,
      ); /* let them finish writing about yesterday */
    else if (follow) ui.day = day;
    render();
    if (MODE !== "test") NewYear.check();
  } else if (min !== ui.minute) {
    ui.minute = min;
    render();
  }
  for (const f of Tickers) f(Clock.ms());
}
const wantsLight = matchMedia("(prefers-color-scheme: light)");
/* dark, light, or as the computer is set */
function applyLook() {
  const t = S().settings.theme,
    look = t === "light" || (t === "auto" && wantsLight.matches) ? "light" : "dark",
    root = document.documentElement;
  if (root.dataset.look === look) return;
  root.dataset.look = look;
  if (typeof Sky !== "undefined") Sky.retint();
}
function applySky() {
  if (typeof Sky === "undefined" || !Sky.ok) return;
  Sky.setStill(S().settings.still || calm());
  const n = scoreOn(D.today());
  Sky.setLevel(n === null ? 0 : n / 100);
}
(function boot() {
  if (DESK) {
    document.documentElement.classList.add("desk", ...(MODE === "quick" ? ["qbox"] : []));
    addEventListener("scroll", () => document.documentElement.classList.toggle("scrolled", scrollY > 6), {
      passive: true,
    });
  }
  if (MODE === "quick") {
    quickBox();
    return;
  }
  if (DESK) slimScrollbar();
  const after = Desk && Desk.before();
  if (typeof Sky !== "undefined")
    $("sky").style.cssText += Sky.fallbackCSS; /* plain colours of the evening, until the first picture is painted */
  if (MODE === "clock" && safeLS.getItem(KEY) === null) {
    const raw = makeStore("planner2027", safeLS).raw("planner2027");
    if (raw !== null) Store.adopt(raw, 0); /* or start empty, if there is no room for a second one */
  }
  Store.load();
  Store.tidy(); /* in its own time: nothing below waits for the vault */
  if (MODE === "demo" && demoStale()) loadDemo();
  if (MODE === "test") {
    Store.wipe();
    act("Test", t => t.set("profile", { name: "Test", created: D.today() }), { undo: false });
    setTimeout(() => Tests.run(), 60);
  }
  if (safeLS.fake)
    Store.addNotice({
      id: "blocked",
      text: "This browser is blocking storage for this file, so nothing you enter will be kept after you close the tab. Export before you leave.",
      act: "export",
    });
  Store.sub(why => {
    if (why !== "notice") {
      applyLook();
      applySky();
      Sound.sync();
    }
    render();
  });
  addEventListener("popstate", () => route(true));
  addEventListener("hashchange", () => route(false));
  addEventListener("storage", e => {
    if (e.key === KEY && e.newValue) Store.clash(e.newValue);
    if (e.key === null || e.key.startsWith(KEY)) Store.syncIn();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) Store.save();
    else {
      Store.syncIn();
      beat();
      render();
    }
  });
  addEventListener("pagehide", () => Store.save());
  matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", applySky);
  $("skip").addEventListener("click", e => {
    e.preventDefault();
    const t = document.querySelector("#main h1");
    if (t) t.focus();
  });
  wantsLight.addEventListener("change", applyLook);
  let small = phone();
  addEventListener("resize", () => {
    if (phone() === small) return;
    small = phone();
    render();
  });
  applyLook();
  route(false);
  if (typeof Sky !== "undefined")
    requestAnimationFrame(() =>
      setTimeout(() => {
        Wave.rest(!Sky.init($("sky")));
        applySky();
      }, 0),
    ); /* after the first paint: painting the land takes a moment */
  if (after) after();
  if (MODE !== "test") {
    NewYear.check();
    Updates.start();
  }
  setTimeout(() => Store.snapshot(), 1500); /* today's copy, refreshed as the day goes on */
  setInterval(() => {
    beat();
    if (!document.hidden) Store.snapIfStale(20 * 6e4);
  }, 1000);
})();
