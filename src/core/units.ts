import { ASSUMED } from '../data/battleData';
import { computeDamage, hitAlly, hitEnemy } from './combat';
import { type BattleState, type Enemy, EPS, isStaggered, type Soldier, type TargetRef } from './state';

interface AllyTarget {
  ref: TargetRef;
  x: number;
  dist: number;
  order: number;
}

/** 가까운 순, 같으면 먼저 생성된 순. */
function nearestEnemy(s: BattleState, x: number, range: number, preferFlying = false): Enemy | undefined {
  let best: Enemy | undefined;
  for (const e of s.enemies) {
    const d = Math.abs(e.x - x);
    if (d > range + EPS) continue;
    if (best) {
      if (preferFlying && best.flying !== e.flying) {
        if (best.flying) continue;
      } else if (d >= Math.abs(best.x - x) - EPS) continue;
    }
    best = e;
  }
  return best;
}

function alliesInRange(s: BattleState, x: number, range: number): AllyTarget[] {
  const out: AllyTarget[] = [];
  const add = (ref: TargetRef, ax: number, order: number) => {
    const dist = Math.abs(ax - x);
    if (dist <= range + EPS) out.push({ ref, x: ax, dist, order });
  };
  if (s.active !== null) add({ t: 'hero', slot: s.active }, s.heroX, 0);
  for (const u of s.soldiers) add({ t: 'soldier', id: u.id }, u.x, u.id);
  add({ t: 'base' }, s.data.base.x, Number.MAX_SAFE_INTEGER);
  return out.sort((a, b) => (Math.abs(a.dist - b.dist) > EPS ? a.dist - b.dist : a.order - b.order));
}

const rangeOf = (s: BattleState, e: Enemy) => (e.kind === 'warden' ? s.data.boss : s.data.enemies[e.kind]).attackRangeM;
/** 방패병의 인원 제한을 받는 적: 근접 일반 적. 포병과 파수꾼은 제외. */
const isHoldable = (e: Enemy) => e.kind !== 'warden' && e.kind !== 'gun';

/** 방패병 한 명당 일반 적 둘까지만 붙잡도록 자리를 나눈다. 이미 붙은 적이 우선이다. */
function assignHolds(s: BattleState): void {
  const held = new Map<number, number>();
  const shields = new Map<number, Soldier>();
  for (const u of s.soldiers) if (u.kind === 'shield') shields.set(u.id, u);
  const take = (e: Enemy, u: Soldier): boolean => {
    const n = held.get(u.id) ?? 0;
    if (n >= ASSUMED.shieldHoldCount || Math.abs(u.x - e.x) > rangeOf(s, e) + EPS) return false;
    held.set(u.id, n + 1);
    e.heldBy = u.id;
    return true;
  };
  for (const e of s.enemies) {
    const u = e.heldBy === null ? undefined : shields.get(e.heldBy);
    if (!u || !take(e, u)) e.heldBy = null;
  }
  for (const e of s.enemies) {
    if (e.heldBy !== null || !isHoldable(e)) continue;
    for (const t of alliesInRange(s, e.x, rangeOf(s, e))) {
      const u = t.ref.t === 'soldier' ? shields.get(t.ref.id) : undefined;
      if (u && take(e, u)) break;
    }
  }
}

function enemyTarget(s: BattleState, e: Enemy): AllyTarget | undefined {
  return alliesInRange(s, e.x, rangeOf(s, e)).find((t) => {
    if (t.ref.t !== 'soldier' || !isHoldable(e)) return true;
    const id = t.ref.id;
    // 정원이 찬 방패병은 지나쳐 간다.
    return s.soldiers.find((u) => u.id === id)?.kind !== 'shield' || e.heldBy === id;
  });
}

export function moveUnits(s: BattleState): void {
  const dt = 1 / s.data.ticksPerSecond;
  for (const u of s.soldiers) {
    const def = s.data.soldiers[u.kind];
    if (nearestEnemy(s, u.x, def.attackRangeM)) continue;
    const bonus = s.speedLanes.reduce((b, l) => (u.x >= l.from - EPS && u.x <= l.to + EPS ? Math.max(b, l.bonus) : b), 0);
    u.x = Math.min(s.data.cutter.x - def.attackRangeM, u.x + def.speedMps * (1 + bonus) * dt);
  }
  assignHolds(s);
  for (const e of s.enemies) {
    if (s.tick < e.recoverUntil) continue;
    if (e.kind === 'warden' && (isStaggered(s) || s.boss?.slamLandTick != null)) continue;
    if (enemyTarget(s, e)) continue;
    const speed = e.kind === 'warden' ? s.data.boss.speedMps : s.data.enemies[e.kind].speedMps;
    const slow = s.tick < e.slowUntil ? e.slowAmount : 0;
    e.x = Math.max(s.data.base.x, e.x - speed * (1 - slow) * dt);
  }
}

