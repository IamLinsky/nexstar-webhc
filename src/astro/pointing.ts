// Alt-az pointing model: maps the sky (local alt/az) to motor positions and back.
//
// Motor positions ("enc") are what the motor controllers report, in degrees:
//   az: 0..360, grows clockwise seen from above (same sense as azimuth),
//   alt: signed, grows upwards.
// After "north & level" + SET_POSITION(0, 0), enc ≈ sky. The model corrects:
//   - zAlt: altitude index error (tube wasn't exactly level when homed), added to enc.alt;
//   - R: a rotation from sky to mount (azimuth offset and tripod tilt).
// 1 star → azimuth offset + index error. 2 stars → full rotation (tilt) + index error,
// with the rotation from the two-star triad method (Toshimi Taki).
import { IDENTITY, cross, mulMM, mulMV, norm, rotZ, sepV, toAltAz, transpose, vec, wrap360, dAz, type AltAz, type Mat3 } from './vec';

export type Sample = { sky: AltAz; enc: AltAz; name: string; t: number };

export type Model = {
  R: Mat3; // sky vector → mount vector
  zAlt: number; // degrees added to the encoder altitude
  stars: Sample[];
  quality?: { sepError: number; tiltDeg: number }; // only for 2 stars
};

export const HOME_MODEL: Model = { R: IDENTITY, zAlt: 0, stars: [] };

export function skyToEnc(m: Model, sky: AltAz): AltAz {
  const p = toAltAz(mulMV(m.R, vec(sky.az, sky.alt)));
  return { az: p.az, alt: p.alt - m.zAlt };
}

export function encToSky(m: Model, enc: AltAz): AltAz {
  return toAltAz(mulMV(transpose(m.R), vec(enc.az, enc.alt + m.zAlt)));
}

export function oneStar(s: Sample): Model {
  // mount az = sky az + offset; mount alt (corrected) = sky alt
  const off = dAz(s.sky.az, s.enc.az);
  return { R: rotZ(off), zAlt: s.sky.alt - s.enc.alt, stars: [s] };
}

/** Rotation taking the triad built from (a1, a2) onto the triad built from (b1, b2). */
function triadRotation(a1: AltAz, a2: AltAz, b1v: [number, number, number], b2v: [number, number, number]): Mat3 {
  const tri = (v1: [number, number, number], v2: [number, number, number]): Mat3 => {
    const e1 = norm(v1);
    const e2 = norm(cross(v1, v2));
    const e3 = cross(e1, e2);
    return [e1, e2, e3]; // rows
  };
  const S = tri(vec(a1.az, a1.alt), vec(a2.az, a2.alt));
  const M = tri(b1v, b2v);
  // R = Mᵀ·S maps S's rows onto M's rows: R·s_i = m_i
  return mulMM(transpose(M), S);
}

export function twoStar(s1: Sample, s2: Sample): Model {
  const skySep = sepV(vec(s1.sky.az, s1.sky.alt), vec(s2.sky.az, s2.sky.alt));
  const encSep = (z: number) => sepV(vec(s1.enc.az, s1.enc.alt + z), vec(s2.enc.az, s2.enc.alt + z));
  // Find the altitude index error z that makes the two separations agree. Scan, then bisect
  // on the root closest to 0. If there's no exact root, take the best z in range.
  const f = (z: number) => encSep(z) - skySep;
  let best = 0, bestAbs = Math.abs(f(0));
  let root: number | null = null;
  const step = 0.25, lim = 20;
  for (let z = -lim; z < lim; z += step) {
    const a = f(z), b = f(z + step);
    if (Math.abs(b) < bestAbs) { bestAbs = Math.abs(b); best = z + step; }
    if (a === 0 || a * b < 0) {
      let lo = z, hi = z + step;
      for (let i = 0; i < 40; i++) {
        const mid = (lo + hi) / 2;
        if (f(lo) * f(mid) <= 0) hi = mid; else lo = mid;
      }
      const r = (lo + hi) / 2;
      if (root === null || Math.abs(r) < Math.abs(root)) root = r;
    }
  }
  const zAlt = root ?? best;
  const R = triadRotation(s1.sky, s2.sky, vec(s1.enc.az, s1.enc.alt + zAlt), vec(s2.enc.az, s2.enc.alt + zAlt));
  // tilt = how far the mount's vertical axis is from the true vertical
  const up = mulMV(transpose(R), [0, 0, 1]);
  const tiltDeg = Math.acos(Math.max(-1, Math.min(1, up[2]))) * (180 / Math.PI);
  return { R, zAlt, stars: [s1, s2], quality: { sepError: Math.abs(f(zAlt)), tiltDeg } };
}

/** Rebuild from saved samples (1 or 2). */
export function fromSamples(stars: Sample[]): Model {
  if (stars.length >= 2) return twoStar(stars[0], stars[1]);
  if (stars.length === 1) return oneStar(stars[0]);
  return HOME_MODEL;
}

/** Azimuth offset for display (how far "north" was off at home). */
export const azOffset = (m: Model) => dAz(0, skyToEnc(m, { az: 0, alt: 0 }).az);
export { wrap360 };
