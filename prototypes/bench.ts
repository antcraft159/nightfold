import { spawnBoss, spawnEnemy } from '../src/core/director';
import { useSkill } from '../src/core/skills';
import { type BattleState, createBattle, type EnemyKind, type Soldier } from '../src/core/state';
import type { HeroDef, SoldierKind } from '../src/data/battleData';
import { type HeroInfo, HEROES, type Role } from '../src/data/heroes';
import { buildBattle } from '../src/data/stages';
import { castCandidate } from './cast';
import { newLab, stepLab } from './lab';
import { type Candidate, type Extra, readExtra } from './select';

export const SCENES = ['무리', '보호막', '보스 예고', '다친 아군', '접근'] as const;
export type Scene = (typeof SCENES)[number];
export const METRICS = ['피해', '저지', '피해 감소', '회복', '기지', '지휘력', '이동', '먹표'] as const;
export type Metric = (typeof METRICS)[number];
export type Outcome = Record<Metric, number>;
const WATCH_TICKS = 300;
const TOUGH = 1_000_000;

/** 세 번째 칸에 재려는 대원을 둔 같은 장면을 만든다. */
function stage(scene: Scene, def: HeroDef): BattleState {
  const data = buildBattle('1-1', [HEROES[0]!.def.id, HEROES[1]!.def.id, HEROES[2]!.def.id]);
  const s = createBattle({ ...data, heroes: [data.heroes[0], data.heroes[1], def] });
  s.nextWave = 99;
  s.active = 2;
  s.heroX = 30;
  s.command = 20;
  const enemy = (kind: EnemyKind, x: number, shield = 0) => {
    const e = spawnEnemy(s, kind, x);
    e.hp = e.maxHp = TOUGH; // 쓰러져서 피해가 잘리지 않게 한다.
    e.shield.amount = shield;
  };
  const soldier = (kind: SoldierKind, x: number): Soldier => {
    const { hp } = s.data.soldiers[kind];
    const u: Soldier = { id: s.nextId++, kind, x, hp, maxHp: hp, shield: { amount: 0, until: 0 }, attackReadyTick: 0, nextShotBonus: 0, huskBurst: null };
    s.soldiers.push(u);
    return u;
  };
  const troop = [soldier('shield', 31), soldier('shield', 30.5), soldier('ranged', 27)];
  switch (scene) {
    case '접근':
      // 아직 맞붙지 않았다. 늦추기, 벽, 병사 가속이 드러나는 장면이다.
      troop.forEach((u, i) => (u.x = 24 - i * 2));
      for (const x of [34, 35, 36, 37]) enemy('scout', x);
      enemy('rush', 38);
      break;
    case '무리':
      for (const x of [32, 32.5, 33, 34, 36]) enemy('scout', x);
      enemy('gun', 38);
      break;
    case '보호막':
      for (const x of [32, 32.5, 34]) enemy('block', x, 300);
      break;
    case '보스 예고': {
      enemy('scout', 32);
      spawnBoss(s);
      const b = s.enemies.at(-1)!;
      b.x = 33;
      b.hp = b.maxHp = TOUGH;
      s.boss!.slamLandTick = 60;
      s.boss!.slamNextTick = 480;
      break;
    }
    case '다친 아군':
      for (const u of troop) u.hp = Math.round(u.maxHp * 0.4);
      for (const h of s.heroes) h.hp = Math.round(s.data.heroes[h.slot].hp * 0.5);
      s.baseHp -= 1000;
      for (const x of [32, 33]) enemy('scout', x);
      enemy('gun', 38);
  }
  return s;
}

interface Tally {
  damage: number;
  advance: number;
  lost: number;
  healed: number;
  base: number;
  command: number;
  x: number;
  marks: number;
}
function watch(scene: Scene, def: HeroDef, act: (lab: ReturnType<typeof newLab>) => boolean): Tally & { used: boolean } {
  const s = stage(scene, def);
  const lab = newLab(s, 2);
  const x0 = s.heroX;
  const start = s.enemies.map((e) => ({ id: e.id, x: e.x, pool: e.hp + e.shield.amount }));
  const base0 = s.baseHp;
  s.events = [];
  const used = act(lab);
  const x = s.heroX - x0;
  const command = s.command - 20;
  const base = s.baseHp - base0;
  let healed = 0;
  let lost = 0;
  let marks = 0;
  const count = () => {
    for (const e of s.events) {
      if (e.type === 'mark') marks++;
      if (e.type === 'heal') healed += e.amount;
      if (e.type === 'damage' && (e.target === 'hero' || e.target === 'soldier' || e.target === 'base')) lost += e.amount;
    }
  };
  count();
  for (let t = 0; t < WATCH_TICKS; t++) {
    stepLab(lab);
    count();
  }
  let damage = 0;
  let advance = 0;
  for (const b of start) {
    const e = s.enemies.find((v) => v.id === b.id);
    if (!e) continue;
    damage += b.pool - (e.hp + e.shield.amount);
    advance += b.x - e.x;
  }
  return { damage, advance, lost, healed, base, command, x, marks, used };
}

