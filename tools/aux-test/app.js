import { AuxBus } from '../../src/nexstar/transport.js';
import {
  DEV, MC, encode, hex, hex2, parseHex, devName,
  bytesToPos, posToBytes, posToDeg, posToSignedDeg, degToPos, POS_FULL,
} from '../../src/nexstar/protocol.js';

const $ = (id) => document.getElementById(id);
const bus = new AuxBus();
const AXIS = { azm: DEV.AZM, alt: DEV.ALT };

// ---------------------------------------------------------------- support
if (!('serial' in navigator)) {
  $('support').innerHTML =
    '⚠ Web Serial is not available in this browser. Use desktop Chrome or Edge (or recent Chrome on Android), served from https:// or http://localhost.';
  $('support').className = 'warn';
  $('btnConnect').disabled = true;
} else {
  $('support').textContent = 'Web Serial available.';
}

// ---------------------------------------------------------------- settings
const SETTINGS_KEY = 'nexstar-aux-test-settings';
const settingIds = ['optSrc', 'optBusyOut', 'optSenseBusy', 'optStopBits', 'optEchoMs', 'optReplyMs', 'optRetries', 'invAzm', 'invAlt', 'rate', 'optAllPorts'];
function loadSettings() {
  try {
    const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
    for (const id of settingIds) {
      if (!(id in s)) continue;
      const el = $(id);
      if (el.type === 'checkbox') el.checked = s[id];
      else el.value = s[id];
    }
  } catch {}
}
function saveSettings() {
  const s = {};
  for (const id of settingIds) {
    const el = $(id);
    s[id] = el.type === 'checkbox' ? el.checked : el.value;
  }
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
}
/** The number in a settings box. Out of range goes to the nearest limit, blank to the default. */
function settingFrom(id) {
  const el = $(id);
  const n = el.valueAsNumber;
  const ok = Number.isFinite(n) ? Math.min(Math.max(n, el.min), el.max) : Number(el.defaultValue);
  if (ok !== n) el.value = ok; // show what is really used
  return ok;
}
function applyOptions() {
  bus.setOptions({
    src: Number($('optSrc').value),
    busyOut: $('optBusyOut').value,
    senseBusy: $('optSenseBusy').checked,
    echoTimeoutMs: settingFrom('optEchoMs'),
    replyTimeoutMs: settingFrom('optReplyMs'),
    retries: settingFrom('optRetries'),
  });
  $('rateVal').textContent = $('rate').value;
}
loadSettings();
applyOptions();
for (const id of settingIds) $(id).addEventListener('change', () => { applyOptions(); saveSettings(); });
$('rate').addEventListener('input', applyOptions);

// ---------------------------------------------------------------- log
const logEl = $('log');
const t0 = performance.now();
let logLines = 0;
function addLog(kind, text, bytes) {
  if (kind === 'echo' && !$('logEcho').checked) return;
  if (kind === 'raw' && !$('logRaw').checked) return;
  const div = document.createElement('div');
  div.className = kind;
  const t = ((performance.now() - t0) / 1000).toFixed(3).padStart(9);
  div.textContent = `${t}  ${kind.toUpperCase().padEnd(5)} ${text}${bytes ? `   | ${hex(bytes)}` : ''}`;
  const atBottom = logEl.scrollTop + logEl.clientHeight >= logEl.scrollHeight - 4;
  logEl.appendChild(div);
  if (++logLines > 3000) { logEl.firstChild.remove(); logLines--; }
  if (atBottom) logEl.scrollTop = logEl.scrollHeight;
}
bus.addEventListener('log', (e) => addLog(e.detail.kind, e.detail.text, e.detail.bytes));
bus.addEventListener('raw', (e) => addLog('raw', `${e.detail.length}B chunk`, e.detail));
$('btnLogClear').onclick = () => { logEl.textContent = ''; logLines = 0; };
$('btnLogCopy').onclick = () => navigator.clipboard.writeText(logEl.innerText);

/** Log a failed command. Being overtaken by a STOP is normal, not an error. */
const logFailure = (e) => addLog(e.name === 'CancelledError' ? 'info' : 'error', e.message);

function guard(fn) {
  return async (...args) => {
    try {
      if (!bus.connected) throw new Error('not connected');
      return await fn(...args);
    } catch (e) {
      logFailure(e);
    }
  };
}

