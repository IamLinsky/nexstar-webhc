// What the app needs from a telescope mount. AuxMount talks to the real motor controllers;
// SimMount is a simulation with the same behaviour, used for development and practice.
import type { AltAz } from '../astro/vec';

export type Axis = 'az' | 'alt';
export type Dir = 1 | -1;

export interface MountDriver {
  readonly kind: 'aux' | 'sim';
  /** Firmware versions, e.g. { az: '5.21', alt: '5.21' }. */
  readonly versions: { az: string; alt: string };
  /** Motor positions in degrees (az 0..360 clockwise from above, alt signed up). null = no answer. */
  getPosition(): Promise<AltAz | null>;
  setPosition(p: AltAz): Promise<boolean>;
  /** Absolute go-to on one axis. fast = GOTO_FAST, else GOTO_SLOW (slower, lands exactly). */
  gotoAxis(axis: Axis, deg: number, fast: boolean): Promise<boolean>;
  /** true = arrived, false = still moving, null = no answer. */
  slewDone(axis: Axis): Promise<boolean | null>;
  /** Fixed-rate move, rate 1..9 (0 = stop that axis). */
  move(axis: Axis, dir: Dir, rate: number): Promise<boolean>;
  /** Variable rate in arcsec/s (signed). Experimental on the real mount (0x06/0x07, units unverified). */
  setRate(axis: Axis, arcsecPerSec: number): Promise<boolean>;
  /** Stop both axes now. Jumps ahead of anything waiting. true = both acknowledged. */
  stop(): Promise<boolean>;
  /** Drop commands that are queued but not sent yet (when driving or a new go-to takes over). */
  cancelPending(): void;
  close(): Promise<void>;
  /** Called once if the connection is lost (cable pulled, adapter gone). */
  onLost?: (why: string) => void;
}

export class Cancelled extends Error {
  constructor() {
    super('cancelled by STOP');
  }
}

/** GT hand-controller rates 1–9 in degrees per second (1× sidereal ≈ 0.00418°/s). */
export const SIDEREAL_DPS = 15.041 / 3600;
export const RATE_DPS = [0, 2, 4, 8, 16, 32, 64, 1 * 240, 2 * 240, 3 * 240].map((x, i) => (i <= 6 ? x * SIDEREAL_DPS : x / 240));
export const GOTO_FAST_DPS = 2.7; // measured on our 102GT: 40° in 15 s
export const GOTO_SLOW_DPS = 0.5; // measured: 10° in 20.5 s
