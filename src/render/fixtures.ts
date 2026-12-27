import type { Dept } from '../types';
import { type Ctx, FONT, box, dot, faceX, faceY, ground, hash, ix, iy, planeText, shade, shadow } from './iso';

export const PRODUCT_COLORS: Record<Dept, string[]> = {
  produce: ['#d93a2b', '#f28c28', '#6fb63d', '#f2cf3a', '#8a4f9e', '#4c9f3b', '#e4583c', '#b7d155'],
  bakery: ['#d99a4e', '#c17a34', '#e8b96e', '#f2a7b8', '#8a5230'],
  dairy: ['#ffffff', '#f6fbff', '#ffe9a8', '#dcefff', '#ffd1dc'],
  frozen: ['#e2583e', '#3a86c8', '#f2b01e', '#7d5bb5', '#45a870'],
  dry: ['#e2492f', '#f2b01e', '#2f86c9', '#2f9a5d', '#ef7a1a', '#8a4f9e', '#f6e7c8', '#d6417a'],
};
const col = (d: Dept, a: number, b: number, k: number) => { const p = PRODUCT_COLORS[d]; return p[Math.floor(hash(a, b, k) * p.length)]; };

export function drawProduce(c: Ctx, i: number, j: number, fill: number) {
  box(c, '#b07a45', i + 0.05, j + 0.04, 0.9, 0.92, 13);
  for (const z of [4, 8]) { faceY(c, 'rgba(70,38,12,.3)', i + 0.05, i + 0.95, j + 0.96, z, z + 1); faceX(c, 'rgba(70,38,12,.3)', i + 0.95, j + 0.04, j + 0.96, z, z + 1); }
  ground(c, '#5d3f22', i + 0.11, j + 0.1, 0.78, 0.8, 13);
  const kind = PRODUCT_COLORS.produce[(i * 3 + j) % 8];
  const leafy = (i * 3 + j) % 8 === 2 || (i * 3 + j) % 8 === 5;
  for (let a = 0; a < 4; a++) {
    for (let b = 0; b < 4; b++) {
      if (hash(i * 5 + a, j * 7 + b) > fill) continue;
      const x = i + 0.2 + a * 0.2;
      const y = j + 0.2 + b * 0.2;
      const X = ix(x, y);
      const Y = iy(x, y, 16 + hash(a, b, i) * 1.5);
      dot(c, shade(kind, -0.22), X, Y + 0.8, 4.6, 4.2);
      dot(c, kind, X, Y, 4.4, 4);
      if (leafy) dot(c, shade(kind, 0.3), X - 1, Y - 1, 2.4, 1.8);
      else dot(c, 'rgba(255,255,255,.45)', X - 1.5, Y - 1.6, 1.2, 0.9);
    }
  }
  if (j % 2) { faceX(c, '#fff', i + 0.96, j + 0.32, j + 0.68, 4, 12); planeText(c, `${1 + (j % 3)}.99`, i + 0.97, j + 0.5, 8, 'x', `800 6px ${FONT}`, '#c2321d'); }
}

export function drawDry(c: Ctx, i: number, j: number, fill: number, last: boolean) {
  const x0 = i + 0.14;
  const x1 = i + 0.86;
  box(c, '#efe5cd', x0, j, 0.72, 1, 45);
  ground(c, '#c2503f', x0, j, 0.72, 1, 46);
  ground(c, '#d96a56', x0 + 0.08, j, 0.56, 1, 46.4);
  faceX(c, '#8f7f66', x1, j, j + 1, 4, 41);
  for (let r = 0; r < 3; r++) {
    const z = 5 + r * 12.4;
    for (let k = 0; k < 4; k++) {
      if (hash(i * 3 + k, j * 5 + r, 1) > fill) continue;
      const cc = col('dry', i + r, j, k);
      const y0 = j + 0.04 + k * 0.24;
      const h = r === 1 ? 7.5 : 9.6;
      faceX(c, shade(cc, -0.1), x1 + 0.01, y0, y0 + 0.2, z, z + h);
      faceX(c, 'rgba(255,255,255,.72)', x1 + 0.012, y0 + 0.04, y0 + 0.16, z + h * 0.35, z + h * 0.68);
    }
    faceX(c, '#fdf6e4', x1 + 0.02, j, j + 1, z - 2, z);
    faceX(c, '#f2b01e', x1 + 0.022, j + 0.3, j + 0.45, z - 1.8, z - 0.2);
  }
  if (last) {
    faceY(c, '#fff4d6', x0, x1, j + 1, 0, 45);
    faceY(c, '#e2492f', x0, x1, j + 1, 34, 45);
    planeText(c, '세일', i + 0.5, j + 1, 39.5, 'y', `800 8px ${FONT}`, '#fff');
    for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) if (hash(i + k, r, 8) < fill + 0.15) faceY(c, col('dry', i, r, k + 5), x0 + 0.05 + k * 0.22, x0 + 0.23 + k * 0.22, j + 1.005, 3 + r * 10, 11 + r * 10);
  }
}

