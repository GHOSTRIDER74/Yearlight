<p align="center"><img src="docs/demo.svg" width="100%" alt="One day in Yearlight, from sunrise to a green aurora at night"></p>

<h1 align="center">Yearlight</h1>

<p align="center">A personal planner for your day, your training and your whole year, which keeps everything on your own computer.</p>

<p align="center">
  <a href="https://ghostrider74.github.io/Yearlight/"><img src="docs/buttons/browser.svg" height="44" alt="Try it in your browser"></a>
  <a href="https://github.com/GHOSTRIDER74/Yearlight/releases/latest"><img src="docs/buttons/windows.svg" height="44" alt="Windows"></a>
  <a href="https://github.com/GHOSTRIDER74/Yearlight/releases/latest"><img src="docs/buttons/linux.svg" height="44" alt="Linux"></a>
</p>

<p align="center">
  <a href="https://github.com/GHOSTRIDER74/Yearlight/actions/workflows/check.yml"><img src="https://github.com/GHOSTRIDER74/Yearlight/actions/workflows/check.yml/badge.svg?branch=main" alt="Checks on the main branch"></a>
  <a href="https://github.com/GHOSTRIDER74/Yearlight/releases/latest"><img src="https://img.shields.io/github/v/release/GHOSTRIDER74/Yearlight?label=release" alt="Newest release"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/licence-MIT-blue" alt="Licence: MIT"></a>
</p>

<p align="center">
  <a href="#screenshots">Screenshots</a> ·
  <a href="#what-makes-it-different">What makes it different</a> ·
  <a href="#privacy">Privacy</a> ·
  <a href="#install">Install</a> ·
  <a href="#build-it-yourself">Build it</a> ·
  <a href="#help-and-contributing">Help</a>
</p>

<!-- screenshots -->
## Screenshots

These show the sample planner, not a real person's days.

**Today.** What is on now, what comes next, and the light of the real hour.

![Today at sunset, with the plan, the workout, water and habits](docs/today.jpg)

**Workout.** The set you are on, what you lifted last time, and the muscles it works.

![Workout, with the set you are on and the muscles it works](docs/workout.jpg)

**Year.** One light for each day, with last year in the water.

![Year, one light for each day and last year in the water](docs/year.jpg)

| Light look | On a phone |
| --- | --- |
| ![Today in the light look](docs/today-light.jpg) | <img src="docs/today-phone.jpg" width="260" alt="Today on a phone"> |
<!-- /screenshots -->

## What makes it different

- **You plan by typing a sentence.** "Gym at 7, deep work 9 to 12, call mum after lunch" becomes three blocks.
- **The light follows your day.** The mountains go from sunrise to night with the real clock and the season. The aurora grows with your day score.
- **Your year becomes a picture.** Every day is one light on the horizon, and last year is its reflection in the water.
- **One place for the whole day.** Blocks, habits, workouts with a muscle map, water, focus sessions, goals and a journal.
- **It compares your years fairly.** A running year is compared only up to the same date. With too little data, it says so.
- **One file.** The planner is a single HTML page with no packages. The desktop app wraps that same file.

## Privacy

There is no account, no tracking and no server.

- The planner page makes no network requests, and holds a rule that makes the browser refuse any. The desktop app blocks them a second time.
- The desktop app can look for a new version on this project's GitHub releases. That is off until you turn it on, or press the button yourself. It sends nothing about you or your planner, though GitHub sees your internet address, as with any download.
- The installed Windows app checks a new version against its published SHA-256 checksum and backs up your data before it installs it. The portable and the Linux version open the download page instead.

What is stored, where, how to delete it, and the limits: [PRIVACY.md](PRIVACY.md).

## Install

