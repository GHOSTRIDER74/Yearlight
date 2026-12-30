/* ==================================================================
   JOURNAL: one entry a day, search, a month ago
   ================================================================== */
const MOODS = ["Rough", "Low", "Okay", "Good", "Great"],
  ENERGY = ["Empty", "Low", "Steady", "High", "Full"];
const MOUTH = [
  "M8.300 16.300c1-1.700 2.200-2.400 3.700-2.400s2.700.7 3.700 2.400",
  "M8.700 15.700c1-.9 2.100-1.300 3.300-1.300s2.300.4 3.300 1.300",
  "M8.700 15.100h6.600",
  "M8.500 14.300c1 1.100 2.100 1.600 3.500 1.600s2.500-.5 3.500-1.600",
  "M7.900 13.700h8.200c-.5 2.200-2.100 3.500-4.100 3.500s-3.600-1.300-4.100-3.500z",
];
const inkLine = (d, w) => h("path", { d, "stroke-width": w || null });
const glyph = (...c) =>
  h(
    "svg",
    {
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": 1.7,
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
    },
    c,
  );
const face = n =>
  glyph(
    inkLine("M12 3.200a8.800 8.800 0 1 0 0 17.600 8.800 8.800 0 0 0 0-17.600z"),
    inkLine("M9 9.900v.01M15 9.900v.01", 2.4),
    inkLine(MOUTH[n - 1]),
  );
const power = n =>
  glyph(
    [0, 1, 2, 3, 4].map(i =>
      h("path", { d: `M${4 + i * 4} 19V${15.5 - i * 2.8}`, "stroke-width": 2.6, "stroke-opacity": i < n ? 1 : 0.26 }),
    ),
  );
const entry = k => dayRec(k).journal || null;
const setEntry = (k, key, v, o) =>
  act(
    "Journal",
    t => {
      const j = { ...(entry(k) || {}) };
      if (v === null || (typeof v === "string" && !v.trim())) delete j[key];
      else j[key] = v;
      if (Object.keys(j).some(x => x !== "at")) t.set("days", k, "journal", { ...j, at: j.at || Clock.ms() });
      else t.del("days", k, "journal");
    },
    o,
  );

