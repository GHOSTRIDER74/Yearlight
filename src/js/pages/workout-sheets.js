/* ---- sheets: exercise picker, custom exercise, plates, plan ---- */
function pickEx(title2, done) {
  let q = "";
  const s = sheet(title2, me => {
    const n = norm(q),
      list = allEx()
        .filter(
          e =>
            !n ||
            n.split(" ").every(w =>
              norm(
                [e.name]
                  .concat(
                    e.alias || [],
                    e.main.map(m => Figure.MUSCLES[m].label),
                  )
                  .join(" "),
              )
                .split(" ")
                .some(v => v.startsWith(w)),
            ),
        )
        .sort((a, b) => (a.name < b.name ? -1 : 1));
    return h(
      "div",
      { class: "stack" },
      h("input", {
        class: "field",
        type: "search",
        "aria-label": "Search exercises",
        placeholder: "Search by name or muscle",
        "data-focus": true,
        oninput: e => {
          q = e.currentTarget.value;
          me.draw();
        },
      }),
      h(
        "div",
        { class: "picks" },
        list.map(e =>
          h(
            "button",
            {
              key: e.id,
              onclick: () => {
                me.close();
                done(e.id);
              },
            },
            h("span", { style: "font-weight:500" }, e.name),
            h("small", e.main.map(m => Figure.MUSCLES[m].label).join(", ")),
          ),
        ),
        !list.length && h("p", { class: "muted", style: "padding:14px" }, "Nothing matches. Create it below."),
      ),
      h(
        "button",
        {
          class: "btn",
          onclick: () => {
            me.close();
            customEx(q, done);
          },
        },
        icon("plus"),
        q.trim() ? `Create "${q.trim().slice(0, 40)}"` : "Create an exercise",
      ),
    );
  });
  return s;
}
function customEx(name, done) {
  const f = { name: cap(name.trim()), type: "machine", m: {} };
  let err = "";
  /* What was missing is being filled in, so the message goes */
  const fixed = () => {
    if (!err) return;
    err = "";
    s.draw();
  };
  const s = sheet("New exercise", me =>
    h(
      "form",
      {
        class: "stack",
        style: "gap:14px",
        onsubmit: e => {
          e.preventDefault();
          const main = Object.keys(f.m).filter(m => f.m[m] === 1),
            side = Object.keys(f.m).filter(m => f.m[m] === 2);
          err = !f.name.trim() ? "Give the exercise a name." : !main.length ? "Pick at least one main muscle." : "";
          if (err) {
            me.draw();
            return;
          }
          const id = "x" + uid();
          act(`Created ${f.name}`, t => t.set("exercises", id, { id, name: f.name.trim(), type: f.type, main, side }));
          me.close();
          done(id);
        },
      },
      h(
        "label",
        { class: "lab" },
        "Name",
        h("input", {
          class: "field",
          value: f.name,
          maxlength: 80,
          "data-focus": true,
          oninput: e => {
            f.name = e.currentTarget.value;
            fixed();
          },
        }),
      ),
      h(
        "div",
        { class: "lab kinds" },
        "How it is loaded",
        seg(
          "How it is loaded",
          f.type,
          [
            ["barbell", "Barbell"],
            ["dumbbell", "Dumbbell"],
            ["machine", "Machine"],
            ["bodyweight", "Bodyweight"],
          ],
          v => {
            f.type = v;
            me.draw();
          },
        ),
      ),
      h(
        "div",
        { class: "lab" },
        "Muscles. Press once for main, twice for helping (counts half).",
        h(
          "div",
          { class: "mchips" },
          Object.keys(Figure.MUSCLES).map(m =>
            h(
              "button",
              {
                type: "button",
                class: "m" + (f.m[m] || 0),
                "aria-label": `${Figure.MUSCLES[m].label}, ${["not used", "main", "helping"][f.m[m] || 0]}`,
                onclick: () => {
                  f.m[m] = ((f.m[m] || 0) + 1) % 3;
                  err = "";
                  me.draw();
                },
              },
              Figure.MUSCLES[m].label + (f.m[m] === 2 ? " ½" : ""),
            ),
          ),
        ),
      ),
      err && h("p", { class: "err", role: "alert" }, err),
      h("div", { class: "row" }, h("span", { class: "sp" }), h("button", { class: "btn primary" }, "Create exercise")),
    ),
  );
}
function plateSheet(kg) {
  let w = kg ? +U.num(kg) : U.w === "lb" ? 135 : 60,
    b = Math.round(U.fromKg(S().settings.bar) * 100) / 100;
  sheet("Plate calculator", me => {
    const p = plateMath(w, b, U.w),
      max = U.w === "lb" ? 45 : 25,
      plate = x =>
        h(
          "span",
          { class: "pt", style: { height: 46 + 78 * Math.sqrt(x / max) + "px", width: (x < 5 ? 17 : 24) + "px" } },
          x >= 5 ? String(x) : "",
        ),
      group = p.side.reduce((o, x) => {
        o[x] = (o[x] || 0) + 1;
        return o;
      }, {});
    return h(
      "div",
      { class: "stack", style: "gap:14px" },
      h(
        "div",
        { class: "grid2" },
        h(
          "label",
          { class: "lab" },
          `Weight on the bar, ${U.w}`,
          h("input", {
            class: "field num",
            type: "number",
            inputmode: "decimal",
            min: 0,
            step: U.w === "lb" ? 5 : 2.5,
            value: w,
            "data-focus": true,
            oninput: e => {
              const v = parseFloat(e.currentTarget.value);
              w = isFinite(v) ? clamp(v, 0, 2000) : 0;
              me.draw();
            },
          }),
        ),
        h(
          "div",
          { class: "lab" },
          "Empty bar",
          choice(
            "Empty bar",
            b,
            [...new Set((U.w === "lb" ? [45, 35, 25] : [20, 15, 10]).concat(b))]
              .sort((x, y) => y - x)
              .map(x => ({ v: x, label: `${x} ${U.w}` })),
            v => {
              b = v;
              me.draw();
            },
          ),
        ),
      ),
      h(
        "div",
        { class: "barbell", role: "img", "aria-label": "Drawing of the loaded bar" },
        h("span", { class: "rod", style: "width:22px" }),
        p.side.slice().reverse().map(plate),
        h("span", { class: "rod", style: "width:110px;height:7px" }),
        p.side.map(plate),
        h("span", { class: "rod", style: "width:22px" }),
      ),
      h(
        "p",
        { class: "num", style: "font-size:16px;text-align:center", role: "status" },
        w < b
          ? `The empty bar already weighs ${b} ${U.w}.`
          : p.side.length
            ? `Each side: ${Object.keys(group)
                .map(Number)
                .sort((x, y) => y - x)
                .map(x => (group[x] > 1 ? `${group[x]} × ${x}` : String(x)))
                .join(", ")}`
            : "Just the bar",
      ),
      p.off > 0.01 &&
        w >= b &&
        h(
          "p",
          { class: "muted num", style: "text-align:center" },
          `That makes ${U.trim(p.made, 2)} ${U.w}, the closest you can load below ${U.trim(w, 2)}.`,
        ),
    );
  });
}
const STARTER = { 1: "pull", 2: "run", 3: "legs", 4: "rest", 5: "push", 6: "run", 7: "rest" };
