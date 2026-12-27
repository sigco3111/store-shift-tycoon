import {
  AISLES, BREAK_SPOTS, CART_FLEET, COFFEE_COOLDOWN, CORRALS, CORRAL_CAP, CUSTOMER_KINDS, DEPTS, DEPT_IDS, GOBACK_CAP,
  GOBACK_OVERFLOW, HIRE_NAMES, KIOSKS, LANE_X, LAST_ARRIVAL, LINES, MARGIN, MAX_CREW, MUZAK_PA, PAID_HOURS, PARKING_X, PHASES,
  ROLE_BY_ID, SHIFT_LENGTH, STANDS, STARTERS, START_BANK, TRAITS, TRAIT_BY_NAME, UPGRADES, shiftDef, type Zone,
} from './config';
import { findPath } from './pathfinding';
import type {
  Bubble, Candidate, Car, Crew, Customer, Dept, EventType, GameEvent, Inspector, Kiosk, Lane, LogEntry, Look, Order, Pallet,
  Particle, Phase, Popup, Pt, Role, RunState, ShiftReport, Sound, Spill, Stats, UpgradeId, Walker,
} from './types';

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(a: readonly T[]): T => a[Math.floor(Math.random() * a.length)];
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
export const money = (n: number) => `${n < 0 ? '-' : ''}$${Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const dollars = (n: number) => `${n < 0 ? '-' : ''}$${Math.round(Math.abs(n)).toLocaleString('en-US')}`;

const SKINS = ['#f6d3b3', '#e9b98f', '#c98d5f', '#9a6440', '#6f4529', '#fbe0c8'];
const HAIRS = ['#2b1d16', '#5b3a21', '#8c5a2b', '#d9a441', '#b8b4ae', '#1d1d24', '#a63c22', '#e8e4dc'];
const SHIRTS = ['#d96c8a', '#6c8fd9', '#8d6cd9', '#58b0a0', '#e0a040', '#c95a4a', '#7a9a4a', '#4a6a8a', '#d0c4b0', '#b85c9e'];
const PANTS = ['#3a4a66', '#4d4038', '#2c3440', '#6b6f7a', '#7a5b45'];
const CARS = ['#c9402f', '#3f77b5', '#e9e4d8', '#4a4f57', '#e0a62e', '#5f9a72', '#8a5fa8', '#8fb8cf'];
const makeLook = (): Look => ({
  skin: pick(SKINS), hair: pick(HAIRS), hairStyle: Math.floor(Math.random() * 5), shirt: pick(SHIRTS), pants: pick(PANTS),
  hat: Math.random() < 0.16 ? pick(SHIRTS) : null,
});
const walker = (x: number, y: number): Walker => ({ x, y, path: [], hx: 0, hy: 1, walk: 0, moving: false, bubble: null });
export const emptyStats = (): Stats => ({
  revenue: 0, gross: 0, wages: 0, bonus: 0, dmBonus: 0, served: 0, stormed: 0, spillsMopped: 0, spillsTotal: 0, onTime: 0, late: 0,
  onlineRevenue: 0, cartsReturned: 0, goBacksCleared: 0, priceChecks: 0, waitSum: 0, waitCount: 0, dm: 'none', dmScore: 0,
});

const EVENT_COPY: Record<EventType, [string, string]> = {
  spill: ['통로 청소', ''],
  price: ['Price Check on Register', '라벨에 가격이 “?”로 찍혔어요. 가격을 승인해야 줄이 움직입니다.'],
  rush: ['오후 5시 퇴근 러시!', '저녁거리를 깜빡한 피곤한 사람들이 몰려옵니다.'],
  truck: ['배송 트럭 도착!', '하역장에 새 팔레트가 왔어요. 빨리 내리면 재고 회전과 마진 보너스가 붙습니다.'],
  surge: ['온라인 픽업 폭주!', '커브사이드 주문이 한꺼번에 들어왔어요. 타이머는 이미 돌고 있습니다.'],
  corral: ['카트 집합소 포화!', '카트가 사방에 널려 있어요. 옆 마트 카트까지 있습니다. 직접 누르거나 담당을 보내세요.'],
  dm: ['깜짝 지역 매니저 점검!', '진열, 바닥, 계산 줄, 카트, 되돌림 상품을 살핍니다. 아무 일 없는 척하세요.'],
};
export const EVENT_ACTION: Record<EventType, [string, string]> = {
  spill: ['대걸레 보내기', '대걸레 투입'],
  price: ['$3.49 승인', '승인 완료'],
  rush: ['시식 나눠주기', '시식 배포 완료'],
  truck: ['하역 담당 보내기', '하역 담당 출동'],
  surge: ['문자: “+15초!”', '시간 벌었어요'],
  corral: ['러너 보내기', '러너 출동'],
  dm: ['커피 한 잔 드리기', '분위기 정리'],
};

interface Scripted { t: number; type: EventType }

export class Simulation {
  readonly demo: boolean;
  onSound: (s: Sound) => void = () => {};
  mode: 'playing' | 'report' = 'playing';
  shift = 1;
  time = 0;
  bank = START_BANK;
  satisfaction = 82;
  stats: Stats = emptyStats();
  stock = Object.fromEntries(DEPT_IDS.map((d) => [d, DEPTS[d].max])) as Record<Dept, number>;
  goBacks: Dept[] = [];
  bay = CART_FLEET;
  corrals = [0, 0];
  strays: (Pt & { a: number })[] = [];
  customers: Customer[] = [];
  crew: Crew[] = [];
  candidates: Candidate[] = [];
  lanes: Lane[] = LANE_X.map((lx, id) => ({ id, lx, queue: [], cashier: null, bagger: null, checkId: null, flash: 0 }));
  kiosks: Kiosk[] = [];
  kioskQueue: number[] = [];
  cars: Car[] = [];
  spills: Spill[] = [];
  pallets: Pallet[] = [];
  orders: Order[] = [];
  events: GameEvent[] = [];
  inspector: Inspector | null = null;
  truck: { phase: 'in' | 'docked' | 'out'; t: number } | null = null;
  curb: { phase: 'in' | 'wait' | 'out'; t: number; color: string } | null = null;
  upgrades: Record<UpgradeId, number> = { sco: 0, motor: 0, zebra: 0, staging: 0, coffee: 0 };
  /** Counts down from 32. Most of the crew feels the first 16 seconds, Caffeine Fiends feel all of it. */
  coffee = 0;
  coffeeCooldown = 0;
  popups: Popup[] = [];
  particles: Particle[] = [];
  log: LogEntry[] = [];
  pa: { text: string; age: number; urgent: boolean } = { text: '', age: 0, urgent: false };
  report: ShiftReport | null = null;
  best = 0;
  recentWaits: number[] = [];
  shake = 0;

  private uid = 1;
  private script: Scripted[] = [];
  private nextArrival = 0.5;
  private nextOrder = 16;
  private nextRandom = 24;
  private rushLeft = 0;
  private lastPhase: Phase = 0;
  private overflowWarned = false;
  private noCartWarned = 0;
  private ambientPa = 22;

  constructor(opts: { demo?: boolean; run?: RunState | null; best?: number } = {}) {
    this.demo = !!opts.demo;
    this.best = opts.best ?? 0;
    const run = opts.run;
    if (run) {
      this.shift = run.shift;
      this.bank = run.bank;
      this.upgrades = { ...this.upgrades, ...run.upgrades };
      run.crew.forEach((c) => this.addCrew(c));
    } else {
      STARTERS.forEach((s) => this.addCrew({ ...s, look: makeLook(), level: 1, xp: 0, stamina: 100 }));
    }
    if (this.demo) {
      this.upgrades.sco = 2;
      this.addCrew({ ...STARTERS[0], name: 'Demo', role: 'cashier', look: makeLook(), level: 1, xp: 0, stamina: 100 });
      this.addCrew({ ...STARTERS[3], name: 'Demo', role: 'stocker', look: makeLook(), level: 1, xp: 0, stamina: 100 });
    }
    this.beginShift();
    if (run?.mid) {
      const m = run.mid;
      this.time = m.time;
      this.stats = { ...emptyStats(), ...m.stats };
      this.stock = { ...m.stock };
      this.satisfaction = m.satisfaction;
      this.goBacks = [...m.goBacks];
      this.bay = clamp(m.bay, 0, CART_FLEET);
      this.corrals = [Math.ceil((CART_FLEET - this.bay) / 2), Math.floor((CART_FLEET - this.bay) / 2)];
      this.script = this.script.filter((s) => s.t > this.time);
      this.nextOrder = this.time + 6;
      this.nextRandom = this.time + 12;
      this.lastPhase = this.phase;
    }
    // Open the title screen on a store that is already busy.
    if (this.demo) for (let i = 0; i < 36 * 20; i++) this.step(1 / 20);
  }

  // ------------------------------------------------------------------ setup

  private addCrew(c: Partial<Crew> & Pick<Crew, 'name' | 'trait' | 'quirk' | 'look' | 'role' | 'speed' | 'level' | 'xp' | 'wage'>, at?: Pt): Crew {
    const spot = at ?? { x: rand(7, 13), y: rand(8.3, 9.4) };
    const crew: Crew = {
      ...walker(spot.x, spot.y), id: this.uid++, name: c.name, trait: c.trait, quirk: c.quirk, look: { ...c.look, hat: null }, role: c.role,
      focus: null, speed: c.speed, stamina: c.stamina ?? 100, level: c.level, xp: c.xp, wage: c.wage, job: null, dispatched: false,
      timer: 0, working: false, status: '출근 중',
    };
    this.crew.push(crew);
    return crew;
  }

  private rollCandidates() {
    const used = new Set(this.crew.map((c) => c.name));
    const pool = HIRE_NAMES.filter(([n]) => !used.has(n)).sort(() => Math.random() - 0.5);
    this.candidates = pool.slice(0, 3).map(([name, quirk]) => {
      const speed = Math.round(rand(0.9, 1.3 + this.shift * 0.02) * 100) / 100;
      const level = Math.random() < 0.2 + this.shift * 0.05 ? 2 : 1;
      return {
        name, quirk, trait: pick(TRAITS).name, look: makeLook(), speed, level,
        wage: Math.round(11 + speed * 4 + level), fee: Math.round((60 + speed * 60 + level * 30) / 5) * 5,
      };
    });
  }

  private beginShift() {
    this.mode = 'playing';
    this.report = null;
    this.time = 0;
    this.stats = emptyStats();
    this.satisfaction = clamp(this.shift === 1 ? 82 : this.satisfaction * 0.4 + 48, 60, 90);
    DEPT_IDS.forEach((d) => { this.stock[d] = DEPTS[d].max * rand(0.82, 1); });
    this.goBacks = [];
    this.bay = CART_FLEET;
    this.corrals = [0, 0];
    this.strays = [];
    this.customers = [];
    this.lanes.forEach((l) => Object.assign(l, { queue: [], cashier: null, bagger: null, checkId: null, flash: 0 }));
    this.kioskQueue = [];
    this.kiosks = [];
    this.syncKiosks();
    this.cars = [];
    this.spills = [];
    this.pallets = [];
    this.orders = [];
    this.events = [];
    this.inspector = null;
    this.truck = null;
    this.curb = null;
    this.coffee = 0;
    this.coffeeCooldown = 0;
    this.popups = [];
    this.particles = [];
    this.recentWaits = [];
    this.log = [];
    this.nextArrival = 0.4;
    this.nextOrder = 14;
    this.nextRandom = 26;
    this.rushLeft = 0;
    this.lastPhase = 0;
    this.overflowWarned = false;
    this.ambientPa = 20;
    this.crew.forEach((c) => {
      Object.assign(c, { job: null, dispatched: false, path: [], working: false, bubble: null, timer: 0 });
      c.stamina = Math.max(c.stamina, 85);
    });
    this.rollCandidates();
    const j = () => rand(-3, 3);
    this.script = [
      { t: 15, type: 'spill' as const }, { t: 31 + j(), type: 'price' as const }, { t: 47 + j(), type: 'surge' as const },
      { t: 63 + j(), type: 'truck' as const }, { t: PHASES[1].end + 1, type: 'rush' as const }, { t: 96 + j(), type: 'corral' as const },
      { t: 112 + j(), type: 'dm' as const }, { t: 128 + j(), type: 'price' as const },
      ...(this.shift >= 2 ? [{ t: 74 + j(), type: 'spill' as const }, { t: 104 + j(), type: 'surge' as const }] : []),
      ...(this.shift >= 3 ? [{ t: 24 + j(), type: 'truck' as const }, { t: 56 + j(), type: 'price' as const }, { t: 119 + j(), type: 'spill' as const }] : []),
      ...(this.shift >= 4 ? [{ t: 36 + j(), type: 'corral' as const }, { t: 52 + j(), type: 'rush' as const }] : []),
    ];
    const def = shiftDef(this.shift);
    this.announce(`좋은 아침입니다! ${this.shift}교대: ${def.name}. ${def.blurb}`, false);
    if (!this.demo) this.sound('shiftStart');
  }

  nextShift() {
    this.shift++;
    this.beginShift();
  }

  toRun(): RunState {
    return {
      shift: this.shift, bank: this.bank, upgrades: { ...this.upgrades },
      crew: this.crew.map(({ name, trait, quirk, look, role, speed, stamina, level, xp, wage }) => ({ name, trait, quirk, look, role, speed, stamina, level, xp, wage })),
      mid: this.mode === 'playing' && this.time > 2
        ? { time: this.time, stats: { ...this.stats }, stock: { ...this.stock }, satisfaction: this.satisfaction, goBacks: [...this.goBacks], bay: this.bay }
        : null,
    };
  }

  // ------------------------------------------------------------------ derived

  get def() { return shiftDef(this.shift); }
  get phase(): Phase {
    const i = PHASES.findIndex((p) => this.time < p.end);
    return (i < 0 ? 3 : i) as Phase;
  }
  get clock(): string {
    // Stretch the day so the 5 PM phase really starts at 5 PM.
    const knots: [number, number][] = [[0, 420], [PHASES[0].end, 690], [PHASES[1].end, 1020], [PHASES[2].end, 1200], [SHIFT_LENGTH, 1260]];
    let m = 1260;
    for (let i = 1; i < knots.length; i++) {
      const [t0, a] = knots[i - 1];
      const [t1, b] = knots[i];
      if (this.time <= t1) { m = a + ((this.time - t0) / (t1 - t0)) * (b - a); break; }
    }
    const h = Math.floor(m / 60);
    return `${((h + 11) % 12) + 1}:${String(Math.floor((m % 60) / 5) * 5).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
  }
  get profit() { return this.stats.gross + this.stats.bonus + this.stats.dmBonus - this.stats.wages; }
  get goal() { return Math.round((3300 * (0.35 + 0.65 * Math.min(2.2, this.def.rate))) / 50) * 50; }
  get avgWait(): number {
    const live = this.customers.filter((c) => c.state === 'queue').map((c) => c.wait);
    const all = [...this.recentWaits, ...live];
    return all.length ? all.reduce((a, b) => a + b, 0) / all.length : 0;
  }
  get onTimePct(): number {
    const n = this.stats.onTime + this.stats.late;
    return n ? (this.stats.onTime / n) * 100 : 100;
  }
  get buzz() { return Math.max(0, this.coffee - 16); }
  get stagingCap() { return 4 + this.upgrades.staging * 3; }
  get corralTotal() { return this.corrals[0] + this.corrals[1] + this.strays.length; }
  get trainCap() { return this.upgrades.motor ? 12 : 6; }

  // ------------------------------------------------------------------ feedback

  private sound(s: Sound) { this.onSound(s); }
  announce(text: string, urgent: boolean) {
    this.pa = { text, age: 0, urgent };
    if (!this.demo) this.sound('pa');
  }
  private note(text: string, tone: LogEntry['tone'] = 'info') {
    this.log.unshift({ id: this.uid++, clock: this.clock, text, tone });
    if (this.log.length > 40) this.log.pop();
  }
  pop(x: number, y: number, text: string, color = '#ffffff', big = false) {
    this.popups.push({ x, y, text, color, t: 0, big });
    if (this.popups.length > 40) this.popups.shift();
  }
  burst(x: number, y: number, colors: string[], n: number, z = 14, power = 1) {
    for (let i = 0; i < n && this.particles.length < 260; i++) {
      const life = rand(0.5, 1.1);
      this.particles.push({ x, y, z, vx: rand(-1.6, 1.6) * power, vy: rand(-1.6, 1.6) * power, vz: rand(30, 85) * power, life, max: life, color: pick(colors), size: rand(1.6, 3.6) });
    }
  }
  private say(w: Walker, text: string, tone: Bubble['tone'] = 'talk', t = 2.2) { w.bubble = { text, t, tone }; }
  private mood(v: number) { this.satisfaction = clamp(this.satisfaction + v, 0, 100); }

  // ------------------------------------------------------------------ main loop

  update(realDt: number) {
    let left = Math.min(realDt, 0.25);
    while (left > 0 && this.mode === 'playing') {
      const dt = Math.min(left, 1 / 30);
      this.step(dt);
      left -= dt;
    }
  }

  private step(dt: number) {
    this.time += dt;
    this.pa.age += dt;
    this.shake = Math.max(0, this.shake - dt * 2);
    this.coffee = Math.max(0, this.coffee - dt);
    this.coffeeCooldown = Math.max(0, this.coffeeCooldown - dt);
    this.updateFx(dt);
    if (this.demo && this.time > PHASES[2].end) { this.time = 20; this.lastPhase = 0; this.script = [{ t: 26, type: 'spill' }, { t: 45, type: 'truck' }, { t: 60, type: 'surge' }, { t: 90, type: 'corral' }]; this.nextRandom = 40; this.nextOrder = 24; }
    if (this.phase !== this.lastPhase) {
      this.lastPhase = this.phase;
      if (this.phase !== 2) this.announce(this.phase === 1 ? '점심 러시예요! 델리 줄이 스스로 생각하기 시작했습니다.' : '곧 문을 닫아요. 마지막 장바구니와 마지막 농담을 계산대로 가져와 주세요.', false);
      this.note(`${PHASES[this.phase].name} begins`);
    }
    const wages = this.crew.reduce((a, c) => a + c.wage, 0) * PAID_HOURS * (dt / SHIFT_LENGTH);
    this.stats.wages += wages;
    this.bank -= wages;

    this.spawnArrivals(dt);
    this.runScript();
    this.updateOrders(dt);
    this.updateCars(dt);
    this.updateTruck(dt);
    this.updateCurb(dt);
    for (const c of this.customers) this.updateCustomer(c, dt);
    this.customers = this.customers.filter((c) => c.state !== 'gone');
    this.updateLanes(dt);
    this.updateKiosks(dt);
    for (const c of this.crew) this.updateCrew(c, dt);
    this.updateInspector(dt);
    this.updateEvents(dt);
    this.passiveMood(dt);
    if (this.demo) this.autopilot();
    if (!this.demo && this.time >= SHIFT_LENGTH) this.endShift();
  }

  /** Runs the title-screen store (and automated balance checks) without a player. */
  autopilot() {
    for (const e of this.events) if (!e.acted && e.age > 3) this.actOnEvent(e.id);
  }

  private updateFx(dt: number) {
    for (const p of this.popups) p.t += dt;
    this.popups = this.popups.filter((p) => p.t < 1.7);
    for (const p of this.particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z = Math.max(0, p.z + p.vz * dt);
      p.vz -= 190 * dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
  }

  private passiveMood(dt: number) {
    if (this.spills.length) this.mood(-0.16 * this.spills.length * dt);
    if (this.goBacks.length > GOBACK_OVERFLOW) {
      this.mood(-0.2 * dt);
      if (!this.overflowWarned) {
        this.overflowWarned = true;
        this.announce('고객서비스 데스크에 되돌림 상품이 넘쳤어요. 누군가 살아있는 랍스터까지 넣어뒀습니다.', true);
        this.note('되돌림 상품 바구니가 넘쳤어요. 진열 담당을 데스크로 보내세요.', 'bad');
        this.sound('alert');
      }
    } else if (this.goBacks.length < 8) this.overflowWarned = false;
    if (this.bay <= 0) {
      this.mood(-0.25 * dt);
      this.noCartWarned -= dt;
      if (this.noCartWarned <= 0) {
        this.noCartWarned = 25;
        this.note('카트 보관대가 비었어요. 카트 담당을 보내세요.', 'bad');
        this.pop(2, 14.4, '카트가 없어요!', '#ff8a70', true);
        this.sound('alert');
      }
    }
    this.ambientPa -= dt;
    if (this.ambientPa <= 0 && this.pa.age > 10) {
      this.ambientPa = rand(20, 30);
      this.announce(pick(MUZAK_PA), false);
    }
  }

  private stepWalk(w: Walker, dt: number, speed: number): boolean {
    w.moving = false;
    if (w.bubble && (w.bubble.t -= dt) <= 0) w.bubble = null;
    let move = speed * dt;
    while (move > 0 && w.path.length) {
      const t = w.path[0];
      const d = dist(w, t);
      if (d <= move) {
        w.x = t.x;
        w.y = t.y;
        move -= d;
        w.path.shift();
      } else {
        const nx = (t.x - w.x) / d;
        const ny = (t.y - w.y) / d;
        w.x += nx * move;
        w.y += ny * move;
        const k = Math.min(1, dt * 11);
        w.hx += (nx - w.hx) * k;
        w.hy += (ny - w.hy) * k;
        move = 0;
      }
      w.moving = true;
    }
    if (w.moving) w.walk += dt * speed * 3.4;
    return w.path.length === 0;
  }

  private face(w: Walker, x: number, y: number) {
    const d = Math.hypot(x, y) || 1;
    w.hx += (x / d - w.hx) * 0.18;
    w.hy += (y / d - w.hy) * 0.18;
  }

  // ------------------------------------------------------------------ customers

  private spawnArrivals(dt: number) {
    this.rushLeft = Math.max(0, this.rushLeft - dt);
    if (this.time > LAST_ARRIVAL || this.customers.length > 46) return;
    this.nextArrival -= dt;
    if (this.nextArrival > 0) return;
    let every = PHASES[this.phase].interval / this.def.rate;
    if (this.rushLeft > 0) every /= 1.7;
    if (this.satisfaction < 45) every *= 1.25;
    this.nextArrival = Math.max(0.55, every * rand(0.7, 1.3));
    this.spawnCustomer();
  }

  private spawnCustomer() {
    const kind = pick(CUSTOMER_KINDS);
    const free = PARKING_X.map((_, i) => i).filter((i) => !this.cars.some((c) => c.slot === i));
    const slot = free.length ? pick(free) : -1;
    const n = Math.floor(rand(kind.items[0], kind.items[1] + 1));
    const weights = DEPT_IDS.map((d) => this.def.demand[d] ?? 1);
    const total = weights.reduce((a, b) => a + b, 0);
    const list: Dept[] = Array.from({ length: n }, () => {
      let r = Math.random() * total;
      return DEPT_IDS.find((_, i) => (r -= weights[i]) <= 0) ?? 'dry';
    });
    // Shop department by department, in a random order, like a person with a mostly organized list.
    const order = [...DEPT_IDS].sort(() => Math.random() - 0.5);
    list.sort((a, b) => order.indexOf(a) - order.indexOf(b));
    const c: Customer = {
      ...walker(slot >= 0 ? PARKING_X[slot] : -0.8, slot >= 0 ? 19.5 : 18.2), id: this.uid++, kind: kind.kind, look: makeLook(),
      state: slot >= 0 ? 'drive' : 'enter', list, basket: [], hasCart: false, mood: 86, patience: kind.patience * (this.rushLeft > 0 ? 0.72 : 1),
      speed: 2.15 * kind.speed * rand(0.92, 1.1), timer: 0, wait: 0, lane: -1, scanned: 0, slot, corral: 0, greeted: false, angry: false, slip: 0,
      lazy: Math.random() < 0.2,
    };
    if (slot >= 0) this.cars.push({ slot, color: pick(CARS), phase: 'in', t: 0, owner: c.id });
    else this.go(c, 4.3 + Math.random() * 1.3, 14.4, false);
    this.customers.push(c);
  }

  private go(w: Walker, x: number, y: number, crew: boolean) { w.path = findPath(w, { x, y }, crew); }

  private nextStop(c: Customer) {
    if (c.list.length) {
      const near = [...STANDS[c.list[0]]].sort((a, b) => dist(a, c) - dist(b, c));
      const p = c.list.length > 1 && c.basket.length && c.basket[c.basket.length - 1].dept === c.list[0] ? pick(near.slice(0, 3)) : pick(near);
      c.state = 'walk';
      this.go(c, p.x + rand(-0.12, 0.12), p.y + rand(-0.3, 0.3), false);
      return;
    }
    if (!c.basket.length) {
      this.leave(c, false);
      return;
    }
    c.lane = this.chooseLane(c);
    c.state = 'toLane';
    if (c.lane === 4) this.go(c, 15.5, 9.2, false);
    else this.go(c, LANE_X[c.lane] + 1.5, 8.7, false);
  }

  private laneOpen(l: Lane): boolean {
    const crew = l.cashier !== null ? this.crew.find((c) => c.id === l.cashier) : undefined;
    return !!crew;
  }

  private chooseLane(c: Customer): number {
    let best = -1;
    let score = Infinity;
    for (const l of this.lanes) {
      if (!this.laneOpen(l)) continue;
      const inbound = this.customers.filter((o) => o.state === 'toLane' && o.lane === l.id).length;
      const s = (l.queue.length + inbound * 0.8) * (l.bagger !== null ? 0.62 : 1) + (l.checkId !== null ? 1 : 0);
      if (s < score) { score = s; best = l.id; }
    }
    if (this.kiosks.length && c.basket.length <= 6) {
      const inbound = this.customers.filter((o) => o.state === 'toLane' && o.lane === 4).length;
      const busy = this.kiosks.filter((k) => k.customer !== null).length;
      const s = ((this.kioskQueue.length + inbound + busy) / this.kiosks.length) * 1.3;
      if (s <= score) return 4;
    }
    if (best >= 0) return best;
    return [...this.lanes].sort((a, b) => a.queue.length - b.queue.length)[0].id;
  }

  private queueSpot(lane: number, i: number): Pt {
    if (lane === 4) return i < 2 ? { x: 15.5, y: 9.5 - i * 0.75 } : { x: 14.6 - ((i - 2) % 7) * 0.7, y: 8.75 + Math.floor((i - 2) / 7) * 0.5 };
    const x = LANE_X[lane] + 1.5;
    if (i < 5) return { x, y: 12.15 - i * 0.78 };
    return { x: x - 0.1 + ((i - 5) % 4) * 0.55, y: 8.55 - Math.floor((i - 5) / 4) * 0.5 };
  }

  private leave(c: Customer, angry: boolean) {
    for (const l of this.lanes) {
      const i = l.queue.indexOf(c.id);
      if (i >= 0) {
        l.queue.splice(i, 1);
        if (i === 0 && l.checkId !== null) this.finishEvent(l.checkId, false);
      }
    }
    this.kioskQueue = this.kioskQueue.filter((id) => id !== c.id);
    this.kiosks.forEach((k) => { if (k.customer === c.id) k.customer = null; });
    if (angry && !c.angry) {
      c.angry = true;
      this.stats.stormed++;
      this.mood(-3.2);
      const items = c.basket.length;
      this.addGoBacks(c.basket.map((b) => b.dept));
      c.basket = [];
      this.say(c, pick(LINES.storm), 'mad', 3.4);
      this.pop(c.x, c.y, items ? `Walked out! ${items} go-backs` : '그냥 나가버렸어요!', '#ff8a70');
      this.note(`${c.kind} walked out${items ? ` and dumped ${items} items` : ''}`, 'bad');
      this.sound('bad');
    }
    c.state = 'leave';
    c.corral = this.corrals[0] <= this.corrals[1] ? 0 : 1;
    if (c.slot >= 0 && Math.random() < 0.6) c.corral = Math.abs(PARKING_X[c.slot] - CORRALS[0].x) < Math.abs(PARKING_X[c.slot] - CORRALS[1].x) ? 0 : 1;
    if (!c.hasCart) this.toCar(c);
    else if (c.lazy) this.go(c, rand(2, 17), rand(17, 18.9), false);
    else this.go(c, CORRALS[c.corral].x + rand(-0.3, 0.3), CORRALS[c.corral].y - 0.35, false);
  }

  private toCar(c: Customer) {
    c.state = 'toCar';
    if (c.slot >= 0) this.go(c, PARKING_X[c.slot], 19.5, false);
    else this.go(c, 0.2, 18.2, false);
  }

  private addGoBacks(items: Dept[]) {
    this.goBacks.push(...items);
    if (this.goBacks.length > GOBACK_CAP) this.goBacks.length = GOBACK_CAP;
  }

  private updateCustomer(c: Customer, dt: number) {
    c.slip = Math.max(0, c.slip - dt);
    let speed = c.speed;
    if (this.rushLeft > 0) speed *= 1.1;
    if (c.angry) speed *= 1.35;
    const wet = c.y < 15 && this.spills.some((s) => Math.abs(s.x - c.x) < 0.75 && Math.abs(s.y - c.y) < 0.75);
    if (wet && c.moving) {
      speed *= 0.4;
      c.mood -= 7 * dt;
      if (c.slip <= 0 && Math.random() < dt * 0.9) {
        c.slip = 1.1;
        c.mood -= 5;
        this.say(c, pick(LINES.slip), 'mad', 1.6);
      }
    }
    if (c.slip > 0.6) speed = 0;
    const arrived = this.stepWalk(c, dt, speed);

    switch (c.state) {
      case 'drive':
        break;
      case 'enter':
        if (arrived) { c.state = 'cart'; c.timer = 0; }
        break;
      case 'cart':
        this.face(c, -1, 0);
        if (this.bay > 0) {
          this.bay--;
          c.hasCart = true;
          this.nextStop(c);
        } else {
          c.mood -= (3.4 * dt) / c.patience;
          if (!c.bubble && Math.random() < dt * 0.5) this.say(c, pick(LINES.noCart), 'mad');
          if (c.mood < 34) this.leave(c, true);
        }
        break;
      case 'walk':
        if (!c.bubble && Math.random() < dt * 0.02) this.say(c, pick(LINES.browse), 'think');
        if (arrived) { c.state = 'pick'; c.timer = rand(0.7, 1.5); }
        break;
      case 'pick': {
        const dept = c.list[0];
        this.face(c, dept === 'bakery' || dept === 'dairy' ? 0 : c.x % 3 > 1.5 ? 1 : -1, dept === 'bakery' || dept === 'dairy' ? -1 : 0);
        c.timer -= dt;
        if (c.timer > 0) break;
        c.list.shift();
        if (this.stock[dept] >= 1) {
          this.stock[dept] -= 1;
          const [lo, hi] = DEPTS[dept].price;
          c.basket.push({ dept, price: Math.round(rand(lo, hi) * 100) / 100 });
          this.burst(c.x, c.y, [DEPTS[dept].color, '#fff'], 3, 22, 0.5);
        } else {
          c.mood -= 13;
          this.mood(-0.7);
          this.say(c, `No ${DEPTS[dept].units}?!`, 'mad');
          this.pop(c.x, c.y, '재고 없음', '#ff8a70');
        }
        this.nextStop(c);
        break;
      }
      case 'toLane': {
        if (!arrived) break;
        c.lane = this.chooseLane(c);
        // The classic: abandon something at the last second.
        if (c.basket.length > 2 && Math.random() < 0.3) {
          const i = Math.floor(Math.random() * c.basket.length);
          const [item] = c.basket.splice(i, 1);
          this.addGoBacks([item.dept]);
          this.pop(c.x, c.y, '생각이 바뀌었대요', '#ffd98a');
        }
        c.state = 'queue';
        c.wait = 0;
        if (c.lane === 4) this.kioskQueue.push(c.id);
        else this.lanes[c.lane].queue.push(c.id);
        break;
      }
      case 'queue': {
        const q = c.lane === 4 ? this.kioskQueue : this.lanes[c.lane].queue;
        const i = q.indexOf(c.id);
        const spot = this.queueSpot(c.lane, Math.max(0, i));
        if (dist(c, spot) > 0.06) c.path = dist(c, spot) > 3.2 ? (c.path.length ? c.path : findPath(c, spot, false)) : [spot];
        else this.face(c, 0, 1);
        const atPay = c.lane < 4 && i === 0 && c.scanned > 0;
        if (!atPay) {
          c.wait += dt;
          if (c.wait > 4) c.mood -= (1.9 * dt) / c.patience;
          if (!c.bubble && c.wait > 9 && Math.random() < dt * 0.12) this.say(c, pick(LINES.line), c.mood < 45 ? 'mad' : 'think');
          if (c.mood < 14) { this.leave(c, true); break; }
          // Defect to a much better line.
          if (i > 0 && Math.random() < dt * 0.6) {
            const alt = this.chooseLane(c);
            const altLen = alt === 4 ? this.kioskQueue.length : this.lanes[alt].queue.length;
            const dead = c.lane < 4 && !this.laneOpen(this.lanes[c.lane]);
            if (alt !== c.lane && (altLen < i - 1 || (dead && (alt === 4 || this.laneOpen(this.lanes[alt]))))) {
              q.splice(i, 1);
              c.lane = alt;
              c.path = [];
              (alt === 4 ? this.kioskQueue : this.lanes[alt].queue).push(c.id);
            }
          } else if (i === 0 && c.lane < 4 && !this.laneOpen(this.lanes[c.lane]) && Math.random() < dt) {
            const alt = this.chooseLane(c);
            if (alt === 4 || this.laneOpen(this.lanes[alt])) {
              q.shift();
              c.lane = alt;
              c.path = [];
              (alt === 4 ? this.kioskQueue : this.lanes[alt].queue).push(c.id);
            }
          }
        }
        break;
      }
      case 'kiosk':
        break;
      case 'leave':
        if (arrived) {
          if (c.hasCart) {
            c.hasCart = false;
            if (c.lazy || this.corrals[c.corral] >= CORRAL_CAP) this.strays.push({ x: c.x, y: Math.min(c.y, 18.9), a: Math.floor(Math.random() * 2) });
            else this.corrals[c.corral]++;
          }
          this.toCar(c);
        }
        break;
      case 'toCar':
        if (arrived) {
          c.state = 'gone';
          const car = this.cars.find((k) => k.owner === c.id);
          if (car) { car.phase = 'out'; car.t = 0; }
        }
        break;
      case 'gone':
        break;
    }
  }

  private pay(c: Customer, method: 'lane' | 'kiosk', x: number, y: number, charm = 0, bagged = false) {
    const total = c.basket.reduce((a, b) => a + b.price, 0);
    this.stats.revenue += total;
    this.stats.gross += total * MARGIN;
    this.bank += total * MARGIN;
    this.stats.served++;
    this.stats.waitSum += c.wait;
    this.stats.waitCount++;
    this.recentWaits.push(c.wait);
    if (this.recentWaits.length > 8) this.recentWaits.shift();
    c.mood = clamp(c.mood + (c.wait < 8 ? 8 : 0) + (bagged ? 7 : 0) + charm - (method === 'kiosk' ? 2 : 0), 0, 100);
    this.satisfaction = clamp(this.satisfaction + (c.mood - this.satisfaction) * 0.07, 0, 100);
    this.pop(x, y, `+${money(total)}`, '#b8f59a', total > 90);
    this.burst(x, y, ['#ffd447', '#fff2b0', '#7ddc6a'], 8, 26);
    this.sound('chaching');
    if (Math.random() < 0.3) this.say(c, c.mood > 70 ? pick(LINES.happy) : '드디어.', 'talk');
    this.leave(c, false);
  }

  private updateLanes(dt: number) {
    for (const l of this.lanes) {
      l.flash = Math.max(0, l.flash - dt * 5);
      const cashier = l.cashier !== null ? this.crew.find((c) => c.id === l.cashier) : undefined;
      const bagger = l.bagger !== null ? this.crew.find((c) => c.id === l.bagger) : undefined;
      if (l.cashier !== null && !cashier) l.cashier = null;
      if (cashier) cashier.working = false;
      if (bagger) bagger.working = false;
      const front = this.customers.find((c) => c.id === l.queue[0]);
      if (!front || dist(front, this.queueSpot(l.id, 0)) > 0.3) continue;
      if (!cashier || !this.atPost(cashier) || l.checkId !== null) {
        if (l.checkId !== null) front.mood -= dt * 0.8;
        continue;
      }
      const bagging = !!bagger && this.atPost(bagger);
      const rate = 0.95 * this.skill(cashier, 'cashier') * (bagging ? 1 + this.skill(bagger, 'bagger') : 1);
      const before = Math.floor(front.scanned);
      front.scanned += rate * dt;
      cashier.working = true;
      if (bagger && bagging) bagger.working = true;
      if (Math.floor(front.scanned) > before) {
        l.flash = 1;
        this.sound('beep');
        this.gainXp(cashier, 1);
        if (bagger && bagging) this.gainXp(bagger, 1);
      }
      if (front.scanned >= front.basket.length + 0.6) {
        this.pay(front, 'lane', l.lx + 1.2, 12.4, TRAIT_BY_NAME[cashier.trait]?.mood ?? 0, bagging);
      }
    }
  }

  private syncKiosks() {
    const n = this.upgrades.sco * 2;
    while (this.kiosks.length < n) {
      const k = KIOSKS[this.kiosks.length];
      this.kiosks.push({ x: k.tile.x + 0.5, y: k.tile.y + 0.5, stand: k.stand, customer: null });
    }
  }

  private updateKiosks(dt: number) {
    for (const k of this.kiosks) {
      if (k.customer === null) {
        const id = this.kioskQueue[0];
        const c = id !== undefined ? this.customers.find((o) => o.id === id) : undefined;
        if (id !== undefined && !c) this.kioskQueue.shift();
        if (c && dist(c, this.queueSpot(4, 0)) < 1) {
          this.kioskQueue.shift();
          k.customer = c.id;
          c.state = 'kiosk';
          c.path = [{ x: 15.5, y: 9.9 }, { x: 15.5, y: k.stand.y }, k.stand];
          c.scanned = 0;
        }
        continue;
      }
      const c = this.customers.find((o) => o.id === k.customer);
      if (!c) { k.customer = null; continue; }
      if (c.path.length) continue;
      this.face(c, k.x - c.x, 0);
      const before = Math.floor(c.scanned);
      c.scanned += 0.52 * dt;
      if (Math.floor(c.scanned) > before) this.sound('beep');
      if (!c.bubble && Math.random() < dt * 0.05) this.say(c, pick(LINES.sco), 'talk', 1.8);
      if (c.scanned >= c.basket.length + 0.8) {
        k.customer = null;
        this.pay(c, 'kiosk', k.x, k.y);
      }
    }
  }

  // ------------------------------------------------------------------ vehicles

  private updateCars(dt: number) {
    for (const car of this.cars) {
      if (car.phase === 'parked') continue;
      car.t += dt / 2.6;
      if (car.t < 1) continue;
      if (car.phase === 'in') {
        car.phase = 'parked';
        const c = this.customers.find((o) => o.id === car.owner);
        if (c) {
          c.state = 'enter';
          this.go(c, 4.3 + Math.random() * 1.3, 14.4, false);
        }
      } else car.owner = -1;
    }
    this.cars = this.cars.filter((c) => c.owner !== -1);
  }

  private updateTruck(dt: number) {
    const t = this.truck;
    if (!t) return;
    t.t += dt;
    if (t.phase === 'in' && t.t > 2.2) {
      this.truck = { phase: 'docked', t: 0 };
      this.shake = 0.5;
      const n = this.shift >= 3 ? 4 : 3;
      for (let i = 0; i < n; i++) this.pallets.push({ id: this.uid++, x: 21.6 + (i % 2) * 1.2, y: 1.7 + Math.floor(i / 2) * 1.2, units: 16, crew: null });
      this.pop(23, 2.5, `${n} pallets in!`, '#ffe08a', true);
      this.burst(23, 2.5, ['#d8b98a', '#a88558'], 14);
    } else if (t.phase === 'docked' && t.t > 26) this.truck = { phase: 'out', t: 0 };
    else if (t.phase === 'out' && t.t > 2.2) this.truck = null;
  }

  private updateCurb(dt: number) {
    const staged = this.orders.some((o) => o.state === 'staged');
    if (!this.curb && staged) this.curb = { phase: 'in', t: 0, color: pick(CARS) };
    const c = this.curb;
    if (!c) return;
    c.t += dt;
    if (c.phase === 'in' && c.t > 1.8) { this.curb = { ...c, phase: 'wait', t: 0 }; this.sound('honk'); }
    else if (c.phase === 'wait') {
      const o = this.orders.find((x) => x.state === 'staged' && x.stagedFor > 2);
      if (c.t > 1.6 && o) {
        o.state = 'done';
        c.t = 0;
        this.pop(18.6, 15.6, '고마워요! 트렁크 열었어요', '#cfe9ff');
        this.burst(18.6, 16, ['#cfe9ff', '#fff'], 5);
      } else if (!staged && c.t > 2) this.curb = { ...c, phase: 'out', t: 0 };
    } else if (c.phase === 'out' && c.t > 1.8) this.curb = null;
    this.orders = this.orders.filter((o) => o.state !== 'done');
  }

  // ------------------------------------------------------------------ online orders

  private addOrder() {
    const n = Math.floor(rand(3, 6));
    const items = Array.from({ length: n }, () => pick(DEPT_IDS)).sort();
    const total = 40 + n * 2.5 + this.upgrades.staging * 14 - Math.min(8, this.shift);
    this.orders.push({
      id: this.uid++, customer: pick(['Dana', 'Priya', 'Marcus', 'Yuki', 'Lou', 'Tess', 'Omar', 'Bea', 'Gus', 'Inez', 'Kofi', 'Wren']), items, picked: 0,
      timeLeft: total, total, value: Math.round((n * rand(13, 19) + 12) * 100) / 100, state: 'open', crew: null, late: false, stagedFor: 0,
    });
  }

  private updateOrders(dt: number) {
    if (this.time > this.nextOrder && this.time < LAST_ARRIVAL - 8) {
      this.addOrder();
      this.nextOrder = this.time + rand(20, 27) / this.def.rate;
      this.pop(18.5, 11, '새 온라인 주문', '#cfe9ff');
      this.sound('pop');
    }
    for (const o of this.orders) {
      if (o.state === 'staged') { o.stagedFor += dt; continue; }
      o.timeLeft -= dt;
      if (o.timeLeft <= 0 && !o.late) {
        o.late = true;
        this.stats.late++;
        this.mood(-3);
        this.note(`${o.customer}’s pickup order is late`, 'bad');
        this.pop(18.5, 11.5, '주문 지연!', '#ff8a70', true);
        this.sound('bad');
      }
      if (o.timeLeft < -30) {
        o.state = 'done';
        this.crew.forEach((c) => { if (c.job?.k === 'order' && c.job.id === o.id) this.endJob(c); });
        this.addGoBacks(o.items.slice(0, o.picked));
        this.note(`${o.customer} cancelled their order`, 'bad');
      }
    }
    this.orders = this.orders.filter((o) => o.state !== 'done');
  }

  // ------------------------------------------------------------------ crew

  private skill(c: Crew, role: Role): number {
    const t = TRAIT_BY_NAME[c.trait];
    let s = c.speed * (1 + (c.level - 1) * 0.07) * (t?.all ?? 1);
    if (t?.role === role) s *= t.mult ?? 1;
    if (t?.nightOwl && this.phase >= 2) s *= 1.3;
    if (c.stamina < 25) s *= 0.65;
    if (this.buzz > 0 || (t?.coffee && this.coffee > 0)) s *= 1.5;
    return s;
  }

  private gainXp(c: Crew, n: number) {
    c.xp += n;
    const need = 40 + c.level * 35;
    if (c.xp < need || c.level >= 9) return;
    c.xp -= need;
    c.level++;
    c.wage += 1;
    this.pop(c.x, c.y, `${c.name.split(' ')[0]} 레벨 ${c.level} 달성!`, '#ffe27a', true);
    this.burst(c.x, c.y, ['#ffe27a', '#ff9f5a', '#8fe388', '#8fd0ff'], 22, 34);
    this.note(`${c.name} 레벨 ${c.level} 달성`, 'good');
    this.sound('levelup');
  }

  private atPost(c: Crew): boolean { return c.job?.k === 'post' && c.path.length === 0; }

  private postSpot(role: Role, lane: number): Pt {
    return role === 'cashier' ? { x: LANE_X[lane] + 0.22, y: 12.0 } : { x: LANE_X[lane] + 0.55, y: 13.35 };
  }

  /** Cleanly drops whatever the crew member was doing, returning goods to the world. */
  private endJob(c: Crew) {
    const j = c.job;
    if (j?.k === 'post') {
      const l = this.lanes[j.lane];
      if (l.cashier === c.id) l.cashier = null;
      if (l.bagger === c.id) l.bagger = null;
    } else if (j?.k === 'spill') this.spills.forEach((s) => { if (s.crew === c.id) s.crew = null; });
    else if (j?.k === 'gobacks' && j.items.length) this.addGoBacks(j.items);
    else if (j?.k === 'pallet') this.pallets.forEach((p) => { if (p.crew === c.id) p.crew = null; });
    else if (j?.k === 'order') this.orders.forEach((o) => { if (o.crew === c.id) o.crew = null; });
    else if (j?.k === 'carts' && j.count) {
      for (let i = 0; i < j.count; i++) this.strays.push({ x: rand(3, 16), y: rand(16.8, 18.8), a: i % 2 });
    }
    c.job = null;
    c.dispatched = false;
    c.path = [];
    c.timer = 0;
    c.working = false;
  }

  private startJob(c: Crew, job: Crew['job']) {
    c.job = job;
    c.timer = 0;
    if (!job) return;
    switch (job.k) {
      case 'post': { const p = this.postSpot(c.role, job.lane); this.go(c, p.x, p.y, true); break; }
      case 'spill': {
        const s = this.spills.find((x) => x.id === job.id);
        if (s) { s.crew = c.id; this.go(c, s.x + 0.45, s.y - 0.25, true); }
        break;
      }
      case 'restock': this.go(c, 21.4 + rand(0, 0.8), 4.4 + rand(0, 0.7), true); break;
      case 'gobacks': this.go(c, rand(0.7, 2.5), 13.4, true); break;
      case 'pallet': {
        const p = this.pallets.find((x) => x.id === job.id);
        if (p) { p.crew = c.id; this.go(c, p.x + 0.1, p.y + 0.75, true); }
        break;
      }
      case 'carts': this.goSource(c, job.source); break;
      case 'order': {
        const o = this.orders.find((x) => x.id === job.id);
        if (!o) break;
        o.crew = c.id;
        if (job.stage === 'stage') this.go(c, 18.6, rand(10.6, 13.4), true);
        else this.goDept(c, o.items[o.picked]);
        break;
      }
      case 'break': { const p = BREAK_SPOTS[c.id % BREAK_SPOTS.length]; this.go(c, p.x, p.y, true); break; }
    }
  }

  private goDept(c: Crew, d: Dept) {
    const p = [...STANDS[d]].sort((a, b) => dist(a, c) - dist(b, c))[Math.floor(Math.random() * 4)];
    this.go(c, p.x, p.y, true);
  }

  private goSource(c: Crew, source: number) {
    if (source < 2) this.go(c, CORRALS[source].x, CORRALS[source].y - 0.2, true);
    else {
      const s = [...this.strays].sort((a, b) => dist(a, c) - dist(b, c))[0];
      if (s) this.go(c, s.x + 0.3, s.y, true);
    }
  }

  private cartSource(c: Pt): number {
    if (this.strays.length >= 3 || (this.strays.length && !this.corrals[0] && !this.corrals[1])) return 2;
    if (!this.corrals[0] && !this.corrals[1]) return -1;
    if (Math.abs(this.corrals[0] - this.corrals[1]) < 3) return dist(c, CORRALS[0]) < dist(c, CORRALS[1]) === this.corrals[0] > 0 ? 0 : this.corrals[1] ? 1 : 0;
    return this.corrals[0] > this.corrals[1] ? 0 : 1;
  }

  private stockerJob(c: Crew): Crew['job'] {
    const claimed = (d: Dept) => this.crew.filter((o) => o !== c && o.job?.k === 'restock' && o.job.dept === d).length;
    const ratio = (d: Dept) => this.stock[d] / DEPTS[d].max + claimed(d) * 0.35;
    const lowest = [...DEPT_IDS].sort((a, b) => ratio(a) - ratio(b))[0];
    const restock = (dept: Dept): Crew['job'] => ({ k: 'restock', dept, stage: 'fetch', amount: 0 });
    const spill = this.spills.find((s) => s.crew === null);
    if (spill) return { k: 'spill', id: spill.id };
    const pallet = this.pallets.find((p) => p.crew === null && p.units > 0);
    const deskBusy = this.crew.some((o) => o !== c && o.job?.k === 'gobacks' && o.job.stage === 'load');
    if (c.focus === 'service' && this.goBacks.length && !deskBusy) return { k: 'gobacks', stage: 'load', items: [] };
    if (c.focus === 'dock' && pallet) return { k: 'pallet', id: pallet.id, stage: 'load', dept: lowest };
    const f = DEPT_IDS.find((d) => d === c.focus);
    if (f && ratio(f) < 0.8) return restock(f);
    if (this.goBacks.length >= 11 && !deskBusy) return { k: 'gobacks', stage: 'load', items: [] };
    if (ratio(lowest) < 0.3) return pallet ? { k: 'pallet', id: pallet.id, stage: 'load', dept: lowest } : restock(lowest);
    if (pallet) return { k: 'pallet', id: pallet.id, stage: 'load', dept: lowest };
    if (this.goBacks.length >= 4 && !deskBusy) return { k: 'gobacks', stage: 'load', items: [] };
    if (ratio(lowest) < 0.78) return restock(lowest);
    if (this.goBacks.length && !deskBusy) return { k: 'gobacks', stage: 'load', items: [] };
    return null;
  }

  private pickJob(c: Crew): Crew['job'] {
    switch (c.role) {
      case 'cashier': {
        const want = c.focus?.startsWith('lane') ? this.lanes[Number(c.focus.slice(4))] : undefined;
        const l = want && want.cashier === null ? want : [...this.lanes].filter((x) => x.cashier === null).sort((a, b) => b.queue.length - a.queue.length || a.id - b.id)[0];
        if (!l) return null;
        l.cashier = c.id;
        return { k: 'post', lane: l.id };
      }
      case 'bagger': {
        const want = c.focus?.startsWith('lane') ? this.lanes[Number(c.focus.slice(4))] : undefined;
        const l = want && want.bagger === null ? want : [...this.lanes].filter((x) => x.bagger === null && x.cashier !== null).sort((a, b) => b.queue.length - a.queue.length)[0];
        if (!l) return null;
        l.bagger = c.id;
        return { k: 'post', lane: l.id };
      }
      case 'shopper': {
        const o = this.orders.filter((x) => x.state === 'open' && x.crew === null).sort((a, b) => a.timeLeft - b.timeLeft)[0];
        return o ? { k: 'order', id: o.id, stage: o.picked >= o.items.length ? 'stage' : 'pick' } : null;
      }
      case 'stocker': return this.stockerJob(c);
      case 'carts': {
        // Wait for a worthwhile train unless the bay is running low.
        const s = this.corralTotal >= 4 || this.bay < 9 ? this.cartSource(c) : -1;
        return s >= 0 ? { k: 'carts', stage: 'collect', source: s, count: 0 } : null;
      }
    }
  }

  private updateCrew(c: Crew, dt: number) {
    const t = TRAIT_BY_NAME[c.trait];
    let v = 2.75 * Math.min(1.9, this.skill(c, c.role));
    if (c.job?.k === 'carts' && this.upgrades.motor) v *= 1.45;
    const arrived = this.stepWalk(c, dt, v);
    const job = c.job;
    const busy = !!job && job.k !== 'break' && (c.moving || c.working || job.k !== 'post');
    if (job?.k === 'break') {
      if (arrived) {
        c.stamina = Math.min(100, c.stamina + 6.5 * dt);
        c.working = true;
        this.face(c, 0, 1);
      }
      c.status = arrived ? '휴식 중' : '휴식하러 이동';
      if (c.stamina >= (c.dispatched ? 100 : 72)) { this.endJob(c); this.say(c, '복귀!', 'talk', 1.4); }
      return;
    }
    c.stamina = clamp(c.stamina - (busy ? 0.72 : 0.12) * (t?.drain ?? 1) * dt, 0, 100);
    if (c.stamina <= 0) {
      this.endJob(c);
      this.startJob(c, { k: 'break' });
      this.say(c, '5분만 쉴게요', 'mad');
      this.note(`${c.name} is worn out and took a break`, 'bad');
      return;
    }
    if (c.stamina < 25 && !c.bubble && Math.random() < dt * 0.12) this.say(c, pick(LINES.crewTired), 'think');

    if (!job) {
      c.working = false;
      const next = this.pickJob(c);
      if (next) { this.startJob(c, next); return; }
      c.status = c.role === 'bagger' ? '열린 계산대 필요' : c.role === 'cashier' ? '모든 계산대 근무 중' : '할 일 찾는 중';
      c.timer -= dt;
      if (arrived && c.timer <= 0) {
        c.timer = rand(2.5, 5);
        const home: Record<Role, Pt> = { cashier: { x: 9, y: 9.2 }, bagger: { x: 9, y: 13.6 }, shopper: { x: 17.6, y: 12 }, stocker: { x: 8, y: 9 }, carts: { x: 5, y: 16.5 } };
        const h = home[c.role];
        this.go(c, h.x + rand(-1, 1), h.y + rand(-0.4, 0.4), true);
        if (Math.random() < 0.25) this.say(c, pick(LINES.crewIdle), 'think');
      }
      return;
    }

    switch (job.k) {
      case 'post': {
        const l = this.lanes[job.lane];
        c.status = `${c.role === 'cashier' ? '계산 중' : '포장 중'} · ${job.lane + 1}번 계산대`;
        if (arrived) this.face(c, c.role === 'cashier' ? 1 : 0, c.role === 'cashier' ? 0 : -1);
        // Baggers follow the work unless pinned to a lane.
        if (c.role === 'bagger' && l.cashier === null && Math.random() < dt) this.endJob(c);
        else if (c.role === 'bagger' && !c.focus && !l.queue.length && Math.random() < dt * 0.5 && this.lanes.some((x) => x.bagger === null && x.cashier !== null && x.queue.length > 1)) this.endJob(c);
        break;
      }
      case 'spill': {
        const s = this.spills.find((x) => x.id === job.id);
        c.status = '바닥 닦는 중';
        if (!s) { this.endJob(c); break; }
        if (!arrived) break;
        c.working = true;
        this.face(c, -1, 0.6);
        s.clean += dt * 0.42 * this.skill(c, 'stocker');
        this.sound('mop');
        if (Math.random() < dt * 9) this.burst(s.x, s.y, ['#d9f3ff', '#ffffff', '#a8dcf5'], 1, 4, 0.7);
        if (s.clean >= 1) {
          this.spills = this.spills.filter((x) => x !== s);
          this.stats.spillsMopped++;
          this.mood(1.6);
          this.pop(s.x, s.y, '닦았어요!', '#a8ecff', true);
          this.burst(s.x, s.y, ['#ffffff', '#a8ecff', '#e8fbff'], 16);
          this.note(`${c.name} mopped Aisle ${s.aisle}`, 'good');
          this.gainXp(c, 12);
          this.events.filter((e) => e.type === 'spill' && e.ref === s.id).forEach((e) => this.finishEvent(e.id, true));
          this.sound('ready');
          this.endJob(c);
        }
        break;
      }
      case 'restock': {
        const d = DEPTS[job.dept];
        c.status = job.stage === 'fetch' ? `${d.name} 창고에서 가져오는 중` : `${d.name} 진열 중`;
        if (!arrived) break;
        c.working = true;
        c.timer += dt * this.skill(c, 'stocker');
        if (job.stage === 'fetch' && c.timer > 0.6) {
          job.stage = 'stock';
          job.amount = 14;
          c.timer = 0;
          this.goDept(c, job.dept);
        } else if (job.stage === 'stock' && c.timer > 0.11) {
          c.timer = 0;
          job.amount--;
          this.stock[job.dept] = Math.min(d.max, this.stock[job.dept] + 1);
          if (job.amount <= 0 || this.stock[job.dept] >= d.max) {
            this.pop(c.x, c.y, `${d.name} stocked`, '#c5f0a4');
            this.gainXp(c, 8);
            this.endJob(c);
          }
        }
        break;
      }
      case 'pallet': {
        const p = this.pallets.find((x) => x.id === job.id);
        c.status = job.stage === 'load' ? '팔레트 하역 중' : `${DEPTS[job.dept].name}으로 재고 이동`;
        if (job.stage === 'load' && !p) { this.endJob(c); break; }
        if (!arrived) break;
        c.working = true;
        c.timer += dt * this.skill(c, 'stocker');
        if (job.stage === 'load' && c.timer > 1) {
          this.pallets = this.pallets.filter((x) => x !== p);
          job.stage = 'stock';
          c.timer = 0;
          this.goDept(c, job.dept);
          this.sound('pop');
        } else if (job.stage === 'stock' && c.timer > 0.9) {
          const d = DEPTS[job.dept];
          this.stock[job.dept] = Math.min(d.max, this.stock[job.dept] + 22);
          this.addBonus(30);
          this.pop(c.x, c.y, `${d.name} +22, +$30 margin`, '#ffe08a', true);
          this.burst(c.x, c.y, [d.color, '#ffe08a'], 14, 24);
          this.gainXp(c, 12);
          this.sound('ready');
          this.endJob(c);
        }
        break;
      }
      case 'gobacks': {
        c.status = job.stage === 'load' ? '되돌림 상품 정리 중' : `되돌림 상품 ${job.items.length}개 반환`;
        if (!arrived) break;
        c.working = true;
        c.timer += dt * this.skill(c, 'stocker');
        if (job.stage === 'load') {
          this.face(c, 0, -1);
          if (c.timer < 0.13) break;
          c.timer = 0;
          const item = this.goBacks.pop();
          if (item) job.items.push(item);
          if (!this.goBacks.length || job.items.length >= 12) {
            if (!job.items.length) { this.endJob(c); break; }
            job.stage = 'return';
            job.items.sort();
            this.goDept(c, job.items[0]);
          }
        } else if (c.timer > 0.5) {
          c.timer = 0;
          const d = job.items[0];
          const n = job.items.filter((x) => x === d).length;
          job.items = job.items.filter((x) => x !== d);
          this.stock[d] = Math.min(DEPTS[d].max, this.stock[d] + n);
          this.stats.goBacksCleared += n;
          this.mood(0.1 * n);
          this.pop(c.x, c.y, `${n} back on shelf`, '#c5f0a4');
          this.gainXp(c, 2 + n);
          if (job.items.length) this.goDept(c, job.items[0]);
          else this.endJob(c);
        }
        break;
      }
      case 'carts': {
        c.status = job.stage === 'collect' ? `Rounding up carts (${job.count})` : `Pushing ${job.count} cart${job.count === 1 ? '' : 's'} in`;
        if (!arrived) break;
        c.working = true;
        c.timer += dt * this.skill(c, 'carts') * (this.upgrades.motor ? 2 : 1);
        if (job.stage === 'collect') {
          if (c.timer < 0.2) break;
          c.timer = 0;
          if (job.source < 2) {
            if (this.corrals[job.source] > 0 && job.count < this.trainCap) { this.corrals[job.source]--; job.count++; this.sound('carts'); break; }
          } else {
            const s = this.strays.filter((x) => dist(x, c) < 0.9)[0];
            if (s && job.count < this.trainCap) { this.strays.splice(this.strays.indexOf(s), 1); job.count++; this.sound('carts'); }
          }
          const more = job.count < this.trainCap ? (this.strays.length ? 2 : this.cartSource(c)) : -1;
          if (more >= 0) { job.source = more; this.goSource(c, more); }
          else if (job.count) { job.stage = 'push'; this.go(c, 4.5, 14.3, true); }
          else this.endJob(c);
        } else {
          const room = Math.max(0, CART_FLEET - this.bay);
          const extra = Math.max(0, job.count - room);
          this.bay = Math.min(CART_FLEET, this.bay + job.count);
          this.stats.cartsReturned += job.count;
          this.pop(3, 14.4, `Carts +${job.count}!`, '#ffc98a', true);
          this.burst(3, 14.4, ['#dfe6ea', '#ffb36b'], 10);
          if (extra) { this.addBonus(extra * 5); this.pop(4.5, 15, `${extra} rival carts, +$${extra * 5}`, '#ffe08a'); }
          this.sound('carts');
          this.gainXp(c, 3 + job.count);
          job.count = 0;
          this.endJob(c);
        }
        break;
      }
      case 'order': {
        const o = this.orders.find((x) => x.id === job.id);
        if (!o) { this.endJob(c); break; }
        c.status = job.stage === 'pick' ? `${o.customer} 주문 피킹 (${o.picked}/${o.items.length})` : `${o.customer} 주문 스테이징`;
        if (!arrived) break;
        if (job.stage === 'stage' && this.orders.filter((x) => x.state === 'staged').length >= this.stagingCap) { c.status = '랙 자리 대기 중'; break; }
        c.working = true;
        c.timer += dt * this.skill(c, 'shopper') * (this.upgrades.zebra ? 2 : 1);
        if (job.stage === 'pick' && c.timer > 1) {
          c.timer = 0;
          const d = o.items[o.picked];
          if (this.stock[d] >= 1) this.stock[d]--;
          else { o.value *= 0.85; this.say(c, `Subbing the ${DEPTS[d].units}`, 'think'); }
          o.picked++;
          this.sound('beep');
          this.burst(c.x, c.y, ['#8fd0ff', '#fff'], 4, 24, 0.5);
          this.gainXp(c, 3);
          if (o.picked >= o.items.length) { job.stage = 'stage'; this.go(c, 18.6, rand(10.6, 13.4), true); }
          else this.goDept(c, o.items[o.picked]);
        } else if (job.stage === 'stage' && c.timer > 0.5) {
          o.state = 'staged';
          const v = o.late ? o.value * 0.6 : o.value;
          this.stats.revenue += v;
          this.stats.onlineRevenue += v;
          this.stats.gross += v * MARGIN;
          this.bank += v * MARGIN;
          if (!o.late) { this.stats.onTime++; this.mood(1.2); }
          this.pop(18.6, 12, o.late ? `Late, +${money(v)}` : `Order ready! +${money(v)}`, o.late ? '#ffd98a' : '#a8dcff', true);
          this.burst(18.8, 12, ['#8fd0ff', '#fff', '#ffe27a'], 12, 28);
          this.sound('ready');
          this.gainXp(c, 8);
          this.endJob(c);
        }
        break;
      }
    }
  }

  private addBonus(n: number) { this.stats.bonus += n; this.bank += n; }

  // ------------------------------------------------------------------ events

  private runScript() {
    while (this.script.some((s) => s.t <= this.time)) {
      const i = this.script.findIndex((s) => s.t <= this.time);
      const [s] = this.script.splice(i, 1);
      if (!this.trigger(s.type)) this.script.push({ t: this.time + 3, type: s.type });
    }
    if (!this.demo && this.time > this.nextRandom && this.time < LAST_ARRIVAL) {
      this.nextRandom = this.time + rand(20, 34) / this.def.rate;
      this.trigger(Math.random() < 0.6 ? 'spill' : 'price');
    }
  }

  private addEvent(type: EventType, x: number, y: number, ttl: number, ref = 0, title = EVENT_COPY[type][0], text = EVENT_COPY[type][1]): GameEvent {
    const e: GameEvent = { id: this.uid++, type, title, text, x, y, age: 0, ttl, acted: false, ref };
    this.events.push(e);
    this.announce(title, true);
    this.note(title, 'info');
    this.sound('alert');
    return e;
  }

  /** Returns false when the event has nowhere to happen yet. */
  trigger(type: EventType): boolean {
    if (this.time > SHIFT_LENGTH - 10) return true;
    switch (type) {
      case 'spill': {
        const used = new Set(this.spills.map((s) => s.aisle));
        const free = AISLES.filter((a) => !used.has(a.n));
        if (this.spills.length >= 3 || !free.length) return true;
        const a = this.stats.spillsTotal === 0 ? AISLES[3] : pick(free);
        const kind = a.dept === 'dairy' || (a.n === 4 && this.stats.spillsTotal === 0) ? 'milk' : pick(['milk', 'pickle', 'sauce', 'soda'] as const);
        const s: Spill = { id: this.uid++, x: a.x + rand(-0.15, 0.15), y: a.y + rand(-0.6, 0.6), kind, aisle: a.n, clean: 0, crew: null };
        this.spills.push(s);
        this.stats.spillsTotal++;
        this.shake = 0.35;
        const text = { milk: '2% 우유 한 통이 0% 용기가 되었습니다.', pickle: '오이 피클 한 병. 냄새가 청과 코너까지 갔어요.', sauce: '마리나라 소스. 보기보다 심각하진 않아요.', soda: '2리터 탄산이 과학경진대회처럼 터졌습니다.' }[kind];
        this.addEvent('spill', s.x, s.y, Infinity, s.id, `Cleanup on Aisle ${a.n}!`, `${text} Shoppers slow down and slip until it’s mopped.`);
        this.burst(s.x, s.y, kind === 'milk' ? ['#fff', '#eef6ff'] : ['#8fae3a', '#d5e07a', '#fff'], 24, 10, 1.3);
        this.sound('splash');
        return true;
      }
      case 'price': {
        const l = this.lanes.find((x) => x.checkId === null && x.queue.length && x.cashier !== null && (this.customers.find((c) => c.id === x.queue[0])?.scanned ?? 0) > 0.4);
        if (!l) return false;
        this.stats.priceChecks++;
        if (this.upgrades.zebra) {
          this.pop(l.lx + 1, 11.5, '스캐너 판독 $3.49', '#a8dcff');
          this.note(`Zebra scanner cleared a price check on Register ${l.id + 1}`, 'good');
          this.sound('ready');
          return true;
        }
        const e = this.addEvent('price', l.lx + 0.8, 11.4, 15, l.id, `Price Check on Register ${l.id + 1}!`);
        l.checkId = e.id;
        return true;
      }
      case 'rush':
        this.rushLeft = 22;
        this.nextArrival = 0.2;
        this.addEvent('rush', 5, 16.3, 22);
        return true;
      case 'truck':
        if (this.truck || this.pallets.length > 2) return false;
        this.truck = { phase: 'in', t: 0 };
        this.addEvent('truck', 22.4, 2.4, 50);
        this.sound('truck');
        return true;
      case 'surge':
        for (let i = 0; i < Math.min(5, 2 + Math.ceil(this.shift / 2)); i++) this.addOrder();
        this.addEvent('surge', 18, 13.4, 45);
        return true;
      case 'corral':
        for (let i = 0; i < 9; i++) this.strays.push({ x: rand(1.5, 18), y: rand(16.7, 18.9), a: i % 2 });
        this.addEvent('corral', 9.5, 17.8, 50);
        this.sound('carts');
        return true;
      case 'dm':
        if (this.inspector) return false;
        this.inspector = { ...walker(0, 18.2), stage: 0, timer: 0, checks: [], schmoozed: false, leaving: false };
        this.go(this.inspector, 4.5, 13.2, false);
        this.addEvent('dm', 4.5, 13, Infinity);
        return true;
    }
  }

  private finishEvent(id: number, good: boolean) {
    const e = this.events.find((x) => x.id === id);
    if (!e) return;
    this.events = this.events.filter((x) => x !== e);
    if (e.type === 'price') {
      const l = this.lanes[e.ref];
      l.checkId = null;
      if (good) { this.pop(e.x, e.y, '가격 승인!', '#ffe27a', true); this.burst(e.x, e.y, ['#ffe27a', '#fff'], 10, 30); this.sound('ready'); }
    }
  }

  private updateEvents(dt: number) {
    for (const e of [...this.events]) {
      e.age += dt;
      if (e.type === 'price') {
        // A bagger runs over to read the shelf tag, which is slower than you deciding.
        const helper = this.lanes[e.ref].bagger !== null;
        if (e.age > (helper ? 9 : e.ttl)) { this.note(`Register ${e.ref + 1} finally found the price`, 'info'); this.finishEvent(e.id, true); }
      } else if (e.type === 'corral' && this.strays.length === 0) {
        this.addBonus(40);
        this.mood(2);
        this.pop(9.5, 17.5, '주차장 정리 완료! +$40', '#ffe08a', true);
        this.note('주차장 카트 정리 완료, +$40', 'good');
        this.sound('ready');
        this.finishEvent(e.id, true);
      } else if (e.type === 'truck' && this.truck?.phase !== 'in' && !this.pallets.length && e.age > 3) {
        this.mood(2);
        this.note('트럭 하역 완료', 'good');
        this.finishEvent(e.id, true);
      } else if (e.type === 'surge' && e.age > 3 && !this.orders.some((o) => o.state === 'open')) this.finishEvent(e.id, true);
      else if (e.type === 'dm' && this.inspector) { e.x = this.inspector.x; e.y = this.inspector.y; }
      else if (e.age > e.ttl) this.finishEvent(e.id, false);
    }
  }

  private nearestCrew(p: Pt, job: (c: Crew) => boolean): Crew | null {
    const score = (c: Crew) => dist(c, p) + (c.role === 'stocker' ? 0 : c.role === 'cashier' ? 26 : c.job ? 8 : 2) + (c.dispatched ? 40 : 0) + (c.stamina < 12 ? 20 : 0);
    return [...this.crew].filter((c) => c.job?.k !== 'break' && job(c)).sort((a, b) => score(a) - score(b))[0] ?? null;
  }

  private dispatch(c: Crew, job: NonNullable<Crew['job']>, line: string) {
    this.endJob(c);
    this.startJob(c, job);
    c.dispatched = true;
    this.say(c, line, 'talk', 1.8);
    this.sound('click');
  }

  actOnEvent(id: number): Crew | null {
    const e = this.events.find((x) => x.id === id);
    if (!e || (e.acted && e.type !== 'spill')) return null;
    switch (e.type) {
      case 'price':
        this.mood(0.6);
        this.finishEvent(id, true);
        return null;
      case 'spill': {
        const s = this.spills.find((x) => x.id === e.ref);
        if (!s) return null;
        if (s.crew !== null) { e.acted = true; return this.crew.find((c) => c.id === s.crew) ?? null; }
        const c = this.nearestCrew(s, (x) => x.job?.k !== 'spill');
        if (!c) { this.pop(s.x, s.y, '모두 휴식 중이에요!', '#ffd98a'); return null; }
        this.dispatch(c, { k: 'spill', id: s.id }, '바로 갈게요! 대걸레 챙길게요');
        e.acted = true;
        return c;
      }
      case 'truck': {
        const p = this.pallets.find((x) => x.crew === null);
        if (!p) { this.pop(22.4, 2.4, '아직 후진 중…', '#ffd98a'); return null; }
        const c = this.nearestCrew(p, (x) => x.job?.k !== 'pallet');
        if (!c) return null;
        const low = [...DEPT_IDS].sort((a, b) => this.stock[a] / DEPTS[a].max - this.stock[b] / DEPTS[b].max)[0];
        this.dispatch(c, { k: 'pallet', id: p.id, stage: 'load', dept: low }, '무릎으로 들어요!');
        e.acted = true;
        return c;
      }
      case 'corral': {
        const c = this.nearestCrew(e, (x) => x.job?.k !== 'carts');
        if (!c || !this.strays.length) return null;
        this.dispatch(c, { k: 'carts', stage: 'collect', source: 2, count: 0 }, '카트야 이리 와');
        e.acted = true;
        return c;
      }
      case 'rush':
        e.acted = true;
        this.customers.forEach((c) => { c.mood = Math.min(100, c.mood + 16); });
        this.mood(1.5);
        for (const c of this.customers.filter((x) => x.y < 15).slice(0, 14)) { this.pop(c.x, c.y, '냠!', '#ffe27a'); this.burst(c.x, c.y, ['#ffb36b', '#ffe27a'], 3, 30, 0.6); }
        this.sound('ready');
        return null;
      case 'surge':
        e.acted = true;
        this.orders.forEach((o) => { if (o.state === 'open' && !o.late) { o.timeLeft += 15; o.total += 15; } });
        this.pop(18.6, 11.4, '+15초', '#a8dcff', true);
        this.sound('ready');
        return null;
      case 'dm':
        e.acted = true;
        if (this.inspector) {
          this.inspector.schmoozed = true;
          this.say(this.inspector, '이거… 오트 밀크인가요? 좋네요', 'talk', 2.6);
        }
        this.sound('pop');
        return null;
    }
  }

  private updateInspector(dt: number) {
    const d = this.inspector;
    if (!d) return;
    const arrived = this.stepWalk(d, dt, 2.7);
    if (!arrived) return;
    if (d.leaving) { this.inspector = null; return; }
    d.timer += dt;
    if (d.timer < 1.3) return;
    d.timer = 0;
    const fill = (x: Dept) => this.stock[x] / DEPTS[x].max;
    const stops: { p: Pt; label: string; ok: () => boolean; good: string; bad: string }[] = [
      { p: { x: 4.4, y: 6 }, label: '카트 준비', ok: () => this.bay >= 5, good: '카트 넉넉', bad: '카트가 어디 있죠?' },
      { p: { x: 8, y: 7.6 }, label: '청과 가득', ok: () => fill('produce') > 0.45, good: '싱싱한 상추', bad: '빈 상자가 보여요' },
      { p: { x: 13.3, y: 1.7 }, label: '바닥 깨끗', ok: () => !this.spills.length, good: '티 하나 없어요', bad: '저거 물웅덩이인가요?' },
      { p: { x: 13.6, y: 9 }, label: '진열 가득', ok: () => DEPT_IDS.every((x) => fill(x) > 0.32), good: '진열이 꽉 찼네요', bad: '진열대가 텅 비었어요' },
      { p: { x: 3.6, y: 13.3 }, label: '줄 짧음', ok: () => this.avgWait < 13, good: '줄이 빨라요', bad: '줄이 너무…' },
      { p: { x: 1, y: 18 }, label: '되돌림 상품 정리됨', ok: () => this.goBacks.length < 10, good: '되돌림 상품 깔끔', bad: '저거 랍스터인가요?' },
    ];
    const s = stops[d.stage];
    const ok = s.ok();
    d.checks.push({ label: s.label, ok });
    this.say(d, ok ? s.good : s.bad, ok ? 'talk' : 'mad', 2);
    this.pop(d.x, d.y, ok ? `✓ ${s.label}` : `✗ ${s.label}`, ok ? '#b8f59a' : '#ff8a70', true);
    this.sound(ok ? 'pop' : 'bad');
    d.stage++;
    this.go(d, s.p.x, s.p.y, false);
    if (d.stage < stops.length) return;
    d.leaving = true;
    const score = d.checks.filter((c) => c.ok).length + (d.schmoozed ? 1 : 0);
    const pass = score >= 4;
    this.stats.dm = pass ? 'pass' : 'fail';
    this.stats.dmScore = Math.min(6, score);
    if (pass) {
      const bonus = 160 + score * 25 + this.shift * 20;
      this.stats.dmBonus += bonus;
      this.bank += bonus;
      this.mood(7);
      this.pop(d.x, d.y - 0.8, `DM approved! +$${bonus}`, '#ffe27a', true);
      this.burst(d.x, d.y, ['#ffe27a', '#ff7a59', '#8fe388', '#8fd0ff'], 40, 40, 1.4);
      this.announce(`The District Manager is impressed. Bonus: $${bonus}. Everyone may exhale.`, false);
      this.note(`DM walk passed ${Math.min(6, score)}/6, +$${bonus}`, 'good');
      this.sound('fanfare');
    } else {
      this.mood(-6);
      this.announce('지역 매니저가 “음”이라고 적고 두 번 밑줄을 그었습니다.', false);
      this.note(`DM walk failed ${score}/6`, 'bad');
      this.sound('bad');
    }
    this.events = this.events.filter((e) => e.type !== 'dm');
  }

  // ------------------------------------------------------------------ player actions

  assignRole(id: number, role: Role, focus: string | null = null) {
    const c = this.crew.find((x) => x.id === id);
    if (!c || this.mode !== 'playing') return;
    if (c.role === role && c.focus === focus && c.job && c.job.k !== 'break' && !c.dispatched) {
      this.say(c, '이미 하고 있어요!', 'talk', 1.3);
      return;
    }
    this.endJob(c);
    c.role = role;
    c.focus = focus;
    // Bump whoever holds the exact post the player asked for.
    if (focus?.startsWith('lane')) {
      const l = this.lanes[Number(focus.slice(4))];
      const holder = this.crew.find((x) => x.id === (role === 'cashier' ? l.cashier : l.bagger));
      if (holder && holder !== c) { holder.focus = null; this.endJob(holder); this.startJobFor(c); }
    }
    this.pop(c.x, c.y, `${ROLE_BY_ID[role].short}!`, '#ffffff', true);
    this.burst(c.x, c.y, [ROLE_BY_ID[role].color, '#fff'], 12, 24);
    this.say(c, pick(['알겠습니다, 사장님', '앞치마 바꿀게요!', '네, 셰프님. 아니, 사장님', '제가 나설 때네요']), 'talk', 1.6);
    this.sound('click');
  }

  private startJobFor(c: Crew) {
    const j = this.pickJob(c);
    if (j) this.startJob(c, j);
  }

  assignZone(id: number, z: Zone) {
    const c = this.crew.find((x) => x.id === id);
    if (!c) return;
    if (z.role === 'break') { this.toggleBreak(id, true); return; }
    let role: Role = z.role;
    if (z.id.startsWith('lane')) {
      const l = this.lanes[Number(z.id.slice(4))];
      if (c.role === 'bagger' ? l.cashier !== null : l.cashier !== null && l.cashier !== id && l.bagger === null) role = 'bagger';
    }
    this.assignRole(id, role, role === 'shopper' || role === 'carts' ? null : z.id);
  }

  toggleBreak(id: number, force = false) {
    const c = this.crew.find((x) => x.id === id);
    if (!c || this.mode !== 'playing') return;
    const onBreak = c.job?.k === 'break';
    if (onBreak && force) return;
    this.endJob(c);
    if (!onBreak) {
      this.startJob(c, { k: 'break' });
      c.dispatched = true;
      this.say(c, '고맙습니다', 'talk', 1.6);
    }
    this.sound('click');
  }

  hire(i: number): boolean {
    const k = this.candidates[i];
    if (!k || this.crew.length >= MAX_CREW || this.bank < k.fee) return false;
    this.bank -= k.fee;
    const count = (r: Role) => this.crew.filter((c) => c.role === r).length;
    // Send the new hire where the store hurts most.
    const role: Role = count('cashier') < 2 ? 'cashier' : count('stocker') < 2 ? 'stocker' : count('bagger') < 2 ? 'bagger' : count('shopper') < 2 ? 'shopper' : 'stocker';
    const c = this.addCrew({ ...k, role, xp: 0, stamina: 100 }, { x: 4.8, y: 16.4 });
    this.say(c, '첫 출근이에요! 휴게실이 어디죠?', 'talk', 3);
    this.pop(c.x, c.y, `${k.name.split(' ')[0]} hired!`, '#ffe27a', true);
    this.burst(c.x, c.y, ['#ffe27a', '#8fe388', '#8fd0ff'], 22, 30);
    this.note(`Hired ${k.name} as ${ROLE_BY_ID[role].name}`, 'good');
    this.candidates.splice(i, 1);
    this.sound('fanfare');
    return true;
  }

  upgradeCost(id: UpgradeId): number | null {
    const u = UPGRADES.find((x) => x.id === id)!;
    return id === 'coffee' ? u.costs[0] : u.costs[this.upgrades[id]] ?? null;
  }

  buy(id: UpgradeId): boolean {
    const cost = this.upgradeCost(id);
    if (cost === null || this.bank < cost) return false;
    if (id === 'coffee') {
      if (this.coffeeCooldown > 0 || this.mode !== 'playing') return false;
      this.coffee = 32;
      this.coffeeCooldown = COFFEE_COOLDOWN;
      for (const c of this.crew) {
        c.stamina = 100;
        if (c.job?.k === 'break') this.endJob(c);
        this.say(c, pick(['우우!', '시간이 보여요', '가자!', '붕붕']), 'talk', 1.8);
        this.burst(c.x, c.y, ['#7a4a26', '#e8c79a', '#fff'], 8, 30);
      }
      this.note('에너지 커피 나왔습니다. 직원들이 진동하고 있어요.', 'good');
    } else {
      this.upgrades[id]++;
      if (id === 'sco') {
        this.syncKiosks();
        const k = this.kiosks.slice(-2);
        k.forEach((q) => { this.burst(q.x, q.y, ['#ffe27a', '#ff7a59', '#8fd0ff', '#8fe388'], 26, 30, 1.2); this.pop(q.x, q.y, '새 셀프 계산대!', '#ffe27a', true); });
      } else if (id === 'staging') {
        this.orders.forEach((o) => { if (o.state === 'open' && !o.late) { o.timeLeft += 14; o.total += 14; } });
        this.burst(19, 12, ['#8fd0ff', '#fff', '#ffe27a'], 30, 30, 1.2);
      } else if (id === 'zebra') {
        [...this.events].filter((e) => e.type === 'price').forEach((e) => this.finishEvent(e.id, true));
      }
      this.note(`Installed ${UPGRADES.find((u) => u.id === id)!.name}`, 'good');
    }
    this.bank -= cost;
    this.sound('fanfare');
    return true;
  }

  /** Tactile direct help: grab one stray cart yourself. */
  grabStray(i: number) {
    const s = this.strays[i];
    if (!s) return;
    this.strays.splice(i, 1);
    if (this.bay < CART_FLEET) { this.bay++; this.pop(s.x, s.y, '카트 +1', '#ffc98a'); }
    else { this.addBonus(5); this.pop(s.x, s.y, '옆 마트 카트, +$5', '#ffe08a'); }
    this.stats.cartsReturned++;
    this.burst(s.x, s.y, ['#dfe6ea', '#ffb36b'], 8);
    this.sound('carts');
  }

  greet(id: number) {
    const c = this.customers.find((x) => x.id === id);
    if (!c) return;
    if (c.greeted) { this.say(c, c.kind, 'talk', 1.6); this.sound('click'); return; }
    c.greeted = true;
    c.mood = Math.min(100, c.mood + 14);
    this.mood(0.25);
    this.say(c, pick(LINES.greet), 'talk', 2);
    this.burst(c.x, c.y, ['#ff8fa8', '#ffd0da'], 7, 34, 0.7);
    this.sound('pop');
  }

  // ------------------------------------------------------------------ end of shift

  private endShift() {
    const s = this.stats;
    this.mood(-0.6 * this.customers.filter((c) => c.state === 'queue' || c.state === 'toLane').length);
    const avgWait = s.waitCount ? s.waitSum / s.waitCount : 0;
    const score =
      clamp((this.satisfaction - 40) / 48, 0, 1) * 38 + clamp(s.revenue / this.goal, 0, 1) * 30 + clamp(1 - (avgWait - 5) / 22, 0, 1) * 12 +
      (this.onTimePct / 100) * 12 + (s.dm === 'pass' ? 8 : 0);
    const stars = score >= 91 ? 5 : score >= 80 ? 4 : score >= 60 ? 3 : score >= 40 ? 2 : 1;
    const newBest = s.revenue > this.best;
    this.best = Math.max(this.best, s.revenue);
    this.report = {
      shift: this.shift, shiftName: this.def.name, stats: { ...s }, profit: this.profit, satisfaction: this.satisfaction, avgWait,
      onTimePct: this.onTimePct, goal: this.goal, stars, newBest, best: this.best,
      verdict: [
        '가게는 기술적으로 아직 서 있습니다.', '본사에서 할 말이 있대요. 아마 여러 마디.', '훌륭해요. 로티세리 치킨들이 경례합니다.',
        '좋은 근무였어요! 휴게실에 케이크가 있어요.', '전설적이에요. 끝 진열대에 당신 이름을 붙인대요.',
      ][stars - 1],
    };
    this.crew.forEach((c) => { c.job = null; c.path = []; });
    this.rollCandidates();
    this.mode = 'report';
    this.sound('shiftEnd');
  }
}
