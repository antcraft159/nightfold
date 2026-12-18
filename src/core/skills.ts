import type { InkLaneSkill, SkillDef } from '../data/battleData';
import { defOf, computeDamage, grantShield, healHero, healSoldier, hitEnemy, mostHurt, takenMultOf } from './combat';
import { craftNeedsEnemy } from '../data/crafts';
import { JOBS } from '../data/jobs';
import { castCraft, craftHasTarget } from './crafts';
import { castJob, jobHasTarget, runTracked } from './jobs';
import { applyRelayBonus, chainAlive, foldTargets, pushChain, relayBonus } from './relay';
import { type BattleState, type Enemy, EPS, type InkLane, isBoss, isInked, isMinion, isStaggered, shieldOf, type Slot, type Soldier, troops } from './state';

export const HERO_MIN_X = 0;
export const heroMaxX = (s: BattleState): number => s.data.cutter.x - 1;
export const clampHeroX = (s: BattleState, x: number): number => Math.min(heroMaxX(s), Math.max(HERO_MIN_X, x));

const within = (e: Enemy, from: number, to: number) => e.x >= Math.min(from, to) - EPS && e.x <= Math.max(from, to) + EPS;
const byDistance = (x: number) => (a: Enemy, b: Enemy) => {
  const d = Math.abs(a.x - x) - Math.abs(b.x - x);
  return Math.abs(d) > EPS ? d : a.id - b.id;
};
/** 바라보는 쪽 rangeM 안의 적, 가까운 순 */
const ahead = (s: BattleState, rangeM: number): Enemy[] =>
  s.enemies.filter((e) => within(e, s.heroX, s.heroX + s.facing * rangeM)).sort(byDistance(s.heroX));
const around = (s: BattleState, rangeM: number): Enemy[] =>
  s.enemies.filter((e) => Math.abs(e.x - s.heroX) <= rangeM + EPS).sort(byDistance(s.heroX));

export function inkEnemy(s: BattleState, e: Enemy, ticks: number): void {
  e.inkUntil = Math.max(e.inkUntil, s.tick + ticks);
  s.events.push({ type: 'mark', enemyId: e.id });
}

/** 먹선 위의 적을 ID별로 한 번만, 최대 인원까지 찍는다. */
export function markOnLane(s: BattleState, lane: InkLane, skill: InkLaneSkill): void {
  const fresh = s.enemies
    .filter((e) => e.hp > 0 && e.kind !== 'wall' && within(e, lane.from, lane.to) && !lane.marked.includes(e.id))
    .sort(byDistance(lane.from));
  for (const e of fresh) {
    if (lane.marked.length >= skill.uniqueTargets) return;
    lane.marked.push(e.id);
    inkEnemy(s, e, skill.inkMarkTicks);
  }
}

export function addStagger(s: BattleState, amount: number): void {
  const b = s.boss;
  if (!b || isStaggered(s)) return;
  const { threshold, stunnedTicks } = s.data.boss.stagger;
  b.gauge = Math.min(threshold, b.gauge + amount);
  if (b.gauge < threshold) return;
  b.stunnedUntil = s.tick + stunnedTicks;
  b.slamLandTick = null;
  b.aimX = [];
  b.slamNextTick += stunnedTicks; // 무력화 동안 큰 기술의 시계도 멈춘다.
  s.stats.staggers++;
  s.events.push({ type: 'stagger' });
}

/** 가장 많은 적을 덮는 자리. 같으면 가까운 쪽. */
function densest(s: BattleState, rangeM: number, radiusM: number): Enemy | undefined {
  let best: { e: Enemy; n: number } | undefined;
  for (const e of around(s, rangeM)) {
    const n = s.enemies.filter((v) => v.kind !== 'wall' && Math.abs(v.x - e.x) <= radiusM + EPS).length;
    if (!best || n > best.n) best = { e, n };
  }
  return best?.e;
}
const leadSoldiers = (s: BattleState, n: number): Soldier[] => troops(s).sort((a, b) => b.x - a.x || a.id - b.id).slice(0, n);

