import { describe, expect, it } from 'vitest';
import * as A from 'astronomy-engine';
import { SkyFrame } from './sky';
import { encToSky, oneStar, skyToEnc, twoStar, type Model, type Sample } from './pointing';
import { mulMM, rotZ, sep, transpose, type AltAz, type Mat3 } from './vec';

const site = { lat: 40.0, lon: -75.2 };
const date = new Date(Date.UTC(2026, 11, 29, 3, 0, 0)); // 28 Dec 2026, 10 PM EST

describe('SkyFrame', () => {
  it('matches astronomy-engine Horizon for a J2000 star (Sirius)', () => {
    const f = new SkyFrame(date, site);
    const raH = 6.752477, dec = -16.716116; // J2000
    const mine = f.altaz(raH * 15, dec);
    // reference: precess J2000 → of-date, then Horizon (no refraction)
    const t = A.MakeTime(date);
    const vec = A.VectorFromSphere(new A.Spherical(dec, raH * 15, 1), t);
    const eqd = A.RotateVector(A.Rotation_EQJ_EQD(t), vec);
    const s = A.EquatorFromVector(eqd);
    const ref = A.Horizon(t, new A.Observer(site.lat, site.lon, 0), s.ra, s.dec);
    expect(Math.abs(mine.alt - ref.altitude)).toBeLessThan(0.01);
    expect(Math.abs(((mine.az - ref.azimuth + 540) % 360) - 180)).toBeLessThan(0.01);
  });

  it('puts Polaris at about the site latitude, due north', () => {
    const p = new SkyFrame(date, site).altaz(37.95, 89.264);
    expect(Math.abs(p.alt - site.lat)).toBeLessThan(1);
    expect(Math.min(p.az, 360 - p.az)).toBeLessThan(1.5);
  });

  it('gives the Moon a sensible size', () => {
    const m = new SkyFrame(date, site).body('Moon');
    expect(m.sizeArcmin!).toBeGreaterThan(28);
    expect(m.sizeArcmin!).toBeLessThan(35);
  });
});

// A "true" mount: tilted tripod + azimuth offset + index error, unknown to the app.
function rotX(deg: number): Mat3 {
  const c = Math.cos((deg * Math.PI) / 180), s = Math.sin((deg * Math.PI) / 180);
  return [
    [1, 0, 0],
    [0, c, -s],
    [0, s, c],
  ];
}
const truth: Model = { R: mulMM(rotX(1.5), rotZ(-7)), zAlt: 1.2, stars: [] };
const sample = (sky: AltAz, name: string): Sample => ({ sky, enc: skyToEnc(truth, sky), name, t: 0 });

describe('pointing model', () => {
  it('round-trips sky → enc → sky', () => {
    const p = { az: 123.4, alt: 37.8 };
    const back = encToSky(truth, skyToEnc(truth, p));
    expect(sep(p, back)).toBeLessThan(1e-9);
  });

  it('one star fixes the pointing at that star exactly', () => {
    const s = sample({ az: 140, alt: 35 }, 'A');
    const m = oneStar(s);
    expect(sep(encToSky(m, s.enc), s.sky)).toBeLessThan(1e-6);
  });

  it('two stars recover a tilted, rotated mount with index error', () => {
    const m = twoStar(sample({ az: 140, alt: 35 }, 'A'), sample({ az: 250, alt: 55 }, 'B'));
    expect(Math.abs(m.zAlt - truth.zAlt)).toBeLessThan(1e-4);
    for (const p of [{ az: 10, alt: 20 }, { az: 200, alt: 70 }, { az: 300, alt: 15 }]) {
      const enc = skyToEnc(truth, p);
      expect(sep(encToSky(m, enc), p)).toBeLessThan(0.001);
      const e2 = skyToEnc(m, p);
      expect(Math.abs(e2.alt - enc.alt)).toBeLessThan(0.001);
    }
    expect(m.quality!.tiltDeg).toBeGreaterThan(1);
  });

  it('transpose is the inverse for a rotation', () => {
    const R = truth.R, I = mulMM(transpose(R), R);
    expect(Math.abs(I[0][0] - 1) + Math.abs(I[0][1]) + Math.abs(I[1][1] - 1)).toBeLessThan(1e-12);
  });
});

describe('SkyFrame.toRaDec', () => {
  it('inverts altaz()', () => {
    const f = new SkyFrame(date, site);
    const p = f.altaz(83.82, -5.39);
    const back = f.toRaDec(p);
    expect(Math.abs(back.ra - 83.82)).toBeLessThan(1e-6);
    expect(Math.abs(back.dec + 5.39)).toBeLessThan(1e-6);
  });
});

describe('pointing model guards', () => {
  it('two samples at the same motor position give a non-finite model (the controller rejects it)', () => {
    const enc = { az: 0, alt: 0 };
    const m = twoStar({ sky: { az: 140, alt: 35 }, enc, name: 'A', t: 0 }, { sky: { az: 250, alt: 55 }, enc, name: 'B', t: 0 });
    const finite = m.R.every((r) => r.every(Number.isFinite)) && Number.isFinite(m.zAlt);
    expect(finite).toBe(false);
  });
});

import { longWay, unwrapWaypoints } from '../app/safety';
describe('cable unwrap path', () => {
  it('splits a long turn into short-way steps that go the chosen way', () => {
    const wps = unwrapWaypoints(10, -300, 150); // 300° anticlockwise from az 10
    expect(wps.length).toBe(2);
    expect(wps[0]).toBeCloseTo(220, 6); // 10 − 150 → 220
    expect(wps[1]).toBeCloseTo(70, 6); // 10 − 300 → 70
  });
  it('long way is the other way round', () => {
    expect(longWay(60)).toBe(-300);
    expect(longWay(-100)).toBe(260);
  });
});
