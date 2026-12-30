"use strict";
/* ==================================================================
   UTIL: a tiny virtual DOM, icons and helpers
   Everything typed by the user reaches the page through text nodes or
   element properties. There is no innerHTML anywhere in this file.
   ================================================================== */
const SVGNS = "http://www.w3.org/2000/svg";
const QS = new URLSearchParams(location.search);
/* The Windows and Linux app opens this same page and puts a bridge around it, window.desk. In a browser DESK is null. */
const DESK = location.protocol === "app:" && window.desk ? window.desk : null;
const MODE = QS.has("test")
  ? "test"
  : QS.has("demo")
    ? "demo"
    : DESK && QS.has("quick")
      ? "quick"
      : QS.has("now")
        ? "clock"
        : "real";

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const clone = x => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
const sum = (a, f = x => x) => a.reduce((n, x) => n + f(x), 0);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;
const cap = s => (s ? s[0].toUpperCase() + s.slice(1) : s);
const isObj = x => !!x && typeof x === "object" && !Array.isArray(x);
const byOrder = (a, b) => (a.order || 0) - (b.order || 0) || (a.id < b.id ? -1 : 1);
const listText = a => (a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]);

function h(t, p, ...c) {
  if (p === undefined || p === null) p = {};
  else if (typeof p !== "object" || Array.isArray(p) || p.$v) {
    c.unshift(p);
    p = {};
  }
  const kids = [];
  const flat = a => {
    for (const x of a) {
      if (Array.isArray(x)) flat(x);
      else if (x === null || x === undefined || x === false || x === true) kids.push("");
      else kids.push(x.$v ? x : String(x));
    }
  };
  flat(c);
  return { $v: 1, t, p, k: p.key, c: kids };
}
const VDOM = (() => {
  const late = [];
  const skip = new Set(["key", "ref", "upd", "opaque"]);
  function setProp(el, k, v, old, svg) {
    if (skip.has(k)) return;
    if (k[0] === "o" && k[1] === "n") {
      const n = k.toLowerCase();
      if (n in el) {
        el[n] = v || null;
        return;
      }
      const on = el._on || (el._on = {}); /* focusin and focusout have no property, so they need a listener */
      if (!(n in on))
        el.addEventListener(n.slice(2), e => {
          if (on[n]) on[n].call(el, e);
        });
      on[n] = v || null;
      return;
    }
    if (k === "class") {
      svg ? el.setAttribute("class", v || "") : (el.className = v || "");
      return;
    }
    if (k === "style") {
      if (typeof v === "string") {
        el.style.cssText = v;
        return;
      }
      if (isObj(old)) for (const s in old) if (!v || !(s in v)) el.style.removeProperty(s);
      for (const s in v || {})
        if (v[s] === null || v[s] === undefined) el.style.removeProperty(s);
        else el.style.setProperty(s, v[s]);
      return;
    }
    if (k === "value") {
      const str = x => (x === null || x === undefined ? "" : String(x)),
        s = str(v);
      if (el.value === s) return;
      if (document.activeElement !== el || el.tagName === "SELECT") {
        el.value = s;
        return;
      }
      if (str(old) === s || el.value !== str(old)) return; /* their own typing is ahead of what is stored */
      const at = el.selectionStart,
        end = at === null || at === el.value.length;
      el.value = s;
      if (at !== null) el.setSelectionRange(end ? s.length : at, end ? s.length : at);
      return;
    }
    if (!svg && (k === "checked" || k === "disabled" || k === "readOnly" || k === "indeterminate")) {
      el[k] = !!v;
      return;
    }
    if (v === null || v === undefined || (v === false && !k.startsWith("aria-"))) el.removeAttribute(k);
    else el.setAttribute(k, v === true && !k.startsWith("aria-") ? "" : String(v));
  }
  function make(v, svg) {
    if (typeof v === "string") return document.createTextNode(v);
    svg = svg || v.t === "svg";
    const el = svg ? document.createElementNS(SVGNS, v.t) : document.createElement(v.t);
    for (const k in v.p) if (k !== "value") setProp(el, k, v.p[k], undefined, svg);
    if (!v.p.opaque) for (const c of v.c) el.appendChild(make(c, svg));
    if ("value" in v.p) {
      el.value = v.p.value === null || v.p.value === undefined ? "" : v.p.value;
    }
    if (v.p.ref) late.push(() => v.p.ref(el));
    if (v.p.upd) late.push(() => v.p.upd(el, true));
    return el;
  }
  const same = (a, b) =>
    typeof a === "string"
      ? typeof b === "string"
      : typeof b !== "string" && a.t === b.t && a.k === b.k && !!a.p.opaque === !!b.p.opaque;
  function patch(el, a, b, svg) {
    if (a === b) return el; /* a memoised drawing that has not changed */
    if (typeof b === "string") {
      if (a !== b) el.nodeValue = b;
      return el;
    }
    svg = svg || b.t === "svg";
    for (const k in a.p) if (!(k in b.p) && k !== "value") setProp(el, k, undefined, a.p[k], svg);
    for (const k in b.p) if (k !== "value" && a.p[k] !== b.p[k]) setProp(el, k, b.p[k], a.p[k], svg);
    if (!b.p.opaque) kids(el, a.c, b.c, svg);
    if ("value" in b.p) setProp(el, "value", b.p.value, a.p.value, svg);
    if (b.p.upd) late.push(() => b.p.upd(el, false));
    return el;
  }
  function kids(el, A, B, svg) {
    const nodes = Array.from(el.childNodes),
      used = new Array(A.length).fill(false),
      keyed = new Map();
    A.forEach((v, i) => {
      if (typeof v !== "string" && v.k !== undefined) keyed.set(v.k, i);
    });
    const out = B.map((v, i) => {
      let j = -1;
      if (typeof v !== "string" && v.k !== undefined) {
        const m = keyed.get(v.k);
        if (m !== undefined && !used[m] && same(A[m], v)) j = m;
      } else if (i < A.length && !used[i] && same(A[i], v)) j = i;
      if (j < 0) return make(v, svg);
      used[j] = true;
      return patch(nodes[j], A[j], v, svg);
    });
    nodes.forEach((n, i) => {
      if (!used[i]) el.removeChild(n);
    });
    let held = null; /* moving a node takes the focus from it, so it is given back */
    out.forEach((n, i) => {
      const at = el.childNodes[i];
      if (at === n) return;
      if (!held && n.parentNode === el && n.contains(document.activeElement)) held = document.activeElement;
      el.insertBefore(n, at || null);
    });
    if (held && document.activeElement !== held) held.focus({ preventScroll: true });
  }
  const flush = () => {
    const q = late.splice(0);
    for (const f of q) f();
  };
  return {
    render(host, v) {
      if (host._v && same(host._v, v)) patch(host.firstChild, host._v, v);
      else {
        while (host.firstChild) host.removeChild(host.firstChild);
        host.appendChild(make(v));
      }
      host._v = v;
      flush();
    },
    make(v) {
      const n = make(v);
      flush();
      return n;
    },
  };
})();

