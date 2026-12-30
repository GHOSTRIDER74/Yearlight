# Yearlight

A personal planner that works offline and keeps everything on your own computer.
Get the files to install from the [Releases page](https://github.com/GHOSTRIDER74/Yearlight/releases/latest).

The app itself still calls itself "2027 Planner". It gets the new name in the next version.

## Install on Windows

Double-click `2027-Planner-Setup-1.0.0.exe`. It needs no admin rights and adds a Start menu and a desktop shortcut.

The app is not signed with a paid certificate, so Windows may say "Windows protected your PC".
Choose **More info**, then **Run anyway**.

`2027-Planner-Portable-1.0.0.exe` runs without installing. It unpacks itself every time, so it starts more slowly.
Both use the same data.

## Install on Linux

**Ubuntu, Debian and Mint:** use the .deb.

    sudo apt install ./2027-planner_1.0.0_amd64.deb

**Other systems:** use the AppImage.

    chmod +x 2027-Planner-1.0.0-x86_64.AppImage
    ./2027-Planner-1.0.0-x86_64.AppImage

Ubuntu 24.04 and newer do not let an AppImage use its safety sandbox. The planner then says so and does not open.
The .deb brings the permission it needs, so use that one there.

The Linux version has been tested in Ubuntu 24.04 inside Windows (WSL), but not yet on a real Linux computer.
If you try it on one, please [say how it went](https://github.com/GHOSTRIDER74/Yearlight/issues).

## Use it in a browser

Double-click `planner.html`. The browser and the app do not share data.
To move it, press **Export** in the browser's Settings. The app offers to bring that file in when it starts for the first time.
Later on, use **Import** in the app's Settings.

## Where your data lives

| | Windows | Linux |
| --- | --- | --- |
| Your planner | `%APPDATA%\2027 Planner\planner.json` | `~/.config/2027 Planner/planner.json` |
| Last 30 daily backups | `Documents\2027 Planner` | `~/Documents/2027 Planner` |

Uninstalling or updating never deletes these. To go back to a backup: **Import** in Settings, then pick the file.

## Rebuild

You need Node 22 or newer.

    cd desktop
    npm ci
    npm test
    npm run build:windows     # on Windows
    npm run build:linux       # on Linux, in a folder on a Linux disk (not /mnt/c or /mnt/f)

The results go to `release/`. `planner.html` is the only copy of the interface: the app packs that same file.
`planner.html?test` runs the self-test and `planner.html?demo` opens sample data. Neither touches your planner.

## Licence

[MIT](LICENSE). Use it, change it and share it.
