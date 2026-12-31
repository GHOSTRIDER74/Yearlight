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
    down = e !== shutBy && performance.now() - born > 400 ? e.target : null;
  }); /* not the second half of a double click, and not the press that closed a list */
  el.addEventListener("click", e => {
    if (e.target === el && down === el) s.close();
  });
  /* Runs at once, not on the later close event, so the next key pressed is not lost */
  const gone = () => {
    const i = Sheets.indexOf(s);
    if (i < 0) return;
    Sheets.splice(i, 1);
    if (el.contains($("toasts"))) layer().appendChild($("toasts"));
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
  /* Messages from before: only the newest comes along, at the bottom, so they do not cover the dialog.
     On a phone the dialog itself is at the bottom, so there they wait behind it. */
  if (!phone()) {
    const old = $("toasts");
    while (old.childElementCount > 1) old.firstElementChild.remove();
    el.appendChild(old);
    placeToasts();
  }
  const f = el.querySelector("[data-focus]");
  if (f) {
    f.focus();
    if (f.select && !phone()) f.select();
  }
  return s;
}

