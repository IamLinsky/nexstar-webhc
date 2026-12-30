// Canvas sky map: stereographic projection around the view centre, horizon kept level.
// Draws stars (magnitude limit grows with zoom), constellation lines and names, planets, the Moon,
// deep-sky objects, the ground, the altitude limit, the Sun, the selected object, and the
// telescope's eyepiece circle (red) plus the map-centre circle (grey) in Free mode.
import type { SkyData } from '../catalog/data';
import { position, type SkyObject } from '../catalog/objects';
import type { SkyFrame } from '../astro/sky';
import { D2R, R2D, cross, dot, norm, vec, type AltAz, type Vec3 } from '../astro/vec';

export type View = { az: number; alt: number; fov: number };
export type Rect = { lx: number; rx: number; ty: number; by: number };
export type DrawState = {
  frame: SkyFrame;
  view: View;
  rect: Rect;
  data: SkyData | null;
  objects: SkyObject[];
  selected: SkyObject | null;
  scope: AltAz | null; // where the telescope points (sky), null if not connected
  tfov: number; // eyepiece true field, degrees
  free: boolean;
  showLines: boolean;
  showNames: boolean;
  altLimit: number;
  alignTarget: SkyObject | null;
  alignTargets: SkyObject[];
  practiceTrue?: AltAz | null; // practice mode: where the pretend telescope really points
};

const C = {
  sky0: '#0b1430', sky1: '#03050c', ground: '#0d130d', horizon: '#3d6b3d', line: 'rgba(110,150,255,0.35)',
  label: 'rgba(200,210,240,0.85)', conLabel: 'rgba(120,150,230,0.55)', accent: '#ffb547', scope: '#ff5d5d', sun: '#ffdd55',
};

function starColor(bv: number) {
  if (bv < 0) return '#aebfff';
  if (bv < 0.3) return '#d6e0ff';
  if (bv < 0.6) return '#fff8f0';
  if (bv < 1.0) return '#ffe2b8';
  if (bv < 1.4) return '#ffc78f';
  return '#ffae78';
}

