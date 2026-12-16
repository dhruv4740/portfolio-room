// Engine speed from road speed and gear for the outside car: idle about 800 rpm, redline 6500, five gears (reverse is its own low gear).
// Upshifts drop the revs a little and cut the throttle for a moment; downshifts blip them. Pure maths, shared with the offline audio render.
const IDLE = 800, RED = 6500, VMAX = [5.5, 9.5, 13.5, 17.5, 24]; // road speed (m/s) at redline in each gear
export function createGearbox() {
  let gear = 1, rpm = IDLE, dip = 0, shiftT = 0, lock = 0;
  const raw = (g, sp) => IDLE + (RED - IDLE) * Math.min(1.08, sp / VMAX[g - 1]);
  return {
    // sp: road speed m/s (>= 0), thr 0..1, rev: reversing. Returns the engine rpm, the gear and the throttle after the shift cut.
    step(dt, sp, thr, rev) {
      let tgt, cut = 1;
      if (rev) { gear = -1; tgt = IDLE + sp * 330 + thr * 700; }
      else {
        if (gear < 1) gear = 1;
        if (shiftT > 0) { shiftT -= dt; cut = 0.12; }
        else if (!lock) {
          if (gear < 5 && thr > 0.1 && raw(gear, sp) > 3300 + 2900 * thr && sp > VMAX[gear - 1] * 0.6) { gear++; shiftT = 0.2; dip = -750; }
          else if (gear > 1 && (raw(gear, sp) < 1900 || (thr < 0.5 && raw(gear - 1, sp) < 4000))) { gear--; dip = 650; }
        }
        if (lock) gear = lock;
        tgt = Math.max(raw(gear, sp), IDLE + thr * 3300 * (1 - Math.min(1, sp / 4)));
      }
      dip *= Math.exp(-dt / 0.25); rpm += (Math.min(RED, tgt + dip) - rpm) * (1 - Math.exp(-dt / 0.07));
      return { rpm, gear, thr: thr * cut, shifting: shiftT > 0 };
    },
    lock(g) { lock = g; if (g) gear = g; },
    gear: () => gear,
  };
}
export const ENGINE = { IDLE, RED, VMAX };
