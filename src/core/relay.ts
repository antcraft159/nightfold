import { grantShield } from './combat';
import { type BattleState, type Enemy, EPS, isMinion, type Slot } from './state';

export type RelayBonus = 'fold' | 'patch';

/** 마지막 성공에서 180틱까지는 유지, 181틱부터 만료. */
export function chainAlive(s: BattleState, tick = s.tick): boolean {
  return s.chain !== null && tick - s.chain.lastTick <= s.data.relay.maxGapTicks;
}

export function relayBonus(s: BattleState, startX: number, endX: number): RelayBonus {
  return Math.abs(endX - startX) >= s.data.relay.foldMinDistanceM - EPS ? 'fold' : 'patch';
}

/** 닫힌 구간 안의 일반 적을 마지막 지점에 가까운 순, 생성 순으로 최대 다섯 고른다. */
export function foldTargets(s: BattleState, startX: number, endX: number): Enemy[] {
  const lo = Math.min(startX, endX) - EPS;
  const hi = Math.max(startX, endX) + EPS;
  return s.enemies
    .filter((e) => isMinion(e) && e.x >= lo && e.x <= hi)
    .sort((a, b) => {
      const d = Math.abs(a.x - endX) - Math.abs(b.x - endX);
      return Math.abs(d) > EPS ? d : a.id - b.id;
    })
    .slice(0, s.data.relay.foldMaxEnemies);
}

/** 성공한 기술을 연계에 올리고 몇 번째인지 돌려준다. 세 번째면 첫 위치도 함께 준다. */
export function pushChain(s: BattleState, slot: Slot, x: number): { step: 1 | 2 | 3; startX: number } {
  const c = s.chain;
  if (!c || !chainAlive(s) || c.slots.includes(slot)) {
    s.chain = { slots: [slot], startX: x, lastTick: s.tick };
    return { step: 1, startX: x };
  }
  c.slots.push(slot);
  c.lastTick = s.tick;
  return { step: c.slots.length as 2 | 3, startX: c.startX };
}

export function applyRelayBonus(s: BattleState, startX: number, endX: number): void {
  s.stats.relays++;
  if (relayBonus(s, startX, endX) === 'fold') {
    const targets = foldTargets(s, startX, endX);
    for (const e of targets) {
      e.x = endX;
      e.heldBy = null;
    }
    s.stats.folds++;
    s.events.push({ type: 'fold', fromX: startX, toX: endX, enemyIds: targets.map((e) => e.id) });
    return;
  }
  const { radiusM, amount, durationTicks } = s.data.relay.shield;
  if (s.active !== null) grantShield(s, s.heroes[s.active], amount, durationTicks);
  for (const u of s.soldiers) if (Math.abs(u.x - endX) <= radiusM + EPS) grantShield(s, u, amount, durationTicks);
  s.stats.patches++;
  s.events.push({ type: 'patch', x: endX, amount });
}

export interface RelayPreview {
  filled: Slot[];
  startX: number;
  distanceM: number;
  ticksLeft: number;
  /** 지금 자리에서 세 번째 기술을 쓰면 나올 결과 */
  bonus: RelayBonus;
  enemies: number;
  /** 지금 선 대원이 기술을 쓰면 세 번째가 되는가 */
  readyForThird: boolean;
}

export function previewRelay(s: BattleState): RelayPreview | null {
  const c = s.chain;
  if (!c || !chainAlive(s)) return null;
  return {
    filled: [...c.slots],
    startX: c.startX,
    distanceM: Math.abs(s.heroX - c.startX),
    ticksLeft: c.lastTick + s.data.relay.maxGapTicks - s.tick,
    bonus: relayBonus(s, c.startX, s.heroX),
    enemies: foldTargets(s, c.startX, s.heroX).length,
    readyForThird: c.slots.length === 2 && s.active !== null && !c.slots.includes(s.active),
  };
}
