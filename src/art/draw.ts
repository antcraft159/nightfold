/** 종이 조각을 그리는 기본 도구 */
export const C = {
  ink: '#142F37',
  inkDeep: '#0C1F26',
  inkSoft: '#2C4C55',
  paper: '#FBF0DB',
  paperDim: '#E6D6B8',
  paperOld: '#C9B48D',
  brass: '#D8A441',
  teal: '#9BD6CD',
  danger: '#E2583E',
  copper: '#B8693C',
  copperDark: '#7F4326',
  cold: '#A9B7BC',
  coldDark: '#5F7279',
} as const;

export type Ctx = CanvasRenderingContext2D;
export type Pt = readonly [number, number];

function trace(g: Ctx, pts: readonly Pt[]): void {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
}

/** 두께가 보이는 종이 조각: 아래로 밀린 단면, 앞면, 가는 외곽선. */
export function sheet(g: Ctx, pts: readonly Pt[], fill: string, edge: string = C.paperOld, depth = 3): void {
  g.save();
  g.lineJoin = 'round';
  g.translate(depth * 0.6, depth);
  trace(g, pts);
  g.fillStyle = edge;
  g.fill();
  g.restore();
  trace(g, pts);
  g.fillStyle = fill;
  g.fill();
  g.lineJoin = 'round';
  g.lineWidth = 1.6;
  g.strokeStyle = C.inkDeep;
  g.stroke();
}
export function disc(g: Ctx, x: number, y: number, r: number, fill: string, stroke: string | null = C.inkDeep, w = 1.6): void {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fillStyle = fill;
  g.fill();
  if (stroke) {
    g.lineWidth = w;
    g.strokeStyle = stroke;
    g.stroke();
  }
}
export function line(g: Ctx, pts: readonly Pt[], color: string, w = 2): void {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.lineWidth = w;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.strokeStyle = color;
  g.stroke();
}
/** 원점은 발밑 가운데. 왼쪽 위로 ox, oy 만큼 여유를 둔 캔버스에 그린다. */
export interface Part {
  w: number;
  h: number;
  ox: number;
  oy: number;
  draw: (g: Ctx) => void;
}