/** 같은 장면을 기술 없이, 기술을 써서 5초씩 돌린 차이. */
export function measure(scene: Scene, def: HeroDef, act: (lab: ReturnType<typeof newLab>) => boolean): Outcome & { used: boolean } {
  const without = watch(scene, def, () => false);
  const w = watch(scene, def, act);
  return {
    피해: w.damage - without.damage,
    저지: without.advance - w.advance,
    '피해 감소': without.lost - w.lost,
    회복: w.healed - without.healed,
    기지: w.base - without.base,
    지휘력: w.command - without.command,
    이동: w.x,
    먹표: w.marks - without.marks,
    used: w.used,
  };
}

const ROLE_BASE = new Map<Role, HeroDef>(HEROES.map((h) => [h.def.role, h.def]));
export const candidateDef = (c: Candidate): HeroDef => ({ ...ROLE_BASE.get(c.role)!, id: c.id, name: c.name });

export interface Profile {
  id: string;
  name: string;
  role: string;
  base: Record<Scene, Outcome & { used: boolean }>;
  third: Record<Scene, Outcome & { used: boolean }>;
}
const scenes = <T>(f: (v: Scene) => T) => Object.fromEntries(SCENES.map((v) => [v, f(v)])) as Record<Scene, T>;

export function profileCandidate(c: Candidate, extra: Extra | null = readExtra(c.effect)): Profile {
  const def = candidateDef(c);
  const go = (third: boolean) => scenes((v) => measure(v, def, (lab) => castCandidate(lab, c, third, extra)));
  return { id: c.id, name: c.name, role: c.role, base: go(false), third: go(true) };
}
/** 이미 만든 대원은 실제 엔진의 기술을 그대로 쓴다. 세 번째일 때 덧대기 보호막은 빼고 잰다. */
export function profileHero(h: HeroInfo): Profile {
  const go = (third: boolean) =>
    scenes((v) =>
      measure(v, h.def, ({ s }) => {
        if (third) s.chain = { slots: [0, 1], startX: s.heroX, lastTick: s.tick };
        const relay = s.data.relay;
        s.data = { ...s.data, relay: { ...relay, shield: { ...relay.shield, amount: 0 } } };
        const ok = useSkill(s);
        s.data = { ...s.data, relay };
        return ok;
      }),
    );
  return { id: h.def.id, name: h.def.name, role: h.def.role, base: go(false), third: go(true) };
}

/** 지휘력 1점의 값어치: 방패병의 체력 ÷ 소환 비용 */
export const hpPerCommand = (): number => {
  const { hp, cost } = buildBattle('1-1', [HEROES[0]!.def.id, HEROES[1]!.def.id, HEROES[2]!.def.id]).soldiers.shield;
  return hp / cost;
};
const HP_LIKE: readonly Metric[] = ['피해 감소', '회복', '기지', '지휘력'];
/**
 * 지표를 0~1 로 맞춘 뒤, 모든 장면에서 가장 크게 벌어진 차이를 거리로 쓴다.
 * 체력으로 바꿔 볼 수 있는 네 지표는 같은 자로 잰다. 나머지는 저마다의 최댓값으로 나눈다.
 */
export function distances(list: readonly Profile[]): (a: Profile, b: Profile) => number {
  const unit = (m: Metric) => (m === '지휘력' ? hpPerCommand() : 1);
  const top = (m: Metric) => unit(m) * Math.max(1e-9, ...list.flatMap((p) => SCENES.flatMap((v) => [Math.abs(p.base[v][m]), Math.abs(p.third[v][m])])));
  const hp = Math.max(...HP_LIKE.map(top));
  const scale = Object.fromEntries(METRICS.map((m) => [m, unit(m) / (HP_LIKE.includes(m) ? hp : top(m))])) as Outcome;
  return (a, b) => {
    let d = 0;
    for (const v of SCENES) for (const m of METRICS) for (const k of ['base', 'third'] as const) d = Math.max(d, Math.abs(a[k][v][m] - b[k][v][m]) * scale[m]);
    return d;
  };
}
/** 역할이 같고 묶음 안 모든 쌍의 거리가 limit 이하인 것끼리 묶는다 (완전 연결). */
export function group(list: readonly Profile[], limit: number, dist = distances(list)): Profile[][] {
  const groups = list.map((p) => [p]);
  for (;;) {
    let best: { i: number; j: number; d: number } | null = null;
    for (let i = 0; i < groups.length; i++)
      for (let j = i + 1; j < groups.length; j++) {
        if (groups[i]![0]!.role !== groups[j]![0]!.role) continue;
        const d = Math.max(...groups[i]!.flatMap((a) => groups[j]!.map((b) => dist(a, b))));
        if (d <= limit && (!best || d < best.d)) best = { i, j, d };
      }
    if (!best) return groups;
    groups[best.i]!.push(...groups[best.j]!);
    groups.splice(best.j, 1);
  }
}
