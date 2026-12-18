import type { SoldierKind } from '../data/battleData';
import { applyPending } from './combat';
import { runDirector } from './director';
import { chainAlive } from './relay';
import { clampHeroX, collectSeeds, expireFields, markOnLane, runFields, useSkill } from './skills';
import { type BattleState, type Commands, isBoss, type Slot, troops } from './state';
import { enemyAttacks, heroAttack, moveUnits, soldierAttacks } from './units';

/** 'ignored' 는 이미 서 있는 대원을 다시 고른 경우로, 교대 입력이 없던 것과 같다. */
export function trySwap(s: BattleState, slot: Slot): 'ok' | 'ignored' | 'rejected' {
  if (slot === s.active) return 'ignored';
  if (s.active === null || s.heroes[slot].hp <= 0) {
    s.events.push({ type: 'reject', action: 'swap', reason: 'heroDown' });
    return 'rejected';
  }
  if (s.tick - s.lastSwapTick < s.data.relay.swapCooldownTicks) {
    s.events.push({ type: 'reject', action: 'swap', reason: 'swapCooldown' });
    return 'rejected';
  }
  s.active = slot;
  s.lastSwapTick = s.tick;
  s.events.push({ type: 'swap', slot, auto: false });
  return 'ok';
}

export function trySummon(s: BattleState, kind: SoldierKind): boolean {
  const def = s.data.soldiers[kind];
  const reason =
    troops(s).length >= s.data.command.soldierCap
      ? 'soldierCap'
      : s.tick < s.summonReadyTick[kind]
        ? 'summonCooldown'
        : s.command < def.cost
          ? 'command'
          : null;
  if (reason) {
    s.events.push({ type: 'reject', action: 'summon', reason });
    return false;
  }
  s.command -= def.cost;
  s.summonReadyTick[kind] = s.tick + def.cooldownTicks;
  const id = s.nextId++;
  s.soldiers.push({
    id,
    kind,
    x: s.soldierSpawnX,
    hp: def.hp,
    maxHp: def.hp,
    shield: { amount: 0, until: 0 },
    attackReadyTick: s.tick,
    nextShotBonus: 0,
    huskBurst: null,
  });
  s.events.push({ type: 'summon', kind, id });
  return true;
}

function moveHero(s: BattleState, move: -1 | 0 | 1): void {
  s.moving = move !== 0 && s.active !== null;
  if (s.active === null || move === 0) return;
  s.facing = move;
  s.heroX = clampHeroX(s, s.heroX + (move * s.data.heroes[s.active].speedMps) / s.data.ticksPerSecond);
}

/** 시간이 다 된 상태를 정리하고 부활을 처리한다. */
function expire(s: BattleState): void {
  if (s.chain && !chainAlive(s)) s.chain = null;
  s.inkLanes = s.inkLanes.filter((l) => s.tick < l.until);
  s.speedLanes = s.speedLanes.filter((l) => s.tick < l.until);
  expireFields(s);
  const b = s.boss;
  if (b?.stunnedUntil != null && s.tick >= b.stunnedUntil) {
    b.stunnedUntil = null;
    b.gauge = 0;
    s.events.push({ type: 'staggerEnd' });
  }
  for (const h of s.heroes) {
    if (h.respawnTick === null || s.tick < h.respawnTick) continue;
    h.respawnTick = null;
    h.hp = Math.round(s.data.heroes[h.slot].hp * s.data.relay.respawnFraction);
    s.events.push({ type: 'respawn', slot: h.slot });
    if (s.active === null) {
      s.active = h.slot;
      s.heroX = s.data.base.heroStartX;
      s.facing = 1;
      s.events.push({ type: 'swap', slot: h.slot, auto: true });
    }
  }
}

function resolveDeaths(s: BattleState): void {
  for (const e of s.enemies) {
    if (e.hp > 0) continue;
    if (e.kind !== 'wall') s.stats.kills++;
    s.events.push({ type: 'death', target: 'enemy', id: e.id, kind: e.kind, x: e.x });
    if (isBoss(e)) {
      s.boss = null;
      s.seeds = [];
      s.cutterLocked = false;
      s.events.push({ type: 'unlock' });
    }
  }
  s.enemies = s.enemies.filter((e) => e.hp > 0);
  for (const u of s.soldiers) if (u.hp <= 0) s.events.push({ type: 'death', target: 'soldier', id: u.id, kind: u.kind, x: u.x });
  s.soldiers = s.soldiers.filter((u) => u.hp > 0 && (u.wallUntil === undefined || s.tick < u.wallUntil));

  if (s.active === null || s.heroes[s.active].hp > 0) return;
  const fallen = s.heroes[s.active];
  fallen.respawnTick = s.tick + s.data.relay.respawnTicks;
  fallen.shield = { amount: 0, until: 0 };
  s.chain = null;
  s.events.push({ type: 'death', target: 'hero', id: fallen.slot, kind: s.data.heroes[fallen.slot].id, x: s.heroX });
  const next = [1, 2].map((d) => ((fallen.slot + d) % 3) as Slot).find((slot) => s.heroes[slot].hp > 0);
  s.active = next ?? null;
  if (next !== undefined) s.events.push({ type: 'swap', slot: next, auto: true });
}

/** 기지 파괴 → 재단기 파괴 → 시간 초과 순으로 판정한다. 동시 파괴는 패배다. */
export function judge(s: BattleState): void {
  if (s.outcome !== 'running') return;
  if (s.baseHp <= 0) {
    s.outcome = 'lost';
    s.loseReason = 'baseDestroyed';
  } else if (!s.cutterLocked && s.cutterHp <= 0) s.outcome = 'won';
  else if (s.tick >= s.data.maxTicks) {
    s.outcome = 'lost';
    s.loseReason = 'timeout';
  } else return;
  s.events.push({ type: 'end', outcome: s.outcome });
}

/** 전투를 1/60초 진행한다. 이번 틱에 생긴 이벤트는 s.events 에 남는다. */
export function stepBattle(s: BattleState, cmd: Commands): void {
  if (s.outcome !== 'running') return;
  s.events = [];
  expire(s);

  // 명령은 교대 → 소환 → 기술 순. 교대가 거부되면 같은 틱의 기술도 거부한다.
  const swap = cmd.swap === null ? 'ignored' : trySwap(s, cmd.swap);
  for (const kind of cmd.summon) trySummon(s, kind);

  const heroFrom = s.heroX;
  moveHero(s, cmd.move);
  moveUnits(s);
  runDirector(s);
  const ink = s.data.heroes.find((h) => h.skill.kind === 'inkLane')?.skill;
  if (ink?.kind === 'inkLane') for (const lane of s.inkLanes) markOnLane(s, lane, ink);

  if (cmd.skill && swap !== 'rejected') useSkill(s);
  collectSeeds(s, heroFrom);
  runFields(s);
  heroAttack(s);
  soldierAttacks(s);
  enemyAttacks(s);

  applyPending(s);
  resolveDeaths(s);

  s.tick++;
  if (s.tick % s.data.command.ticksPerPoint === 0) s.command = Math.min(s.data.command.cap, s.command + 1);
  judge(s);
}