export function drawDairy(c: Ctx, i: number, fill: number) {
  box(c, '#eef4f7', i, 0, 1, 0.8, 52);
  faceY(c, '#a9d9ef', i + 0.05, i + 0.95, 0.801, 7, 43);
  for (let r = 0; r < 3; r++) {
    const z = 8 + r * 12;
    for (let k = 0; k < 4; k++) {
      if (hash(i * 3 + k, r, 2) > fill) continue;
      const x = i + 0.09 + k * 0.215;
      if (r === 1) { const cc = col('dairy', i, r, k); faceY(c, cc, x, x + 0.17, 0.803, z, z + 6); faceY(c, '#4a90c2', x, x + 0.17, 0.804, z + 2, z + 3.6); }
      else { faceY(c, '#fff', x + 0.01, x + 0.16, 0.803, z, z + 7.5); faceY(c, r ? '#e2492f' : '#2f86c9', x + 0.05, x + 0.12, 0.804, z + 7.5, z + 9.5); faceY(c, r ? '#f8b6a8' : '#a9cfee', x + 0.02, x + 0.15, 0.804, z + 2, z + 4.5); }
    }
    faceY(c, '#fff', i + 0.05, i + 0.95, 0.805, z - 1.3, z);
  }
  faceY(c, 'rgba(255,255,255,.22)', i + 0.12, i + 0.3, 0.81, 7, 43);
  faceY(c, '#c9d6dd', i, i + 0.05, 0.812, 4, 46);
  faceY(c, '#2f6d9c', i, i + 1, 0.812, 45, 52);
  faceY(c, 'rgba(210,240,255,.13)', i, i + 1, 0.815, 4, 46);
}

export function drawBakery(c: Ctx, i: number, fill: number, t: number) {
  box(c, '#a9713f', i, 0, 1, 0.34, 50);
  faceY(c, '#5b3719', i + 0.05, i + 0.95, 0.342, 20, 46);
  for (let r = 0; r < 2; r++) {
    const z = 22 + r * 13;
    for (let k = 0; k < 3; k++) {
      if (hash(i * 3 + k, r, 3) > fill) continue;
      const x = i + 0.2 + k * 0.3;
      const X = ix(x, 0.36); const Y = iy(x, 0.36, z + 3.5);
      const cc = PRODUCT_COLORS.bakery[(k + r + i) % 3];
      dot(c, shade(cc, -0.25), X, Y + 0.8, 5, 4.2); dot(c, cc, X, Y, 4.8, 4);
      c.strokeStyle = shade(cc, 0.45); c.lineWidth = 0.9; c.beginPath(); c.moveTo(X - 2, Y - 1.6); c.lineTo(X, Y); c.moveTo(X + 0.6, Y - 2); c.lineTo(X + 2.4, Y - 0.4); c.stroke();
    }
    faceY(c, '#d9a566', i, i + 1, 0.345, z - 2, z);
  }
  box(c, '#f0d8a8', i + 0.01, 0.44, 0.98, 0.5, 15);
  for (let k = 0; k < 3; k++) {
    if (hash(i + k * 2, 5, 4) > fill) continue;
    const x = i + 0.2 + k * 0.3;
    const X = ix(x, 0.7); const Y = iy(x, 0.7, 18);
    const cc = ['#f2a7b8', '#8a5230', '#fff1d0', '#e8b96e'][(k + i) % 4];
    dot(c, '#c98b45', X, Y + 1.2, 5, 3.4); dot(c, cc, X, Y, 4.6, 3); dot(c, '#7c4a22', X, Y, 1.5, 0.9);
  }
  faceY(c, 'rgba(255,255,255,.3)', i, i + 1, 0.94, 15, 24);
  faceY(c, '#cc8430', i, i + 1, 0.945, 2, 6);
  if (i % 3 === 1) for (let s = 0; s < 2; s++) { const f = (t * 0.4 + s * 0.5 + i) % 1; dot(c, `rgba(255,255,255,${0.22 * (1 - f)})`, ix(i + 0.5, 0.7) + Math.sin(f * 6 + s) * 3, iy(i + 0.5, 0.7, 22 + f * 22), 3 + f * 3); }
}

