import { CORRALS, FIXTURES, LANE_X, PARKING_X } from '../config';
import { type Ctx, FONT, box, dot, faceX, faceY, ground, hash, ix, iy, planeText, poly } from './iso';

export const BOUNDS = { x0: -830, y0: -130, x1: 980, y1: 910 };

/** Everything that never moves and never needs depth sorting. Painted once into a cache. */
export function paintFloor(c: Ctx) {
  // Diorama slab
  const X0 = -1.4, Y0 = -1.4, X1 = 28.4, Y1 = 23.4;
  c.save();
  c.filter = 'blur(14px)';
  ground(c, 'rgba(20,40,34,.35)', X0 + 0.7, Y0 + 0.7, X1 - X0, Y1 - Y0, -34);
  c.restore();
  faceY(c, '#7d5b3d', X0, X1, Y1, -26, 0);
  faceX(c, '#64472f', X1, Y0, Y1, -26, 0);
  faceY(c, '#5f9447', X0, X1, Y1, -7, 0);
  faceX(c, '#4c7c39', X1, Y0, Y1, -7, 0);
  ground(c, '#86bd5c', X0, Y0, X1 - X0, Y1 - Y0);
  for (let i = 0; i < 260; i++) {
    const x = X0 + hash(i, 1) * (X1 - X0);
    const y = Y0 + hash(i, 2) * (Y1 - Y0);
    poly(c, hash(i, 3) > 0.5 ? '#79b04f' : '#97cb6d', ix(x, y) - 2.5, iy(x, y), ix(x, y), iy(x, y) - 5, ix(x, y) + 2.5, iy(x, y));
  }

  // Asphalt, lane, stalls
  ground(c, '#5d646b', X0, 16.55, X1 - X0, Y1 - 16.55);
  for (let i = 0; i < 420; i++) {
    const x = X0 + hash(i, 5) * (X1 - X0);
    const y = 16.6 + hash(i, 6) * 6.7;
    dot(c, hash(i, 7) > 0.5 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.09)', ix(x, y), iy(x, y), 2.4, 1.2);
  }
  ground(c, 'rgba(0,0,0,.18)', 6.5, 17.6, 1.2, 0.7);
  ground(c, 'rgba(0,0,0,.12)', 14.5, 18.3, 1, 0.5);
  for (let x = X0 + 0.4; x < X1 - 1; x += 1.7) if (x < 3.6 || (x > 6 && x < 9.6) || x > 12) ground(c, '#f2c94c', x, 18.02, 0.9, 0.08);
  for (const x0 of [4, 10]) for (let i = 0; i < 5; i++) ground(c, 'rgba(255,255,255,.88)', x0 + i * 0.41, 16.75, 0.22, 2.5);
  for (const x of PARKING_X) {
    ground(c, 'rgba(255,255,255,.8)', x - 0.86, 19.9, 0.07, 3);
    ground(c, 'rgba(255,255,255,.8)', x + 0.79, 19.9, 0.07, 3);
  }
  ground(c, 'rgba(63,143,201,.75)', 17.3, 16.62, 2.8, 1.15);
  planeText(c, '픽업', 18.7, 17.2, 0, 'floor', `800 18px ${FONT}`, '#fff');
  planeText(c, '입구', 4.95, 16.28, 0, 'floor', `800 11px ${FONT}`, '#5f6d5d');
  for (const k of CORRALS) ground(c, 'rgba(255,220,90,.28)', k.x - 0.55, 19.75, 1.1, 3.1);

  // Sidewalk
  ground(c, '#cfc8b8', X0, 15.6, 21.8 - X0, 0.95);
  faceY(c, '#a39c8d', X0, 21.8, 16.55, -2, 0);
  for (let x = -1; x < 21.8; x++) ground(c, '#bcb4a3', x, 15.6, 0.04, 0.95);
  // Truck apron
  ground(c, '#8d9196', 24, 0.4, X1 - 24, 4.2);
  for (let i = 0; i < 6; i++) ground(c, i % 2 ? '#30343a' : '#f2c230', 24.02, 0.8 + i * 0.5, 0.3, 0.5);
  ground(c, '#5d646b', 25.6, 4.6, X1 - 25.6, 12);

  // Store floor
  ground(c, '#efe6d3', 0, 0, 20.3, 15.5);
  for (let x = 0; x < 20; x++) for (let y = 0; y < 15; y++) if ((x + y) % 2) ground(c, '#e4d8c0', x, y, 1, 1);
  const zone = (col: string, x: number, y: number, w: number, d: number) => ground(c, col, x, y, w, d);
  zone('rgba(118,176,82,.26)', 0, 2.5, 5, 6);
  zone('rgba(222,154,72,.24)', 0, 0.9, 7.6, 1.4);
  zone('rgba(98,170,216,.24)', 8.4, 0.9, 11.6, 1.4);
  zone('rgba(94,196,222,.27)', 14, 2.5, 6, 6);
  zone('rgba(47,134,201,.24)', 17.2, 9.5, 2.8, 5.3);
  zone('rgba(226,73,47,.13)', 5.95, 9.5, 8, 4.4);
  zone('rgba(242,176,30,.2)', 0, 10, 3.6, 3.8);
  // entry mats
  ground(c, '#4a5058', 4.05, 13.9, 1.9, 1.1);
  planeText(c, '환영합니다', 5, 14.45, 0, 'floor', `800 12px ${FONT}`, 'rgba(255,255,255,.75)');
  ground(c, '#4a5058', 10.05, 14.2, 1.9, 0.8);
  // aisle numbers
  const aisle = (n: number, x: number, y: number) => {
    c.save();
    c.translate(ix(x, y), iy(x, y));
    c.scale(1, 0.5);
    dot(c, 'rgba(255,255,255,.6)', 0, 0, 14);
    c.restore();
    planeText(c, String(n), x, y, 0, 'floor', `800 17px ${FONT}`, 'rgba(120,80,50,.6)');
  };
  aisle(1, 4.5, 8.4); aisle(2, 6.9, 1.9); aisle(3, 9.2, 1.9); aisle(4, 8, 8.4); aisle(5, 11, 8.4); aisle(6, 17, 8.4);
  // footprints of fixtures, for contact shadow
  Object.values(FIXTURES).flat().forEach((p) => ground(c, 'rgba(70,45,25,.16)', p.x + 0.02, p.y + 0.02, 1.1, 1.12));
  LANE_X.forEach((x) => ground(c, 'rgba(70,45,25,.16)', x + 0.45, 10, 0.65, 3.1));

  // Backroom
  ground(c, '#b9b6ad', 20.3, 0, 3.9, 9.2);
  for (let i = 0; i < 4; i++) ground(c, 'rgba(0,0,0,.05)', 20.3, i * 2.3, 3.9, 0.05);
  ground(c, '#c98f5b', 21, 5.95, 3.2, 3.2);
  ground(c, '#d6a26f', 21.15, 6.1, 2.9, 2.9);
  for (let i = 0; i < 9; i++) ground(c, '#f0c419', 20.7 + i * 0.35, 4.32, 0.18, 0.07);

  // Warm light pools
  const pool = (x: number, y: number, r: number, col: string) => {
    const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(255,240,200,0)');
    c.save();
    c.translate(ix(x, y), iy(x, y));
    c.scale(1, 0.5);
    c.fillStyle = g;
    c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill();
    c.restore();
  };
  c.save();
  c.beginPath();
  c.moveTo(ix(0, 0), iy(0, 0)); c.lineTo(ix(24, 0), iy(24, 0)); c.lineTo(ix(24, 9), iy(24, 9)); c.lineTo(ix(20, 9), iy(20, 9)); c.lineTo(ix(20, 15.4), iy(20, 15.4)); c.lineTo(ix(0, 15.4), iy(0, 15.4)); c.clip();
  for (const x of [3, 8, 13, 18]) for (const y of [2, 7, 12]) pool(x, y, 120, 'rgba(255,247,214,.5)');
  c.restore();

  // Back walls
  const H = 84;
  const wallTop = (x0: number, y0: number, w: number, d: number) => ground(c, '#f7f0df', x0, y0, w, d, H);
  faceY(c, '#f3e4c4', 0, 20, 0, 0, H);
  faceX(c, '#ead7b1', 0, 0, 15.4, 0, H);
  faceY(c, '#2c7a56', 0, 20, 0, H - 22, H - 6);
  faceX(c, '#246749', 0, 0, 15.4, H - 22, H - 6);
  faceY(c, '#f0b429', 0, 20, 0, H - 25, H - 22);
  faceX(c, '#d59b1c', 0, 0, 15.4, H - 25, H - 22);
  wallTop(-0.25, -0.25, 20.25, 0.25);
  wallTop(-0.25, 0, 0.25, 15.4);
  faceY(c, '#d9c79f', -0.25, 0, 15.4, 0, H);
  planeText(c, '오늘 구운 빵, 대체로', 4, 0, H - 14, 'y', `800 11px ${FONT}`, '#fff6dc');
  planeText(c, '싱싱한 마트', 14, 0, H - 14, 'y', `800 13px ${FONT}`, '#ffd65c');
  planeText(c, '지역산 (지구)', 0, 5.4, H - 14, 'x', `800 11px ${FONT}`, '#fff6dc');
  planeText(c, '고객 서비스', 0, 12, H - 14, 'x', `800 11px ${FONT}`, '#fff6dc');
  // wall art: fruit and a poster
  const fruit = (y: number, col: string) => { const X = ix(0, y); const Y = iy(0, y, 42); dot(c, col, X, Y, 8, 9); dot(c, '#4c9f3b', X + 2, Y - 9, 4, 2); };
  fruit(3.6, '#e2492f'); fruit(4.7, '#f28c28'); fruit(5.8, '#f2c230'); fruit(6.900, '#7dbb42'); fruit(8, '#8a4f9e');
  faceX(c, '#fff8e8', 0, 9.6, 11, 28, 54);
  planeText(c, '이달의', 0, 10.3, 48, 'x', `700 6.5px ${FONT}`, '#8a6b40');
  planeText(c, '직원', 0, 10.3, 42, 'x', `700 5.5px ${FONT}`, '#8a6b40');
  planeText(c, '바닥 광택기', 0, 10.3, 34, 'x', `italic 6px ${FONT}`, '#c2503f');

  // Backroom walls
  faceY(c, '#c9c5ba', 20.3, 24.1, 0, 0, 58);
  ground(c, '#e6e2d6', 20.3, -0.2, 3.9, 0.2, 58);
  for (let i = 0; i < 4; i++) faceY(c, '#b7b2a5', 20.5 + i * 0.95, 20.55 + i * 0.95, 0, 0, 58);

  // Trees on the lawn
  const tree = (x: number, y: number, s: number) => {
    dot(c, 'rgba(30,60,30,.25)', ix(x, y), iy(x, y), 17 * s, 8 * s);
    box(c, '#7a5535', x - 0.07, y - 0.07, 0.14, 0.14, 16 * s);
    const X = ix(x, y); const Y = iy(x, y, 30 * s);
    dot(c, '#3f7f3c', X, Y, 17 * s); dot(c, '#57a04b', X - 4 * s, Y - 5 * s, 13 * s); dot(c, '#79bd62', X - 7 * s, Y - 9 * s, 7 * s);
  };
  tree(-0.8, 14.6, 0.8); tree(22.6, 11, 1.1); tree(24.2, 13.4, 0.9); tree(21.8, 14.2, 0.95); tree(23.4, 9.9, 0.75); tree(26.4, -0.6, 0.8);
  box(c, '#a9713f', 21.4, 12.2, 0.3, 1.3, 7);
}
