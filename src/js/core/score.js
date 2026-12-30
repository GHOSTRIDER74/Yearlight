/* ---- focus and the day score ---- */
const focusOn = k => sum(dayRec(k).focus || [], f => f.min);
const WEIGHTS = { blocks: 40, habits: 25, workout: 20, water: 15 };
/* parts: { blocks: 0..1 or null, ... }. A null part drops out and the rest are rescaled. */
const scoreFrom = parts => {
  let got = 0,
    of = 0;
  for (const p in WEIGHTS)
    if (parts[p] !== null && parts[p] !== undefined) {
      got += WEIGHTS[p] * clamp(parts[p], 0, 1);
      of += WEIGHTS[p];
    }
  return of ? Math.round((got / of) * 100) : null;
};
const dayParts = memo(k => {
  const b = blocksOn(k),
    hs = Object.values(S().habits).filter(
      x => (!x.archived || habitN(x, k) || (x.ended && k < x.ended)) && habitDue(x, k),
    ),
    w = workoutOn(k),
    goal = waterGoal(k);
  const type = dayType(w.split),
    did = trained(k);
  return {
    b: [b.filter(x => x.done).length, b.length],
    h: [hs.filter(x => habitDone(x, k)).length, hs.length],
    blocks: b.length ? b.filter(x => x.done).length / b.length : null,
    habits: hs.length ? hs.filter(x => habitDone(x, k)).length / hs.length : null,
    workout:
      isRest(w.split) || (type.lost && !w.total)
        ? did
          ? 1
          : null
        : type.type !== "sets"
          ? did
            ? 1
            : 0
          : w.total
            ? w.done / w.total
            : did
              ? 1
              : 0,
    water: goal > 0 ? waterOn(k) / goal : null,
  };
});
const dayUsed = k => {
  const p = dayParts(k),
    r = dayRec(k);
  return (
    p.blocks !== null || p.habits !== null || p.workout !== null || waterOn(k) > 0 || focusOn(k) > 0 || !!r.journal
  );
};
const scoreOn = memo(k => (k > D.today() || !dayUsed(k) ? null : scoreFrom(dayParts(k))));
