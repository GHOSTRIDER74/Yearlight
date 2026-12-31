# A kinder answer when a goal is already there

Labels: good first issue

Press Ctrl K and type "goal plant a tree". Do it twice. The second time no goal is offered, and the desktop quick-add box answers "That has changed meanwhile. Please try again." It should say that the goal is already on the list.

**What to do:** in `src/js/ui/command.js`, look for the row with the id `goal`. When a goal of that name is already there, offer a row that opens the Goals page and says "You already have that goal".

**Done when:** the second try shows that row, nothing is added twice, and a new check in `src/js/tests/years.js` covers it.
