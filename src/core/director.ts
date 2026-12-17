import { ASSUMED, type MinionKind, type SpawnRule } from '../data/battleData';
import { type BattleState, type Enemy, type EnemyKind, frontX } from './state';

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

export function spawnEnemy(s: BattleState, kind: EnemyKind, x: number): Enemy {
  const def = kind === 'warden' ? s.data.boss : s.data.enemies[kind];
  const e: Enemy = {
    id: s.nextId++,
    kind,
    x,
    hp: def.hp,
    maxHp: def.hp,
    def: def.def,
    flying: false,
    attackReadyTick: s.tick,
    recoverUntil: 0,
    inkUntil: 0,
    slowUntil: 0,
    slowAmount: 0,
    heldBy: null,
  };
  s.enemies.push(e);
  return e;
}

function resolveSpawnX(s: BattleState, rule: SpawnRule): number {
  return rule.kind === 'fixed' ? rule.x : Math.min(rule.max, frontX(s) + rule.offset);
}

function spawnWave(s: BattleState, rule: SpawnRule, units: { kind: MinionKind; count: number }[]): void {
  let x = resolveSpawnX(s, rule);
  for (const { kind, count } of units)
    for (let i = 0; i < count; i++) {
      x = clearSpawnX(s, x);
      spawnEnemy(s, kind, x);
      x = Math.min(LAST_SPAWN_X, x + ASSUMED.spawnGapM);
    }
  s.events.push({ type: 'wave', units });
}

export function spawnBoss(s: BattleState): void {
  if (s.bossSpawned) return;
  s.bossSpawned = true;
  const e = spawnEnemy(s, 'warden', clearSpawnX(s, s.data.boss.spawnX));
  s.boss = {
    enemyId: e.id,
    slamNextTick: s.tick + s.data.boss.slam.intervalTicks,
    slamLandTick: null,
    gauge: 0,
    stunnedUntil: null,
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
  if (!s.beaconLit && s.soldiers.some((u) => u.x >= beacon.x)) {
    s.beaconLit = true;
    s.command = Math.min(command.cap, s.command + beacon.gain);
    s.events.push({ type: 'beacon' });
  }
  if (!s.centerCaptured) {
    const inside = (u: { x: number }) => Math.abs(u.x - center.x) <= center.radiusM;
    const holding = s.soldiers.some(inside) && !s.enemies.some(inside);
    s.centerHeldTicks = holding ? s.centerHeldTicks + 1 : 0;
    if (s.centerHeldTicks >= center.holdTicks) {
      s.centerCaptured = true;
      s.soldierSpawnX = center.newSpawnX;
      s.events.push({ type: 'center' });
    }
  }
}
