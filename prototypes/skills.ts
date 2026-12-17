import { computeDamage, defOf, grantShield, healHero, healSoldier, hitEnemy, mostHurt, takenMultOf } from '../src/core/combat';
import { clampHeroX, inkEnemy } from '../src/core/skills';
import { type BattleState, type Enemy, EPS, isInked, isMinion, shieldOf, type Soldier } from '../src/core/state';
import type { Lab } from './lab';

/** 기획 문장에 없어서 정한 값 */
export const PROTO_ASSUMED = {
  /** 근접·기동 기술이 닿는 거리 */
  meleeM: 3,
  retreatRangeM: 5,
  /** 원거리·제어 기술의 사거리. 역할 기본 사거리를 따른다. */
  rangedM: 10,
  controlM: 8,
  splashM: 2,
  evadeTicks: 30,
  weaveReturnTicks: 30,
  bannerBonus: 0.6,
  barrierAheadM: 2,
  farStrikeM: 10,
  frontCount: 2,
} as const;
const A = PROTO_ASSUMED;

export interface Cast {
  lab: Lab;
  s: BattleState;
  atk: number;
  /** 마무리가 이어받는 주 대상 */
  main: Enemy | undefined;
}
export interface JobSkill {
  /** 손이 닿는 거리. 편성할 때 겹침을 보는 값이다. */
  reachM: number;
  /** 지금 엔진에 없어 새로 필요했던 개념 */
  needs: string[];
  /** 못 만든 부분 */
  missing?: string;
  cast: (c: Cast) => boolean;
}

const near = (s: BattleState) => (a: Enemy, b: Enemy) => Math.abs(a.x - s.heroX) - Math.abs(b.x - s.heroX) || a.id - b.id;
const ahead = (s: BattleState, m: number): Enemy[] =>
  s.enemies.filter((e) => e.kind !== 'wall' && (e.x - s.heroX) * s.facing >= -EPS && (e.x - s.heroX) * s.facing <= m + EPS).sort(near(s));
const around = (s: BattleState, m: number): Enemy[] => s.enemies.filter((e) => Math.abs(e.x - s.heroX) <= m + EPS).sort(near(s));
/** 선두: 수선국에 가장 가까이 온 적 */
const lead = (s: BattleState, m: number): Enemy | undefined => around(s, m).sort((a, b) => a.x - b.x || a.id - b.id)[0];
export const front = (s: BattleState, n: number): Soldier[] => [...s.soldiers].sort((a, b) => b.x - a.x || a.id - b.id).slice(0, n);
const hitAll = (c: Cast, list: Enemy[], scale: number): boolean => {
  for (const e of list) hitEnemy(c.s, e, c.atk, scale);
  c.main = list[0];
  return list.length > 0;
};
const advance = (s: BattleState, m: number) => {
  const from = s.heroX;
  s.heroX = clampHeroX(s, from + s.facing * m);
  return [Math.min(from, s.heroX), Math.max(from, s.heroX)] as const;
};

