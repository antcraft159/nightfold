import { CAMPAIGN_PARTS, type Theme } from './campaign';
import { C, type Ctx, disc, line, type Part, type Pt, sheet } from './draw';
import { RECRUIT_PARTS, RECRUIT_RIGS, type RecruitPart } from './recruits';

export { C, type Part } from './draw';

/** 모든 그림은 이 폴더의 코드가 그린다. 외부 그림 파일은 쓰지 않는다. */
const rect = (x: number, y: number, w: number, h: number): Pt[] => [
  [x, y],
  [x + w, y],
  [x + w, y + h],
  [x, y + h],
];

function gear(g: Ctx, r: number, teeth: number, fill: string): void {
  g.beginPath();
  for (let i = 0; i < teeth * 4; i++) {
    const a = (i / (teeth * 4)) * Math.PI * 2;
    const rr = i % 4 < 2 ? r : r * 0.8;
    g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  g.closePath();
  g.fillStyle = fill;
  g.fill();
  g.lineWidth = 1.6;
  g.strokeStyle = C.inkDeep;
  g.stroke();
}

const BASE_PARTS = {
  // ── 먹솔: 나무 손잡이를 등에 멘 낮은 오소리, 꼬리가 넓적한 먹솔
  meoksol: {
    w: 120, h: 80, ox: 60, oy: 74,
    draw(g) {
      for (const x of [-26, -10, 16, 30]) sheet(g, rect(x, -14, 8, 14), C.inkSoft, C.inkDeep, 2);
      sheet(g, [[-36, -20], [-30, -40], [-8, -50], [18, -46], [36, -34], [38, -16], [20, -10], [-28, -10]], '#59676B', C.inkDeep);
      sheet(g, [[22, -42], [34, -50], [52, -38], [58, -24], [44, -16], [26, -20]], C.paper, C.paperOld, 2);
      line(g, [[30, -44], [50, -27]], C.ink, 7);
      disc(g, 43, -34, 2.6, C.paper, null);
      disc(g, 57, -25, 3.2, C.inkDeep, null);
      sheet(g, [[26, -50], [30, -60], [36, -50]], '#59676B', C.inkDeep, 1);
      g.save();
      g.translate(-6, -50);
      g.rotate(-0.16);
      sheet(g, rect(-32, -9, 62, 9), C.copper, C.copperDark, 3);
      line(g, [[-24, -5], [10, -5]], C.copperDark, 1.2);
      g.restore();
      line(g, [[6, -54], [12, -18]], C.brass, 3);
    },
  },
  /** 원점은 꼬리가 붙는 자리 */
  meoksolTail: {
    w: 64, h: 44, ox: 58, oy: 22,
    draw(g) {
      sheet(g, [[2, -5], [-16, -7], [-16, 7], [2, 5]], '#59676B', C.inkDeep, 2);
      sheet(g, [[-15, -9], [-24, -10], [-24, 11], [-15, 9]], C.brass, C.copperDark, 2);
      sheet(g, [[-23, -12], [-48, -16], [-54, -4], [-50, 6], [-54, 14], [-23, 12]], C.inkDeep, '#050F13', 2);
      for (const y of [-7, 0, 7]) line(g, [[-28, y], [-46, y * 1.4]], C.inkSoft, 1.4);
    },
  },
  // ── 톱니비: 세모 편지봉투 몸체 + 외발 톱니
  topnibi: {
    w: 100, h: 100, ox: 50, oy: 94,
    draw(g) {
      line(g, [[0, -44], [0, -18]], C.copperDark, 7);
      line(g, [[0, -44], [0, -18]], C.copper, 4);
      sheet(g, [[-38, -44], [2, -90], [40, -44]], C.paper, C.paperOld, 4);
      line(g, [[-38, -44], [0, -62], [40, -44]], C.paperOld, 2);
      sheet(g, [[2, -90], [-10, -76], [15, -75]], C.danger, '#8E2F20', 1);
      disc(g, 14, -60, 5, C.ink, null);
      disc(g, 15.5, -61.5, 1.6, C.paper, null);
      disc(g, -14, -52, 6, C.brass, C.copperDark);
      line(g, [[-17, -52], [-11, -52]], C.copperDark, 1.4);
      line(g, [[-22, -47], [-34, -36], [-40, -40]], C.copper, 3);
    },
  },
  /** 원점은 바퀴 중심 */
  topnibiWheel: {
    w: 46, h: 46, ox: 23, oy: 23,
    draw(g) {
      gear(g, 20, 10, C.brass);
      disc(g, 0, 0, 10, C.paperDim);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        line(g, [[0, 0], [Math.cos(a) * 9, Math.sin(a) * 9]], C.copperDark, 2);
      }
      disc(g, 0, 0, 3, C.copper);
    },
  },
  // ── 달각손: 짧은 다리 인쇄공, 가슴을 감싸는 구리 집게 두 짝
  dalgakson: {
    w: 100, h: 100, ox: 50, oy: 94,
    draw(g) {
      for (const x of [-16, 6]) sheet(g, rect(x, -16, 11, 16), C.copperDark, C.inkDeep, 2);
      sheet(g, [[-24, -62], [24, -62], [28, -14], [-28, -14]], C.inkSoft, C.inkDeep, 4);
      sheet(g, [[-16, -50], [16, -50], [19, -16], [-19, -16]], C.paper, C.paperOld, 1);
      for (const y of [-42, -35, -28]) line(g, [[-10, y], [10, y]], C.paperOld, 2);
      sheet(g, [[-15, -84], [15, -84], [18, -62], [-18, -62]], C.paperDim, C.paperOld, 3);
      sheet(g, [[-19, -86], [19, -86], [15, -93], [-15, -93]], C.copper, C.copperDark, 2);
      disc(g, 3, -73, 2.6, C.inkDeep, null);
      disc(g, 12, -73, 2.6, C.inkDeep, null);
      line(g, [[4, -67], [12, -67]], C.inkDeep, 1.6);
    },
  },
  /** 원점은 어깨. 바깥에서 안쪽(오른쪽)으로 맞물리는 집게. 반대쪽은 뒤집어 쓴다. */
  dalgaksonClamp: {
    w: 60, h: 56, ox: 34, oy: 12,
    draw(g) {
      sheet(g, [[-6, -8], [6, -8], [-6, 8], [-16, 22], [-4, 32], [20, 30], [20, 40], [-10, 42], [-30, 24], [-20, 2]], C.copper, C.copperDark, 3);
      sheet(g, rect(17, 25, 6, 18), C.brass, C.copperDark, 1);
      disc(g, 0, 0, 5, C.brass, C.copperDark);
    },
  },
  // ── 아군 병사: 우표, 펜촉, 잉크병
  shield: {
    w: 76, h: 76, ox: 38, oy: 70,
    draw(g) {
      for (const x of [-14, 2]) sheet(g, rect(x, -12, 8, 12), C.inkSoft, C.inkDeep, 1);
      sheet(g, rect(-20, -48, 28, 38), C.paperDim, C.paperOld, 3);
      disc(g, -4, -38, 2.4, C.inkDeep, null);
      disc(g, 4, -38, 2.4, C.inkDeep, null);
      const pts: Pt[] = [];
      const [l, t, w, h] = [6, -60, 24, 54];
      for (let i = 0; i < 9; i++) pts.push([l + (i % 2) * 3, t + (h / 9) * i], [l + (i % 2) * 3, t + (h / 9) * (i + 1)]);
      for (let i = 8; i >= 0; i--) pts.push([l + w - (i % 2) * 3, t + (h / 9) * (i + 1)], [l + w - (i % 2) * 3, t + (h / 9) * i]);
      sheet(g, pts, C.teal, '#4E8C84', 3);
      sheet(g, [[12, -32], [18, -42], [24, -32], [24, -22], [12, -22]], C.paper, C.paperOld, 1);
    },
  },
  ranged: {
    w: 80, h: 76, ox: 34, oy: 70,
    draw(g) {
      for (const x of [-10, 3]) sheet(g, rect(x, -12, 6, 12), C.inkSoft, C.inkDeep, 1);
      sheet(g, [[-14, -12], [12, -12], [8, -42], [-10, -42]], C.teal, '#4E8C84', 2);
      sheet(g, [[-12, -42], [10, -42], [-1, -64]], C.paper, C.paperOld, 2);
      disc(g, 3, -47, 2.2, C.inkDeep, null);
      line(g, [[-6, -28], [16, -30]], C.copperDark, 4);
      sheet(g, [[14, -36], [30, -34], [42, -29], [30, -25], [14, -23]], C.brass, C.copperDark, 2);
      line(g, [[24, -29], [40, -29]], C.copperDark, 1.4);
    },
  },
  siege: {
    w: 96, h: 80, ox: 48, oy: 74,
    draw(g) {
      sheet(g, [[-34, -14], [32, -14], [26, -24], [-28, -24]], C.copper, C.copperDark, 2);
      sheet(g, [[-30, -24], [-30, -46], [-22, -52], [-22, -60], [-6, -60], [-6, -52], [2, -46], [2, -24]], C.teal, '#4E8C84', 3);
      sheet(g, rect(-27, -42, 26, 13), C.paper, C.paperOld, 0);
      line(g, [[-22, -36], [-7, -36]], C.ink, 2);
      line(g, [[6, -24], [32, -58]], C.copperDark, 6);
      line(g, [[6, -24], [32, -58]], C.paperDim, 3);
      disc(g, 34, -60, 9, C.ink);
      for (const x of [-22, 20]) {
        disc(g, x, -9, 9, C.paperDim);
        disc(g, x, -9, 3, C.copper);
      }
    },
  },
  // ── 재단 쪽 병력: 차갑게 잘린 조각. 모두 왼쪽을 본다.
  scout: {
    w: 68, h: 70, ox: 36, oy: 64,
    draw(g) {
      line(g, [[-6, -20], [-12, 0]], C.coldDark, 4);
      line(g, [[8, -20], [12, 0]], C.coldDark, 4);
      sheet(g, [[-30, -32], [14, -58], [24, -16], [-4, -16]], C.cold, C.coldDark, 3);
      line(g, [[14, -58], [4, -17]], C.coldDark, 1.4);
      disc(g, -5, -34, 4, C.danger, C.inkDeep, 1.2);
    },
  },
  block: {
    w: 80, h: 90, ox: 42, oy: 84,
    draw(g) {
      for (const x of [-14, 10]) sheet(g, rect(x, -10, 12, 10), C.coldDark, C.inkDeep, 1);
      sheet(g, [[-12, -70], [26, -74], [30, -10], [-12, -10]], C.coldDark, C.inkDeep, 3);
      sheet(g, [[-30, -78], [-8, -80], [-8, -4], [-30, -8]], C.cold, C.coldDark, 4);
      for (const y of [-68, -42, -16]) disc(g, -19, y, 2.8, C.coldDark, C.inkDeep, 1);
      line(g, [[2, -54], [18, -55]], C.danger, 4);
    },
  },
  gun: {
    w: 100, h: 76, ox: 54, oy: 70,
    draw(g) {
      sheet(g, [[-18, -8], [28, -8], [18, -24], [-8, -24]], C.coldDark, C.inkDeep, 2);
      g.save();
      g.translate(4, -28);
      g.rotate(0.5);
      sheet(g, rect(-50, -11, 62, 22), C.cold, C.coldDark, 3);
      for (const x of [-34, -14]) line(g, [[x, -11], [x, 11]], C.coldDark, 2);
      disc(g, -50, 0, 10.5, C.inkDeep);
      g.restore();
      disc(g, 4, -10, 10, C.coldDark);
      disc(g, 4, -10, 4, C.danger);
    },
  },
  rush: {
    w: 92, h: 64, ox: 50, oy: 58,
    draw(g) {
      sheet(g, [[-46, -18], [-4, -44], [34, -50], [24, -14], [-8, -10]], C.cold, C.coldDark, 3);
      sheet(g, [[-46, -18], [-4, -30], [24, -14], [-8, -10]], C.coldDark, C.inkDeep, 0);
      line(g, [[-46, -18], [34, -50]], C.danger, 2);
      disc(g, -4, -32, 3.4, C.danger, C.inkDeep, 1);
      for (const x of [-10, 18]) {
        disc(g, x, -8, 8, C.inkSoft);
        disc(g, x, -8, 2.6, C.cold);
      }
    },
  },
  // ── 재단 파수꾼: 문틀 같은 재단기 몸체, 날은 따로 움직인다
  warden: {
    w: 190, h: 200, ox: 96, oy: 192,
    draw(g) {
      for (const x of [-58, 34]) sheet(g, rect(x, -26, 26, 26), C.inkSoft, C.inkDeep, 3);
      sheet(g, [[-72, -44], [72, -44], [80, -22], [-80, -22]], C.coldDark, C.inkDeep, 4);
      for (const x of [-70, 50]) sheet(g, rect(x, -160, 20, 118), C.cold, C.coldDark, 4);
      sheet(g, [[-82, -158], [82, -158], [66, -186], [-66, -186]], C.coldDark, C.inkDeep, 5);
      disc(g, -24, -172, 6, C.danger);
      disc(g, 10, -172, 6, C.danger);
      for (let i = 0; i < 9; i++) line(g, [[-64 + i * 16, -44], [-64 + i * 16, i % 2 ? -38 : -34]], C.paper, 1.6);
      sheet(g, rect(-46, -62, 92, 18), C.paperDim, C.paperOld, 2);
    },
  },
  /** 원점은 날 위쪽 가운데 */
  wardenBlade: {
    w: 116, h: 60, ox: 58, oy: 6,
    draw(g) {
      sheet(g, [[-50, 0], [50, 0], [50, 30], [-50, 46]], '#DCE5E6', C.coldDark, 4);
      line(g, [[-50, 40], [50, 24]], C.danger, 2.5);
      sheet(g, rect(-16, -4, 32, 12), C.copper, C.copperDark, 2);
    },
  },
  // ── 구조물
  bureau: {
    w: 230, h: 260, ox: 130, oy: 250,
    draw(g) {
      sheet(g, rect(-100, -150, 170, 150), C.paperDim, C.paperOld, 6);
      sheet(g, [[-118, -148], [-16, -218], [88, -148]], C.copper, C.copperDark, 6);
      line(g, [[-16, -218], [-16, -148]], C.copperDark, 2);
      for (const [x, y] of [[-82, -124], [-34, -124], [14, -124]] as const) {
        sheet(g, rect(x, y, 32, 38), '#F7CF7A', C.paperOld, 0);
        line(g, [[x + 16, y], [x + 16, y + 38]], C.copperDark, 2);
      }
      sheet(g, rect(-30, -62, 40, 62), C.ink, C.inkDeep, 0);
      disc(g, 2, -30, 3, C.brass, null);
      sheet(g, rect(-92, -76, 48, 22), C.danger, '#8E2F20', 2);
      g.fillStyle = C.paper;
      g.font = 'bold 14px sans-serif';
      g.textAlign = 'center';
      g.fillText('수선국', -68, -60);
      sheet(g, rect(30, -40, 24, 28), C.danger, '#8E2F20', 2);
      line(g, [[34, -32], [50, -32]], C.inkDeep, 2.5);
    },
  },
  beacon: {
    w: 60, h: 140, ox: 30, oy: 134,
    draw(g) {
      sheet(g, [[-12, 0], [12, 0], [6, -12], [-6, -12]], C.copperDark, C.inkDeep, 2);
      sheet(g, rect(-3, -92, 6, 82), C.copper, C.copperDark, 2);
      sheet(g, [[-16, -92], [16, -92], [20, -122], [-20, -122]], C.paper, C.paperOld, 3);
      sheet(g, [[-24, -120], [24, -120], [0, -134]], C.copper, C.copperDark, 2);
    },
  },
  flag: {
    w: 90, h: 150, ox: 20, oy: 144,
    draw(g) {
      sheet(g, rect(-3, -140, 6, 140), C.copper, C.copperDark, 2);
      sheet(g, [[3, -138], [62, -130], [50, -114], [62, -96], [3, -100]], C.paper, C.paperOld, 3);
      sheet(g, [[18, -108], [18, -120], [27, -128], [36, -120], [36, -108]], C.teal, '#4E8C84', 0);
    },
  },
  cutter: {
    w: 240, h: 300, ox: 100, oy: 290,
    draw(g) {
      sheet(g, rect(-70, -34, 180, 34), C.coldDark, C.inkDeep, 5);
      for (const x of [-62, 76]) sheet(g, rect(x, -240, 26, 208), C.cold, C.coldDark, 6);
      sheet(g, [[-84, -238], [124, -238], [102, -280], [-62, -280]], C.coldDark, C.inkDeep, 6);
      sheet(g, [[-34, -220], [74, -220], [74, -136], [-34, -104]], '#DCE5E6', C.coldDark, 5);
      line(g, [[-34, -111], [74, -143]], C.danger, 4);
      sheet(g, [[-40, -54], [80, -54], [86, -34], [-46, -34]], C.paper, C.paperOld, 3);
      for (let i = 0; i < 4; i++) line(g, [[-28, -50 + i * 4], [66, -50 + i * 4]], C.paperOld, 1);
      disc(g, 20, -259, 12, C.danger);
    },
  },
  lock: {
    w: 70, h: 80, ox: 35, oy: 40,
    draw(g) {
      g.beginPath();
      g.arc(0, -8, 15, Math.PI, 0);
      g.lineWidth = 7;
      g.strokeStyle = C.brass;
      g.stroke();
      sheet(g, rect(-23, -8, 46, 36), C.brass, C.copperDark, 4);
      disc(g, 0, 8, 5, C.inkDeep, null);
      line(g, [[0, 8], [0, 18]], C.inkDeep, 4);
    },
  },
} satisfies Record<string, Part>;

