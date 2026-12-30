// The one place that drives the mount: connection, position polling, go-to (fast then slow),
// tracking, the joystick with its watchdog, and STOP. UI components only call these methods.
import { HOME_MODEL, encToSky, fromSamples, skyToEnc, type Model, type Sample } from '../astro/pointing';
import { SkyFrame, type Site } from '../astro/sky';
import { dAz, sep, type AltAz } from '../astro/vec';
import { AuxMount } from './auxmount';
import { longWay, unwrapWaypoints } from '../app/safety';
import { SimMount } from './sim';
import { Cancelled, GOTO_FAST_DPS, RATE_DPS, type Axis, type Dir, type MountDriver } from './types';

/** Something to point at: its apparent (refracted) sky position at any moment. */
export type Target = { name: string; id?: string; at: (f: SkyFrame) => AltAz };

type Status = 'none' | 'connecting' | 'aux' | 'sim';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Speed for a fractional rate level 1..9, between the MOVE rates (they roughly double per step). */
function rateSpeed(level: number): number {
  const lo = Math.max(1, Math.floor(level)), hi = Math.min(9, lo + 1), f = level - lo;
  return Math.exp(Math.log(RATE_DPS[lo]) * (1 - f) + Math.log(RATE_DPS[hi]) * f);
}
/** The MOVE rate 0..9 closest to a speed (on a log scale); 0 below half of rate 1. */
function nearestRate(v: number): number {
  if (v < RATE_DPS[1] * 0.5) return 0;
  let best = 1;
  for (let i = 2; i <= 9; i++) if (Math.abs(Math.log(v / RATE_DPS[i])) < Math.abs(Math.log(v / RATE_DPS[best]))) best = i;
  return best;
}

/** A usable pointing model: every number finite. */
function modelOk(m: Model): boolean {
  return m.R.every((row) => row.every(Number.isFinite)) && Number.isFinite(m.zAlt);
}

export class MountController {
  status = $state<Status>('none');
  versions = $state({ az: '', alt: '' });
  // $state.raw: these objects are replaced, never mutated, and must keep their identity
  // (a deep $state proxy would make `this.tracking === t` false)
  enc = $state.raw<AltAz | null>(null); // last motor position
  answering = $state(true); // false when position polls keep failing
  slewing = $state<string | null>(null); // name of the go-to target
  slewTarget = $state.raw<Target | null>(null); // the go-to target itself
  slewPhase = $state<'fast' | 'slow' | null>(null);
  /** For the progress card: when the go-to started and roughly how long it takes. */
  slewInfo = $state.raw<{ name: string; t0: number; secs: number } | null>(null);
  tracking = $state.raw<Target | null>(null);
  trackPaused = $state.raw<Target | null>(null); // last target, for "resume"
  model = $state.raw<Model>(HOME_MODEL);
  joyActive = $state(false);
  /** Goes up by one every time manual driving starts (a reliable "it was driven since" check). */
  driveCount = $state(0);
  lastError = $state('');

  site: Site = { lat: 40, lon: -75 };
  altLimit = 10;
  trackMode: 'goto' | 'rate' = 'goto';
  onEvent: (msg: string, kind?: 'info' | 'warn' | 'error') => void = () => {};

  private driver: MountDriver | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private op = 0; // bumps on STOP / new go-to / new tracking: running loops notice and quit
  private fails = 0;

  get driverKind() {
    return this.driver?.kind ?? null;
  }
  get sim(): SimMount | null {
    return this.driver instanceof SimMount ? this.driver : null;
  }
  get connected() {
    return this.status === 'aux' || this.status === 'sim';
  }
  frame(at = new Date()) {
    return new SkyFrame(at, this.site);
  }
  /** Where the telescope points in the sky (apparent), via the pointing model. */
  /** Practice mode only: where the pretend telescope really points (its hidden tripod error included). */
  get practiceTrueSky(): AltAz | null {
    const e = this.encNow();
    return this.sim && e ? encToSky(this.sim.truth, e) : null;
  }

