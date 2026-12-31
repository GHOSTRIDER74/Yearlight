let openMenu = null;
let shutBy = null; /* the press that closed a list or a menu: it does nothing else, so a dialog below stays open */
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
    if (el.contains(e.target) || anchor.contains(e.target)) return;
    shutBy = e;
    close();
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
      if (host.contains(e.target) || anchor.contains(e.target)) return;
      shutBy = e;
      close();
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