export const PARTS: Record<string, Part> = { ...BASE_PARTS, ...CAMPAIGN_PARTS, ...RECRUIT_PARTS };
export type PartName = keyof typeof BASE_PARTS | keyof typeof CAMPAIGN_PARTS | RecruitPart;
export function partOf(name: PartName): Part {
  const p = PARTS[name];
  if (!p) throw new Error(`없는 그림입니다 (${name}).`);
  return p;
}

export function renderPart(name: PartName, scale: number): HTMLCanvasElement {
  const p = partOf(name);
  const c = document.createElement('canvas');
  c.width = Math.ceil(p.w * scale);
  c.height = Math.ceil(p.h * scale);
  const g = c.getContext('2d')!;
  g.scale(scale, scale);
  g.translate(p.ox, p.oy);
  p.draw(g);
  return c;
}

/** 부품이 움직이는 방식. act 는 기술·공격 때 0→1→0 으로 바뀐다. */
export type Motion = 'sweep' | 'wheel' | 'clampL' | 'clampR' | 'sway' | 'swing' | 'lift' | 'flap' | 'open';
export interface RigExtra {
  part: PartName;
  x: number;
  y: number;
  motion: Motion;
  flip?: boolean;
  behind?: boolean;
}
export interface Rig {
  body: PartName;
  extras: RigExtra[];
  /** 초상 틀: 한 변 길이, 원점 x, 발 높이 */
  frame?: readonly [number, number, number];
}

