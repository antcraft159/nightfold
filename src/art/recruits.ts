import { type ExtraKind, type Job, JOBS, type JobRole } from '../data/jobs';
import { CRAFTS, craftRole, EFFECTS, type Form } from '../data/crafts';
import { RECRUITS } from '../data/recruits';
import { C, type Ctx, disc, line, type Part, type Pt, sheet } from './draw';
import type { Motion, Rig } from './paper';

/** 후보 명단 대원의 그림. 몸은 역할, 색은 구역, 손에 든 것은 직업, 가슴 표식은 작업반 부가 효과로 정한다. */
export type RecruitPart = `rb-${string}` | `rt-${string}` | 'beam';

const box = (x: number, y: number, w: number, h: number): Pt[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const eyes = (g: Ctx, x: number, y: number) => {
  disc(g, x, y, 2.4, C.inkDeep, null);
  disc(g, x + 7, y, 2.4, C.inkDeep, null);
};
const CLEAR = 'rgba(0,0,0,0)';
const WOOD = '#9C7A4B';
const WOOD_DARK = '#5E4A2C';
const GLASS = 'rgba(207,235,230,.8)';

/** 구역의 바탕색과 그늘색 */
const DISTRICT: Record<string, readonly [string, string]> = {
  먹물장: ['#59676B', '#2F3C40'], 옥상우체촌: ['#C4553F', '#84301F'], 쇳소리골: ['#B8693C', '#7F4326'], 젖은극장: ['#8E3F56', '#592335'],
  실비단항: ['#7C93B0', '#4A5E78'], 숨은책방: ['#6B3F52', '#3F2231'], 빛조각뜰: ['#6FB3AA', '#3F7A72'], 고요정거장: ['#4C7A86', '#274A54'],
  해진제방: ['#8A7B45', '#57502C'], 바람굴시장: ['#6E8F6A', '#3E573C'], 굴뚝다락: ['#5A5F62', '#2F3335'], 자개회랑: ['#A996B8', '#6E5C80'],
  달력언덕: ['#C98A7E', '#8A5248'], 씨앗창고: ['#93AE63', '#4B6030'], 마지막인쇄소: ['#9AA7AB', '#5F7279'],
};
const BADGE: Record<ExtraKind, string> = {
  selfHeal: '#B5E39B', selfShield: C.teal, selfDef: C.cold, nextHit: C.danger, baseRepair: C.copper,
  command: '#FFD777', frontHeal: '#8FCB7C', farHeal: '#D7F0B0', nearShield: '#5E99A6', benchHeal: '#E9B7C6',
};

interface Body {
  /** 손, 등, 머리 위, 발 앞 */
  at: Record<'hand' | 'back' | 'head' | 'foot', Pt>;
  badge: Pt;
  draw: (g: Ctx, main: string, dark: string) => void;
}
const BODIES: Record<JobRole, Body> = {
  방어: {
    at: { hand: [30, -44], back: [-26, -56], head: [0, -96], foot: [28, -12] }, badge: [-6, -40],
    draw(g, main, dark) {
      for (const x of [-20, 7]) sheet(g, box(x, -16, 13, 16), dark, C.inkDeep, 2);
      sheet(g, [[-28, -66], [28, -66], [32, -16], [-32, -16]], main, dark, 4);
      sheet(g, box(-14, -54, 28, 28), C.paper, C.paperOld, 1);
      sheet(g, [[-36, -72], [36, -72], [30, -58], [-30, -58]], C.paperDim, C.paperOld, 3);
      sheet(g, [[-12, -90], [12, -90], [14, -72], [-14, -72]], C.paper, C.paperOld, 2);
      sheet(g, box(-15, -96, 30, 8), dark, C.inkDeep, 1);
      eyes(g, 2, -81);
    },
  },
  근접: {
    at: { hand: [24, -42], back: [-20, -52], head: [0, -96], foot: [24, -10] }, badge: [-7, -38],
    draw(g, main, dark) {
      for (const x of [-15, 5]) sheet(g, box(x, -16, 11, 16), dark, C.inkDeep, 2);
      sheet(g, [[-22, -60], [22, -60], [25, -16], [-25, -16]], main, dark, 4);
      sheet(g, [[-13, -50], [13, -50], [16, -16], [-16, -16]], C.paper, C.paperOld, 1);
      for (const y of [-30, -24]) line(g, [[-9, y], [9, y]], C.paperOld, 2);
      sheet(g, [[-13, -84], [13, -84], [15, -60], [-15, -60]], C.paperDim, C.paperOld, 3);
      sheet(g, [[-17, -84], [17, -84], [12, -94], [-12, -94]], main, dark, 2);
      eyes(g, 2, -73);
      line(g, [[3, -66], [10, -66]], C.inkDeep, 1.6);
    },
  },
  기동: {
    at: { hand: [18, -50], back: [-14, -58], head: [1, -94], foot: [18, -8] }, badge: [-4, -48],
    draw(g, main, dark) {
      line(g, [[-6, -36], [-12, -18], [-8, 0]], dark, 5);
      line(g, [[6, -36], [12, -18], [15, 0]], dark, 5);
      sheet(g, [[-10, -68], [-36, -62], [-30, -52], [-10, -58]], C.danger, '#8E2F20', 1);
      sheet(g, [[-12, -70], [14, -70], [12, -34], [-14, -34]], main, dark, 3);
      sheet(g, [[-11, -92], [13, -90], [11, -70], [-11, -70]], C.paper, C.paperOld, 2);
      line(g, [[-11, -86], [13, -84]], main, 4);
      eyes(g, 2, -78);
    },
  },
  원거리: {
    at: { hand: [16, -48], back: [-14, -56], head: [0, -104], foot: [20, -8] }, badge: [-5, -44],
    draw(g, main, dark) {
      for (const x of [-9, 3]) sheet(g, box(x, -14, 7, 14), dark, C.inkDeep, 1);
      sheet(g, [[-10, -78], [10, -78], [20, -14], [-20, -14]], main, dark, 3);
      line(g, [[0, -64], [0, -16]], dark, 1.6);
      sheet(g, [[-13, -80], [0, -106], [13, -80], [11, -62], [-11, -62]], dark, C.inkDeep, 2);
      sheet(g, box(-6, -80, 16, 14), C.paper, C.paperOld, 0);
      eyes(g, 0, -73);
    },
  },
  제어: {
    at: { hand: [20, -44], back: [-18, -54], head: [0, -106], foot: [26, -6] }, badge: [-5, -40],
    draw(g, main, dark) {
      sheet(g, [[-12, -70], [12, -70], [28, -2], [-28, -2]], main, dark, 4);
      line(g, [[-25, -12], [25, -12]], C.brass, 2.4);
      sheet(g, box(-11, -92, 22, 20), C.paper, C.paperOld, 2);
      sheet(g, [[-17, -75], [17, -75], [12, -64], [-12, -64]], C.paperDim, C.paperOld, 1);
      sheet(g, box(-15, -98, 30, 7), dark, C.inkDeep, 1);
      sheet(g, box(-9, -107, 18, 10), dark, C.inkDeep, 1);
      eyes(g, 1, -84);
    },
  },
  지원: {
    at: { hand: [22, -44], back: [-18, -50], head: [0, -90], foot: [24, -8] }, badge: [-8, -40],
    draw(g, main, dark) {
      for (const x of [-13, 5]) sheet(g, box(x, -14, 9, 14), dark, C.inkDeep, 1);
      sheet(g, [[-22, -36], [-14, -62], [14, -62], [22, -36], [14, -14], [-14, -14]], main, dark, 4);
      line(g, [[-14, -60], [16, -22]], C.brass, 3);
      sheet(g, box(8, -32, 16, 14), C.paperDim, C.paperOld, 2);
      disc(g, 0, -75, 13, C.paper);
      line(g, [[-12, -80], [12, -80]], main, 4);
      eyes(g, 1, -74);
    },
  },
};

interface Tool {
  at: keyof Body['at'];
  motion: Motion;
  behind?: boolean;
  draw: (g: Ctx) => void;
}
/** 원점은 쥐는 자리. 오른쪽을 본다. */
const TOOLS: Record<Job, Tool> = {
  탈꾼: { at: 'hand', motion: 'swing', draw(g) {
    for (const k of [-1, 1]) sheet(g, [[0, 0], [24, k * 22], [30, k * 6], [22, -k * 4]], k > 0 ? C.teal : C.danger, C.inkSoft, 1);
    sheet(g, [[-8, -12], [6, -14], [8, 4], [-2, 10], [-10, 2]], WOOD, WOOD_DARK, 2);
    disc(g, -1, -4, 1.8, C.inkDeep, null);
  } },
  뱃사공: { at: 'hand', motion: 'swing', draw(g) {
    line(g, [[-4, 24], [8, -22]], WOOD_DARK, 4);
    sheet(g, [[8, -22], [-2, -40], [18, -42], [22, -26]], '#5E99A6', '#2E5A66', 2);
    line(g, [[8, -24], [10, -40]], C.paper, 1.4);
  } },
  측량사: { at: 'hand', motion: 'sway', draw(g) {
    line(g, [[0, -26], [-12, 30]], WOOD, 4);
    line(g, [[0, -26], [14, 30]], WOOD, 4);
    line(g, [[-6, 4], [8, 4]], C.brass, 2);
    disc(g, 0, -26, 5, C.brass);
  } },
  지휘자: { at: 'hand', motion: 'swing', draw(g) {
    sheet(g, [[-14, 2], [-2, -4], [0, 16], [-12, 22]], C.paper, C.paperOld, 1);
    for (const y of [4, 9, 14]) line(g, [[-11, y + 2], [-3, y - 1]], C.inkSoft, 1);
    line(g, [[0, 0], [26, -24]], C.paper, 3);
    line(g, [[0, 0], [30, -8]], C.paperDim, 3);
    disc(g, 0, 0, 4, C.brass);
  } },
  대장장이: { at: 'hand', motion: 'swing', draw(g) {
    sheet(g, [[-4, -12], [20, -14], [26, 0], [20, 14], [-4, 12]], C.cold, C.coldDark, 3);
    for (const y of [-6, 0, 6]) line(g, [[4, y], [20, y]], C.coldDark, 1.6);
    sheet(g, box(-10, -8, 8, 16), C.copper, C.copperDark, 1);
  } },
  잠수부: { at: 'back', motion: 'lift', behind: true, draw(g) {
    sheet(g, box(-13, -18, 22, 38), '#4C7A86', '#274A54', 3);
    disc(g, -2, -4, 9, GLASS, C.inkDeep);
    line(g, [[8, -16], [20, -30]], C.copper, 3);
  } },
  관측원: { at: 'hand', motion: 'sway', draw(g) {
    sheet(g, [[-20, 2], [34, -10], [35, -4], [-19, 8]], C.paperDim, C.paperOld, 1);
    for (let i = 0; i < 7; i++) line(g, [[-14 + i * 7, 1 - i * 1.55], [-14 + i * 7, 5 - i * 1.55]], C.inkDeep, 1);
    disc(g, 38, -9, 9, GLASS, C.copperDark, 3);
  } },
  전령: { at: 'hand', motion: 'sway', draw(g) {
    line(g, [[0, 26], [0, -40]], WOOD_DARK, 3);
    [C.danger, C.brass, C.teal].forEach((c, i) => sheet(g, [[1, -40 + i * 13], [24 - i * 3, -36 + i * 13], [1, -30 + i * 13]], c, C.inkSoft, 1));
  } },
  등대지기: { at: 'head', motion: 'lift', draw(g) {
    sheet(g, [[-9, 0], [9, 0], [7, -14], [-7, -14]], C.paper, C.paperOld, 1);
    sheet(g, [[-11, -14], [11, -14], [0, -24]], C.danger, '#8E2F20', 1);
    disc(g, 14, -7, 7, '#FFD777', C.copperDark);
    disc(g, 22, -7, 4, C.brass, C.copperDark);
  } },
  집배원: { at: 'foot', motion: 'wheel', draw(g) {
    disc(g, 0, 0, 11, C.brass, C.copperDark, 2);
    for (let i = 0; i < 4; i++) line(g, [[0, 0], [Math.cos((i * Math.PI) / 2) * 10, Math.sin((i * Math.PI) / 2) * 10]], C.copperDark, 2);
    disc(g, 0, 0, 3, C.paper);
  } },
  불꽃지기: { at: 'hand', motion: 'lift', draw(g) {
    sheet(g, [[-12, 0], [12, 0], [8, 14], [-8, 14]], C.copper, C.copperDark, 2);
    sheet(g, [[0, -24], [8, -8], [5, 0], [-5, 0], [-8, -8]], '#FFC95C', C.danger, 0);
    line(g, [[-12, 0], [-16, -8]], C.copperDark, 2);
  } },
  필경사: { at: 'hand', motion: 'sweep', draw(g) {
    sheet(g, [[-14, 8], [8, 8], [-3, 20]], C.inkDeep, C.inkSoft, 1);
    line(g, [[0, 6], [22, -30]], '#B59F5B', 3);
    sheet(g, [[0, 6], [-3, 0], [3, -2]], C.inkDeep, C.inkDeep, 0);
  } },
  목수: { at: 'back', motion: 'sway', behind: true, draw(g) {
    for (const x of [-10, 6]) line(g, [[x, 26], [x - 4, -34]], WOOD, 4);
    for (let i = 0; i < 5; i++) line(g, [[-11 - i * 0.6, 20 - i * 12], [5 - i * 0.6, 20 - i * 12]], WOOD_DARK, 3);
  } },
  곡예사: { at: 'hand', motion: 'sway', draw(g) {
    line(g, [[-22, 4], [40, -8]], WOOD, 3);
    disc(g, -22, 4, 5, C.danger);
    disc(g, 40, -8, 3.4, C.teal);
  } },
  직조사: { at: 'hand', motion: 'lift', draw(g) {
    sheet(g, box(-4, -22, 30, 4), WOOD, WOOD_DARK, 1);
    sheet(g, box(-4, 14, 30, 4), WOOD, WOOD_DARK, 1);
    for (let i = 0; i < 6; i++) line(g, [[i * 5, -18], [i * 5, 14]], i % 2 ? C.danger : C.paper, 1.6);
    sheet(g, [[6, -4], [22, -7], [26, -2], [22, 3], [6, 0]], C.copper, C.copperDark, 1);
  } },
  약사: { at: 'hand', motion: 'lift', draw(g) {
    sheet(g, [[-7, -6], [7, -6], [10, 14], [-10, 14]], GLASS, '#4E8C84', 2);
    sheet(g, box(-6, 2, 12, 10), '#8FCB7C', '#8FCB7C', 0);
    sheet(g, box(-4, -14, 8, 8), C.copper, C.copperDark, 1);
  } },
  종지기: { at: 'hand', motion: 'sway', draw(g) {
    line(g, [[0, -4], [16, -22]], WOOD_DARK, 4);
    sheet(g, [[8, -4], [20, -4], [26, 18], [2, 18]], C.brass, C.copperDark, 2);
    disc(g, 14, 22, 3.4, C.copperDark, null);
  } },
  나무꾼: { at: 'hand', motion: 'swing', draw(g) {
    line(g, [[-6, 16], [14, -14]], WOOD_DARK, 4);
    sheet(g, [[10, -12], [18, -32], [22, -20], [30, -22], [20, -6]], C.cold, C.coldDark, 2);
  } },
  도예가: { at: 'hand', motion: 'lift', draw(g) {
    disc(g, 4, 4, 14, '#5E99A6', '#2E5A66', 2);
    sheet(g, box(-5, -14, 18, 6), C.paperDim, C.paperOld, 1);
    line(g, [[-6, 2], [14, 6]], C.paper, 2);
  } },
  제본사: { at: 'hand', motion: 'sway', draw(g) {
    sheet(g, box(-8, -8, 20, 18), C.paperDim, C.paperOld, 2);
    line(g, [[12, 0], [20, -8], [26, 2], [34, -6]], C.danger, 2);
    disc(g, 2, 1, 3, C.danger, null);
  } },
  문지기: { at: 'hand', motion: 'lift', draw(g) {
    g.beginPath();
    g.arc(4, 16, 22, Math.PI, 0);
    g.closePath();
    g.fillStyle = WOOD;
    g.fill();
    g.lineWidth = 1.6;
    g.strokeStyle = C.inkDeep;
    g.stroke();
    line(g, [[4, -6], [4, 16]], WOOD_DARK, 2);
    for (const y of [2, 12]) disc(g, -14, y, 2.6, C.brass, C.copperDark, 1);
  } },
  조율사: { at: 'hand', motion: 'sway', draw(g) {
    line(g, [[0, 20], [6, -4]], C.cold, 4);
    disc(g, 9, -16, 12, 'rgba(0,0,0,0)', C.cold, 4);
    disc(g, 9, -16, 12, 'rgba(0,0,0,0)', C.inkDeep, 1);
  } },
  안내원: { at: 'hand', motion: 'open', draw(g) {
    for (let i = 0; i < 5; i++) {
      const a = -1.2 + i * 0.36;
      const b = a + 0.36;
      sheet(g, [[0, 0], [Math.cos(a) * 32, Math.sin(a) * 32], [Math.cos(b) * 32, Math.sin(b) * 32]], i % 2 ? C.paperDim : C.paper, C.paperOld, 0);
    }
    line(g, [[8, -6], [20, -16], [24, -4]], C.danger, 1.6);
  } },
  석공: { at: 'hand', motion: 'swing', draw(g) {
    for (const x of [0, 14]) sheet(g, [[x - 4, -12], [x + 8, -12], [x + 2, 14]], C.cold, C.coldDark, 2);
    line(g, [[-10, -12], [26, -12]], C.copperDark, 4);
  } },
  기수: { at: 'back', motion: 'sway', draw(g) {
    line(g, [[0, 30], [-4, -42]], WOOD_DARK, 3);
    sheet(g, [[-4, -42], [-34, -40], [-24, -35], [-36, -30], [-24, -25], [-34, -20], [-3, -20]], C.danger, '#8E2F20', 1);
  } },
  검표원: { at: 'hand', motion: 'swing', draw(g) {
    line(g, [[0, 12], [4, -22]], WOOD_DARK, 3);
    sheet(g, [[4, -22], [22, -18], [4, -10]], C.teal, '#4E8C84', 1);
    disc(g, 10, 6, 7, C.brass, C.copperDark);
    disc(g, 10, 6, 2.4, C.inkDeep, null);
  } },
  수리공: { at: 'hand', motion: 'lift', draw(g) {
    sheet(g, box(-10, 0, 26, 16), C.copper, C.copperDark, 2);
    sheet(g, [[-14, 0], [3, -14], [20, 0]], C.danger, '#8E2F20', 1);
    disc(g, 3, 8, 2.6, C.brass, null);
  } },
  인쇄공: { at: 'hand', motion: 'sweep', draw(g) {
    line(g, [[0, -10], [8, 14]], C.copperDark, 4);
    sheet(g, box(-8, 12, 34, 10), C.inkDeep, C.inkSoft, 2);
    disc(g, -8, 17, 5, C.inkSoft);
    sheet(g, box(-14, -14, 10, 12), C.ink, C.inkDeep, 1);
  } },
  궁수: { at: 'hand', motion: 'swing', draw(g) {
    g.beginPath();
    g.arc(-6, 0, 28, -1.1, 1.1);
    g.lineWidth = 4;
    g.strokeStyle = WOOD_DARK;
    g.stroke();
    line(g, [[6.7, -25], [6.7, 25]], C.paper, 1.2);
    line(g, [[-2, 0], [32, 0]], WOOD, 2);
    sheet(g, [[30, -5], [40, 0], [30, 5]], C.paper, C.paperOld, 0);
  } },
};

const TOOL_BOX = { w: 96, h: 96, ox: 48, oy: 48 } as const;
const bodyPart = (role: JobRole, district: string, extra: ExtraKind | null, dot = ''): Part => {
  const b = BODIES[role];
  const [main, dark] = DISTRICT[district] ?? DISTRICT.먹물장!;
  return {
    w: 96, h: 124, ox: 48, oy: 116,
    draw(g) {
      b.draw(g, main, dark);
      if (extra) sheet(g, [[b.badge[0], b.badge[1] - 6], [b.badge[0] + 6, b.badge[1]], [b.badge[0], b.badge[1] + 6], [b.badge[0] - 6, b.badge[1]]], BADGE[extra], C.inkSoft, 0);
      else disc(g, b.badge[0], b.badge[1], 6.5, dot, C.inkDeep);
    },
  };
};

export const RECRUIT_PARTS: Record<string, Part> = {
  // 목수가 세우는 덧댄 대들보
  beam: {
    w: 60, h: 110, ox: 30, oy: 104,
    draw(g) {
      for (const x of [-18, 8]) sheet(g, box(x, -92, 10, 92), WOOD, WOOD_DARK, 3);
      for (const y of [-80, -52, -24]) sheet(g, box(-22, y, 44, 9), '#B8935C', WOOD_DARK, 2);
      line(g, [[-14, -74], [14, -22]], WOOD_DARK, 4);
    },
  },
};
export const RECRUIT_RIGS: Record<string, Rig> = {};
for (const job of Object.keys(TOOLS) as Job[]) RECRUIT_PARTS[`rt-${job}`] = { ...TOOL_BOX, draw: TOOLS[job].draw };
for (const r of RECRUITS) {
  const role = JOBS[r.job].role;
  const tool = TOOLS[r.job];
  const [x, y] = BODIES[role].at[tool.at];
  RECRUIT_PARTS[`rb-${r.id}`] = bodyPart(role, r.district, r.extra.kind);
  RECRUIT_RIGS[r.id] = { body: `rb-${r.id}`, extras: [{ part: `rt-${r.job}`, x, y, motion: tool.motion, behind: tool.behind }], frame: [132, 62, 122] };
}

/** 새로 만든 100명이 드는 것. 형태마다 하나씩이고, 가슴의 둥근 표식 색이 효과를 알린다. */
const CRAFT_TOOLS: Record<Form, { at: keyof Body['at']; motion: Motion; behind?: boolean; draw: (g: Ctx) => void }> = {
  jab: { at: 'hand', motion: 'sweep', draw(g) {
    line(g, [[-6, 8], [4, -2]], WOOD_DARK, 5);
    sheet(g, [[2, -6], [8, 0], [40, -34]], C.paper, C.paperOld, 1);
  } },
  rake: { at: 'hand', motion: 'sweep', draw(g) {
    line(g, [[-8, 14], [18, -18]], WOOD_DARK, 4);
    sheet(g, [[8, -26], [30, -8], [26, -4], [4, -22]], WOOD, WOOD_DARK, 1);
    for (let i = 0; i < 5; i++) line(g, [[9 + i * 5, -21 + i * 4], [15 + i * 5, -29 + i * 4]], WOOD_DARK, 2);
  } },
  whirl: { at: 'foot', motion: 'wheel', behind: true, draw(g) {
    disc(g, 0, 0, 24, CLEAR, C.brass, 5);
    for (let i = 0; i < 4; i++) disc(g, Math.cos(i * 1.57) * 24, Math.sin(i * 1.57) * 24, 4, C.copper, C.copperDark);
  } },
  far: { at: 'hand', motion: 'swing', draw(g) {
    line(g, [[-20, 6], [34, -10]], WOOD, 3);
    sheet(g, [[32, -15], [44, -13], [34, -4]], C.paper, C.paperOld, 0);
    sheet(g, [[-20, 6], [-30, 2], [-26, 12]], C.danger, '#8E2F20', 0);
  } },
  cluster: { at: 'back', motion: 'sway', behind: true, draw(g) {
    for (let i = -2; i <= 2; i++) line(g, [[i * 8, -30], [i * 11, 10]], C.paperOld, 1.6);
    for (const y of [-18, -6, 6]) line(g, [[-22 - y / 6, y], [22 + y / 6, y]], C.paperOld, 1.6);
    for (const x of [-22, 0, 22]) disc(g, x, 12, 4, C.inkSoft, null);
  } },
  rush: { at: 'foot', motion: 'wheel', draw(g) {
    disc(g, 0, 0, 11, C.paperDim, C.inkDeep, 3);
    for (let i = 0; i < 3; i++) line(g, [[0, 0], [Math.cos(i * 2.09) * 10, Math.sin(i * 2.09) * 10]], C.inkDeep, 2);
    disc(g, 0, 0, 3, C.brass, null);
  } },
  vault: { at: 'back', motion: 'sway', behind: true, draw(g) {
    g.beginPath();
    g.moveTo(8, 34);
    g.quadraticCurveTo(-10, -6, 14, -44);
    g.lineWidth = 4;
    g.strokeStyle = WOOD_DARK;
    g.stroke();
    disc(g, 14, -44, 4, C.brass, null);
  } },
  pierce: { at: 'hand', motion: 'swing', draw(g) {
    line(g, [[-4, 10], [30, -24]], C.paperDim, 4);
    disc(g, 28, -22, 4, CLEAR, C.inkDeep, 2);
    g.beginPath();
    g.moveTo(28, -22);
    g.quadraticCurveTo(10, -30, 0, -14);
    g.quadraticCurveTo(-10, 0, -18, -8);
    g.lineWidth = 1.6;
    g.strokeStyle = C.danger;
    g.stroke();
  } },
  chain: { at: 'hand', motion: 'sway', draw(g) {
    for (let i = 0; i < 5; i++) disc(g, -4 + i * 8, -4 + Math.abs(i - 2) * -4 + i * 5, 5, CLEAR, i % 2 ? C.brass : C.copper, 2.5);
  } },
  pick: { at: 'hand', motion: 'clampL', draw(g) {
    line(g, [[-4, 10], [30, -20]], C.cold, 3);
    line(g, [[-4, 10], [34, -10]], C.cold, 3);
    disc(g, -4, 10, 4, C.brass, C.copperDark);
  } },
};
for (const form of Object.keys(CRAFT_TOOLS) as Form[]) RECRUIT_PARTS[`rt-f-${form}`] = { ...TOOL_BOX, draw: CRAFT_TOOLS[form].draw };
for (const c of CRAFTS) {
  const role = craftRole(c.form, c.effect);
  const tool = CRAFT_TOOLS[c.form];
  const [x, y] = BODIES[role].at[tool.at];
  RECRUIT_PARTS[`rb-${c.id}`] = bodyPart(role, c.district, null, EFFECTS[c.effect].color);
  RECRUIT_RIGS[c.id] = { body: `rb-${c.id}`, extras: [{ part: `rt-f-${c.form}`, x, y, motion: tool.motion, behind: tool.behind }], frame: [132, 62, 122] };
}
