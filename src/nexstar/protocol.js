// Celestron NexStar AUX bus protocol: pure framing / encoding helpers.
// No browser APIs here so it can be unit-tested anywhere.
//
// Frame:  3B | LEN | SRC | DST | CMD | DATA... | CHK
//   LEN = number of bytes in SRC..DATA (i.e. 3 + data length)
//   CHK = two's complement of the 8-bit sum of LEN..last DATA byte
//         (so LEN + ... + CHK == 0 mod 256)
// See docs/aux-protocol.md for sources.

export const PREAMBLE = 0x3b;

/** Device addresses. AZM/ALT confirmed; others are commonly cited, verify on a GT. */
export const DEV = Object.freeze({
  MAIN: 0x01,
  HC: 0x04, // original NexStar HC (likely what a GT-era HC uses)
  HC_PLUS: 0x0d, // NexStar+ HC
  STARSENSE_HC: 0x0e,
  AZM: 0x10,
  ALT: 0x11,
  FOCUSER: 0x12,
  APP: 0x20, // PC / NexRemote / apps
  GPS: 0xb0,
  RTC: 0xb2,
  WIFI: 0xb5,
});

/** Motor-controller command ids. */
export const MC = Object.freeze({
  GET_POSITION: 0x01,
  GOTO_FAST: 0x02,
  SET_POSITION: 0x04,
  GET_MODEL: 0x05,
  SET_POS_GUIDERATE: 0x06,
  SET_NEG_GUIDERATE: 0x07,
  SET_POS_BACKLASH: 0x10,
  SET_NEG_BACKLASH: 0x11,
  SLEW_DONE: 0x13,
  GOTO_SLOW: 0x17,
  MOVE_POS: 0x24,
  MOVE_NEG: 0x25,
  GET_POS_BACKLASH: 0x40,
  GET_NEG_BACKLASH: 0x41,
  SET_AUTOGUIDE_RATE: 0x46,
  GET_AUTOGUIDE_RATE: 0x47,
  GET_VERSION: 0xfe,
});

const nameOf = (table, v) =>
  Object.keys(table).find((k) => table[k] === v) ?? `0x${hex2(v)}`;
export const devName = (v) => nameOf(DEV, v);
export const cmdName = (v) => nameOf(MC, v);

export const hex2 = (b) => (b & 0xff).toString(16).padStart(2, '0').toUpperCase();
export const hex = (bytes) => Array.from(bytes, hex2).join(' ');

/**
 * Parse "3b 04 0d 11 24 09 b1" / "3B0411..." into a byte array.
 *
 * Spaces and commas separate tokens, and a token never joins up with the next one. A token is hex
 * digits, with or without 0x in front:
 *   1 digit                   one byte ("1 2" is 01 02)
 *   an even number of digits  one byte per pair ("3B04 0D" is 3B 04 0D)
 * Anything else throws: 3, 5, 7... digits ("123" could be 01 23 or 12 03), or any other character.
 * Blank text gives no bytes.
 */
export function parseHex(str) {
  const out = [];
  for (const token of str.split(/[\s,]+/).filter(Boolean)) {
    const digits = token.replace(/^0x/i, '');
    if (!/^[0-9a-f]+$/i.test(digits)) throw new Error(`"${token}" is not hex`);
    if (digits.length > 1 && digits.length % 2) throw new Error(`odd number of hex digits in "${token}"`);
    for (let i = 0; i < digits.length; i += 2) out.push(parseInt(digits.slice(i, i + 2), 16));
  }
  return out;
}

/** Checksum over LEN..DATA (array of bytes, not including 0x3B). */
export function checksum(bytes) {
  let sum = 0;
  for (const b of bytes) sum = (sum + b) & 0xff;
  return (-sum) & 0xff;
}

/** Build a complete frame. */
export function encode(src, dst, cmd, data = []) {
  if (data.length > 10) throw new Error('AUX payload max 10 bytes');
  const body = [3 + data.length, src & 0xff, dst & 0xff, cmd & 0xff, ...data.map((b) => b & 0xff)];
  return Uint8Array.from([PREAMBLE, ...body, checksum(body)]);
}

/**
 * Incremental stream parser. Feed it raw bytes; it returns complete frames and
 * reports discarded junk / bad checksums so wiring problems are visible.
 */