/** 몸통에 붙는 움직이는 부품. 좌표는 발밑 기준. */
const RIGS: Record<string, Rig> = {
  'NF-001-01': { body: 'meoksol', extras: [{ part: 'meoksolTail', x: -34, y: -26, motion: 'sweep', behind: true }], frame: [160, 96, 112] },
  'NF-008-01': { body: 'topnibi', extras: [{ part: 'topnibiWheel', x: 0, y: -20, motion: 'wheel' }], frame: [124, 62, 110] },
  'NF-015-01': { body: 'dalgakson', extras: [{ part: 'dalgaksonClamp', x: -24, y: -54, motion: 'clampL' }, { part: 'dalgaksonClamp', x: 24, y: -54, motion: 'clampR', flip: true }], frame: [124, 62, 110] },
  'NF-022-01': { body: 'usandeung', extras: [{ part: 'usandeungFan', x: 0, y: -98, motion: 'open' }], frame: [150, 75, 144] },
  'NF-029-01': { body: 'buksilgae', extras: [{ part: 'spool', x: -20, y: -70, motion: 'wheel' }, { part: 'spool', x: 12, y: -70, motion: 'wheel' }] },
  'NF-036-01': { body: 'moseorijam', extras: [{ part: 'mothWing', x: -4, y: -52, motion: 'flap', behind: true }, { part: 'mothWing', x: 6, y: -52, motion: 'flap', flip: true, behind: true }] },
  'NF-043-01': { body: 'saebyeokgong', extras: [{ part: 'flame', x: 7, y: -66, motion: 'lift' }] },
  'NF-050-01': { body: 'ttakpyo', extras: [{ part: 'gateBar', x: -4, y: -40, motion: 'swing' }] },
  'NF-057-01': { body: 'yeoulteul', extras: [{ part: 'sluice', x: -7, y: -48, motion: 'lift' }] },
  'NF-064-01': { body: 'baramgwi', extras: [{ part: 'vane', x: 0, y: -50, motion: 'swing' }] },
  'NF-071-01': { body: 'jaetnungeum', extras: [{ part: 'lizardTail', x: -34, y: -22, motion: 'sway', behind: true }], frame: [156, 90, 110] },
  'NF-077-01': { body: 'jogaksum', extras: [{ part: 'paddle', x: 16, y: -46, motion: 'swing' }] },
  'NF-083-01': { body: 'nalgeop', extras: [{ part: 'calendar', x: 48, y: -82, motion: 'sway' }], frame: [150, 62, 130] },
  'NF-089-01': { body: 'seedvault', extras: [{ part: 'podLid', x: 0, y: -90, motion: 'lift' }], frame: [134, 67, 124] },
  'NF-095-01': { body: 'blankmaster', extras: [{ part: 'paperStrip', x: -30, y: -84, motion: 'sway' }], frame: [140, 76, 132] },
};
export function rigOf(heroId: string): Rig {
  const r = RIGS[heroId] ?? RECRUIT_RIGS[heroId];
  if (!r) throw new Error(`그림이 없는 대원입니다 (${heroId}).`);
  return r;
}

