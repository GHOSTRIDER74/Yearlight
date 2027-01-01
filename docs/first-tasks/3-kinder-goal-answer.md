# A kinder answer when a goal is already there

Labels: good first issue

Press Ctrl K and type "goal plant a tree". Do it twice. The second time the first row only says "Open the goal Plant a tree", and the next one offers to plan a block called "Goal plant a tree". Nothing says that the goal is already on the list.

**What to do:** in `src/js/ui/command.js`, look for the row with the id `goal`. When a goal of that name is already there, offer a row that says "You already have that goal" and opens the Goals page. The check "a goal typed again opens the goal" in `src/js/tests/pages.js` expects the old first row, so change it too.

**Done when:** the second try shows that row first, nothing is added twice, and a new check in `src/js/tests/years.js` covers it.