  get scopeSky(): AltAz | null {
    const e = this.encNow();
    return e ? encToSky(this.model, e) : null;
  }

  // Between position reads, carry the motion on (up to 0.6 s) so the map moves smoothly.
  private encVel = { az: 0, alt: 0 };
  private encT = 0;
  // ------------------------------------------------------------------ cable wrap
  /** Degrees the azimuth motor has turned since home: clockwise (seen from above) positive. */
  azTurn = $state(0);
  /** How far either way from home the cable may wind (Setup). */
  wrapLimit = 270;
  /** After "Keep tracking" at the limit: how far it may wind before asking again. */
  wrapAllowance = 0;
  /** Called once when tracking reaches the wrap limit (the app offers to unwrap). */
  onWrapLimit: (t: Target) => void = () => {};

  /** What a go-to to `t` would do to the wrap: the short-way turn and where that leaves it. */
  wrapPlan(t: Target): { delta: number; after: number; afterLong: number } | null {
    if (!this.enc) return null;
    const e = skyToEnc(this.model, t.at(this.frame()));
    if (!Number.isFinite(e.az)) return null;
    const delta = dAz(this.enc.az, e.az);
    return { delta, after: this.azTurn + delta, afterLong: this.azTurn + longWay(delta) };
  }

  private setEnc(p: AltAz) {
    const now = performance.now(), prev = this.enc, dt = (now - this.encT) / 1000;
    if (prev) {
      // positions are read several times a second, far less than half a turn apart
      const was = Math.abs(this.azTurn);
      this.azTurn += dAz(prev.az, p.az);
      if (this.joyActive && was <= this.wrapLimit && Math.abs(this.azTurn) > this.wrapLimit)
        this.onEvent(`The cable is now wound ${Math.round(Math.abs(this.azTurn))}° ${this.azTurn > 0 ? 'clockwise' : 'anticlockwise'} from home, past the ${this.wrapLimit}° limit. Turn back the other way.`, 'warn');
    }
    if (prev && dt > 0.05 && dt < 2) this.encVel = { az: dAz(prev.az, p.az) / dt, alt: (p.alt - prev.alt) / dt };
    else this.encVel = { az: 0, alt: 0 };
    this.enc = p;
    this.encT = now;
  }
  encNow(): AltAz | null {
    const e = this.enc;
    if (!e) return null;
    const dt = Math.min(0.6, (performance.now() - this.encT) / 1000);
    if (!this.slewing && !this.joyActive) return e;
    return { az: (e.az + this.encVel.az * dt + 360) % 360, alt: e.alt + this.encVel.alt * dt };
  }

  // ------------------------------------------------------------------ connection
  async connectAux(port: unknown) {
    await this.disconnect();
    this.status = 'connecting';
    try {
      const m = await AuxMount.open(port);
      this.attach(m);
      this.status = 'aux';
      this.versions = { ...m.versions };
      // Something may still be moving from before (a pulled cable leaves a MOVE running).
      await m.stop().catch(() => {});
    } catch (e) {
      this.status = 'none';
      throw e;
    }
  }

  async connectSim() {
    await this.disconnect();
    const m = new SimMount();
    this.attach(m);
    this.status = 'sim';
    this.versions = { ...m.versions };
  }

  private attach(m: MountDriver) {
    this.driver = m;
    this.fails = 0;
    this.answering = true;
    m.onLost = (why) => {
      this.halt();
      this.driver = null;
      this.status = 'none';
      this.enc = null;
      this.onEvent(`Telescope disconnected: ${why}. Turn the telescope's power off if it is still moving.`, 'error');
    };
    // practice mode is free to poll often (no bus), so its movement on the map is smooth
    this.pollTimer = setInterval(() => this.poll(), m.kind === 'sim' ? 100 : 400);
    this.poll();
  }