/** 편성표와 교대 칸에 쓰는 초상. */
export function heroPortrait(heroId: string, size: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  const k = 2;
  c.width = c.height = size * k;
  const g = c.getContext('2d')!;
  const rig = rigOf(heroId);
  const [view, cx, feet] = rig.frame ?? [130, 65, 118];
  const s = (size * k) / view;
  g.scale(s, s);
  g.translate(cx, feet);
  const draw = (name: PartName) => partOf(name).draw(g);
  const extras = (behind: boolean) => {
    for (const e of rig.extras.filter((v) => !!v.behind === behind)) {
      g.save();
      g.translate(e.x, e.y);
      if (e.flip) g.scale(-1, 1);
      draw(e.part);
      g.restore();
    }
  };
  extras(true);
  draw(rig.body);
  extras(false);
  c.setAttribute('aria-hidden', 'true');
  return c;
}

/** 재현 가능한 난수. 배경이 매번 같은 모양이 되게 한다. */
function rng(seed: number): () => number {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
function grain(g: Ctx, w: number, h: number, n: number, seed: number, alpha: number): void {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    g.strokeStyle = r() > 0.5 ? `rgba(251,240,219,${alpha})` : `rgba(5,15,19,${alpha})`;
    g.lineWidth = 0.6 + r();
    const x = r() * w;
    const y = r() * h;
    const a = r() * Math.PI;
    const l = 3 + r() * 12;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    g.stroke();
  }
}

