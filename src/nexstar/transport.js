// AUX bus transport over Web Serial (FT232RL-style USB-UART + interface circuit).
//
// Bus handshake (see docs/aux-protocol.md):
//   1. (optional) check BUSY is high (bus free) via CTS
//   2. drive BUSY low (assert DTR or RTS; FT232 control outputs are active-low)
//   3. send the frame on the shared DATA line
//   4. our own bytes echo back on RX (TX and RX share one wire) — wait for the
//      echo so we know the frame is fully on the wire, then release BUSY
//   5. the motor controller claims BUSY and sends its reply
//
// Everything on the bus takes turns, except STOP: stop() goes ahead of all queued work, cuts
// short the wait for a reply in progress, and cancels moves and go-tos that haven't been sent.
import { MC, FrameParser, encode, hex, describe } from './protocol.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** A STOP overtook this move or go-to, so it was not sent (or not sent again). */
export class CancelledError extends Error {
  constructor() {
    super('cancelled by STOP');
    this.name = 'CancelledError';
  }
}

/** Another device held the bus for too long, so the frame was not sent. */
class BusBusyError extends Error {
  constructor() {
    super(`bus busy (BUSY held low > ${BUSY_WAIT_MS} ms)`);
    this.name = 'BusBusyError';
  }
}

// When a STOP is waiting, a reply that is probably already on its way gets this long to arrive.
const STOP_GRACE_MS = 60;

// After this much silence, the rest of a half-received frame isn't coming. Its bytes follow each
// other at once, but USB may deliver them in two chunks one FTDI latency timer (16 ms) apart. Keep
// it below STOP_GRACE_MS and the echo and reply timeouts, so a frame held back by noise still counts.
const SILENCE_MS = 40;

// How long a frame waits for a free bus. An ordinary one is then not sent.
const BUSY_WAIT_MS = 250;

// A STOP is then sent anyway: a collision is better than a motor that is never told to stop. A
// command and its reply hold the bus for up to about 70 ms (9 ms per frame, 50 ms to answer), so
// a bus that is still busy after this is probably stuck.
const STOP_BUSY_WAIT_MS = 100;

// Longest wait for the adapter to do one thing: read or set the control lines, or take a frame. That
// needs a few ms (a frame is 9 ms on the wire). After this, the call counts as hung.
const PORT_CALL_MS = 250;

// stop() answers within this time, whatever the adapter does. Five tries for two axes that don't
// reply take about 3 s, or just under 4 s on a stuck bus, so this mostly cuts short hung port calls.
const STOP_LIMIT_MS = 4000;

/** The result of a port call, or an error if the call hangs. */
async function unhung(call, name) {
  let timer;
  const hung = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`the adapter is stuck (${name} took > ${PORT_CALL_MS} ms)`)), PORT_CALL_MS);
  });
  try {
    return await Promise.race([call, hung]);
  } finally {
    clearTimeout(timer);
  }
}

const MOTION = new Set([MC.GOTO_FAST, MC.GOTO_SLOW, MC.MOVE_POS, MC.MOVE_NEG, MC.SET_POS_GUIDERATE, MC.SET_NEG_GUIDERATE]);
const startsMotion = (cmd, data) =>
  MOTION.has(cmd) && !((cmd === MC.MOVE_POS || cmd === MC.MOVE_NEG) && data[0] === 0);

/**
 * Events: 'log', 'raw' and 'frame', and 'lost' when the connection ends without close(). By the
 * time 'lost' fires, the bus is disconnected and everything queued has been dropped.
 */
export class AuxBus extends EventTarget {
  constructor() {
    super();
    this.port = null;
    this.parser = new FrameParser();
    this.waiters = new Set(); // listeners for one matching frame
    this.jobs = []; // queued bus work, in order
    this.job = null; // the one running now
    this.stops = new Map(); // axis address -> STOP still waiting for its ack
    this.wakers = new Set(); // cut a wait short when a STOP arrives
    this.opts = {
      src: 0x20, // our address on the bus
      busyOut: 'dtr', // 'dtr' | 'rts' | 'none'
      senseBusy: true, // CTS wired to BUSY
      echoTimeoutMs: 80, // default FTDI latency timer is 16 ms
      replyTimeoutMs: 400,
      stopReplyMs: 150, // for STOP: short, so a silent axis can't hold up the other one
      retries: 2,
    };
    this.stats = { tx: 0, echo: 0, noEcho: 0, rx: 0, timeouts: 0, bad: 0, junk: 0 };
  }

