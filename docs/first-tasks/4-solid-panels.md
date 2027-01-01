# Solid panels for people who ask for less transparency

Labels: good first issue, accessibility

Windows and macOS have a setting to reduce transparency. Yearlight still draws glass.

**What to do:** in `src/css/look.css`, add `@media (prefers-reduced-transparency: reduce)` that turns off `backdrop-filter` on `.glass` and uses `var(--solid)` as its background. `src/css/light.css` sets the filter again for `[data-look="light"] .glass`, so cover that too, and `.pop` in `src/css/components.css`, the lists that choices open.

**Done when:** with the setting on, or emulated in Chrome's developer tools, no scene shows through any panel, in the dark look and in the light one.