export const SKILLS: Record<string, JobSkill> = {
  // @탈꾼
  탈꾼: { reachM: 3, needs: [], cast: (c) => hitAll(c, around(c.s, 3), 1.55) },
  // @뱃사공
  뱃사공: {
    reachM: A.retreatRangeM, needs: [],
    cast(c) {
      const hit = hitAll(c, ahead(c.s, A.retreatRangeM).slice(0, 2), 1.1);
      c.s.heroX = clampHeroX(c.s, c.s.heroX - c.s.facing * 3);
      return hit;
    },
  },
  // @측량사
  측량사: {
    reachM: 5, needs: [],
    cast(c) {
      const { s } = c;
      const to = s.heroX + s.facing * 5;
      s.slowZones.push({ id: s.nextId++, from: Math.min(s.heroX, to), to: Math.max(s.heroX, to), until: s.tick + 240, amount: 0.45 });
      c.main = ahead(s, 5)[0];
      return true;
    },
  },
  // @지휘자
  지휘자: {
    reachM: 0, needs: ['병사 공격 속도'],
    cast(c) {
      c.lab.haste.push({ until: c.s.tick + 300, bonus: 0.2 });
      return c.s.soldiers.length > 0;
    },
  },
  // @대장장이
  대장장이: {
    reachM: 3, needs: [],
    cast(c) {
      const e = lead(c.s, A.meleeM);
      if (!e) return false;
      return hitAll(c, [e, e, e], 0.65);
    },
  },
  // @잠수부
  잠수부: {
    reachM: 4, needs: ['포격 회피'],
    cast(c) {
      advance(c.s, 4);
      c.lab.evadeUntil = c.s.tick + A.evadeTicks;
      return true;
    },
  },
  // @관측원
  관측원: {
    reachM: A.rangedM, needs: ['대상을 따라가는 지연 타격'],
    cast(c) {
      c.main = ahead(c.s, A.rangedM).at(-1);
      if (c.main) c.lab.delayed.push({ enemyId: c.main.id, tick: c.s.tick + 48, atk: c.atk, scale: 2.1 });
      return c.main !== undefined;
    },
  },
  // @전령
  전령: {
    reachM: 0, needs: [],
    cast(c) {
      c.s.speedLanes.push({ id: c.s.nextId++, from: 0, to: c.s.data.meters, until: c.s.tick + 240, bonus: 0.35 });
      return c.s.soldiers.length > 0;
    },
  },
  // @등대지기
  등대지기: {
    reachM: 0, needs: ['포격 가로채기'],
    cast(c) {
      c.lab.intercept = { left: 3, until: c.s.tick + 180 };
      return true;
    },
  },
  // @집배원
  집배원: {
    reachM: 6, needs: [],
    cast(c) {
      const [from, to] = advance(c.s, 6);
      hitAll(c, c.s.enemies.filter((e) => e.x >= from - EPS && e.x <= to + EPS), 0.8);
      return true;
    },
  },
  // @불꽃지기
  불꽃지기: {
    reachM: A.rangedM, needs: ['대상을 따라가는 지연 타격'],
    cast(c) {
      const list = ahead(c.s, A.rangedM).slice(0, 2);
      for (const e of list) for (let i = 1; i <= 4; i++) c.lab.delayed.push({ enemyId: e.id, tick: c.s.tick + 60 * i, atk: c.atk, scale: 0.35 });
      c.main = list[0];
      return list.length > 0;
    },
  },
  // @필경사
  필경사: {
    reachM: A.controlM, needs: [],
    cast(c) {
      const list = ahead(c.s, A.controlM).slice(0, 3);
      for (const e of list) inkEnemy(c.s, e, 240);
      c.main = list[0];
      return list.length > 0;
    },
  },
  // @목수
  목수: {
    reachM: A.barrierAheadM, needs: ['세워 두는 벽'],
    cast(c) {
      const { s } = c;
      const x = s.heroX + s.facing * A.barrierAheadM;
      const id = s.nextId++;
      s.soldiers.push({ id, kind: 'shield', x, hp: 320, maxHp: 320, shield: { amount: 0, until: 0 }, attackReadyTick: 1e9, nextShotBonus: 0, huskBurst: null });
      c.lab.barrier = { id, x, until: s.tick + 180 };
      return true;
    },
  },
  // @곡예사
  곡예사: {
    reachM: 5, needs: [],
    cast(c) {
      advance(c.s, 5);
      hitAll(c, around(c.s, A.splashM), 1.3);
      return true;
    },
  },
  // @직조사
  직조사: {
    reachM: A.rangedM, needs: ['대상을 따라가는 지연 타격'],
    cast(c) {
      const list = ahead(c.s, A.rangedM);
      for (const e of list) c.lab.delayed.push({ enemyId: e.id, tick: c.s.tick + A.weaveReturnTicks, atk: c.atk, scale: 0.8 });
      return hitAll(c, list, 0.8);
    },
  },
  // @약사
  약사: {
    reachM: 0, needs: [],
    cast(c) {
      const { s } = c;
      const hero = s.heroes[c.lab.slot];
      const list = [
        ...mostHurt(s).map((u) => ({ miss: u.maxHp - u.hp, heal: () => healSoldier(s, u, 140) })),
        { miss: s.data.heroes[c.lab.slot].hp - hero.hp, heal: () => healHero(s, c.lab.slot, 140) },
      ].filter((v) => v.miss > 0).sort((a, b) => b.miss - a.miss);
      for (const v of list.slice(0, 2)) v.heal();
      return true;
    },
  },
  // @종지기
  종지기: {
    reachM: 0, needs: [],
    cast(c) {
      for (const u of front(c.s, 2)) grantShield(c.s, u, 150, 240);
      return c.s.soldiers.length > 0;
    },
  },
  // @나무꾼
  나무꾼: {
    reachM: 3, needs: [],
    cast(c) {
      const e = lead(c.s, A.meleeM);
      if (!e) return false;
      e.shield.amount -= Math.min(shieldOf(c.s, e), 200);
      return hitAll(c, [e], 1.4);
    },
  },
  // @도예가
  도예가: {
    reachM: A.rangedM, needs: [],
    cast(c) {
      const e = ahead(c.s, A.rangedM)[0];
      if (!e) return false;
      for (const v of c.s.enemies) if (v !== e && Math.abs(v.x - e.x) <= A.splashM + EPS) hitEnemy(c.s, v, c.atk, 0.5);
      return hitAll(c, [e], 1.2);
    },
  },
  // @제본사
  제본사: {
    reachM: A.controlM, needs: [],
    cast(c) {
      const list = ahead(c.s, A.controlM).filter(isMinion).slice(0, 2);
      for (const e of list) {
        e.slowAmount = 1;
        e.slowUntil = Math.max(e.slowUntil, c.s.tick + 120);
      }
      c.main = list[0];
      return list.length > 0;
    },
  },
  // @문지기
  문지기: {
    reachM: A.controlM, needs: ['도발'],
    cast(c) {
      const list = ahead(c.s, A.controlM).filter(isMinion).slice(0, 2);
      for (const e of list) c.lab.taunts.push({ enemyId: e.id, until: c.s.tick + 120 });
      c.main = list[0];
      return list.length > 0;
    },
  },
  // @조율사
  조율사: {
    reachM: A.controlM, needs: ['큰 기술 취소'],
    missing: '일반 적에게는 취소할 준비 동작이 없어 보스에게만 듣는다',
    cast(c) {
      const b = c.s.boss;
      c.main = b ? ahead(c.s, A.controlM).find((e) => e.id === b.enemyId) : undefined;
      if (!b || !c.main || b.slamLandTick === null) return false;
      b.slamLandTick = null;
      b.aimX = [];
      return true;
    },
  },
  // @안내원
  안내원: {
    reachM: 0, needs: [],
    missing: '아군이 감속에 걸리는 일이 없어 감속 해제는 효과가 없다',
    cast(c) {
      for (const u of mostHurt(c.s).slice(0, 3)) healSoldier(c.s, u, 100);
      return c.s.soldiers.length > 0;
    },
  },
  // @석공
  석공: {
    reachM: 3, needs: [],
    cast(c) {
      const list = ahead(c.s, 3);
      const hit = hitAll(c, list, 1.5);
      for (const e of list) {
        e.defDown = Math.max(c.s.tick < e.defDownUntil ? e.defDown : 0, 10);
        e.defDownUntil = Math.max(e.defDownUntil, c.s.tick + 180);
      }
      return hit;
    },
  },
  // @기수
  기수: {
    reachM: 4, needs: [],
    cast(c) {
      const [from, to] = advance(c.s, 4);
      c.s.speedLanes.push({ id: c.s.nextId++, from, to, until: c.s.tick + 180, bonus: A.bannerBonus });
      return true;
    },
  },
  // @검표원
  검표원: {
    reachM: A.controlM, needs: [],
    cast(c) {
      const list = ahead(c.s, A.controlM).filter(isMinion).slice(0, 2);
      for (const e of list) e.stunUntil = Math.max(e.stunUntil, c.s.tick + 90);
      c.main = list[0];
      return list.length > 0;
    },
  },
  // @수리공
  수리공: {
    reachM: 0, needs: ['기지 복구'],
    cast(c) {
      c.s.baseHp = Math.min(c.s.data.base.hp, c.s.baseHp + 85);
      return true;
    },
  },
  // @갑판장
  갑판장: {
    reachM: 0, needs: ['아군 밀림과 밀림 면역'],
    missing: '지금 엔진에는 아군을 미는 적이 없어 면역이 하는 일이 없다',
    cast: () => true,
  },
  // @인쇄공
  인쇄공: {
    reachM: 3, needs: [],
    cast(c) {
      const list = around(c.s, 3);
      for (const e of list) hitEnemy(c.s, e, c.atk, isInked(c.s, e) ? 1.9 : 1.2);
      c.main = list[0];
      return list.length > 0;
    },
  },
  // @궁수
  궁수: { reachM: A.rangedM, needs: [], cast: (c) => hitAll(c, ahead(c.s, A.rangedM).slice(0, 3), 1.05) },
  // @끝
};

