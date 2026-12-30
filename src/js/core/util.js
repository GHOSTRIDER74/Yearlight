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
