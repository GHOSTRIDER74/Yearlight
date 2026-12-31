/* CHECKS: calendar files. The samples are written by hand the way Google, Outlook and Apple write theirs. */
Tests.add(({ T, group, at, reset }) => {
  const file = (lines, prodid = "-//Test//EN") =>
    ["BEGIN:VCALENDAR", "VERSION:2.0", `PRODID:${prodid}`, ...lines, "END:VCALENDAR", ""].join("\r\n");
  const event = (...l) => ["BEGIN:VEVENT", ...l, "END:VEVENT"];
  const NY = "America/New_York",
    IN = "Asia/Kolkata",
    DE = "Europe/Berlin";
  const read = (text, zone = IN, o = {}) => Ics.read(text, { zone, today: D.today(), allDay: 420, past: false, ...o });
  const bring = (text, zone, o) => {
    const r = read(text, zone, o);
    CalendarFiles.bring(r.events, "Imported");
    return r;
  };
  const line = b =>
    `${b.day.slice(5)} ${D.hhmm(b.start)}-${b.end === 1440 ? "24:00" : D.hhmm(b.end)}${b.done ? " done" : ""}`;
  const seen = (a, b, title) =>
    D.range(a, b)
      .flatMap(k => blocksOn(k))
      .filter(x => !title || x.title === title)
      .map(line);
  const everything = (a, b) =>
    D.range(a, b).flatMap(k => blocksOn(k).map(x => `${line(x)} ${x.title}${x.sent ? " sent" : ""}`));
  const states = (text, zone, o) => read(text, zone, o).events.map(e => CalendarFiles.plan(e).state);
  const size = () => [Object.keys(S().blocks).length, Object.keys(S().repeats).length];
  const start = (day = "2027-01-04") => {
    at(day, "08:00");
    reset();
  };
  const one = (...l) => file(event("UID:u1", "SUMMARY:X", ...l));

  group("Calendar files made to do harm", () => {
    start();
    const zone = (n, rule) =>
      ["BEGIN:VTIMEZONE", "TZID:Odd"]
        .concat(
          ...Array.from({ length: n }, (_, i) => [
            "BEGIN:STANDARD",
            `DTSTART:20200101T0${i % 10}0000`,
            "TZOFFSETFROM:+0100",
            `TZOFFSETTO:+0${i % 9}00`,
            `RRULE:${rule}`,
            "END:STANDARD",
          ]),
        )
        .concat("END:VTIMEZONE");
    const text = z =>
        file([
          ...z,
          ...event("UID:odd", "SUMMARY:Odd", "DTSTART;TZID=Odd:20270105T090000", "RRULE:FREQ=DAILY"),
          ...event("UID:fine", "SUMMARY:Fine", "DTSTART:20270105T090000Z"),
        ]),
      t0 = performance.now(),
      got = [zone(400, "FREQ=DAILY"), zone(20, "FREQ=DAILY;COUNT=900000")].map(z => {
        const r = read(text(z));
        return [r.events.map(e => e.title), r.skipped.map(x => x.why)];
      });
    T("A time zone with endless clock changes is left out, and the rest comes in", got, [
      [["Fine"], ["Its time zone is too long to work out"]],
      [["Fine"], ["Its time zone is too long to work out"]],
    ]);
    T("and it does not hold the page up", performance.now() - t0 < 5000, true);
    bring(
      file([
        ...event("UID:constructor@yearlight", "SUMMARY:A", "DTSTART:20270105T090000Z"),
        ...event("UID:__proto__@yearlight", "SUMMARY:B", "DTSTART:20270106T090000Z", "RRULE:FREQ=DAILY"),
      ]),
    );
    T("An id that is a word of the language is only a name", size(), [1, 1]);
  });

  /* ---- samples ---- */
  const GOOGLE = [
    "BEGIN:VCALENDAR",
    "PRODID:-//Google Inc//Google Calendar 70.9054//EN",
    "VERSION:2.0",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:Work",
    "X-WR-TIMEZONE:America/New_York",
    "BEGIN:VTIMEZONE",
    "TZID:America/New_York",
    "X-LIC-LOCATION:America/New_York",
    "BEGIN:DAYLIGHT",
    "TZOFFSETFROM:-0500",
    "TZOFFSETTO:-0400",
    "TZNAME:EDT",
    "DTSTART:19700308T020000",
    "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU",
    "END:DAYLIGHT",
    "BEGIN:STANDARD",
    "TZOFFSETFROM:-0400",
    "TZOFFSETTO:-0500",
    "TZNAME:EST",
    "DTSTART:19701101T020000",
    "RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU",
    "END:STANDARD",
    "END:VTIMEZONE",
    "BEGIN:VEVENT",
    "DTSTART;TZID=America/New_York:20270104T090000",
    "DTEND;TZID=America/New_York:20270104T091500",
    "RRULE:FREQ=WEEKLY;BYDAY=FR,MO,TH,TU,WE",
    "EXDATE;TZID=America/New_York:20270118T090000",
    "DTSTAMP:20261230T120000Z",
    "UID:standup123@google.com",
    "SEQUENCE:0",
    "STATUS:CONFIRMED",
    "SUMMARY:Stand-up\\, team A\\; daily",
    "DESCRIPTION:Join: https://meet.google.com/abc\\nBring notes, and this line is lo",
    " ng enough to be folded",
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    "SUMMARY:Not this name",
    "TRIGGER:-P0DT0H10M0S",
    "END:VALARM",
    "END:VEVENT",
    "BEGIN:VEVENT",
    "DTSTART;TZID=America/New_York:20270107T110000",
    "DTEND;TZID=America/New_York:20270107T111500",
    "DTSTAMP:20261230T120000Z",
    "UID:standup123@google.com",
    "RECURRENCE-ID;TZID=America/New_York:20270106T090000",
    "SUMMARY:Stand-up moved",
    "END:VEVENT",
    "BEGIN:VEVENT",
    "DTSTART:20270105T150000Z",
    "DTEND:20270105T160000Z",
    "UID:single1@google.com",
    "SUMMARY:Call",
    "END:VEVENT",
    "BEGIN:VEVENT",
    "DTSTART;VALUE=DATE:20270110",
    "DTEND;VALUE=DATE:20270113",
    "UID:trip@google.com",
    "SUMMARY:Trip",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
  const OUTLOOK = [
    "BEGIN:VCALENDAR",
    "PRODID:-//Microsoft Corporation//Outlook 16.0 MIMEDIR//EN",
    "VERSION:2.0",
    "METHOD:PUBLISH",
    "X-MS-OLK-FORCEINSPECTOROPEN:TRUE",
    "BEGIN:VTIMEZONE",
    "TZID:W. Europe Standard Time",
    "BEGIN:STANDARD",
    "DTSTART:16011028T030000",
    "RRULE:FREQ=YEARLY;BYDAY=-1SU;BYMONTH=10",
    "TZOFFSETFROM:+0200",
    "TZOFFSETTO:+0100",
    "END:STANDARD",
    "BEGIN:DAYLIGHT",
    "DTSTART:16010325T020000",
    "RRULE:FREQ=YEARLY;BYDAY=-1SU;BYMONTH=3",
    "TZOFFSETFROM:+0100",
    "TZOFFSETTO:+0200",
    "END:DAYLIGHT",
    "END:VTIMEZONE",
    "BEGIN:VEVENT",
    "CLASS:PUBLIC",
    'DTEND;TZID="W. Europe Standard Time":20270202T113000',
    'DTSTART;TZID="W. Europe Standard Time":20270202T100000',
    'EXDATE;TZID="W. Europe Standard Time":20270216T000000',
    "PRIORITY:5",
    "RRULE:FREQ=WEEKLY;INTERVAL=2;COUNT=5;BYDAY=TU;WKST=MO",
    "SEQUENCE:0",
    "SUMMARY;LANGUAGE=de:Jour fixe",
    "UID:040000008200E00074C5B7101A82E00800000000",
    "X-MICROSOFT-CDO-BUSYSTATUS:BUSY",
    "END:VEVENT",
    "BEGIN:VEVENT",
    'DTSTART;TZID="W. Europe Standard Time":20270301T000000',
    'DTEND;TZID="W. Europe Standard Time":20270302T000000',
    "SUMMARY:Holiday",
    "UID:040000008200E00074C5B7101A82E00800000001",
    "X-MICROSOFT-CDO-ALLDAYEVENT:TRUE",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
  const APPLE = [
    "BEGIN:VCALENDAR",
    "CALSCALE:GREGORIAN",
    "PRODID:-//Apple Inc.//macOS 15.2//EN",
    "VERSION:2.0",
    "X-APPLE-CALENDAR-COLOR:#FF2968",
    "BEGIN:VEVENT",
    "CREATED:20261229T101010Z",
    "DTEND;TZID=Asia/Kolkata:20270106T013000",
    "DTSTAMP:20261229T101011Z",
    "DTSTART;TZID=Asia/Kolkata:20270105T230000",
    "LAST-MODIFIED:20261229T101010Z",
    "SEQUENCE:1",
    "SUMMARY:Night train 🚆",
    "TRANSP:OPAQUE",
    "UID:9B1D3F5E-1111-4222-8333-ABCDEFABCDEF",
    "X-APPLE-TRAVEL-ADVISORY-BEHAVIOR:AUTOMATIC",
    "END:VEVENT",
    "BEGIN:VEVENT",
    "DTSTART;VALUE=DATE:16040229",
    "DTEND;VALUE=DATE:16040301",
    "RRULE:FREQ=YEARLY",
    "SUMMARY:Leap birthday",
    "UID:birthday-1",
    "END:VEVENT",
    "BEGIN:VEVENT",
    "DTSTART;VALUE=DATE:19950310",
    "RRULE:FREQ=YEARLY",
    "SUMMARY:Birthday",
    "UID:birthday-2",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\n");

  group("Calendar files: Google, Outlook and Apple", () => {
    start();
    const g = bring(GOOGLE);
    T("Google: the name of the calendar and its three events", [g.name, g.events.length, g.skipped], ["Work", 3, []]);
    T(
      "9:00 in New York is 19:30 in India in winter. One day is left out and one has moved",
      seen("2027-01-04", "2027-01-08", "Stand-up, team A; daily").concat(
        seen("2027-01-18", "2027-01-19", "Stand-up, team A; daily"),
        seen("2027-01-04", "2027-01-09", "Stand-up moved"),
      ),
      [
        "01-04 19:30-19:45",
        "01-05 19:30-19:45",
        "01-07 19:30-19:45",
        "01-08 19:30-19:45",
        "01-19 19:30-19:45",
        "01-07 21:30-21:45",
      ],
    );
    T(
      "It moves to 18:30 when New York changes its clocks on March 14, and back after November 7",
      [
        ["2027-03-12", "2027-03-15"],
        ["2027-11-05", "2027-11-08"],
      ].flatMap(x => seen(...x, "Stand-up, team A; daily")),
      ["03-12 19:30-19:45", "03-15 18:30-18:45", "11-05 18:30-18:45", "11-08 19:30-19:45"],
    );
    T(
      "Up to the end of next year that is five real repeats, not hundreds of blocks",
      Object.values(S().repeats).map(r => `${r.type} ${r.from} ${r.until}`),
      [
        "weekdays 2027-01-04 2027-03-12",
        "weekdays 2027-03-15 2027-11-05",
        "weekdays 2027-11-08 2028-03-10",
        "weekdays 2028-03-13 2028-11-03",
        "weekdays 2028-11-06 2028-12-29",
      ],
    );
    T("A time in UTC", seen("2027-01-05", "2027-01-05", "Call"), ["01-05 20:30-21:30"]);
    T(
      "An all-day event is 15 minutes at the wake up time, on its first day only",
      [seen("2027-01-08", "2027-01-15", "Trip"), g.events[2].notes],
      [["01-10 07:00-07:15"], ["allday", "first"]],
    );
    Store.undo();
    T("One undo takes the whole import back", size(), [0, 0]);

    start();
    bring(GOOGLE, NY);
    T(
      "In New York itself the stand-up is one endless repeat at 9:00",
      [Object.values(S().repeats).map(r => `${r.type} ${r.from} ${r.until}`), seen("2031-07-01", "2031-07-01")],
      [["weekdays 2027-01-04 undefined"], ["07-01 09:00-09:15"]],
    );

    start();
    const o = bring(OUTLOOK);
    T(
      "Outlook: every second Tuesday, five times, without the day left out by its midnight, across the change on March 28",
      seen("2027-02-01", "2027-04-30", "Jour fixe"),
      ["02-02 14:30-16:00", "03-02 14:30-16:00", "03-16 14:30-16:00", "03-30 13:30-15:00"],
    );
    T(
      "Outlook's all-day event stays on its day, although midnight in Berlin is 4:30 here",
      [seen("2027-02-27", "2027-03-02", "Holiday"), o.events[1].allDay],
      [["03-01 07:00-07:15"], true],
    );

    start();
    const a = bring(APPLE);
    T(
      "Apple: an event past midnight becomes two blocks, and says so",
      [seen("2027-01-05", "2027-01-06", "Night train 🚆"), a.events[0].notes],
      [["01-05 23:00-24:00", "01-06 00:00-01:30"], ["split"]],
    );
    T(
      "Birthdays from 1604 and 1995 come once a year, and February 29 only in leap years",
      [seen("2027-01-04", "2029-12-31", "Leap birthday"), seen("2027-01-04", "2029-12-31", "Birthday")],
      [["02-29 07:00-07:15"], ["03-10 07:00-07:15", "03-10 07:00-07:15"]],
    );
  });

  group("Calendar files: time zones", () => {
    const starts = (text, zone, o) =>
      read(text, zone, { past: true, ...o }).events.flatMap(e => e.blocks.map(b => line(b)));
    start();
    const zoned = (id, t, more = []) =>
      file([...more, ...event("UID:z", "SUMMARY:Z", `DTSTART;TZID=${id}:${t}`, "DURATION:PT1H")]);
    T(
      "A floating time is the same reading of the clock everywhere",
      [IN, NY].map(z => starts(one("DTSTART:20270105T090000", "DTEND:20270105T100000"), z)[0]),
      ["01-05 09:00-10:00", "01-05 09:00-10:00"],
    );
    T(
      "Windows names, and names with a path in front",
      [
        "Eastern Standard Time",
        "India Standard Time",
        "/freeassociation.sourceforge.net/America/New_York",
        '"tzone://Microsoft/Utc"',
      ].map(id => starts(zoned(id, "20270105T090000"), "UTC")[0]),
      ["01-05 14:00-15:00", "01-05 03:30-04:30", "01-05 14:00-15:00", "01-05 09:00-10:00"],
    );
    const custom = [
      "BEGIN:VTIMEZONE",
      "TZID:Office clock",
      "BEGIN:STANDARD",
      "DTSTART:16011104T020000",
      "RRULE:FREQ=YEARLY;BYDAY=1SU;BYMONTH=11",
      "TZOFFSETFROM:-0400",
      "TZOFFSETTO:-0500",
      "END:STANDARD",
      "BEGIN:DAYLIGHT",
      "DTSTART:16010311T020000",
      "RRULE:FREQ=YEARLY;BYDAY=2SU;BYMONTH=3",
      "TZOFFSETFROM:-0500",
      "TZOFFSETTO:-0400",
      "END:DAYLIGHT",
      "END:VTIMEZONE",
    ];
    const both = t => [starts(zoned("Office clock", t, custom), "UTC")[0], starts(zoned(NY, t), "UTC")[0]];
    T(
      "A zone only the file describes gives the same hours as New York, around both changes",
      ["20270314T013000", "20270314T033000", "20271107T003000", "20271107T013000", "20271107T023000", "20270701T120000"]
        .map(both)
        .map(([x, y]) => (x === y ? x : `${x} is not ${y}`)),
      [
        "03-14 06:30-07:30",
        "03-14 07:30-08:30",
        "11-07 04:30-05:30",
        "11-07 05:30-06:30",
        "11-07 07:30-08:30",
        "07-01 16:00-17:00",
      ],
    );
    const lost = read(zoned("Moon Base", "20270105T090000"), IN);
    T(
      "An unknown zone keeps the hour as written and says so",
      [line(lost.events[0].blocks[0]), lost.events[0].notes, lost.events[0].lost],
      ["01-05 09:00-10:00", ["zone"], "Moon Base"],
    );
    T(
      "2:30 on the night it is skipped is read with the clock from before, so it is 3:30",
      starts(zoned(NY, "20270314T023000"), NY),
      ["03-14 03:30-04:30"],
    );
    start("2027-03-01");
    bring(
      file(event("UID:g", "SUMMARY:Early", `DTSTART;TZID=${NY}:20270301T023000`, "DURATION:PT30M", "RRULE:FREQ=DAILY")),
      NY,
    );
    T(
      "Daily at 2:30 is one repeat, with only the skipped night of each year different",
      [size(), seen("2027-03-13", "2027-03-15")],
      [
        [2, 1],
        ["03-13 02:30-03:00", "03-14 03:30-04:00", "03-15 02:30-03:00"],
      ],
    );
    start("2027-03-01");
    bring(
      file(
        event(
          "UID:w",
          "SUMMARY:W",
          `DTSTART;TZID=${NY}:20270301T200000`,
          "DURATION:PT1H",
          "RRULE:FREQ=WEEKLY;BYDAY=MO,WE",
        ),
      ),
    );
    T(
      "Monday and Wednesday evening in New York is Tuesday and Thursday morning in India",
      seen("2027-03-01", "2027-03-18"),
      [
        "03-02 06:30-07:30",
        "03-04 06:30-07:30",
        "03-09 06:30-07:30",
        "03-11 06:30-07:30",
        "03-16 05:30-06:30",
        "03-18 05:30-06:30",
      ],
    );
    start("2027-03-01");
    bring(
      file(event("UID:e", "SUMMARY:E", `DTSTART;TZID=${NY}:20270301T090000`, "DURATION:PT1H", "RRULE:FREQ=WEEKLY")),
      DE,
    );
    T(
      "New York from Berlin: an hour earlier only in the two weeks between the two changes, each year",
      [
        seen("2027-03-08", "2027-03-31"),
        seen("2028-03-06", "2028-03-31"),
        read(
          file(event("UID:e", "SUMMARY:E", `DTSTART;TZID=${NY}:20270301T090000`, "DURATION:PT1H", "RRULE:FREQ=WEEKLY")),
          DE,
        ).events[0].notes,
      ],
      [
        ["03-08 15:00-16:00", "03-15 14:00-15:00", "03-22 14:00-15:00", "03-29 15:00-16:00"],
        ["03-06 15:00-16:00", "03-13 14:00-15:00", "03-20 14:00-15:00", "03-27 15:00-16:00"],
        ["shift", "window"],
      ],
    );
  });

  group("Calendar files: repeat rules", () => {
    const days = (dt, rule, a, b, ...more) => {
      const r = read(one(`DTSTART:${dt}`, "DURATION:PT1H", `RRULE:${rule}`, ...more), IN);
      if (!r.events.length) return r.skipped.map(x => x.why);
      act("clear", t => {
        t.set("blocks", {});
        t.set("repeats", {});
      });
      CalendarFiles.bring(r.events, "x");
      return D.range(a, b)
        .flatMap(k => blocksOn(k))
        .map(x => x.day.slice(5))
        .join(" ");
    };
    start();
    const y = (dt, rule, ...more) => days(dt, rule, "2027-01-04", "2027-12-31", ...more);
    T(
      "Daily with an end that includes its own day",
      y("20270105T090000", "FREQ=DAILY;UNTIL=20270107T090000"),
      "01-05 01-06 01-07",
    );
    T(
      "An end one second earlier leaves that day out",
      y("20270105T090000", "FREQ=DAILY;UNTIL=20270107T085959"),
      "01-05 01-06",
    );
    T("A series that ends before it begins has no days", y("20270105T090000", "FREQ=DAILY;UNTIL=20270104T090000"), [
      "It was before today, or has no days left",
    ]);
    T("Daily, counted from before today", y("20270101T090000", "FREQ=DAILY;COUNT=6"), "01-04 01-05 01-06");
    T("Every third day", y("20270105T090000", "FREQ=DAILY;INTERVAL=3;COUNT=3"), "01-05 01-08 01-11");
    T(
      "Every second week, where the week begins matters",
      ["MO", "SU"].map(w => y("20270105T090000", `FREQ=WEEKLY;INTERVAL=2;COUNT=4;BYDAY=TU,SU;WKST=${w}`)),
      ["01-05 01-10 01-19 01-24", "01-05 01-17 01-19 01-31"],
    );
    T(
      "The 31st exists in seven months",
      y("20270131T090000", "FREQ=MONTHLY"),
      "01-31 03-31 05-31 07-31 08-31 10-31 12-31",
    );
    T("The last day of the month", y("20270131T090000", "FREQ=MONTHLY;BYMONTHDAY=-1;COUNT=3"), "01-31 02-28 03-31");
    T("The third Thursday", y("20270121T090000", "FREQ=MONTHLY;BYDAY=3TH;COUNT=3"), "01-21 02-18 03-18");
    T("The last Friday", y("20270129T090000", "FREQ=MONTHLY;BYDAY=-1FR;COUNT=3"), "01-29 02-26 03-26");
    T(
      "The last working day, as Outlook writes it",
      y("20270129T090000", "FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1;COUNT=4"),
      "01-29 02-26 03-31 04-30",
    );
    T("Friday the 13th", y("20270813T090000", "FREQ=MONTHLY;BYDAY=FR;BYMONTHDAY=13;COUNT=1"), "08-13");
    T("The fourth Thursday of November", y("20271125T090000", "FREQ=YEARLY;BYMONTH=11;BYDAY=4TH"), "11-25");
    T("The 20th Monday of the year", y("20270517T090000", "FREQ=YEARLY;BYDAY=20MO"), "05-17");
    T(
      "A start the rule does not name still counts as the first",
      y("20270105T090000", "FREQ=WEEKLY;BYDAY=WE;COUNT=3"),
      "01-05 01-06 01-13",
    );
    T(
      "Extra days and left-out days",
      y("20270105T090000", "FREQ=WEEKLY;COUNT=3", "RDATE:20270107T090000,20270105T090000", "EXDATE:20270112T090000"),
      "01-05 01-07 01-19",
    );
    T(
      "Rules it cannot follow are left out with the reason, never guessed",
      [
        "FREQ=HOURLY",
        "FREQ=DAILY;BYHOUR=9,17",
        "FREQ=YEARLY;BYWEEKNO=20",
        "FREQ=YEARLY;BYYEARDAY=100",
        "FREQ=DAILY;INTERVAL=0",
        "FREQ=WEEKLY;BYDAY=XX",
        "D1 #0",
        "FREQ=DAILY;NEWPART=1",
      ].map(r => y("20270105T090000", r)[0]),
      [
        "It repeats several times a day",
        "It repeats several times a day",
        ...Array(6).fill("It repeats by a rule this planner cannot read"),
      ],
    );
    T(
      "An hour in the rule that is the hour of the event changes nothing",
      y("20270105T090000", "FREQ=DAILY;BYHOUR=9;BYMINUTE=0;COUNT=2"),
      "01-05 01-06",
    );
    const kind = rule => {
      y("20250106T090000", rule);
      return Object.values(S().repeats).map(r => [r.type, r.days, r.from, r.until]);
    };
    T(
      "Rules the planner knows become real repeats, starting today and without an end",
      ["FREQ=DAILY", "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR", "FREQ=WEEKLY;BYDAY=SU,MO"].map(r => kind(r)[0]),
      [
        ["daily", null, "2027-01-04", null],
        ["weekdays", null, "2027-01-04", null],
        ["days", [1, 7], "2027-01-04", null],
      ],
    );
    T("An end years away stays the real end", kind("FREQ=WEEKLY;UNTIL=20300304T090000")[0], [
      "days",
      [1],
      "2027-01-04",
      "2030-03-04",
    ]);
    /* Compared with the plainest way to work it out: ask of every day whether the rule names it */
    const odd = [];
    for (const [freq, int, by] of [
      ["DAILY", 1, "MO,SA"],
      ["WEEKLY", 1, "TU,FR,SU"],
      ["WEEKLY", 3, "MO,SU"],
      ["DAILY", 5, ""],
    ])
      for (const dt of ["2026-11-29", "2027-02-26"]) {
        const names = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"],
          want = D.range("2027-01-04", "2027-12-31").filter(k => {
            const n = D.diff(dt, k),
              wk = D.diff(D.monday(dt), D.monday(k)) / 7,
              on = !by || by.includes(names[D.dow(k) - 1]);
            return k === dt || (n > 0 && on && (freq === "DAILY" ? n % int === 0 : wk % int === 0));
          });
        const got = y(dt.replace(/-/g, "") + "T090000", `FREQ=${freq};INTERVAL=${int}${by ? ";BYDAY=" + by : ""}`);
        if (got !== want.map(k => k.slice(5)).join(" ")) odd.push([freq, int, by, dt]);
      }
    T("Eight rules checked day by day over a year", odd, []);
  });

  /* Worked out by hand first. The clocks change on March 14 and November 7 in New York, on March 28 and October 31 in Berlin. */
  group("Calendar files: hard cases, worked out by hand", () => {
    const at1 = (text, zone, a = "2027-01-01", b = "2027-12-31") => {
        start("2026-12-28");
        bring(text, zone);
        return seen(a, b);
      },
      t = (...x) => x.map(k => k + " 09:00-10:00");
    T(
      "Monday and Thursday until a day, that day included",
      at1(one("DTSTART:20270308T090000", "DURATION:PT1H", "RRULE:FREQ=WEEKLY;BYDAY=MO,TH;UNTIL=20270318"), IN),
      t("03-08", "03-11", "03-15", "03-18"),
    );
    const till = u =>
      at1(one(`DTSTART;TZID=${NY}:20270311T090000`, "DURATION:PT1H", `RRULE:FREQ=DAILY;UNTIL=${u}`), NY).length;
    T(
      "Until a moment in UTC over a clock change: 9:00 in New York is 13:00 UTC by then",
      [till("20270315T130000Z"), till("20270315T125959Z")],
      [5, 4],
    );
    const days = [
      "DTSTART:20270308T090000",
      "DURATION:PT1H",
      "RRULE:FREQ=WEEKLY;COUNT=5",
      "EXDATE:20270315T090000,20270322T090000",
      "RDATE:20270317T090000",
    ];
    T(
      "Five Mondays counted, two of them left out, one Wednesday put in",
      at1(one(...days), IN),
      t("03-08", "03-17", "03-29", "04-05"),
    );
    const moved = file([
      ...event("UID:u1", "SUMMARY:X", ...days),
      ...event("UID:u1", "SUMMARY:X", "RECURRENCE-ID:20270329T090000", "DTSTART:20270330T140000", "DURATION:PT2H"),
      ...event("UID:u1", "SUMMARY:X", "RECURRENCE-ID:20270405T090000", "DTSTART:20270405T090000", "STATUS:CANCELLED"),
      ...event("UID:u1", "SUMMARY:X", "RECURRENCE-ID:20270317T090000", "DTSTART:20270317T110000", "DURATION:PT1H"),
    ]);
    T("One day moved, one cancelled, and the day that was put in changed", at1(moved, IN), [
      "03-08 09:00-10:00",
      "03-17 11:00-12:00",
      "03-30 14:00-16:00",
    ]);
    const twice = states(moved);
    bring(moved);
    T("The same file a second time: nothing new", [twice, seen("2027-01-01", "2027-12-31").length], [["same"], 3]);
    T(
      "Every Monday, but the first is a Thursday",
      at1(one("DTSTART:20270304T090000", "DURATION:PT1H", "RRULE:FREQ=WEEKLY;BYDAY=MO;COUNT=3"), IN),
      t("03-04", "03-08", "03-15"),
    );
    T(
      "All day over four days: one block on the first, and it says so",
      [
        at1(one("DTSTART;VALUE=DATE:20270501", "DTEND;VALUE=DATE:20270505"), NY),
        read(one("DTSTART;VALUE=DATE:20270501", "DTEND;VALUE=DATE:20270505")).events[0].notes,
      ],
      [["05-01 07:00-07:15"], ["allday", "first"]],
    );
    const hour = (zone, start, here) => at1(one(`DTSTART;TZID=${zone}:${start}`, "DURATION:PT1H"), here)[0];
    T(
      "Berlin from New York: 9:00 is 3:00, and 4:00 while only one of the two has changed its clocks",
      ["20270308", "20270315", "20270329", "20271025", "20271101", "20271108"].map(k => hour(DE, k + "T090000", NY)),
      [
        "03-08 03:00-04:00",
        "03-15 04:00-05:00",
        "03-29 03:00-04:00",
        "10-25 03:00-04:00",
        "11-01 04:00-05:00",
        "11-08 03:00-04:00",
      ],
    );
    T(
      "An hour that comes twice is the first one",
      [hour(NY, "20271107T013000", "UTC"), hour(DE, "20271031T023000", "UTC")],
      ["11-07 05:30-06:30", "10-31 00:30-01:30"],
    );
    T(
      "Friday evening in New York is Saturday in Apia",
      hour(NY, "20270709T200000", "Pacific/Apia"),
      "07-10 13:00-14:00",
    );
    T(
      "2:30 every day in New York, seen from UTC, over the night it is skipped",
      at1(one(`DTSTART;TZID=${NY}:20270313T023000`, "DURATION:PT30M", "RRULE:FREQ=DAILY;COUNT=3"), "UTC"),
      ["03-13 07:30-08:00", "03-14 07:30-08:00", "03-15 06:30-07:00"],
    );
    const own = (id, ...x) => [
      "BEGIN:VTIMEZONE",
      `TZID:${id}`,
      "BEGIN:STANDARD",
      "DTSTART:19701025T030000",
      "TZOFFSETFROM:+0300",
      "TZOFFSETTO:+0200",
      ...x,
      "END:STANDARD",
      "END:VTIMEZONE",
    ];
    T(
      "IST means what the file says, here Israel, and not what a browser would guess",
      at1(
        file([...own("IST"), ...event("UID:i", "SUMMARY:X", "DTSTART;TZID=IST:20270115T120000", "DURATION:PT1H")]),
        "UTC",
      ),
      ["01-15 10:00-11:00"],
    );
    T(
      "A zone of the file's own that knows Berlin's rules gives Berlin's hours all year",
      [DE, "Own zone"]
        .map(id =>
          at1(
            file([
              "BEGIN:VTIMEZONE",
              "TZID:Own zone",
              "BEGIN:STANDARD",
              "DTSTART:16010101T030000",
              "TZOFFSETFROM:+0200",
              "TZOFFSETTO:+0100",
              "RRULE:FREQ=YEARLY;INTERVAL=1;BYDAY=-1SU;BYMONTH=10",
              "END:STANDARD",
              "BEGIN:DAYLIGHT",
              "DTSTART:16010101T020000",
              "TZOFFSETFROM:+0100",
              "TZOFFSETTO:+0200",
              "RRULE:FREQ=YEARLY;INTERVAL=1;BYDAY=-1SU;BYMONTH=3",
              "END:DAYLIGHT",
              "END:VTIMEZONE",
              ...event(
                "UID:u1",
                "SUMMARY:X",
                `DTSTART;TZID=${id}:20270101T120000`,
                "DURATION:PT1H",
                "RRULE:FREQ=DAILY",
              ),
            ]),
            NY,
          ),
        )
        .map(l => [l.length, l[0], l.find(x => x.startsWith("03-20")), JSON.stringify(l).length]),
      Array(2).fill([365, "01-01 06:00-07:00", "03-20 07:00-08:00", 365 * 20 + 1]),
    );
    const rich = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Test//EN",
      "BEGIN:VEVENT",
      "UID:folded",
      "DTSTART:20270308T0900",
      " 00",
      "DTEND:20270308T100000",
      "SUMMARY:Dentist\\; upstairs\\, second door \\\\ left and then a rather long wa",
      " lk to the desk",
      "BEGIN:VALARM",
      "SUMMARY:Not the title",
      "TRIGGER:-PT10M",
      "END:VALARM",
      "END:VEVENT",
      "END:VCALENDAR",
      "",
    ];
    const name = "Dentist; upstairs, second door \\ left and then a rather long walk to the desk";
    T(
      "Folded lines and escaped signs, with either line end, a tab or a mark in front",
      ["\r\n", "\n"]
        .flatMap(e => [rich.join(e), "\ufeff" + rich.join(e).replace("wa" + e + " lk", "wa" + e + "\tlk")])
        .map(x => read(x).events.map(e => [e.title, e.blocks[0].start])),
      Array(4).fill([[name, 540]]),
    );
    /* There and back again, in zones whose clocks follow no simple rule as well */
    const setup = () => {
      start("2027-03-01");
      act("x", tx => {
        const add = (title, day, more = {}) => addBlock(tx, { title, day, start: 420, end: 480, ...more });
        add("Late, film; A\\B", "2027-03-05", { start: 1320, end: 1440 });
        const gym = add("Gym", "2027-03-01", { repeat: { type: "days", days: [1, 3] } }).split("@")[0];
        dropBlock(tx, gym + "@2027-03-10");
        putBlock(tx, gym + "@2027-03-15", { day: "2027-03-16", start: 1080, end: 1140 });
        add("Stand-up", "2027-03-02", { repeat: { type: "weekdays", until: "2027-04-03" } });
      });
    };
    setup();
    const all = () => everything("2027-03-01", "2027-06-30").sort(),
      want = all(),
      odd = [];
    for (const z of [IN, NY, DE, "Pacific/Apia", "Africa/Cairo", "Asia/Jerusalem"]) {
      setup();
      const x = Ics.write(S(), { zone: z, now: Clock.ms() }).text;
      start("2027-03-01");
      bring(x, z);
      const first = all();
      const second = states(x, z);
      bring(x, z);
      if (JSON.stringify([first, all()]) !== JSON.stringify([want, want]) || second.some(y => y !== "same"))
        odd.push(z);
    }
    T(
      "Out and in again gives the same blocks from six zones, and no doubles the second time",
      [want.length > 40, odd],
      [true, []],
    );
  });

  group("Calendar files: changes, copies and odd events", () => {
    start();
    const series = (...more) =>
      event(
        "UID:s",
        "SUMMARY:Class",
        "DTSTART:20270104T100000",
        "DTEND:20270104T110000",
        "RRULE:FREQ=DAILY;COUNT=10",
        ...more,
      );
    const change = (id, ...l) => event("UID:s", "SUMMARY:Class", `RECURRENCE-ID:${id}`, ...l);
    const v1 = file([
      ...series(),
      ...change("20270105T100000", "DTSTART:20270105T150000", "DTEND:20270105T160000"),
      ...change("20270106T100000", "DTSTART:20270106T100000", "DTEND:20270106T110000", "STATUS:CANCELLED"),
      ...change("20270107T100000", "DTSTART:20270120T100000", "DTEND:20270120T110000"),
    ]);
    bring(v1);
    const first = ["01-04 10:00-11:00", "01-05 15:00-16:00", "01-08 10:00-11:00", "01-09 10:00-11:00"];
    T("One day changed, one cancelled, one moved out", seen("2027-01-04", "2027-01-09"), first);
    T("The moved day is where it went", seen("2027-01-14", "2027-01-31"), ["01-20 10:00-11:00"]);
    const before = JSON.stringify([S().blocks, S().repeats]);
    T("The same file again finds everything unchanged", states(v1), ["same"]);
    bring(v1);
    T("And adds nothing", JSON.stringify([S().blocks, S().repeats]) === before, true);

    at("2027-01-07", "08:00");
    const rid = Object.keys(S().repeats)[0];
    act("tick", t => putBlock(t, `${rid}@2027-01-08`, { done: true }));
    T("Three days later it is still the same", states(v1), ["same"]);
    const v2 = file([
      ...series().map(l => l.replace("T100000", "T120000").replace("T110000", "T130000")),
      ...change("20270109T120000", "DTSTART:20270109T180000", "DTEND:20270109T190000"),
    ]);
    T("A new hour is shown as a change", states(v2), ["change"]);
    bring(v2);
    T(
      "The days so far and a ticked day keep their hour, later days get the new one",
      seen("2027-01-04", "2027-01-31"),
      [
        "01-04 10:00-11:00",
        "01-05 15:00-16:00",
        "01-07 12:00-13:00",
        "01-08 10:00-11:00 done",
        "01-09 18:00-19:00",
        "01-10 12:00-13:00",
        "01-11 12:00-13:00",
        "01-12 12:00-13:00",
        "01-13 12:00-13:00",
      ],
    );
    T("After that it is unchanged again", states(v2), ["same"]);
    Store.undo();
    T("One undo takes the change back", seen("2027-01-08", "2027-01-10"), [
      "01-08 10:00-11:00 done",
      "01-09 10:00-11:00",
      "01-10 10:00-11:00",
    ]);
    const gone = file(series("STATUS:CANCELLED"));
    T("A cancelled series is offered for removal", states(gone), ["remove"]);
    bring(gone);
    T("Only what is done or over stays", seen("2027-01-04", "2027-01-31"), [
      "01-04 10:00-11:00",
      "01-05 15:00-16:00",
      "01-08 10:00-11:00 done",
    ]);
    T(
      "Something cancelled that never was here is nothing",
      states(file(event("UID:n", "DTSTART:20270108T100000", "STATUS:CANCELLED"))),
      ["none"],
    );

    start();
    bring(file(series()));
    bring(file(change("20270106T100000", "DTSTART:20270106T170000", "DTEND:20270106T180000")));
    T("A file with one changed day of a series changes only that day", seen("2027-01-05", "2027-01-07"), [
      "01-05 10:00-11:00",
      "01-06 17:00-18:00",
      "01-07 10:00-11:00",
    ]);
    bring(file(change("20270106T100000", "DTSTART:20270106T170000", "STATUS:CANCELLED")));
    T("And one that cancels it removes only that day", seen("2027-01-05", "2027-01-07"), [
      "01-05 10:00-11:00",
      "01-07 10:00-11:00",
    ]);

    start();
    const biweekly = n => one("DTSTART:20270105T090000", "DURATION:PT1H", `RRULE:FREQ=WEEKLY;INTERVAL=2;COUNT=${n}`);
    bring(biweekly(4));
    act("tick", t => putBlock(t, blocksOn("2027-01-05")[0].id, { done: true }));
    act("own", t => addBlock(t, { title: "Mine", day: "2027-02-16", start: 600, end: 660 }));
    bring(biweekly(2));
    T("Days that fall away in the file go, ticks and your own blocks stay", everything("2027-01-04", "2027-03-01"), [
      "01-05 09:00-10:00 done X",
      "01-19 09:00-10:00 X",
      "02-16 10:00-11:00 Mine",
    ]);
    start();
    bring(one("DTSTART:20270105T090000", "DURATION:PT1H"));
    const id = blocksOn("2027-01-05")[0].id;
    act("daily", t =>
      startSeries(t, getBlock(id), { title: "X", day: "2027-01-05", start: 540, end: 600, repeat: { type: "daily" } }),
    );
    T(
      "An event you made repeat here is not added a second time",
      states(one("DTSTART:20270105T090000", "DURATION:PT1H")),
      ["same"],
    );

    start();
    bring(file(series()));
    act("tick", t => putBlock(t, blocksOn("2027-01-05")[0].id, { done: true }));
    act("later", t =>
      changeSeries(t, getBlock(blocksOn("2027-01-06")[0].id), {
        title: "Class",
        day: "2027-01-06",
        start: 900,
        end: 960,
        repeat: { type: "daily" },
      }),
    );
    T("A series you changed here is offered back as the file has it", states(file(series())), ["change"]);
    bring(file(series()));
    T(
      "And bringing it back doubles no day",
      seen("2027-01-04", "2027-01-31").map(x => x.slice(0, 11)),
      ["04", "05", "06", "07", "08", "09", "10", "11", "12", "13"].map(d => `01-${d} 10:00`),
    );

    start();
    const copies = read(
      file([
        ...event("UID:d", "SUMMARY:New name", "DTSTART:20270105T090000", "SEQUENCE:2"),
        ...event("UID:d", "SUMMARY:Old name", "DTSTART:20270106T090000", "SEQUENCE:1"),
        ...event("UID:same", "SUMMARY:A", "DTSTART:20270105T090000"),
        ...event("UID:same", "SUMMARY:B", "DTSTART:20270106T090000"),
        ...event("SUMMARY:No id", "DTSTART:20270107T090000"),
      ]),
    );
    T(
      "The newest copy counts, and different events under one id are both kept",
      copies.events.map(e => e.title),
      ["New name", "A", "B", "No id"],
    );
    const misc = read(
      file([
        "BEGIN:VTODO",
        "SUMMARY:Task",
        "END:VTODO",
        ...event("UID:1", "SUMMARY:No start"),
        ...event("UID:2", "SUMMARY:Feb 30", "DTSTART:20270230T090000"),
        ...event("UID:3", "SUMMARY:Old", "DTSTART:20260105T090000"),
        ...event("UID:4", "SUMMARY:Long", "DTSTART:20270108T140000", "DTEND:20270111T160000"),
        ...event("UID:5", "SUMMARY:Point", "DTSTART:20270108T140000"),
        ...event("UID:6", "SUMMARY:Backwards", "DTSTART:20270108T140000", "DTEND:20270108T130000"),
        ...event("UID:7", "DTSTART:20270108T230000", "DTEND:20270109T000000"),
        ...event(
          "UID:8",
          "SUMMARY:Range",
          "DTSTART:20270108T140000",
          "RECURRENCE-ID;RANGE=THISANDFUTURE:20270108T130000",
        ),
        "BEGIN:VEVENT",
        "SUMMARY:Cut off",
        "DTSTART:20270108T140000",
      ]).replace("END:VCALENDAR", ""),
    );
    T(
      "What is left out, and why",
      misc.skipped.map(x => [x.why, x.titles.join() || x.n]),
      [
        ["It has no start", "No start"],
        ["Its date cannot be read", "Feb 30"],
        ["It was before today, or has no days left", "Old"],
        ["It changes all later days of a series at once, which this planner cannot read", "Range"],
        ["The file breaks off in the middle of it", "Cut off"],
        ["A to-do, not an event", 1],
      ],
    );
    T(
      "Longer than a day, without a length, and up to midnight",
      misc.events.map(e => [e.title, line(e.blocks[0]), e.blocks.length, e.notes[0] || ""]),
      [
        ["Long", "01-08 14:00-14:15", 1, "long"],
        ["Point", "01-08 14:00-14:15", 1, "zero"],
        ["Backwards", "01-08 14:00-14:15", 1, "zero"],
        ["Event without a name", "01-08 23:00-24:00", 1, ""],
      ],
    );
    T(
      "With what is over: ticked as done",
      read(file(event("UID:3", "SUMMARY:Old", "DTSTART:20260105T090000", "DURATION:PT1H")), IN, {
        past: true,
      }).events[0].blocks.map(line),
      ["01-05 09:00-10:00 done"],
    );
  });

  group("Calendar files: a newer version of the same file", () => {
    const run = (...l) => event("UID:run", "SUMMARY:X", ...l),
      weekly = (...l) => run("DTSTART:20270301T070000", "DURATION:PT1H", ...l),
      day = (k, to = k + "T070000") => run(`RECURRENCE-ID:${k}T070000`, `DTSTART:${to}`, "DURATION:PT1H"),
      is = (...days) => days.map(k => seen(k, k));
    start("2027-03-01");
    bring(file(run("DTSTART:20270302T070000", "DURATION:PT1H")));
    act("d", t => putBlock(t, blocksOn("2027-03-02")[0].id, { done: true }));
    at("2027-03-04", "08:00");
    const later = file(run("DTSTART:20270309T070000", "DURATION:PT1H"));
    bring(later);
    T(
      "Ticked, then moved to a later day in the calendar: there once, on the new day",
      everything("2027-03-01", "2027-03-31").length,
      1,
    );
    bring(file(run("DTSTART;VALUE=DATE:20270309")));
    T(
      "An event that now lasts all day gives its hour back",
      is("2027-03-09")[0].map(x => x.slice(0, 17)),
      ["03-09 07:00-07:15"],
    );

    start("2027-03-01");
    const two = file([...weekly("RRULE:FREQ=WEEKLY;COUNT=2"), ...day("20270311"), ...day("20270318")]);
    bring(two);
    const extra = is("2027-03-08", "2027-03-11", "2027-03-18");
    bring(file([...weekly("RRULE:FREQ=WEEKLY;COUNT=2"), ...day("20270318")]));
    T(
      "An extra day beside a repeat goes when the calendar no longer has it",
      [extra.map(x => x.length), is("2027-03-08", "2027-03-11", "2027-03-18").map(x => x.length)],
      [
        [1, 1, 1],
        [1, 0, 1],
      ],
    );
    start("2027-03-01");
    bring(two);
    bring(file(weekly("RRULE:FREQ=DAILY")));
    T("And when the repeat itself now covers that day, it is there once", is("2027-03-11"), [["03-11 07:00-08:00"]]);

    start("2027-03-01");
    bring(file(run("DTSTART:20270301T230000", "DURATION:PT2H", "RRULE:FREQ=DAILY")));
    at("2027-03-04", "08:00");
    bring(file(run("DTSTART:20270301T230000", "DURATION:PT1H", "RRULE:FREQ=DAILY")));
    T("A repeat that no longer runs past midnight", is("2027-03-05", "2027-03-06"), [
      ["03-05 23:00-24:00"],
      ["03-06 23:00-24:00"],
    ]);

    start("2027-03-01");
    bring(file([...weekly("RRULE:FREQ=WEEKLY"), ...day("20270301", "20270305T100000")]));
    at("2027-03-03", "08:00");
    const kept = is("2027-03-05");
    bring(file(run("DTSTART:20270301T090000", "DURATION:PT1H", "RRULE:FREQ=WEEKLY")));
    T(
      "A day moved ahead goes with the old times when the whole repeat changes",
      [kept, is("2027-03-05", "2027-03-08")],
      [[["03-05 10:00-11:00"]], [[], ["03-08 09:00-10:00"]]],
    );

    /* The same, with the moved day still in the file: it stays, and nothing changes the second time */
    start("2027-03-01");
    const ahead = file([...weekly("RRULE:FREQ=WEEKLY"), ...day("20270301", "20270305T100000")]);
    bring(ahead);
    at("2027-03-03", "08:00");
    T(
      "While the calendar still has it, it stays",
      [states(ahead), is("2027-03-05")],
      [["same"], [["03-05 10:00-11:00"]]],
    );

    /* The same file again, after its own day is over, says nothing about a day that was put off here */
    const putOff = (text, from, day, today) => {
      start("2027-01-04");
      bring(text, IN);
      const b = blocksOn(from)[0];
      act("later", t => putBlock(t, b.id, { day }));
      at(today, "08:00");
      const x = [states(text), seen("2027-01-04", "2027-01-20", "Class").filter(l => l.startsWith(day.slice(5)))];
      bring(text);
      return [...x, seen(day, day, "Class")];
    };
    const lesson = (...l) => event("UID:c", "SUMMARY:Class", "DURATION:PT1H", ...l),
      still = l => [["same"], [l], [l]];
    T(
      "A changed day of a repeat, put off here, stays when the same file comes again",
      putOff(
        file([
          ...lesson("DTSTART:20270104T090000", "RRULE:FREQ=WEEKLY"),
          ...lesson("RECURRENCE-ID:20270104T090000", "DTSTART:20270105T150000"),
        ]),
        "2027-01-05",
        "2027-01-12",
        "2027-01-10",
      ),
      still("01-12 15:00-16:00"),
    );
    T(
      "So does a day of a repeat that is kept as single days, such as every second week",
      putOff(
        file(lesson("DTSTART:20270104T090000", "RRULE:FREQ=WEEKLY;INTERVAL=2")),
        "2027-01-04",
        "2027-01-12",
        "2027-01-10",
      ),
      still("01-12 09:00-10:00"),
    );
    start("2027-03-22");
    const night = file(lesson(`DTSTART;TZID=${DE}:20270322T023000`, "RRULE:FREQ=DAILY"));
    bring(night, DE);
    act("later", t => putBlock(t, blocksOn("2027-03-28")[0].id, { day: "2027-04-05", start: 600, end: 660 }));
    at("2027-04-02", "08:00");
    const put = states(night, DE);
    bring(night, DE);
    T(
      "and the night the clocks change",
      [put, seen("2027-04-05", "2027-04-05")],
      [["same"], [["04-05 02:30-03:30"], ["04-05 10:00-11:00"]].flat()],
    );
    start();
    const mine = file(
      lesson("DTSTART:20270104T090000", "RRULE:FREQ=DAILY;COUNT=3", "X-YEARLIGHT-DONE:20270104"),
      "-//Yearlight//Yearlight 2//EN",
    );
    bring(mine, IN, { past: true });
    act("later", t => putBlock(t, blocksOn("2027-01-04")[0].id, { day: "2027-01-12", done: false }));
    at("2027-01-05", "08:00");
    bring(mine);
    T("and a day of your own file that you took the tick off", seen("2027-01-12", "2027-01-12"), ["01-12 09:00-10:00"]);
    at("2027-01-10", "08:00");
    const fourth = [
      ...lesson("DTSTART:20270104T090000", "RRULE:FREQ=WEEKLY;INTERVAL=2"),
      ...lesson("RECURRENCE-ID:20270104T090000", "DTSTART:20270104T090000", "STATUS:CANCELLED"),
    ];
    const there = putOff(file(fourth.slice(0, 7)), "2027-01-04", "2027-01-12", "2027-01-10")[2];
    bring(file(fourth));
    T(
      "But it goes when the calendar cancels that day",
      [there, seen("2027-01-12", "2027-01-12")],
      [["01-12 09:00-10:00"], []],
    );

    start("2027-03-08");
    bring(file(weekly("RRULE:FREQ=WEEKLY;COUNT=2", "EXDATE:20270308T070000")));
    T("A repeat with no day left shows nothing", everything("2027-03-01", "2027-04-30"), []);
  });

  group("Calendar files: writing", () => {
    const now = Date.UTC(2027, 0, 4, 8);
    const out = (o = {}) => Ics.write(S(), { from: null, to: null, zone: IN, now, ...o }).text;
    const fill = () => {
      start();
      act("fill", t => {
        addBlock(t, { title: "Plain", day: "2027-01-05", start: 540, end: 600 });
        const d = addBlock(t, {
          title: "Done; with, signs \\ and ünï 🎉".padEnd(90, "ö"),
          day: "2026-12-30",
          start: 0,
          end: 1440,
        });
        putBlock(t, d, { done: true });
        const s = addBlock(t, { title: "Sent", day: "2026-12-31", start: 1435, end: 1440 });
        putBlock(t, s, { sent: true });
        const r = addBlock(t, {
          title: "Gym",
          day: "2027-01-02",
          start: 420,
          end: 480,
          repeat: { type: "weekdays" },
        }).split("@")[0];
        putBlock(t, `${r}@2027-01-04`, { done: true });
        putBlock(t, `${r}@2027-01-05`, { start: 1080, end: 1140, title: "Gym late" });
        putBlock(t, `${r}@2027-01-06`, { day: "2027-01-09", done: true });
        dropBlock(t, `${r}@2027-01-07`);
        addBlock(t, {
          title: "Class",
          day: "2027-01-05",
          start: 600,
          end: 660,
          repeat: { type: "days", days: [2, 7], until: "2027-02-01" },
        });
        addBlock(t, { title: "Read", day: "2027-01-05", start: 1380, end: 1440, repeat: { type: "daily" } });
        addBlock(t, {
          title: "Once",
          day: "2027-01-05",
          start: 700,
          end: 705,
          repeat: { type: "daily", until: "2027-01-05" },
        });
      });
    };
    fill();
    const text = out(),
      was = everything("2026-12-01", "2028-12-31");
    T("The test planner holds something to lose", was.length > 1000, true);
    T(
      "No line is over 75 bytes, every line ends in CRLF, and no letter is cut",
      [
        text.split("\r\n").filter(l => new TextEncoder().encode(l).length > 75).length,
        text.replace(/\r\n/g, "").search(/[\r\n]/),
        text.split("\r\n").some(l => /[\ud800-\udbff]$|^ ?[\udc00-\udfff]/.test(l)),
      ],
      [0, -1, false],
    );
    T("Reading it here changes nothing", [...new Set(states(text, IN, { past: true }))], ["same"]);
    T("Its ids stay the same", out() === text, true);
    start();
    bring(text, IN, { past: true });
    T(
      "Read into an empty planner it gives the same blocks, ticks included",
      everything("2026-12-01", "2028-12-31"),
      was,
    );
    T(
      "And written again from there, and read again, still the same",
      [...new Set(states(out(), IN, { past: true }))],
      ["same"],
    );
    const uids = t => [...new Set(t.match(/^UID:.*$/gm))].sort();
    T("With the ids it had before", uids(out()), uids(text));

    fill();
    T(
      "Other calendars get the right hour: 9:00 in India is 3:30 UTC",
      read(out().replace(/yearlight/gi, "Other"), "UTC", { past: true })
        .events.filter(e => e.title === "Plain")
        .map(e => line(e.blocks[0])),
      ["01-05 03:30-04:30"],
    );
    /* A program that has never heard of the zone's name must reach the same hours from its description alone */
    const blind = [NY, DE, IN, "Australia/Lord_Howe", "Africa/Casablanca", "America/Sao_Paulo"].filter(z => {
      start();
      act("x", t =>
        addBlock(t, { title: "Daily", day: "2027-01-04", start: 540, end: 600, repeat: { type: "daily" } }),
      );
      const f = out({ zone: z }).replace(/yearlight/gi, "Other"),
        a = read(f, "UTC").events[0],
        b = read(f.split(z).join("Unknown clock"), "UTC").events[0];
      const plain = e => JSON.stringify([e.repeats, e.blocks]);
      return plain(a) !== plain(b) || b.notes.includes("zone");
    });
    T("The written time zone is right by itself, in six places", blind, []);

    fill();
    const week = out({ from: "2027-01-04", to: "2027-01-10" });
    T("A chosen week written and read here changes nothing", [...new Set(states(week, IN, { past: true }))], ["same"]);
    const inWeek = everything("2027-01-04", "2027-01-10");
    start();
    bring(week, IN, { past: true });
    T("Into an empty planner it gives that week", everything("2026-12-01", "2027-03-01"), inWeek);
    start();
    bring(GOOGLE);
    act("own", t => addBlock(t, { title: "Mine", day: "2027-01-05", start: 600, end: 660 }));
    const some = o => {
      const x = Ics.write(S(), { from: null, to: null, zone: IN, now, ...o });
      return [x.blocks, x.repeats, x.theirs];
    };
    T(
      "What came from another calendar is left out unless asked for",
      [some({}), some({ theirs: true })],
      [
        [1, 0, 7],
        [3, 5, 0],
      ],
    );
    start();
    act("gap", t => addBlock(t, { title: "Night", day: "2027-03-14", start: 150, end: 180 }));
    T("A block in the hour New York skips comes back as it was", states(out({ zone: NY }), NY), ["same"]);
  });

  group("Calendar files: big, broken and hostile files", async () => {
    start();
    T(
      "What is not a calendar is named, with the way on",
      ["hello", "", "PK\u0003\u0004zip", "<!DOCTYPE html><title>Sign in</title>", Store.exportText()].map(x => [
        read(x).error.split(". ")[0],
        /Open|sign in|\.ics|empty/.test(read(x).error),
      ]),
      [
        ["This is not a calendar file, so nothing was changed", true],
        ["This file is empty.", true],
        ["This is a zip file", true],
        ["This is a web page, not a calendar file", true],
        ["This is a copy of a planner, not a calendar file", true],
      ],
    );
    T(
      "Old Mac line ends, a mark at the front, lower case names and wide folds",
      read(
        "\ufeff" +
          [
            "begin:vcalendar",
            "begin:vevent",
            "uid:q",
            "summary:Lo",
            "\tng",
            "dtstart:20270105t090000z",
            "duration:pt1h",
            "end:vevent",
            "end:vcalendar",
          ].join("\r"),
        "UTC",
      ).events.map(e => `${e.title} ${line(e.blocks[0])}`),
      ["Long 01-05 09:00-10:00"],
    );
    const bytes = new TextEncoder().encode(
        one("DTSTART:20270105T090000", "DESCRIPTION:-").replace("SUMMARY:X", "SUMMARY:Müsli"),
      ),
      i = bytes.indexOf(0xc3),
      cut = new Uint8Array([...bytes.slice(0, i + 1), 13, 10, 32, ...bytes.slice(i + 1)]);
    T("A letter cut in two by a fold is whole again", read(Ics.decode(cut)).events[0].title, "Müsli");
    const old = Uint8Array.from(one("DTSTART:20270105T090000").replace("SUMMARY:X", "SUMMARY:Café"), c =>
      c.charCodeAt(0),
    );
    T("Old Windows letters are read", read(Ics.decode(old)).events[0].title, "Café");
    const nasty = read(
      file([
        ...event("UID:__proto__", "SUMMARY:<img src=x onerror=alert(1)>" + "y".repeat(5000), "DTSTART:20270105T090000"),
        ...event(
          "UID:c",
          "SUMMARY:Endless",
          "DTSTART:16000101T090000",
          "RRULE:FREQ=DAILY;BYMONTH=2;BYMONTHDAY=31;COUNT=999999999",
        ),
        ...event("UID:n", "SUMMARY:Never", "DTSTART:20270105T090000", "RRULE:FREQ=MONTHLY;BYMONTH=2;BYMONTHDAY=31"),
      ]),
    );
    CalendarFiles.bring(nasty.events, "x");
    T(
      "Strange names are only text, cut to size, and rules without an end are stopped",
      [
        nasty.events.map(e => e.title.length),
        nasty.skipped.map(x => x.why),
        Object.values(S().blocks).length,
        {}.title === undefined,
      ],
      [[400, 5], ["It was before today, or has no days left"], 2, true],
    );
    const many = [];
    for (let n = 0; n < 6000; n++)
      many.push(
        ...event(
          `UID:m${n}`,
          `SUMMARY:Event ${n}`,
          `DTSTART;TZID=${NY}:20270${1 + (n % 9)}10T0${n % 10}0000`,
          "DURATION:PT1H",
          n % 50 ? "X:1" : "RRULE:FREQ=DAILY;UNTIL=99991231T000000Z",
        ),
      );
    let turns = 0,
      longest = 0,
      mark = performance.now();
    const big = await Ics.readSlowly(file(many), { zone: IN, today: D.today(), allDay: 420 }, () => {
      turns++;
      longest = Math.max(longest, performance.now() - mark);
      mark = performance.now();
      return true;
    });
    const added = sum(big.events, e => e.blocks.length + e.repeats.length);
    T(
      "Six thousand events are read in short turns, and stop at a limit that is said",
      [turns > 3, longest < 500, added <= 5000, big.skipped.some(x => /more than can be added/.test(x.why))],
      [true, true, true, true],
    );
    /* Each of these held the page for 40 seconds or in one long turn before there was a limit on the work */
    const count = (f, o = {}) => {
        let steps = 0,
          slow = 0;
        const t0 = performance.now();
        const it = Ics.reading(f, { zone: IN, today: D.today(), allDay: 420, ...o });
        for (let a = performance.now(); ; a = performance.now()) {
          const x = it.next();
          slow = Math.max(slow, performance.now() - a);
          steps++;
          if (x.done) return { steps, slow, ms: performance.now() - t0, r: x.value };
        }
      },
      times = (n, f) => Array.from({ length: n }, (_, i) => f(i)).flat(),
      late = "The file holds more than can be read in one go",
      days = (n, a) => times(n, i => [D.add(a, i).replace(/-/g, "") + "T090000"]);
    const endless = count(
      file(
        times(5000, i =>
          event(`UID:q${i}`, "DTSTART:19000101T090000", "RRULE:FREQ=DAILY;COUNT=999999999;BYMONTH=2;BYMONTHDAY=31"),
        ),
      ),
    );
    T(
      "Thousands of rules made to run for ever: it stops after a few, says how many it left, and no turn is long",
      [
        endless.slow < 400,
        endless.ms < 9000,
        endless.r.events.length,
        sum(endless.r.skipped, x => x.n),
        endless.r.skipped.find(x => x.why === late).n > 4800,
      ],
      [true, true, 0, 5000, true],
    );
    const tails = count(
      file(
        times(5000, i =>
          event(`UID:q${i}`, "DTSTART:20270105T233000", "DURATION:PT2H", "RRULE:FREQ=DAILY;COUNT=39999"),
        ),
      ),
    );
    T(
      "Thousands of series that end in a hundred years: what was read is kept, the rest is counted",
      [
        tails.slow < 400,
        tails.ms < 9000,
        tails.r.events.length > 20,
        tails.r.events.length + tails.r.skipped.find(x => x.why === late).n,
      ],
      [true, true, true, 5000],
    );
    const odd = count(
      file([
        ...event(
          "UID:e",
          `DTSTART;TZID=${NY}:20270105T090000`,
          "RRULE:FREQ=DAILY",
          ...times(20, k => [`EXDATE;TZID=${NY}:${days(250, D.add("2027-01-05", k * 250))}`]),
        ),
      ]),
    );
    /* A time zone can list its clock changes one by one, and one event can name many zones */
    const part = (...l) => [
        "BEGIN:STANDARD",
        "DTSTART:20200101T000000",
        "TZOFFSETFROM:+0100",
        "TZOFFSETTO:+0200",
        ...l,
        "END:STANDARD",
      ],
      clock = (id, ...parts) => ["BEGIN:VTIMEZONE", `TZID:${id}`, ...parts.flat(), "END:VTIMEZONE"],
      list = `RDATE:${days(390, "2020-01-01")}`,
      fine = event("UID:fine", "SUMMARY:Fine", "DTSTART:20270105T090000Z"),
      told = x => [x.slow < 400, x.r.events.map(e => e.title), x.r.skipped.map(y => y.why)],
      tooLong = [true, ["Fine"], ["Its time zone is too long to work out"]];
    const oneZone = parts =>
      told(count(file([...clock("Odd", ...parts), ...event("UID:z", "DTSTART;TZID=Odd:20270105T090000"), ...fine])));
    T(
      "A time zone with a million clock changes in one part is left out at once",
      oneZone([part(...times(3000, () => [list]))]),
      tooLong,
    );
    T(
      "and so is one that spreads them over many parts",
      oneZone(times(240, () => [part(...times(12, () => [list]))])),
      tooLong,
    );
    const many9 = parts =>
      count(
        file([
          ...times(40, i => clock(`Odd${i}`, ...parts)),
          ...event("UID:z", "DTSTART:20270105T090000", ...times(40, i => [`RDATE;TZID=Odd${i}:20270106T090000`])),
        ]),
      );
    const heavy = many9(times(20, () => [part("RRULE:FREQ=DAILY;COUNT=900000")]));
    T(
      "One event that names forty endless time zones is read in short turns",
      [heavy.steps > 5, heavy.slow < 900],
      [true, true],
    );
    const listed = count(
      file([
        ...clock(
          "Listed",
          part(`RDATE:${days(450, "2021-01-01")},20261201T000000`),
          part("RDATE:20260601T000000").map(l => l.replace(/0[12]00$/, x => (x === "0100" ? "0200" : "0100"))),
        ),
        ...event("UID:z", "SUMMARY:Z", "DTSTART;TZID=Listed:20270105T090000", "DURATION:PT1H"),
      ]),
    );
    T(
      "A long list of clock changes is used to its last line",
      listed.r.events.map(e => [e.lost, line(e.blocks[0])]),
      [["", "01-05 12:30-13:30"]],
    );
    const workdays = count(
      file(
        times(400, i =>
          event(`UID:w${i}`, "DTSTART:20210104T090000", "DURATION:PT1H", "RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR"),
        ),
      ),
      { past: true },
    );
    T(
      "Four hundred repeats without an end, five years back, all come in",
      [workdays.r.events.length, workdays.r.skipped],
      [400, []],
    );
    T("One event alone with 5,000 dates is read in many turns", odd.steps > 20, true);
    start();
    const crowd = h9 =>
      Ics.read(
        file(
          times(600, i =>
            event(
              `UID:w${i}`,
              `SUMMARY:W${i}`,
              `DTSTART:20270105T${h9}0000`,
              "DURATION:PT1H",
              "RRULE:FREQ=WEEKLY",
              ...times(5, k => [`EXDATE:${days(1, D.add("2027-02-02", k * 7)).map(x => x.slice(0, 9) + h9 + "0000")}`]),
            ),
          ),
        ),
        { zone: IN, today: D.today(), allDay: 420 },
      ).events;
    CalendarFiles.bring(crowd("09"), "x");
    const again = crowd("10"),
      t2 = performance.now(),
      plans = again.map(CalendarFiles.plan),
      t3 = performance.now();
    T(
      "Six hundred repeats that changed are compared with what is here in one short turn",
      [size(), plans.every(x => x.state === "change"), t3 - t2 < 700],
      [[3000, 600], true, true],
    );
    let asked = 0;
    T(
      "Reading can be stopped half-way",
      await Ics.readSlowly(file(many), { zone: IN, today: D.today(), allDay: 420 }, () => ++asked < 2),
      null,
    );

    /* The preview, as someone uses it. The check also runs without a browser, where dialogs cannot open by themselves. */
    if (!HTMLDialogElement.prototype.showModal) HTMLDialogElement.prototype.showModal = () => {};
    start();
    const wait = async f => {
      for (let n = 0; n < 200 && !f(); n++) await new Promise(r => setTimeout(r, 10));
    };
    const s = CalendarFiles.preview(
      file([
        ...event("UID:a", "SUMMARY:Keep me", "DTSTART:20270105T090000", "DURATION:PT1H"),
        ...event("UID:b", "SUMMARY:Not me", "DTSTART:20270106T090000", "DURATION:PT1H"),
        ...event("UID:c", "SUMMARY:Hourly", "DTSTART:20270106T090000", "RRULE:FREQ=HOURLY"),
      ]),
      "my.ics",
    );
    const slow = CalendarFiles.preview(file(many), "big.ics");
    T(
      "While a big file is read there are words and a way out",
      [
        /Reading the file, \d+%/.test(slow.el.textContent),
        /Nothing is added until you say so/.test(slow.el.textContent),
        [...slow.el.querySelectorAll("button")].filter(x => x.textContent === "Cancel").length,
      ],
      [true, true, 1],
    );
    [...slow.el.querySelectorAll("button")].find(x => x.textContent === "Cancel").click();
    T("Cancel closes it", Sheets.includes(slow), false);
    const button = () => s.el.querySelector(".btn.primary"),
      box = name => [...s.el.querySelectorAll("input")].find(x => x.getAttribute("aria-label") === name);
    await wait(button);
    T(
      "The preview names what comes in, what is left out and why, and has added nothing yet",
      [button().textContent, /Hourly/.test(s.el.textContent), /several times a day: 1/.test(s.el.textContent), size()],
      ["Import 2 events", true, true, [0, 0]],
    );
    box("Not me").click();
    await new Promise(r => setTimeout(r, 0));
    T("Without a tick it is not counted", button().textContent, "Import 1 event");
    button().click();
    T(
      "Only what is ticked is added, in one step",
      [everything("2027-01-04", "2027-01-08"), size(), Sheets.includes(s)],
      [["01-05 09:00-10:00 Keep me"], [1, 0], false],
    );
    Store.undo();
    T("And one undo takes it back", size(), [0, 0]);
    start();
    const lots = CalendarFiles.preview(
      file([
        ...event("UID:m", "SUMMARY:Review", "DTSTART:20270107T090000", "DURATION:PT1H", "RRULE:FREQ=MONTHLY;COUNT=5"),
        ...event("UID:n", "SUMMARY:Night", "DTSTART:20270107T230000", "DURATION:PT2H"),
        ...times(130, i => event(`UID:o${i}`, `SUMMARY:One ${i}`, "DTSTART:20270108T090000", "DURATION:PT1H")).flat(),
      ]),
      "many.ics",
    );
    await wait(() => lots.el.querySelector(".btn.primary"));
    T(
      "Every month is not Once, and one night in two parts is",
      [...lots.el.querySelectorAll("h3")].map(x => x.textContent),
      ["Repeating, each day as a block of its own, 1", "Once, 131"],
    );
    const more = [...lots.el.querySelectorAll("button")].find(x => x.textContent.startsWith("Show more"));
    more.focus();
    more.click();
    T(
      "Show more goes on at the first new event",
      [document.activeElement.getAttribute("aria-label"), lots.el.querySelectorAll("section:last-of-type li").length],
      ["One 59", 131],
    );
    lots.close();
    const e = CalendarFiles.exportSheet();
    T(
      "With nothing to write, the export says so",
      [e.el.querySelector(".btn.primary").disabled, /nothing to write/.test(e.el.textContent)],
      [true, true],
    );
    e.close();
  });
});
