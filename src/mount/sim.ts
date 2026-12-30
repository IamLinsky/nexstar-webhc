// Simulated mount with GT-like behaviour: rates 1–9, fast/slow go-to with measured speeds,
// variable rates, and optionally a deliberate misalignment so alignment has something to fix.
// Motor positions behave like the real ones (0 at power-on, az wraps at 360).
import { mulMM, rotZ, type AltAz, type Mat3 } from '../astro/vec';
import { skyToEnc, type Model } from '../astro/pointing';
import { Cancelled, GOTO_FAST_DPS, GOTO_SLOW_DPS, RATE_DPS, type Axis, type Dir, type MountDriver } from './types';

type AxisState = { pos: number; vel: number; goal: number | null; speed: number; rateDps: number };

export class SimMount implements MountDriver {
  readonly kind = 'sim' as const;
  versions = { az: 'sim', alt: 'sim' };
  onLost?: (why: string) => void;
  private ax: Record<Axis, AxisState> = {
    az: { pos: 0, vel: 0, goal: null, speed: 0, rateDps: 0 },
    alt: { pos: 0, vel: 0, goal: null, speed: 0, rateDps: 0 },
  };
  private last = performance.now();
  private timer: ReturnType<typeof setInterval>;

  /**
   * @param start where the tube "really" points at power-on, in motor degrees. With
   *   misalign, the real sky is offset from the motor zero, like a tripod set up by eye.
   */
  constructor(start: AltAz = { az: 0, alt: 0 }) {
    this.ax.az.pos = start.az;
    this.ax.alt.pos = start.alt;
    this.timer = setInterval(() => this.tick(), 50);
  }

  private tick() {
    const now = performance.now();
    const dt = (now - this.last) / 1000; // real elapsed time, so throttled timers don't slow the sim
    this.last = now;
    for (const k of ['az', 'alt'] as Axis[]) {
      const a = this.ax[k];
      if (a.goal !== null) {
        let d = a.goal - a.pos;
        if (k === 'az') d = ((d % 360) + 540) % 360 - 180; // assume the MC takes the short way
        const stepMax = a.speed * dt;
        if (Math.abs(d) <= stepMax) {
          a.pos = a.goal;
          a.goal = null;
        } else a.pos += Math.sign(d) * stepMax;
      } else {
        a.pos += (a.vel + a.rateDps) * dt;
      }
      if (k === 'alt') a.pos = Math.max(-5, Math.min(92, a.pos)); // hard stops
      if (k === 'az') a.pos = ((a.pos % 360) + 360) % 360;
    }
  }

  // every command first brings the axes up to date with the clock, then answers after a bus-like delay
  private wait = () => {
    this.tick();
    return new Promise((r) => setTimeout(r, 15 + Math.random() * 20)).then(() => this.tick());
  };

  async getPosition() {
    await this.wait();
    return { az: this.ax.az.pos, alt: this.ax.alt.pos };
  }
  async setPosition(p: AltAz) {
    await this.wait();
    this.ax.az.pos = ((p.az % 360) + 360) % 360;
    this.ax.alt.pos = p.alt;
    return true;
  }
  // Commands "in flight" (waiting out the bus delay) are dropped when cancelPending() is called.
  private gen = 0;
  cancelPending() {
    this.gen++;
  }
  async gotoAxis(axis: Axis, deg: number, fast: boolean) {
    const g = this.gen;
    await this.wait();
    if (g !== this.gen) throw new Cancelled();
    const a = this.ax[axis];
    a.vel = 0;
    a.rateDps = 0;
    a.goal = axis === 'az' ? ((deg % 360) + 360) % 360 : deg;
    a.speed = fast ? GOTO_FAST_DPS : GOTO_SLOW_DPS;
    if (fast) a.goal += (Math.random() - 0.5) * 0.04; // fast lands a little off, like the real MC
    return true;
  }
  async slewDone(axis: Axis) {
    await this.wait();
    return this.ax[axis].goal === null;
  }
  async move(axis: Axis, dir: Dir, rate: number) {
    await this.wait();
    const a = this.ax[axis];
    a.goal = null;
    a.rateDps = 0;
    a.vel = dir * RATE_DPS[Math.max(0, Math.min(9, Math.round(rate)))];
    return true;
  }
  async setRate(axis: Axis, arcsecPerSec: number) {
    const g = this.gen;
    await this.wait();
    if (g !== this.gen) throw new Cancelled();
    const a = this.ax[axis];
    a.goal = null;
    a.vel = 0;
    a.rateDps = arcsecPerSec / 3600;
    return true;
  }
  async stop() {
    this.tick();
    for (const a of Object.values(this.ax)) {
      a.goal = null;
      a.vel = 0;
      a.rateDps = 0;
    }
    return true;
  }
  async close() {
    clearInterval(this.timer);
  }

  /** The tripod as it "really" stands: unknown to the app, recovered by alignment. */
  truth: Model = randomTruth();

  /** Practice-mode stand-in for a child centring a star: put the tube exactly on it. */
  centerOn(sky: AltAz) {
    this.tick();
    const e = skyToEnc(this.truth, sky);
    for (const k of ['az', 'alt'] as Axis[]) Object.assign(this.ax[k], { goal: null, vel: 0, rateDps: 0, pos: e[k] });
  }
}

function randomTruth(): Model {
  const r = (x: number) => (Math.random() * 2 - 1) * x;
  const tilt = r(2), c = Math.cos((tilt * Math.PI) / 180), s = Math.sin((tilt * Math.PI) / 180);
  const tiltM: Mat3 = [
    [1, 0, 0],
    [0, c, -s],
    [0, s, c],
  ];
  // compass "north" off by up to 12°, tripod tilt up to 2°, tube level by eye to ±2°
  return { R: mulMM(tiltM, rotZ(r(12))), zAlt: r(2), stars: [] };
}
