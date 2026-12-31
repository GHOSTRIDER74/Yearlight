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
  placeToasts();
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
  document.body.dataset.page = ui.page; /* the sky is veiled on every page but Today */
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
/* Where they stand: on Today in the open sky, or beside the plan. In a dialog on a phone above it, if there is room.
   Asked again at every drawing, because the page or the dialog may have changed under a message. */
const placeToasts = () => {
  const host = $("toasts"),
    box = host.closest("dialog"),
    put = cls => host.className !== cls && (host.className = cls);
  if (!box) return put(ui.page !== "today" ? "" : ui.plan ? "plan" : "sky");
  if (!phone() || !host.childElementCount) return put("");
  put("top"); /* measured like this, because at its end the dialog grows by the room for the message */
  if (box.getBoundingClientRect().top < host.offsetHeight + 20) put("");
};
let said = ""; /* the last thing a toast said, for the quick-add box */
let newest = null; /* the last message without a button: { text, el, arm, close } */
function toast(text, o = {}) {
  said = text;
  const host = $("toasts");
  if (host.parentNode !== layer()) {
    host.textContent = ""; /* those from before the dialog have been left behind it, see sheet() */
    layer().appendChild(host);
  }
  /* The same words again: the message that is there stays longer, and is read out once more */
  if (newest && newest.text === text && newest.el === host.lastElementChild && !newest.el.matches(".out")) {
    if (!o.undo && !o.action) {
      newest.arm();
      say(text);
      return { close: newest.close };
    }
  }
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
  placeToasts();
  newest = btn ? null : { text, el, arm, close };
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
