/* Three planners to look at a page with: nobody's first day, an ordinary one, and far too much of everything.
   Each is code that runs inside the page, on the sample's own storage. */
const EMPTY = `(() => {
  const st = blankState();
  st.profile = { name: "Alex", created: D.today() };
  Store.replace(sanitize(st), "Sample");
})()`;

const NORMAL = "loadDemo()";

const OVERLOADED = `(() => {
  const st = demoState(), today = D.today(), long = "Finish the quarterly planning document with everyone's comments before the meeting that was moved twice";
  st.profile.name = "Alexandria Montgomery-Fitzgerald";
  for (const [id, b] of Object.entries(st.blocks)) if (b.day === today) delete st.blocks[id];
  const put = (i, title, start, end, done) => { st.blocks["o" + i] = { id: "o" + i, title, day: today, start, end, done: !!done }; };
  for (let i = 0; i < 28; i++) {
    const start = 360 + Math.floor(i * 37 / 5) * 5;
    put(i, i % 7 === 3 ? long : ["Stand-up", "Deep work", "Call the bank", "Lunch with Sam", "Pick up the parcel", "1:1 with Maya", "Fix the invoice"][i % 7], start, Math.min(1435, start + [15, 90, 30, 60, 20, 45, 120][i % 7]), i < 13 && i % 4 !== 2);
  }
  put(90, "Overlap A", 600, 720); put(91, "Overlap B", 610, 700); put(92, "Overlap C", 615, 640); put(93, "Overlap D", 630, 735);
  for (let i = 0; i < 18; i++) st.later["ol" + i] = { id: "ol" + i, title: i % 5 === 2 ? long : "Small thing number " + (i + 1), len: 30, order: 10 + i };
  for (let i = 0; i < 11; i++) st.habits["oh" + i] = { id: "oh" + i, name: i === 4 ? "Practise the difficult passage of the piano piece slowly, hands separately" : ["Vitamins", "Floss", "Ten minutes of Spanish", "No phone in bed", "", "Tidy the desk", "Call someone", "Sunscreen", "Journal", "Stretch the hips", "Draw"][i], unit: i % 3 ? "" : "times", order: 10 + i, created: D.add(today, -60), rules: [{ from: D.add(today, -60), type: "daily", days: [], n: 3, target: i % 3 ? 1 : 12 }] };
  for (let i = 0; i < 16; i++) st.goals["og" + i] = { ...Object.values(st.goals)[i % 3], id: "og" + i, name: i % 6 === 1 ? long : "Goal number " + (i + 1), order: 20 + i };
  const ex = Object.keys(EX).slice(0, 11);
  // The last weight in the sample, or one that suits the equipment
  const last = {};
  for (const d of Object.values(st.days)) for (const it of d.workout?.items || []) for (const s of it.sets) if (s.done && s.w) last[it.ex] = s.w;
  const heavy = id => last[id] || (EX[id].type === "barbell" ? 102.5 : 22.5);
  st.days[today] = { ...st.days[today], water: Array.from({ length: 19 }, (_, i) => ({ ml: 250, at: D.ms(today, 400 + i * 30) })), goal: 2500, journal: { mood: 3, energy: 2, highlight: long, text: (long + ". ").repeat(12), at: D.ms(today, 900) },
    workout: { split: "push", runs: [], startedAt: D.ms(today, 1000), items: ex.map((id, n) => ({ ex: id, reps: 8, sets: Array.from({ length: n % 3 ? 4 : 7 }, (_, i) => ({ w: heavy(id), r: 12, done: n < 3, ...(n < 3 ? { at: D.ms(today, 1000 + n * 9 + i) } : {}) })) })) } };
  Store.replace(sanitize(st), "Sample");
})()`;

export const STATES = { empty: EMPTY, normal: NORMAL, overloaded: OVERLOADED };
