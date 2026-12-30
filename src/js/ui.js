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

let openMenu = null;
function menu(anchor, items, cap) {
  if (openMenu) {
    const same = openMenu.anchor === anchor;
    openMenu.close();
    if (same) return;
  }
  const list = items.filter(Boolean),
    r = anchor.getBoundingClientRect();
  const close = back => {
    if (!openMenu) return;
    openMenu = null;
    el.remove();
    anchor.setAttribute("aria-expanded", "false");
    removeEventListener("pointerdown", out, true);
    removeEventListener("resize", close);
    if (back === true && anchor.isConnected) anchor.focus();
  };
  const out = e => {
    if (!el.contains(e.target) && !anchor.contains(e.target)) close();
  };
  const keys = e => {
    const b = [...el.querySelectorAll("button")],
      i = b.indexOf(document.activeElement),
      to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: b.length - 1 }[e.key];
    if (to !== undefined) {
      e.preventDefault();
      b[(to + b.length) % b.length].focus();
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close(true);
    } else if (e.key === "Tab") close(true);
  };
  const el = VDOM.make(
    h(
      "div",
      { class: "menu", role: "menu", onkeydown: keys },
      cap && h("div", { class: "cap" }, cap),
      list.map(x =>
        h(
          "button",
          {
            role: x.on === undefined ? "menuitem" : "menuitemradio",
            "aria-checked": x.on === undefined ? null : String(!!x.on),
            class: x.danger ? "danger" : null,
            onclick: () => {
              close(true);
              x.run();
            },
          },
          x.icon && icon(x.icon),
          h("span", x.label),
          x.on && h("span", { class: "sp" }),
          x.on && icon("check"),
        ),
      ),
    ),
  );
  layer().appendChild(el);
  anchor.setAttribute("aria-expanded", "true");
  const w = el.offsetWidth,
    ht = el.offsetHeight,
    below = r.bottom + 6 + ht < innerHeight - 8;
  el.style.left = clamp(r.right - w, 8, innerWidth - w - 8) + "px";
  el.style.top = Math.max(8, below ? r.bottom + 6 : r.top - ht - 6) + "px";
  openMenu = { close, anchor };
  addEventListener("pointerdown", out, true);
  addEventListener("resize", close);
  el.querySelector("button").focus({ preventScroll: true });
}

/* One list for every choice in the app. o: label, value, pick(v), seed (a key already typed), wide (as wide as the anchor), cap.
   opts: { v, label, sub, icon, run } or { group: "My days" } ("" is only a line). An option with run does that and leaves the value alone. */