  get connected() {
    return !!this.port;
  }

  setOptions(o) {
    Object.assign(this.opts, o);
  }

  log(kind, text, bytes) {
    this.dispatchEvent(new CustomEvent('log', { detail: { kind, text, bytes, t: performance.now() } }));
  }

  async open(port, { baudRate = 19200, stopBits = 2 } = {}) {
    await port.open({ baudRate, dataBits: 8, stopBits, parity: 'none', flowControl: 'none', bufferSize: 4096 });
    this.port = port;
    try {
      // Opening a port may assert DTR/RTS (Windows does). That would hold BUSY
      // low and jam the bus, so release both straight away.
      await this.releaseBusy(true);
      this.parser.reset();
      this.readDone = this.readLoop();
      if (this.port !== port) throw new Error('connection lost while opening the port');
    } catch (e) {
      // Close the port again, or the next try would find it already open.
      this.drop();
      try {
        await port.close();
      } catch {}
      throw e;
    }
    this.log('info', `port open ${baudRate} 8${'N'}${stopBits}, BUSY via ${this.opts.busyOut}, CTS sense ${this.opts.senseBusy ? 'on' : 'off'}`);
  }

  async close() {
    if (!this.port) return;
    const port = this.port;
    this.closing = true;
    try {
      await this.releaseBusy(true);
    } catch {}
    try {
      await this.reader?.cancel();
    } catch {}
    try {
      await this.readDone;
    } catch {}
    clearTimeout(this.silence);
    try {
      await port.close();
    } catch {}
    this.drop();
    this.closing = false;
    this.log('info', 'port closed');
  }

  /** Forget the port and end all work that was using it, so that no move is sent after a reconnect. */
  drop() {
    this.port = null;
    clearTimeout(this.silence);
    if (this.job) this.job.cancelled = true; // it may be about to try again
    for (const j of this.jobs.splice(0)) j.reject(new Error('not connected'));
    for (const w of this.waiters) w.hit(null);
    this.waiters.clear();
  }

  async readLoop() {
    const port = this.port;
    let stream = null;
    // After an error that it can recover from, Web Serial gives the port a new stream.
    // No stream, or the same one again, means that nothing more will come.
    while (port?.readable && port.readable !== stream && !this.closing) {
      stream = port.readable;
      this.reader = stream.getReader();
      try {
        for (;;) {
          const { value, done } = await this.reader.read();
          if (done) break;
          if (value?.length) this.onBytes(value);
        }
      } catch (e) {
        if (!this.closing) this.log('error', `read error: ${e.message}`);
      } finally {
        this.reader.releaseLock();
      }
    }
    if (this.closing || !port || this.port !== port) return;
    // Nobody asked for this. Tell the page first: closing a dead port may take a while.
    this.drop();
    this.log('error', 'connection lost: the port stopped sending data');
    this.dispatchEvent(new CustomEvent('lost'));
    try {
      await port.setSignals({ dataTerminalReady: false, requestToSend: false }); // let go of BUSY
    } catch {}
    try {
      await port.close();
    } catch {}
  }

  onBytes(bytes) {
    this.dispatchEvent(new CustomEvent('raw', { detail: bytes }));
    clearTimeout(this.silence);
    this.handleParsed(this.parser.push(bytes));
    // Noise can look like the start of a frame. Don't let it hold back the frames behind it.
    if (this.parser.waiting) {
      this.silence = setTimeout(() => this.handleParsed(this.parser.flush()), SILENCE_MS);
    }
  }

  handleParsed({ frames, junk, bad }) {
    for (const j of junk) {
      this.stats.junk += j.length;
      this.log('junk', `junk ${j.length}B`, j);
    }
    for (const b of bad) {
      this.stats.bad++;
      this.log('bad', 'bad checksum', b);
    }
    for (const f of frames) {
      const isEcho = f.src === this.opts.src;
      if (!isEcho) this.stats.rx++;
      this.log(isEcho ? 'echo' : 'rx', describe(f), f.raw);
      for (const w of [...this.waiters]) {
        if (w.match(f)) {
          this.waiters.delete(w);
          w.hit(f);
        }
      }
      this.dispatchEvent(new CustomEvent('frame', { detail: f }));
    }
  }

