/* CHECKS: what the page says about new versions. The app's side has its own tests in desktop/test/. */
Tests.add(({ T, group, at, reset }) => {
  /* Stands in for the app and writes down what the page asks of it */
  const fake = (state = {}, news = null) => {
    const said = [],
      a = {
        version: APP_VERSION,
        news,
        said,
        state: { auto: false, how: "install", state: "idle", found: "", last: 0, share: 0, error: "", ...state },
        ask: what => {
          said.push(what);
          return Promise.resolve(true);
        },
        auto: on => {
          said.push(`auto ${on}`);
          a.state.auto = on;
        },
      };
    Updates.pretend(a);
    return a;
  };
  const drawn = v => {
      const el = document.createElement("div");
      VDOM.render(el, v);
      return el;
    },
    card = () => drawn(Updates.card()),
    press = (el, name) => {
      const b = [...el.querySelectorAll("button")].find(
        x => (x.getAttribute("aria-label") || x.textContent).trim() === name,
      );
      if (!b) return "no such button";
      b.click();
      return true;
    },
    buttons = el => [...el.querySelectorAll("button")].map(b => b.getAttribute("aria-label") || b.textContent.trim()),
    open = () => Sheets.map(s => s.el.querySelector("h2").textContent),
    /* The queue only moves while nobody is typing */
    turn = () => {
      if (document.activeElement) document.activeElement.blur();
      Updates.turn();
    },
    clear = () => {
      for (const s of Sheets.slice()) s.close();
      Updates.pretend(null);
    };

  group("New versions", () => {
    at("2027-03-10", "10:00");
    reset();
    clear();
    T(
      "In a browser: only the version and what is new, and nothing to check with",
      () => {
        const el = card();
        Updates.start();
        turn();
        return [el.textContent.includes(`Version ${APP_VERSION}`), buttons(el), open()];
      },
      [true, ["What's new"], []],
    );
    T("The news of this version exist", NEWS[0].version === APP_VERSION && NEWS.every(n => n.items.length > 0), true);
    T(
      "Only what is newer than the last version counts as news, compared as numbers",
      ["1.0.0", "1.10.0", "2.0.0", "10.0.0"].map(v => Updates.since(v).some(n => n.version === "2.0.0")),
      [true, true, false, false],
    );

    let a = fake();
    T(
      "In the app: a check by hand, and a switch that is off",
      () => {
        const el = card();
        return [
          press(el, "Check for updates"),
          a.said,
          el.querySelector("[role=switch]").getAttribute("aria-checked"),
          el.textContent.includes("Not checked yet"),
        ];
      },
      [true, ["check"], "false", true],
    );
    a = fake({ auto: null });
    T("Not asked yet is off too", () => card().querySelector("[role=switch]").getAttribute("aria-checked"), "false");
    T(
      "The switch turns it on",
      () => {
        press(card(), "Check for updates by itself");
        return a.said;
      },
      ["auto true"],
    );
    fake({ last: D.ms("2027-03-09", 615) });
    T("Says when it last looked", () => card().textContent.includes("Last checked yesterday, 10:15 AM"), true);

    a = fake({ found: "2.1.0" });
    T(
      "The installed app updates with one click",
      () => {
        const el = card();
        return [el.textContent.includes("Version 2.1.0 is out"), press(el, "Update now"), a.said];
      },
      [true, true, ["install"]],
    );
    a = fake({ found: "2.1.0", how: "page" });
    T(
      "The portable app and Linux open the download page instead",
      () => {
        const el = card();
        return [press(el, "Update now"), press(el, "Open the download page"), a.said];
      },
      ["no such button", true, ["page"]],
    );
    a = fake({ found: "2.1.0", state: "downloading", share: 0.42 });
    T(
      "While it downloads: how far it is, a way to stop, and no second start",
      () => {
        const el = card();
        return [
          el.textContent.includes("42%"),
          press(el, "Update now"),
          press(el, "Stop"),
          a.said,
          [...el.querySelectorAll("button")].find(b => b.textContent === "Check for updates").disabled,
        ];
      },
      [true, "no such button", true, ["stop"], true],
    );
    fake({ found: "2.1.0", error: "That did not work." });
    T(
      "After a failure: the reason, and it can be tried again",
      () => {
        const el = card();
        return [el.querySelector("[role=alert]").textContent, buttons(el).includes("Update now")];
      },
      ["That did not work.", true],
    );
    a = fake({
      error: "GitHub gave an answer that the app did not understand. Try again later, or open the download page.",
    });
    T(
      "A failed check that speaks of the download page has a button for it",
      () => [press(card(), "Open the download page"), a.said],
      [true, ["page"]],
    );
    a = fake({ found: "2.1.0", how: "blocked", error: "This computer does not let the app start it." });
    T(
      "A computer that refuses gets the download page, and is told which file to open",
      () => {
        const el = card();
        return [
          el.textContent.includes("Yearlight-Setup-2.1.0.exe"),
          el.textContent.includes("cannot replace itself"),
          press(el, "Update now"),
          press(el, "Open the download page"),
          a.said,
        ];
      },
      [true, false, "no such button", true, ["page"]],
    );
    clear();
  });

  group("Updating with the keyboard", async () => {
    at("2027-03-10", "10:00");
    reset();
    clear();
    const was = ui.page,
      a = fake({ found: "2.1.0" });
    ui.page = "settings";
    draw();
    const find = name => [...document.querySelectorAll("#main button")].find(b => b.textContent.trim() === name),
      hear = async more => {
        a.state = { ...a.state, ...more };
        Updates.hear({ type: "update", view: a.state });
        await new Promise(done => setTimeout(done, 50));
        const e = document.activeElement;
        return e === document.body ? "nothing" : e.textContent.trim();
      };
    find("Update now").focus();
    T("Update now hands the focus to Stop", await hear({ state: "downloading", share: 0.1 }), "Stop");
    T("It stays there while the download goes on", await hear({ share: 0.5 }), "Stop");
    T("Installing leaves it inside the card", await hear({ state: "installing" }), "What's new");
    T("After a failure it can be reached again", await hear({ state: "idle", error: "No." }), "What's new");
    find("Update now").focus();
    await hear({ state: "downloading", error: "" });
    T("Stop hands it back to Update now", await hear({ state: "idle" }), "Update now");
    find("Check for updates").focus();
    T(
      "Check for updates keeps it while it looks, and does not start twice",
      [await hear({ state: "checking" }), find("Check for updates").click(), a.said, await hear({ state: "idle" })],
      ["Check for updates", undefined, [], "Check for updates"],
    );
    document.activeElement.blur();
    T("Without the focus in the card nothing is taken", await hear({ state: "checking" }), "nothing");
    ui.page = was;
    clear();
    draw();
  });

  group("After an update, and the one question", () => {
    /* A test page without a real browser has no dialogs of its own */
    const dialog = HTMLDialogElement.prototype,
      bare = !dialog.showModal;
    if (bare)
      Object.assign(dialog, {
        showModal() {
          this.setAttribute("open", "");
        },
        close() {
          this.removeAttribute("open");
        },
      });
    at("2027-03-10", "10:00");
    reset(); /* a planner from 1 December */
    clear();
    let a = fake({ auto: null }, { from: "1.0.0", moved: true });
    Updates.start();
    T("Nothing opens while the page is still being drawn", open(), []);
    turn();
    T("What changed is shown", open(), [`Welcome to version ${APP_VERSION}`]);
    T(
      "It counts as shown at once, says that the data came across, and asks the question",
      () => {
        const t = Sheets[0].el.textContent;
        return [a.said, t.includes("copied across"), t.includes("Look for new versions by itself?")];
      },
      [["seen"], true, true],
    );
    T(
      "Yes turns it on",
      () => {
        press(Sheets[0].el, "Yes, once a day");
        return [a.said, open()];
      },
      [["seen", "auto true"], []],
    );
    turn();
    T("And nothing more follows", open(), []);

    a = fake({ auto: null });
    Updates.start();
    turn();
    T(
      "Without news it is only the question, and closing it means no",
      () => {
        const was = open();
        Sheets[0].close();
        return [was, a.said];
      },
      [["One question"], ["auto false"]],
    );
    a = fake({ auto: false }, { from: APP_VERSION, moved: false });
    Updates.start();
    turn();
    T("A version without news opens nothing", [open(), a.said], [[], ["seen"]]);
    fake({ auto: false });
    const low = document.createElement("style");
    low.textContent = "dialog.sheet { max-height: 200px !important }"; /* a small window */
    document.head.appendChild(low);
    press(card(), "What's new");
    T(
      "What's new opens at its beginning, even when it is longer than the window",
      [bare || Sheets[0].el.scrollHeight > Sheets[0].el.clientHeight, Sheets[0].el.scrollTop],
      [true, 0],
    );
    Sheets[0].close();
    low.remove();
    a = fake({ auto: false });
    Updates.start();
    turn();
    T("Somebody who said no is not asked again", [open(), a.said], [[], []]);

    a = fake({ auto: null });
    Updates.start();
    const other = sheet("Something else", () => h("p", "x"));
    turn();
    const during = open();
    other.close();
    turn();
    T("It waits until nothing else is open", [during, open()], [["Something else"], ["One question"]]);
    clear();

    reset({ profile: { name: "New", created: D.today() } });
    a = fake({ auto: null });
    Updates.start();
    turn();
    T("Not on the first day of a new planner", open(), []);
    reset({ profile: { name: "", created: null } });
    a = fake({ auto: null }, { from: "1.0.0", moved: false });
    Updates.start();
    turn();
    T("And never before it is set up", [open(), a.said], [[], ["seen"]]);
    clear();

    /* The first start of the new app, in a year after the one that was planned */
    const oldYear = () => {
      reset();
      act("x", t => t.set("days", "2026-12-31", "water", [{ ml: 500, at: 1 }]), { undo: false });
      at("2027-01-01", "10:00");
      Store.bump();
    };
    oldYear();
    a = fake({ auto: null }, { from: "1.0.0", moved: true });
    Updates.start(() => NewYear.check());
    turn();
    T("The welcome comes before the look back at the old year", open(), [`Welcome to version ${APP_VERSION}`]);
    press(Sheets[0].el, "No, thanks");
    turn();
    T("The look back follows when it is closed", [open(), a.said], [["Your 2026"], ["seen", "auto false"]]);
    clear();
    oldYear();
    a = fake({ auto: false });
    Updates.start(() => NewYear.check());
    T("Without a welcome the look back does not wait", open(), ["Your 2026"]);
    clear();
    at("2027-03-10", "10:00");
    reset();
    if (bare) {
      delete dialog.showModal;
      delete dialog.close;
    }
  });
});
