# Helping with Yearlight

Thank you for looking. Small, clear changes are the easiest to accept.

## Get it running

You need Node 22 or newer, and Chrome or Edge for the self-test.

    node build.mjs                # joins src/ into planner.html
    node tools/check.mjs          # must say that all checks passed
    node tools/check-offline.mjs  # no network code may slip in
    node tools/tabs.mjs           # after a change to storage: real tabs, a power cut, a full store

Open `planner.html?demo` to try your change on sample data. It never touches a real planner.

## How it is put together

- `src/js/core/` holds the rules: dates, storage, the sentence reader, scores.
- `src/js/ui/` holds shared pieces: the small view helper `h()`, dialogs, the sky, the figure.
- `src/js/pages/` has one file or a few for each page, and `src/css/` the styles.
- `src/js/tests/` holds the checks. `desktop/` holds the Windows and Linux app.

All files share one scope and run in the order listed in `build.mjs`. What is easy to get wrong is in [docs/NOTES.md](docs/NOTES.md).

## Rules that keep it safe

1. Every change to someone's data goes through `act()`, so it can be undone.
2. Everything read from a file goes through `sanitize()`. Old exports must still open.
3. The page uses no network and no packages, and never puts text in as HTML.
4. Words are plain and short. Text has a contrast of at least 4.5 to 1, and everything works with the keyboard.
5. Fixing a bug? Add a check that fails without your fix.

Commit `planner.html` together with your change in `src/`: `node build.mjs --check` tells you if you forgot.

Please never attach your own planner file to an issue. It holds your private days.