/** 꼭 필요한 대상이 있는가. 설치·범위 기술은 대상이 없어도 쓴다. */
function hasTarget(s: BattleState, skill: SkillDef): boolean {
  switch (skill.kind) {
    case 'snipe':
    case 'ash':
    case 'pry':
      return around(s, skill.rangeM).length > 0;
    case 'halt':
    case 'delay':
    case 'leap':
      return ahead(s, skill.rangeM).some((e) => e.kind !== 'wall' || skill.kind === 'leap');
    case 'wick':
    case 'husk':
      return troops(s).length > 0;
    case 'job':
      return jobHasTarget(s, skill.job);
    case 'craft':
      return craftHasTarget(s, skill.form);
    default:
      return true;
  }
}
/** 이번이 세 번째이고 길 접기가 적을 발밑으로 데려온다면 대상이 생긴다. */
function foldBringsTarget(s: BattleState, slot: Slot): boolean {
  const c = s.chain;
  if (!c || !chainAlive(s) || c.slots.length !== 2 || c.slots.includes(slot)) return false;
  return relayBonus(s, c.startX, s.heroX) === 'fold' && foldTargets(s, c.startX, s.heroX).length > 0;
}
const needsEnemy = (k: SkillDef) => (k.kind === 'job' ? JOBS[k.job].needs === 'enemy' : k.kind === 'craft' ? craftNeedsEnemy(k.form) : k.kind !== 'wick' && k.kind !== 'husk');