export function renderSky(w: number, h: number, t: Theme): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, t.sky[0]);
  grad.addColorStop(0.7, t.sky[1]);
  grad.addColorStop(1, t.sky[2]);
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
  // 귀퉁이가 접힌 네모 달
  g.save();
  g.translate(w * 0.77, 92);
  g.rotate(0.12);
  g.globalAlpha = 0.9;
  sheet(g, [[-34, -34], [16, -34], [34, -16], [34, 34], [-34, 34]], C.paper, C.paperOld, 4);
  sheet(g, [[16, -34], [16, -16], [34, -16]], C.paperOld, C.paperOld, 0);
  g.restore();
  grain(g, w, h, 700, 7, 0.05);
  return c;
}

/** 반복해서 이어 붙이는 종이집 거리. */
export function renderHouses(w: number, h: number, seed: number, near: boolean, t: Theme): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  const r = rng(seed);
  const [wall, roof] = near ? t.near : t.far;
  if (near) for (const x of [180, 640, 1060]) t.motif(g, x, h);
  let x = 10;
  while (x < w - 70) {
    const bw = Math.min(w - x - 10, (near ? 90 : 62) + r() * 60);
    const bh = (near ? 110 : 150) + r() * (near ? 80 : 110);
    const y = h - bh;
    g.globalAlpha = 1;
    g.fillStyle = wall;
    g.fillRect(x, y, bw, bh);
    g.fillStyle = 'rgba(5,15,19,.22)';
    g.fillRect(x + bw * 0.62, y, bw * 0.38, bh);
    g.fillStyle = roof;
    g.beginPath();
    g.moveTo(x - 8, y);
    g.lineTo(x + bw * (0.3 + r() * 0.4), y - 26 - r() * 26);
    g.lineTo(x + bw + 8, y);
    g.fill();
    for (let wy = y + 16; wy < h - 34; wy += 34)
      for (let wx = x + 12; wx < x + bw - 18; wx += 28) {
        const lit = r();
        if (lit < 0.35) continue;
        g.globalAlpha = near ? 0.75 : 0.45;
        g.fillStyle = lit > 0.72 ? t.light : 'rgba(5,15,19,.4)';
        g.fillRect(wx, wy, 14, 18);
        if (lit > 0.72) {
          // 창 너머로 비치는 종이 뒷면의 글줄
          g.globalAlpha = 0.5;
          g.fillStyle = C.copperDark;
          for (let k = 0; k < 3; k++) g.fillRect(wx + 3, wy + 4 + k * 5, 5 + r() * 4, 1.4);
        }
      }
    x += bw + 8 + r() * 26;
  }
  g.globalAlpha = 1;
  return c;
}

export function renderGround(w: number, h: number, t: Theme): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  g.fillStyle = t.ground;
  g.fillRect(0, 0, w, h);
  g.fillStyle = C.paper;
  g.fillRect(0, 0, w, 7);
  g.fillStyle = t.stripe;
  for (let x = 0; x < w; x += 160) {
    g.beginPath();
    g.moveTo(x, 7);
    g.lineTo(x + 80, 7);
    g.lineTo(x + 54, h);
    g.lineTo(x - 26, h);
    g.fill();
  }
  grain(g, w, h, 900, 21, 0.16);
  return c;
}
