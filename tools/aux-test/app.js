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
const settingIds = ['optSrc', 'optBusyOut', 'optSenseBusy', 'optStopBits', 'optEchoMs', 'optReplyMs', 'optRetries', 'invAzm', 'invAlt', 'rate'];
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
function applyOptions() {
  bus.setOptions({
    src: Number($('optSrc').value),
    busyOut: $('optBusyOut').value,
    senseBusy: $('optSenseBusy').checked,
    echoTimeoutMs: Number($('optEchoMs').value),
    replyTimeoutMs: Number($('optReplyMs').value),
    retries: Number($('optRetries').value),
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

function guard(fn) {
  return async (...args) => {
    try {
      if (!bus.connected) throw new Error('not connected');
      return await fn(...args);
    } catch (e) {
      addLog('error', e.message);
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

$('btnConnect').onclick = async () => {
  try {
    const port = await navigator.serial.requestPort({});
    const info = port.getInfo();
    applyOptions();
    await bus.open(port, { baudRate: 19200, stopBits: Number($('optStopBits').value) });
    addLog('info', `USB VID:PID ${hex4(info.usbVendorId)}:${hex4(info.usbProductId)}${info.usbVendorId === 0x0403 ? ' (FTDI)' : ''}`);
    setConnected(true);
  } catch (e) {
    addLog('error', `connect failed: ${e.message}`);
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
async function stopAxis(axis) {
  const r = await bus.request(AXIS[axis], MC.MOVE_POS, [0], { retries: 4 });
  if (!r) addLog('error', `STOP ${axis.toUpperCase()} not acknowledged!`);
}
async function stopAll() {
  held.clear();
  document.querySelectorAll('.dir.active').forEach((b) => b.classList.remove('active'));
  if (!bus.connected) return;
  await Promise.all([stopAxis('azm'), stopAxis('alt')]);
}
function startHold(axis, dir, src) {
  if (!bus.connected || held.has(axis)) return;
  held.set(axis, src);
  move(axis, dir, rate()).catch((e) => addLog('error', e.message));
}
function endHold(axis, src) {
  if (held.get(axis) !== src) return;
  held.delete(axis);
  stopAxis(axis).catch((e) => addLog('error', e.message));
}
document.querySelectorAll('.dir').forEach((btn) => {
  const axis = btn.dataset.axis;
  const dir = Number(btn.dataset.dir);
  btn.addEventListener('pointerdown', (e) => {
    btn.setPointerCapture(e.pointerId);
    btn.classList.add('active');
    startHold(axis, dir, btn);
  });
  const end = () => { btn.classList.remove('active'); endHold(axis, btn); };
  btn.addEventListener('pointerup', end);
  btn.addEventListener('pointercancel', end);
  btn.addEventListener('lostpointercapture', end);
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
});
$('btnStop').onclick = () => stopAll().catch((e) => addLog('error', e.message));

const KEYS = { ArrowUp: ['alt', 1], ArrowDown: ['alt', -1], ArrowLeft: ['azm', -1], ArrowRight: ['azm', 1] };
document.addEventListener('keydown', (e) => {
  if (e.target.matches('input, select, textarea')) return;
  if (e.key === ' ' || e.key === 'Escape') { e.preventDefault(); stopAll(); return; }
  const k = KEYS[e.key];
  if (k && !e.repeat) { e.preventDefault(); startHold(k[0], k[1], e.key); }
});
document.addEventListener('keyup', (e) => {
  const k = KEYS[e.key];
  if (k) endHold(k[0], e.key);
});
// Safety: stop if the page loses focus or is hidden while something is held.
window.addEventListener('blur', () => held.size && stopAll());
document.addEventListener('visibilitychange', () => document.hidden && stopAll());

// ---------------------------------------------------------------- goto
let gotoRun = 0;
async function gotoAxis(axis, pos, fast) {
  const run = ++gotoRun;
  const st = $('gotoState');
  const r = await bus.request(AXIS[axis], fast ? MC.GOTO_FAST : MC.GOTO_SLOW, posToBytes(pos));
  if (!r) { st.textContent = 'no ack'; st.className = 'pill bad'; return; }
  st.textContent = 'slewing…'; st.className = 'pill warn';
  const tStart = performance.now();
  while (run === gotoRun && bus.connected) {
    await new Promise((res) => setTimeout(res, 500));
    const d = await bus.request(AXIS[axis], MC.SLEW_DONE, [], { retries: 1 });
    showPos(axis, await readPos(axis));
    if (d && d.data[0] === 0xff) {
      st.textContent = `done in ${((performance.now() - tStart) / 1000).toFixed(1)} s`;
      st.className = 'pill ok';
      return;
    }
    if (performance.now() - tStart > 180000) { st.textContent = 'timeout'; st.className = 'pill bad'; return; }
  }
}
$('btnGotoAbsFast').onclick = guard(() => gotoAxis($('gotoAxis').value, degToPos(Number($('gotoDeg').value)), true));
$('btnGotoAbsSlow').onclick = guard(() => gotoAxis($('gotoAxis').value, degToPos(Number($('gotoDeg').value)), false));
$('btnGotoRel').onclick = guard(async () => {
  const axis = $('gotoAxis').value;
  const cur = await readPos(axis);
  if (cur == null) throw new Error('could not read current position');
  const delta = Math.round((Number($('gotoRel').value) / 360) * POS_FULL);
  await gotoAxis(axis, (cur + delta + POS_FULL) % POS_FULL, true);
});
$('btnStop').addEventListener('click', () => { gotoRun++; $('gotoState').textContent = 'stopped'; $('gotoState').className = 'pill'; });

// ---------------------------------------------------------------- raw
$('btnRawSend').onclick = guard(async () => {
  const dst = parseInt($('rawDst').value, 16);
  const cmd = parseInt($('rawCmd').value, 16);
  const data = $('rawData').value.trim() ? parseHex($('rawData').value) : [];
  const r = await bus.request(dst, cmd, data);
  addLog('info', r ? `reply data: [${hex(r.data)}]` : 'no reply');
});
$('btnRawFrame').onclick = guard(async () => {
  const bytes = parseHex($('rawFrame').value);
  const r = await bus.raw(bytes, 400);
  addLog('info', `echo ${r.echoed ? 'seen' : 'NOT seen'}; ${r.frames.length} other frame(s)`);
});
