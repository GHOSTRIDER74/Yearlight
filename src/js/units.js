/* ==================================================================
   UNITS: stored in kg, km and ml, shown in whatever Settings says
   ================================================================== */
const U = (() => {
  const LB = 0.45359237,
    MI = 1.609344,
    OZ = 29.5735295625;
  const st = () => Store.s.settings;
  const trim = (x, d) => {
    const s = x.toFixed(d);
    return s.includes(".") ? s.replace(/\.?0+$/, "") : s;
  };
  const wt = x => {
    const q = Math.round(x * 4) / 4;
    return Math.abs(q - x) < 0.02 ? trim(q, 2) : trim(x, 1);
  };
  return {
    LB,
    MI,
    OZ,
    trim,
    get w() {
      return st().weight;
    },
    get d() {
      return st().distance;
    },
    get v() {
      return st().volume;
    },
    toKg: x => (st().weight === "lb" ? x * LB : x),
    fromKg: kg => (st().weight === "lb" ? kg / LB : kg),
    toKm: x => (st().distance === "mi" ? x * MI : x),
    fromKm: km => (st().distance === "mi" ? km / MI : km),
    toMl: x => (st().volume === "oz" ? x * OZ : x),
    fromMl: ml => (st().volume === "oz" ? ml / OZ : ml),
    num: kg => wt(U.fromKg(kg)),
    weight: kg => `${wt(U.fromKg(kg))} ${st().weight}`,
    lift: (kg, r) => (kg > 0 ? `${U.weight(kg)} × ${r}` : `${r} reps`),
    total: kg => `${Math.round(U.fromKg(kg)).toLocaleString("en-US")} ${st().weight}`,
    dist: km => `${trim(U.fromKm(km), 2)} ${st().distance}`,
    pace(km, sec) {
      const p = Math.round(sec / U.fromKm(km));
      return `${D.mmss(p)} /${st().distance}`;
    },
    water: ml => (st().volume === "oz" ? `${trim(ml / OZ, 1)} oz` : `${Math.round(ml).toLocaleString("en-US")} ml`),
    waterNum: ml => (st().volume === "oz" ? trim(ml / OZ, 1) : Math.round(ml).toLocaleString("en-US")),
    step: () => (st().weight === "lb" ? 5 * LB : 2.5),
    get sip() {
      return st().volume === "oz" ? 8 * OZ : 250;
    },
  };
})();
const e1rm = (w, r) => (r <= 0 ? 0 : w * (1 + r / 30));