export function heroAttack(s: BattleState): void {
  if (s.active === null) return;
  const hero = s.heroes[s.active];
  if (s.tick < hero.attackReadyTick) return;
  const def = s.data.heroes[s.active];
  const e = nearestEnemy(s, s.heroX, def.attackRangeM);
  if (e) hitEnemy(s, e, def.atk, 1);
  else if (!s.cutterLocked && s.data.cutter.x - s.heroX <= def.attackRangeM + EPS)
    s.pending.push({ ref: { t: 'cutter' }, amount: computeDamage(def.atk, 1, 0), source: 'ally', heavy: false });
  else return;
  hero.attackReadyTick = s.tick + def.basicAttackTicks;
  s.events.push({ type: 'attack', by: 'hero', id: s.active, kind: def.id, fromX: s.heroX, toX: e ? e.x : s.data.cutter.x });
}

export function soldierAttacks(s: BattleState): void {
  for (const u of s.soldiers) {
    if (s.tick < u.attackReadyTick) continue;
    const def = s.data.soldiers[u.kind];
    const e = nearestEnemy(s, u.x, def.attackRangeM, u.kind === 'ranged');
    if (e) hitEnemy(s, e, def.atk, 1);
    else if (!s.cutterLocked && s.data.cutter.x - u.x <= def.attackRangeM + EPS) {
      const scale = u.kind === 'siege' ? ASSUMED.siegeStructureScale : 1;
      s.pending.push({ ref: { t: 'cutter' }, amount: computeDamage(def.atk, scale, 0), source: 'ally', heavy: u.kind === 'siege' });
    } else continue;
    u.attackReadyTick = s.tick + def.attackTicks;
    s.events.push({ type: 'attack', by: 'soldier', id: u.id, kind: u.kind, fromX: u.x, toX: e ? e.x : s.data.cutter.x });
  }
}

function landShells(s: BattleState): void {
  for (const shell of s.shells) {
    if (s.tick < shell.landTick) continue;
    // 한 발은 설계 수치대로 한 명에게만 들어간다. 착탄점에서 가장 가까운 아군이 맞는다.
    const t = alliesInRange(s, shell.x, ASSUMED.shellRadiusM)[0];
    if (t) hitAlly(s, t.ref, shell.atk, 'gun');
    s.events.push({ type: 'shellLand', x: shell.x });
  }
  s.shells = s.shells.filter((v) => s.tick < v.landTick);
}

function minionAttack(s: BattleState, e: Enemy): void {
  if (e.kind === 'warden' || s.tick < e.attackReadyTick || s.tick < e.recoverUntil) return;
  const t = enemyTarget(s, e);
  if (!t) return;
  const def = s.data.enemies[e.kind];
  e.attackReadyTick = s.tick + def.attackTicks;
  s.events.push({ type: 'attack', by: 'enemy', id: e.id, kind: e.kind, fromX: e.x, toX: t.x });
  if (e.kind === 'gun') {
    const shell = { id: s.nextId++, x: t.x, landTick: s.tick + ASSUMED.shellWarningTicks, atk: def.atk };
    s.shells.push(shell);
    s.events.push({ type: 'shellWarn', id: shell.id, x: shell.x });
    return;
  }
  hitAlly(s, t.ref, def.atk, e.kind);
  if (e.kind === 'rush') e.recoverUntil = s.tick + ASSUMED.rushRecoverTicks;
}

function bossAct(s: BattleState): void {
  const b = s.boss;
  const e = b && s.enemies.find((v) => v.id === b.enemyId);
  if (!b || !e || isStaggered(s)) return;
  const def = s.data.boss;
  if (b.slamLandTick !== null) {
    if (s.tick < b.slamLandTick) return;
    b.slamLandTick = null;
    for (const t of alliesInRange(s, e.x, def.slam.radiusM)) hitAlly(s, t.ref, def.slam.damage, 'slam');
    s.events.push({ type: 'slam', x: e.x });
    return;
  }
  if (s.tick >= b.slamNextTick) {
    b.slamLandTick = s.tick + def.slam.warningTicks;
    b.slamNextTick = s.tick + def.slam.intervalTicks;
    s.events.push({ type: 'slamWarn' });
    return;
  }
  if (s.tick < e.attackReadyTick) return;
  const t = enemyTarget(s, e);
  if (!t) return;
  e.attackReadyTick = s.tick + def.attackTicks;
  hitAlly(s, t.ref, def.atk, 'warden');
  s.events.push({ type: 'attack', by: 'enemy', id: e.id, kind: e.kind, fromX: e.x, toX: t.x });
}

export function enemyAttacks(s: BattleState): void {
  landShells(s);
  for (const e of s.enemies) minionAttack(s, e);
  bossAct(s);
}
