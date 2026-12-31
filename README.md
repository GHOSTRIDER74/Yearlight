<p align="center"><img src="docs/demo.svg" width="100%" alt="One day in Yearlight, from sunrise to a green aurora at night"></p>

# Yearlight

A personal planner for your day, your training and your whole year, which keeps everything on your own computer.

[**Try it in your browser**](https://ghostrider74.github.io/Yearlight/) · [**Windows**](https://github.com/GHOSTRIDER74/Yearlight/releases/latest) · [**Linux**](https://github.com/GHOSTRIDER74/Yearlight/releases/latest)

<!-- screenshots -->
## Screenshots

These show the sample planner, not a real person's days.

![Today at sunset, with the plan, the workout, water and habits](docs/today.jpg)
![Workout, with the set you are on and the muscles it works](docs/workout.jpg)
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
- **It compares your years honestly.** A running year is compared only up to the same date. With too little data, it says so.
- **One file.** The planner is a single HTML page with no packages. The desktop app wraps that same file.

## Privacy

There is no account, no tracking and no server.

- The planner page makes no network requests, and holds a rule that makes the browser refuse any. The desktop app blocks them a second time.
- The desktop app can look for a new version on this project's GitHub releases. That is off until you turn it on, or press the button yourself. It sends nothing about you or your planner, though GitHub sees your internet address, as with any download.
- A new version is checked against its published SHA-256 checksum before it is installed, and your data is backed up first.

What is stored, where, how to delete it, and the limits: [PRIVACY.md](PRIVACY.md).

## Install

**Windows:** run `Yearlight-Setup-2.0.0.exe`. It needs no admin rights. The app is not signed with a paid certificate, so Windows may say "Windows protected your PC". Choose **More info**, then **Run anyway**. `Yearlight-Portable-2.0.0.exe` runs without installing.

**Ubuntu, Debian and Mint:**

    sudo apt install ./yearlight_2.0.0_amd64.deb

**Other Linux systems:**

    chmod +x Yearlight-2.0.0-x86_64.AppImage
    ./Yearlight-2.0.0-x86_64.AppImage

Ubuntu 24.04 and newer do not let an AppImage use its safety sandbox. Yearlight then says so and does not open. Use the .deb there. The Linux files have had less testing than the Windows ones, so please [say how it went](https://github.com/GHOSTRIDER74/Yearlight/issues).

**In a browser:** download `planner.html` and double-click it. The browser and the app do not share data. Use **Export** and **Import** in Settings to move it.

Coming from "2027 Planner" 1.0.0? Yearlight 2.0.0 brings your data across the first time it starts, and leaves the old files where they are.

## Where your data lives

| | Windows | Linux |
| --- | --- | --- |
| Your planner | `%APPDATA%\Yearlight\planner.json` | `~/.config/Yearlight/planner.json` |
| Last 30 daily backups | `Documents\Yearlight` | `~/Documents/Yearlight` |

Uninstalling or updating never deletes these.

## Build it yourself

You need Node 22 or newer. The page itself needs no packages:

    node build.mjs             # joins src/ into planner.html
    node tools/check.mjs       # runs the self-test in Chrome or Edge

The desktop app:

    cd desktop
    npm ci
    npm test
    npm run build:windows      # on Windows
    npm run build:linux        # on Linux

The files go to `release/`. `planner.html?demo` opens sample data and `planner.html?test` runs the self-test. Neither touches your planner.

Want to help? Start with [CONTRIBUTING.md](CONTRIBUTING.md). What the design learned from, with links, is in [RESEARCH.md](RESEARCH.md).

## Licence

[MIT](LICENSE). The font is Hanken Grotesk, under the [SIL Open Font License](src/fonts/OFL.txt).