  async disconnect() {
    this.halt();
    if (this.pollTimer) clearInterval(this.pollTimer);
    this.pollTimer = null;
    const d = this.driver;
    this.driver = null;
    if (d) {
      await d.stop().catch(() => {});
      await d.close().catch(() => {});
    }
    this.status = 'none';
    this.enc = null;
  }

  private polling = false;
  private async poll() {
    const d = this.driver;
    if (!d || this.polling) return;
    this.polling = true;
    try {
      const p = await d.getPosition();
      if (p) {
        this.setEnc(p);
        this.fails = 0;
        if (!this.answering) this.onEvent('The telescope is answering again.');
        this.answering = true;
      } else if (++this.fails === 4) {
        this.answering = false;
        this.onEvent("The telescope stopped answering. Check the cable and the power.", 'warn');
      }
    } catch (e) {
      if (!(e instanceof Cancelled)) this.fails++;
    } finally {
      this.polling = false;
    }
  }

  // ------------------------------------------------------------------ STOP
  /** Cancel every automatic action (no bus traffic). */
  private halt() {
    this.op++;
    // anything the go-to or tracking loop queued must not run after this
    this.driver?.cancelPending();
    this.slewing = null;
    this.slewTarget = null;
    this.slewPhase = null;
    this.slewInfo = null;
    if (this.tracking) this.trackPaused = this.tracking;
    this.tracking = null;
    this.joy = { az: 0, alt: 0 };
    this.joyActive = false;
    if (this.joyTimer) clearInterval(this.joyTimer);
    this.joyTimer = null;
  }

  async stop(): Promise<boolean> {
    this.halt();
    const d = this.driver;
    if (!d) return true;
    const ok = await d.stop().catch(() => false);
    this.sentMove = { az: 0, alt: 0 }; // STOP zeroed both axes on the motors
    this.sentRate = { az: 0, alt: 0 };
    if (!ok) this.onEvent('STOP was not confirmed by both motors. If it keeps moving, switch the telescope off.', 'error');
    return ok;
  }

  // ------------------------------------------------------------------ go-to
  /** Slew to a target (fast, then slow for the last bit), then track it. Resolves when done. */
  /**
   * Slew to a target (fast, then slow for the last bit), then track it. Resolves when done.
   * unwrap: go the long way round in azimuth, so the cable unwinds on the way.
   */
  async goto(t: Target, opts: { unwrap?: boolean } = {}): Promise<boolean> {
    const d = this.driver;
    if (!d) return false;
    const my = ++this.op;
    this.tracking = null;
    this.trackPaused = null;
    this.slewing = t.name;
    this.slewTarget = t;
    const start = this.enc ? encToSky(this.model, this.enc) : null;
    const far = start ? sep(start, t.at(this.frame())) : 90;
    const plan = opts.unwrap ? this.wrapPlan(t) : null;
    const extra = plan ? Math.abs(longWay(plan.delta)) - Math.abs(plan.delta) : 0;
    this.slewInfo = { name: t.name, t0: Date.now(), secs: (far + extra) / GOTO_FAST_DPS + 4 };
    try {
      if (plan) await this.unwrapLeg(t, plan.delta, my);
      if (my !== this.op) return false;
      // Straight line (variable rates) when that mode is on; else GOTO_FAST, which runs both axes at
      // the same speed (a 45° dog-leg). Either way a slow go-to lands it exactly.
      if (this.trackMode === 'rate') await this.rateSlew(t, my);
      if (my !== this.op) return false;
      for (const fast of this.trackMode === 'rate' ? [false] : [true, false]) {
        this.slewPhase = fast ? 'fast' : 'slow';
        const from = this.enc;
        // aim where the target will be when we get there
        const lead = fast && from ? Math.min(60, (sep(encToSky(this.model, from), t.at(this.frame())) / GOTO_FAST_DPS) * 1000) : 0;
        const e = this.clampEnc(skyToEnc(this.model, t.at(this.frame(new Date(Date.now() + lead)))));
        const okA = await d.gotoAxis('az', e.az, fast);
        const okB = await d.gotoAxis('alt', e.alt, fast);
        if (my !== this.op) return false;
        if (!okA || !okB) throw new Error('the motors did not accept the go-to');
        const dist = from ? Math.max(Math.abs(dAz(from.az, e.az)), Math.abs(from.alt - e.alt)) : 180;
        await this.waitArrive(my, fast ? dist / GOTO_FAST_DPS * 2 + 20 : 40);
        if (my !== this.op) return false;
      }
      this.slewing = null;
      this.slewTarget = null;
      this.slewPhase = null;
      this.slewInfo = null;
      this.startTracking(t, my);
      return true;
    } catch (e) {
      if (my === this.op) {
        await this.stop();
        if (!(e instanceof Cancelled)) this.onEvent(`Go-to stopped: ${(e as Error).message}`, 'error');
      }
      return false;
    }
  }

