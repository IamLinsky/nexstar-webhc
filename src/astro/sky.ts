// Time + place → where things are in the local sky, using astronomy-engine.
import * as A from 'astronomy-engine';
import { D2R, R2D, type AltAz, type Vec3 } from './vec';

export type Site = { lat: number; lon: number; elev?: number; label?: string };

/** Unit vector of a J2000 (EQJ) direction, astronomy-engine's equatorial frame. */
export function eqjVec(raDeg: number, decDeg: number): Vec3 {
  const cd = Math.cos(decDeg * D2R);
  return [cd * Math.cos(raDeg * D2R), cd * Math.sin(raDeg * D2R), Math.sin(decDeg * D2R)];
}

export type PlanetId = 'Sun' | 'Moon' | 'Mercury' | 'Venus' | 'Mars' | 'Jupiter' | 'Saturn' | 'Uranus' | 'Neptune';

/**
 * Everything that depends only on the moment and the site. Build one per frame / tick.
 * Star positions come from one rotation matrix (fast enough for thousands of stars).
 */
export class SkyFrame {
  readonly obs: A.Observer;
  readonly t: A.AstroTime;
  /** Row-major 3×3 matrix: EQJ vector → local (east, north, up) vector. */
  readonly m: number[];

  constructor(readonly date: Date, readonly site: Site) {
    this.obs = new A.Observer(site.lat, site.lon, site.elev ?? 0);
    this.t = A.MakeTime(date);
    // astronomy-engine HOR frame: x = north, y = west, z = zenith.
    // RotateVector computes out_i = sum_j rot[j][i] * in_j.
    const r = A.Rotation_EQJ_HOR(this.t, this.obs).rot;
    const north = [r[0][0], r[1][0], r[2][0]];
    const west = [r[0][1], r[1][1], r[2][1]];
    const up = [r[0][2], r[1][2], r[2][2]];
    this.m = [-west[0], -west[1], -west[2], north[0], north[1], north[2], up[0], up[1], up[2]];
  }

  /** EQJ unit vector → local (east, north, up) vector (geometric, no refraction). */
  local(v: Vec3 | Float32Array, i = 0): Vec3 {
    const m = this.m, x = v[i], y = v[i + 1], z = v[i + 2];
    return [m[0] * x + m[1] * y + m[2] * z, m[3] * x + m[4] * y + m[5] * z, m[6] * x + m[7] * y + m[8] * z];
  }

  /** J2000 RA/Dec (degrees) → alt/az. `refract` adds normal atmospheric refraction (for pointing). */
  altaz(raDeg: number, decDeg: number, refract = false): AltAz {
    const v = this.local(eqjVec(raDeg, decDeg));
    const alt = Math.asin(Math.max(-1, Math.min(1, v[2]))) * R2D;
    const az = ((Math.atan2(v[0], v[1]) * R2D) % 360 + 360) % 360;
    return { az, alt: refract ? alt + A.Refraction('normal', alt) : alt };
  }

  /** Topocentric, apparent alt/az of a solar-system body (refraction included when asked). */
  private memo = new Map<string, AltAz & { illum?: number; phase?: number; sizeArcmin?: number; mag?: number }>();
  body(id: PlanetId, refract = false): AltAz & { illum?: number; phase?: number; sizeArcmin?: number; mag?: number } {
    const key = id + (refract ? 'r' : '');
    const hit = this.memo.get(key);
    if (hit) return hit;
    const out = this.computeBody(id, refract);
    this.memo.set(key, out);
    return out;
  }

  private computeBody(id: PlanetId, refract: boolean): AltAz & { illum?: number; phase?: number; sizeArcmin?: number; mag?: number } {
    const b = A.Body[id];
    const eq = A.Equator(b, this.t, this.obs, true, true);
    const hor = A.Horizon(this.t, this.obs, eq.ra, eq.dec, refract ? 'normal' : undefined);
    const out: AltAz & { illum?: number; phase?: number; sizeArcmin?: number; mag?: number } = { az: hor.azimuth, alt: hor.altitude };
    if (id !== 'Sun') {
      try {
        const il = A.Illumination(b, this.t);
        out.illum = il.phase_fraction;
        out.phase = il.phase_angle;
        out.mag = il.mag;
      } catch {
        /* some bodies have no magnitude model */
      }
    }
    if (id === 'Moon') out.sizeArcmin = (2 * 1737.4 / (eq.dist * A.KM_PER_AU)) * R2D * 60;
    return out;
  }

  /** Local alt/az (geometric) → J2000 RA/Dec in degrees. The matrix is a rotation, so its transpose inverts it. */
  toRaDec(p: AltAz): { ra: number; dec: number } {
    const ca = Math.cos(p.alt * D2R);
    const l = [ca * Math.sin(p.az * D2R), ca * Math.cos(p.az * D2R), Math.sin(p.alt * D2R)];
    const m = this.m;
    const x = m[0] * l[0] + m[3] * l[1] + m[6] * l[2];
    const y = m[1] * l[0] + m[4] * l[1] + m[7] * l[2];
    const z = m[2] * l[0] + m[5] * l[1] + m[8] * l[2];
    return { ra: ((Math.atan2(y, x) * R2D) + 360) % 360, dec: Math.asin(Math.max(-1, Math.min(1, z))) * R2D };
  }

  /** Remove normal refraction from an apparent altitude (inverse of altaz(..., true)). */
  static unrefract(p: AltAz): AltAz {
    return { az: p.az, alt: p.alt + A.InverseRefraction('normal', p.alt) };
  }

  /** Local sidereal time in degrees (handy for the readout). */
  lstDeg(): number {
    return (A.SiderealTime(this.t) * 15 + this.site.lon + 720) % 360;
  }
}

/** Moon phase in plain words. */
export function moonPhaseName(date: Date): string {
  const p = A.MoonPhase(date); // 0 = new, 90 = first quarter, 180 = full
  if (p < 10 || p > 350) return 'New Moon';
  if (p < 80) return 'Waxing crescent';
  if (p < 100) return 'First quarter';
  if (p < 170) return 'Waxing gibbous';
  if (p < 190) return 'Full Moon';
  if (p < 260) return 'Waning gibbous';
  if (p < 280) return 'Last quarter';
  return 'Waning crescent';
}
