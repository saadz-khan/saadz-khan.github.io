/* When to leave for a bus, and how sure that is. These are the functions the bus app runs on the phone
   (shared/plan.ts in github.com/saadz-khan/will-i-make-my-bus), cut down to one bus that is running on time.

   CURVES are real: how far off the city's live times were, in seconds, 20, 30 and 45 minutes ahead.
   Learned from Calgary buses on 24, 25 and 26 December 2026. A negative number means the bus came early. */
export const CURVES = {"grid":[0,1,2.5,5,7.5,10,15,20,25,30,40,50,60,70,75,80,85,90,92.5,95,97.5,99,100],
  "leads":{
    "3/20":{"gone":0.0069,"n":29052,"q":[-1215,-438,-349,-284,-241,-210,-166,-134,-105,-84,-46,-14,10,45,68,94,128,176,212,265,364,480,3756]},
    "3/30":{"gone":0.0069,"n":15508,"q":[-896,-488,-380,-308,-262,-228,-181,-150,-122,-99,-58,-22,2,36,58,81,115,162,201,251,348,492,3765]},
    "3/45":{"gone":0.0069,"n":4928,"q":[-896,-516,-368,-284,-240,-208,-166,-139,-111,-90,-56,-28,0,24,42,65,92,135,168,219,291,396,888]}}};

/* One made-up trip, in seconds from now. */
export const TRIP = { now: 17 * 3600 + 16 * 60, walk: 480, bus: 1800, arrive: 2640 };

const KEYS = [20, 30, 45];
const near = lead => {
  const min = lead / 60, of = k => CURVES.leads[`3/${k}`];
  if (min <= KEYS[0]) return [[of(KEYS[0]), 1]];
  for (let i = 1; i < KEYS.length; i++) if (min <= KEYS[i]) {
    const w = (min - KEYS[i - 1]) / (KEYS[i] - KEYS[i - 1]);
    return [[of(KEYS[i - 1]), 1 - w], [of(KEYS[i]), w]];
  }
  return [[of(KEYS.at(-1)), 1]];
};
/* share of buses that come earlier than x seconds after the time we were told */
const below = ({ q }, x) => {
  const g = CURVES.grid;
  if (x <= q[0]) return 0;
  if (x > q.at(-1)) return 1;
  let i = 1;
  while (q[i] < x) i++;
  const span = q[i] - q[i - 1];
  return (g[i - 1] + (span ? (x - q[i - 1]) / span : 1) * (g[i] - g[i - 1])) / 100;
};
const early = (lead, x) => near(lead).reduce((s, [c, w]) => s + w * below(c, x), 0);
const gone = lead => near(lead).reduce((s, [c, w]) => s + w * c.gone, 0);

/* Chance of catching the bus when you reach the stop at `at`, and being there by `by`.
   The two kinds of bad luck are added, not multiplied, so the answer is slightly pessimistic, never flattering. */
export const chance = (at, by, t = TRIP) =>
  Math.max(0, 1 - early(t.bus, at - t.bus) - (1 - early(t.arrive, by - t.arrive))) * (1 - gone(t.arrive));

/* The latest moment to be at the stop that still gives the chance you want, or null if none does. */
export const latest = (by, want, t = TRIP) => {
  let lo = t.bus - 3600, hi = t.bus + 1800;
  if (chance(lo, by, t) < want) return null;
  for (let i = 0; i < 22; i++) { const mid = (lo + hi) / 2; if (chance(mid, by, t) >= want) lo = mid; else hi = mid; }
  return Math.floor(lo);
};

/* What the page says: a time to leave that keeps the promise, or "not certain" with the real odds. */
export const answer = (by, want, t = TRIP) => {
  const at = latest(by, want, t);
  if (at !== null) return { sure: true, leave: at - t.walk, odds: chance(at, by, t) };
  const best = latest(by, chance(t.walk, by, t) - 0.01, t);
  return { sure: false, leave: Math.max(0, best - t.walk), odds: chance(Math.max(best, t.walk), by, t) };
};

/* Twenty equally likely arrivals of this bus, in seconds after the predicted time. */
export const twenty = (t = TRIP) => Array.from({ length: 20 }, (_, n) => {
  const p = (n + 0.5) * 5, g = CURVES.grid;
  let i = 1;
  while (g[i] < p) i++;
  return near(t.bus).reduce((s, [{ q }, w]) => s + w * (q[i - 1] + (p - g[i - 1]) / (g[i] - g[i - 1]) * (q[i] - q[i - 1])), 0);
});

export const inTwenty = p => Math.min(20, Math.floor(p * 20 + 1e-6));   // always rounded down
export const clock = (s, t = TRIP) => {
  const m = Math.floor((t.now + s) / 60) % 1440, h = Math.floor(m / 60);
  return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
};
