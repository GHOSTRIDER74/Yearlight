/* ==================================================================
   YOUR YEAR: the look back at a finished year, and its picture
   ================================================================== */
const YourYear = {
  /* What a finished year held, as nodes to show inside any sheet or page. Never holds journal text. */
  body: year => h("p", { class: "num" }, plural(yearNumbers(year).lit, "day") + " logged"),
  /* Opens it in a sheet of its own */
  open: () => {},
};
