import { ASSUMED, type MinionKind } from '../data/battleData';
import { computeDamage, hitAlly, hitEnemy } from './combat';
import { type BattleState, bossDanger, type Decoy, type Enemy, EPS, isBoss, isMinion, isStaggered, isStunned, isTaunted, type Soldier, type TargetRef } from './state';

interface AllyTarget {
  ref: TargetRef;
  x: number;
  dist: number;
  order: number;
}

/** 공중의 적은 사수와 대원만 맞힐 수 있다. 사수는 공중을 먼저 노린다. */
type Aim = 'any' | 'ground' | 'preferFlying';
const aimOf = (u: Soldier): Aim => (u.kind === 'ranged' ? 'preferFlying' : 'ground');

/** 가까운 순, 같으면 먼저 생성된 순 */
function nearestEnemy(s: BattleState, x: number, range: number, aim: Aim = 'any'): Enemy | undefined {
  let best: Enemy | undefined;
  for (const e of s.enemies) {
    const d = Math.abs(e.x - x);
    if (d > range + EPS || (aim === 'ground' && e.flying)) continue;
    if (best) {
      if (aim === 'preferFlying' && best.flying !== e.flying) {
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

const statsOf = (s: BattleState, e: Enemy) => (e.kind in s.data.enemies ? s.data.enemies[e.kind as MinionKind] : s.data.boss);
const rangeOf = (s: BattleState, e: Enemy) => statsOf(s, e).attackRangeM;
/** 방패병의 인원 제한을 받는 적: 땅 위의 근접 일반 적 */
const isHoldable = (e: Enemy) => isMinion(e) && e.kind !== 'gun' && !e.flying;
const lureFor = (s: BattleState, e: Enemy): Decoy | undefined =>
  isMinion(e) ? s.decoys.find((d) => s.tick < d.until && Math.abs(d.x - e.x) <= d.radiusM + EPS) : undefined;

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
    const u = e.heldBy === null || isTaunted(s, e) ? undefined : shields.get(e.heldBy);
    if (!u || !take(e, u)) e.heldBy = null;
  }
  for (const e of s.enemies) {
    if (e.heldBy !== null || !isHoldable(e) || isTaunted(s, e)) continue;
    for (const t of alliesInRange(s, e.x, rangeOf(s, e))) {
      const u = t.ref.t === 'soldier' ? shields.get(t.ref.id) : undefined;
      if (u && take(e, u)) break;
    }
  }
}

function enemyTarget(s: BattleState, e: Enemy): AllyTarget | undefined {
  // 도발된 적은 서 있는 대원만 본다.
  if (isTaunted(s, e)) return alliesInRange(s, e.x, rangeOf(s, e)).find((t) => t.ref.t === 'hero');
  return alliesInRange(s, e.x, rangeOf(s, e)).find((t) => {
    if (t.ref.t !== 'soldier') return true;
    const id = t.ref.id;
    // 공중 정찰병은 병사 가운데 사수만 노린다.
    if (e.flying) return s.soldiers.find((u) => u.id === id)?.kind === 'ranged';
    if (!isHoldable(e)) return true;
    // 정원이 찬 방패병은 지나쳐 간다.
    return s.soldiers.find((u) => u.id === id)?.kind !== 'shield' || e.heldBy === id;
  });
}

export function moveUnits(s: BattleState): void {
  const dt = 1 / s.data.ticksPerSecond;
  for (const u of s.soldiers) {
    const def = s.data.soldiers[u.kind];
    if (u.wallUntil !== undefined || nearestEnemy(s, u.x, def.attackRangeM, aimOf(u))) continue;
    const bonus = s.speedLanes.reduce((b, l) => (u.x >= l.from - EPS && u.x <= l.to + EPS ? Math.max(b, l.bonus) : b), 0);
    u.x = Math.min(s.data.cutter.x - def.attackRangeM, u.x + def.speedMps * (1 + bonus) * dt);
  }
  assignHolds(s);
  for (const e of s.enemies) {
    if (e.kind === 'wall' || s.tick < e.recoverUntil || isStunned(s, e)) continue;
    if (isBoss(e) && (isStaggered(s) || s.boss?.slamLandTick != null)) continue;
    const zone = s.slowZones.reduce((m, z) => (e.x >= z.from - EPS && e.x <= z.to + EPS ? Math.max(m, z.amount) : m), 0);
    const pace = statsOf(s, e).speedMps * (1 - Math.max(zone, s.tick < e.slowUntil ? e.slowAmount : 0)) * dt;
    if (isTaunted(s, e)) {
      const gap = s.heroX - e.x;
      if (Math.abs(gap) > rangeOf(s, e) + EPS) e.x += Math.sign(gap) * Math.min(Math.abs(gap), pace);
      continue;
    }
    const lure = lureFor(s, e);
    if (lure) {
      const gap = lure.x - e.x;
      e.x += Math.sign(gap) * Math.min(Math.abs(gap), pace);
      continue;
    }
    if (enemyTarget(s, e)) continue;
    // 뒤에서 쫓던 적은 앞에 아군이 남지 않으면 수선국으로 돌아선다.
    if (e.dir === 1 && !((s.active !== null && s.heroX > e.x) || s.soldiers.some((u) => u.x > e.x))) e.dir = -1;
    e.x = Math.max(s.data.base.x, e.x + e.dir * pace);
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
  if (hero.nextHitBonus > 0) {
    // 부가 효과의 추가 피해는 적힌 값 그대로 들어간다.
    s.pending.push({ ref: e ? { t: 'enemy', id: e.id } : { t: 'cutter' }, amount: hero.nextHitBonus, source: 'ally', heavy: false });
    hero.nextHitBonus = 0;
  }
  hero.attackReadyTick = s.tick + def.basicAttackTicks;
  s.events.push({ type: 'attack', by: 'hero', id: s.active, kind: def.id, fromX: s.heroX, toX: e ? e.x : s.data.cutter.x });
}

export function soldierAttacks(s: BattleState): void {
  const haste = s.tick < s.haste.until ? s.haste.bonus : 0;
  for (const u of s.soldiers) {
    if (u.wallUntil !== undefined || s.tick < u.attackReadyTick) continue;
    const def = s.data.soldiers[u.kind];
    const e = nearestEnemy(s, u.x, def.attackRangeM, aimOf(u));
    const boost = 1 + u.nextShotBonus;
    if (e) hitEnemy(s, e, def.atk, boost);
    else if (!s.cutterLocked && s.data.cutter.x - u.x <= def.attackRangeM + EPS) {
      const scale = u.kind === 'siege' ? ASSUMED.siegeStructureScale : 1;
      s.pending.push({ ref: { t: 'cutter' }, amount: computeDamage(def.atk, scale * boost, 0), source: 'ally', heavy: u.kind === 'siege' });
    } else continue;
    u.nextShotBonus = 0;
    u.attackReadyTick = s.tick + Math.round(def.attackTicks / (1 + haste));
    s.events.push({ type: 'attack', by: 'soldier', id: u.id, kind: u.kind, fromX: u.x, toX: e ? e.x : s.data.cutter.x });
  }
}

function landShells(s: BattleState): void {
  for (const shell of s.shells) {
    if (s.tick < shell.landTick) continue;
    if (s.tick < s.intercept.until && s.intercept.left > 0) {
      s.intercept.left--;
      s.events.push({ type: 'tentBlock', x: shell.x, amount: shell.atk });
      continue;
    }
    // 한 발은 설계 수치대로 한 명에게만 들어간다. 착탄점에서 가장 가까운 아군이 맞는다.
    let atk = shell.atk;
    for (const tent of s.tents) {
      if (atk <= 0 || s.tick >= tent.until || shell.x < tent.from - EPS || shell.x > tent.to + EPS) continue;
      const blocked = Math.min(tent.left, atk);
      tent.left -= blocked;
      tent.blocked += blocked;
      atk -= blocked;
      s.events.push({ type: 'tentBlock', x: shell.x, amount: blocked });
    }
    const t = alliesInRange(s, shell.x, ASSUMED.shellRadiusM).find((v) => v.ref.t !== 'hero' || s.tick >= s.evadeUntil);
    if (t && atk > 0) hitAlly(s, t.ref, atk, 'gun');
    s.events.push({ type: 'shellLand', x: shell.x });
  }
  s.shells = s.shells.filter((v) => s.tick < v.landTick);
}

/** 빈 날짜: 막 공격하려는 순간에 한 번 늦춘다. 걸어오는 동안 지연이 사라지지 않는다. */
function postponed(s: BattleState, e: Enemy): boolean {
  if (e.attackDelay <= 0) return false;
  e.attackReadyTick = s.tick + e.attackDelay;
  e.attackDelay = 0;
  return true;
}

function minionAttack(s: BattleState, e: Enemy): void {
  if (!isMinion(e) || s.tick < e.attackReadyTick || s.tick < e.recoverUntil || isStunned(s, e) || (lureFor(s, e) && !isTaunted(s, e))) return;
  const t = enemyTarget(s, e);
  if (!t || postponed(s, e)) return;
  const def = statsOf(s, e);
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

/** 예고하는 순간의 조준 자리. 이후 대원이 움직여도 따라가지 않는다. */
function aimBossSkill(s: BattleState): number[] {
  const p = s.data.boss.pattern;
  if (p.type === 'calendar') return [s.heroX];
  if (p.type === 'plates') {
    const at = s.lastSkill ?? { x: s.heroX, facing: s.facing };
    return [at.x, at.x + at.facing * p.offsetM];
  }
  return [];
}

function landBossSkill(s: BattleState, e: Enemy): void {
  const p = s.data.boss.pattern;
  const zones = bossDanger(s);
  // 인쇄판은 중심에서 꼭 2m 벗어나면 안전하다.
  const edge = p.type === 'plates' ? -EPS : EPS;
  const hits = (x: number) => zones.some((z) => x >= z.from - edge && x <= z.to + edge);
  switch (p.type) {
    case 'slam':
      for (const t of alliesInRange(s, e.x, p.radiusM)) hitAlly(s, t.ref, p.damage, 'slam');
      s.events.push({ type: 'slam', x: e.x });
      return;
    case 'calendar': {
      // 대원의 바닥을 접는 기술이라 병사는 건드리지 않는다.
      const hit = s.active !== null && hits(s.heroX);
      if (hit && s.active !== null) {
        hitAlly(s, { t: 'hero', slot: s.active }, p.damage, 'calendar');
        s.chain = null;
      }
      for (const z of zones) s.events.push({ type: 'calendar', x: (z.from + z.to) / 2, hit });
      return;
    }
    case 'plates':
      if (s.active !== null && hits(s.heroX)) hitAlly(s, { t: 'hero', slot: s.active }, p.damage, 'plates');
      for (const u of s.soldiers) if (hits(u.x)) hitAlly(s, { t: 'soldier', id: u.id }, p.damage, 'plates');
      s.events.push({ type: 'plates', xs: zones.map((z) => (z.from + z.to) / 2) });
      return;
    case 'seeds':
      for (let i = 1; i <= p.count; i++) s.seeds.push({ id: s.nextId++, x: Math.max(1, e.x - p.gapM * i), growTick: s.tick + p.sproutTicks });
      s.events.push({ type: 'seeds' });
  }
}

function bossAct(s: BattleState): void {
  const b = s.boss;
  const e = b && s.enemies.find((v) => v.id === b.enemyId);
  if (!b || !e || isStaggered(s)) return;
  const def = s.data.boss;
  if (b.slamLandTick !== null) {
    if (s.tick < b.slamLandTick) return;
    landBossSkill(s, e);
    b.slamLandTick = null;
    b.aimX = [];
    return;
  }
  if (s.tick >= b.slamNextTick) {
    b.slamLandTick = s.tick + def.pattern.warningTicks;
    b.slamNextTick = s.tick + def.pattern.intervalTicks;
    b.aimX = aimBossSkill(s);
    s.events.push({ type: 'slamWarn' });
    return;
  }
  if (s.tick < e.attackReadyTick) return;
  const t = enemyTarget(s, e);
  if (!t || postponed(s, e)) return;
  e.attackReadyTick = s.tick + def.attackTicks;
  hitAlly(s, t.ref, def.atk, e.kind);
  s.events.push({ type: 'attack', by: 'enemy', id: e.id, kind: e.kind, fromX: e.x, toX: t.x });
}

export function enemyAttacks(s: BattleState): void {
  landShells(s);
  for (const e of s.enemies) minionAttack(s, e);
  bossAct(s);
}