// ---------------------------------------------------------------- connection
let sigTimer = null;
const holds = { data: false, busy: false }; // static line holds (section 2)
function setConnected(on) {
  $('btnConnect').disabled = on || !('serial' in navigator);
  $('btnDisconnect').disabled = !on;
  $('connState').textContent = on ? 'connected' : 'disconnected';
  $('connState').className = `pill ${on ? 'on' : 'off'}`;
  clearInterval(sigTimer);
  if (on) sigTimer = setInterval(updateSignals, 250);
  if (!on && $('btnHoldData')) { holds.data = holds.busy = false; showHolds(); }
}

const FT232R = { usbVendorId: 0x0403, usbProductId: 0x6001 };
let pickerHintShown = false;
/** First thing on every connection: an axis may still be moving from before the cable came out. */
async function stopOnConnect() {
  const acked = await bus.stop([DEV.AZM, DEV.ALT]);
  if (!bus.connected) return; // the log already says that the connection ended
  const silent = ['AZM', 'ALT'].filter((_, i) => !acked[i]);
  if (!silent.length) return addLog('info', 'Sent a STOP first, in case the mount was still moving: both axes stopped.');
  addLog('info', `Sent a STOP first, in case the mount was still moving: no answer from ${silent.join(' or ')}.`);
  addLog('info', 'That is normal if the mount is off or not plugged in. If the telescope is moving, switch it off.');
}
$('btnConnect').onclick = async () => {
  const allPorts = $('optAllPorts').checked;
  try {
    const port = await navigator.serial.requestPort(allPorts ? {} : { filters: [FT232R] });
    const info = port.getInfo();
    applyOptions();
    await bus.open(port, { baudRate: 19200, stopBits: Number($('optStopBits').value) });
    stopOnConnect().catch(logFailure); // not awaited: with the mount off, it takes a few seconds
    addLog('info', `USB VID:PID ${hex4(info.usbVendorId)}:${hex4(info.usbProductId)}${info.usbVendorId === 0x0403 ? ' (FTDI)' : ''}`);
    setConnected(true);
  } catch (e) {
    let hint = '';
    // The picker was closed with nothing chosen: maybe the adapter isn't an FT232R, so it wasn't listed.
    if (e.name === 'NotFoundError' && !allPorts && !pickerHintShown) {
      hint = ' Only FTDI adapters are listed; to see others, tick "Show all ports" under Connection → Settings.';
      pickerHintShown = true;
    }
    addLog('error', `connect failed: ${e.message}${hint}`);
  }
};
$('btnDisconnect').onclick = async () => {
  await stopAll().catch(() => {});
  $('chkPoll').checked = false;
  await bus.close();
  setConnected(false);
};
navigator.serial?.addEventListener('disconnect', async (e) => {
  if (bus.port === e.target) {
    addLog('error', 'USB device unplugged');
    await bus.close();
    setConnected(false);
  }
});
// The connection ended some other way. The bus has already logged it and dropped all queued work.
bus.addEventListener('lost', () => setConnected(false));
const hex4 = (v) => (v ?? 0).toString(16).padStart(4, '0').toUpperCase();

async function updateSignals() {
  if (!bus.connected) return;
  try {
    const s = await bus.getSignals();
    $('sigCTS').textContent = `CTS ${s.clearToSend ? 'asserted (pin low)' : 'clear (pin high)'}`;
    if ($('optSenseBusy').checked) {
      $('sigBus').textContent = s.clearToSend ? 'bus BUSY' : 'bus free';
      $('sigBus').className = `pill ${s.clearToSend ? 'warn' : 'ok'}`;
    } else {
      $('sigBus').textContent = 'bus ? (no sense)';
      $('sigBus').className = 'pill';
    }
    const st = bus.stats;
    $('stats').textContent = `tx ${st.tx} · echo ${st.echo} · no-echo ${st.noEcho} · rx ${st.rx} · timeouts ${st.timeouts} · bad ${st.bad} · junk ${st.junk}B`;
  } catch {}
}