  /**
   * Straight-line slew with the variable-rate commands: the axis with further to go runs at up to
   * GOTO_FAST_DPS, the other proportionally slower, so both arrive together. Slows down near the end
   * and hands over to a slow go-to within ~0.3°. Experimental until 0x06/0x07 are confirmed.
   */
  private async rateSlew(t: Target, my: number) {
    const d = this.driver!;
    this.slewPhase = 'fast';
    const t0 = performance.now();
    while (my === this.op) {
      const p = await d.getPosition();
      if (my !== this.op) return;
      if (!p) throw new Error('no position from the motors');
      this.setEnc(p);
      const e = this.clampEnc(skyToEnc(this.model, t.at(this.frame())));
      const daz = dAz(p.az, e.az), dalt = e.alt - p.alt;
      const dist = Math.max(Math.abs(daz), Math.abs(dalt));
      if (dist < 0.3) break;
      const speed = Math.min(GOTO_FAST_DPS, Math.max(0.2, dist * 0.8)); // °/s, easing off near the end
      await d.setRate('az', (daz / dist) * speed * 3600);
      await d.setRate('alt', (dalt / dist) * speed * 3600);
      if (performance.now() - t0 > 240_000) throw new Error('it took too long to arrive');
      await sleep(250);
    }
    if (my === this.op) {
      await d.setRate('az', 0);
      await d.setRate('alt', 0);
    }
  }

  /** Keep go-tos off the hard stops, and never send a position that isn't a number. */
  private clampEnc(e: AltAz): AltAz {
    if (!Number.isFinite(e.az) || !Number.isFinite(e.alt)) throw new Error('the pointing model gave no valid position: redo the alignment');
    return { az: e.az, alt: Math.max(-2, Math.min(88, e.alt)) };
  }

  /**
   * The unwinding part of an unwrap: azimuth goes the long way round in steps of at most 150° (each
   * absolute go-to takes the short way, so each step goes the way we want); altitude goes straight
   * to the target meanwhile. The normal go-to then finishes from close by.
   */
  private async unwrapLeg(t: Target, delta: number, my: number) {
    const d = this.driver!;
    this.slewPhase = 'fast';
    const wps = unwrapWaypoints(this.enc!.az, longWay(delta), 150);
    const e = this.clampEnc(skyToEnc(this.model, t.at(this.frame())));
    await d.gotoAxis('alt', e.alt, true);
    for (const az of wps.slice(0, -1)) {
      if (my !== this.op) return;
      if (!(await d.gotoAxis('az', az, true))) throw new Error('the motors did not accept the go-to');
      await this.waitArrive(my, 150 / GOTO_FAST_DPS * 2 + 20, ['az']);
    }
  }

