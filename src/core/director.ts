import { ASSUMED, type MinionKind, type SpawnRule } from '../data/battleData';
import { type BattleState, type Enemy, type EnemyKind, frontX, troops } from './state';

const FOREVER = Number.MAX_SAFE_INTEGER;

const LAST_SPAWN_X = 99;

function overlapsAlly(s: BattleState, x: number): boolean {
  const near = (ax: number) => Math.abs(ax - x) < ASSUMED.spawnGapM;
  return (s.active !== null && near(s.heroX)) || s.soldiers.some((u) => near(u.x));
}

/** 출현 지점이 아군과 겹치면 재단기 쪽으로 민다. */
function clearSpawnX(s: BattleState, x: number): number {
  while (x < LAST_SPAWN_X && overlapsAlly(s, x)) x = Math.min(LAST_SPAWN_X, x + ASSUMED.spawnGapM);
  return x;
}

const wallHp = (s: BattleState) => (s.data.boss.pattern.type === 'seeds' ? s.data.boss.pattern.wallHp : 1);

export function spawnEnemy(s: BattleState, kind: EnemyKind, x: number): Enemy {
  const def = kind === 'wall' ? { hp: wallHp(s), def: 0, shield: 0 } : kind in s.data.enemies ? s.data.enemies[kind as MinionKind] : { ...s.data.boss, shield: 0 };
  const e: Enemy = {
    id: s.nextId++,
    kind,
    x,
    hp: def.hp,
    maxHp: def.hp,
    def: def.def,
    flying: kind === 'flyer',
    shield: { amount: def.shield, until: FOREVER },
    dir: -1,
    stunUntil: 0,
    defDown: 0,
    defDownUntil: 0,
    attackReadyTick: s.tick,
    attackDelay: 0,
    recoverUntil: 0,
    inkUntil: 0,
    slowUntil: 0,
    slowAmount: 0,
    heldBy: null,
    tauntUntil: 0,
    vulnUntil: 0,
    vulnBonus: 0,
  };
  s.enemies.push(e);
  return e;
}

function resolveSpawnX(s: BattleState, rule: SpawnRule): number {
  switch (rule.kind) {
    case 'fixed':
      return rule.x;
    case 'front':
      return Math.min(rule.max, frontX(s) + rule.offset);
    case 'rear':
      return Math.max(rule.min, frontX(s) - rule.offset);
  }
}

function spawnWave(s: BattleState, rule: SpawnRule, units: { kind: MinionKind; count: number }[]): void {
  let x = resolveSpawnX(s, rule);
  for (const { kind, count } of units)
    for (let i = 0; i < count; i++) {
      x = clearSpawnX(s, x);
      const e = spawnEnemy(s, kind, x);
      if (rule.kind === 'rear') e.dir = 1;
      x = Math.min(LAST_SPAWN_X, x + ASSUMED.spawnGapM);
    }
  s.events.push({ type: 'wave', units, rear: rule.kind === 'rear' });
}

export function spawnBoss(s: BattleState): void {
  if (s.bossSpawned) return;
  s.bossSpawned = true;
  const e = spawnEnemy(s, s.data.boss.kind, clearSpawnX(s, s.data.boss.spawnX));
  s.boss = {
    enemyId: e.id,
    slamNextTick: s.tick + s.data.boss.pattern.intervalTicks,
    slamLandTick: null,
    gauge: 0,
    stunnedUntil: null,
    aimX: [],
  };
  s.events.push({ type: 'bossSpawn' });
}

/** 적 부대, 봉화, 중앙 거점, 보스 등장을 진행한다. */
export function runDirector(s: BattleState): void {
  const { waves, boss, beacon, center, command } = s.data;
  for (let w = waves[s.nextWave]; w && s.tick >= w.atTick; w = waves[s.nextWave]) {
    spawnWave(s, w.spawn, w.units);
    s.nextWave++;
  }
  if (!s.bossSpawned) {
    const crossed =
      (s.active !== null && s.heroX >= boss.spawnWhenAllyCrossesM) || s.soldiers.some((u) => u.x >= boss.spawnWhenAllyCrossesM);
    if (crossed || s.tick >= boss.spawnAtTick) spawnBoss(s);
  }
  for (const seed of s.seeds)
    if (s.tick >= seed.growTick) {
      spawnEnemy(s, 'wall', seed.x);
      s.events.push({ type: 'sprout', x: seed.x });
    }
  s.seeds = s.seeds.filter((v) => s.tick < v.growTick);
  if (!s.beaconLit && troops(s).some((u) => u.x >= beacon.x)) {
    s.beaconLit = true;
    s.command = Math.min(command.cap, s.command + beacon.gain);
    s.events.push({ type: 'beacon' });
  }
  if (!s.centerCaptured) {
    const inside = (u: { x: number }) => Math.abs(u.x - center.x) <= center.radiusM;
    const holding = troops(s).some(inside) && !s.enemies.some((e) => e.kind !== 'wall' && inside(e));
    s.centerHeldTicks = holding ? s.centerHeldTicks + 1 : 0;
    if (s.centerHeldTicks >= center.holdTicks) {
      s.centerCaptured = true;
      s.soldierSpawnX = center.newSpawnX;
      s.events.push({ type: 'center' });
    }
  }
}
