/* ---- frame ---- */
const navBtn = ([id, label]) =>
  h(
    "button",
    { class: "nav", key: id, "aria-current": ui.page === id ? "page" : null, onclick: () => go(id) },
    icon(id),
    h("span", label),
    id === "focus" && S().timers.focus && h("i", { class: "live" }),
  );
const NOTICE = {
  reload: ["Reload", () => location.reload()],
  export: ["Export a copy", () => exportNow()],
  raw: [
    "Download the damaged data",
    n => download(`planner-2027-damaged-${D.today()}.txt`, Store.raw(n.key) || "", "text/plain"),
  ],
  keep: [
    "Save a copy of the data",
    n => download(`planner-2027-newer-${D.today()}.txt`, Store.raw(n.key) || "", "text/plain"),
  ],
};
const titleBar = () => DESK && h("div", { id: "bar", key: "bar" }); /* in the app, the strip the window is moved by */
function notices() {
  return Store.notices.map(n =>
    h(
      "div",
      { class: "notice glass", role: "alert", key: "n" + n.id },
      h("span", { style: "flex:1;min-width:240px" }, n.text),
      NOTICE[n.act] && h("button", { class: "btn sm", onclick: () => NOTICE[n.act][1](n) }, NOTICE[n.act][0]),
      h("button", { class: "btn sm quiet", onclick: () => Store.dropNotice(n.id) }, "Dismiss"),
    ),
  );
}
function ribbon() {
  if (Clock.bad)
    return h(
      "div",
      { class: "ribbon" },
      `The ?now= date could not be read, so this is the real time, on a copy of your data. Write it like ?now=${D.today()}T20:00`,
    );
  if (MODE === "real") return null;
  const leave = h("a", { class: "btn sm", href: location.pathname }, "Open my planner");
  const again =
    MODE === "demo" &&
    h(
      "button",
      {
        class: "btn sm",
        onclick: () => {
          loadDemo();
          toast("The sample is fresh again");
        },
      },
      "Start over",
    );
  const text =
    MODE === "demo"
      ? `Sample data, set in ${D.MON[D.parts(D.today())[1] - 1]} ${D.parts(D.today())[0]}`
      : MODE === "test"
        ? "Self-test, on its own storage"
        : `Clock set to ${D.short(D.today())}, ${D.parts(D.today())[0]}, ${D.time(Clock.min())}, on a copy of your data`;
  return h("div", { class: "ribbon", role: "note" }, h("span", { class: "num" }, text), again, leave);
}
function shell() {
  const on = PAGES.filter(p => Pages[p[0]]),
    tabs = on.filter(p => ["today", "workout", "habits", "focus"].includes(p[0])),
    more = on.filter(p => !tabs.includes(p));
  return h(
    "div",
    { key: "shell" },
    titleBar(),
    h(
      "nav",
      { class: "side glass", "aria-label": "Pages" },
      on.filter(p => p[0] !== "settings").map(navBtn),
      h("div", { class: "grow", key: "grow" }),
      h(
        "button",
        {
          class: "nav",
          key: "find",
          title: "Jump anywhere, log anything (Ctrl K)",
          "aria-haspopup": "dialog",
          onclick: () => Cmd.show(),
        },
        icon("search"),
        h("span", "Ctrl K"),
      ),
      on.filter(p => p[0] === "settings").map(navBtn),
    ),
    h(
      "main",
      { id: "main", class: "main" },
      ribbon(),
      h("div", { class: "stack", style: Store.notices.length ? "margin-bottom:14px" : "" }, notices()),
      Pages[ui.page] && h("div", { key: "p-" + ui.page, class: "page p-" + ui.page }, Pages[ui.page].view()),
    ),
    h(
      "nav",
      { class: "tabs glass", "aria-label": "Pages" },
      tabs.map(([id, label]) =>
        h(
          "button",
          { key: id, "aria-current": ui.page === id ? "page" : null, onclick: () => go(id) },
          icon(id),
          h("span", label),
        ),
      ),
      h(
        "button",
        {
          key: "more",
          "aria-haspopup": "menu",
          "aria-expanded": "false",
          "aria-current": more.some(p => p[0] === ui.page) ? "page" : null,
          onclick: e =>
            menu(
              e.currentTarget,
              [{ label: "Jump or log", icon: "search", run: () => Cmd.show() }].concat(
                more.map(([id, label]) => ({ label, icon: id, run: () => go(id) })),
              ),
            ),
        },
        icon("more"),
        h("span", "More"),
      ),
    ),
  );
}
function firstRun() {
  const start = name => {
    act(
      "Welcome",
      t => {
        t.set("profile", "name", name);
        t.set("profile", "created", D.today());
      },
      { undo: false },
    );
    Store.save();
    Store.snapshot();
    route(true);
  };
  if (Store.frozen)
    return h(
      "main",
      { key: "first", class: "first", id: "main" },
      h(
        "div",
        { class: "stack", style: "width:min(620px,100%);gap:20px;margin-top:-14vh" },
        h("h1", { class: "title", tabindex: -1 }, "This copy is too old"),
        notices(),
      ),
      titleBar(),
    );
  return h(
    "main",
    { key: "first", class: "first", id: "main" },
    h(
      "form",
      {
        onsubmit: e => {
          e.preventDefault();
          start(e.currentTarget.elements.who.value.trim().slice(0, 60));
        },
      },
      h("h1", { class: "title", tabindex: -1 }, "What should I call you?"),
      h(
        "div",
        { class: "glass bar-in" },
        h("input", {
          class: "field",
          name: "who",
          "aria-label": "Your name",
          placeholder: "Your name",
          autocomplete: "given-name",
          maxlength: 60,
          ref: el => el.focus(),
        }),
        h("button", { class: "btn primary", type: "submit" }, "Start"),
      ),
      h(
        "p",
        `Everything you write stays ${Desk ? "on this computer" : "in this browser, on this device"}. Nothing is sent anywhere.`,
      ),
      Desk && Desk.offers(),
    ),
    titleBar(),
  );
}

/* ---- files ---- */
function download(name, data, type) {
  const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type })),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 20000);
}
const saved = text => {
  if (!Desk) toast(text);
}; /* the app says it by itself, once the file is really there */
const exportNow = () => {
  download(`planner-2027-${D.today()}.json`, Store.exportText(), "application/json");
  saved("Exported a copy to your downloads");
};
