# Notes for whoever works on the code

How the parts fit together, and what is easy to get wrong. How to start is in [CONTRIBUTING.md](../CONTRIBUTING.md).

## The parts

- `build.mjs` joins `src/` into one `planner.html`. The desktop app in `desktop/` opens that same file.
- `core/store.js` keeps the planner in localStorage, with older months packed. IndexedDB holds the copies to go back to and a log of the last saves.
- `core/state.js` reads everything that comes from outside through `sanitize()`. Data has version 3, and versions 1 and 2 are brought up to it.
- `core/ics.js` reads and writes calendar files. `core/compare.js` compares two years.
- `ui/scene.js` paints land, water, sky and aurora in software, a few milliseconds at a time. `ui/sky.js` keeps the picture at the real hour, with about one repaint a minute.
- `css/tokens.css`, `look.css` and `light.css` hold the look. Dark is the default, and the light one is in Settings > Look.
- `desktop/lib/move.js` copies the data of version 1.0.0 and never touches the old folders. `desktop/lib/update.js` is the only code that uses the network.

## Traps

- Change data only through `act()` or `Store.replace()`. Otherwise a packed month is not saved again, and a change is missing after a power cut.
- The last saves are also kept for about three hours in IndexedDB, under `KEY.log.*`. `seen` in the saved text says which of them are in it. It names the latest 60 tabs, and `seen["*"]` covers every save up to that number. Never drop a tab from `seen` without raising it, or old work is put back over new.
- Open copies with `await Store.openCopy(key)`.
- The page does not paint its sky in a tab nobody sees. The tools open each page in a window of its own for that reason.
- The app id `local.planner2027` and the names of the storage keys stay as they are. Windows and older data know the app by them.
- Keep `toolsets.appimage` at 1.x and `unpackDirName: true` in `desktop/package.json`.
- Installed apps look for `SHA256SUMS.txt` in the newest release and refuse to update without it.

## Making a release

1. Raise the version in `desktop/package.json`, its lock file and `APP_VERSION` in `app/updates.js`, and add a NEWS entry there.
2. Write the new part of `CHANGELOG.md` and `docs/release-notes.md`, and change the file names in the README. `npm test` in `desktop/` fails if one of them still names another version.
3. Push a tag such as `v2.0.0` before `main`, so that the README never offers files that are not there yet. The release workflow tests, builds and makes a draft that nobody else can see.
4. Download the draft's files, compare them with `SHA256SUMS.txt`, open the Windows one, then publish the draft and push `main` right after. The demo follows `main`.

## Tools

- `tools/check.mjs` runs the self-test in a real browser. `tools/tabs.mjs` tries real tabs, a power cut and a full store.
- `tools/check-offline.mjs` fails when network code appears where it does not belong.
- `tools/shot.mjs` takes pictures of the pages. `--states empty,normal,overloaded` fills them differently.
- `tools/pictures.mjs` makes the pictures for the README.
- `tools/upgrade-windows.mjs` installs 1.0.0, upgrades and uninstalls it. It really does all of that, so use a test account.

## Ideas for 2.1

Proposed, not built: "Your real lengths", "Fit what is left" and "Days that don't count".
