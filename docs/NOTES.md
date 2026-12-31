# Yearlight 2.0: working notes, 31 December 2026

This branch, `duet`, continues `redesign`: same history, plus the finished design, the prepared GitHub page and these notes.
Nothing here has been released, and the live demo in the README is not switched on. Work on this branch has stopped.

## Finished in code
1. `src/` is split into readable files and joined by `build.mjs`.
2. Any year: goals belong to a year, year switchers, "this year or next?", a look back at the new year, sample data in the current year.
3. Renamed to Yearlight 2.0.0. `desktop/lib/move.js` copies old data and backups and never touches the old folders.
4. Year against year, On this day, bests, Your year, app updates (`desktop/lib/update.js`), calendar files (`core/ics.js`), a storage split with IndexedDB for the copies (`core/store.js`).
5. The "Day and night" design on all nine pages:
   - `ui/scene.js` paints land, water, sky and aurora in software. `ui/sky.js` keeps it at the real hour, with about one repaint a minute. There is no WebGL any more.
   - Today leads with now and next. Year is one light a day, with last year in the water.
   - Styles are in `css/tokens.css`, `look.css` and `light.css`. Dark is the default. The light look is in Settings > Look.
   - New icon in `desktop/icons/art.js`. Hanken Grotesk is built in, under the OFL.
6. The GitHub page is written: README, changelog, contributing guide, issue templates, three workflows, pictures and five draft tasks in `docs/first-tasks`.

## Checked, but only in a simulation
- 579 page checks in jsdom, which draws nothing. `tools/check-jsdom.mjs` repeats them.
- 82 desktop checks in Node, with stand-ins for Electron and a fake local server for updates.
- Page pictures came from a print renderer, without blur, masks or real text wrapping.
- Contrast was calculated, not measured: 4.9 at worst in the dark look and 5.0 in the light one.
- One repaint takes 0.4 to 0.7 s of one core in Node at 1746 x 1088.

## Not tested
- Any real browser: layout, blur, touch, keyboard, screen readers, console errors, speed, processor use at rest.
- The desktop app itself: window, title bar, tray, quick-add box, notifications, start with the computer.
- Building the Windows and Linux files, installing and uninstalling them, the upgrade from 1.0.0 with real files.
- An update downloaded from GitHub itself.
- The three workflows, `tools/pictures.mjs`, and `npm run icons` with the new drawing.

## Next, in this order
1. Do the commands at the top of `desktop/TEST-ON-WINDOWS.md`. Look at every picture, desktop and phone, dark and light. Watch Workout and Week on a phone above all.
2. Measure the processor use at rest. The goal is under 5% of one core.
3. Run `tools/pictures.mjs`. It fills `docs/` and the Screenshots part of the README.
4. In `desktop`: `npm ci`, `npm test`, `npm run build:windows`, then parts A to C of `TEST-ON-WINDOWS.md`. Then the Linux files.

## Open
- Three extra features were proposed and not chosen, so they are not built: Your real lengths, Fit what is left, Days that don't count.
- "Update now" is ignored during a silent check (`docs/first-tasks/3-update-click.md`). A huge hostile .ics file can take 10 to 15 seconds.

## Traps
- Change days and blocks only through `act()`, or a packed old month is not saved again. Open copies with `await Store.openCopy(key)`.
- Version 3 data from an unfinished build must not be opened with this one, or the other way round.
- For each release: raise `APP_VERSION` in `app/updates.js` with `package.json` and the lock file, add a NEWS entry, and publish `SHA256SUMS.txt`.
