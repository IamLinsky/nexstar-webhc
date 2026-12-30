// Real mount over the AUX bus (Web Serial + FT232RL), using the transport proven on hardware.
import { AuxBus } from '../nexstar/transport.js';
import { DEV, MC, bytesToPos, degToPos, posToBytes, posToDeg, posToSignedDeg } from '../nexstar/protocol.js';
import type { AltAz } from '../astro/vec';
import { Lane } from './lane';
import { Cancelled, type Axis, type Dir, type MountDriver } from './types';

export const FTDI_FILTER = [{ usbVendorId: 0x0403, usbProductId: 0x6001 }];
const ADDR: Record<Axis, number> = { az: DEV.AZM, alt: DEV.ALT };

type SerialPortLike = any;

export class AuxMount implements MountDriver {
  readonly kind = 'aux' as const;
  versions = { az: '?', alt: '?' };
  onLost?: (why: string) => void;
  // the transport is plain JS (proven on the hardware); typed loosely here
  private bus: any = new AuxBus();
  private lane = new Lane();
  private port: SerialPortLike = null;
  private lost = false;
  private rateUsed = false;
  private onDisconnect = (e: Event) => {
    if ((e as any).target === this.port) this.fail('USB adapter unplugged');
  };

  /** Open the port and ping both motor controllers. Throws with a plain message on failure. */
  static async open(port: SerialPortLike): Promise<AuxMount> {
    const m = new AuxMount();
    m.port = port;
    m.bus.setOptions({ replyTimeoutMs: 300, retries: 1 });
    await m.bus.open(port, { baudRate: 19200, stopBits: 2 });
    (navigator as any).serial?.addEventListener('disconnect', m.onDisconnect);
    // the transport reports a port that stopped working (cable pulled, adapter gone)
    m.bus.addEventListener('lost', () => m.fail('the connection was lost'));
    const [az, alt] = [await m.version(DEV.AZM), await m.version(DEV.ALT)];
    if (!az || !alt) {
      await m.close();
      const which = !az && !alt ? 'Neither motor' : !az ? 'The left-right (AZM) motor' : 'The up-down (ALT) motor';
      throw new Error(`${which} didn't answer. Is the telescope switched on and the cable in the hand-controller socket?`);
    }
    m.versions = { az, alt };
    return m;
  }

  private async version(addr: number): Promise<string | null> {
    const r = await this.bus.request(addr, MC.GET_VERSION, [], { retries: 2 });
    return r ? Array.from(r.data as Uint8Array).join('.') : null;
  }

  private fail(why: string) {
    if (this.lost) return;
    this.lost = true;
    this.lane.cancelAll();
    this.onLost?.(why);
    this.close();
  }

  private req(axis: Axis, cmd: number, data: number[] = [], opts: object = {}) {
    if (this.lost) return Promise.resolve(null);
    return this.bus.request(ADDR[axis], cmd, data, opts).catch((e: Error) => {
      if (e.name === 'CancelledError') throw new Cancelled(); // a STOP overtook this move
      if (/not connected|closed|lost/i.test(e.message)) this.fail(e.message);
      throw e;
    });
  }

  getPosition() {
    return this.lane.run(async () => {
      const a = await this.req('az', MC.GET_POSITION);
      const b = await this.req('alt', MC.GET_POSITION);
      if (!a || !b || a.data.length < 3 || b.data.length < 3) return null;
      return { az: posToDeg(bytesToPos(a.data)), alt: posToSignedDeg(bytesToPos(b.data)) } as AltAz;
    });
  }

  setPosition(p: AltAz) {
    return this.lane.run(async () => {
      const a = await this.req('az', MC.SET_POSITION, posToBytes(degToPos(p.az)));
      const b = await this.req('alt', MC.SET_POSITION, posToBytes(degToPos(p.alt)));
      return !!a && !!b;
    });
  }

  gotoAxis(axis: Axis, deg: number, fast: boolean) {
    return this.lane.run(async () => !!(await this.req(axis, fast ? MC.GOTO_FAST : MC.GOTO_SLOW, posToBytes(degToPos(deg)))));
  }

  slewDone(axis: Axis) {
    return this.lane.run(async () => {
      const r = await this.req(axis, MC.SLEW_DONE);
      return r && r.data.length ? r.data[0] === 0xff : null;
    });
  }

  move(axis: Axis, dir: Dir, rate: number) {
    const r = Math.max(0, Math.min(9, Math.round(rate)));
    return this.lane.run(async () => !!(await this.req(axis, dir > 0 ? MC.MOVE_POS : MC.MOVE_NEG, [r])));
  }

  /** Experimental: 0x06/0x07 with a 2-byte rate in ¼ arcsec/s (libnexstar's passthrough format). */
  setRate(axis: Axis, arcsecPerSec: number) {
    const q = Math.min(0xffff, Math.round(Math.abs(arcsecPerSec) * 4));
    const cmd = arcsecPerSec >= 0 ? MC.SET_POS_GUIDERATE : MC.SET_NEG_GUIDERATE;
    this.rateUsed = true;
    return this.lane.run(async () => !!(await this.req(axis, cmd, [(q >> 8) & 0xff, q & 0xff])));
  }

  /**
   * The transport's STOP: it goes ahead of everything on the bus, drops moves that haven't been sent,
   * and always settles within a few seconds (false = an axis didn't confirm). Our own queue is
   * cleared too, so nothing waiting here starts the motors again.
   */
  async stop() {
    this.lane.cancelAll();
    const acks: boolean[] = await this.bus.stop([DEV.AZM, DEV.ALT]);
    if (this.rateUsed) {
      // also zero any variable rate (experimental tracking mode)
      this.rateUsed = false;
      for (const k of ['az', 'alt'] as Axis[]) this.lane.run(() => this.req(k, MC.SET_POS_GUIDERATE, [0, 0], { retries: 0 })).catch(() => {});
    }
    return acks.every(Boolean);
  }

  cancelPending() {
    this.lane.cancelAll();
  }

  async close() {
    (navigator as any).serial?.removeEventListener('disconnect', this.onDisconnect);
    this.lane.cancelAll();
    try {
      await this.bus.close();
    } catch {
      /* already gone */
    }
  }
}