/** 기본 효과를 낸 뒤, 세 번째면 이어서 전용 마무리를 적용한다. */
function cast(s: BattleState, slot: Slot, skill: SkillDef, atk: number, third: boolean): void {
  const x = s.heroX;
  const id = () => s.nextId++;
  switch (skill.kind) {
    case 'inkLane': {
      const lane: InkLane = { id: id(), from: x, to: x + s.facing * skill.lengthM, until: s.tick + skill.lifeTicks, marked: [] };
      s.inkLanes.push(lane);
      markOnLane(s, lane, skill);
      if (!third) return;
      for (const e of s.enemies) {
        if (!isInked(s, e)) continue;
        e.slowAmount = Math.max(s.tick < e.slowUntil ? e.slowAmount : 0, skill.finisher.markedSlow);
        e.slowUntil = Math.max(e.slowUntil, s.tick + skill.finisher.durationTicks);
      }
      return;
    }
    case 'dash': {
      const to = clampHeroX(s, x + s.facing * skill.distanceM);
      for (const e of s.enemies) if (within(e, x, to)) hitEnemy(s, e, atk, skill.damageScale);
      s.heroX = to;
      if (third)
        s.speedLanes.push({ id: id(), from: Math.min(x, to), to: Math.max(x, to), until: s.tick + skill.finisher.durationTicks, bonus: skill.finisher.allyMinionSpeedBonus });
      return;
    }
    case 'press': {
      let staggers = false;
      for (const e of around(s, skill.radiusM)) {
        // 기본타와 마무리 모두 피격 직전 상태(먹표, 방어력, 받는 피해)로 계산한다.
        const inked = isInked(s, e);
        hitEnemy(s, e, atk, skill.damageScale);
        if (third) {
          const extra = inked ? skill.finisher.inkMarkedExtraScale : skill.finisher.baseExtraScale;
          s.pending.push({ ref: { t: 'enemy', id: e.id }, amount: computeDamage(atk, extra, defOf(s, e), takenMultOf(s, e)), source: 'ally', heavy: true });
        }
        if (isBoss(e) && inked && s.boss?.slamLandTick != null) staggers = true;
      }
      if (staggers) addStagger(s, s.data.boss.stagger.pressHitWhenMarkedDuringWindUp);
      return;
    }
    case 'tent': {
      const to = x + s.facing * skill.lengthM;
      s.tents.push({ id: id(), from: Math.min(x, to), to: Math.max(x, to), until: s.tick + skill.lifeTicks, left: skill.capacity, blocked: 0, healShare: third ? skill.finisher.healShare : 0 });
      return;
    }
    case 'stitch':
      if (troops(s).length === 0) healHero(s, slot, skill.heal);
      else for (const u of mostHurt(s).slice(0, skill.targets)) healSoldier(s, u, skill.heal);
      if (third) for (const h of s.heroes) if (h.slot !== slot) healHero(s, h.slot, s.data.heroes[h.slot].hp * skill.finisher.benchHealFraction);
      return;
    case 'snipe': {
      const e = around(s, skill.rangeM).sort((a, b) => Math.abs(b.x - x) - Math.abs(a.x - x) || a.id - b.id)[0];
      if (!e) return;
      hitEnemy(s, e, atk, skill.damageScale, true);
      s.events.push({ type: 'snipe', fromX: x, toX: e.x });
      const f = skill.finisher;
      if (third) s.strikes.push({ id: id(), x: e.x, landTick: s.tick + f.delayTicks, radiusM: f.radiusM, atk, scale: f.damageScale, heavy: true, leavesSlow: null });
      return;
    }
    case 'wick':
      for (const u of troops(s)) u.nextShotBonus = Math.max(u.nextShotBonus, skill.nextShotBonus);
      if (third) s.command = Math.min(s.data.command.cap, s.command + skill.finisher.command);
      return;
    case 'halt': {
      const inRange = ahead(s, skill.rangeM);
      const targets = inRange.filter(isMinion).slice(0, skill.targets);
      for (const e of targets) e.stunUntil = Math.max(e.stunUntil, s.tick + skill.stunTicks);
      const boss = inRange.find(isBoss);
      if (boss) {
        targets.push(boss);
        addStagger(s, skill.bossStagger);
      }
      if (third)
        for (const e of targets) {
          e.defDown = Math.max(s.tick < e.defDownUntil ? e.defDown : 0, skill.finisher.defDown);
          e.defDownUntil = Math.max(e.defDownUntil, s.tick + skill.finisher.durationTicks);
        }
      return;
    }
    case 'guard':
      s.guards = s.guards.filter((g) => g.slot !== slot);
      s.guards.push({ slot, x, radiusM: skill.radiusM, until: s.tick + skill.lifeTicks, share: skill.share, left: skill.capacity, defBonus: third ? skill.finisher.defBonus : 0 });
      return;
    case 'leap': {
      const e = ahead(s, skill.rangeM)[0];
      if (!e) return;
      hitEnemy(s, e, atk, skill.damageScale);
      s.heroX = clampHeroX(s, e.x + s.facing * skill.landBehindM);
      if (third) s.decoys.push({ id: id(), x, radiusM: skill.finisher.lureRadiusM, until: s.tick + skill.finisher.lureTicks });
      return;
    }
    case 'ash': {
      const e = densest(s, skill.rangeM, skill.radiusM);
      if (!e) return;
      s.ashes.push({
        id: id(), x: e.x, radiusM: skill.radiusM, until: s.tick + skill.lifeTicks, nextHitTick: s.tick + skill.hitEveryTicks,
        everyTicks: skill.hitEveryTicks, atk, scale: skill.damageScale, inkTicks: third ? skill.finisher.inkMarkTicks : 0, marked: [],
      });
      return;
    }
    case 'pry': {
      // 선두는 수선국에 가장 가까이 온 적이다.
      const e = around(s, skill.rangeM).sort((a, b) => a.x - b.x || a.id - b.id)[0];
      if (!e) return;
      const stripped = Math.min(shieldOf(s, e), skill.stripShield);
      e.shield.amount -= stripped;
      hitEnemy(s, e, atk, skill.damageScale, true);
      if (third && stripped > 0) grantShield(s, s.heroes[slot], stripped, skill.finisher.shieldTicks);
      return;
    }
    case 'delay': {
      const targets = ahead(s, skill.rangeM).filter((e) => e.kind !== 'wall').slice(0, skill.targets);
      for (const e of targets) {
        e.attackDelay = skill.delayTicks;
        if (third) inkEnemy(s, e, skill.finisher.inkMarkTicks);
      }
      return;
    }
    case 'husk':
      for (const u of leadSoldiers(s, skill.targets)) {
        grantShield(s, u, skill.shield, skill.durationTicks);
        if (third) u.huskBurst = skill.finisher;
      }
      return;
    case 'job':
      castJob(s, slot, skill.job, skill.extra, atk, third);
      return;
    case 'craft':
      castCraft(s, slot, skill.form, skill.effect, atk, third);
      return;
    case 'types': {
      // 활자 셋이 앞쪽 구간을 빈틈없이 나눠 덮는다.
      const r = skill.lengthM / skill.count / 2;
      for (let i = 0; i < skill.count; i++) {
        const last = i === skill.count - 1;
        s.strikes.push({
          id: id(), x: x + s.facing * r * (2 * i + 1), landTick: s.tick + skill.gapTicks * (i + 1), radiusM: r, atk, scale: skill.damageScale, heavy: false,
          leavesSlow: third && last ? { amount: skill.finisher.slow, ticks: skill.finisher.durationTicks } : null,
        });
      }
    }
  }
}

