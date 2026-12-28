import { BIN_TILES, CORRALS, CORRAL_CAP, CART_FLEET, DEPTS, DEPT_IDS, FIXTURES, GOBACK_OVERFLOW, PARKING_X, PHASES, ROLE_BY_ID, STAGING_TILES, ZONES, zoneAt } from './config';
import { type IconName, iconPath } from './icons';
import { drawBakery, drawBin, drawComingSoon, drawCounter, drawDairy, drawDry, drawFrozen, drawKiosk, drawLaneLight, drawMist, drawPallet, drawProduce, drawRack, drawTruck, PRODUCT_COLORS } from './render/fixtures';
import { BOUNDS, paintFloor } from './render/floor';
import { type Ctx, FONT, TH, TW, box, dot, faceX, faceY, ground, hash, ix, iy, planeText, poly, roundRect, shade, shadow } from './render/iso';
import { drawCar, drawCart as paintCart, drawPerson } from './render/people';
import type { Simulation } from './simulation';
import type { Bubble, Crew, Dept, EventType, Pt } from './types';

export interface ViewState { selected: number | null; dragging: number | null; dragPoint: Pt | null; hover: Pt | null }
export type Hit =
  | { kind: 'event'; id: number } | { kind: 'crew'; id: number } | { kind: 'customer'; id: number } | { kind: 'stray'; index: number } | { kind: 'ground'; x: number; y: number };

const EVENT_ICON: Record<EventType, IconName> = { spill: 'spill', price: 'price', rush: 'rush', truck: 'truck', surge: 'surge', corral: 'carts', dm: 'dm' };
const EVENT_COLOR: Record<EventType, string> = { spill: '#2f86c9', price: '#e2492f', rush: '#ef7a1a', truck: '#2f9a5d', surge: '#2f86c9', corral: '#ef7a1a', dm: '#6b4a8f' };
const DM_LOOK = { skin: '#e9b98f', hair: '#b8b4ae', hairStyle: 0, shirt: '#39404f', pants: '#2c3440', hat: null };
interface Item { d: number; f: () => void }
interface Sprite { el: HTMLCanvasElement; version: string }

