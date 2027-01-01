# Security

## Which versions get fixes

Only the [newest release](https://github.com/GHOSTRIDER74/Yearlight/releases/latest). Please try it first, in case the problem is already gone.

## How to report a problem

Please do not open a public issue. Use the private form instead: [Report a vulnerability](https://github.com/GHOSTRIDER74/Yearlight/security/advisories/new). Only you and the maintainer can read it. You need a GitHub account.

Say which version and system you use, how to see the problem again, and what somebody could do with it. Use the sample planner (`planner.html?demo`) and never send your own planner file.

This is a small project, so an answer can take some days. Please wait for a fix before you write about the problem in public.

## What matters most

- The page, or the app, contacts an address that [PRIVACY.md](PRIVACY.md) does not mention.
- An imported planner, calendar file or backup runs code.
- The app installs an update that is not the published one.
- Another website or program gets at a planner through Yearlight.

## Known limits

These are described on purpose and are not secret:

- A planner is not encrypted. Whoever can use your computer account can read it.
- The Windows app is not signed with a paid certificate, so Windows cannot say who made it.
- The installed Windows app checks an update against the checksums in the same GitHub release. That does not help if somebody takes over the project's GitHub account. The portable and the Linux version only open the download page, so there you compare the file with `SHA256SUMS.txt` yourself.
- In Chrome and Edge, every HTML file you open from your disk can read what another one has stored, and so also a planner kept in `planner.html`. The app has a storage of its own.
