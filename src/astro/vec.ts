// Small 3-vector helpers. Local horizontal frame used everywhere in the app:
//   x = east, y = north, z = up.  Azimuth is measured from north towards east.
export type Vec3 = [number, number, number];
export type AltAz = { az: number; alt: number };
export type Mat3 = [Vec3, Vec3, Vec3]; // rows

export const D2R = Math.PI / 180;
export const R2D = 180 / Math.PI;

export const vec = (az: number, alt: number): Vec3 => [
  Math.cos(alt * D2R) * Math.sin(az * D2R),
  Math.cos(alt * D2R) * Math.cos(az * D2R),
  Math.sin(alt * D2R),
];
export const toAltAz = (v: Vec3): AltAz => ({
  az: wrap360(Math.atan2(v[0], v[1]) * R2D),
  alt: Math.asin(clamp(v[2] / Math.hypot(v[0], v[1], v[2]), -1, 1)) * R2D,
});
export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const norm = (a: Vec3): Vec3 => {
  const l = Math.hypot(a[0], a[1], a[2]);
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));
export const wrap360 = (a: number) => ((a % 360) + 360) % 360;
/** Signed difference b - a in (-180, 180]. */
export const dAz = (a: number, b: number) => {
  const d = wrap360(b - a);
  return d > 180 ? d - 360 : d;
};
/** Angular separation in degrees. */
export const sep = (a: AltAz, b: AltAz) => Math.acos(clamp(dot(vec(a.az, a.alt), vec(b.az, b.alt)), -1, 1)) * R2D;
export const sepV = (a: Vec3, b: Vec3) => Math.acos(clamp(dot(norm(a), norm(b)), -1, 1)) * R2D;

export const mulMV = (m: Mat3, v: Vec3): Vec3 => [dot(m[0], v), dot(m[1], v), dot(m[2], v)];
export const transpose = (m: Mat3): Mat3 => [
  [m[0][0], m[1][0], m[2][0]],
  [m[0][1], m[1][1], m[2][1]],
  [m[0][2], m[1][2], m[2][2]],
];
export const mulMM = (a: Mat3, b: Mat3): Mat3 => {
  const bt = transpose(b);
  return [
    [dot(a[0], bt[0]), dot(a[0], bt[1]), dot(a[0], bt[2])],
    [dot(a[1], bt[0]), dot(a[1], bt[1]), dot(a[1], bt[2])],
    [dot(a[2], bt[0]), dot(a[2], bt[1]), dot(a[2], bt[2])],
  ];
};
export const IDENTITY: Mat3 = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
];
/** Rotation about the vertical (z) axis that adds `deg` to every azimuth. */
export const rotZ = (deg: number): Mat3 => {
  // azimuth grows from north (y) towards east (x): a clockwise turn seen from above
  const c = Math.cos(deg * D2R), s = Math.sin(deg * D2R);
  return [
    [c, s, 0],
    [-s, c, 0],
    [0, 0, 1],
  ];
};

export const compass = (az: number) => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(wrap360(az) / 45) % 8];