export class FrameParser {
  constructor() {
    this.buf = [];
  }
  reset() {
    this.buf = [];
  }
  /** True while the start of a possible frame is held, waiting for the rest. */
  get waiting() {
    return this.buf.length > 0;
  }
  /** @returns {{frames: object[], junk: number[][], bad: number[][]}} */
  push(bytes) {
    const frames = [];
    const junk = [];
    const bad = [];
    for (const b of bytes) this.buf.push(b);
    for (;;) {
      const start = this.buf.indexOf(PREAMBLE);
      if (start < 0) {
        if (this.buf.length) junk.push(this.buf.splice(0));
        break;
      }
      if (start > 0) junk.push(this.buf.splice(0, start));
      if (this.buf.length < 2) break;
      const len = this.buf[1];
      if (len < 3 || len > 13) {
        // not a real frame start; drop the 0x3B and resync
        junk.push(this.buf.splice(0, 1));
        continue;
      }
      const total = len + 3;
      if (this.buf.length < total) break;
      const raw = this.buf.slice(0, total);
      const body = raw.slice(1, total - 1);
      if (checksum(body) !== raw[total - 1]) {
        // report the candidate, then drop only the 0x3B so we can resync on
        // a real preamble that may be inside it
        bad.push(raw);
        this.buf.splice(0, 1);
        continue;
      }
      this.buf.splice(0, total);
      frames.push(decodeRaw(raw));
    }
    return { frames, junk, bad };
  }
  /**
   * Give up on the held bytes: the rest of that frame isn't coming, so its 0x3B was noise (or the
   * frame was cut off). Reports it as junk and looks for good frames behind it. There is no clock
   * in here: the caller decides when the line has been silent for long enough.
   * @returns the same as push()
   */
  flush() {
    const all = { frames: [], junk: [], bad: [] };
    while (this.waiting) {
      all.junk.push(this.buf.splice(0, 1)); // held bytes always start with a 0x3B
      const r = this.push([]);
      for (const k of Object.keys(all)) all[k].push(...r[k]);
    }
    return all;
  }
}

export function decodeRaw(raw) {
  return {
    raw: Uint8Array.from(raw),
    len: raw[1],
    src: raw[2],
    dst: raw[3],
    cmd: raw[4],
    data: Uint8Array.from(raw.slice(5, raw.length - 1)),
  };
}

// --- position helpers: 24-bit unsigned fraction of one revolution ---------
export const POS_FULL = 0x1000000;

export function bytesToPos(d, offset = 0) {
  return ((d[offset] << 16) | (d[offset + 1] << 8) | d[offset + 2]) >>> 0;
}
export function posToBytes(pos) {
  const p = ((Math.round(pos) % POS_FULL) + POS_FULL) % POS_FULL;
  return [(p >> 16) & 0xff, (p >> 8) & 0xff, p & 0xff];
}
export const posToDeg = (pos) => (pos / POS_FULL) * 360;
export const degToPos = (deg) => Math.round(((((deg % 360) + 360) % 360) / 360) * POS_FULL) % POS_FULL;

/** Signed degrees in (-180, 180] — handy for altitude display. */
export const posToSignedDeg = (pos) => {
  const d = posToDeg(pos);
  return d > 180 ? d - 360 : d;
};

/** Human-readable one-line description of a frame. */
export function describe(f) {
  const base = `${devName(f.src)}→${devName(f.dst)} ${cmdName(f.cmd)}`;
  const d = f.data;
  if (!d.length) return base;
  let extra = '';
  if ((f.cmd === MC.GET_POSITION || f.cmd === MC.GOTO_FAST || f.cmd === MC.GOTO_SLOW || f.cmd === MC.SET_POSITION) && d.length === 3) {
    const p = bytesToPos(d);
    extra = ` pos=0x${p.toString(16).padStart(6, '0')} (${posToDeg(p).toFixed(4)}°)`;
  } else if (f.cmd === MC.GET_VERSION && d.length >= 2) {
    extra = ` v${Array.from(d).join('.')}`;
  } else if ((f.cmd === MC.MOVE_POS || f.cmd === MC.MOVE_NEG) && d.length === 1) {
    extra = ` rate=${d[0]}`;
  } else if (f.cmd === MC.SLEW_DONE && d.length === 1) {
    extra = d[0] === 0xff ? ' done' : ' moving';
  }
  return `${base} [${hex(d)}]${extra}`;
}
