import { bossEnemy, type BattleState, type Commands, IDLE, type Slot } from '../../src/core/state';

/** 사람이 낼 수 있는 명령만 쓰는 단순 조작기. 상태를 직접 바꾸지 않는다. */
export function playBot(s: BattleState): Commands {
  const c: Commands = { ...IDLE, summon: [] };
  const count = (k: string) => s.soldiers.filter((u) => u.kind === k).length;
  if (s.command >= 20 && count('shield') < 4) c.summon.push('shield');
  else if (s.command >= 30 && count('ranged') < 5) c.summon.push('ranged');
  else if (s.command >= 45) c.summon.push('siege');
  if (s.active === null) return c;

  const boss = bossEnemy(s);
  const lead = s.soldiers.reduce((m, u) => Math.max(m, u.x), 2);
  const near = s.enemies.reduce((m, e) => Math.min(m, Math.abs(e.x - s.heroX)), 99);
  const danger =
    (boss && s.boss?.slamLandTick != null && Math.abs(boss.x - s.heroX) < 4.5 && s.boss.gauge < 50) ||
    s.shells.some((v) => Math.abs(v.x - s.heroX) < 1.7);
  const goal = Math.min(99, s.enemies.length ? lead : lead + 2);
  c.move = danger ? -1 : s.heroX < goal - 0.5 ? 1 : s.heroX > goal + 1.5 ? -1 : 0;

  const ready = (slot: Slot) => s.heroes[slot].hp > 0 && s.tick >= s.heroes[slot].skillReadyTick;
  const canSwap = s.tick - s.lastSwapTick >= 36;
  if (s.chain || near < 4) {
    const want = ([0, 1, 2] as Slot[]).find((v) => ready(v) && !s.chain?.slots.includes(v));
    if (want !== undefined && (want === s.active || canSwap)) {
      if (want !== s.active) c.swap = want;
      c.skill = true;
    }
  }
  return c;
}