export function drawFrozen(c: Ctx, i: number, j: number, fill: number) {
  box(c, '#e6f2f7', i + 0.06, j, 0.88, 1, 18);
  faceX(c, '#36a9c4', i + 0.945, j, j + 1, 5, 9);
  if (j === 7) faceY(c, '#36a9c4', i + 0.06, i + 0.94, j + 1.005, 5, 9);
  ground(c, '#7cc7de', i + 0.15, j + 0.03, 0.7, 0.94, 17.9);
  for (let a = 0; a < 2; a++) for (let b = 0; b < 3; b++) {
    if (hash(i + a * 3, j * 5 + b, 6) > fill) continue;
    box(c, col('frozen', i + a, j, b), i + 0.2 + a * 0.32, j + 0.07 + b * 0.31, 0.27, 0.24, 4.5, 15, 0.3);
  }
  ground(c, 'rgba(225,248,255,.26)', i + 0.12, j, 0.76, 1, 21);
  c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 1.2;
  c.beginPath(); c.moveTo(ix(i + 0.94, j), iy(i + 0.94, j, 21)); c.lineTo(ix(i + 0.94, j + 1), iy(i + 0.94, j + 1, 21)); c.stroke();
}

export function drawMist(c: Ctx, i: number, j: number, t: number) {
  const f = (t * 0.22 + hash(i, j)) % 1;
  dot(c, `rgba(235,250,255,${0.34 * Math.sin(f * Math.PI)})`, ix(i + 0.5, j + 0.5) + (f - 0.5) * 22, iy(i + 0.5, j + 0.5, 23 + f * 5), 14, 5);
}

export function drawCounter(c: Ctx, lx: number, seg: number, goods: string[], t: number, moving: boolean, flash: number) {
  const y = 10 + seg;
  box(c, '#efe4cc', lx + 0.5, y, 0.5, 1, 15);
  faceX(c, '#e2492f', lx + 1.001, y, y + 1, 3, 6);
  ground(c, seg < 2 ? '#3c4046' : '#cfd5d9', lx + 0.55, y + (seg === 0 ? 0.05 : 0), 0.4, seg === 0 ? 0.95 : 1, 15.2);
  if (seg < 2) for (let k = 0; k < 4; k++) { const f = ((k / 4 + (moving ? t * 0.5 : 0)) % 1); ground(c, 'rgba(255,255,255,.09)', lx + 0.55, y + f * 0.95, 0.4, 0.05, 15.3); }
  if (seg === 1) {
    ground(c, flash > 0 ? `rgba(255,70,50,${0.35 + flash * 0.6})` : '#1e2227', lx + 0.6, y + 0.72, 0.3, 0.22, 15.6);
    if (flash > 0) dot(c, `rgba(255,90,70,${flash * 0.35})`, ix(lx + 0.75, y + 0.83), iy(lx + 0.75, y + 0.83, 18), 16, 9);
  }
  goods.forEach((g, k) => box(c, g, lx + 0.6 + (k % 2) * 0.14, y + 0.06 + k * 0.17, 0.15, 0.14, 6 + (k % 3) * 2, 15.3, 0.3));
  if (seg === 2) { box(c, '#4a5058', lx + 0.55, y + 0.05, 0.14, 0.32, 13, 15); faceX(c, '#9be8c9', lx + 0.695, y + 0.09, y + 0.33, 18, 26); }
}