| Your computer | Download |
| --- | --- |
| Windows | [Yearlight-Setup-2.0.0.exe](https://github.com/GHOSTRIDER74/Yearlight/releases/download/v2.0.0/Yearlight-Setup-2.0.0.exe) |
| Windows, without installing | [Yearlight-Portable-2.0.0.exe](https://github.com/GHOSTRIDER74/Yearlight/releases/download/v2.0.0/Yearlight-Portable-2.0.0.exe) |
| Ubuntu, Debian or Mint | [yearlight_2.0.0_amd64.deb](https://github.com/GHOSTRIDER74/Yearlight/releases/download/v2.0.0/yearlight_2.0.0_amd64.deb) |
| Other Linux systems | [Yearlight-2.0.0-x86_64.AppImage](https://github.com/GHOSTRIDER74/Yearlight/releases/download/v2.0.0/Yearlight-2.0.0-x86_64.AppImage) |
| Any computer with a browser | [planner.html](https://github.com/GHOSTRIDER74/Yearlight/releases/download/v2.0.0/planner.html) |

The apps are for 64-bit Intel and AMD computers. [SHA256SUMS.txt](https://github.com/GHOSTRIDER74/Yearlight/releases/download/v2.0.0/SHA256SUMS.txt) lets you check that a download is complete and unchanged.

**Windows.** The installer needs no admin rights. The app is not signed with a paid certificate, so Windows may say "Windows protected your PC". Choose **More info**, then **Run anyway**.

**Ubuntu, Debian and Mint.** In the folder with the download:

```sh
sudo apt install ./yearlight_2.0.0_amd64.deb
```

**Other Linux systems.**

```sh
chmod +x Yearlight-2.0.0-x86_64.AppImage
./Yearlight-2.0.0-x86_64.AppImage
```

Ubuntu 24.04 and newer do not let an AppImage use its safety sandbox. Yearlight then says so and does not open. Use the .deb there. The Linux files have had less testing than the Windows ones, so please [say how it went](https://github.com/GHOSTRIDER74/Yearlight/issues/new/choose).

**In a browser.** Download `planner.html` and double-click it. The browser and the app do not share data. Use **Export** and **Import** in Settings to move it. To keep a planner for long, the app is the safer place: [PRIVACY.md](PRIVACY.md#the-limits) says why.

**Coming from "2027 Planner" 1.0.0?** Yearlight 2.0.0 brings your data across the first time it starts, and leaves the old files where they are.

### Where your data lives

| | Windows | Linux |
| --- | --- | --- |
| Your planner | `%APPDATA%\Yearlight\planner.json` | `~/.config/Yearlight/planner.json` |
| Last 30 daily backups | `Documents\Yearlight` | `~/Documents/Yearlight` |

Uninstalling or updating never deletes these.

## Build it yourself

You need Node 22 or newer. The page itself needs no packages:

```sh
node build.mjs             # joins src/ into planner.html
node tools/check.mjs       # runs the self-test in Chrome or Edge
```

The desktop app:

```sh
cd desktop
npm ci
npm test
npm run build:windows      # on Windows
npm run build:linux        # on Linux
```

The files go to `release/`. `planner.html?demo` opens sample data and `planner.html?test` runs the self-test. Neither touches your planner.

## Help and contributing

- **Something is wrong, or you have an idea or a question?** [Open an issue](https://github.com/GHOSTRIDER74/Yearlight/issues/new/choose). Please never attach your own planner file. It holds your private days.
- **Found a security problem?** Report it in private, as [SECURITY.md](SECURITY.md) explains.
- **Want to help with the code?** Start with [CONTRIBUTING.md](CONTRIBUTING.md) and the [good first issues](https://github.com/GHOSTRIDER74/Yearlight/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22). Everyone here follows the [code of conduct](CODE_OF_CONDUCT.md).
- **What is new:** [CHANGELOG.md](CHANGELOG.md). What the design learned from, with links: [RESEARCH.md](RESEARCH.md).

## Licence

[MIT](LICENSE). The font is Hanken Grotesk, under the [SIL Open Font License](src/fonts/OFL.txt).
