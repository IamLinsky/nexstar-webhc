// Safety checks for automatic moves. These are not settings (docs/frontend-plan.md §5.3a).
// Software is a backup: a grown-up, the lens cap and a covered finder are the real safety.
import { encToSky, skyToEnc, type Model } from '../astro/pointing';
import type { SkyFrame } from '../astro/sky';
import { dAz, sep, type AltAz } from '../astro/vec';

export const SUN_AFTER_ALIGN = 15; // degrees
export const SUN_BEFORE_ALIGN = 45; // the north & level start can be off by 10–20°
export const DAYTIME_SUN_ALT = -6; // civil twilight
export const MAX_ALT = 88; // stay off the hard stop

export type Check = { ok: boolean; why: string };

/**
 * Can we slew from the current motor position to `target` (sky, apparent)?
 * Checks: daytime, altitude limit, Sun exclusion along the whole path (the axes move separately).
 */
export function checkGoto(opts: {
  frame: SkyFrame;
  model: Model;
  enc: AltAz | null;
  target: AltAz;
  altLimit: number;
  practice: boolean; // simulated mount: nothing physical moves, so daytime is allowed
}): Check {
  const { frame, model, enc, target, altLimit, practice } = opts;
  const sun = frame.body('Sun');
  if (!practice && sun.alt > DAYTIME_SUN_ALT)
    return { ok: false, why: "It's daytime: automatic moves are switched off. Keep the lens cap on and never point at the Sun." };
  if (target.alt < altLimit) return { ok: false, why: `It's too low (${target.alt.toFixed(0)}° up). The lowest allowed is ${altLimit}°.` };
  if (target.alt > MAX_ALT) return { ok: false, why: "It's straight overhead, where this mount can't reach well." };
  const zone = model.stars.length ? SUN_AFTER_ALIGN : SUN_BEFORE_ALIGN;
  if (sun.alt > -18) {
    // even at night, check the path while the Sun is not far below the horizon
    if (sep(target, sun) < zone) return { ok: false, why: `Too close to the Sun (${sep(target, sun).toFixed(0)}°).` };
    if (enc) {
      const end = skyToEnc(model, target);
      for (const p of slewPath(enc, end)) {
        if (sep(encToSky(model, p), sun) < zone) return { ok: false, why: 'The way there passes too close to the Sun.' };
      }
    }
  }
  return { ok: true, why: '' };
}

/** Points along a go-to: both axes start together at the same speed; the shorter one stops first. */
export function slewPath(from: AltAz, to: AltAz, n = 40): AltAz[] {
  const daz = dAz(from.az, to.az), dalt = to.alt - from.alt;
  const total = Math.max(Math.abs(daz), Math.abs(dalt)) || 1;
  const pts: AltAz[] = [];
  for (let i = 0; i <= n; i++) {
    const s = (i / n) * total;
    pts.push({
      az: from.az + Math.sign(daz) * Math.min(s, Math.abs(daz)),
      alt: from.alt + Math.sign(dalt) * Math.min(s, Math.abs(dalt)),
    });
  }
  return pts;
}

// ---------------------------------------------------------------- cable wrap
/**
 * Waypoints (azimuth, 0..360) for turning `total` degrees from `startAz` the way we choose (sign of
 * total), in steps of at most `maxStep` so that each absolute go-to (which takes the short way) goes
 * the right way round. The last point is the end azimuth.
 */
export function unwrapWaypoints(startAz: number, total: number, maxStep = 150): number[] {
  const n = Math.max(1, Math.ceil(Math.abs(total) / maxStep));
  return Array.from({ length: n }, (_, i) => (((startAz + (total * (i + 1)) / n) % 360) + 360) % 360);
}

/** The long way round for a short-way turn `delta` (opposite sign, 360° − |delta|). */
export const longWay = (delta: number) => delta - 360 * Math.sign(delta || 1);
