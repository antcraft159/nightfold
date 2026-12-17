import { C, type Ctx, disc, line, type Part, type Pt, sheet } from './draw';

const box = (x: number, y: number, w: number, h: number): Pt[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const eye = (g: Ctx, x: number, y: number, r = 2.6) => disc(g, x, y, r, C.inkDeep, null);
const GLASS = 'rgba(207,235,230,.75)';
const BRONZE = '#8A7B45';
const BRONZE_DARK = '#57502C';
const ASH = '#4A4F52';
const SHELL = '#D9C8DA';
const SHELL_DARK = '#8F7C99';

/** 2단계 대원과 보스. 원점은 발밑 가운데이고 오른쪽을 본다. */
export const CAMPAIGN_PARTS = {
  // ── 우산등: 키 큰 장대 인형, 부채 지붕
  usandeung: {
    w: 80, h: 120, ox: 40, oy: 114,
    draw(g) {
      sheet(g, box(-3, -104, 6, 104), C.copper, C.copperDark, 2);
      sheet(g, [[-14, -62], [14, -62], [20, -16], [-20, -16]], '#A8483A', '#6E2A20', 3);
      line(g, [[-17, -36], [17, -36]], C.brass, 3);
      sheet(g, [[-12, -84], [12, -84], [10, -62], [-10, -62]], C.paper, C.paperOld, 2);
      eye(g, 2, -74); eye(g, 8, -74);
      line(g, [[-14, -56], [-26, -40]], C.paperDim, 5);
      line(g, [[14, -56], [26, -44]], C.paperDim, 5);
    },
  },
  usandeungFan: {
    w: 124, h: 54, ox: 62, oy: 44,
    draw(g) {
      const n = 8;
      for (let i = 0; i < n; i++) {
        const a = Math.PI + (i / n) * Math.PI;
        const b = Math.PI + ((i + 1) / n) * Math.PI;
        sheet(g, [[0, 0], [Math.cos(a) * 56, Math.sin(a) * 36], [Math.cos(b) * 56, Math.sin(b) * 36]], i % 2 ? C.paper : C.teal, C.paperOld, 1);
      }
      disc(g, 0, 0, 5, C.brass);
    },
  },
  // ── 북실개: 세 발 나무 북, 실타래 둘
  buksilgae: {
    w: 100, h: 90, ox: 48, oy: 84,
    draw(g) {
      for (const x of [-28, -2, 22]) sheet(g, [[x, -22], [x + 9, -22], [x + 7, 0], [x + 2, 0]], C.copperDark, C.inkDeep, 1);
      sheet(g, [[-36, -56], [32, -56], [38, -40], [32, -20], [-36, -20], [-42, -40]], C.copper, C.copperDark, 4);
      sheet(g, [[26, -58], [36, -56], [42, -38], [36, -20], [26, -18]], C.paper, C.paperOld, 1);
      for (let i = 0; i < 4; i++) line(g, [[-34 + i * 16, -55], [-26 + i * 16, -21]], C.paperDim, 1.6);
      eye(g, 32, -44); eye(g, 35, -36, 1.8);
    },
  },
  spool: {
    w: 44, h: 44, ox: 22, oy: 22,
    draw(g) {
      disc(g, 0, 0, 17, '#B8433A');
      for (const r of [13, 9]) disc(g, 0, 0, r, 'rgba(0,0,0,0)', '#7E2820', 1.6);
      disc(g, 0, 0, 5, C.brass);
      line(g, [[0, -17], [0, -5]], C.paper, 1.4);
    },
  },
  // ── 모서리잠: 책 모서리 위 네모난 나방
  moseorijam: {
    w: 90, h: 96, ox: 44, oy: 90,
    draw(g) {
      sheet(g, [[-34, -18], [30, -24], [36, -4], [-30, 0]], '#6B3F52', '#3F2231', 3);
      sheet(g, [[-30, -18], [30, -24], [33, -14], [-28, -8]], C.paper, C.paperOld, 0);
      for (let i = 0; i < 3; i++) line(g, [[-26, -15 + i * 2.6], [30, -21 + i * 2.6]], C.paperOld, 0.8);
      sheet(g, [[-7, -62], [8, -62], [10, -26], [-9, -26]], C.paperDim, C.paperOld, 2);
      for (const y of [-50, -42, -34]) line(g, [[-6, y], [7, y]], '#6B3F52', 2);
      disc(g, 3, -66, 9, C.paper);
      eye(g, 7, -67);
      line(g, [[0, -74], [-8, -86]], C.inkDeep, 2);
      line(g, [[6, -74], [14, -86]], C.inkDeep, 2);
    },
  },
  mothWing: {
    w: 52, h: 52, ox: 48, oy: 40,
    draw(g) {
      sheet(g, [[0, -4], [-40, -34], [-44, 2], [0, 8]], C.paper, C.paperOld, 2);
      g.fillStyle = '#6B3F52';
      g.font = 'bold 14px sans-serif';
      g.fillText('47', -34, -6);
    },
  },
  // ── 새벽공: 투명한 긴 목의 등불새
  saebyeokgong: {
    w: 90, h: 116, ox: 42, oy: 110,
    draw(g) {
      for (const x of [-8, 6]) line(g, [[x, -24], [x, -2], [x + 8, 0]], C.copperDark, 3);
      sheet(g, [[-34, -44], [-6, -52], [16, -42], [12, -24], [-16, -22]], C.brass, C.copperDark, 3);
      sheet(g, [[-34, -44], [-12, -46], [-18, -30]], C.copper, C.copperDark, 1);
      sheet(g, [[0, -92], [16, -92], [14, -42], [-2, -42]], GLASS, 'rgba(120,170,165,.6)', 2);
      line(g, [[7, -44], [7, -70]], C.copperDark, 3);
      sheet(g, [[-4, -104], [18, -104], [20, -92], [-4, -92]], C.copper, C.copperDark, 2);
      sheet(g, [[20, -102], [36, -96], [20, -93]], C.danger, '#8E2F20', 1);
      eye(g, 13, -99);
    },
  },
  flame: {
    w: 26, h: 38, ox: 13, oy: 32,
    draw(g) {
      sheet(g, [[0, -28], [8, -10], [5, 0], [-5, 0], [-8, -10]], '#FFC95C', C.danger, 0);
      sheet(g, [[0, -16], [4, -6], [0, 0], [-4, -6]], C.paper, C.paper, 0);
    },
  },
  // ── 딱표: 옆으로 걷는 개찰구
  ttakpyo: {
    w: 96, h: 92, ox: 46, oy: 86,
    draw(g) {
      for (const x of [-30, -14, 8, 22]) line(g, [[x, -18], [x + 3, -2]], C.inkSoft, 5);
      sheet(g, [[-36, -70], [-4, -70], [0, -16], [-38, -16]], '#4C7A86', '#274A54', 4);
      sheet(g, [[6, -54], [32, -54], [34, -16], [6, -16]], '#4C7A86', '#274A54', 4);
      sheet(g, box(-30, -62, 20, 12), C.inkDeep, C.inkDeep, 0);
      disc(g, -24, -56, 3, '#FFC95C', null);
      disc(g, -15, -56, 3, '#FFC95C', null);
      sheet(g, box(-32, -42, 12, 16), C.paper, C.paperOld, 1);
      sheet(g, box(14, -46, 12, 16), C.paper, C.paperOld, 1);
      line(g, [[-29, -36], [-23, -36]], C.danger, 2);
      line(g, [[17, -40], [23, -40]], C.danger, 2);
    },
  },
  gateBar: {
    w: 52, h: 24, ox: 8, oy: 12,
    draw(g) {
      sheet(g, box(-2, -5, 42, 9), C.danger, '#8E2F20', 2);
      for (const x of [8, 22]) sheet(g, box(x, -5, 7, 9), C.paper, C.paper, 0);
      disc(g, 0, 0, 6, C.brass);
    },
  },
  // ── 여울틀: 수문을 진 청동 거북
  yeoulteul: {
    w: 120, h: 92, ox: 58, oy: 86,
    draw(g) {
      for (const x of [-36, 14]) sheet(g, box(x, -16, 18, 16), BRONZE_DARK, C.inkDeep, 2);
      sheet(g, [[-46, -20], [-38, -44], [-10, -54], [20, -50], [34, -34], [34, -16], [-42, -14]], BRONZE, BRONZE_DARK, 4);
      for (const p of [[-28, -36], [-6, -42], [14, -36]] as const) sheet(g, [[p[0], p[1] - 8], [p[0] + 9, p[1]], [p[0], p[1] + 8], [p[0] - 9, p[1]]], '#A79758', BRONZE_DARK, 0);
      sheet(g, [[32, -38], [50, -42], [58, -30], [52, -20], [32, -20]], '#A79758', BRONZE_DARK, 2);
      eye(g, 50, -33);
      for (const x of [-32, 10]) sheet(g, box(x, -82, 7, 34), C.copper, C.copperDark, 2);
      line(g, [[-34, -82], [20, -82]], C.copperDark, 5);
    },
  },
  sluice: {
    w: 50, h: 40, ox: 25, oy: 36,
    draw(g) {
      sheet(g, box(-18, -30, 36, 30), '#5E99A6', '#2E5A66', 2);
      for (const y of [-22, -14, -6]) line(g, [[-14, y], [-5, y - 3], [4, y], [14, y - 3]], C.paper, 1.8);
    },
  },
  // ── 바람귀: 귀 길이가 다른 풍향계, 갈대 다리
  baramgwi: {
    w: 90, h: 110, ox: 44, oy: 104,
    draw(g) {
      line(g, [[-8, -40], [-14, -20], [-10, 0]], '#B59F5B', 4);
      line(g, [[8, -40], [14, -20], [12, 0]], '#B59F5B', 4);
      sheet(g, [[-18, -62], [16, -62], [20, -38], [-20, -38]], '#6E8F6A', '#3E573C', 3);
      sheet(g, [[-14, -84], [22, -80], [18, -60], [-14, -60]], C.paper, C.paperOld, 2);
      eye(g, 8, -72); eye(g, 15, -71);
      sheet(g, [[-12, -84], [-30, -102], [-2, -86]], '#6E8F6A', '#3E573C', 1);
      sheet(g, [[6, -83], [10, -96], [16, -81]], '#6E8F6A', '#3E573C', 1);
    },
  },
  vane: {
    w: 92, h: 30, ox: 46, oy: 15,
    draw(g) {
      line(g, [[-36, 0], [32, 0]], C.copperDark, 4);
      sheet(g, [[28, -9], [42, 0], [28, 9]], C.danger, '#8E2F20', 1);
      sheet(g, [[-40, -10], [-26, 0], [-40, 10], [-32, 0]], C.brass, C.copperDark, 1);
      disc(g, 0, 0, 5, C.brass);
    },
  },
  pinwheel: {
    w: 60, h: 60, ox: 30, oy: 30,
    draw(g) {
      for (let i = 0; i < 4; i++) {
        g.save();
        g.rotate((i * Math.PI) / 2);
        sheet(g, [[0, 0], [0, -26], [17, -14]], i % 2 ? C.danger : C.paper, C.paperOld, 1);
        g.restore();
      }
      disc(g, 0, 0, 4, C.brass);
    },
  },
  // ── 잿눈금: 눈금통 배낭을 진 도마뱀
  jaetnungeum: {
    w: 120, h: 80, ox: 56, oy: 74,
    draw(g) {
      for (const x of [-24, 16]) line(g, [[x, -18], [x + 5, -6], [x + 12, 0]], ASH, 6);
      sheet(g, [[-38, -24], [-20, -34], [24, -32], [44, -44], [60, -34], [56, -24], [30, -14], [-30, -12]], ASH, C.inkDeep, 3);
      disc(g, 49, -36, 3.2, '#FFC95C', null);
      eye(g, 50, -36, 1.6);
      line(g, [[44, -26], [58, -28]], C.danger, 1.8);
      sheet(g, [[-24, -66], [10, -66], [12, -32], [-26, -32]], C.copper, C.copperDark, 3);
      sheet(g, box(-18, -60, 22, 24), GLASS, GLASS, 0);
      sheet(g, box(-18, -48, 22, 12), '#E07B3C', '#E07B3C', 0);
      for (let i = 0; i < 5; i++) line(g, [[-18, -58 + i * 5], [i % 2 ? -13 : -9, -58 + i * 5]], C.inkDeep, 1.4);
    },
  },
  lizardTail: {
    w: 60, h: 34, ox: 54, oy: 14,
    draw(g) {
      sheet(g, [[2, -7], [-22, -2], [-48, 12], [-24, 10], [2, 8]], ASH, C.inkDeep, 2);
      disc(g, -46, 11, 4, '#E07B3C', null);
    },
  },
  // ── 조각숨: 층층이 벌어진 어깨의 조개 장인
  jogaksum: {
    w: 100, h: 104, ox: 48, oy: 98,
    draw(g) {
      for (const x of [-14, 5]) sheet(g, box(x, -18, 10, 18), SHELL_DARK, C.inkDeep, 2);
      sheet(g, [[-18, -60], [18, -60], [22, -16], [-22, -16]], '#5C5570', '#37324A', 3);
      for (let i = 0; i < 3; i++) sheet(g, [[-12 - i * 2, -66 + i * 7], [-36 + i * 4, -62 + i * 9], [-30 + i * 3, -50 + i * 8], [-10, -54 + i * 7]], SHELL, SHELL_DARK, 1);
      for (let i = 0; i < 3; i++) sheet(g, [[12 + i * 2, -66 + i * 7], [36 - i * 4, -62 + i * 9], [30 - i * 3, -50 + i * 8], [10, -54 + i * 7]], SHELL, SHELL_DARK, 1);
      sheet(g, [[-13, -88], [0, -97], [15, -88], [13, -66], [-12, -66]], C.paper, C.paperOld, 2);
      eye(g, 4, -78); eye(g, 11, -78);
      line(g, [[-12, -88], [0, -82], [14, -88]], SHELL_DARK, 2);
    },
  },
  paddle: {
    w: 66, h: 34, ox: 8, oy: 16,
    draw(g) {
      line(g, [[0, 0], [24, 2]], SHELL_DARK, 8);
      sheet(g, [[20, -12], [46, -13], [54, 0], [46, 13], [20, 12]], SHELL, SHELL_DARK, 2);
      line(g, [[28, -6], [46, -6]], C.paper, 2);
    },
  },
  // ── 날접쇠: 달력을 문 새 모양 자동인형
  nalgeop: {
    w: 120, h: 110, ox: 56, oy: 104,
    draw(g) {
      for (const x of [-12, 8]) {
        line(g, [[x, -36], [x - 4, -18], [x + 2, 0]], C.coldDark, 5);
        line(g, [[x - 6, 0], [x + 12, 0]], C.coldDark, 4);
      }
      sheet(g, [[-46, -66], [-20, -78], [18, -66], [20, -42], [-12, -32], [-34, -42]], C.cold, C.coldDark, 4);
      sheet(g, [[-46, -66], [-8, -68], [-20, -46]], '#C9D4D7', C.coldDark, 2);
      sheet(g, [[6, -70], [14, -96], [34, -98], [40, -84], [22, -62]], C.cold, C.coldDark, 3);
      sheet(g, [[36, -94], [56, -86], [38, -82]], C.danger, '#8E2F20', 1);
      disc(g, 28, -89, 4, C.danger);
      disc(g, -14, -56, 7, C.brass, C.copperDark);
    },
  },
  calendar: {
    w: 56, h: 60, ox: 10, oy: 10,
    draw(g) {
      for (const [x, y] of [[8, 4], [0, 0]] as const) {
        sheet(g, box(x, y, 32, 38), C.paper, C.paperOld, 2);
        sheet(g, box(x, y, 32, 8), C.danger, '#8E2F20', 0);
        for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) disc(g, x + 6 + c * 7, y + 15 + r * 8, 1.6, C.paperOld, null);
      }
    },
  },
  // ── 씨앗금고: 네 다리 위 꼬투리 서랍장
  seedvault: {
    w: 110, h: 110, ox: 54, oy: 104,
    draw(g) {
      for (const x of [-36, -18, 10, 28]) sheet(g, [[x, -22], [x + 10, -22], [x + 8, 0], [x + 2, 0]], '#5E4A2C', C.inkDeep, 2);
      for (let i = 0; i < 3; i++) {
        const y = -42 - i * 22;
        const w = 42 - i * 4;
        sheet(g, [[-w, y], [-w + 8, y - 4], [w - 8, y - 4], [w, y], [w - 5, y + 20], [-w + 5, y + 20]], i % 2 ? '#7F9A55' : '#93AE63', '#4B6030', 3);
        disc(g, 4, y + 9, 4, C.brass);
      }
      eye(g, 18, -78, 3.4); eye(g, 29, -78, 3.4);
    },
  },
  podLid: {
    w: 70, h: 28, ox: 35, oy: 22,
    draw(g) {
      sheet(g, [[-30, 0], [-20, -13], [20, -13], [30, 0]], '#7F9A55', '#4B6030', 2);
      sheet(g, [[-6, -13], [0, -20], [6, -13]], C.brass, C.copperDark, 1);
    },
  },
  // ── 백지감독: 도르래에 매달린 빈 인쇄판
  blankmaster: {
    w: 110, h: 130, ox: 54, oy: 124,
    draw(g) {
      for (const x of [-32, 22]) sheet(g, box(x, -14, 12, 14), C.inkSoft, C.inkDeep, 2);
      line(g, [[-24, -88], [0, -112], [24, -88]], C.copperDark, 3);
      disc(g, 0, -112, 9, C.brass, C.copperDark);
      disc(g, 0, -112, 3, C.copperDark, null);
      sheet(g, box(-40, -90, 80, 78), '#4A5A60', C.inkDeep, 5);
      sheet(g, box(-32, -82, 64, 62), '#F7F3EA', C.cold, 0);
      eye(g, 4, -56, 4); eye(g, 22, -56, 4);
      line(g, [[4, -40], [22, -40]], C.inkDeep, 2.4);
      for (const [x, y] of [[-40, -90], [34, -90], [-40, -18], [34, -18]] as const) disc(g, x + 3, y + 3, 3, C.brass, null);
    },
  },
  paperStrip: {
    w: 60, h: 70, ox: 50, oy: 8,
    draw(g) {
      sheet(g, [[0, -5], [-18, -2], [-26, 20], [-42, 34], [-36, 52], [-28, 34], [-14, 24], [-8, 6], [0, 5]], C.paper, C.paperOld, 1);
    },
  },
  // ── 적과 설치물
  flyer: {
    w: 84, h: 96, ox: 44, oy: 90,
    draw(g) {
      sheet(g, [[-38, -62], [6, -74], [34, -60], [6, -54]], C.cold, C.coldDark, 2);
      sheet(g, [[6, -74], [34, -88], [34, -60]], '#C9D4D7', C.coldDark, 1);
      sheet(g, [[-10, -70], [14, -92], [12, -68]], C.coldDark, C.inkDeep, 1);
      disc(g, -20, -64, 3.4, C.danger, C.inkDeep, 1);
    },
  },
  wall: {
    w: 64, h: 92, ox: 32, oy: 86,
    draw(g) {
      sheet(g, [[-22, 0], [-18, -54], [-6, -72], [8, -70], [20, -50], [22, 0]], '#7F9A55', '#4B6030', 4);
      for (const x of [-10, 2, 12]) line(g, [[x, -4], [x * 0.7, -56]], '#4B6030', 2);
      sheet(g, [[0, -70], [-16, -84], [2, -80]], '#B9CF84', '#4B6030', 1);
    },
  },
  seed: {
    w: 34, h: 28, ox: 17, oy: 24,
    draw(g) {
      sheet(g, [[-12, -8], [-4, -18], [8, -16], [13, -6], [4, 0], [-8, 0]], C.brass, C.copperDark, 2);
      line(g, [[-6, -10], [6, -8]], C.copperDark, 1.6);
    },
  },
} satisfies Record<string, Part>;