function openList(anchor, o) {
  if (openMenu) {
    const again = openMenu.anchor === anchor;
    openMenu.close();
    if (again) return;
  }
  const rows = o.opts.filter(Boolean),
    items = rows.filter(x => x.group === undefined),
    id = "ls" + uid(),
    host = document.createElement("div"),
    parts = [{ list: [] }];
  if (!items.length) return;
  for (const x of rows)
    if (x.group !== undefined) parts.push({ name: x.group, list: [] });
    else parts[parts.length - 1].list.push(items.indexOf(x));
  let at = Math.max(
      0,
      items.findIndex(x => x.v === o.value && !x.run),
    ),
    typed = "",
    typedAt = 0;
  host.className = "pop";
  const close = back => {
    if (!openMenu || openMenu.host !== host) return;
    openMenu = null;
    host.remove();
    anchor.setAttribute("aria-expanded", "false");
    removeEventListener("pointerdown", out, true);
    removeEventListener("resize", close);
    removeEventListener("scroll", follow, true);
    if (back === true && anchor.isConnected) anchor.focus({ preventScroll: true });
  };
  const out = e => {
      if (!host.contains(e.target) && !anchor.contains(e.target)) close();
    },
    follow = e => {
      if (e.target !== host) place();
    };
  const choose = i => {
    const x = items[i];
    close(true);
    if (x.run) x.run();
    else if (x.v !== o.value) o.pick(x.v);
  };
  const move = i => {
    at = i;
    draw1();
    const el = host.querySelector(".opt.on");
    if (el) el.scrollIntoView({ block: "nearest" });
    if (i === 0) host.scrollTop = 0;
  };
  /* Typing jumps to what starts that way, then to any word that does. The same letter again steps through them. */
  const seek = ch => {
    const now = performance.now();
    typed = now - typedAt < 900 ? typed + ch.toLowerCase() : ch.toLowerCase();
    typedAt = now;
    const same = [...typed].every(c => c === typed[0]),
      q = same ? typed[0] : typed,
      turn = items.map((_, i) => (at + (same ? 1 : 0) + i) % items.length),
      low = i => items[i].label.toLowerCase();
    const hit =
      turn.find(i => low(i).startsWith(q)) ??
      turn.find(i =>
        low(i)
          .split(/[\s,]+/)
          .some((_, n, a) => a.slice(n).join(" ").startsWith(q)),
      );
    if (hit !== undefined) move(hit);
  };
  const keys = e => {
    const n = items.length,
      to = {
        ArrowDown: Math.min(at + 1, n - 1),
        ArrowUp: Math.max(at - 1, 0),
        Home: 0,
        End: n - 1,
        PageDown: Math.min(at + 7, n - 1),
        PageUp: Math.max(at - 7, 0),
      }[e.key];
    if (to !== undefined) {
      e.preventDefault();
      move(to);
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close(true);
    } else if (e.key === "Enter" || (e.key === " " && !(typed && performance.now() - typedAt < 900))) {
      e.preventDefault();
      choose(at);
    } else if (e.key === "Tab") {
      if (items[at].run) close(true);
      else choose(at);
    } /* takes it and moves on, as a form does */
    else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      seek(e.key);
    }
  };
  const row = i => {
    const x = items[i],
      sel = !x.run && x.v === o.value;
    return h(
      "div",
      {
        class: "opt" + (i === at ? " on" : "") + (x.run ? " do" : ""),
        role: "option",
        id: `${id}-${i}`,
        key: i,
        "aria-selected": String(sel),
        onpointermove: () => {
          if (at !== i) {
            at = i;
            draw1();
          }
        },
        onclick: () => choose(i),
      },
      x.icon && icon(x.icon),
      h("span", { class: "clip" }, x.label),
      x.sub && h("small", { class: "num clip" }, x.sub),
      !x.run && icon("check", "tk"),
    );
  };
  const draw1 = () =>
    VDOM.render(
      host,
      h(
        "div",
        {
          role: "listbox",
          tabindex: -1,
          "aria-label": o.label,
          "aria-activedescendant": `${id}-${at}`,
          onkeydown: keys,
        },
        o.cap && h("div", { class: "cap", key: "cap" }, o.cap),
        parts.map((p, n) =>
          p.name
            ? h(
                "div",
                { role: "group", "aria-labelledby": `${id}-g${n}`, key: "g" + n },
                h("div", { class: "cap", id: `${id}-g${n}` }, p.name),
                p.list.map(row),
              )
            : h("div", { role: "presentation", class: p.name === "" ? "sep" : null, key: "g" + n }, p.list.map(row)),
        ),
      ),
    );
  /* Below the control, or above it when there is more room there. Never past the edge of the screen. */
  const place = () => {
    if (!anchor.isConnected) {
      close();
      return;
    }
    const r = anchor.getBoundingClientRect(),
      gap = 6,
      under = innerHeight - r.bottom - gap - 8,
      over = r.top - gap - 8;
    if (r.bottom < 0 || r.top > innerHeight) {
      close(true);
      return;
    }
    const top = host.scrollTop;
    host.style.maxHeight = "none";
    host.style.width = o.wide ? Math.max(r.width, 210) + "px" : "auto";
    const full = Math.min(host.offsetHeight, 440),
      up = full > under && over > under,
      ht = Math.min(full, Math.max(120, up ? over : under)),
      w = host.offsetWidth;
    host.style.maxHeight = ht + "px";
    host.classList.toggle("up", up);
    host.style.left = clamp(o.wide ? r.left : r.right - w, 8, Math.max(8, innerWidth - w - 8)) + "px";
    host.style.top = Math.max(8, up ? r.top - gap - ht : r.bottom + gap) + "px";
    host.scrollTop = top;
  };
  draw1();
  layer().appendChild(host);
  openMenu = { close, anchor, host };
  anchor.setAttribute("aria-expanded", "true");
  place();
  addEventListener("pointerdown", out, true);
  addEventListener("resize", close);
  addEventListener("scroll", follow, true);
  host.firstChild.focus({ preventScroll: true });
  if (o.seed) seek(o.seed);
  else move(at);
}
/* The control that opens it: looks like a field, and says its label and its value */
const choice = (label, value, opts, pick, p = {}) => {
  const list = opts.filter(Boolean),
    now = list.find(x => x.group === undefined && !x.run && x.v === value),
    show = now ? now.label : p.none || "Choose",
    open = (el, seed) => openList(el, { label, value, opts: list, pick, seed, wide: true });
  return h(
    "button",
    {
      type: "button",
      class: "field choice",
      "aria-haspopup": "listbox",
      "aria-expanded": "false",
      "aria-label": `${label}, ${show}`,
      ...(p.key ? { key: p.key } : {}),
      onclick: e => open(e.currentTarget),
      onkeydown: e => {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          open(e.currentTarget);
        } else if (e.key.length === 1 && e.key !== " ") {
          e.preventDefault();
          open(e.currentTarget, e.key);
        }
      },
    },
    h("span", { class: "clip" }, show),
    icon("down", "chev"),
  );
};

