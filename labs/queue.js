/* A reviewer as a queue: changes arrive, one person reviews them one at a time.
   This is the textbook M/M/1 model: arrivals and review times are both irregular, and the
   reviewer never skips or skims. Real days are messier; the shape of the curve is the point. */

export const HOURS = 8;   // working hours in a day

/* share of the day spent reviewing; above 1 the work doesn't fit */
export const busy = (perDay, canReview) => perDay / canReview;

/* average working hours from "ready for review" to "reviewed", or Infinity if the queue never settles */
export const wait = (perDay, canReview) => (perDay < canReview ? HOURS / (canReview - perDay) : Infinity);

/* how many more are waiting after a five-day week, on average, once the work doesn't fit */
export const weeklyGrowth = (perDay, canReview) => Math.max(0, 5 * (perDay - canReview));

/* a small simulation, so the formula above isn't taken on trust */
export function simulate(perDay, canReview, changes = 200_000, seed = 5) {
  let s = seed;
  const rnd = () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
  const gap = rate => -Math.log(1 - rnd()) / rate;
  let arrives = 0, free = 0, total = 0;
  for (let i = 0; i < changes; i++) {
    arrives += gap(perDay);
    free = Math.max(arrives, free) + gap(canReview);
    total += free - arrives;
  }
  return HOURS * total / changes;
}
