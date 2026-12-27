// AUX bus transport over Web Serial (FT232RL-style USB-UART + interface circuit).
//
// Bus handshake (see docs/aux-protocol.md):
//   1. (optional) check BUSY is high (bus free) via CTS
//   2. drive BUSY low (assert DTR or RTS; FT232 control outputs are active-low)
//   3. send the frame on the shared DATA line
//   4. our own bytes echo back on RX (TX and RX share one wire) — wait for the
//      echo so we know the frame is fully on the wire, then release BUSY
//   5. the motor controller claims BUSY and sends its reply
import { FrameParser, encode, hex, describe } from './protocol.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class AuxBus extends EventTarget {
  constructor() {
    super();
    this.port = null;
    this.parser = new FrameParser();
    this.waiters = new Set();
    this.queue = Promise.resolve();
    this.opts = {
      src: 0x20, // our address on the bus
      busyOut: 'dtr', // 'dtr' | 'rts' | 'none'
      senseBusy: true, // CTS wired to BUSY
      echoTimeoutMs: 80, // default FTDI latency timer is 16 ms
      replyTimeoutMs: 400,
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
    // Opening a port may assert DTR/RTS (Windows does). That would hold BUSY
    // low and jam the bus, so release both straight away.
    await this.releaseBusy(true);
    this.parser.reset();
    this.readDone = this.readLoop();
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
    try {
      await port.close();
    } catch {}
    this.port = null;
    this.closing = false;
    for (const w of this.waiters) w.reject(new Error('port closed'));
    this.waiters.clear();
    this.log('info', 'port closed');
  }

  async readLoop() {
    while (this.port?.readable && !this.closing) {
      this.reader = this.port.readable.getReader();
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
  }

  onBytes(bytes) {
    this.dispatchEvent(new CustomEvent('raw', { detail: bytes }));
    const { frames, junk, bad } = this.parser.push(bytes);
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
          clearTimeout(w.timer);
          w.resolve(f);
        }
      }
      this.dispatchEvent(new CustomEvent('frame', { detail: f }));
    }
  }

  waitFor(match, timeoutMs) {
    let w;
    const p = new Promise((resolve, reject) => {
      w = { match, resolve, reject };
      w.timer = setTimeout(() => {
        this.waiters.delete(w);
        resolve(null);
      }, timeoutMs);
    });
    this.waiters.add(w);
    return p;
  }

  // ---- control lines -------------------------------------------------------
  async setBusy(asserted) {
    const { busyOut } = this.opts;
    if (busyOut === 'dtr') await this.port.setSignals({ dataTerminalReady: asserted });
    else if (busyOut === 'rts') await this.port.setSignals({ requestToSend: asserted });
  }

  async releaseBusy(both = false) {
    if (!this.port) return;
    if (both) await this.port.setSignals({ dataTerminalReady: false, requestToSend: false });
    else await this.setBusy(false);
  }

  /** true if BUSY line is low (someone holds the bus). Only meaningful with CTS wired to BUSY. */
  async busyIsLow() {
    const s = await this.port.getSignals();
    return s.clearToSend; // CTS# pin low => clearToSend true
  }

  async getSignals() {
    return this.port.getSignals();
  }

  // ---- transactions --------------------------------------------------------
  /** Serialise bus access. */
  exclusive(fn) {
    const run = this.queue.then(fn, fn);
    this.queue = run.catch(() => {});
    return run;
  }

  /** Put raw bytes on the bus with the BUSY handshake. Returns true if echo seen. */
  async writeFrame(bytes) {
    if (!this.port) throw new Error('not connected');
    if (this.opts.senseBusy && this.opts.busyOut !== 'none') {
      const t0 = performance.now();
      while (await this.busyIsLow()) {
        if (performance.now() - t0 > 250) throw new Error('bus busy (BUSY held low > 250 ms)');
        await sleep(5);
      }
    }
    const echo = this.waitFor((f) => sameBytes(f.raw, bytes), this.opts.echoTimeoutMs + bytes.length);
    await this.setBusy(true);
    try {
      const writer = this.port.writable.getWriter();
      try {
        await writer.write(bytes);
      } finally {
        writer.releaseLock();
      }
      this.stats.tx++;
      this.log('tx', describeBytes(bytes), bytes);
      const e = await echo;
      if (e) this.stats.echo++;
      else {
        this.stats.noEcho++;
        this.log('warn', 'no echo of our frame — check TX→DATA→RX path');
      }
      return !!e;
    } finally {
      await this.setBusy(false);
    }
  }

  /**
   * Send a command to a device and wait for its reply.
   * @returns reply frame, or null if none (after retries)
   */
  request(dst, cmd, data = [], { expectReply = true, timeoutMs, retries } = {}) {
    timeoutMs ??= this.opts.replyTimeoutMs;
    retries ??= this.opts.retries;
    const bytes = encode(this.opts.src, dst, cmd, data);
    return this.exclusive(async () => {
      for (let attempt = 0; attempt <= retries; attempt++) {
        if (attempt) {
          this.log('warn', `retry ${attempt}/${retries}`);
          await sleep(100); // HBG3: retry after >=100 ms
        }
        const reply = this.waitFor(
          (f) => f.src === dst && f.dst === this.opts.src && f.cmd === cmd,
          timeoutMs,
        );
        await this.writeFrame(bytes);
        if (!expectReply) return null;
        const r = await reply;
        if (r) return r;
        this.stats.timeouts++;
        this.log('warn', `no reply from 0x${dst.toString(16)} to cmd 0x${cmd.toString(16)}`);
      }
      return null;
    });
  }

  /** Write arbitrary bytes and collect every frame seen for `listenMs`. */
  raw(bytes, listenMs = 400) {
    return this.exclusive(async () => {
      const seen = [];
      const onFrame = (e) => seen.push(e.detail);
      this.addEventListener('frame', onFrame);
      try {
        const echoed = await this.writeFrame(Uint8Array.from(bytes));
        await sleep(listenMs);
        return { echoed, frames: seen.filter((f) => !sameBytes(f.raw, bytes)) };
      } finally {
        this.removeEventListener('frame', onFrame);
      }
    });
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
