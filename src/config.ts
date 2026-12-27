import type { Dept, Pt, Role, ShiftDef, Trait, UpgradeId } from './types';

export const SHIFT_LENGTH = 168;
export const PHASES = [
  { name: '아침 오픈', end: 40, interval: 4.6 },
  { name: '점심 러시', end: 82, interval: 3.1 },
  { name: '오후 5시 혼돈', end: 138, interval: 2.35 },
  { name: 'Close', end: SHIFT_LENGTH, interval: 6 },
] as const;
export const LAST_ARRIVAL = 148;
export const CART_FLEET = 24;
export const CORRAL_CAP = 13;
export const GOBACK_CAP = 24;
export const GOBACK_OVERFLOW = 15;
export const MARGIN = 0.45;
export const PAID_HOURS = 6;
export const MAX_CREW = 10;
export const START_BANK = 450;

export const ROLES: { id: Role; name: string; short: string; color: string; dark: string; verb: string }[] = [
  { id: 'cashier', name: '계산원', short: '계산원', color: '#e2492f', dark: '#a52d18', verb: '계산대에서 손님을 받아요' },
  { id: 'bagger', name: '포장 담당', short: '포장 담당', color: '#f2b01e', dark: '#8f6200', verb: '계산대 처리 속도를 두 배로' },
  { id: 'shopper', name: '매장 피커', short: '피커', color: '#2f86c9', dark: '#1b5a8c', verb: '온라인 주문을 골라 담아요' },
  { id: 'stocker', name: '진열 / 되돌림', short: '진열', color: '#2f9a5d', dark: '#1c683c', verb: '진열하고 정리하고 닦아요' },
  { id: 'carts', name: '카트 담당', short: '카트', color: '#ef7a1a', dark: '#a34c05', verb: '카트 보관대를 채워요' },
];
export const ROLE_BY_ID = Object.fromEntries(ROLES.map((r) => [r.id, r])) as Record<Role, (typeof ROLES)[number]>;

export const DEPTS: Record<Dept, { name: string; color: string; max: number; price: [number, number]; units: string }> = {
  produce: { name: '청과', color: '#4c9f3b', max: 44, price: [7, 15], units: 'avocados' },
  bakery: { name: '베이커리', color: '#cc8430', max: 36, price: [8, 17], units: 'bread' },
  dairy: { name: '유제품', color: '#4a90c2', max: 44, price: [8, 16], units: 'milk' },
  frozen: { name: '냉동', color: '#36a9c4', max: 38, price: [11, 21], units: '냉동 피자' },
  dry: { name: '건식품', color: '#c2503f', max: 60, price: [7, 18], units: 'cereal' },
};
export const DEPT_IDS = Object.keys(DEPTS) as Dept[];

const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const col = (x: number, a: number, b: number): Pt[] => range(a, b).map((y) => ({ x, y }));
const row = (y: number, a: number, b: number): Pt[] => range(a, b).map((x) => ({ x, y }));

/** Solid fixture tiles, one entry per 1x1 tile. */
export const FIXTURES: Record<Dept, Pt[]> = {
  produce: [...col(0, 3, 7), ...col(2, 3, 7), ...col(3, 3, 7)],
  bakery: row(0, 1, 6),
  dairy: row(0, 9, 18),
  frozen: [...col(15, 3, 7), ...col(18, 3, 7)],
  dry: [...col(6, 3, 7), ...col(9, 3, 7), ...col(12, 3, 7)],
};
/** Places to stand while grabbing or stocking product. */
export const STANDS: Record<Dept, Pt[]> = {
  produce: [...col(1.5, 3, 7), ...col(4.45, 3, 7)].map((p) => ({ x: p.x, y: p.y + 0.5 })),
  bakery: row(1.5, 1, 6).map((p) => ({ x: p.x + 0.5, y: p.y })),
  dairy: row(1.5, 9, 18).map((p) => ({ x: p.x + 0.5, y: p.y })),
  frozen: [...col(16.5, 3, 7), ...col(17.5, 3, 7), ...col(14.5, 3, 7), ...col(19.4, 3, 7)].map((p) => ({ x: p.x, y: p.y + 0.5 })),
  dry: [...col(7.4, 3, 7), ...col(8.6, 3, 7), ...col(10.4, 3, 7), ...col(11.6, 3, 7), ...col(13.4, 3, 7), ...col(5.5, 3, 7)].map((p) => ({ x: p.x, y: p.y + 0.5 })),
};

