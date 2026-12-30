"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const { Alarms, clean } = require("../lib/alarms.js");

/* A clock that is moved by hand. sleep() moves it without running the timers, as a sleeping computer does. */
function setup() {
  let now = 1e6, n = 0; const timers = new Map(), rang = [];
  const a = new Alarms(e => rang.push(e.id), { now: () => now, later: (f, ms) => { timers.set(++n, [now + ms, f]); return n; }, stop: id => timers.delete(id) });
  const run = to => { for (;;) { const next = [...timers].filter(([, t]) => t[0] <= to).sort((x, y) => x[1][0] - y[1][0])[0]; if (!next) break; timers.delete(next[0]); now = Math.max(now, next[1][0]); next[1][1](); } now = to; };
  return { a, rang, timers, pass: ms => run(now + ms), sleep: ms => { now += ms; }, at: ms => now + ms };
}
const event = (id, at, until = at + 6e5, kind = "block") => ({ id, kind, at, until, title: id });

test("rings on time, once, even when the same list is sent again and again", () => {
  const c = setup(), e = event("gym", c.at(60000)); c.a.set([e]); c.pass(59999); assert.deepEqual(c.rang, []); c.pass(1); assert.deepEqual(c.rang, ["gym"]);
  c.a.set([e]); c.pass(120000); c.a.set([e]); c.a.check(); assert.deepEqual(c.rang, ["gym"]);
});
test("something already past when it is first heard of stays quiet", () => {
  const c = setup(); c.a.set([event("late", c.at(-1000)), event("now", c.at(0))]); c.pass(60000); assert.deepEqual(c.rang, []);
});
test("after sleep it rings if it still matters, and not if it is over", () => {
  const c = setup(); c.a.set([event("over", c.at(60000), c.at(120000)), event("going on", c.at(60000), c.at(9e6)), event("still ahead", c.at(9e6))]);
  c.sleep(36e5); c.a.check(); assert.deepEqual(c.rang, ["going on"]); c.a.check(); assert.deepEqual(c.rang, ["going on"]);
});
test("without a wake-up signal it notices within half a minute", () => {
  const c = setup(); c.a.set([event("focus", c.at(15e5), c.at(9e7), "focus")]); c.sleep(6e6); c.pass(30000); assert.deepEqual(c.rang, ["focus"]);
});
test("a new list that no longer holds a due event still rings it first", () => {
  const c = setup(); c.a.set([event("rest", c.at(90000), c.at(9e5), "rest")]); c.sleep(90000); c.a.set([]); assert.deepEqual(c.rang, ["rest"]);
});
test("skipped or moved in time does not ring", () => {
  const c = setup(); c.a.set([event("rest 1", c.at(90000))]); c.pass(60000); c.a.set([event("rest 2", c.at(60000))]); c.pass(59000); assert.deepEqual(c.rang, []); c.pass(1000); assert.deepEqual(c.rang, ["rest 2"]);
});
test("nothing coming up means no timer at all", () => {
  const c = setup(); c.a.set([]); assert.equal(c.timers.size, 0); c.a.set([event("x", c.at(1000))]); assert.equal(c.timers.size, 1); c.pass(1000); assert.equal(c.timers.size, 0);
});
test("odd input is dropped, long text is cut", () => {
  assert.deepEqual(clean("x"), []); assert.deepEqual(clean([null, 5, {}, { id: "a", kind: "evil", at: 1, until: 2, title: "t" }, { id: "a", kind: "block", at: "1", until: 2, title: "t" }]), []);
  const e = clean([{ id: "a", kind: "block", at: 1, until: 2, title: "t".repeat(999), body: { x: 1 }, silent: "yes" }])[0]; assert.equal(e.title.length, 200); assert.equal(e.body, ""); assert.equal(e.silent, false);
});
