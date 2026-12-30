"use strict";
/* Rings when something is due. The page says what is coming up and this keeps the clock, because a hidden page is slowed down.
   Plain Node with no Electron in it, so it can be tested with a made-up clock.

   An event: { id, kind, at, until, title, body, silent }. The id holds the time too, so a moved block is a new event.
   - It rings only if it was known before it was due. Moving a block into the past, or opening the app late, stays quiet.
   - After a sleep it still rings, unless "until" has passed.
   - It never rings twice. */
const KINDS = ["block", "rest", "focus", "break"];
const DAY = 864e5;
const line = (x, max) => typeof x === "string" ? x.replace(/\s+/g, " ").trim().slice(0, max) : "";

/* Whatever the page sent, only well-formed events come out */
function clean(list) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, 200).filter(e => e && typeof e === "object" && KINDS.includes(e.kind) && Number.isFinite(e.at) && Number.isFinite(e.until) && line(e.id, 200) && line(e.title, 200))
    .map(e => ({ id: line(e.id, 200), kind: e.kind, at: e.at, until: e.until, title: line(e.title, 200), body: line(e.body, 300), silent: e.silent === true }));
}

class Alarms {
  #list = []; #rung = new Map(); #timer = null;

  constructor(ring, o = {}) { this.ring = ring; this.now = o.now || Date.now; this.later = o.later || setTimeout; this.stop = o.stop || clearTimeout; }

  get size() { return this.#list.length; }

  set(list) {
    this.check();                                              /* what is due right now rings before the new list replaces the old one */
    const now = this.now();
    this.#list = clean(list).filter(e => e.at > now && !this.#rung.has(e.id)).sort((a, b) => a.at - b.at);
    this.#arm();
  }
  /* Called by the timer, and at once when the computer wakes */
  check() {
    const now = this.now(), due = this.#list.filter(e => e.at <= now);
    this.#list = this.#list.filter(e => e.at > now);
    for (const [id, at] of this.#rung) if (now - at > 2 * DAY) this.#rung.delete(id);
    for (const e of due) if (!this.#rung.has(e.id)) { this.#rung.set(e.id, now); if (now <= e.until) this.ring(e); }
    this.#arm();
  }
  /* Looks at the clock at least twice a minute: a long timer runs late after sleep or when the clock is changed */
  #arm() {
    if (this.#timer !== null) this.stop(this.#timer);
    this.#timer = this.#list.length ? this.later(() => { this.#timer = null; this.check(); }, Math.max(0, Math.min(this.#list[0].at - this.now(), 30000))) : null;
  }
}

module.exports = { Alarms, clean };
