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