// ---------------------------------------------------------------- bench tests
function benchResult(ok, text) {
  $('benchResult').textContent = text;
  $('benchResult').className = `result ${ok ? 'ok' : 'bad'}`;
}
$('btnLoopback').onclick = guard(async () => {
  // A valid frame addressed to nobody in particular; we only care about the echo.
  const frame = encode(bus.opts.src, DEV.AZM, MC.GET_VERSION);
  const r = await bus.raw(frame, 150);
  benchResult(
    r.echoed,
    r.echoed
      ? `PASS: frame echoed back intact (${hex(frame)}).\nTX → diode/buffer → DATA → RX path works.\nNote: this also passes with TX and RX swapped. If the mount never replies, check that the diode goes to TX and the 1 kΩ to RX.`
      : 'FAIL: no echo. Check TX diode orientation (band toward FT232 TX), RX wiring, 5V jumper, and that BUSY setting matches your wiring (buffer version needs BUSY output to enable TX).',
  );
});
$('btnBusyLoop').onclick = guard(async () => {
  if (bus.opts.busyOut === 'none') return benchResult(false, 'BUSY output is set to "none".');
  const r = await bus.busyLoopTest();
  benchResult(
    r.ok,
    `BUSY asserted → CTS reads ${r.whenAsserted ? 'LOW' : 'HIGH'} (want LOW)\nBUSY released → CTS reads ${r.whenReleased ? 'LOW' : 'HIGH'} (want HIGH)\n` +
      (r.ok ? 'PASS' : 'FAIL: check DTR/RTS diode or buffer and CTS wiring. Without the mount connected, BUSY relies on the FT232 CTS internal pull-up.'),
  );
});

// Static line holds, for measuring the logic-low level with a meter. Break holds TX low,
// so through the TX diode it pulls DATA low; BUSY uses the configured DTR/RTS output.
function showHolds() {
  $('btnHoldData').textContent = holds.data ? 'Release DATA' : 'Hold DATA low (break)';
  $('btnHoldBusy').textContent = holds.busy ? 'Release BUSY' : 'Hold BUSY low';
  $('btnHoldData').classList.toggle('warn', holds.data);
  $('btnHoldBusy').classList.toggle('warn', holds.busy);
}
$('btnHoldData').onclick = guard(async () => {
  holds.data = !holds.data;
  await bus.port.setSignals({ break: holds.data });
  addLog('info', holds.data ? 'DATA held low (break on): measure DATA vs GND' : 'DATA released');
  showHolds();
});
$('btnHoldBusy').onclick = guard(async () => {
  if (bus.opts.busyOut === 'none') throw new Error('BUSY output is set to "none"');
  holds.busy = !holds.busy;
  await bus.setBusy(holds.busy);
  addLog('info', holds.busy ? 'BUSY held low: measure BUSY vs GND' : 'BUSY released');
  showHolds();
});

// ---------------------------------------------------------------- probe
async function probe(addrs) {
  const tbody = $('probeTable').querySelector('tbody');
  tbody.textContent = '';
  for (const a of addrs) {
    const tr = document.createElement('tr');
    tr.innerHTML = `<td class="mono">0x${hex2(a)}</td><td>${devName(a)}</td><td class="mono">…</td>`;
    tbody.appendChild(tr);
    const r = await bus.request(a, MC.GET_VERSION, [], { retries: addrs.length > 2 ? 0 : undefined, timeoutMs: addrs.length > 2 ? 250 : undefined });
    tr.lastChild.textContent = r ? `v${Array.from(r.data).join('.')}  (${hex(r.raw)})` : 'no reply';
    tr.lastChild.style.color = r ? 'var(--ok)' : 'var(--dim)';
  }
}
$('btnProbeMC').onclick = guard(() => probe([DEV.AZM, DEV.ALT]));
$('btnProbeAll').onclick = guard(() =>
  probe([DEV.AZM, DEV.ALT, DEV.MAIN, DEV.HC, DEV.HC_PLUS, DEV.STARSENSE_HC, DEV.FOCUSER, DEV.APP, DEV.GPS, DEV.RTC, DEV.WIFI].filter((a) => a !== bus.opts.src)),
);

