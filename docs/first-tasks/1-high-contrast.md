# Show the chosen things in Windows high contrast mode

Labels: good first issue, accessibility

Windows high contrast themes remove background colours. The day chosen in the strip, the pressed button in a group and a ticked habit then look like the others.

**What to do:** add a `@media (forced-colors: active)` block at the end of `src/css/components.css` that gives chosen things a border or the system colour `Highlight`. Look for `[aria-pressed="true"]`, `[aria-current]` and `[aria-checked="true"]`. In the strip of days, the chosen day is `.strip .d.sel`, and `[aria-current]` there is today.

**Done when:** in Edge, with "Emulate CSS media feature forced-colors: active" on, you can tell what is chosen on Today, Week and Focus.
