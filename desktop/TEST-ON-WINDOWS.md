# Try the app on a PC

What `npm test` cannot show: the real window, the installers, the registry and the update from start to finish.
Tick each step off. If something differs from "Expect", stop and write down what you saw.

## First, the page in a real browser

The new look was built on a computer without a browser. In the project folder:

    node build.mjs --check
    node tools/check.mjs
    node tools/shot.mjs ..\shots --query "demo&now=2027-06-16T17:40" --sizes desk,phone
    node tools/pictures.mjs

Expect: all checks pass with no console errors, and no picture has cut words or panels on top of each other.
Then open `planner.html?demo`, leave it alone for five minutes and read its processor use in Chrome's own task manager (Shift+Esc).
Expect: under 5%, with a short peak about once a minute when the light moves on.

**Use a test account for parts B and C.** An installer always uses the real folders of whoever is signed in, and after installing
it starts the app without any test settings. Windows 11: Settings > Accounts > Other users > Add account. Sign in there, and delete
the account afterwards. Part A needs no test account: it keeps everything in a folder of its own.

Commands are for PowerShell, in the `desktop` folder of the project. You need Node 22 or newer.

    npm ci
    npm test
    npm run build:windows

Expect: all tests pass, and `..\release` holds `Yearlight-Setup-2.0.0.exe` and `Yearlight-Portable-2.0.0.exe`.
If makensis stops with a warning, the cause is most likely `build\installer.nsh`.

Most of parts A, B and C can also run by themselves. This really installs and uninstalls both versions, so it stops when one of
them is installed already, and it belongs in the test account too. `--next` adds part C; its step 1 says how to build that file:

    node ..\tools\upgrade-windows.mjs C:\planner-test --old C:\path\to\2027-Planner-Setup-1.0.0.exe --next ..\release\update\Yearlight-Setup-2.0.1.exe

## A. Old data, in a separate folder

1. Get `2027-Planner-Portable-1.0.0.exe` from the 1.0.0 release and start it with a test folder:

       $env:PLANNER_DATA_DIR = "C:\planner-test"
       & "C:\path\to\2027-Planner-Portable-1.0.0.exe"

2. Set it up, add a block, a habit, a journal entry and a workout. In Settings turn on "Start with my computer". Quit it from the tray.
3. Note the size and date of `C:\planner-test\data\planner.json`.
4. In the same PowerShell window: `& ..\release\Yearlight-Portable-2.0.0.exe`

   Expect: "Welcome to version 2.0.0", saying that the data came across, then everything from step 2.
   `C:\planner-test\yearlight\planner.json` and `C:\planner-test\documents\Yearlight` exist. The file from step 3 has not changed.
   Settings > "Copies to go back to" lists the older copies. "Start with my computer" is still on.
5. `reg query HKCU\Software\Microsoft\Windows\CurrentVersion\Run`. Expect: "Yearlight test" and no "2027 Planner test".
6. Add five blocks in Yearlight and quit it. Start 1.0.0 with the same folder again, add a block, quit it and start Yearlight.
   Expect: your planner as it was in Yearlight, and a line saying that 2027 Planner holds newer entries.
   Press "Look at the other one". Expect: a sheet that counts what is in it. Cancel changes nothing.
7. Quit and start again. Expect: no welcome, nothing copied twice.
8. Turn "Start with my computer" off, quit, and delete `C:\planner-test`.

Before going on: `Remove-Item Env:PLANNER_DATA_DIR`

## B. The installer replaces 1.0.0 (test account)

1. Install `2027-Planner-Setup-1.0.0.exe`. Add some data. Turn on "Start with my computer". Pin it to the taskbar.
2. Leave it running, and install `Yearlight-Setup-2.0.0.exe`.

   Expect: it may ask to close the app first, so press OK. Then it installs and opens Yearlight with all the data.