export class SkyRenderer {
  private ctx: CanvasRenderingContext2D;
  W = 0;
  H = 0;
  private CX = 0;
  private CY = 0;
  private basis = { f: [0, 1, 0] as Vec3, r: [1, 0, 0] as Vec3, u: [0, 0, 1] as Vec3, scale: 1 };
  /** Screen positions of pickable things from the last draw. */
  private hits: { x: number; y: number; o: SkyObject }[] = [];
  last: DrawState | null = null;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
  }

  resize() {
    const dpr = window.devicePixelRatio || 1;
    this.W = this.canvas.clientWidth;
    this.H = this.canvas.clientHeight;
    this.canvas.width = this.W * dpr;
    this.canvas.height = this.H * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private setBasis(view: View, rect: Rect) {
    const f = vec(view.az, view.alt);
    let r = cross(f, [0, 0, 1]);
    if (Math.hypot(...r) < 1e-6) r = [Math.sin((view.az + 90) * D2R), Math.cos((view.az + 90) * D2R), 0];
    r = norm(r);
    const u = cross(r, f);
    this.CX = (rect.lx + rect.rx) / 2;
    this.CY = (rect.ty + rect.by) / 2;
    const scale = Math.min(rect.rx - rect.lx, rect.by - rect.ty) / 2 / (2 * Math.tan((view.fov * D2R) / 4));
    this.basis = { f, r, u, scale };
  }

  projectV(p: Vec3, limit = -0.3): [number, number] | null {
    const b = this.basis;
    const d = dot(p, b.f);
    if (d < limit) return null;
    const k = 2 / (1 + d);
    return [this.CX + k * dot(p, b.r) * b.scale, this.CY - k * dot(p, b.u) * b.scale];
  }
  project(p: AltAz) {
    return this.projectV(vec(p.az, p.alt));
  }
  unproject(x: number, y: number): AltAz {
    const b = this.basis;
    const X = (x - this.CX) / b.scale, Y = -(y - this.CY) / b.scale;
    const rho2 = X * X + Y * Y;
    const d = (4 - rho2) / (4 + rho2), k = (1 + d) / 2;
    const p = b.f.map((fv, i) => fv * d + k * (X * b.r[i] + Y * b.u[i]));
    return { az: ((Math.atan2(p[0], p[1]) * R2D) + 360) % 360, alt: Math.asin(Math.max(-1, Math.min(1, p[2]))) * R2D };
  }
  pxPerDeg() {
    return this.basis.scale * D2R;
  }

  pick(x: number, y: number): SkyObject | null {
    let best: SkyObject | null = null, bd = 22;
    for (const h of this.hits) {
      const d = Math.hypot(h.x - x, h.y - y);
      if (d < bd) {
        bd = d;
        best = h.o;
      }
    }
    return best;
  }

  draw(s: DrawState) {
    this.last = s;
    const { ctx, W, H } = this;
    if (!W) return;
    this.setBasis(s.view, s.rect);
    this.hits = [];
    const fr = s.frame;
    const fov = s.view.fov;
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, C.sky1);
    g.addColorStop(1, C.sky0);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.font = '12px system-ui, sans-serif';

    // constellation lines + names
    if (s.data && s.showLines) {
      ctx.strokeStyle = C.line;
      ctx.lineWidth = 1;
      for (const c of s.data.lines)
        for (const ln of c.lines) {
          ctx.beginPath();
          let pen = false;
          for (let j = 0; j < ln.length; j += 3) {
            const p = this.projectV(fr.local(ln, j));
            if (!p) { pen = false; continue; }
            if (pen) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]);
            pen = true;
          }
          ctx.stroke();
        }
      if (s.showNames && fov > 15) {
        ctx.fillStyle = C.conLabel;
        ctx.font = '12px system-ui, sans-serif';
        for (const l of s.data.labels) {
          const p = this.projectV(fr.local(l.v));
          if (p) ctx.fillText(l.name.toUpperCase(), p[0] - ctx.measureText(l.name).width / 2, p[1]);
        }
      }
    }

    // stars
    if (s.data) {
      const st = s.data.stars;
      const magLimit = Math.min(6.5, 4.6 + Math.log2(60 / fov) * 0.9);
      const zoomK = Math.min(2.2, Math.max(1, 30 / fov) ** 0.3);
      for (let i = 0; i < st.n; i++) {
        const m = st.mag[i];
        if (m > magLimit) continue;
        const p = this.projectV(fr.local(st.v, i * 3));
        if (!p || p[0] < -5 || p[0] > W + 5 || p[1] < -5 || p[1] > H + 5) continue;
        const r = Math.max(0.6, (5.6 - m) * 0.85) * zoomK;
        ctx.globalAlpha = m > magLimit - 1 ? 0.55 : 1;
        ctx.fillStyle = starColor(st.bv[i]);
        ctx.beginPath();
        ctx.arc(p[0], p[1], r, 0, 7);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else {
      ctx.fillStyle = C.label;
      ctx.fillText('Loading stars…', this.CX - 40, this.CY - 60);
    }

    // objects
    const pxd = this.pxPerDeg();
    for (const o of s.objects) {
      if (o.type === 'star') {
        const show = s.showNames && (o.mag < 1.6 || fov < 25 || o.wow >= 4);
        const p = this.project(position(o, fr));
        if (!p) continue;
        this.hits.push({ x: p[0], y: p[1], o });
        if (show) {
          ctx.fillStyle = C.label;
          ctx.fillText(o.name, p[0] + 6, p[1] - 5);
        }
        continue;
      }
      if (o.cat && !o.fact && fov > 45) continue; // plain Messier entries only when zoomed in a bit
      const p = this.project(position(o, fr));
      if (!p) continue;
      this.hits.push({ x: p[0], y: p[1], o });
      const r = Math.max(6, ((o.sizeArcmin / 60) * pxd) / 2);
      if (o.type === 'moon') {
        const b = fr.body('Moon');
        const rr = Math.max(8, ((b.sizeArcmin ?? 31) / 60) * pxd / 2);
        ctx.fillStyle = '#f3eccd';
        ctx.beginPath(); ctx.arc(p[0], p[1], rr, 0, 7); ctx.fill();
        // rough phase shading
        const lit = b.illum ?? 1;
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.beginPath(); ctx.ellipse(p[0], p[1], rr * Math.abs(1 - 2 * lit), rr, 0, 0, 7);
        if (lit < 0.5) { ctx.arc(p[0], p[1], rr, 0, 7); }
        ctx.fill();
      } else if (o.type === 'planet') {
        ctx.fillStyle = o.id === 'jupiter' ? '#f2c38b' : o.id === 'saturn' ? '#e8d49a' : o.id === 'mars' ? '#ff8a60' : '#cfe6f0';
        ctx.beginPath(); ctx.arc(p[0], p[1], 4.5, 0, 7); ctx.fill();
        if (o.id === 'saturn') { ctx.strokeStyle = '#e8d49a'; ctx.beginPath(); ctx.ellipse(p[0], p[1], 9, 3, -0.3, 0, 7); ctx.stroke(); }
      } else {
        ctx.strokeStyle = o.type === 'galaxy' ? '#c9a0ff' : o.type === 'nebula' ? '#7fe0c0' : '#9fc3ff';
        ctx.setLineDash(o.type === 'cluster' ? [3, 3] : []);
        ctx.beginPath();
        if (o.type === 'galaxy') ctx.ellipse(p[0], p[1], r, r * 0.45, 0.6, 0, 7); else ctx.arc(p[0], p[1], r, 0, 7);
        ctx.stroke(); ctx.setLineDash([]);
      }
      if (s.showNames && (o.fact || fov < 30)) {
        ctx.fillStyle = C.accent;
        ctx.fillText(o.name, p[0] + 10, p[1] + 14);
      }
    }

    // the Sun (always drawn, with a warning ring)
    const sun = fr.body('Sun');
    const sp = this.project(sun);
    if (sp) {
      ctx.fillStyle = C.sun;
      ctx.beginPath(); ctx.arc(sp[0], sp[1], 10, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(255,80,80,0.6)'; ctx.setLineDash([6, 5]); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(sp[0], sp[1], Math.max(16, 15 * pxd), 0, 7); ctx.stroke();
      ctx.setLineDash([]); ctx.lineWidth = 1;
      ctx.fillStyle = C.sun; ctx.fillText('☀ Sun: never look!', sp[0] + 14, sp[1] - 12);
    }

    // ground + horizon: everything below the horizon, down to straight below, in small cells. Cells
    // far behind the view are skipped (projecting them would smear across the sky); everything that
    // can be on screen is well inside the limit, so no gap shows at the bottom either.
    ctx.fillStyle = C.ground;
    for (let alt = 0; alt > -90; alt -= 10) {
      const lo = Math.max(-89.9, alt - 10.5);
      for (let az = 0; az < 360; az += 4) {
        const q = [this.project({ az, alt }), this.project({ az: az + 4.5, alt }), this.project({ az: az + 4.5, alt: lo }), this.project({ az, alt: lo })];
        if (q.some((v) => !v)) continue;
        ctx.beginPath(); ctx.moveTo(...q[0]!); for (const v of q.slice(1)) ctx.lineTo(...v!); ctx.closePath(); ctx.fill();
      }
    }
    this.curve(0, C.horizon, 2, []);
    this.curve(s.altLimit, 'rgba(240,168,58,0.4)', 1, [6, 6]);
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillStyle = '#e0d080';
    for (const [n, az] of [['N', 0], ['NE', 45], ['E', 90], ['SE', 135], ['S', 180], ['SW', 225], ['W', 270], ['NW', 315]] as const) {
      const p = this.project({ az, alt: -2.5 });
      if (p) ctx.fillText(n, p[0] - 8, p[1] + 14);
    }
    ctx.font = '12px system-ui, sans-serif';

    // alignment targets: a bold cyan diamond with a dark edge (no other symbol is a diamond or this
    // colour); the chosen one bigger, with a light tint
    for (const o of s.alignTargets) {
      const p = this.project(position(o, fr));
      if (!p) continue;
      const on = o.id === s.alignTarget?.id, d = on ? 26 : 19;
      const path = () => { ctx.beginPath(); ctx.moveTo(p[0], p[1] - d); ctx.lineTo(p[0] + d, p[1]); ctx.lineTo(p[0], p[1] + d); ctx.lineTo(p[0] - d, p[1]); ctx.closePath(); };
      if (on) { path(); ctx.fillStyle = 'rgba(40,230,255,0.16)'; ctx.fill(); }
      path(); ctx.strokeStyle = 'rgba(0,0,0,0.75)'; ctx.lineWidth = on ? 7 : 5.5; ctx.stroke();
      path(); ctx.strokeStyle = on ? '#3fe9ff' : 'rgba(63,233,255,0.85)'; ctx.lineWidth = on ? 4 : 2.5; ctx.stroke();
    }
    ctx.lineWidth = 1;
    // selected object marker
    for (const [o, col] of [[s.selected, C.accent]] as const) {
      if (!o) continue;
      const p = this.project(position(o, fr));
      if (!p) continue;
      ctx.strokeStyle = col; ctx.lineWidth = 2;
      const k = 16;
      for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        ctx.beginPath(); ctx.moveTo(p[0] + dx * k, p[1] + dy * (k - 7)); ctx.lineTo(p[0] + dx * k, p[1] + dy * k); ctx.lineTo(p[0] + dx * (k - 7), p[1] + dy * k); ctx.stroke();
      }
      ctx.lineWidth = 1;
    }

    // eyepiece circles
    const rFov = Math.max(6, (s.tfov / 2) * pxd);
    if (s.free) {
      const off = !s.scope || Math.hypot(...((this.project(s.scope) ?? [1e9, 1e9]).map((v, i) => v - (i ? this.CY : this.CX)) as [number, number])) > Math.max(24, rFov * 0.8);
      if (off) {
        ctx.strokeStyle = 'rgba(200,205,220,0.75)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(this.CX, this.CY, rFov, 0, 7); ctx.stroke();
        ctx.fillStyle = 'rgba(200,205,220,0.85)';
        ctx.beginPath(); ctx.arc(this.CX, this.CY, 2.5, 0, 7); ctx.fill();
        ctx.lineWidth = 1;
      }
    }
    if (s.scope) this.drawScope(s, rFov);
    // practice mode: the "real" view, as the eyepiece would show it (dashed red, labelled)
    if (s.practiceTrue) {
      const p = this.project(s.practiceTrue);
      if (p) {
        ctx.strokeStyle = C.scope; ctx.lineWidth = 2; ctx.setLineDash([5, 4]);
        ctx.beginPath(); ctx.arc(p[0], p[1], rFov, 0, 7); ctx.stroke(); ctx.setLineDash([]); ctx.lineWidth = 1;
        ctx.font = '11px system-ui, sans-serif'; ctx.fillStyle = C.scope;
        const t = 'real view (practice)';
        ctx.fillText(t, p[0] - ctx.measureText(t).width / 2, p[1] + rFov + 14);
      }
    }
  }

  private curve(alt: number, color: string, width: number, dash: number[]) {
    const { ctx } = this;
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.setLineDash(dash);
    ctx.beginPath();
    let pen = false;
    for (let az = 0; az <= 360; az += 2) {
      const p = this.project({ az, alt });
      if (!p) { pen = false; continue; }
      if (pen) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]);
      pen = true;
    }
    ctx.stroke(); ctx.setLineDash([]); ctx.lineWidth = 1;
  }

  private drawScope(s: DrawState, r: number) {
    const { ctx, W, H } = this;
    const raw = this.project(s.scope!);
    const V = s.rect, M = 26;
    const hidden = !raw || raw[0] < V.lx + M || raw[0] > V.rx - M || raw[1] < V.ty + M || raw[1] > V.by - M;
    if (raw && raw[0] > -60 && raw[0] < W + 60 && raw[1] > -60 && raw[1] < H + 60) {
      ctx.strokeStyle = C.scope; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(raw[0], raw[1], r, 0, 7); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(raw[0] - r - 14, raw[1]); ctx.lineTo(raw[0] - r - 3, raw[1]); ctx.moveTo(raw[0] + r + 3, raw[1]); ctx.lineTo(raw[0] + r + 14, raw[1]);
      ctx.moveTo(raw[0], raw[1] - r - 14); ctx.lineTo(raw[0], raw[1] - r - 3); ctx.moveTo(raw[0], raw[1] + r + 3); ctx.lineTo(raw[0], raw[1] + r + 14);
      ctx.stroke(); ctx.lineWidth = 1;
      ctx.font = '11px system-ui, sans-serif'; ctx.fillStyle = C.scope;
      ctx.fillText(`🔭 ${s.tfov.toFixed(1)}° view`, raw[0] + r + 6, raw[1] - r - 2);
    }
    if (hidden) {
      let ang: number;
      if (raw) ang = Math.atan2(raw[1] - this.CY, raw[0] - this.CX);
      else { const v = vec(s.scope!.az, s.scope!.alt); ang = Math.atan2(-dot(v, this.basis.u), dot(v, this.basis.r)); }
      const c = Math.cos(ang), sn = Math.sin(ang), E = M + 4;
      const t = Math.min(c > 0 ? (V.rx - E - this.CX) / c : c < 0 ? (V.lx + E - this.CX) / c : Infinity,
                         sn > 0 ? (V.by - E - this.CY) / sn : sn < 0 ? (V.ty + E - this.CY) / sn : Infinity);
      const ex = this.CX + c * t, ey = this.CY + sn * t;
      ctx.fillStyle = C.scope; ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.save(); ctx.translate(ex, ey); ctx.rotate(ang);
      ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(-6, -8); ctx.lineTo(-6, 8); ctx.fill(); ctx.restore();
      const label = '🔭 telescope', lw = ctx.measureText(label).width;
      ctx.fillText(label, Math.max(V.lx + 4, Math.min(V.rx - lw - 4, ex - lw / 2 - c * (lw / 2 + 18))), ey - sn * 24 + 4);
    }
  }
}