  /** Start listening for a frame. Call this before sending; the clock starts in within(). */
  listen(match) {
    const w = { match };
    w.got = new Promise((resolve) => { w.hit = resolve; });
    this.waiters.add(w);
    return w;
  }

  /** The frame `w` was listening for, or null after `ms`. A STOP can cut the wait short. */
  within(w, ms, yieldToStop = false) {
    return new Promise((resolve) => {
      const finish = (f) => {
        clearTimeout(timer);
        this.wakers.delete(hurry);
        this.waiters.delete(w);
        resolve(f);
      };
      const hurry = () => {
        clearTimeout(timer);
        timer = setTimeout(() => finish(null), Math.min(ms, STOP_GRACE_MS));
      };
      let timer = setTimeout(() => finish(null), ms);
      if (yieldToStop) {
        this.wakers.add(hurry);
        if (this.stops.size) hurry();
      }
      w.got.then(finish);
    });
  }

  /**
   * Sleep that ends early when a STOP arrives, or at once if one is already waiting.
   * `sendingStops` is for sendStops() itself, which pauses while it still has STOPs to retry.
   */
  pause(ms, sendingStops = false) {
    if (this.stops.size && !sendingStops) return Promise.resolve();
    return new Promise((resolve) => {
      const done = () => {
        clearTimeout(timer);
        this.wakers.delete(done);
        resolve();
      };
      const timer = setTimeout(done, ms);
      this.wakers.add(done);
    });
  }

  // ---- control lines -------------------------------------------------------
  async setBusy(asserted) {
    const { busyOut } = this.opts;
    if (busyOut === 'dtr') await unhung(this.port.setSignals({ dataTerminalReady: asserted }), 'setSignals');
    else if (busyOut === 'rts') await unhung(this.port.setSignals({ requestToSend: asserted }), 'setSignals');
  }

  async releaseBusy(both = false) {
    if (!this.port) return;
    if (both) await this.port.setSignals({ dataTerminalReady: false, requestToSend: false });
    else await this.setBusy(false);
  }

  /** true if BUSY line is low (someone holds the bus). Only meaningful with CTS wired to BUSY. */
  async busyIsLow() {
    const s = await unhung(this.port.getSignals(), 'getSignals');
    return s.clearToSend; // CTS# pin low => clearToSend true
  }

  async getSignals() {
    return this.port.getSignals();
  }

  // ---- transactions --------------------------------------------------------
  /**
   * Serialise bus access. `motion` marks work that can start the motors: an axis address, or
   * 'any'. A STOP for that axis cancels it.
   */
  exclusive(fn, { motion = null } = {}) {
    return new Promise((resolve, reject) => {
      this.jobs.push({ fn, motion, cancelled: false, resolve, reject });
      this.pump();
    });
  }

  async pump() {
    if (this.pumping) return;
    this.pumping = true;
    while (this.stops.size || this.jobs.length) {
      if (this.stops.size) {
        await this.trySendStops();
        continue;
      }
      const job = (this.job = this.jobs.shift());
      try {
        job.resolve(await job.fn(job));
      } catch (e) {
        job.reject(e);
      }
      this.job = null;
    }
    this.pumping = false;
  }

  /**
   * Stop axes now, ahead of everything else on the bus.
   * @param {number[]} dsts axis addresses
   * @returns {Promise<boolean[]>} for each axis, whether it acknowledged the stop. Always settles
   *   within STOP_LIMIT_MS; false means that the motor may still be running.
   */
  stop(dsts, { retries = 4 } = {}) {
    if (!this.port) return Promise.resolve(dsts.map(() => false));
    // A move still in the queue must not run after the stop and start the motor again.
    const overtaken = (j) => j.motion === 'any' || dsts.includes(j.motion);
    const dropped = this.jobs.filter(overtaken);
    this.jobs = this.jobs.filter((j) => !overtaken(j));
    for (const j of dropped) j.reject(new CancelledError());
    if (this.job && overtaken(this.job)) this.job.cancelled = true;

    const acks = dsts.map((dst) => new Promise((resolve) => {
      const s = this.stops.get(dst) ?? { waiting: [], retryAt: 0 };
      s.left = retries + 1;
      const timer = setTimeout(() => resolve(false), STOP_LIMIT_MS);
      s.waiting.push((acked) => { clearTimeout(timer); resolve(acked); });
      this.stops.set(dst, s);
    }));
    for (const wake of [...this.wakers]) wake();
    this.pump();
    return Promise.all(acks);
  }