3. Check:
   - Settings > Apps > Installed apps: one entry, Yearlight 2.0.0. No 2027 Planner.
   - Start menu and desktop: one Yearlight shortcut each, no 2027 Planner. An old taskbar pin may stay behind and do nothing: unpin it.
   - `dir "$env:LOCALAPPDATA\Programs"`: the folder is still `planner-2027`. That is intended. It holds `Yearlight.exe` and no `2027 Planner.exe`.
   - `reg query HKCU\Software\Microsoft\Windows\CurrentVersion\Run`: "Yearlight" and no "2027 Planner".
   - `%APPDATA%\2027 Planner` and `Documents\2027 Planner` are still there.
4. Restart the computer. Expect: Yearlight starts in the tray.
5. Once more from step 1, but switch the entry off in Task Manager > Startup apps before installing 2.0.0. Expect: it stays off.
6. Uninstall Yearlight. Expect: no shortcuts, no "Yearlight" in the `reg query` from step 3, and the data folders still there.
7. Install 2.0.0 on its own. Expect: the folder is `Programs\yearlight`, and there is no welcome for a new planner.

## C. Updating (test account, with a stand-in for GitHub)

1. Build a version to update to, into a folder of its own:

       npx electron-builder --win nsis --x64 "-c.extraMetadata.version=2.0.1" "-c.directories.output=../release/update"

   The news inside stay those of 2.0.0, because only the app's number was changed.
2. Install `Yearlight-Setup-2.0.0.exe`. Quit it from the tray.
3. In one PowerShell window: `node test\fake-releases.js 2.0.1 ..\release\update`
4. In a second one:

       $env:PLANNER_DATA_DIR = "C:\planner-test"; $env:PLANNER_UPDATE_HOME = "http://127.0.0.1:8099/GHOSTRIDER74/Yearlight"
       & (Get-ChildItem "$env:LOCALAPPDATA\Programs\*\Yearlight.exe").FullName

5. Set the planner up and add something. Settings > Version and updates > Check for updates. Expect: "Version 2.0.1 is out."
6. **Damaged download.** Put a file `SHA256SUMS.txt` into `..\release\update` with 64 zeros, a space, a star and `Yearlight-Setup-2.0.1.exe`.
   Restart the server from step 3, then press Update now.
   Expect: "The download does not match its published checksum". The planner goes on, and `C:\planner-test\yearlight\Updates` is empty or gone.
7. **Offline.** Stop the server with Ctrl+C and press Check for updates. Expect: "GitHub could not be reached". The planner goes on.
8. **Older version.** `node test\fake-releases.js 1.0.0 ..\release\update`, then Check for updates. Expect: "You have the newest version."
9. **PowerShell blocked.** Delete `SHA256SUMS.txt`, start the server from step 3 again and block PowerShell, for example with AppLocker.
   Press Check for updates, then Update now. Expect: "This computer does not let the app start the installer safely" with
   "Open the download page", and nothing is installed. Take the block off again.
10. **The real thing.** Press Check for updates and then Update now.
   Expect: the download counts up, the app closes, a small installer window shows, and version 2.0.1 opens. It opens with the
   test account's own data folder, not `C:\planner-test`, because installers do not pass such settings on.
   `C:\planner-test\documents\Yearlight` holds `planner-2027-before-2.0.1.json`.
11. Start the portable 2.0.0 with the two settings of step 4 and check for updates. Expect: "Open the download page" and no "Update now".

## D. With the real GitHub

1. Start any 2.0.0 without `PLANNER_UPDATE_HOME` and press Check for updates.
   Expect, while 2.0.0 is the newest release or not released yet: "You have the newest version."
2. After 2.0.1 or later is published with its `SHA256SUMS.txt`: update from 2.0.0 once for real.

## E. Linux, Ubuntu or Debian

1. `sudo apt install ./2027-planner_1.0.0_amd64.deb`, start it, add data, turn on "Start with my computer", quit.
2. `sudo apt install ./yearlight_2.0.0_amd64.deb`. Expect: apt says it removes planner-2027.
3. Start Yearlight. Expect: all the data, and `~/.config/autostart` holds `yearlight.desktop` only.
4. Check for updates. Expect: only "Open the download page", never "Update now".
