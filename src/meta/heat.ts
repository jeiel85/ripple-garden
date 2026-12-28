/** What the phone says about itself. `room` is 0 when cold and 1 where it starts to slow itself down; NaN when it does not know. `status` is Android's own scale, 0 to 6. */
export interface Heat { status: number; room: number }
/** Where each step of holding back begins. The first is well before a hand would notice. */
const STEPS = [0.86, 0.91, 0.96], EASE = 0.08;
/** The share of the picture's width that each step draws. The last step also draws fewer pictures. */
export const SHARE = [1, 0.85, 0.72, 0.72];
export const LAST = STEPS.length;

/** The next step of holding back, one at a time: up as the phone warms, and down again only once it is clearly cooler. */
export function hold(now: number, h: Heat): number {
  const known = !Number.isNaN(h.room), goal = Math.max(h.status >= 3 ? LAST : h.status === 2 ? 2 : 0, known ? STEPS.filter((s) => h.room >= s).length : 0);
  if (goal > now) return now + 1;
  if (now > 0 && h.status < 2 && (known ? h.room < STEPS[now - 1] - EASE : h.status === 0)) return now - 1;
  return now;
}
