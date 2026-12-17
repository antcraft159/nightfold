import type { DashSkill, InkLaneSkill, PressSkill } from '../data/battleData';
import { computeDamage, hitEnemy, takenMultOf } from './combat';
import { applyRelayBonus, pushChain } from './relay';
import { type BattleState, type Enemy, EPS, type InkLane, isInked, isStaggered, type Slot } from './state';

export const HERO_MIN_X = 0;
export const heroMaxX = (s: BattleState): number => s.data.cutter.x - 1;
export const clampHeroX = (s: BattleState, x: number): number => Math.min(heroMaxX(s), Math.max(HERO_MIN_X, x));

const within = (e: Enemy, from: number, to: number) => e.x >= Math.min(from, to) - EPS && e.x <= Math.max(from, to) + EPS;

/** 먹선 위의 적을 ID별로 한 번만, 최대 인원까지 찍는다. */
export function markOnLane(s: BattleState, lane: InkLane, skill: InkLaneSkill): void {
  const fresh = s.enemies
    .filter((e) => e.hp > 0 && within(e, lane.from, lane.to) && !lane.marked.includes(e.id))
    .sort((a, b) => Math.abs(a.x - lane.from) - Math.abs(b.x - lane.from) || a.id - b.id);
  for (const e of fresh) {
    if (lane.marked.length >= skill.uniqueTargets) return;
    lane.marked.push(e.id);
    e.inkUntil = Math.max(e.inkUntil, s.tick + skill.inkMarkTicks);
    s.events.push({ type: 'mark', enemyId: e.id });
  }
}

function castInkLane(s: BattleState, skill: InkLaneSkill, third: boolean): void {
  const lane: InkLane = {
    id: s.nextId++,
    from: s.heroX,
    to: s.heroX + s.facing * skill.lengthM,
    until: s.tick + skill.lifeTicks,
    marked: [],
  };
  s.inkLanes.push(lane);
  markOnLane(s, lane, skill);
  if (!third) return;
  for (const e of s.enemies) {
    if (!isInked(s, e)) continue;
    e.slowAmount = Math.max(s.tick < e.slowUntil ? e.slowAmount : 0, skill.finisher.markedSlow);
    e.slowUntil = Math.max(e.slowUntil, s.tick + skill.finisher.durationTicks);
  }
}

function castDash(s: BattleState, skill: DashSkill, atk: number, third: boolean): void {
  const from = s.heroX;
  const to = clampHeroX(s, from + s.facing * skill.distanceM);
  for (const e of s.enemies) if (within(e, from, to)) hitEnemy(s, e, atk, skill.damageScale);
  s.heroX = to;
  if (third)
    s.speedLanes.push({
      id: s.nextId++,
      from: Math.min(from, to),
      to: Math.max(from, to),
      until: s.tick + skill.finisher.durationTicks,
      bonus: skill.finisher.allyMinionSpeedBonus,
    });
}

function castPress(s: BattleState, skill: PressSkill, atk: number, third: boolean): void {
  let staggers = false;
  for (const e of s.enemies) {
    if (Math.abs(e.x - s.heroX) > skill.radiusM + EPS) continue;
    // 기본타와 마무리 모두 피격 직전 상태(먹표, 방어력, 받는 피해)로 계산한다.
    const inked = isInked(s, e);
    hitEnemy(s, e, atk, skill.damageScale);
    if (third) {
      const extra = inked ? skill.finisher.inkMarkedExtraScale : skill.finisher.baseExtraScale;
      s.pending.push({
        ref: { t: 'enemy', id: e.id },
        amount: computeDamage(atk, extra, e.def, takenMultOf(s, e)),
        source: 'ally',
        heavy: true,
      });
    }
    if (e.kind === 'warden' && inked && s.boss?.slamLandTick != null) staggers = true;
  }
  if (staggers) addStagger(s, s.data.boss.stagger.pressHitWhenMarkedDuringWindUp);
}

export function addStagger(s: BattleState, amount: number): void {
  const b = s.boss;
  if (!b || isStaggered(s)) return;
  const { threshold, stunnedTicks } = s.data.boss.stagger;
  b.gauge = Math.min(threshold, b.gauge + amount);
  if (b.gauge < threshold) return;
  b.stunnedUntil = s.tick + stunnedTicks;
  b.slamLandTick = null;
  b.slamNextTick += stunnedTicks; // 무력화 동안 강타 시계도 멈춘다.
  s.stats.staggers++;
  s.events.push({ type: 'stagger' });
}

/** 기술 접수 → 발동 직전 위치 → (세 번째면) 접기/덧대기 → 기본 기술 → 마무리 → 연계 비우기 */
export function useSkill(s: BattleState): boolean {
  const slot: Slot | null = s.active;
  if (slot === null) {
    s.events.push({ type: 'reject', action: 'skill', reason: 'heroDown' });
    return false;
  }
  const hero = s.heroes[slot];
  if (s.tick < hero.skillReadyTick) {
    s.events.push({ type: 'reject', action: 'skill', reason: 'skillCooldown' });
    return false;
  }
  const def = s.data.heroes[slot];
  const fromX = s.heroX;
  hero.skillReadyTick = s.tick + def.skill.cooldownTicks;
  const { step, startX } = pushChain(s, slot, fromX);
  const third = step === 3;
  if (third) applyRelayBonus(s, startX, fromX);

  switch (def.skill.kind) {
    case 'inkLane':
      castInkLane(s, def.skill, third);
      break;
    case 'dash':
      castDash(s, def.skill, def.atk, third);
      break;
    case 'press':
      castPress(s, def.skill, def.atk, third);
      break;
  }
  s.events.push({ type: 'skill', slot, step, fromX, toX: s.heroX, facing: s.facing });
  if (third) {
    s.events.push({ type: 'finisher', slot, x: s.heroX });
    s.chain = null;
  }
  return true;
}