// ---------------------------------------------------------------- position
async function readPos(axis) {
  const r = await bus.request(AXIS[axis], MC.GET_POSITION);
  if (!r || r.data.length < 3) return null;
  return bytesToPos(r.data);
}
function showPos(axis, pos) {
  const [el, rawEl] = axis === 'azm' ? [$('posAzm'), $('posAzmRaw')] : [$('posAlt'), $('posAltRaw')];
  if (pos == null) { el.textContent = 'no reply'; rawEl.textContent = ''; return; }
  const deg = axis === 'alt' ? posToSignedDeg(pos) : posToDeg(pos);
  el.textContent = `${deg.toFixed(3)}°`;
  rawEl.textContent = `0x${pos.toString(16).padStart(6, '0').toUpperCase()}`;
}
const updatePositions = async () => {
  showPos('azm', await readPos('azm'));
  showPos('alt', await readPos('alt'));
};
$('btnGetPos').onclick = guard(updatePositions);
$('btnZero').onclick = guard(async () => {
  await bus.request(DEV.AZM, MC.SET_POSITION, posToBytes(0));
  await bus.request(DEV.ALT, MC.SET_POSITION, posToBytes(0));
  await updatePositions();
});
let polling = false;
setInterval(async () => {
  if (!$('chkPoll').checked || !bus.connected || polling) return;
  polling = true;
  try { await updatePositions(); } catch (e) { addLog('error', e.message); } finally { polling = false; }
}, 500);

// ---------------------------------------------------------------- manual move
const held = new Map(); // axis -> source element/key
function rate() { return Number($('rate').value); }
function sign(axis, dir) {
  const inv = axis === 'azm' ? $('invAzm').checked : $('invAlt').checked;
  return inv ? -dir : dir;
}
async function move(axis, dir, r) {
  const cmd = sign(axis, dir) > 0 ? MC.MOVE_POS : MC.MOVE_NEG;
  return bus.request(AXIS[axis], cmd, [r]);
}
/** Let go of the line holds, which would block a STOP. Never throws, so the STOP always gets its try. */
async function releaseHolds() {
  const { data, busy } = holds;
  holds.data = holds.busy = false;
  showHolds();
  try {
    // Drop both DTR and RTS: "BUSY driven by" may have been changed since the hold was put on.
    await Promise.all([data && bus.port.setSignals({ break: false }), busy && bus.releaseBusy(true)]);
    addLog('info', 'line holds released for STOP');
  } catch (e) {
    addLog('error', `could not release the line holds for STOP: ${e.message}`);
    if (!bus.connected) return;
    holds.data ||= data; // may still be held, so let the next STOP try again
    holds.busy ||= busy;
    showHolds();
  }
}
/** Stop axes ahead of anything else on the bus. Resolves to whether every one acknowledged it. */
async function stopAxes(...axes) {
  // Don't wait for the release here: stop() must run at once to cancel queued moves.
  const released = holds.data || holds.busy ? releaseHolds() : null;
  const acked = await bus.stop(axes.map((a) => AXIS[a]));
  axes.forEach((a, i) => { if (!acked[i]) addLog('error', `STOP ${a.toUpperCase()} not acknowledged!`); });
  await released;
  return acked.every(Boolean);
}
let stopCount = 0;
async function stopAll() {
  stopCount++;
  held.clear();
  document.querySelectorAll('.dir.active').forEach((b) => b.classList.remove('active'));
  endGoto('azm', 'stopped', 'pill');
  endGoto('alt', 'stopped', 'pill');
  if (!bus.connected) return;
  await stopAxes('azm', 'alt');
}
/** A move got no acknowledgement. The motor may have heard it all the same, so stop the axis. */
async function failMove(axis) {
  if (!bus.connected) return;
  const name = axis.toUpperCase();
  addLog('error', `${name} did not confirm the move, but it may be moving: sending STOP`);
  endGoto(axis, 'stopped', 'pill'); // the STOP ends a go-to on this axis too
  if (await stopAxes(axis)) addLog('info', `${name} stopped`);
}
async function startHold(axis, dir, src) {
  if (!bus.connected || held.has(axis)) return;
  held.set(axis, src);
  let r = null;
  try {
    r = await move(axis, dir, rate());
  } catch (e) {
    logFailure(e);
    if (e.name === 'CancelledError') return; // a STOP has already gone out
  }
  // Only for this same press: a late failure from an earlier press must not stop a new one.
  if (!r && held.get(axis) === src) await failMove(axis);
}
function endHold(axis, src) {
  if (held.get(axis) !== src) return;
  held.delete(axis);
  endGoto(axis, 'stopped', 'pill'); // the STOP ends a go-to on this axis too
  stopAxes(axis).catch(logFailure);
}
document.querySelectorAll('.dir').forEach((btn) => {
  const axis = btn.dataset.axis;
  const dir = Number(btn.dataset.dir);
  btn.addEventListener('pointerdown', (e) => {
    btn.setPointerCapture(e.pointerId);
    btn.classList.add('active');
    startHold(axis, dir, btn).catch(logFailure);
  });
  const end = () => { btn.classList.remove('active'); endHold(axis, btn); };
  btn.addEventListener('pointerup', end);
  btn.addEventListener('pointercancel', end);
  btn.addEventListener('lostpointercapture', end);
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
});
$('btnStop').onclick = () => stopAll().catch(logFailure);

