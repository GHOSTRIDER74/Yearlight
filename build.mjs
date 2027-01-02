/* Joins src/ into the one file people open: planner.html. Needs Node, and nothing else.
     node build.mjs           writes planner.html
     node build.mjs --check   only says whether planner.html matches src/
   The files share one scope and run in the order listed here, so a file may use what an earlier one made. */
import { readFileSync, writeFileSync } from "node:fs";

const CSS = [
  "fonts", "tokens", "layout", "components", "today", "timeline", "workout",
  "habits-goals-focus-journal", "week-year-settings-command", "phone", "desktop", "look", "light", "print",
];
const JS = [
  "core/util", "ui/vdom", "ui/icons", "core/dates", "core/state", "core/zip", "core/store", "core/units", "core/parser",
  "core/blocks", "core/habits", "core/training", "core/quicklog", "core/goals", "core/score", "core/compare", "core/ics",
  "ui/base", "ui/lists", "ui/sheet", "ui/pieces", "ui/frame", "ui/scene", "ui/sky", "ui/figure",
  "pages/focus", "pages/today", "pages/timeline", "pages/workout", "pages/workout-sheets", "pages/workout-days", "pages/workout-cards",
  "pages/habits", "pages/goals", "pages/journal", "pages/week", "pages/rituals", "pages/year", "pages/your-year", "pages/newyear", "pages/calendar-files", "app/updates", "pages/settings",
  "ui/command", "app/demo",
  "tests/kit", "tests/sentences", "tests/days", "tests/habits", "tests/workouts", "tests/goals", "tests/timers", "tests/store", "tests/pages", "tests/app",
  "tests/years", "tests/storage", "tests/ics", "tests/compare", "tests/updates", "tests/look",
  "app/desktop", "app/boot",
];

const here = path => new URL(path, import.meta.url);
const read = path => readFileSync(here(path), "utf8").replace(/\r\n/g, "\n");
const join = (kind, names) => names.map(n => read(`src/${kind}/${n}.${kind}`)).join("").replace(/\n$/, "");
/* The replacement is a function, so a "$" in the source stays a "$" */
const put = (page, mark, text) => {
  if (page.split(mark).length !== 2) throw new Error(`src/index.html needs exactly one ${mark}`);
  return page.replace(mark, () => text);
};

const css = join("css", CSS), js = join("js", JS);
if (/<\/style/i.test(css)) throw new Error("A style file contains </style>, which would end the styles early");
if (/<\/script|<!--/i.test(js)) throw new Error("A script file contains </script or <!--, which would break the page. Split the text in two.");
const page = put(put(read("src/index.html"), "/* build: css */", css), "/* build: js */", js);

if (process.argv.includes("--check")) {
  const fresh = read("planner.html") === page;
  console.log(fresh ? "planner.html matches src/" : "planner.html is out of date. Run: node build.mjs");
  process.exitCode = fresh ? 0 : 1;
} else {
  writeFileSync(here("planner.html"), page);
  console.log(`planner.html written, ${Math.round(Buffer.byteLength(page) / 1024)} KB`);
}