export const LANE_X = [6, 8, 10, 12];
export const KIOSKS: { tile: Pt; stand: Pt }[] = [
  { tile: { x: 14, y: 12 }, stand: { x: 15.2, y: 12.5 } },
  { tile: { x: 16, y: 12 }, stand: { x: 15.8, y: 12.7 } },
  { tile: { x: 14, y: 10 }, stand: { x: 15.2, y: 10.5 } },
  { tile: { x: 16, y: 10 }, stand: { x: 15.8, y: 10.8 } },
];
export const STAGING_TILES = col(19, 10, 13);
export const DESK_TILES = row(11, 0, 2);
export const BIN_TILES = row(12, 0, 2);
export const BAY = { x: 0.2, y: 14.1 };
export const CORRALS: Pt[] = [{ x: 4.35, y: 19.5 }, { x: 11.15, y: 19.5 }];
export const PARKING_X = [0.9, 2.65, 6.05, 7.75, 9.45, 12.9, 14.6, 16.3, 18.0];
export const BREAK_SPOTS: Pt[] = [{ x: 21.5, y: 6.3 }, { x: 22.6, y: 6.3 }, { x: 23.5, y: 6.8 }, { x: 23.5, y: 7.8 }, { x: 21.4, y: 5.6 }];
export const AISLES: { n: number; x: number; y: number; dept: Dept }[] = [
  { n: 1, x: 4.5, y: 5.5, dept: 'produce' },
  { n: 2, x: 4.2, y: 1.7, dept: 'bakery' },
  { n: 3, x: 13, y: 1.8, dept: 'dairy' },
  { n: 4, x: 8, y: 5.6, dept: 'dry' },
  { n: 5, x: 11, y: 5.2, dept: 'dry' },
  { n: 6, x: 17, y: 5.6, dept: 'frozen' },
];

export interface Zone { id: string; name: string; x: number; y: number; w: number; h: number; role: Role | 'break'; }
/** Drop targets on the floor. Ordered most specific first. */
export const ZONES: Zone[] = [
  ...LANE_X.map((x, i) => ({ id: `lane${i}`, name: `Register ${i + 1}`, x, y: 9.4, w: 2, h: 4.6, role: 'cashier' as const })),
  { id: 'break', name: '휴게 공간', x: 21, y: 5.6, w: 3.4, h: 3.4, role: 'break' },
  { id: 'staging', name: '콜드 스테이징', x: 17, y: 9.4, w: 3, h: 5.4, role: 'shopper' },
  { id: 'service', name: '되돌림 데스크', x: 0, y: 10, w: 3.6, h: 3.7, role: 'stocker' },
  { id: 'entrance', name: '카트 보관대', x: 0, y: 13.7, w: 5.9, h: 1.7, role: 'carts' },
  { id: 'parking', name: '주차장', x: 0, y: 16, w: 20, h: 7, role: 'carts' },
  { id: 'dock', name: '하역장', x: 20.4, y: 0, w: 7.6, h: 5.6, role: 'stocker' },
  { id: 'bakery', name: '베이커리', x: 0.4, y: 0, w: 7.2, h: 2.4, role: 'stocker' },
  { id: 'dairy', name: '유제품', x: 8.4, y: 0, w: 11.4, h: 2.4, role: 'stocker' },
  { id: 'produce', name: '청과', x: 0, y: 2.6, w: 5.1, h: 5.8, role: 'stocker' },
  { id: 'dry', name: '건식품', x: 5.2, y: 2.6, w: 8.7, h: 5.8, role: 'stocker' },
  { id: 'frozen', name: '냉동', x: 14, y: 2.6, w: 6, h: 5.8, role: 'stocker' },
];
export const zoneAt = (p: Pt): Zone | null =>
  ZONES.find((z) => p.x >= z.x && p.x < z.x + z.w && p.y >= z.y && p.y < z.y + z.h) ?? null;

export const UPGRADES: { id: UpgradeId; name: string; costs: number[]; desc: string; next: string[] }[] = [
  { id: 'coffee', name: '직원 에너지 커피', costs: [90], desc: '모든 직원의 스태미나를 가득 채우고 16초 동안 속도를 올립니다. 산업안전 당국이 질문을 준비 중입니다.', next: ['한 라운드 내리기'] },
  { id: 'sco', name: '간편 셀프 계산대', costs: [520, 780], desc: '계산원 없이 소량 장바구니를 처리하는 키오스크. 포장대에는 대체로 예상된 물건만 놓입니다.', next: ['키오스크 2대 설치', 'Install 2 more kiosks'] },
  { id: 'motor', name: '전동 카트 푸셔', costs: [420], desc: '카트 열 길이가 두 배가 되고 훨씬 빠르게 밀 수 있습니다. 경적은 장식입니다.', next: ['장비 구입'] },
  { id: 'zebra', name: '지브라 스캐너', costs: [480], desc: '온라인 주문 피킹이 두 배 빨라지고 가격 확인이 자동으로 정리됩니다.', next: ['직원 지급'] },
  { id: 'staging', name: '콜드 스테이징 확장', costs: [360, 560], desc: '레벨마다 랙 자리가 늘고 픽업 타이머가 14초씩 늘어납니다.', next: ['랙 추가', '랙 더 추가'] },
];
export const COFFEE_COOLDOWN = 25;