/* Icons: 24 unit box, 1.7 stroke, round caps, drawn by hand */
const ICON = {
  today: [
    "M12 7.6a4.4 4.4 0 1 0 0 8.8 4.4 4.4 0 0 0 0-8.8z",
    "M12 2.6v2M12 19.4v2M2.6 12h2M19.4 12h2M5.4 5.4l1.4 1.4M17.2 17.2l1.4 1.4M18.6 5.4l-1.4 1.4M6.8 17.2l-1.4 1.4",
  ],
  week: [
    "M5.6 5h12.8A1.9 1.9 0 0 1 20.3 7v11.200a1.9 1.9 0 0 1-1.900 1.900H5.600a1.900 1.900 0 0 1-1.900-1.900V7A1.900 1.900 0 0 1 5.600 5z",
    "M3.700 9.700h16.600M8 3v3.400M16 3v3.400",
  ],
  workout: [
    "M7.300 6.600v10.800M16.700 6.600v10.800M4 9.200v5.600M20 9.200v5.600M7.300 12h9.400M2.300 12H4M20 12h1.700",
  ],
  habits: ["M12 3.400a8.600 8.600 0 1 0 8.600 8.600", "M8.400 11.600l3.300 3.300L20.400 5.600"],
  goals: ["M2.800 19.600L9.400 9l3.500 5.200 2.300-3.200 6 8.600z", "M9.400 9V3.400l4.400 1.800-4.400 1.900"],
  focus: [
    "M12 6.200a7.400 7.400 0 1 0 0 14.800 7.400 7.400 0 0 0 0-14.800z",
    "M12 9.900v3.900l2.300 1.500M9.700 2.900h4.600M12 2.900v3.300M18.300 6.300l1.400 1.400",
  ],
  journal: [
    "M6.900 3.400h10.400A1.700 1.700 0 0 1 19 5.100v13.800a1.700 1.700 0 0 1-1.700 1.700H6.900A1.900 1.900 0 0 1 5 18.700V5.300a1.900 1.900 0 0 1 1.900-1.900z",
    "M8.700 3.400v17.200M11.900 8h3.900M11.900 11.400h3.900",
  ],
  year: [
    "M12 3.200l1.700 5.100 5.300.200-4.200 3.200 1.500 5.100-4.300-3-4.300 3 1.500-5.100L5 8.500l5.300-.200z",
    "M4.200 18.800v.01M19.900 18.200v.01M20.400 3.900v.01",
  ],
  settings: [
    "M4 8h8.400M17.400 8H20M4 16h2.600M11.600 16H20",
    "M14.900 5.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5zM9.100 13.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5z",
  ],
  more: ["M5.500 12v.01M12 12v.01M18.500 12v.01"],
  plus: ["M12 5v14M5 12h14"],
  minus: ["M5.500 12h13"],
  check: ["M5 12.600l4.600 4.600L19.200 7.400"],
  x: ["M6.400 6.400l11.200 11.200M17.600 6.400L6.400 17.600"],
  trash: ["M4.500 7h15M9.500 7V4.600h5V7M6.700 7l.9 12.700h8.800L17.300 7M10.200 10.700v5.500M13.800 10.700v5.500"],
  left: ["M14.500 5.800L8.300 12l6.200 6.200"],
  right: ["M9.500 5.800l6.200 6.200-6.200 6.200"],
  down: ["M6 9.500l6 6 6-6"],
  up: ["M6 14.500l6-6 6 6"],
  play: ["M8 5.200l10.500 6.800L8 18.800z"],
  pause: ["M8.500 5.500v13M15.500 5.500v13"],
  stop: ["M7 7h10v10H7z"],
  undo: ["M8.500 5L4.600 8.900l3.900 3.900", "M4.900 8.900h9.200a5.200 5.200 0 0 1 0 10.400H9"],
  search: ["M10.700 4.300a6.400 6.400 0 1 0 0 12.800 6.400 6.400 0 0 0 0-12.800zM15.400 15.400l4.600 4.600"],
  clock: ["M12 3.700a8.300 8.300 0 1 0 0 16.600 8.300 8.300 0 0 0 0-16.600z", "M12 7.600V12l3 1.900"],
  repeat: [
    "M17 3.300l2.900 2.900L17 9.100",
    "M4.200 11.300V10a3.800 3.800 0 0 1 3.800-3.800h11.600M7 20.700l-2.900-2.900L7 14.900",
    "M19.800 12.700V14a3.800 3.800 0 0 1-3.800 3.800H4.400",
  ],
  expand: ["M13.800 4.200h6v6M19.500 4.500l-6.400 6.400M10.200 19.800h-6v-6M4.500 19.500l6.400-6.400"],
  late: ["M4 6.500l5.400 5.500L4 17.500M12 6.500l5.400 5.500L12 17.500M20.400 6v12"],
  drop: ["M12 3.400c3.300 4 5.700 6.900 5.700 10.300a5.700 5.700 0 0 1-11.400 0c0-3.400 2.400-6.300 5.700-10.300z"],
  tray: [
    "M4.300 13.300L6.700 5h10.600l2.400 8.300v4.500a1.700 1.700 0 0 1-1.700 1.700H6a1.700 1.700 0 0 1-1.700-1.700z",
    "M4.300 13.300h4.500l1.300 2.400h3.800l1.300-2.400h4.500",
  ],
  link: [
    "M10 14l4-4M8.600 11.300l-2.500 2.500a3.700 3.700 0 0 0 5.200 5.200l2.500-2.500M15.400 12.700l2.500-2.500a3.700 3.700 0 0 0-5.200-5.200l-2.500 2.500",
  ],
  rain: [
    "M7.200 14.300a3.900 3.900 0 0 1 .3-7.800 5 5 0 0 1 9.500 1.300 3.300 3.300 0 0 1-.4 6.500",
    "M8.800 17l-1 2.700M12.600 15.500l-1.500 4.200M16.200 17l-1 2.700",
  ],
  wind: [
    "M3.400 9.300h10.500a2.500 2.500 0 1 0-2.300-3.500M3.400 13h14.700a2.600 2.600 0 1 1-2.400 3.600M3.400 16.700h6.500a1.900 1.900 0 1 1-1.800 2.600",
  ],
  route: [
    "M6 15.700a2.300 2.300 0 1 0 0 4.600 2.300 2.300 0 0 0 0-4.600zM18 3.700a2.300 2.300 0 1 0 0 4.600 2.300 2.300 0 0 0 0-4.600z",
    "M8.300 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.700",
  ],
  noise: ["M3.500 12h1.800l1.600-5 2.600 11 2.700-13 2.600 12 1.900-6.500 1.200 1.500h2.600"],
  bell: ["M6 16.700V11a6 6 0 0 1 12 0v5.700l1.500 1.500h-15zM10.200 20.600h3.600"],
  down2: ["M12 4v11.500M7.200 11l4.800 4.700 4.800-4.700M4.800 20h14.400"],
  up2: ["M12 16V4.500M7.200 9L12 4.300 16.800 9M4.800 20h14.400"],
  moon: ["M19.500 14.200A8 8 0 0 1 9.800 4.500a8 8 0 1 0 9.700 9.700z"],
  spark: ["M12 4c.7 4.900 3.100 7.300 8 8-4.900.7-7.300 3.100-8 8-.7-4.900-3.100-7.300-8-8 4.900-.7 7.300-3.100 8-8z"],
  edit: [
    "M4.500 19.500l1-4.200L16.200 4.600a1.900 1.900 0 0 1 2.700 0l.5.5a1.900 1.900 0 0 1 0 2.700L8.700 18.500z",
    "M14.300 6.500l3.200 3.200",
  ],
  copy: ["M9 8.500h9.500v11.200H9z", "M6 15.500V4.300h9.500"],
  plates: ["M2.500 12h19M6.300 5.500v13M9.300 7.800v8.400M17.700 5.500v13M14.700 7.800v8.400"],
  skip: ["M5.500 6l8.500 6-8.500 6zM18 6v12"],
  image: ["M4 5.500h16v13H4z", "M4 15.800l4.600-4.600 4 4 2.600-2.600 4.800 4.600M15.500 9v.01"],
  bolt: ["M13 3.500L5.500 13.700h5.200L10.300 20.500 18.500 10h-5.400z"],
};
const icon = (name, cls) =>
  h(
    "svg",
    {
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": name === "more" ? 2.6 : 1.7,
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
      class: cls || null,
    },
    ICON[name].map(d => h("path", { d })),
  );
