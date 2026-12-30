/* ==================================================================
   UI: rendering, routing, toasts, menus, dialogs
   ================================================================== */
const PAGES = [
  ["today", "Today"],
  ["week", "Week"],
  ["workout", "Workout"],
  ["habits", "Habits"],
  ["goals", "Goals"],
  ["focus", "Focus"],
  ["journal", "Journal"],
  ["year", "Year"],
  ["settings", "Settings"],
];
const Pages = {}; /* id -> { view(), enter() } */
const ui = { page: "today", day: D.today(), today: D.today(), minute: Clock.min() };
const $ = id => document.getElementById(id);
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const phone = () => innerWidth <= 820;
const typing = el =>
  !!el &&
  (el.isContentEditable ||
    el.tagName === "TEXTAREA" ||
    el.tagName === "SELECT" ||
    (el.tagName === "INPUT" && !/^(button|checkbox|radio|range|file)$/.test(el.type)));

const Tickers = new Set(); /* called once a second with the time in ms */
const Sheets = [];
let queued = false;
function draw() {
  queued = false;
  VDOM.render($("app"), S().profile.created ? shell() : firstRun());
  for (const x of Sheets.slice()) x.draw();
}
/* Redraws right after the current event, so the next key or tap always acts on what is really there */
const render = () => {
  if (queued) return;
  queued = true;
  queueMicrotask(draw);
};

function go(page, day) {
  const hash = "#" + page + (day && day !== D.today() ? "/" + day : "");
  if (location.hash !== hash) history.pushState(null, "", location.pathname + location.search + hash);
  route(true);
}
function route(focus) {
  const [page, day] = location.hash.slice(1).split("/"),
    was = ui.page;
  ui.page = Pages[page] ? page : Pages.test ? "test" : "today";
  ui.day = D.valid(day) ? day : D.today();
  Tip.hide();
  if (openMenu) openMenu.close();
  if (Pages[ui.page] && Pages[ui.page].enter) Pages[ui.page].enter(was);
  if (was !== ui.page || focus) scrollTo(0, 0);
  draw();
  if (focus) {
    const t = document.querySelector("#main h1");
    if (t) t.focus({ preventScroll: true });
  }
}

const say = text => {
  const e = $("say");
  e.textContent = "";
  setTimeout(() => {
    e.textContent = text;
  }, 30);
};
/* Toasts and menus live inside the top dialog while one is open, or they could not be reached */
const layer = () => (Sheets.length ? Sheets[Sheets.length - 1].el : document.body);
let said = ""; /* the last thing a toast said, for the quick-add box */
function toast(text, o = {}) {
  said = text;
  const host = $("toasts");
  host.className = Sheets.length || ui.page !== "today" ? "" : ui.plan ? "plan" : "sky";
  if (host.parentNode !== layer()) layer().appendChild(host);
  while (host.childElementCount > 2) host.firstElementChild.remove();
  let t = 0,
    el;
  const close = () => {
    clearTimeout(t);
    if (!el.isConnected) return;
    el.classList.add("out");
    setTimeout(() => el.remove(), 160);
  };
  const arm = () => {
    clearTimeout(t);
    t = setTimeout(close, o.ms || (o.undo || o.action ? 7000 : 3200));
  };
  const btn = o.undo
    ? [
        "Undo",
        () => {
          const x = Store.undo(o.undo);
          if (x && x.blocked)
            setTimeout(() => toast("That has changed since. Press Ctrl+Z to step back one change at a time."), 0);
          else if (x && x.kept) setTimeout(() => toast(KEPT), 0);
          else say(x ? "Undone" : "Nothing to undo");
        },
      ]
    : o.action;
  el = VDOM.make(
    h(
      "div",
      {
        class: "toast " + (o.cls || ""),
        onmouseenter: () => clearTimeout(t),
        onmouseleave: arm,
        onfocusin: () => clearTimeout(t),
        onfocusout: arm,
      },
      h("span", text),
      btn &&
        h(
          "button",
          {
            class: "btn sm",
            onclick: () => {
              btn[1]();
              close();
            },
          },
          btn[0],
        ),
    ),
  );
  host.appendChild(el);
  arm();
  return { close };
}
/* Every delete goes through here, so every delete can be undone */
const remove = (label, fn) => {
  const x = act(label, fn);
  if (x) toast(label, { undo: x });
  return x;
};
const KEPT = "That was changed in another tab since, so it stays as it is.";
const undoLast = () => {
  const x = Store.undo();
  if (x && x.kept) {
    toast(KEPT);
    return;
  }
  toast(x ? `Undid: ${x.label}` : "Nothing to undo", x ? { action: ["Redo", () => Store.redo()] } : {});
};