/** 기술 접수 → 발동 직전 위치 → (세 번째면) 접기/덧대기 → 기본 기술 → 마무리 → 연계 비우기 */
export function useSkill(s: BattleState): boolean {
  const slot: Slot | null = s.active;
  if (slot === null) {
    s.events.push({ type: 'reject', action: 'skill', reason: 'heroDown' });
    return false;
  }
  const hero = s.heroes[slot];
  const def = s.data.heroes[slot];
  if (s.tick < hero.skillReadyTick) {
    s.events.push({ type: 'reject', action: 'skill', reason: 'skillCooldown' });
    return false;
  }
  if (!hasTarget(s, def.skill) && !(needsEnemy(def.skill) && foldBringsTarget(s, slot))) {
    s.events.push({ type: 'reject', action: 'skill', reason: 'noTarget' });
    return false;
  }
  const fromX = s.heroX;
  hero.skillReadyTick = s.tick + def.skill.cooldownTicks;
  s.lastSkill = { x: fromX, facing: s.facing };
  const { step, startX } = pushChain(s, slot, fromX);
  const third = step === 3;
  if (third) applyRelayBonus(s, startX, fromX);
  cast(s, slot, def.skill, def.atk, third);
  s.events.push({ type: 'skill', slot, kind: def.skill.kind, step, fromX, toX: s.heroX, facing: s.facing });
  if (third) {
    s.events.push({ type: 'finisher', slot, x: s.heroX });
    s.chain = null;
  }
  return true;
}

/** 설치물과 뒤늦게 떨어지는 타격을 진행한다. */
export function runFields(s: BattleState): void {
  for (const hit of s.strikes) {
    if (s.tick < hit.landTick) continue;
    for (const e of s.enemies) if (Math.abs(e.x - hit.x) <= hit.radiusM + EPS) hitEnemy(s, e, hit.atk, hit.scale, hit.heavy);
    s.events.push({ type: 'strike', x: hit.x, radiusM: hit.radiusM });
    if (hit.leavesSlow)
      s.slowZones.push({ id: s.nextId++, from: hit.x - hit.radiusM, to: hit.x + hit.radiusM, until: s.tick + hit.leavesSlow.ticks, amount: hit.leavesSlow.amount });
  }
  s.strikes = s.strikes.filter((v) => s.tick < v.landTick);
  runTracked(s);

  for (const a of s.ashes) {
    const inside = s.enemies.filter((e) => Math.abs(e.x - a.x) <= a.radiusM + EPS);
    if (a.inkTicks > 0)
      for (const e of inside)
        if (e.kind !== 'wall' && !a.marked.includes(e.id)) {
          a.marked.push(e.id);
          inkEnemy(s, e, a.inkTicks);
        }
    if (s.tick >= a.nextHitTick) {
      a.nextHitTick += a.everyTicks;
      for (const e of inside) hitEnemy(s, e, a.atk, a.scale);
    }
  }
}

/** 시간이 다 된 설치물을 치우고 끝날 때의 효과를 낸다. */
export function expireFields(s: BattleState): void {
  const alive = <T extends { until: number }>(v: T) => s.tick < v.until;
  for (const t of s.tents)
    if ((!alive(t) || t.left <= 0) && t.healShare > 0) {
      const u = mostHurt(s)[0];
      if (u) healSoldier(s, u, t.blocked * t.healShare);
    }
  s.tents = s.tents.filter((t) => alive(t) && t.left > 0);
  s.guards = s.guards.filter((g) => alive(g) && g.left > 0 && s.heroes[g.slot].hp > 0);
  s.decoys = s.decoys.filter(alive);
  s.slowZones = s.slowZones.filter(alive);
  // 마지막 타격은 until 과 같은 틱에 들어가므로 하나 늦게 지운다.
  s.ashes = s.ashes.filter((a) => s.tick <= a.until);
  for (const u of s.soldiers) {
    if (!u.huskBurst || shieldOf(s, u) > 0) continue;
    const { radiusM, pushM } = u.huskBurst;
    u.huskBurst = null;
    for (const e of s.enemies)
      if (isMinion(e) && Math.abs(e.x - u.x) <= radiusM + EPS) {
        e.x = Math.min(s.data.cutter.x - 1, Math.max(0, e.x + (e.x >= u.x ? pushM : -pushM)));
        e.heldBy = null;
      }
    s.events.push({ type: 'burst', x: u.x });
  }
}

/** 대원이 이번 틱에 지나간 낱알을 줍는다. */
export function collectSeeds(s: BattleState, fromX: number): void {
  const p = s.data.boss.pattern;
  if (p.type !== 'seeds' || s.active === null) return;
  const lo = Math.min(fromX, s.heroX) - 0.5;
  const hi = Math.max(fromX, s.heroX) + 0.5;
  const taken = s.seeds.filter((v) => v.x >= lo && v.x <= hi);
  for (const v of taken) {
    s.command = Math.min(s.data.command.cap, s.command + p.commandGain);
    s.events.push({ type: 'seedTaken', x: v.x, gain: p.commandGain });
  }
  if (taken.length) s.seeds = s.seeds.filter((v) => !taken.includes(v));
}