const needle = q => {
  const w = q
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map(x => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return w.length
    ? {
        all: w.map(x => new RegExp(x, "i")),
        any: new RegExp(
          w
            .slice()
            .sort((a, b) => b.length - a.length)
            .join("|"),
          "gi",
        ),
      }
    : null;
};
const marked = (text, n) => {
  if (!n) return [text];
  const out = [];
  let i = 0;
  for (const m of text.matchAll(n.any)) {
    if (m.index > i) out.push(text.slice(i, m.index));
    out.push(h("mark", m[0]));
    i = m.index + m[0].length;
  }
  out.push(text.slice(i));
  return out;
};
/* The part of a long text around the first match */
const snippet = (text, n) => {
  const s = text.replace(/\s+/g, " ").trim(),
    at = n ? s.search(new RegExp(n.any.source, "i")) : -1,
    from = at > 70 ? s.indexOf(" ", at - 60) + 1 : 0;
  return (from ? "… " : "") + s.slice(from, from + 220) + (s.length > from + 220 ? " …" : "");
};
const journalFind = (q, mood) => {
  const n = needle(q || "");
  return Object.keys(S().days)
    .filter(k => {
      const j = S().days[k].journal;
      if (!j || (mood && j.mood !== mood)) return false;
      if (!n) return true;
      const hay = `${j.highlight || ""} ${j.text || ""} ${D.long(k)}`;
      return n.all.every(r => r.test(hay));
    })
    .sort()
    .reverse();
};
/* The same date last month, or the nearest entry within three days of it */
const monthAgo = k => {
  let [y, m, d] = D.parts(k);
  if (--m < 1) {
    m = 12;
    y--;
  }
  const last = D.monthEnd(y, m),
    at = D.add(last, Math.min(d, D.dayNum(last)) - D.dayNum(last));
  return (
    [0, -1, 1, -2, 2, -3, 3]
      .map(i => D.add(at, i))
      .find(x => {
        const j = entry(x);
        return j && (j.text || j.highlight);
      }) || null
  );
};

const picker = (label, names, draw1, value, pick) =>
  h(
    "fieldset",
    { class: "pick5" },
    h("legend", label),
    h(
      "div",
      names.map((n, i) =>
        h(
          "button",
          {
            type: "button",
            "aria-pressed": String(value === i + 1),
            "aria-label": `${label}: ${n}`,
            onclick: () => pick(value === i + 1 ? null : i + 1),
          },
          draw1(i + 1),
          h("span", n),
        ),
      ),
    ),
  );
const feel = j => [
  j.mood && h("span", { class: "feel", title: "Mood" }, face(j.mood), MOODS[j.mood - 1]),
  j.energy && h("span", { class: "feel", title: "Energy" }, power(j.energy), `${ENERGY[j.energy - 1]} energy`),
];

Pages.journal = {
  enter() {
    ui.jmore = 30;
  },
  view() {
    const today = D.today(),
      k = ui.day > today ? today : ui.day,
      j = entry(k) || {},
      q = ui.jq || "",
      n = needle(q),
      found = journalFind(q, ui.jmood),
      list = found.filter(x => x !== k || q || ui.jmood),
      ago = monthAgo(k),
      a = ago && entry(ago),
      any = Object.values(S().days).some(d => d.journal);
    return [
      h(
        "div",
        { class: "head", key: "head" },
        h("h1", { class: "title", tabindex: -1 }, k === today ? "Journal" : D.rel(k)),
        h("span", { class: "aside" }, k === today ? D.long(k) : ""),
        h(
          "div",
          { class: "right" },
          ib("left", "The day before", () => go("journal", D.add(k, -1)), "solid"),
          k < today && ib("right", "The day after", () => go("journal", D.add(k, 1)), "solid"),
          k < today && h("button", { class: "btn sm", onclick: () => go("journal") }, "Today"),
        ),
      ),
      h(
        "div",
        { class: "j-grid", key: "grid" },
        h(
          "section",
          { class: "card glass j-edit", key: "e" + k, "aria-label": `Entry for ${D.long(k)}` },
          h(
            "div",
            { class: "j-feel" },
            picker("Mood", MOODS, face, j.mood, v => setEntry(k, "mood", v)),
            picker("Energy", ENERGY, power, j.energy, v => setEntry(k, "energy", v)),
          ),
          h(
            "label",
            { class: "lab" },
            "Highlight",
            h("input", {
              class: "field",
              value: j.highlight || "",
              maxlength: 1000,
              placeholder: "The one thing worth keeping from this day",
              autocomplete: "off",
              oninput: e => setEntry(k, "highlight", e.currentTarget.value, typing1("jh" + k)),
            }),
          ),
          h(
            "label",
            { class: "lab grow1" },
            "Notes",
            h("textarea", {
              class: "field",
              rows: 12,
              maxlength: 100000,
              value: j.text || "",
              placeholder: "What happened, what you noticed, what you want to remember",
              oninput: e => setEntry(k, "text", e.currentTarget.value, typing1("jt" + k)),
            }),
          ),
          h("p", { class: "muted small" }, "Saved as you type."),
        ),
        h(
          "div",
          { class: "w-col" },
          a &&
            h(
              "section",
              { class: "card glass", key: "ago", "aria-label": "A month ago" },
              h("div", { class: "card-h" }, h("h2", "A month ago"), h("span", { class: "r" }, D.long(ago))),
              h(
                "button",
                { class: "ago", onclick: () => go("journal", ago) },
                a.highlight && h("b", a.highlight),
                a.text && h("p", snippet(a.text)),
                h("span", { class: "feels muted small" }, feel(a)),
              ),
            ),
          OnThisDay(k),
          h(
            "section",
            { class: "card glass", key: "past", "aria-label": "Past entries" },
            h(
              "div",
              { class: "stack" },
              h("input", {
                class: "field",
                type: "search",
                "aria-label": "Search your journal",
                placeholder: "Search your journal",
                value: q,
                oninput: e => {
                  ui.jq = e.currentTarget.value;
                  ui.jmore = 30;
                  render();
                },
              }),
              h(
                "div",
                { class: "row wrap", style: "gap:8px" },
                h(
                  "div",
                  { class: "seg faces", role: "group", "aria-label": "Show one mood" },
                  h(
                    "button",
                    {
                      type: "button",
                      "aria-pressed": String(!ui.jmood),
                      onclick: () => {
                        ui.jmood = null;
                        render();
                      },
                    },
                    "All",
                  ),
                  MOODS.map((m, i) =>
                    h(
                      "button",
                      {
                        type: "button",
                        "aria-pressed": String(ui.jmood === i + 1),
                        "aria-label": m,
                        title: m,
                        onclick: () => {
                          ui.jmood = ui.jmood === i + 1 ? null : i + 1;
                          render();
                        },
                      },
                      face(i + 1),
                    ),
                  ),
                ),
                h(
                  "span",
                  { class: "muted small num", role: "status" },
                  q || ui.jmood ? plural(found.length, "entry", "entries") : "",
                ),
              ),
              list.length
                ? h(
                    "ul",
                    { class: "entries" },
                    list.slice(0, ui.jmore || 30).map(d => {
                      const e = entry(d);
                      return h(
                        "li",
                        { key: d },
                        h(
                          "button",
                          { "aria-current": d === k ? "date" : null, onclick: () => go("journal", d) },
                          h(
                            "span",
                            { class: "row small muted" },
                            h("span", marked(D.long(d), n)),
                            h("span", { class: "sp" }),
                            e.mood &&
                              h(
                                "i",
                                { class: "fc", title: MOODS[e.mood - 1] },
                                face(e.mood),
                                h("span", { class: "sr" }, MOODS[e.mood - 1]),
                              ),
                          ),
                          e.highlight && h("b", marked(e.highlight, n)),
                          e.text && h("p", marked(snippet(e.text, n), n)),
                        ),
                      );
                    }),
                  )
                : h(
                    "p",
                    { class: "muted", style: "padding:8px 2px 4px;text-wrap:pretty" },
                    q || ui.jmood
                      ? "Nothing matches. Try fewer words, or all moods."
                      : any
                        ? "Earlier entries will be listed here."
                        : "Start with a mood and one line about today. Entries collect here, and you can search them.",
                  ),
              list.length > (ui.jmore || 30) &&
                h(
                  "button",
                  {
                    class: "btn sm",
                    onclick: () => {
                      ui.jmore = (ui.jmore || 30) + 30;
                      render();
                    },
                  },
                  `Show ${Math.min(30, list.length - (ui.jmore || 30))} more`,
                ),
            ),
          ),
        ),
      ),
    ];
  },
};
