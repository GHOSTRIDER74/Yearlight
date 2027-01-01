# Privacy

Yearlight has no account, no tracking and no server. What you write stays on your own computer or phone.

## What is stored, and where

Your blocks, habits, workouts, water, goals, focus sessions, journal and settings.

- **In a browser:** in that browser's own storage. Another browser or another device does not see it. Who else can read it is under "The limits" below.
- **In the Windows app:** `%APPDATA%\Yearlight`, with up to 30 daily backups in `Documents\Yearlight`.
- **In the Linux app:** `~/.config/Yearlight`, with the backups in `~/Documents/Yearlight`.

If your Documents folder is copied to a cloud, such as OneDrive, the backups in it are copied too. That is done by the cloud's own program, not by Yearlight.

## What goes over the internet

- **The page: nothing.** It holds a rule that makes the browser refuse every connection. The desktop app blocks them a second time.
- **The desktop app: only the check for new versions.** It is off until you turn it on or press the button. It asks GitHub for this project's newest release. If you say so, the installed Windows app downloads it, and the portable and the Linux version open the download page. It sends nothing about you or your planner. GitHub sees your internet address, the app's name and what you download, as with any website.
- **The live demo and the downloads** are on GitHub, which can see visits to them. [GitHub's privacy statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement) covers that.

You can check this yourself: `node tools/check-offline.mjs` fails if network code is ever added to the page, or to the app outside `desktop/lib/update.js`. It runs on every change.

## The limits

- Your planner is **not encrypted**. Anyone who can use your computer account can read it, and so can other programs you run.
- An exported file or a shared picture leaves Yearlight's hands. Look at what is on it before you send it.
- A planner you start on the live demo's address is kept in your browser for that address, `ghostrider74.github.io`. Other pages there could read it. To keep a planner, use the app.
- Your own copy of `planner.html` has a limit too. In Chrome and Edge, all HTML files you open from your disk share one storage. Another one that you open, such as a saved web page, could read your planner. The app keeps its planner in a place of its own.
- Clearing a browser's site data deletes the planner kept in that browser. Export a copy first.

## How to delete everything

- **In a browser:** clear the site data for the page in the browser's settings.
- **In the app:** uninstall it, then delete the two folders above. Uninstalling alone never deletes your planner. If you came from version 1.0.0, also delete the two folders named `2027 Planner` in the same places.