export class Renderer {
  private ctx: Ctx;
  private w = 1;
  private h = 1;
  private dpr = 1;
  private cam = { x: 60, y: 350, z: 0.6 };
  private target = { x: 60, y: 350, z: 0.6 };
  private touched = false;
  /** Pixels on the left covered by the title card. */
  private inset = 0;
  private cache: HTMLCanvasElement | null = null;
  private cacheScale = 0;
  private t = 0;
  private items: Item[] = [];
  private sprites = new Map<string, Sprite>();

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
  }

  // ------------------------------------------------------------- camera

  resize(w: number, h: number) {
    if (w < 2 || h < 2) return;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = w;
    this.h = h;
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    if (!this.touched) { this.fit(); this.cam = { ...this.target }; }
  }
  setInset(px: number) { this.inset = px; this.fit(); }
  fit() {
    this.touched = false;
    const small = this.w < 600;
    const z = small ? Math.max(this.w / 1080, this.h / 760) : Math.max(this.w / 1660, Math.min(this.h / 850, this.w / 1500));
    this.target = small ? { x: -60, y: 312, z } : { x: 60 - this.inset / 2 / z, y: 380, z };
  }
  pan(dx: number, dy: number) {
    this.touched = true;
    this.target.x -= dx / this.cam.z;
    this.target.y -= dy / this.cam.z;
    this.clampCam();
    this.cam.x = this.target.x;
    this.cam.y = this.target.y;
  }
  zoomAt(sx: number, sy: number, k: number) {
    this.touched = true;
    const z = Math.max(this.minZoom, Math.min(2.4, this.target.z * k));
    const wx = this.target.x + (sx - this.w / 2) / this.target.z;
    const wy = this.target.y + (sy - this.h / 2) / this.target.z;
    this.target = { x: wx - (sx - this.w / 2) / z, y: wy - (sy - this.h / 2) / z, z };
    this.clampCam();
  }
  zoomBy(k: number) { this.zoomAt(this.w / 2, this.h / 2, k); }
  focus(p: Pt) {
    this.touched = true;
    this.target = { x: ix(p.x, p.y), y: iy(p.x, p.y), z: Math.max(this.target.z, this.w < 600 ? 0.75 : 0.95) };
  }
  private get minZoom() { return Math.min(this.w / 1760, this.h / 900); }
  private clampCam() {
    this.target.x = Math.max(-720, Math.min(860, this.target.x));
    this.target.y = Math.max(-20, Math.min(780, this.target.y));
  }
  toWorld(sx: number, sy: number): Pt {
    const X = (sx - this.w / 2) / this.cam.z + this.cam.x;
    const Y = (sy - this.h / 2) / this.cam.z + this.cam.y;
    return { x: (X / TW + Y / TH) / 2, y: (Y / TH - X / TW) / 2 };
  }
  toScreen(x: number, y: number, z = 0): Pt {
    return { x: (ix(x, y) - this.cam.x) * this.cam.z + this.w / 2, y: (iy(x, y, z) - this.cam.y) * this.cam.z + this.h / 2 };
  }

  hit(sim: Simulation, sx: number, sy: number): Hit {
    const near = (x: number, y: number, z: number, r: number) => { const p = this.toScreen(x, y, z); return Math.hypot(p.x - sx, p.y - sy) < r; };
    for (const e of [...sim.events].reverse()) if (near(e.x, e.y, 0, 15) || Math.hypot(this.pin(e.x, e.y).x - sx, this.pin(e.x, e.y).y - sy) < 23) return { kind: 'event', id: e.id };
    const body = Math.max(13, 17 * this.cam.z);
    const pickNearest = <T extends Pt>(list: T[], z: number, r: number): T | null => {
      let best: T | null = null;
      let bd = r;
      for (const c of list) { const p = this.toScreen(c.x, c.y, z); const d = Math.hypot(p.x - sx, p.y - sy); if (d < bd) { bd = d; best = c; } }
      return best;
    };
    const crew = pickNearest(sim.crew, 22, body * 1.35) ?? pickNearest(sim.crew, 56, 13);
    if (crew) return { kind: 'crew', id: crew.id };
    const s = pickNearest(sim.strays, 10, Math.max(15, 20 * this.cam.z));
    if (s) return { kind: 'stray', index: sim.strays.indexOf(s) };
    const cust = pickNearest(sim.customers.filter((c) => c.state !== 'drive'), 20, body);
    if (cust) return { kind: 'customer', id: cust.id };
    return { kind: 'ground', ...this.toWorld(sx, sy) };
  }

  // ------------------------------------------------------------- frame

  draw(sim: Simulation, view: ViewState, dt: number) {
    const c = this.ctx;
    this.t += dt;
    const k = 1 - Math.exp(-dt * 9);
    this.cam.x += (this.target.x - this.cam.x) * k;
    this.cam.y += (this.target.y - this.cam.y) * k;
    this.cam.z += (this.target.z - this.cam.z) * k;

    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const bg = c.createLinearGradient(0, 0, 0, this.h);
    const sky = this.sky(sim.time);
    bg.addColorStop(0, sky[0]);
    bg.addColorStop(1, sky[1]);
    c.fillStyle = bg;
    c.fillRect(0, 0, this.w, this.h);

    const s = this.dpr * this.cam.z;
    const shx = sim.shake > 0 ? Math.sin(this.t * 60) * sim.shake * 5 : 0;
    c.setTransform(s, 0, 0, s, (this.w / 2 - this.cam.x * this.cam.z + shx) * this.dpr, (this.h / 2 - this.cam.y * this.cam.z) * this.dpr);
    this.ensureCache(s);
    if (this.cache) c.drawImage(this.cache, BOUNDS.x0, BOUNDS.y0, BOUNDS.x1 - BOUNDS.x0, BOUNDS.y1 - BOUNDS.y0);

    this.drawSpills(sim);
    if (view.dragging !== null) this.drawZones(view);
    this.drawSelection(sim, view);
    this.items.length = 0;
    this.addFixtures(sim);
    this.addVehicles(sim);
    this.addPeople(sim);
    this.items.sort((a, b) => a.d - b.d);
    for (const i of this.items) i.f();
    this.drawParticles(sim);
    this.drawDusk(sim.time);

    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.overlay(sim, view);
  }

  private sky(t: number): [string, string] {
    if (t < PHASES[0].end) return ['#cfeadf', '#f7e8bd'];
    if (t < PHASES[1].end) return ['#bfe6ea', '#dff0cf'];
    if (t < PHASES[2].end) return ['#f3c58c', '#f7dfae'];
    return ['#4d6590', '#a995a8'];
  }

  /** Drop cached static art so it is repainted with the fonts that are now loaded. */
  invalidateArt() {
    this.cache = null;
    this.cacheScale = 0;
    this.sprites.clear();
  }

  private ensureCache(scale: number) {
    const q = Math.min(2.5, Math.ceil(scale * 2) / 2);
    if (this.cache && this.cacheScale === q) return;
    const el = this.cache ?? document.createElement('canvas');
    el.width = (BOUNDS.x1 - BOUNDS.x0) * q;
    el.height = (BOUNDS.y1 - BOUNDS.y0) * q;
    const c = el.getContext('2d')!;
    c.setTransform(q, 0, 0, q, -BOUNDS.x0 * q, -BOUNDS.y0 * q);
    paintFloor(c);
    this.cache = el;
    this.cacheScale = q;
  }

  /**
   * Draws detailed art through a small offscreen canvas that is repainted only when `version` changes.
   * The box is in world pixels around the grid point (gx, gy).
   */
  private sprite(key: string, version: string, gx: number, gy: number, left: number, up: number, w: number, h: number, paint: (c: Ctx) => void) {
    const q = this.cacheScale;
    const v = `${version}@${q}`;
    let s = this.sprites.get(key);
    if (!s || s.version !== v) {
      const el = s?.el ?? document.createElement('canvas');
      el.width = Math.ceil(w * q);
      el.height = Math.ceil(h * q);
      const c = el.getContext('2d')!;
      c.setTransform(q, 0, 0, q, (left - ix(gx, gy)) * q, (up - iy(gx, gy)) * q);
      paint(c);
      s = { el, version: v };
      this.sprites.set(key, s);
    }
    this.ctx.drawImage(s.el, ix(gx, gy) - left, iy(gx, gy) - up, w, h);
  }

  private tile(d: Dept, p: Pt, fill: number, paint: (c: Ctx, fill: number) => void) {
    const level = Math.ceil(fill * 30) / 30;
    this.sprite(`${d}${p.x},${p.y}`, String(level), p.x, p.y, 38, 62, 76, 104, (c) => paint(c, level));
  }

  private cart(x: number, y: number, along: 'x' | 'y', goods: string[] = [], handle = '#d9412b') {
    if (goods.length) { paintCart(this.ctx, x, y, along, goods, handle); return; }
    // Paint at the origin once, then stamp it wherever a cart is needed.
    const c = this.ctx;
    c.save();
    c.translate(ix(x, y), iy(x, y));
    this.sprite(`cart${along}${handle}`, '', 0, 0, 26, 32, 52, 50, (k) => paintCart(k, 0, 0, along, [], handle));
    c.restore();
  }

  private add(d: number, f: () => void) { this.items.push({ d, f }); }

  private drawDusk(time: number) {
    const c = this.ctx;
    const start = PHASES[1].end + 10;
    if (time < start) return;
    const k = Math.min(1, (time - start) / (PHASES[2].end - start + 12));
    c.save();
    c.globalCompositeOperation = 'multiply';
    const g = Math.round(255 - 60 * k);
    c.globalAlpha = 0.85 * k;
    ground(c, `rgb(${g - 45},${g - 35},${Math.min(255, g + 22)})`, -1.4, 15.62, 29.8, 7.78);
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'lighter';
    const glow = (x: number, y: number, r: number, col: string) => {
      const X = ix(x, y); const Y = iy(x, y);
      c.save(); c.translate(X, Y); c.scale(1, 0.5);
      const grad = c.createRadialGradient(0, 0, 0, 0, 0, r);
      grad.addColorStop(0, col); grad.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = grad; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill(); c.restore();
    };
    for (const x of [-0.6, 8.6, 19.2]) glow(x, 20.2, 150, `rgba(255,190,90,${0.42 * k})`);
    for (const x of [-0.6, 8.6, 19.2]) {
      const X = ix(x, 20.2) + 15; const Y = iy(x, 20.2) - 88;
      const halo = c.createRadialGradient(X, Y, 0, X, Y, 26);
      halo.addColorStop(0, `rgba(255,220,140,${0.95 * k})`); halo.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = halo; c.beginPath(); c.arc(X, Y, 26, 0, 7); c.fill();
    }
    glow(5, 16, 90, `rgba(255,225,150,${0.36 * k})`);
    glow(11, 16, 90, `rgba(255,225,150,${0.36 * k})`);
    c.restore();
  }

  // ------------------------------------------------------------- floor-level layers

  private drawSpills(sim: Simulation) {
    const c = this.ctx;
    for (const s of sim.spills) {
      const col = { milk: ['#fdfdff', '#dfe9f5'], pickle: ['#b9cc5a', '#8fae3a'], sauce: ['#d6452c', '#a92f1b'], soda: ['#8a5532', '#6b3d20'] }[s.kind];
      const k = Math.max(0.12, 1 - s.clean);
      const X = ix(s.x, s.y); const Y = iy(s.x, s.y);
      c.save();
      c.globalAlpha = 0.45 + 0.5 * k;
      for (let pass = 0; pass < 2; pass++) for (let i = 0; i < 8; i++) {
        const a = hash(s.id, i) * 6.28; const r = hash(i, s.id, 2) * 20 * k;
        const rr = (8 + hash(i, s.id, 3) * 10) * k - pass * 1.8;
        if (rr > 0) dot(c, col[1 - pass], X + Math.cos(a) * r, Y + Math.sin(a) * r * 0.5 + (1 - pass) * 1.2, rr, rr * 0.5);
      }
      dot(c, 'rgba(255,255,255,.75)', X - 7 * k, Y - 3 * k, 5 * k, 1.8 * k);
      if (s.kind === 'pickle') for (let i = 0; i < 4; i++) dot(c, '#5d7f1f', X + (hash(i, 9) - 0.5) * 30 * k, Y + (hash(i, 8) - 0.5) * 14 * k, 4, 1.9);
      c.restore();
    }
  }

  private drawZones(view: ViewState) {
    const c = this.ctx;
    const hot = view.dragPoint ? zoneAt(view.dragPoint) : null;
    for (const z of ZONES) {
      const col = z.role === 'break' ? '#8a5230' : ROLE_BY_ID[z.role].color;
      c.save();
      c.globalAlpha = z === hot ? 0.62 : 0.24;
      ground(c, col, z.x + 0.05, z.y + 0.05, z.w - 0.1, z.h - 0.1, 1);
      c.globalAlpha = 1;
      c.strokeStyle = z === hot ? '#fff' : col;
      c.lineWidth = z === hot ? 4 : 2;
      c.setLineDash([9, 6]);
      c.lineDashOffset = -this.t * 22;
      c.beginPath();
      c.moveTo(ix(z.x, z.y), iy(z.x, z.y)); c.lineTo(ix(z.x + z.w, z.y), iy(z.x + z.w, z.y)); c.lineTo(ix(z.x + z.w, z.y + z.h), iy(z.x + z.w, z.y + z.h)); c.lineTo(ix(z.x, z.y + z.h), iy(z.x, z.y + z.h)); c.closePath();
      c.stroke();
      c.restore();
    }
  }

  private drawSelection(sim: Simulation, view: ViewState) {
    const m = sim.crew.find((x) => x.id === view.selected);
    if (!m) return;
    const c = this.ctx;
    const X = ix(m.x, m.y); const Y = iy(m.x, m.y);
    const r = 17 + Math.sin(this.t * 5) * 2;
    if (m.path.length) {
      c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 2.6; c.setLineDash([5, 6]); c.lineDashOffset = -this.t * 30;
      c.beginPath(); c.moveTo(X, Y); m.path.forEach((p) => c.lineTo(ix(p.x, p.y), iy(p.x, p.y))); c.stroke(); c.setLineDash([]);
      const e = m.path[m.path.length - 1];
      dot(c, ROLE_BY_ID[m.role].color, ix(e.x, e.y), iy(e.x, e.y), 6, 3);
    }
    c.fillStyle = 'rgba(255,255,255,.35)';
    c.strokeStyle = '#fff';
    c.lineWidth = 3;
    c.beginPath(); c.ellipse(X, Y, r, r * 0.5, 0, 0, 7); c.fill(); c.stroke();
  }

  private drawParticles(sim: Simulation) {
    const c = this.ctx;
    for (const p of sim.particles) {
      c.globalAlpha = Math.min(1, (p.life / p.max) * 1.6);
      c.fillStyle = p.color;
      const X = ix(p.x, p.y); const Y = iy(p.x, p.y, p.z);
      c.fillRect(X - p.size / 2, Y - p.size / 2, p.size, p.size);
    }
    c.globalAlpha = 1;
  }

  // ------------------------------------------------------------- depth-sorted scene

  private addFixtures(sim: Simulation) {
    const c = this.ctx;
    const t = this.t;
    const fill = (d: Dept) => sim.stock[d] / DEPTS[d].max;
    const mid = (p: Pt) => p.x + p.y + 1;
    for (const p of FIXTURES.produce) this.add(mid(p), () => this.tile('produce', p, fill('produce'), (k, f) => drawProduce(k, p.x, p.y, f)));
    for (const p of FIXTURES.dry) this.add(mid(p), () => this.tile('dry', p, fill('dry'), (k, f) => drawDry(k, p.x, p.y, f, p.y === 7)));
    for (const p of FIXTURES.dairy) this.add(mid(p) - 0.2, () => this.tile('dairy', p, fill('dairy'), (k, f) => drawDairy(k, p.x, f)));
    for (const p of FIXTURES.bakery) this.add(mid(p) - 0.2, () => drawBakery(c, p.x, fill('bakery'), t));
    for (const p of FIXTURES.frozen) this.add(mid(p), () => { this.tile('frozen', p, fill('frozen'), (k, f) => drawFrozen(k, p.x, p.y, f)); drawMist(c, p.x, p.y, t); });

    // Floral stand, house plant and ice machine along the back wall
    for (const i of [7, 8]) this.add(i + 0.8, () => {
      box(c, '#6d8f6a', i + 0.05, 0.05, 0.9, 0.75, 11);
      for (let k = 0; k < 6; k++) {
        const x = i + 0.2 + (k % 3) * 0.28; const y = 0.2 + Math.floor(k / 3) * 0.36;
        const X = ix(x, y); const Y = iy(x, y, 22 + hash(k, i) * 7 + Math.sin(t * 1.5 + k) * 0.6);
        c.strokeStyle = '#3f7f3c'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(X, iy(x, y, 11)); c.lineTo(X, Y); c.stroke();
        const f = ['#ff8fa8', '#ffd23d', '#ffffff', '#c58be0', '#ff7a59'][(k + i) % 5];
        for (let a = 0; a < 5; a++) dot(c, f, X + Math.cos(a * 1.26) * 2.6, Y + Math.sin(a * 1.26) * 2.2, 2.2);
        dot(c, '#f2b01e', X, Y, 1.5);
      }
    });
    this.add(1, () => {
      box(c, '#c2703f', 0.25, 0.25, 0.45, 0.45, 13);
      for (let k = 0; k < 7; k++) dot(c, k % 2 ? '#4c9f3b' : '#6fb63d', ix(0.47, 0.47) + Math.cos(k) * 9, iy(0.47, 0.47, 28) + Math.sin(k * 1.7) * 9, 7, 4.5);
    });
    this.add(19.8, () => {
      box(c, '#dfeaf0', 19.1, 0.05, 0.85, 0.75, 38);
      faceY(c, '#2f86c9', 19.1, 19.95, 0.803, 20, 34);
      planeText(c, '얼음', 19.52, 0.81, 27, 'y', `800 11px ${FONT}`, '#fff');
    });

    // Registers
    for (const l of sim.lanes) {
      const front = sim.customers.find((x) => x.id === l.queue[0]);
      const second = sim.customers.find((x) => x.id === l.queue[1]);
      const goods = (cs: typeof front, from: number) => (cs ? cs.basket.slice(from).map((b, i) => PRODUCT_COLORS[b.dept][(cs.id + i * 3) % PRODUCT_COLORS[b.dept].length]) : []);
      const active = !!front && l.cashier !== null && l.checkId === null && front.scanned > 0;
      const near = front && Math.hypot(front.x - l.lx - 1.5, front.y - 12.15) < 0.5;
      const left = near ? goods(front, Math.floor(front.scanned)) : [];
      const done = near ? goods(front, 0).slice(0, Math.floor(front.scanned)) : [];
      const belts = [second && second.y > 10.6 ? goods(second, 0).slice(0, 5) : left.slice(4, 9), left.slice(0, 4), done.slice(-4)];
      for (let s = 0; s < 3; s++) this.add(l.lx + 0.75 + 10.5 + s, () => drawCounter(c, l.lx, s, belts[s], t, active, l.flash));
      this.add(l.lx + 10.85, () => drawLaneLight(c, l.lx, l.id + 1, l.checkId !== null ? 'check' : l.cashier !== null ? 'open' : 'closed', t));
    }
    if (sim.kiosks.length < 4) this.add(sim.kiosks.length ? 25.2 : 27, () => {
      if (!sim.kiosks.length) { drawComingSoon(c); planeText(c, '셀프 계산대', 15.5, 11.3, 0, 'floor', `800 12px ${FONT}`, 'rgba(120,80,50,.55)'); planeText(c, '오픈 예정', 15.5, 11.8, 0, 'floor', `800 9px ${FONT}`, 'rgba(120,80,50,.5)'); }
    });
    for (const k of sim.kiosks) this.add(k.x + k.y, () => drawKiosk(c, k.x, k.y, k.customer !== null, t, k.x < 15.5));

    // Cold staging
    const staged = sim.orders.filter((o) => o.state === 'staged').length;
    STAGING_TILES.forEach((p, i) => this.add(mid(p), () => drawRack(c, p.y, Math.max(0, Math.min(6, Math.ceil((staged * 2 - i) / 2))), sim.upgrades.staging, t)));

    // Service desk and go-back bins
    for (let i = 0; i < 3; i++) this.add(i + 11.9, () => {
      box(c, '#2c7a56', i, 11.1, 1, 0.62, 19, 0, 0.55);
      faceY(c, '#f0b429', i, i + 1, 11.722, 14, 16);
      if (i === 1) { dot(c, '#f2c230', ix(1.5, 11.4), iy(1.5, 11.4, 21), 4, 3); dot(c, '#fff3b0', ix(1.5, 11.4) - 1, iy(1.5, 11.4, 22), 1.2); }
      if (i === 0) box(c, '#3c4046', 0.35, 11.25, 0.12, 0.35, 12, 19);
    });
    BIN_TILES.forEach((p, i) => this.add(mid(p), () => drawBin(c, i, sim.goBacks.filter((_, k) => k % 3 === i), sim.goBacks.length > GOBACK_OVERFLOW)));
    if (sim.goBacks.length > GOBACK_OVERFLOW) sim.goBacks.slice(GOBACK_OVERFLOW).forEach((d, k) => {
      const x = 0.4 + hash(k, 4) * 3; const y = 13.05 + hash(k, 5) * 0.5;
      this.add(x + y, () => box(c, PRODUCT_COLORS[d][k % PRODUCT_COLORS[d].length], x, y, 0.19, 0.22, 7));
    });

    // Cart bay
    for (let k = 0; k < sim.bay; k++) {
      const r = k % 2; const n = Math.floor(k / 2);
      const x = 0.42 + n * 0.27; const y = 14.12 + r * 0.55;
      this.add(x + y, () => this.cart(x, y, 'x'));
    }
    this.add(18.9, () => { faceY(c, 'rgba(226,73,47,.9)', 0.1, 3.9, 15.0, 8, 10); });

    // Low front wall, glass doors
    for (let x = 0; x < 20; x++) {
      if ([4, 5, 10, 11].includes(x)) continue;
      this.add(x + 16.05, () => {
        box(c, '#e9d3a4', x, 15.3, 1, 0.24, 11);
        faceY(c, '#2c7a56', x, x + 1, 15.545, 0, 4);
        faceY(c, 'rgba(190,226,236,.26)', x, x + 1, 15.42, 11, 24);
        c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 1.4;
        c.beginPath(); c.moveTo(ix(x, 15.42), iy(x, 15.42, 24)); c.lineTo(ix(x + 1, 15.42), iy(x + 1, 15.42, 24)); c.stroke();
      });
    }
    for (const [x, label, col] of [[4, '입구', '#2c7a56'], [10, '출구', '#c2412b']] as const) {
      const near = [...sim.customers, ...sim.crew].some((p) => Math.abs(p.x - x - 1) < 1.3 && Math.abs(p.y - 15.4) < 1.3);
      const slide = near ? 0.72 : 0.06;
      this.add(x + 15.6, () => box(c, '#dfe5e6', x - 0.06, 15.3, 0.12, 0.24, 52));
      this.add(x + 16.6, () => {
        faceY(c, 'rgba(180,222,234,.4)', x + 0.06, x + 1 - slide, 15.42, 0, 42);
        faceY(c, 'rgba(180,222,234,.4)', x + 1 + slide, x + 1.94, 15.42, 0, 42);
      });
      this.add(x + 17.8, () => {
        box(c, '#dfe5e6', x + 1.94, 15.3, 0.12, 0.24, 52);
        box(c, col, x - 0.1, 15.25, 2.2, 0.34, 15, 44);
        planeText(c, label, x + 1, 15.6, 51.5, 'y', `800 12px ${FONT}`, '#fff');
      });
    }
    // Backroom partition and outer walls
    for (let y = 0; y < 15; y++) {
      if (y === 4 || y === 5) continue;
      this.add(20.2 + y + 0.6, () => box(c, y < 9 ? '#d3cdbd' : '#e9d3a4', 20, y, 0.24, 1, 13));
    }
    this.add(25.9, () => box(c, '#dfe5e6', 20, 5.95, 0.24, 0.1, 40));
    this.add(24.1, () => { box(c, '#dfe5e6', 20, 3.95, 0.24, 0.1, 40); });
    for (let y = 0; y < 9; y++) if (y !== 1 && y !== 2) this.add(24.2 + y + 0.6, () => box(c, '#c9c5ba', 24.1, y, 0.2, 1, 10));
    for (let x = 20; x < 24; x++) this.add(x + 9.9, () => box(c, '#c9c5ba', x + 0.1, 9.1, 1, 0.2, 10));
    for (let i = 0; i < 3; i++) this.add(21.4 + i, () => {
      const x = 20.6 + i * 1.12;
      for (let l = 0; l < 2; l++) { box(c, '#7d8b96', x, 0.08, 1.04, 0.6, 2, 2 + l * 18); for (let b = 0; b < 3; b++) box(c, ['#d8b07a', '#c99a5e', '#8fb8cf', '#e0bd8c'][(b + l + i) % 4], x + 0.06 + b * 0.32, 0.14, 0.28, 0.45, 10 + ((b + i) % 2) * 3, 4 + l * 18); }
    });
    // Break nook
    this.add(30.2, () => {
      box(c, '#e2492f', 22.06, 8.1, 0.8, 0.75, 42);
      faceY(c, '#ffd9cf', 22.14, 22.6, 8.852, 14, 36);
      for (let k = 0; k < 6; k++) faceY(c, ['#f2b01e', '#2f86c9', '#4c9f3b'][k % 3], 22.18 + (k % 3) * 0.14, 22.28 + (k % 3) * 0.14, 8.854, 17 + Math.floor(k / 3) * 9, 23 + Math.floor(k / 3) * 9);
    });
    this.add(29.900, () => { box(c, '#4f7f9c', 21.08, 8.1, 0.95, 0.75, 9); box(c, '#5f93b2', 21.08, 8.62, 0.95, 0.24, 17); });
    this.add(29.6, () => {
      shadow(c, 22.5, 7.5, 15);
      box(c, '#8a5a34', 22.44, 7.44, 0.12, 0.12, 13);
      box(c, '#f4e6c8', 22.1, 7.1, 0.8, 0.8, 2, 13);
      for (const [a, b] of [[22.35, 7.35], [22.65, 7.6]]) { box(c, '#fff', a, b, 0.11, 0.11, 4, 15); const f = (t * 0.5 + a) % 1; dot(c, `rgba(255,255,255,${0.5 * (1 - f)})`, ix(a, b), iy(a, b, 22 + f * 12), 2 + f * 2); }
    });

    // Lot furniture
    CORRALS.forEach((k, i) => {
      const rail = (x: number, d: number) => this.add(d, () => {
        for (const z of [8, 17]) faceX(c, '#d5dde1', x, 19.9, 22.8, z, z + 2);
        for (const y of [19.9, 21.3, 22.74]) box(c, '#aeb8be', x - 0.04, y, 0.08, 0.08, 19);
      });
      rail(k.x - 0.5, k.x + 19.4);
      rail(k.x + 0.5, k.x + 23.6);
      for (let n = 0; n < sim.corrals[i]; n++) { const y = 22.45 - n * 0.2; this.add(k.x + y, () => this.cart(k.x + (n % 2) * 0.05, y, 'y')); }
      this.add(k.x + 23.5, () => {
        const full = sim.corrals[i] >= CORRAL_CAP - 1;
        box(c, '#aeb8be', k.x + 0.5, 22.8, 0.08, 0.08, 48);
        faceY(c, full ? '#e2492f' : '#2c7a56', k.x - 0.05, k.x + 1.1, 22.9, 36, 52);
        planeText(c, full ? '가득' : '카트', k.x + 0.53, 22.91, 44, 'y', `800 9px ${FONT}`, '#fff');
      });
    });
    for (const x of [-0.6, 8.6, 19.2]) this.add(x + 20.2, () => {
      const X = ix(x, 20.2); const Y = iy(x, 20.2);
      box(c, '#d9d2c0', x - 0.14, 20.06, 0.28, 0.28, 7);
      c.strokeStyle = '#59626a'; c.lineWidth = 3.4; c.beginPath(); c.moveTo(X, Y - 6); c.lineTo(X, Y - 84); c.lineTo(X + 14, Y - 90); c.stroke();
      const lit = sim.time > PHASES[1].end + 14;
      dot(c, lit ? '#fff0b8' : '#e8ecee', X + 15, Y - 88, 7, 3.6);
    });
    for (const s of sim.strays) this.add(s.x + s.y, () => {
      this.cart(s.x, s.y, s.a ? 'x' : 'y', [], '#ef7a1a');
    });
    for (const p of sim.pallets) this.add(p.x + p.y + 0.8, () => drawPallet(c, p.x, p.y));
  }

  private addVehicles(sim: Simulation) {
    const c = this.ctx;
    const ease = (v: number) => 1 - (1 - v) ** 3;
    const dusk = sim.time > PHASES[1].end + 14;
    for (const car of sim.cars) {
      const sx = PARKING_X[car.slot];
      let x = sx; let y = 21.4; let along: 'x' | 'y' = 'y'; let a = 1;
      if (car.phase === 'in') {
        if (car.t < 0.65) { const k = ease(car.t / 0.65); x = -3 + (sx + 3) * k; y = 18.35; along = 'x'; a = Math.min(1, car.t * 9); }
        else y = 18.7 + 2.7 * ease((car.t - 0.65) / 0.35);
      } else if (car.phase === 'out') {
        if (car.t < 0.35) y = 21.4 - 2.7 * (car.t / 0.35);
        else { const k = ((car.t - 0.35) / 0.65) ** 2; x = sx + (27 - sx) * k; y = 18.35; along = 'x'; a = Math.min(1, (1 - car.t) * 7); }
      }
      this.add(x + y + 0.2, () => {
        if (car.phase === 'parked') this.sprite(`car${car.slot}`, `${car.color}${dusk}`, x, y, 72, 66, 144, 112, (k) => drawCar(k, x, y, 'y', car.color, 1, dusk));
        else drawCar(c, x, y, along, car.color, a, dusk);
      });
    }
    const k = sim.curb;
    if (k) {
      const f = k.phase === 'wait' ? 1 : ease(Math.min(1, k.t / 1.8));
      const x = k.phase === 'out' ? 18.7 + 8 * f * f : 8 + 10.7 * (k.phase === 'in' ? f : 1);
      const a = k.phase === 'out' ? 1 - f : k.phase === 'in' ? Math.min(1, k.t * 3) : 1;
      this.add(x + 17.4, () => {
        drawCar(c, x, 17.2, 'x', k.color, a, dusk);
        if (k.phase === 'wait') { box(c, k.color, x - 1.25, 16.65, 0.1, 1.1, 9, 18); }
      });
    }
    if (sim.truck) {
      const tr = sim.truck;
      const f = Math.min(1, tr.t / 2.2);
      const x = tr.phase === 'docked' ? 24.3 : tr.phase === 'in' ? 24.3 + 5 * (1 - ease(f)) : 24.3 + 5 * f * f;
      c.globalAlpha = 1;
      this.add(28.5, () => { c.save(); c.globalAlpha = tr.phase === 'docked' ? 1 : tr.phase === 'in' ? Math.min(1, f * 3) : 1 - f; drawTruck(c, x); c.restore(); });
    }
  }

  private addPeople(sim: Simulation) {
    const c = this.ctx;
    const t = this.t;
    const cartWith = (x: number, y: number, hx: number, hy: number, off: number, goods: string[], handle?: string) => {
      const n = Math.hypot(hx, hy) || 1;
      const X = x + (hx / n) * off; const Y = y + (hy / n) * off;
      this.add(X + Y, () => this.cart(X, Y, Math.abs(hx) > Math.abs(hy) ? 'x' : 'y', goods, handle));
    };
    for (const p of sim.customers) {
      if (p.state === 'drive' || p.state === 'gone') continue;
      const atBelt = p.lane >= 0 && p.lane < 4 && p.state === 'queue' && sim.lanes[p.lane].queue[0] === p.id && p.y > 11.8;
      this.add(p.x + p.y, () => drawPerson(c, p.x, p.y, p.look, {
        hx: p.hx, hy: p.hy, walk: p.walk, moving: p.moving, time: t, slip: p.slip, mad: p.mood < 40 || p.angry,
        arms: p.state === 'pick' || p.state === 'kiosk' ? 'work' : p.hasCart ? 'push' : 'down',
      }));
      if (p.hasCart) cartWith(p.x, p.y, p.hx, p.hy, 0.46, atBelt || p.state === 'kiosk' ? [] : p.basket.map((b, i) => PRODUCT_COLORS[b.dept][(p.id + i * 3) % PRODUCT_COLORS[b.dept].length]));
    }
    for (const m of sim.crew) {
      const role = ROLE_BY_ID[m.role];
      const j = m.job;
      const train = j?.k === 'carts' ? j.count : 0;
      const mop = j?.k === 'spill';
      const carry = (j?.k === 'restock' && j.stage === 'stock') || (j?.k === 'pallet' && j.stage === 'stock') ? '#cfa268' : null;
      if (m.moving && (sim.buzz > 0 || train)) for (let i = 1; i < 4; i++) this.add(m.x + m.y - 0.3, () => dot(c, `rgba(255,255,255,${0.24 - i * 0.06})`, ix(m.x - m.hx * i * 0.3, m.y - m.hy * i * 0.3), iy(m.x - m.hx * i * 0.3, m.y - m.hy * i * 0.3, 8), 8 - i, 5 - i));
      this.add(m.x + m.y, () => drawPerson(c, m.x, m.y, { ...m.look, shirt: '#f4efe2' }, {
        hx: m.hx, hy: m.hy, walk: m.walk, moving: m.moving, time: t, apron: role.color, vest: m.role === 'carts', cap: role.color, tired: m.stamina < 22,
        arms: train ? 'push' : carry ? 'carry' : m.working && j?.k !== 'break' ? 'work' : 'down', carry, mop: mop && !m.moving, scanner: m.role === 'shopper' && !!j && j.k === 'order',
      }));
      if (j?.k === 'order') {
        const o = sim.orders.find((x) => x.id === j.id);
        if (o) cartWith(m.x, m.y, m.hx, m.hy, 0.46, o.items.slice(0, o.picked).map((d) => PRODUCT_COLORS[d][0]), '#2f86c9');
      } else if (j?.k === 'gobacks' && j.items.length) cartWith(m.x, m.y, m.hx, m.hy, 0.46, j.items.map((d) => PRODUCT_COLORS[d][1]), '#f2b01e');
      for (let i = 0; i < train; i++) cartWith(m.x, m.y, m.hx, m.hy, 0.48 + i * 0.23, [], sim.upgrades.motor && i === 0 ? '#ffd23d' : undefined);
      if (train && sim.upgrades.motor) { const X = m.x + m.hx * 0.2; const Y = m.y + m.hy * 0.2; this.add(X + Y + 0.05, () => { box(c, '#ffc21f', X - 0.16, Y - 0.16, 0.32, 0.32, 12, 2); dot(c, Math.sin(t * 12) > 0 ? '#ff7a1a' : '#ffd9a0', ix(X, Y), iy(X, Y, 18), 3); }); }
    }
    const d = sim.inspector;
    if (d) this.add(d.x + d.y, () => drawPerson(c, d.x, d.y, DM_LOOK, { hx: d.hx, hy: d.hy, walk: d.walk, moving: d.moving, time: t, suit: true, arms: 'carry', clipboard: true }));
  }

  // ------------------------------------------------------------- screen-space overlay

  private pin(x: number, y: number): Pt {
    const p = this.toScreen(x, y, 30);
    return { x: Math.max(20, Math.min(this.w - 20, p.x)), y: Math.max(66, Math.min(this.h - 24, p.y - 26 + Math.sin(this.t * 4 + x) * 3)) };
  }

  private icon(name: IconName, x: number, y: number, size: number, color: string, width = 2.4) {
    const c = this.ctx;
    c.save();
    c.translate(x - size / 2, y - size / 2);
    c.scale(size / 24, size / 24);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.stroke(iconPath(name));
    c.restore();
  }

  private sign(x: number, y: number, z: number, text: string, color: string, bar: number | null, warn = false) {
    const c = this.ctx;
    const p = this.toScreen(x, y, z);
    const small = this.cam.z < 0.6;
    const fs = small ? 9.5 : 11.5;
    c.font = `800 ${fs}px ${FONT}`;
    const w = Math.max(c.measureText(text).width + (small ? 10 : 16), bar !== null ? 44 : 0);
    const h = (small ? 14 : 18) + (bar !== null ? 6 : 0);
    const X = Math.round(p.x - w / 2); const Y = Math.round(p.y - h / 2);
    c.fillStyle = 'rgba(40,28,18,.24)'; roundRect(c, X + 1, Y + 2.5, w, h, 5); c.fill();
    c.fillStyle = warn && Math.sin(this.t * 7) > 0 ? '#e2492f' : color; roundRect(c, X, Y, w, h, 5); c.fill();
    c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(text, p.x, Y + (small ? 7.5 : 9.5));
    if (bar !== null) {
      const by = Y + h - 7.5;
      c.fillStyle = 'rgba(0,0,0,.32)'; roundRect(c, X + 5, by, w - 10, 4, 2); c.fill();
      c.fillStyle = bar < 0.25 ? '#ff8064' : bar < 0.5 ? '#ffd23d' : '#c6f59a';
      if (bar > 0.02) { roundRect(c, X + 5, by, (w - 10) * Math.min(1, bar), 4, 2); c.fill(); }
    }
  }

  private bubble(x: number, y: number, z: number, b: Bubble) {
    const c = this.ctx;
    const p = this.toScreen(x, y, z);
    const fs = this.cam.z < 0.6 ? 9.5 : 11;
    c.font = `600 ${fs}px ${FONT}`;
    const w = c.measureText(b.text).width + 14;
    const h = fs + 9;
    const a = Math.min(1, b.t * 4);
    c.save();
    c.globalAlpha = a;
    const bg = b.tone === 'mad' ? '#ffe0d6' : '#ffffff';
    c.fillStyle = bg;
    c.strokeStyle = b.tone === 'mad' ? '#e2492f' : 'rgba(60,45,30,.35)';
    c.lineWidth = 1;
    const X = Math.max(3, Math.min(this.w - w - 3, p.x - w / 2)); const Y = p.y - h - 6;
    roundRect(c, X, Y, w, h, 8); c.fill(); c.stroke();
    if (b.tone === 'think') { dot(c, bg, p.x, Y + h + 2.5, 2.8); dot(c, bg, p.x - 2, Y + h + 7, 1.6); }
    else poly(c, bg, p.x - 4, Y + h - 0.8, p.x + 4, Y + h - 0.8, p.x - 1, Y + h + 6);
    c.fillStyle = b.tone === 'mad' ? '#8e2413' : '#33281e';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(b.text, X + w / 2, Y + h / 2 + 0.5);
    c.restore();
  }

  private crewBadge(m: Crew, sim: Simulation, selected: boolean) {
    const c = this.ctx;
    const role = ROLE_BY_ID[m.role];
    const p = this.toScreen(m.x, m.y, 60);
    const r = this.cam.z < 0.6 ? 8 : 10.5;
    const y = p.y - 2;
    dot(c, 'rgba(40,28,18,.25)', p.x, y + 2, r + 3);
    dot(c, '#fffaf0', p.x, y, r + 2.6);
    c.lineWidth = 2.6;
    c.strokeStyle = m.stamina > 50 ? '#3aa655' : m.stamina > 22 ? '#f2b01e' : '#e2492f';
    c.beginPath(); c.arc(p.x, y, r + 1.3, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * m.stamina) / 100); c.stroke();
    const onBreak = m.job?.k === 'break';
    dot(c, onBreak ? '#8a5230' : role.color, p.x, y, r - 0.6);
    this.icon(onBreak ? 'coffee' : m.job?.k === 'spill' ? 'spill' : m.role, p.x, y, r * 1.35, '#fff', 2.6);
    if (sim.buzz > 0) this.icon('coffee', p.x + r + 8, y - 5 + Math.sin(this.t * 9 + m.id) * 2, 11, '#6b3d1c', 3);
    if (selected) {
      const first = m.name.split(' ')[0];
      c.font = `800 11.5px ${FONT}`;
      const w = c.measureText(first).width + 14;
      c.fillStyle = '#2b2119'; roundRect(c, p.x - w / 2, y - r - 22, w, 17, 5); c.fill();
      c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(first, p.x, y - r - 13);
    }
  }

  private overlay(sim: Simulation, view: ViewState) {
    const c = this.ctx;
    const ratio = (d: Dept) => sim.stock[d] / DEPTS[d].max;
    const at: Record<Dept, [number, number, number]> = { produce: [1.6, 4.3, 44], bakery: [3.6, 0.5, 30], dairy: [14, 0.8, 30], dry: [9.5, 4.2, 66], frozen: [17, 4, 42] };
    for (const d of DEPT_IDS) this.sign(at[d][0], at[d][1], at[d][2], DEPTS[d].name, DEPTS[d].color, ratio(d), ratio(d) < 0.22);
    this.sign(18.3, 14.4, 4, '콜드 스테이징', '#2f6d9c', null);
    this.sign(1.4, 11.2, 48, `되돌림 ${sim.goBacks.length}`, '#a87508', null, sim.goBacks.length > GOBACK_OVERFLOW);
    this.sign(1.7, 14.4, 36, `카트 ${sim.bay}/${CART_FLEET}`, '#5b6670', null, sim.bay < 4);
    this.sign(22.3, 0.6, 58, '하역장', '#6b665a', null);
    if (sim.kiosks.length) this.sign(15.5, 9.9, 62, '간편 계산', '#2f9a5d', null);

    // Online tickets with SLA rings, stacked over the racks
    const open = sim.orders.filter((o) => o.state === 'open').slice(0, 8);
    const base = this.toScreen(19.4, 11.6, 100);
    const r = this.cam.z < 0.6 ? 9 : 12;
    open.forEach((o, i) => {
      const x = base.x + (i % 4) * (r * 2 + 6) - (Math.min(3, open.length - 1) * (r * 2 + 6)) / 2 + 26 * this.cam.z;
      const y = base.y - Math.floor(i / 4) * (r * 2 + 6);
      const f = Math.max(0, o.timeLeft / o.total);
      const col = f > 0.5 ? '#3aa655' : f > 0.22 ? '#f2a81e' : '#e2492f';
      const pulse = f < 0.22 ? 1 + Math.sin(this.t * 10) * 0.08 : 1;
      dot(c, 'rgba(40,28,18,.25)', x, y + 2, r * pulse + 1);
      dot(c, '#fff', x, y, r * pulse);
      c.strokeStyle = col; c.lineWidth = 3;
      c.beginPath(); c.arc(x, y, r * pulse - 1.6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * f); c.stroke();
      c.fillStyle = o.late ? '#e2492f' : '#33281e'; c.font = `800 ${r * 0.82}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(o.late ? '!' : String(Math.ceil(o.timeLeft)), x, y + 0.5);
    });

    for (const m of sim.crew) this.crewBadge(m, sim, m.id === view.selected);

    // Price-check bubble right on the register
    for (const e of sim.events) {
      const p = this.pin(e.x, e.y);
      const col = EVENT_COLOR[e.type];
      const g = this.toScreen(e.x, e.y);
      const ring = (this.t * 1.1 + e.id * 0.3) % 1;
      if (!e.acted) {
        c.strokeStyle = col; c.globalAlpha = 1 - ring; c.lineWidth = 3;
        c.beginPath(); c.ellipse(g.x, g.y, (12 + ring * 34) * Math.max(0.6, this.cam.z), (6 + ring * 17) * Math.max(0.6, this.cam.z), 0, 0, 7); c.stroke();
        c.globalAlpha = 1;
      }
      const R = 16;
      c.globalAlpha = e.acted ? 0.72 : 1;
      dot(c, 'rgba(40,28,18,.3)', p.x, p.y + 3, R + 2);
      poly(c, col, p.x - 7, p.y + R - 4, p.x + 7, p.y + R - 4, p.x, p.y + R + 8);
      dot(c, '#fff', p.x, p.y, R + 1.5);
      dot(c, col, p.x, p.y, R - 1);
      this.icon(EVENT_ICON[e.type], p.x, p.y, 19, '#fff', 2.5);
      if (Number.isFinite(e.ttl)) {
        c.strokeStyle = shade(col, -0.35); c.lineWidth = 2.6;
        c.beginPath(); c.arc(p.x, p.y, R + 0.4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, 1 - e.age / e.ttl)); c.stroke();
      }
      c.globalAlpha = 1;
    }

    // Bubbles: crew and angry people first, so a crowd never hides what matters
    const talkers = [...sim.crew.map((m) => ({ w: m, z: 74, pri: 2 })), ...(sim.inspector ? [{ w: sim.inspector, z: 46, pri: 4 }] : []), ...sim.customers.map((m) => ({ w: m, z: 44, pri: m.bubble?.tone === 'mad' ? 3 : m.greeted ? 1.5 : 1 }))]
      .filter((q) => q.w.bubble).sort((a, b) => b.pri - a.pri).slice(0, this.w < 600 ? 4 : 9);
    for (const q of talkers.reverse()) this.bubble(q.w.x, q.w.y, q.z, q.w.bubble!);

    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    for (const p of sim.popups) {
      const q = this.toScreen(p.x, p.y, 40 + p.t * 30);
      const inn = Math.min(1, p.t * 7);
      const size = (p.big ? 15.5 : 13) * (0.6 + 0.4 * inn + Math.sin(inn * Math.PI) * 0.25) * (this.w < 600 ? 0.85 : 1);
      c.globalAlpha = Math.min(1, (1.7 - p.t) * 2.2);
      c.font = `800 ${size}px ${FONT}`;
      c.strokeStyle = '#2b2119'; c.lineWidth = 4;
      c.strokeText(p.text, q.x, q.y);
      c.fillStyle = p.color;
      c.fillText(p.text, q.x, q.y);
    }
    c.globalAlpha = 1;

    if (view.dragging !== null && view.dragPoint) {
      const z = zoneAt(view.dragPoint);
      if (z) {
        const p = this.toScreen(z.x + z.w / 2, z.y + z.h / 2, 20);
        const label = z.role === 'break' ? '휴식 보내기' : `${z.name}: ${z.id.startsWith('lane') ? '계산대 직원' : ROLE_BY_ID[z.role].short}`;
        c.font = `800 13px ${FONT}`;
        const w = c.measureText(label).width + 22;
        c.fillStyle = '#2b2119'; roundRect(c, p.x - w / 2, p.y - 13, w, 26, 8); c.fill();
        c.fillStyle = '#fff'; c.fillText(label, p.x, p.y + 0.5);
      }
    }
  }
}