  private async waitArrive(my: number, timeoutS: number, axes: Axis[] = ['az', 'alt']) {
    const d = this.driver!;
    const t0 = performance.now();
    const done = { az: !axes.includes('az'), alt: !axes.includes('alt') };
    while (my === this.op) {
      await sleep(400);
      if (my !== this.op) return;
      for (const k of ['az', 'alt'] as Axis[]) if (!done[k]) done[k] = (await d.slewDone(k)) === true;
      if (done.az && done.alt) return;
      if (performance.now() - t0 > timeoutS * 1000) throw new Error('it took too long to arrive');
    }
  }

  // ------------------------------------------------------------------ tracking
  /** Where the motors were when tracking began, so the app can show that they really move. */
  trackStart = $state.raw<{ t0: number; enc: AltAz } | null>(null);
  /** Goes up by one each time tracking sends its correction (for the blinking dot). */
  trackSteps = $state(0);

  startTracking(t: Target, my = ++this.op) {
    this.tracking = t;
    this.trackPaused = null;
    this.trackStart = this.enc ? { t0: Date.now(), enc: { ...this.enc } } : null;
    this.trackLoop(t, my);
  }

  pauseTracking() {
    if (!this.tracking) return;
    const t = this.tracking;
    this.stop().then(() => (this.trackPaused = t));
  }

  /** Keep the telescope on whatever it points at now (a fixed patch of sky). */
  trackHere(name = 'this spot') {
    const s = this.scopeSky;
    if (!s) return;
    const f = this.frame();
    const rd = f.toRaDec(SkyFrame.unrefract(s));
    this.startTracking({ name, at: (fr) => fr.altaz(rd.ra, rd.dec, true) });
  }

  private async trackLoop(t: Target, my: number) {
    const d = this.driver;
    if (!d) return;
    let lastRate = { az: 0, alt: 0 };
    try {
      while (my === this.op && this.tracking === t) {
        const now = this.frame();
        const sky = t.at(now);
        if (Math.abs(this.azTurn) > Math.max(this.wrapLimit, this.wrapAllowance)) {
          // following the sky has wound the cable to the limit: stop and offer to unwrap
          await this.stop();
          this.trackPaused = null;
          this.onWrapLimit(t);
          return;
        }
        if (sky.alt < this.altLimit - 2) {
          this.onEvent(`${t.name} went too low, so tracking stopped.`, 'warn');
          await this.stop();
          this.trackPaused = null;
          return;
        }
        if (this.trackMode === 'rate' && this.enc) {
          // variable rate from the target's motion over the next minute, plus a gentle pull
          // towards the target to correct the error
          const e0 = skyToEnc(this.model, sky);
          const e1 = skyToEnc(this.model, t.at(this.frame(new Date(Date.now() + 60_000))));
          const rate = { az: (dAz(e0.az, e1.az) / 60) * 3600, alt: ((e1.alt - e0.alt) / 60) * 3600 };
          const err = { az: dAz(this.enc.az, e0.az) * 3600, alt: (e0.alt - this.enc.alt) * 3600 };
          const cmd = { az: rate.az + 0.3 * err.az, alt: rate.alt + 0.3 * err.alt };
          for (const k of ['az', 'alt'] as Axis[]) {
            if (my !== this.op) return;
            const c = Math.max(-3600, Math.min(3600, cmd[k]));
            if (Math.abs(c - lastRate[k]) > 0.5) await d.setRate(k, c);
            lastRate[k] = c;
          }
          this.trackSteps++;
          await sleep(1000);
        } else {
          // Plan B: small slow go-tos to where the target will be in 1.5 s
          const e = this.clampEnc(skyToEnc(this.model, t.at(this.frame(new Date(Date.now() + 1500)))));
          await d.gotoAxis('az', e.az, false);
          if (my !== this.op) return;
          await d.gotoAxis('alt', e.alt, false);
          this.trackSteps++;
          await sleep(2000);
        }
      }
    } catch (e) {
      if (!(e instanceof Cancelled) && my === this.op) this.onEvent(`Tracking stopped: ${(e as Error).message}`, 'error');
    }
  }

