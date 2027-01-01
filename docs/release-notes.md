Yearlight 2.0.1 repairs three small errors of 2.0.0. No planner was ever in danger from them. It still works offline and keeps everything on your own computer: no account, no tracking.

[Try it in your browser](https://ghostrider74.github.io/Yearlight/) with sample data, before you install anything.

## What is fixed

- Week no longer ticks today's workout while you are still in the middle of it, and a screen reader no longer calls it done.
- The mountains fill the window again when its size changes twice in a short time.
- The built-in self-test passes on a phone too.

What came with 2.0.0, and everything else, is in the [changelog](https://github.com/GHOSTRIDER74/Yearlight/blob/main/CHANGELOG.md).

## Which file do I need?

| Your computer | Download |
| --- | --- |
| Windows | `Yearlight-Setup-2.0.1.exe` |
| Windows, without installing | `Yearlight-Portable-2.0.1.exe` |
| Ubuntu, Debian or Mint | `yearlight_2.0.1_amd64.deb` |
| Other Linux systems | `Yearlight-2.0.1-x86_64.AppImage` |
| Any computer with a browser | `planner.html` |

The apps are for 64-bit Intel and AMD computers.

## Good to know

- **Already using 2.0.0?** In the installed Windows app: Settings > Version and updates > Check for updates. Otherwise download the new file from the table.
- **Coming from "2027 Planner" 1.0.0?** Install this version over it. Your data is brought across the first time it starts, and the old files stay where they are.
- **Windows may say "Windows protected your PC".** The app is not signed with a paid certificate. Choose **More info**, then **Run anyway**.
- **On Ubuntu 24.04 and newer, use the .deb.** Ubuntu blocks the AppImage's safety sandbox there, so Yearlight does not open.
- **Linux was tested in Ubuntu inside Windows (WSL), not yet on a real Linux computer.** If you try it on one, please [say how it went](https://github.com/GHOSTRIDER74/Yearlight/issues/new/choose).
- `SHA256SUMS.txt` lets you check that a download is complete and unchanged.