export const TRAITS: Trait[] = [
  { name: '광속 스캐너', desc: '계산원일 때 +35%', role: 'cashier', mult: 1.35 },
  { name: '카트 위스퍼러', desc: '카트 담당일 때 +35%', role: 'carts', mult: 1.35 },
  { name: '포장 테트리스 챔피언', desc: '포장 담당일 때 +35%', role: 'bagger', mult: 1.35 },
  { name: '통로 닌자', desc: '매장 피커일 때 +35%', role: 'shopper', mult: 1.35 },
  { name: '대걸레 시인', desc: '진열 담당일 때 +35%', role: 'stocker', mult: 1.35 },
  { name: '카페인 중독자', desc: '커피 효과가 두 배', coffee: 2, all: 1.05 },
  { name: '느긋한 베테랑', desc: '피로가 45% 느리게 쌓이지만 조금 느긋해요', drain: 0.55, all: 0.94 },
  { name: '과성취자', desc: '모든 작업 +18%, 피로가 빨리 쌓여요', all: 1.18, drain: 1.4 },
  { name: '올빼미', desc: '오후 5시 이후 +30%', nightOwl: true },
  { name: '수다쟁이', desc: '손님이 더 기분 좋게 돌아가요', mood: 9, all: 0.97 },
];
export const TRAIT_BY_NAME = Object.fromEntries(TRAITS.map((t) => [t.name, t])) as Record<string, Trait>;

export const STARTERS: { name: string; trait: string; quirk: string; role: Role; speed: number; wage: number }[] = [
  { name: 'Barb Coda', trait: '광속 스캐너', quirk: '모든 PLU 코드를 외우고 있어요. 바나나는 4011.', role: 'cashier', speed: 1.1, wage: 17 },
  { name: 'Paige Bagley', trait: '포장 테트리스 챔피언', quirk: '달걀은 항상 맨 위. 예외 없음.', role: 'bagger', speed: 1.0, wage: 14 },
  { name: 'Dash Pickett', trait: '통로 닌자', quirk: '놀라울 만큼 자신 있게 대체 상품을 골라요.', role: 'shopper', speed: 1.1, wage: 16 },
  { name: 'Phil Shelves', trait: '느긋한 베테랑', quirk: '1998년부터 쭉 “은퇴까지 5년 남았다”고 말합니다.', role: 'stocker', speed: 1.05, wage: 18 },
  { name: 'Carter Wheeler', trait: '카트 위스퍼러', quirk: '덜컹거리는 바퀴마다 이름을 붙여요.', role: 'carts', speed: 1.05, wage: 14 },
];
export const HIRE_NAMES: [string, string][] = [
  ['Olive Pitts', '이전 마트에서 무슨 일이 있었는지 절대 말하지 않아요.'],
  ['Brock O’Lee', '신선한 채소를 늘 눈높이에 올려둡니다.'],
  ['Rita Receipts', '들고 가시게요, 봉투에 담아 드릴까요?'],
  ['Doug Knutt', '베이커리 진열대와 이름으로 인사하는 사이예요.'],
  ['Basil Thyme', '상추에 스파라도 되는 양 물을 뿌려요.'],
  ['Penny Pincher', '쿠폰이 만료되는 소리를 듣습니다.'],
  ['Colby Jacks', '슬라이스 치즈와 블록 치즈에 확고한 신념이 있어요.'],
  ['Patty Mellt', '냉동고에서 낮잠을 자요. 재고 확인이라고 합니다.'],
  ['Herb Gardner', '고사리와 대화해요. 고사리가 잘 자라고 있습니다.'],
  ['Clem N. Tyne', '사기 진작을 위해 하루에 오렌지 하나를 까요.'],
  ['Frank Furter', '시식 트레이를 클럽 입구처럼 관리해요.'],
  ['Wanda Aisles', '타히니가 어디 있는지 아는 유일한 사람이에요.'],
  ['Miles Standish', '만보계를 차고 다니며 꼭 얘기합니다.'],
  ['Ginger Root', '재미로 향신료 진열대를 알파벳순으로 정리했어요.'],
  ['Rocky Rhodes', '아이스크림 보충이 수상할 만큼 느려요.'],
  ['Chip Dipson', '과자 코너 전문가. 자칭.'],
  ['Sue Flay', '문을 쾅 닫으면 기가 죽어요.'],
  ['Tim Burr', '팔레트를 내릴 때마다 크게 알립니다.'],
];

