/* Joins src/ into the one file people open: planner.html. Needs Node, and nothing else.
     node build.mjs           writes planner.html
     node build.mjs --check   only says whether planner.html matches src/
   The files share one scope and run in the order listed here, so a file may use what an earlier one made. */
import { readFileSync, writeFileSync } from "node:fs";

const CSS = [
  "tokens", "layout", "components", "today", "timeline", "workout",
  "habits-goals-focus-journal", "week-year-settings-command", "phone", "desktop",
];
const JS = [
  "util", "dates", "store", "units", "parser", "domain", "ui", "sky", "figure",
  "focus", "today", "timeline", "workout", "habits", "goals", "journal", "week", "rituals", "year", "settings",
  "command", "demo",
  "tests/kit", "tests/sentences", "tests/days", "tests/habits", "tests/workouts", "tests/goals", "tests/timers",
  "tests/store", "tests/pages", "tests/app",
  "desktop", "boot",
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
