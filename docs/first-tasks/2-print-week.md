# Print the week on one page

Labels: good first issue

Printing the Week page now prints dark glass and the menu.

**What to do:** add `src/css/print.css` with a `@media print` block, and put it last in the CSS list in `build.mjs`. Hide the sky, the side bar and the buttons, but keep `.wk-h` (the day) and `.wk-w` (the workout), which are buttons too. Use black text on white, and keep the seven columns on one landscape page.

**Done when:** the print preview of `planner.html?demo#week` in Chrome is one readable page.
