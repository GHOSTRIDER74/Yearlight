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