function sheet(title, view, o = {}) {
  /* o: wide, bare (no heading, title is only read out), closed() */
  const el = document.createElement("dialog"),
    id = "sh" + uid(),
    back = document.activeElement,
    spot =
      back && back.selectionStart !== null && back.selectionStart !== undefined
        ? [back.selectionStart, back.selectionEnd]
        : null,
    born = performance.now();
  let down = null;
  el.className = "sheet" + (o.wide ? " wide" : "") + (o.bare ? " bare" : "");
  if (o.bare) el.setAttribute("aria-label", title);
  else el.setAttribute("aria-labelledby", id);
  const s = {
    el,
    close() {
      if (el.open) el.close();
      gone();
    },
    draw() {
      VDOM.render(
        el,
        h(
          "div",
          { class: "sheet-in" },
          !o.bare &&
            h(
              "div",
              { class: "sheet-h" },
              h("h2", { id }, typeof title === "function" ? title() : title),
              h("button", { class: "ib", "aria-label": "Close", onclick: () => s.close() }, icon("x")),
            ),
          view(s),
        ),
      );
    },
  };
  el.addEventListener("pointerdown", e => {
    down = performance.now() - born > 400 ? e.target : null;
  }); /* not the second half of a double click */
  el.addEventListener("click", e => {
    if (e.target === el && down === el) s.close();
  });
  /* Runs at once, not on the later close event, so the next key pressed is not lost */
  const gone = () => {
    const i = Sheets.indexOf(s);
    if (i < 0) return;
    Sheets.splice(i, 1);
    layer().appendChild($("toasts"));
    el.remove();
    if (o.closed) o.closed();
    render();
    if (!back || !back.isConnected) return;
    if (document.activeElement === back)
      back.blur(); /* the browser may have focused it while the page was still inert, and then keys go nowhere */
    back.focus({ preventScroll: true });
    if (spot && back.setSelectionRange) back.setSelectionRange(...spot);
  };
  el.addEventListener("cancel", e => {
    if (e.target === el) {
      e.preventDefault();
      s.close();
    }
  });
  el.addEventListener("close", gone);
  document.body.appendChild(el);
  s.draw();
  Sheets.push(s);
  el.showModal();
  el.appendChild($("toasts"));
  const f = el.querySelector("[data-focus]");
  if (f) {
    f.focus();
    if (f.select && !phone()) f.select();
  }
  return s;
}

/* ---- shared pieces ---- */
const ib = (name, label, onclick, cls = "", p = {}) =>
  h("button", { type: "button", class: "ib " + cls, "aria-label": label, title: label, onclick, ...p }, icon(name));
const tick = (on, label, onclick, p = {}) =>
  h(
    "button",
    {
      type: "button",
      class: "tick" + (p.skip ? " skip" : ""),
      role: "checkbox",
      "aria-checked": String(!!on),
      "aria-label": label,
      onclick,
      disabled: !!p.off,
      ...(p.key ? { key: p.key } : {}),
    },
    icon(p.skip && !on ? "minus" : "check"),
  );
const seg = (label, value, opts, pick) =>
  h(
    "div",
    { class: "seg", role: "group", "aria-label": label },
    opts.map(([v, text]) =>
      h("button", { type: "button", "aria-pressed": String(v === value), onclick: () => pick(v) }, text),
    ),
  );
const toggle = (label, on, flip) =>
  h("button", {
    type: "button",
    class: "switch",
    role: "switch",
    "aria-checked": String(!!on),
    "aria-label": label,
    onclick: () => flip(!on),
  });
const bar = (x, label) =>
  h(
    "div",
    {
      class: "bar" + (x >= 1 ? " full" : ""),
      role: "progressbar",
      "aria-label": label,
      "aria-valuemin": 0,
      "aria-valuemax": 100,
      "aria-valuenow": Math.round(clamp(x, 0, 1) * 100),
    },
    h("i", { style: { width: clamp(x, 0, 1) * 100 + "%" } }),
  );
const days7 = (value, flip) =>
  h(
    "div",
    { class: "days7", role: "group", "aria-label": "Days of the week" },
    D.DAY.map((n, i) =>
      h(
        "button",
        { type: "button", "aria-label": n, "aria-pressed": String(value.includes(i + 1)), onclick: () => flip(i + 1) },
        n[0],
      ),
    ),
  );
const title = (text, ...rest) => h("div", { class: "head" }, h("h1", { class: "title", tabindex: -1 }, text), rest);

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
      "The ?now= date could not be read, so this is the real time, on a copy of your data. Write it like ?now=2027-01-03T20:00",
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
      ? "Sample data, set in June 2027"
      : MODE === "test"
        ? "Self-test, on its own storage"
        : `Clock set to ${D.short(D.today())}, ${D.time(Clock.min())}, on a copy of your data`;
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
