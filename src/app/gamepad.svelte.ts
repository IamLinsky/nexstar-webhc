// Game controller (Gamepad API), plan §5.5.1. Browsers reveal a controller only after a button press.
// Buttons are mapped by position (the "standard" layout), so the bottom face button always tracks,
// whatever its letter. Safety: it drives through the same joystick path, with the same 500 ms watchdog
// (if this loop stops, e.g. the page is hidden, the motors stop), and it stops on disconnect.
import { mount } from '../mount/controller.svelte';

export type PadFamily = 'xbox' | 'ps' | 'switch';
export const PAD_NAMES: Record<PadFamily, string> = { xbox: 'Xbox', ps: 'PlayStation', switch: 'Switch Pro' };
export const PAD_LABELS: Record<PadFamily, { track: string; stop: string; slow: string; fast: string }> = {
  xbox: { track: 'A', stop: 'B', slow: 'LB', fast: 'RB' },
  ps: { track: '✕', stop: '○', slow: 'L1', fast: 'R1' },
  switch: { track: 'B', stop: 'A', slow: 'L', fast: 'R' },
};
const DEAD = 0.15;

export type PadActions = {
  track: () => void; // bottom face button: same as "Point telescope here"
  stop: () => void; // right face button: same as STOP
  zoom: (k: number) => void; // left stick up/down, while the map follows the telescope
  eyepiece: (dir: 1 | -1) => void; // D-pad up = shorter focal length (more zoom), down = longer
  topSpeed: () => number;
};

class GamepadInput {
  connected = $state(false);
  id = $state('');
  family = $state<PadFamily>('xbox');
  /** Which standard buttons are down and where the sticks are, for the live test in the Drive tab. */
  pressed = $state.raw<boolean[]>([]);
  axes = $state.raw<number[]>([0, 0, 0, 0]);
  /** 3 while the left shoulder is held, 9 while the right one is, else null (top speed from the slider). */
  speedHold = $state<number | null>(null);

  private index = -1;
  private prev: boolean[] = [];
  private driving = false;
  private raf = 0;
  private actions: PadActions | null = null;

  start(actions: PadActions) {
    this.actions = actions;
    window.addEventListener('gamepadconnected', (e) => this.attach((e as GamepadEvent).gamepad));
    window.addEventListener('gamepaddisconnected', (e) => {
      if ((e as GamepadEvent).gamepad.index === this.index) this.detach();
    });
    // a controller that was already pressed before the page loaded
    for (const g of navigator.getGamepads?.() ?? []) if (g && g.mapping === 'standard') this.attach(g);
  }

  private attach(g: Gamepad) {
    if (this.connected || g.mapping !== 'standard') return;
    this.index = g.index;
    this.id = g.id;
    const v = g.id.toLowerCase();
    this.family = v.includes('054c') ? 'ps' : v.includes('057e') ? 'switch' : 'xbox';
    this.connected = true;
    this.prev = [];
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(() => this.loop());
  }

  private detach() {
    this.connected = false;
    this.index = -1;
    cancelAnimationFrame(this.raf);
    if (this.driving) mount.releaseJoystick();
    this.driving = false;
    this.speedHold = null;
  }

  private loop() {
    const g = navigator.getGamepads?.()[this.index];
    if (!g || !this.connected) return this.detach();
    const a = this.actions!;
    const b = g.buttons.map((x) => x.pressed);
    const edge = (i: number) => b[i] && !this.prev[i];
    this.pressed = b;
    this.axes = [...g.axes];
    if (edge(1)) a.stop(); // right face button: STOP (also cancels a countdown)
    if (edge(0)) a.track(); // bottom face button: track / point here
    if (edge(12)) a.eyepiece(1);
    if (edge(13)) a.eyepiece(-1);
    this.speedHold = b[5] ? 9 : b[4] ? 3 : null;

    // right stick drives; how far it's pushed picks the speed, up to the top speed
    const [rx, ry] = [g.axes[2] ?? 0, g.axes[3] ?? 0];
    const mag = Math.min(1, Math.hypot(rx, ry));
    const top = this.speedHold ?? a.topSpeed();
    if (mag > DEAD) {
      const rate = Math.max(1, Math.round(((mag - DEAD) / (1 - DEAD)) * (top - 1) + 1));
      const ang = Math.atan2(-ry, rx);
      const ax = Math.abs(Math.cos(ang)) > 0.38 ? Math.sign(Math.cos(ang)) * rate : 0;
      const ay = Math.abs(Math.sin(ang)) > 0.38 ? Math.sign(Math.sin(ang)) * rate : 0;
      mount.setJoystick(ax, ay); // called every frame: the watchdog sees a steady heartbeat
      this.driving = true;
    } else if (this.driving) {
      mount.releaseJoystick();
      this.driving = false;
    }
    // left stick up/down zooms the map (only while it follows the telescope; the app decides)
    const ly = g.axes[1] ?? 0;
    if (Math.abs(ly) > DEAD) a.zoom(1 + ly * 0.03);

    this.prev = b;
    this.raf = requestAnimationFrame(() => this.loop());
  }
}

export const pad = new GamepadInput();