  /**
   * Send every pending STOP: one try per axis per round, the newest first. An axis that didn't
   * answer sits out the rounds until its `retryAt`, so a new STOP for the other one needn't wait.
   */
  async sendStops() {
    while (this.stops.size) {
      const now = performance.now();
      const due = [...this.stops].filter(([, s]) => s.retryAt <= now);
      for (const [dst, s] of due.sort((a, b) => b[1].left - a[1].left)) {
        s.left--;
        let ack = null;
        try {
          ack = await this.exchange(
            encode(this.opts.src, dst, MC.MOVE_POS, [0]),
            this.replyFrom(dst, MC.MOVE_POS),
            Math.min(this.opts.replyTimeoutMs, this.opts.stopReplyMs),
          );
        } catch (e) {
          this.log('error', `STOP to 0x${dst.toString(16)}: ${e.message}`);
        }
        if (ack || s.left <= 0 || !this.port) {
          this.stops.delete(dst);
          for (const resolve of s.waiting) resolve(!!ack);
        }
        s.retryAt = performance.now() + 100; // HBG3: retry after >=100 ms
      }
      const retryAts = [...this.stops.values()].map((s) => s.retryAt);
      // 0 is a STOP that came in during this round: send it now.
      if (retryAts.length && !retryAts.includes(0)) {
        await this.pause(Math.max(...retryAts) - performance.now(), true);
      }
    }
  }

  /** sendStops(), but an unexpected error can't lock up the queue: try once more, then fail the STOPs. */
  async trySendStops() {
    for (let left = 1; left >= 0; left--) {
      try {
        return await this.sendStops();
      } catch (e) {
        if (!left) {
          const failed = [...this.stops.values()];
          this.stops.clear(); // or the queue would try them again for ever
          for (const s of failed) for (const resolve of s.waiting) resolve(false);
        }
        try {
          this.log('error', `STOP failed${left ? ', trying once more' : ''}: ${e?.message ?? e}`);
        } catch {}
      }
    }
  }

  /** Called by a running job wherever a STOP may go first. */
  async letStopsPass(job) {
    if (this.stops.size) await this.trySendStops();
    if (job.cancelled) throw new CancelledError();
  }

  replyFrom(dst, cmd) {
    return (f) => f.src === dst && f.dst === this.opts.src && f.cmd === cmd;
  }

  /** Send a frame and wait for its reply. The reply clock starts once the frame is sent. */
  async exchange(bytes, match, timeoutMs, job = null) {
    const w = this.listen(match);
    try {
      await this.writeFrame(bytes, job);
      return await this.within(w, timeoutMs, !!job);
    } finally {
      this.waiters.delete(w);
    }
  }

