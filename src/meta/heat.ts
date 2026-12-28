/** What the phone says about itself. `room` is 0 when cold and 1 where it starts to slow itself down; NaN when it does not know. `status` is Android's own scale, 0 to 6. */
export interface Heat { status: number; room: number }
/** Where each step of holding back begins. The picture gives way first; only the last step, where the phone is about to slow itself down, also draws fewer pictures. */
const STEPS = [0.86, 0.91, 0.96, 1], EASE = 0.08;
/** The share of the picture's width that each step draws. Below 0.6 the reeds break up. */
export const SHARE = [1, 0.85, 0.72, 0.62, 0.62];
export const LAST = STEPS.length;

/** The next step of holding back, one at a time: up as the phone warms, and down again only once it is clearly cooler. */
export function hold(now: number, h: Heat): number {
  const known = !Number.isNaN(h.room), goal = Math.max(h.status >= 3 ? LAST : h.status === 2 ? 2 : 0, known ? STEPS.filter((s) => h.room >= s).length : 0);
  if (goal > now) return now + 1;
  if (now > 0 && h.status < 2 && (known ? h.room < STEPS[now - 1] - EASE : h.status === 0)) return now - 1;
  return now;
}