export const CUSTOMER_KINDS = [
  { kind: '평일 단골', patience: 1, items: [3, 6], speed: 1 },
  { kind: '임무 수행 중인 아빠', patience: 0.85, items: [2, 4], speed: 1.2 },
  { kind: '쿠폰 전략가', patience: 1.25, items: [5, 8], speed: 0.9 },
  { kind: '헬스 형 (달걀만)', patience: 0.9, items: [2, 5], speed: 1.15 },
  { kind: '잔돈 딱 맞춰 내는 할머니', patience: 1.4, items: [4, 6], speed: 0.8 },
  { kind: '밀프렙 설계자', patience: 1, items: [5, 9], speed: 1 },
  { kind: '배고플 때 장 본 사람', patience: 0.95, items: [6, 9], speed: 1.05 },
] as const;

export const LINES = {
  browse: ['오, 세일이네!', '이거 익은 건가요?', '하나만 사러 왔는데', '이게 필요할까? 필요해.', '유기농? 아니면 일반?', '장바구니 목록이 뭐였더라…', '무료 시식?', '단가가… 음.', '바나나 확보', '카트가 삐걱거려요'],
  noCart: ['카트가 없다고?!', '내게는 팔이 두 개 있다!', '카트가 어디 있죠?', '그냥 저글링해야겠네'],
  line: ['언제 끝나나…', '계산대 좀 더 열어주세요!', '내 아이스크림이…', '껌 포장지 읽는 중', '느린 줄을 골랐네', '이 줄에서 나이를 먹었어요'],
  storm: ['옆 마트로 갈래요!', '말도 안 돼!', '장바구니 필요 없어요!', '별 하나. 하나뿐.'],
  happy: ['빨랐어요!', '여기 좋아요', '동네 최고 포장 담당', '내일 봐요!', '달걀은 위에! 고마워요'],
  slip: ['우와!', '이거 우유야?!', '내 좋은 신발!'],
  greet: ['안녕하세요, 사장님!', '오! 웃는 매니저네', '덕분에 기분 좋아요', '드디어 서비스다!'],
  sco: ['예상치 못한 물건?!', '봉투 안에 있다고요!', '직원을 기다려 주세요…', '삑. 완벽해.'],
  crewIdle: ['진열 정리 중', '기댈 시간이 있으면…', '꿈을 이루며 사는 중', '아직 휴식 시간 아니죠?'],
  crewTired: ['내 발에 발이 생겼어', '커피… 필요…', '색이 들려요'],
};

export const MUZAK_PA = [
  '손님께 알립니다. 지금 만지작거리는 아보카도는 그 느낌을 느낍니다.',
  '베이지색 세단 차주분… 아뇨, 됐습니다. 차가 굴러갔네요.',
  '오늘의 특가: 빵. 맛있는 빵입니다. 구경 오세요.',
  '알려드립니다. “10개 이하” 표시는 도전장이 아닙니다.',
  '고객서비스에 미아가 있습니다. 본인은 이기고 있다고 합니다.',
  '로티세리 치킨 나왔습니다. 줄을 서 주세요, 몰려오지 마시고요.',
  '새 얼음 봉지를 열었습니다. 책임감 있게 축하해 주세요.',
  '카트 경주는 그만해 주세요. 이기고 있다면 예외입니다.',
  '랍스터 수조가 손가락질을 그만해 달라고 합니다.',
  '청과 코너 무료 시식. 한 사람에 하나씩, 게리. 보고 있어요, 게리.',
];

export const SHIFTS: ShiftDef[] = [
  { name: '소프트 오픈', blurb: '마트 기준으로는 순한 첫날.', demand: {}, rate: 1 },
  { name: '더블 쿠폰 화요일', blurb: '커진 장바구니, 더 커진 쿠폰 바인더.', demand: { dry: 1.7 }, rate: 1.14 },
  { name: '눈 예보', blurb: '눈송이 하나 예보. 모두가 빵과 우유를 사러 옵니다.', demand: { bakery: 2.2, dairy: 2.2 }, rate: 1.26 },
  { name: '빅게임 일요일', blurb: '칩, 딥, 냉동 윙이 한꺼번에 나갑니다.', demand: { frozen: 2, dry: 1.6 }, rate: 1.38 },
  { name: '파머스 마켓 부러움', blurb: '갑자기 모두가 케일을 찾습니다.', demand: { produce: 2.4 }, rate: 1.48 },
  { name: '추수감사절 전날', blurb: '고구마의 힘이 함께하길.', demand: { produce: 1.6, bakery: 1.6, frozen: 1.6 }, rate: 1.65 },
];
export const shiftDef = (n: number): ShiftDef => {
  if (n <= SHIFTS.length) return SHIFTS[n - 1];
  const base = SHIFTS[(n - 1) % SHIFTS.length];
  return { ...base, name: `${base.name} ${'II III IV V VI VII VIII IX X'.split(' ')[Math.min(8, Math.floor((n - 1) / SHIFTS.length) - 1)]}`, rate: Math.min(2.6, 1.65 + (n - SHIFTS.length) * 0.09) };
};