  // ------------------------------------------------------------------ joystick
  // The stick gives a direction and how far it's pushed. That becomes a speed on the sky, split
  // between the axes in proportion, so the telescope goes the way the stick points. Azimuth moves the
  // view less the higher it points (by cos alt), so that part is scaled up to match.
  //   Variable-rate mode: each axis gets exactly its speed (any direction).
  //   Fixed-speed mode: each axis gets the nearest of the 9 MOVE rates (many directions, in steps).
  private joy = { az: 0, alt: 0 }; // wanted motor speeds, degrees per second (signed)
  private preDrive: Target | null = null; // what it was following before the stick took over
  /** Called when manual driving ends, with what it was following before (or null). */
  onDriveEnd: (prev: Target | null) => void = () => {};
  private sentMove = { az: 0, alt: 0 }; // last MOVE rate sent per axis (signed 0..9)
  private sentRate = { az: 0, alt: 0 }; // last variable rate sent per axis (deg/s)
  private joyBeat = 0;
  private joyTimer: ReturnType<typeof setInterval> | null = null;

  /**
   * Drive with a stick: (x, y) is the deflection (x right = azimuth up, y up = altitude up), length
   * 0..1 (0.15 dead zone); top = the top speed 1..9. Call at least every 300 ms while held: if updates
   * stop for 500 ms (lost touch, frozen tab), the watchdog stops the motors.
   */
  setDrive(x: number, y: number, top: number) {
    if (!this.driver) return;
    const mag = Math.min(1, Math.hypot(x, y));
    let az = 0, alt = 0;
    if (mag >= 0.15) {
      const t = Math.max(1, Math.min(9, top));
      const level = 1 + ((mag - 0.15) / 0.85) * (t - 1); // 1..top, along the stick
      const speed = rateSpeed(level); // degrees per second on the sky
      const cosAlt = Math.max(0.25, Math.cos(((this.enc?.alt ?? 0) * Math.PI) / 180));
      az = ((speed * x) / mag) / cosAlt;
      alt = (speed * y) / mag;
      const cap = RATE_DPS[t];
      az = Math.max(-cap, Math.min(cap, az));
    }
    const was = this.joyActive;
    const active = az !== 0 || alt !== 0;
    if (active && !was) {
      // manual driving pauses go-to and tracking; remember what it was following.
      // halt() clears the joystick state too, so it must come before the new request is set
      // (otherwise the drive looks finished at once, and auto-resume restarts tracking in a loop).
      this.preDrive = this.tracking;
      this.driveCount++;
      if (this.slewing || this.tracking) this.halt();
      this.joyActive = true;
      this.joyTimer = setInterval(() => this.joyTick(), 100);
    }
    this.joy = { az, alt };
    this.joyBeat = performance.now();
    this.joyTick();
  }

  /** Old-style helper (signed rates per axis), kept for the console and tests. */
  setJoystick(az: number, alt: number) {
    const v = [az / 9, alt / 9], m = Math.hypot(v[0], v[1]);
    this.setDrive(v[0], v[1], m ? Math.max(Math.abs(az), Math.abs(alt)) : 1);
  }

  releaseJoystick() {
    this.joy = { az: 0, alt: 0 };
    this.joyTick();
  }

