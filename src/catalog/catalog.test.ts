import { describe, expect, it } from 'vitest';
import { fromRatio } from './lightpollution';
import { summarize, type Hour } from './weather';

describe('light pollution', () => {
  it('maps a pristine sky to ~22 mag/arcsec² and a city to a big penalty', () => {
    expect(fromRatio(0).sqm).toBeCloseTo(22, 5);
    expect(fromRatio(0).name).toBe('Very dark sky');
    const city = fromRatio(20);
    expect(city.sqm).toBeLessThan(19);
    expect(city.name).toBe('City sky');
    expect(city.pen).toBeGreaterThan(0.6);
  });
  it('gets darker as the ratio falls', () => {
    expect(fromRatio(0.5).sqm).toBeGreaterThan(fromRatio(3).sqm);
  });
});

describe('cloud summary', () => {
  const h = (i: number, cloud: number, precip = 0): Hour => ({ t: i * 3600e3, cloud, precip, visKm: null });
  const fmt = (t: number) => `${t / 3600e3}h`;
  it('says when clouds are coming', () => {
    expect(summarize(h(0, 0.1), [h(1, 0.1), h(2, 0.7)], fmt)).toBe('Clear now (10% clouds). Clouds coming: 70% by 2h.');
  });
  it('says when it clears', () => {
    expect(summarize(h(0, 0.9), [h(1, 0.8), h(2, 0.2)], fmt)).toBe('Cloudy now (90%). Clearing around 2h.');
  });
  it('warns about rain', () => {
    expect(summarize(h(0, 1, 0.8), [], fmt)).toMatch(/Rain/);
  });
});
