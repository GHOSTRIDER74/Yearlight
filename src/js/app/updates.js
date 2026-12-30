/* ==================================================================
   UPDATES: what the app says about new versions. The page itself never
   touches the network: it only asks the app, and the app asks GitHub.
   In a browser nothing here shows or runs.
   ================================================================== */
const Updates = {
  /* The part of Settings about versions, or null in a browser */
  card: () => null,
  /* A message from the app: { type: "update", ... } */
  hear() {},
  /* Once, after the planner has opened */
  start() {},
};
