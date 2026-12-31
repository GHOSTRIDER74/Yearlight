/* CHECKS: sentences, and the quick log */
Tests.add(({ T, group, reset, say1 }) => {
  group("Sentences from the brief", () => {
    reset();
    say1(
      "06:30",
      "gym at 7, deep work 9 to 12, call mom after lunch, read 30 min before bed",
      "gym 07:00-08:00; deep work 09:00-12:00; call mom 14:00-14:15; read 22:30-23:00",
    );
    say1(
      "06:30",
      "standup 9:30am for 15m, lunch with Sam 1pm, dentist at 4:15",
      "standup 09:30-09:45; lunch with sam 13:00-14:00; dentist 16:15-16:45",
    );
    say1("06:30", "call mom and dad at 6pm", "call mom and dad 18:00-18:15");
    say1("06:30", "gym at 7 and deep work at 9", "gym 07:00-08:00; deep work 09:00-09:30");
    say1("06:30", "dinner with dad at 8", "dinner with dad 20:00-21:00");
    say1("17:00", "gym at 7", "gym 19:00-20:00");
    say1(
      "10:10",
      "write report for 2 hours, gym, groceries 20 min",
      "write report 10:15-12:15; gym 12:15-13:15; groceries 13:15-13:35",
    );
  });

  group("More sentences", () => {
    reset();
    say1("06:30", "tomorrow gym at 7, deep work 9 to 12", "gym 07:00-08:00 on Dec 31; deep work 09:00-12:00 on Dec 31");
    say1("06:30", "friday dentist at 3", "dentist 15:00-15:30 on Jan 1");
    say1("06:30", "jan 5 dentist at 4", "dentist 16:00-16:30 on Jan 5");
    say1("06:30", "every weekday standup at 9:30", "standup 09:30-10:00, every weekday");
    say1("06:30", "gym every monday at 6pm", "gym 18:00-19:00, every Mon");
    say1(
      "06:30",
      "every mon, wed and fri gym at 7, read before bed",
      "gym 07:00-08:00, every Mon, Wed and Fri; read 22:30-23:00",
    );
    say1("17:00", "gym at 11", "gym 11:00-12:00 (passed)");
    say1("10:10", "essay 10 to 11", "essay 10:00-11:00");
    say1("10:10", "deep work 9 to 12", "deep work 09:00-12:00");
    say1("10:10", "essay 8 to 9", "essay 20:00-21:00");
    say1("06:30", "party 9 to 1", "party 21:00-24:00 (cut)");
    say1("06:30", "party 9pm to 1am", "party 21:00-24:00 (cut)");
    say1("06:30", "sleep 11pm to 7am", "sleep 23:00-24:00 (cut, night)");
    say1("06:30", "shift 22:00 to 06:00", "shift 22:00-24:00 (cut)");
    say1("06:30", "nap 1pm to 2pm", "nap 13:00-14:00");
    say1("06:30", "10 to 2 workshop", "workshop 10:00-14:00");
    say1("06:30", "meeting at noon", "meeting 12:00-12:30");
    say1("06:30", "movie at 9", "movie 21:00-21:30");
    say1("06:30", "half past 7 yoga", "yoga 07:30-08:00");
    say1("06:30", "read 20 pages at 9", "read 20 pages 09:00-09:30");
    say1("06:30", "run 5k at 7", "run 5k 07:00-07:30");
    say1("06:30", "1:1 with Sara at 3", "1:1 with sara 15:00-15:30");
    say1(
      "06:45",
      "gym at 7 then breakfast at 8:30 then emails for 45 min",
      "gym 07:00-08:00; breakfast 08:30-09:30; emails 09:30-10:15",
    );
    say1("06:30", "lunch with Sam at 12, call mom after lunch", "lunch with sam 12:00-13:00; call mom 13:00-13:15");
    say1("09:05", "deep work until 12", "deep work 09:15-12:00");
    say1("06:30", "write for 1h30", "write 06:30-08:00");
    say1("22:50", "read", "read later (full)");
    say1("06:30", "buy stamps later", "buy stamps later");
    say1("06:30", "review notes", "review notes 08:00-08:30", { busy: [{ start: 390, end: 480, title: "x" }] });
    T(
      "A full day says so in the words of that day",
      () => {
        const ctx = { ...parseCtx(D.today()), busy: () => [{ start: 0, end: 1440, title: "x" }] };
        return ["read", "read tomorrow"].map(x => Parser.note(Parser.parse(x, ctx)[0]));
      },
      ["no free time left today", "no free time left that day"],
    );
    T(
      "Half-typed text never breaks it",
      () => {
        for (const s of [
          "",
          " ",
          ",,,",
          "and",
          "at 7",
          "25:99",
          "every",
          "7 to",
          "before bed",
          "gym ".repeat(100),
          "1 ".repeat(200),
          "at ".repeat(130),
          "🌌",
        ])
          Parser.parse(s, parseCtx(D.today()));
        return "fine";
      },
      "fine",
    );
  });

  group("Quick log", () => {
    reset();
    const q = (text, want) =>
      T(
        text,
        () => {
          const r = quickLog(text, []);
          return !r.ok
            ? r.hint
            : r.kind === "run"
              ? r.hint
              : `${r.name}: ${r.sets.map(s => (s.w ? `${U.num(s.w)} x ${s.r}` : `${s.r} reps`)).join(", ")}`;
        },
        want,
      );
    q("bench 80x5", "Bench press: 80 x 5");
    q("bench 80x5x3", "Bench press: 80 x 5, 80 x 5, 80 x 5");
    q("squat 100 5,5,4", `${EX.squat.name}: 100 x 5, 100 x 5, 100 x 4`);
    q("pull ups 12", `${EX.pullup.name}: 12 reps`);
    q("run 5k 24:39", "5 km in 24:39, 4:56 /km");
    q("bench 80", "Add reps, like bench 80 x 5");
    q("bench 3x5 @ 80", "Bench press: 80 x 5, 80 x 5, 80 x 5");
    q("bench 185lb x 5", "Bench press: 83.9 x 5");
    q("run 10k 1:02:30", "10 km in 1:02:30, 6:15 /km");
    q("run 5k", "Add the time, like run 5k 24:39");
    q("bench", "Add the weight and reps, like bench 80 x 5");
  });
});