export function drawLaneLight(c: Ctx, lx: number, n: number, state: 'open' | 'closed' | 'check', t: number) {
  const X = ix(lx + 0.75, 10.1);
  const Y = iy(lx + 0.75, 10.1);
  c.strokeStyle = '#8b939a'; c.lineWidth = 2;
  c.beginPath(); c.moveTo(X, Y - 14); c.lineTo(X, Y - 46); c.stroke();
  const blink = state === 'check' && Math.sin(t * 11) > 0;
  const colr = state === 'open' ? '#3aa655' : state === 'check' ? (blink ? '#ffd23d' : '#e2492f') : '#8d8a83';
  if (state !== 'closed') dot(c, state === 'open' ? 'rgba(90,220,120,.22)' : 'rgba(255,190,60,.4)', X, Y - 54, 17);
  dot(c, '#fff', X, Y - 54, 10.5); dot(c, colr, X, Y - 54, 9);
  c.fillStyle = '#fff'; c.font = `800 12px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(state === 'check' ? '?' : String(n), X, Y - 53.5);
}

export function drawKiosk(c: Ctx, x: number, y: number, busy: boolean, t: number, facesRight: boolean) {
  shadow(c, x, y, 15);
  box(c, '#f4f0e6', x - 0.27, y - 0.3, 0.54, 0.6, 15);
  ground(c, '#50565e', x - 0.2, y - 0.02, 0.4, 0.26, 15.3);
  box(c, '#2f3a46', x - 0.12, y - 0.26, 0.24, 0.36, 15, 15);
  if (facesRight) { faceX(c, busy ? '#8ff0b8' : '#8fd0ff', x + 0.125, y - 0.22, y + 0.06, 18, 28); if (busy) faceX(c, '#1c683c', x + 0.13, y - 0.18, y - 0.18 + 0.2 * ((t * 0.8) % 1), 21, 23); }
  else faceX(c, '#e2492f', x + 0.125, y - 0.22, y + 0.06, 18, 28);
  const X = ix(x, y - 0.1); const Y = iy(x, y - 0.1);
  c.strokeStyle = '#8b939a'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(X, Y - 30); c.lineTo(X, Y - 42); c.stroke();
  dot(c, busy ? '#ffc83d' : '#4fc06d', X, Y - 44, 3.6);
}

export function drawComingSoon(c: Ctx) {
  for (let k = 0; k < 2; k++) {
    const y = 10.6 + k * 2;
    for (const x of [14.3, 16.6]) { box(c, '#ef7a1a', x - 0.06, y - 0.06, 0.12, 0.12, 15); faceX(c, '#fff', x + 0.062, y - 0.06, y + 0.06, 7, 10); }
    for (let i = 0; i < 9; i++) faceY(c, i % 2 ? '#2d3138' : '#ffd23d', 14.36 + i * 0.245, 14.36 + (i + 1) * 0.245, y, 10, 13.5);
  }
}

export function drawRack(c: Ctx, j: number, bags: number, level: number, t: number) {
  const x = 19.08;
  box(c, '#d6ecf5', x, j + 0.03, 0.74, 0.94, 4);
  const levels = 2 + (level > 1 ? 1 : 0);
  for (let l = 0; l < levels; l++) {
    const z = 4 + l * 17;
    ground(c, l ? '#b7dcea' : '#c6e6f2', x, j + 0.03, 0.74, 0.94, z);
    for (let b = 0; b < 2; b++) {
      if (l * 2 + b >= bags) continue;
      box(c, b ? '#f7ecd0' : '#7cc06b', x + 0.18, j + 0.12 + b * 0.42, 0.36, 0.32, 11, z, 0.25);
      faceX(c, '#2f86c9', x + 0.545, j + 0.18 + b * 0.42, j + 0.38 + b * 0.42, z + 3, z + 8);
    }
    faceX(c, '#8cbccf', x + 0.74, j + 0.03, j + 0.97, z - 2, z);
  }
  const top = levels * 17 + 3;
  ground(c, '#eaf7fc', x, j + 0.03, 0.74, 0.94, top);
  faceX(c, '#2f86c9', x + 0.74, j + 0.03, j + 0.97, top - 5, top);
  faceX(c, '#7fa9bb', x + 0.74, j + 0.92, j + 0.97, 0, top);
  faceY(c, '#a8d3e4', x, x + 0.05, j + 0.97, 0, top);
  faceY(c, '#a8d3e4', x + 0.69, x + 0.74, j + 0.97, 0, top);
  const f = (t * 0.25 + j * 0.3) % 1;
  dot(c, `rgba(235,250,255,${0.4 * Math.sin(f * Math.PI)})`, ix(19.7, j + 0.5), iy(19.7, j + 0.5, 6 - f * 6), 12, 4);
}

export function drawBin(c: Ctx, i: number, items: Dept[], alarm: boolean) {
  const x = i + 0.1; const y = 12.12;
  shadow(c, i + 0.5, 12.5, 17, 0.16);
  box(c, '#cfd6da', x, y, 0.8, 0.74, 4);
  items.forEach((d, k) => {
    const px = x + 0.08 + (k % 3) * 0.23; const py = y + 0.07 + (Math.floor(k / 3) % 2) * 0.31;
    box(c, PRODUCT_COLORS[d][(k * 3 + i) % PRODUCT_COLORS[d].length], px, py, 0.2, 0.24, 8, 4 + Math.floor(k / 6) * 9, 0.3);
  });
  faceY(c, alarm ? 'rgba(240,96,70,.5)' : 'rgba(242,176,30,.4)', x, x + 0.8, y + 0.74, 2, 13);
  faceX(c, alarm ? 'rgba(210,76,50,.55)' : 'rgba(214,146,20,.45)', x + 0.8, y, y + 0.74, 2, 13);
}

export function drawPallet(c: Ctx, x: number, y: number) {
  shadow(c, x + 0.4, y + 0.4, 20);
  box(c, '#b98a52', x, y, 0.85, 0.85, 4);
  for (let l = 0; l < 2; l++) for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) box(c, ['#d8b07a', '#cfa268', '#e0bd8c'][(a + b + l) % 3], x + 0.04 + a * 0.4, y + 0.04 + b * 0.4, 0.37, 0.37, 11, 4 + l * 12);
  faceX(c, 'rgba(230,245,255,.25)', x + 0.82, y + 0.04, y + 0.82, 4, 27);
}

export function drawTruck(c: Ctx, x: number) {
  const y = 1.05;
  ground(c, 'rgba(25,20,20,.28)', x, y, 4.1, 1.9);
  for (const a of [0.5, 1.1, 3.6]) dot(c, '#1f2226', ix(x + a, y + 1.75), iy(x + a, y + 1.75, 6), 7, 8);
  box(c, '#f4efe2', x, y, 2.95, 1.7, 50, 9);
  faceY(c, '#2c7a56', x, x + 2.95, y + 1.701, 14, 24);
  planeText(c, '싱싱함', x + 1.45, y + 1.71, 44, 'y', `800 17px ${FONT}`, '#2c7a56');
  planeText(c, '떠날 때는 차가웠어요', x + 1.45, y + 1.71, 30, 'y', `italic 700 7px ${FONT}`, '#c2503f');
  box(c, '#d9412b', x + 3.02, y + 0.1, 0.95, 1.5, 33, 7);
  faceX(c, '#9fd0e4', x + 3.975, y + 0.2, y + 1.5, 24, 37);
  faceY(c, '#9fd0e4', x + 3.3, x + 3.85, y + 1.602, 24, 36);
  faceX(c, '#fff2b0', x + 3.98, y + 0.15, y + 0.4, 11, 16);
  faceX(c, '#fff2b0', x + 3.98, y + 1.25, y + 1.5, 11, 16);
}
