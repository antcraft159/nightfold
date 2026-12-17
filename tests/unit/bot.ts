import { bossDanger, bossEnemy, type BattleState, type Commands, IDLE, isInked, type Slot } from '../../src/core/state';

/** 사람이 낼 수 있는 명령만 쓰는 단순 조작기. 상태를 직접 바꾸지 않는다. 어떤 편성이든 쓸 수 있다. */
export function playBot(s: BattleState): Commands {
  const c: Commands = { ...IDLE, summon: [] };
  const count = (k: string) => s.soldiers.filter((u) => u.kind === k).length;
  if (s.command >= 20 && count('shield') < 4) c.summon.push('shield');
  else if (s.command >= 30 && count('ranged') < 5) c.summon.push('ranged');
  else if (s.command >= 45) c.summon.push('siege');
  if (s.active === null) return c;

  const x = s.heroX;
  const boss = bossEnemy(s);
  const lead = s.soldiers.reduce((m, u) => Math.max(m, u.x), 2);
  const near = s.enemies.reduce((m, e) => Math.min(m, Math.abs(e.x - x)), 99);
  const seed = s.seeds.find((v) => Math.abs(v.x - x) < 6);
  const goal = Math.min(99, s.enemies.length ? lead : lead + 2);
  c.move = seed ? (seed.x > x ? 1 : -1) : x < goal - 0.5 ? 1 : x > goal + 1.5 ? -1 : 0;

  // 위험 구역이면 가까운 끝으로, 밖이면 안으로 걸어 들어가지 않는다.
  const zones = [...bossDanger(s), ...s.shells.map((v) => ({ from: v.x - 1.5, to: v.x + 1.5 }))];
  const inside = (p: number) => zones.some((z) => p > z.from - 0.3 && p < z.to + 0.3);
  if (inside(x)) {
    let d = 0;
    while (d < 12 && inside(x - d) && inside(x + d)) d += 0.25;
    c.move = !inside(x - d) && x - d >= 0 ? -1 : 1;
  } else if (c.move !== 0 && inside(x + c.move * 0.3)) c.move = 0;

  const ready = (slot: Slot) => s.heroes[slot].hp > 0 && s.tick >= s.heroes[slot].skillReadyTick;
  const canSwap = s.tick - s.lastSwapTick >= 36;
  if (s.chain || near < 4) {
    const press = s.data.heroes.findIndex((h) => h.skill.kind === 'press') as Slot;
    // 강타 예고 중 먹표가 찍힌 보스가 곁에 있으면 맞쪽 인쇄를 먼저 쓴다.
    const finish = press >= 0 && boss && s.boss?.slamLandTick != null && isInked(s, boss) && Math.abs(boss.x - x) <= 3 && ready(press);
    const want = finish ? press : ([0, 1, 2] as Slot[]).find((v) => ready(v) && !s.chain?.slots.includes(v));
    if (want !== undefined && (want === s.active || canSwap)) {
      if (want !== s.active) c.swap = want;
      c.skill = true;
    }
  }
  return c;
}

/** 반응이 느린 사람 흉내: every 틱마다 한 번만 판단하고 그사이 이동은 유지한다. */
export function slowBot(every: number): (s: BattleState) => Commands {
  let held: Commands['move'] = 0;
  return (s) => {
    if (s.tick % every) return { ...IDLE, move: held };
    const c = playBot(s);
    held = c.move;
    return c;
  };
}