  private joyBusy = false;
  private async joyTick() {
    const d = this.driver;
    if (!d || this.joyBusy) return;
    if (this.joyActive && performance.now() - this.joyBeat > 500) this.joy = { az: 0, alt: 0 }; // watchdog
    this.joyBusy = true;
    try {
      for (const k of ['az', 'alt'] as Axis[]) {
        const want = this.joy[k];
        if (this.trackMode === 'rate') {
          // exact speeds; resend only on a real change
          if (Math.abs(want - this.sentRate[k]) > Math.max(0.0005, Math.abs(this.sentRate[k]) * 0.03) || (want === 0 && this.sentRate[k] !== 0)) {
            await d.setRate(k, want * 3600);
            this.sentRate[k] = want;
          }
        } else {
          const r = Math.sign(want) * nearestRate(Math.abs(want));
          if (r !== this.sentMove[k]) {
            await d.move(k, (r < 0 ? -1 : 1) as Dir, Math.abs(r));
            this.sentMove[k] = r;
          }
        }
      }
    } catch {
      /* cancelled by STOP */
    } finally {
      this.joyBusy = false;
    }
    const idle = this.joy.az === 0 && this.joy.alt === 0 && this.sentMove.az === 0 && this.sentMove.alt === 0 && this.sentRate.az === 0 && this.sentRate.alt === 0;
    if (this.joyActive && idle) {
      this.joyActive = false;
      if (this.joyTimer) clearInterval(this.joyTimer);
      this.joyTimer = null;
      const prev = this.preDrive;
      this.preDrive = null;
      this.onDriveEnd(prev);
    }
  }

  // ------------------------------------------------------------------ alignment
  async setHome(): Promise<boolean> {
    const d = this.driver;
    if (!d) return false;
    await this.stop();
    const ok = await d.setPosition({ az: 0, alt: 0 });
    if (ok) {
      this.model = HOME_MODEL;
      this.enc = { az: 0, alt: 0 };
      this.azTurn = 0; // home: the cable hangs straight
      this.wrapAllowance = 0;
    }
    return ok;
  }

  /** Record "it's centred" for an alignment target. Returns the new model. */
  async addAlignStar(name: string, t: Target, keep: Sample[]): Promise<Model | null> {
    const d = this.driver;
    if (!d) return null;
    const f = this.frame();
    const sky = t.at(f);
    await this.stop();
    const enc = await d.getPosition();
    if (!enc) return null;
    this.enc = enc;
    // two stars too close together (or the same one twice) can't fix the tilt: replace instead
    const kept = keep.filter((k) => sep(k.sky, sky) > 15);
    let stars = [...kept, { name, sky, enc, t: Date.now() }].slice(-2);
    // Two targets only fix the tripod tilt if the telescope really turned between them. If the motors
    // barely moved (e.g. "centred" pressed twice without driving) the maths has nothing to work with:
    // keep this target alone instead of a broken model.
    if (stars.length === 2) {
      const moved = sep(stars[0].enc, stars[1].enc);
      if (moved < 10) {
        this.onEvent(`The telescope only turned ${moved.toFixed(1)}° between the two targets, so the second one can't fix the tilt. Using ${name} alone; try a target farther away.`, 'warn');
        stars = stars.slice(-1);
      }
    }
    const m = fromSamples(stars);
    if (!modelOk(m)) {
      this.onEvent("That alignment didn't work out. Using the last target alone; redo the alignment if go-tos miss.", 'warn');
      this.model = fromSamples(stars.slice(-1));
    } else this.model = m;
    this.startTracking(t);
    return this.model;
  }

  /** Experimental check of the variable-rate command: ask for 1°/s on AZM for 4 s and measure. */
  async testRateCommand(): Promise<string> {
    const d = this.driver;
    if (!d || !this.enc) return 'Not connected.';
    await this.stop();
    const a = await d.getPosition();
    const t0 = performance.now();
    const ok = await d.setRate('az', 3600);
    await sleep(4000);
    const b = await d.getPosition();
    const dt = (performance.now() - t0) / 1000;
    await this.stop();
    if (!ok) return 'The motor did not accept the rate command (0x06).';
    if (!a || !b) return 'No position reading.';
    const got = dAz(a.az, b.az) / dt;
    return `Asked for 1.000°/s, measured ${got.toFixed(3)}°/s over ${dt.toFixed(1)} s.`;
  }
}

export const mount = new MountController();
