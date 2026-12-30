# "Update now" does nothing during an automatic check

Labels: good first issue, bug

If the desktop app happens to be checking for a new version by itself when you press "Update now", the press is ignored.

**What to do:** in `desktop/lib/update.js`, let a press that arrives during a quiet check wait for it to end, and then start.

**Done when:** a new check in `desktop/test/update.test.js` fails without your change and passes with it. `npm test` in `desktop/` runs without building the app.
