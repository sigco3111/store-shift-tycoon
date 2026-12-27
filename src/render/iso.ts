export type Ctx = CanvasRenderingContext2D;
export const TW = 32; // half tile width
export const TH = 16; // half tile height
export const ix = (x: number, y: number) => (x - y) * TW;
export const iy = (x: number, y: number, z = 0) => (x + y) * TH - z;

const shadeCache = new Map<string, string>();
/** Lighten (k > 0) or darken (k < 0) a #rrggbb color. */
export function shade(hex: string, k: number): string {
  const key = hex + k;
  const hit = shadeCache.get(key);
  if (hit) return hit;
  const n = parseInt(hex.length === 4 ? hex.slice(1).replace(/./g, '$&$&') : hex.slice(1), 16);
  const f = (v: number) => Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k));
  const out = `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
  if (shadeCache.size > 4000) shadeCache.clear();
  shadeCache.set(key, out);
  return out;
}

export function poly(c: Ctx, fill: string, ...p: number[]) {
  c.fillStyle = fill;
  c.beginPath();
  c.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
  c.closePath();
  c.fill();
}

export function ground(c: Ctx, fill: string, x: number, y: number, w: number, d: number, z = 0) {
  poly(c, fill, ix(x, y), iy(x, y, z), ix(x + w, y), iy(x + w, y, z), ix(x + w, y + d), iy(x + w, y + d, z), ix(x, y + d), iy(x, y + d, z));
}
/** Vertical face running along x, facing the viewer's left (the y+ side). */
export function faceY(c: Ctx, fill: string, x0: number, x1: number, y: number, z0: number, z1: number) {
  poly(c, fill, ix(x0, y), iy(x0, y, z0), ix(x1, y), iy(x1, y, z0), ix(x1, y), iy(x1, y, z1), ix(x0, y), iy(x0, y, z1));
}
/** Vertical face running along y, facing the viewer's right (the x+ side). */
export function faceX(c: Ctx, fill: string, x: number, y0: number, y1: number, z0: number, z1: number) {
  poly(c, fill, ix(x, y0), iy(x, y0, z0), ix(x, y1), iy(x, y1, z0), ix(x, y1), iy(x, y1, z1), ix(x, y0), iy(x, y0, z1));
}
export function box(c: Ctx, color: string, x: number, y: number, w: number, d: number, h: number, z = 0, top = 0.18) {
  faceY(c, shade(color, -0.08), x, x + w, y + d, z, z + h);
  faceX(c, shade(color, -0.24), x + w, y, y + d, z, z + h);
  ground(c, shade(color, top), x, y, w, d, z + h);
}
export function shadow(c: Ctx, x: number, y: number, r: number, a = 0.2) {
  c.fillStyle = `rgba(40,28,20,${a})`;
  c.beginPath();
  c.ellipse(ix(x, y), iy(x, y), r, r * 0.5, 0, 0, 7);
  c.fill();
}
export function dot(c: Ctx, fill: string, x: number, y: number, r: number, ry = r) {
  c.fillStyle = fill;
  c.beginPath();
  c.ellipse(x, y, r, ry, 0, 0, 7);
  c.fill();
}
export const hash = (a: number, b = 0, d = 0) => {
  const s = Math.sin(a * 127.1 + b * 311.7 + d * 74.7) * 43758.5453;
  return s - Math.floor(s);
};
/** Text painted onto a plane. dir: 'y' = back wall face, 'x' = side wall face, 'floor' reads along x. */
export function planeText(c: Ctx, text: string, x: number, y: number, z: number, dir: 'x' | 'y' | 'floor', font: string, fill: string, align: CanvasTextAlign = 'center') {
  c.save();
  c.translate(ix(x, y), iy(x, y, z));
  if (dir === 'y') c.transform(1, 0.5, 0, 1, 0, 0);
  else if (dir === 'x') c.transform(1, -0.5, 0, 1, 0, 0);
  else c.transform(1, 0.5, -1, 0.5, 0, 0);
  c.font = font;
  c.fillStyle = fill;
  c.textAlign = align;
  c.textBaseline = 'middle';
  c.fillText(text, 0, 0);
  c.restore();
}
export const FONT = '"Trebuchet MS", "Avenir Next", "Segoe UI", "Noto Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", system-ui, sans-serif';
export function roundRect(c: Ctx, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
}