export interface Theme {
  sky: readonly [string, string, string];
  far: readonly [string, string];
  near: readonly [string, string];
  light: string;
  ground: string;
  stripe: string;
  /** 집들 사이에 세우는 골목의 상징 */
  motif: (g: Ctx, x: number, y: number) => void;
}
const dark = (g: Ctx, color: string) => {
  g.fillStyle = color;
};
const none = () => {};

/** 골목마다 하늘, 지붕, 바닥 색과 상징물을 바꾼다. y 는 땅 높이. */
export const THEMES: Record<string, Theme> = {
  '1-1': { sky: [C.inkDeep, '#1E434D', '#3B666C'], far: ['#234650', '#1B3A44'], near: ['#2A515B', '#1B3C46'], light: '#F0C56C', ground: C.paperDim, stripe: 'rgba(127,67,38,.16)', motif: none },
  '1-2': {
    sky: ['#141C33', '#2B3A5C', '#5A6A86'], far: ['#2C3B58', '#222E48'], near: ['#384A69', '#26344F'], light: '#FFD78A', ground: '#D9D2C4', stripe: 'rgba(60,74,105,.2)',
    motif: (g, x, y) => { dark(g, '#1D2940'); g.fillRect(x, y - 150, 90, 10); for (const d of [14, 74]) { g.beginPath(); g.arc(x + d, y - 134, 13, 0, 7); g.fill(); } g.fillRect(x + 8, y - 178, 74, 28); },
  },
  '1-3': {
    sky: ['#2A1830', '#5B3350', '#9A5F62'], far: ['#4F3049', '#3C2238'], near: ['#613B52', '#43283C'], light: '#FFE0A3', ground: '#EAD9C6', stripe: 'rgba(120,50,60,.16)',
    motif: (g, x, y) => { dark(g, '#EFDFC6'); g.globalAlpha = 0.55; g.fillRect(x, y - 190, 70, 84); dark(g, '#A23B36'); g.fillRect(x, y - 190, 70, 16); g.globalAlpha = 1; },
  },
  '2-1': {
    sky: ['#0D2233', '#1E4C63', '#5A98A1'], far: ['#23495A', '#193845'], near: ['#2C5B6C', '#1D4453'], light: '#FFE6A6', ground: '#C9BFA4', stripe: 'rgba(40,80,95,.22)',
    motif: (g, x, y) => { dark(g, '#142F3C'); g.fillRect(x + 40, y - 200, 6, 200); g.beginPath(); g.moveTo(x + 46, y - 194); g.lineTo(x + 108, y - 70); g.lineTo(x + 46, y - 70); g.fill(); },
  },
  '2-2': {
    sky: ['#10201F', '#27443F', '#5E7F6F'], far: ['#2A4540', '#1E3530'], near: ['#34554E', '#22403A'], light: '#E9F0B6', ground: '#D3D2BE', stripe: 'rgba(40,70,60,.2)',
    motif: (g, x, y) => { dark(g, '#162D29'); g.fillRect(x, y - 130, 12, 130); g.fillRect(x + 80, y - 130, 12, 130); g.fillRect(x - 8, y - 142, 108, 16); },
  },
  '2-3': {
    sky: ['#1D1F14', '#4A4A28', '#93874C'], far: ['#4B4A2C', '#39381F'], near: ['#5D5A34', '#444225'], light: '#FFD98C', ground: '#DCCB9A', stripe: 'rgba(95,80,30,.2)',
    motif: (g, x, y) => { dark(g, '#34331C'); g.fillRect(x, y - 150, 70, 150); g.beginPath(); g.ellipse(x + 35, y - 150, 35, 34, 0, Math.PI, 0); g.fill(); },
  },
  '3-1': {
    sky: ['#17232B', '#37515A', '#7F9A93'], far: ['#39525A', '#2A3F47'], near: ['#47656B', '#304A51'], light: '#FFCB7A', ground: '#DDD5BD', stripe: 'rgba(70,100,90,.22)',
    motif: (g, x, y) => { for (let i = 0; i < 4; i++) { dark(g, i % 2 ? '#B85C43' : '#D9C79E'); g.globalAlpha = 0.6; g.beginPath(); g.moveTo(x + i * 26, y - 96); g.lineTo(x + 26 + i * 26, y - 96); g.lineTo(x + 13 + i * 26, y - 70); g.fill(); } g.globalAlpha = 1; },
  },
  '3-2': {
    sky: ['#1B1313', '#44241D', '#8A4A2E'], far: ['#3F2823', '#2E1C19'], near: ['#50322A', '#36211D'], light: '#FF9F55', ground: '#C9B9A4', stripe: 'rgba(80,35,25,.22)',
    motif: (g, x, y) => { dark(g, '#241614'); g.fillRect(x + 20, y - 230, 34, 230); g.fillRect(x + 12, y - 238, 50, 14); },
  },
  '3-3': {
    sky: ['#101418', '#39434A', '#A7AFAE'], far: ['#3E484E', '#2D363B'], near: ['#4C585E', '#353F45'], light: '#F7F3EA', ground: '#EFECE2', stripe: 'rgba(60,70,75,.14)',
    motif: (g, x, y) => { dark(g, '#F7F3EA'); g.globalAlpha = 0.35; g.fillRect(x, y - 210, 96, 120); g.globalAlpha = 1; dark(g, '#20282C'); g.fillRect(x - 6, y - 92, 108, 12); },
  },
};