  /**
   * Put raw bytes on the bus with the BUSY handshake. Returns true if echo seen.
   * `job` is the queued work this belongs to; it lets a STOP go first. STOP itself has none,
   * and is sent even if the bus stays busy.
   */
  async writeFrame(bytes, job = null) {
    if (!this.port) throw new Error('not connected');
    // A STOP goes out even if the control lines fail: the mount may hear it without BUSY.
    const unlessStop = (e) => {
      if (job || !this.port) throw e;
      this.log('error', `STOP goes on without the BUSY line: ${e.message}`);
      return false;
    };
    if (job) await this.letStopsPass(job);
    if (this.opts.senseBusy && this.opts.busyOut !== 'none') {
      const t0 = performance.now();
      while (await this.busyIsLow().catch(unlessStop)) {
        const waited = performance.now() - t0;
        if (job && waited > BUSY_WAIT_MS) throw new BusBusyError();
        if (!job && waited > STOP_BUSY_WAIT_MS) {
          this.log('warn', `bus still busy after ${STOP_BUSY_WAIT_MS} ms, sending STOP anyway`);
          break;
        }
        await sleep(5);
        if (job) await this.letStopsPass(job);
      }
    }
    const echo = this.listen((f) => sameBytes(f.raw, bytes));
    try {
      await this.setBusy(true).catch(unlessStop);
      if (job?.cancelled) throw new CancelledError();
      const writer = this.port.writable.getWriter();
      try {
        await unhung(writer.write(bytes), 'write');
      } catch (e) {
        // Throw away what is stuck, or every later frame would wait behind it. Don't wait for this.
        writer.abort(e).catch(() => {});
        throw e;
      } finally {
        writer.releaseLock();
      }
      this.stats.tx++;
      this.log('tx', describeBytes(bytes), bytes);
      const e = await this.within(echo, this.opts.echoTimeoutMs + bytes.length);
      if (e) this.stats.echo++;
      else {
        this.stats.noEcho++;
        this.log('warn', 'no echo of our frame — check TX→DATA→RX path');
      }
      return !!e;
    } finally {
      this.waiters.delete(echo);
      await this.setBusy(false).catch(unlessStop);
    }
  }

  /**
   * Send a command to a device and wait for its reply.
   * To stop a motor use stop(), which doesn't wait its turn.
   * @returns reply frame, or null if none (after retries)
   * @throws {CancelledError} if it would move an axis that has since been told to stop
   * @throws {BusBusyError} if the bus was busy at every try, so the command was never sent
   */
  request(dst, cmd, data = [], { expectReply = true, timeoutMs, retries } = {}) {
    timeoutMs ??= this.opts.replyTimeoutMs;
    retries ??= this.opts.retries;
    const bytes = encode(this.opts.src, dst, cmd, data);
    return this.exclusive(async (job) => {
      let sent = false, busy = null;
      for (let attempt = 0; attempt <= retries; attempt++) {
        if (attempt) {
          this.log('warn', `retry ${attempt}/${retries}`);
          await this.pause(100); // HBG3: retry after >=100 ms
        }
        let r;
        try {
          if (!expectReply) {
            await this.writeFrame(bytes, job);
            return null;
          }
          r = await this.exchange(bytes, this.replyFrom(dst, cmd), timeoutMs, job);
        } catch (e) {
          if (!(e instanceof BusBusyError)) throw e;
          busy = e;
          this.log('warn', `cmd 0x${cmd.toString(16)} to 0x${dst.toString(16)} not sent: ${e.message}`);
          continue;
        }
        if (r) return r;
        sent = true;
        if (this.stops.size) {
          attempt--; // cut short by a STOP, so this try doesn't count
          continue;
        }
        this.stats.timeouts++;
        this.log('warn', `no reply from 0x${dst.toString(16)} to cmd 0x${cmd.toString(16)}`);
      }
      if (busy && !sent) throw busy; // null would mean "sent, but no reply"
      return null;
    }, { motion: startsMotion(cmd, data) ? dst : null });
  }

  /** Write arbitrary bytes and collect every frame seen for `listenMs`. */
  raw(bytes, listenMs = 400) {
    return this.exclusive(async (job) => {
      const seen = [];
      const onFrame = (e) => seen.push(e.detail);
      this.addEventListener('frame', onFrame);
      try {
        const echoed = await this.writeFrame(Uint8Array.from(bytes), job);
        await this.pause(listenMs);
        return { echoed, frames: seen.filter((f) => !sameBytes(f.raw, bytes)) };
      } finally {
        this.removeEventListener('frame', onFrame);
      }
    }, { motion: 'any' }); // raw bytes could be a move
  }

  /** Bench test without the mount: toggles BUSY output and reads it back on CTS. */
  busyLoopTest() {
    return this.exclusive(async () => {
      await this.setBusy(true);
      await sleep(30);
      const whenAsserted = await this.busyIsLow();
      await this.setBusy(false);
      await sleep(30);
      const whenReleased = await this.busyIsLow();
      return { whenAsserted, whenReleased, ok: whenAsserted === true && whenReleased === false };
    });
  }
}

function sameBytes(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

function describeBytes(bytes) {
  const p = new FrameParser().push(bytes);
  return p.frames.length === 1 ? describe(p.frames[0]) : `raw ${hex(bytes)}`;
}