/** 역할마다 하나씩 공통으로 쓰는 세 번째 기술 마무리 */
export const FINISHERS: Record<string, (c: Cast, fromX: number) => void> = {
  근접(c) {
    if (c.main) c.s.pending.push({ ref: { t: 'enemy', id: c.main.id }, amount: computeDamage(c.atk, 1.8, defOf(c.s, c.main), takenMultOf(c.s, c.main)), source: 'ally', heavy: true });
  },
  기동(c, fromX) {
    const e = ahead(c.s, A.farStrikeM).at(-1);
    if (e) hitEnemy(c.s, e, c.atk, 1.2, true);
    c.s.heroX = fromX;
  },
  제어(c) {
    for (const e of around(c.s, A.controlM).slice(0, 5)) c.lab.vulnerable.push({ enemyId: e.id, bonus: 0.25, until: c.s.tick + 240 });
  },
  지원(c) {
    healHero(c.s, c.lab.slot, c.s.data.heroes[c.lab.slot].hp * 0.2);
    for (const u of c.s.soldiers) healSoldier(c.s, u, u.maxHp * 0.2);
  },
  원거리(c) {
    const { main } = c;
    if (main) for (const e of c.s.enemies) if (Math.abs(e.x - main.x) <= A.splashM + EPS) hitEnemy(c.s, e, c.atk, 1.1, true);
  },
  방어(c) {
    for (const u of front(c.s, A.frontCount)) grantShield(c.s, u, Math.round(u.maxHp * 0.25), 300);
  },
};