const KEYS = { ArrowUp: ['alt', 1], ArrowDown: ['alt', -1], ArrowLeft: ['azm', -1], ArrowRight: ['azm', 1] };
// Space types a space only in a text box. On a slider, menu, tick box or number it means STOP.
const isTextBox = (el) => el.matches('textarea, input:not([type]), input[type="text"], input[type="search"]');
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' || (e.key === ' ' && !isTextBox(e.target))) {
    e.preventDefault();
    if (!e.repeat) stopAll().catch(logFailure);
    return;
  }
  if (e.target.matches('input, select, textarea')) return;
  const k = KEYS[e.key];
  if (k && !e.repeat) { e.preventDefault(); startHold(k[0], k[1], e.key).catch(logFailure); }
});
document.addEventListener('keyup', (e) => {
  const k = KEYS[e.key];
  if (k) endHold(k[0], e.key);
});
// Safety: stop if the page loses focus or is hidden while something is held.
window.addEventListener('blur', () => held.size && stopAll().catch(logFailure));
document.addEventListener('visibilitychange', () => document.hidden && stopAll().catch(logFailure));

// ---------------------------------------------------------------- goto
// Each axis has its own go-to and status, so both can run and be watched at the same time.
// Limits for the watch. The speeds were measured on this mount, on AZM only (docs/aux-protocol.md).
const GOTO_SLOW_DEG_S = 0.49; // 10° in 20.5 s
const GOTO_FAST_DEG_S = 2.7; // 40° in 15 s
// Our choice: ALT may be slower than AZM, so allow three times as long.
const GOTO_TIME_MARGIN = 3;
/** Longest a go-to may take. Always a full turn, as we don't know which way round the mount goes. */
const gotoLimitMs = (fast) => (360 / (fast ? GOTO_FAST_DEG_S : GOTO_SLOW_DEG_S)) * GOTO_TIME_MARGIN * 1000;
// Stalled: less than GOTO_STALL_DEG of movement in GOTO_STALL_MS. Our choice: even a slow go-to covers
// about 2.4° in that time, right to its end. 0.001° is about 47 position steps (360°/2^24 each), so a
// motor that only trembles in place still counts as stalled.
const GOTO_STALL_MS = 5000;
const GOTO_STALL_DEG = 0.001;
// Our choice: longer than one poll with all its retries unanswered (about 3 s with the default settings).
const GOTO_SILENT_MS = 5000;
const gotoRun = { azm: 0, alt: 0 };
const gotoActive = { azm: false, alt: false };
function showGoto(axis, text, cls) {
  const el = axis === 'azm' ? $('gotoStateAzm') : $('gotoStateAlt');
  el.textContent = text;
  el.className = cls;
}
/** Finish the go-to running on this axis, if there is one, and show how it ended. */
function endGoto(axis, text, cls) {
  if (!gotoActive[axis]) return;
  gotoActive[axis] = false;
  gotoRun[axis]++;
  showGoto(axis, text, cls);
}
/** The angle typed in a box. A blank box would otherwise count as 0° and move the mount there. */
function angleFrom(id) {
  const deg = $(id).valueAsNumber;
  if (!Number.isFinite(deg)) throw new Error('type an angle first');
  return deg;
}
/** The go-to on this axis went wrong: stop the axis, and show why and whether the STOP got through. */
async function failGoto(axis, why) {
  endGoto(axis, `${why}, stopping…`, 'pill bad');
  const run = gotoRun[axis];
  const stopped = await stopAxes(axis);
  if (run !== gotoRun[axis]) return; // a newer go-to has the status now
  showGoto(axis, `${why}, ${stopped ? 'stopped' : 'STOP not acknowledged: may still be moving'}`, 'pill bad');
}
async function gotoAxis(axis, pos, fast) {
  const run = ++gotoRun[axis];
  gotoActive[axis] = true;
  let r;
  try {
    r = await bus.request(AXIS[axis], fast ? MC.GOTO_FAST : MC.GOTO_SLOW, posToBytes(pos));
  } catch (e) {
    logFailure(e);
    if (run === gotoRun[axis]) await failGoto(axis, bus.connected ? 'bus error' : 'disconnected');
    return;
  }
  if (run !== gotoRun[axis]) return; // stopped, or replaced by a newer go-to
  if (!r) return failGoto(axis, 'no ack'); // it may have heard us and be moving
  showGoto(axis, 'slewing…', 'pill warn');
  const tStart = performance.now();
  let answeredAt = tStart;
  let movedAt = tStart;
  let movedPos = null; // where it was at movedAt
  for (;;) {
    await new Promise((res) => setTimeout(res, 500));
    if (run !== gotoRun[axis]) return;
    let d = null;
    let p = null;
    let error = null;
    try {
      d = await bus.request(AXIS[axis], MC.SLEW_DONE, [], { retries: 1 });
      p = await readPos(axis);
      showPos(axis, p);
    } catch (e) {
      error = e; // counts as no answer: one busy moment on the bus is no reason to give up
      logFailure(e);
    }
    if (run !== gotoRun[axis]) return;
    const now = performance.now();
    if (d && d.data[0] === 0xff) return endGoto(axis, `done in ${((now - tStart) / 1000).toFixed(1)} s`, 'pill ok');
    if (!bus.connected) return failGoto(axis, 'disconnected');
    if (d || p != null) answeredAt = now;
    else if (now - answeredAt > GOTO_SILENT_MS) return failGoto(axis, error ? 'bus error' : 'contact lost');
    if (p != null) {
      if (movedPos == null || Math.abs(posToSignedDeg((p - movedPos + POS_FULL) % POS_FULL)) > GOTO_STALL_DEG) {
        movedPos = p;
        movedAt = now;
      } else if (now - movedAt > GOTO_STALL_MS) return failGoto(axis, 'stalled');
    }
    if (now - tStart > gotoLimitMs(fast)) return failGoto(axis, 'took too long');
  }
}
$('btnGotoAbsFast').onclick = guard(() => gotoAxis($('gotoAxis').value, degToPos(angleFrom('gotoDeg')), true));
$('btnGotoAbsSlow').onclick = guard(() => gotoAxis($('gotoAxis').value, degToPos(angleFrom('gotoDeg')), false));
$('btnGotoRel').onclick = guard(async () => {
  const axis = $('gotoAxis').value;
  const by = angleFrom('gotoRel');
  const stopsBefore = stopCount;
  const cur = await readPos(axis);
  if (stopCount !== stopsBefore) return; // STOP was pressed while we read the position
  if (cur == null) throw new Error('could not read current position');
  const delta = Math.round((by / 360) * POS_FULL);
  await gotoAxis(axis, (cur + delta + POS_FULL) % POS_FULL, true);
});

// ---------------------------------------------------------------- raw
/** The byte typed in a box. A blank or mistyped one would otherwise be sent as 00. */
function byteFrom(id, name) {
  const text = $(id).value.trim();
  const v = /^(0x)?[0-9a-f]+$/i.test(text) ? parseInt(text, 16) : NaN;
  if (!(v <= 0xff)) throw new Error(`${name} must be one hex byte, 00 to FF; nothing sent`);
  return v;
}
$('btnRawSend').onclick = guard(async () => {
  const dst = byteFrom('rawDst', 'dst');
  const cmd = byteFrom('rawCmd', 'cmd');
  const data = parseHex($('rawData').value);
  const r = await bus.request(dst, cmd, data);
  addLog('info', r ? `reply data: [${hex(r.data)}]` : 'no reply');
});
$('btnRawFrame').onclick = guard(async () => {
  const bytes = parseHex($('rawFrame').value);
  if (!bytes.length) throw new Error('type the bytes of the frame first');
  const r = await bus.raw(bytes, 400);
  addLog('info', `echo ${r.echoed ? 'seen' : 'NOT seen'}; ${r.frames.length} other frame(s)`);
});
