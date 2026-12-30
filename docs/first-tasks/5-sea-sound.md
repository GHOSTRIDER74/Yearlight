# A sound of waves for focus sessions

Labels: good first issue

Focus sessions can play rain, wind or brown noise. All of them are made in the browser, with no sound files.

**What to do:** add "Waves" next to the others in `src/js/pages/focus.js`: brown noise that slowly swells and fades. Add the new name to the allowed list in `sanitize()` in `src/js/core/state.js`, or the choice is forgotten.

**Done when:** you can pick Waves, it starts and stops with the session, and the choice is still there after a reload.
