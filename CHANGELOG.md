# Changelog

## 2.0.0, not released yet

The planner is now called **Yearlight**. Data from 1.0.0 is brought across, and the old files stay where they are.

### New
- A new look: the light in the mountains follows the real hour and season, and the aurora grows with the day score. There is a dark look and a light one.
- Today leads with what is on now and what comes next.
- Works for any year. Goals belong to a year, and older years stay open to read.
- The Year page shows one light for each day, with the year before as its reflection.
- Two years compared, month by month, plus "On this day", yearly and all-time bests, and a review of a finished year with a picture to share.
- Calendar files (.ics) can be imported, with a preview first, and exported.
- The desktop app can check for new versions. It is off until you turn it on.

### Changed
- The source is split into readable files in `src/`, joined by `node build.mjs`.
- The sky no longer redraws all the time. It repaints about once a minute and rests in between.

## 1.0.0

The first version, as "2027 Planner", for Windows, Linux and the browser.
