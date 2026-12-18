import type { MinionKind } from '../data/battleData';
import { type Extra, EXTRA_TICKS, type Job, JOB_NUM as N, JOBS, type JobRole, ROLE_FINISH as F } from '../data/jobs';
import { computeDamage, defOf, grantShield, healHero, healSoldier, hitEnemy, mostHurt, takenMultOf } from './combat';
import { addStagger, clampHeroX, inkEnemy } from './skills';
import { type BattleState, type Enemy, EPS, isBoss, isInked, isMinion, shieldOf, type Slot, type Soldier, troops } from './state';

const near = (s: BattleState) => (a: Enemy, b: Enemy) => Math.abs(a.x - s.heroX) - Math.abs(b.x - s.heroX) || a.id - b.id;
/** 바라보는 쪽 m 안의 적, 가까운 순. 방벽은 뺀다. */
export const ahead = (s: BattleState, m: number): Enemy[] =>
  s.enemies.filter((e) => e.kind !== 'wall' && (e.x - s.heroX) * s.facing >= -EPS && (e.x - s.heroX) * s.facing <= m + EPS).sort(near(s));
export const around = (s: BattleState, m: number): Enemy[] => s.enemies.filter((e) => Math.abs(e.x - s.heroX) <= m + EPS).sort(near(s));
/** 선두: 수선국에 가장 가까이 온 적 */
const lead = (s: BattleState, m: number): Enemy | undefined => around(s, m).sort((a, b) => a.x - b.x || a.id - b.id)[0];
export const front = (s: BattleState, n: number): Soldier[] => troops(s).sort((a, b) => b.x - a.x || a.id - b.id).slice(0, n);
const windingBoss = (s: BattleState, m: number): Enemy | undefined => (s.boss?.slamLandTick != null ? ahead(s, m).find(isBoss) : undefined);

/** 지금 쓰면 효과가 나는가. 접어서 적을 데려오는 경우는 skills.ts 가 따로 본다. */
export function jobHasTarget(s: BattleState, job: Job): boolean {
  switch (job) {
    case '탈꾼':
    case '인쇄공':
      return around(s, N[job].radiusM).length > 0;
    case '대장장이':
    case '나무꾼':
      return lead(s, N[job].rangeM) !== undefined;
    case '뱃사공':
    case '관측원':
    case '불꽃지기':
    case '필경사':
    case '직조사':
    case '도예가':
    case '석공':
    case '궁수':
      return ahead(s, N[job].rangeM).length > 0;
    case '제본사':
    case '문지기':
      return ahead(s, N[job].rangeM).some(isMinion);
    case '검표원':
      return ahead(s, N.검표원.rangeM).length > 0;
    case '조율사':
      return ahead(s, N.조율사.rangeM).some(isMinion) || windingBoss(s, N.조율사.rangeM) !== undefined;
    default:
      return JOBS[job].needs !== 'troop' || troops(s).length > 0;
  }
}

function advance(s: BattleState, m: number): readonly [number, number] {
  const from = s.heroX;
  s.heroX = clampHeroX(s, from + s.facing * m);
  return [Math.min(from, s.heroX), Math.max(from, s.heroX)];
}
const track = (s: BattleState, e: Enemy, after: number, atk: number, scale: number) => s.tracked.push({ enemyId: e.id, tick: s.tick + after, atk, scale });

/** 기본 효과를 내고 마무리가 이어받을 주 대상을 돌려준다. */
function castBase(s: BattleState, slot: Slot, job: Job, atk: number): Enemy | undefined {
  const hitAll = (list: Enemy[], scale: number): Enemy | undefined => {
    for (const e of list) hitEnemy(s, e, atk, scale);
    return list[0];
  };
  switch (job) {
    case '탈꾼':
      s.events.push({ type: 'strike', x: s.heroX, radiusM: N.탈꾼.radiusM });
      return hitAll(around(s, N.탈꾼.radiusM), N.탈꾼.scale);
    case '뱃사공': {
      const main = hitAll(ahead(s, N.뱃사공.rangeM).slice(0, N.뱃사공.targets), N.뱃사공.scale);
      s.heroX = clampHeroX(s, s.heroX - s.facing * N.뱃사공.backM);
      return main;
    }
    case '측량사': {
      const to = s.heroX + s.facing * N.측량사.lengthM;
      const main = ahead(s, N.측량사.lengthM)[0];
      s.slowZones.push({ id: s.nextId++, from: Math.min(s.heroX, to), to: Math.max(s.heroX, to), until: s.tick + N.측량사.ticks, amount: N.측량사.slow });
      return main;
    }
    case '지휘자':
      s.haste = { until: s.tick + N.지휘자.ticks, bonus: N.지휘자.haste };
      s.events.push({ type: 'aura', what: 'haste', x: s.heroX });
      return undefined;
    case '대장장이': {
      const e = lead(s, N.대장장이.rangeM);
      return e && hitAll(Array<Enemy>(N.대장장이.hits).fill(e), N.대장장이.scale);
    }
    case '잠수부':
      advance(s, N.잠수부.moveM);
      s.evadeUntil = s.tick + N.잠수부.evadeTicks;
      s.events.push({ type: 'aura', what: 'evade', x: s.heroX });
      return undefined;
    case '관측원': {
      const e = ahead(s, N.관측원.rangeM).at(-1);
      if (e) track(s, e, N.관측원.delayTicks, atk, N.관측원.scale);
      return e;
    }
    case '전령':
      s.speedLanes.push({ id: s.nextId++, from: 0, to: s.data.meters, until: s.tick + N.전령.ticks, bonus: N.전령.bonus });
      return undefined;
    case '등대지기':
      s.intercept = { until: s.tick + N.등대지기.ticks, left: N.등대지기.shells };
      s.events.push({ type: 'aura', what: 'intercept', x: s.heroX });
      return undefined;
    case '집배원': {
      const [from, to] = advance(s, N.집배원.moveM);
      return hitAll(s.enemies.filter((e) => e.x >= from - EPS && e.x <= to + EPS).sort(near(s)), N.집배원.scale);
    }
    case '불꽃지기': {
      const list = ahead(s, N.불꽃지기.rangeM).slice(0, N.불꽃지기.targets);
      for (const e of list) for (let i = 1; i <= N.불꽃지기.hits; i++) track(s, e, N.불꽃지기.everyTicks * i, atk, N.불꽃지기.scale);
      return list[0];
    }
    case '필경사': {
      const list = ahead(s, N.필경사.rangeM).slice(0, N.필경사.targets);
      for (const e of list) inkEnemy(s, e, N.필경사.inkTicks);
      return list[0];
    }
    case '목수': {
      const x = Math.min(s.data.cutter.x - 1, Math.max(0, s.heroX + s.facing * N.목수.aheadM));
      s.soldiers = s.soldiers.filter((u) => u.wallUntil === undefined); // 벽은 하나만 선다.
      s.soldiers.push({ id: s.nextId++, kind: 'shield', x, hp: N.목수.hp, maxHp: N.목수.hp, shield: { amount: 0, until: 0 }, attackReadyTick: 0, nextShotBonus: 0, huskBurst: null, wallUntil: s.tick + N.목수.ticks });
      s.events.push({ type: 'aura', what: 'wall', x });
      return undefined;
    }
    case '곡예사':
      advance(s, N.곡예사.moveM);
      s.events.push({ type: 'strike', x: s.heroX, radiusM: N.곡예사.radiusM });
      return hitAll(around(s, N.곡예사.radiusM), N.곡예사.scale);
    case '직조사': {
      const list = ahead(s, N.직조사.rangeM);
      for (const e of list) track(s, e, N.직조사.returnTicks, atk, N.직조사.scale);
      if (list.length) s.events.push({ type: 'snipe', fromX: s.heroX, toX: list.at(-1)!.x });
      return hitAll(list, N.직조사.scale);
    }
    case '약사': {
      const hero = s.heroes[slot];
      const hurt = [
        ...mostHurt(s).map((u) => ({ miss: u.maxHp - u.hp, heal: () => healSoldier(s, u, N.약사.heal) })),
        { miss: s.data.heroes[slot].hp - hero.hp, heal: () => healHero(s, slot, N.약사.heal) },
      ].filter((v) => v.miss > 0).sort((a, b) => b.miss - a.miss);
      for (const v of hurt.slice(0, N.약사.targets)) v.heal();
      return undefined;
    }
    case '종지기':
      for (const u of front(s, N.종지기.targets)) grantShield(s, u, N.종지기.shield, N.종지기.ticks);
      return undefined;
    case '나무꾼': {
      const e = lead(s, N.나무꾼.rangeM);
      if (!e) return undefined;
      e.shield.amount -= Math.min(shieldOf(s, e), N.나무꾼.strip);
      hitEnemy(s, e, atk, N.나무꾼.scale, true);
      return e;
    }
    case '도예가': {
      const e = ahead(s, N.도예가.rangeM)[0];
      if (!e) return undefined;
      hitEnemy(s, e, atk, N.도예가.scale);
      for (const v of s.enemies) if (v !== e && Math.abs(v.x - e.x) <= N.도예가.splashM + EPS) hitEnemy(s, v, atk, N.도예가.splashScale);
      s.events.push({ type: 'snipe', fromX: s.heroX, toX: e.x }, { type: 'strike', x: e.x, radiusM: N.도예가.splashM });
      return e;
    }
    case '제본사': {
      const list = ahead(s, N.제본사.rangeM).filter(isMinion).slice(0, N.제본사.targets);
      for (const e of list) {
        e.slowAmount = 1;
        e.slowUntil = Math.max(e.slowUntil, s.tick + N.제본사.ticks);
      }
      return list[0];
    }
    case '문지기': {
      const list = ahead(s, N.문지기.rangeM).filter(isMinion).slice(0, N.문지기.targets);
      for (const e of list) {
        e.tauntUntil = Math.max(e.tauntUntil, s.tick + N.문지기.ticks);
        e.heldBy = null;
        s.events.push({ type: 'aura', what: 'taunt', x: e.x });
      }
      return list[0];
    }
    case '조율사': {
      const e = ahead(s, N.조율사.rangeM).find(isMinion);
      const boss = windingBoss(s, N.조율사.rangeM);
      if (e) e.attackReadyTick = s.tick + s.data.enemies[e.kind as MinionKind].attackTicks;
      if (boss) addStagger(s, N.조율사.bossStagger);
      return e ?? boss;
    }
    case '안내원':
      for (const u of mostHurt(s).slice(0, N.안내원.targets)) healSoldier(s, u, N.안내원.heal);
      return undefined;
    case '석공': {
      const list = ahead(s, N.석공.rangeM);
      for (const e of list) {
        hitEnemy(s, e, atk, N.석공.scale);
        e.defDown = Math.max(s.tick < e.defDownUntil ? e.defDown : 0, N.석공.defDown);
        e.defDownUntil = Math.max(e.defDownUntil, s.tick + N.석공.ticks);
      }
      return list[0];
    }
    case '기수': {
      const [from, to] = advance(s, N.기수.moveM);
      s.speedLanes.push({ id: s.nextId++, from, to, until: s.tick + N.기수.ticks, bonus: N.기수.bonus });
      return undefined;
    }
    case '검표원': {
      const inRange = ahead(s, N.검표원.rangeM);
      const list = inRange.filter(isMinion).slice(0, N.검표원.targets);
      for (const e of list) e.stunUntil = Math.max(e.stunUntil, s.tick + N.검표원.stunTicks);
      if (inRange.some(isBoss)) addStagger(s, N.검표원.bossStagger);
      return list[0] ?? inRange[0];
    }
    case '수리공':
      repairBase(s, N.수리공.repair);
      return undefined;
    case '인쇄공': {
      const list = around(s, N.인쇄공.radiusM);
      for (const e of list) hitEnemy(s, e, atk, isInked(s, e) ? N.인쇄공.inkedScale : N.인쇄공.scale);
      s.events.push({ type: 'strike', x: s.heroX, radiusM: N.인쇄공.radiusM });
      return list[0];
    }
    case '궁수': {
      const list = ahead(s, N.궁수.rangeM).slice(0, N.궁수.targets);
      for (const e of list) s.events.push({ type: 'snipe', fromX: s.heroX, toX: e.x });
      return hitAll(list, N.궁수.scale);
    }
  }
}

function repairBase(s: BattleState, amount: number): void {
  const gain = Math.min(s.data.base.hp - s.baseHp, amount);
  if (gain <= 0) return;
  s.baseHp += gain;
  s.events.push({ type: 'gain', what: 'base', x: s.data.base.x, amount: gain });
}

export function applyExtra(s: BattleState, slot: Slot, e: Extra): void {
  const hero = s.heroes[slot];
  const byGap = (far: boolean): Soldier | undefined =>
    troops(s).sort((a, b) => (far ? -1 : 1) * (Math.abs(a.x - s.heroX) - Math.abs(b.x - s.heroX)) || a.id - b.id)[0];
  const each = (u: Soldier | undefined, f: (u: Soldier) => void) => u && f(u);
  switch (e.kind) {
    case 'selfHeal': return healHero(s, slot, e.amount);
    case 'selfShield': return grantShield(s, hero, e.amount, EXTRA_TICKS.selfShield);
    case 'selfDef':
      hero.defUp = { amount: Math.max(s.tick < hero.defUp.until ? hero.defUp.amount : 0, e.amount), until: s.tick + EXTRA_TICKS.selfDef };
      return;
    case 'nextHit':
      hero.nextHitBonus = Math.max(hero.nextHitBonus, e.amount);
      return;
    case 'baseRepair': return repairBase(s, e.amount);
    case 'command': {
      const gain = Math.min(s.data.command.cap - s.command, e.amount);
      s.command += gain;
      if (gain > 0) s.events.push({ type: 'gain', what: 'command', x: s.heroX, amount: gain });
      return;
    }
    case 'frontHeal': return void each(front(s, 1)[0], (u) => healSoldier(s, u, e.amount));
    case 'farHeal': return void each(byGap(true), (u) => healSoldier(s, u, e.amount));
    case 'nearShield': return void each(byGap(false), (u) => grantShield(s, u, e.amount, EXTRA_TICKS.nearShield));
    case 'benchHeal': {
      const h = s.heroes.filter((v) => v.slot !== slot && v.hp > 0).sort((a, b) => a.hp / s.data.heroes[a.slot].hp - b.hp / s.data.heroes[b.slot].hp || a.slot - b.slot)[0];
      if (h) healHero(s, h.slot, e.amount);
    }
  }
}

export function finish(s: BattleState, slot: Slot, role: JobRole, atk: number, main: Enemy | undefined, fromX: number): void {
  switch (role) {
    case '근접':
      if (main) s.pending.push({ ref: { t: 'enemy', id: main.id }, amount: computeDamage(atk, F.근접.scale, defOf(s, main), takenMultOf(s, main)), source: 'ally', heavy: true });
      return;
    case '기동': {
      const e = ahead(s, F.기동.rangeM).at(-1);
      if (e) {
        hitEnemy(s, e, atk, F.기동.scale, true);
        s.events.push({ type: 'snipe', fromX: s.heroX, toX: e.x });
      }
      s.heroX = fromX;
      return;
    }
    case '제어':
      for (const e of around(s, F.제어.rangeM).filter((v) => v.kind !== 'wall').slice(0, F.제어.targets)) {
        e.vulnBonus = Math.max(s.tick < e.vulnUntil ? e.vulnBonus : 0, F.제어.bonus);
        e.vulnUntil = Math.max(e.vulnUntil, s.tick + F.제어.ticks);
        s.events.push({ type: 'aura', what: 'vuln', x: e.x });
      }
      return;
    case '지원':
      healHero(s, slot, s.data.heroes[slot].hp * F.지원.fraction);
      for (const u of troops(s)) healSoldier(s, u, u.maxHp * F.지원.fraction);
      return;
    case '원거리':
      if (!main) return;
      for (const e of s.enemies) if (Math.abs(e.x - main.x) <= F.원거리.radiusM + EPS) hitEnemy(s, e, atk, F.원거리.scale, true);
      s.events.push({ type: 'strike', x: main.x, radiusM: F.원거리.radiusM });
      return;
    case '방어':
      for (const u of front(s, F.방어.targets)) grantShield(s, u, Math.round(u.maxHp * F.방어.fraction), F.방어.ticks);
  }
}

/** 직업 기술 → 작업반 부가 효과 → (세 번째면) 역할 마무리 */
export function castJob(s: BattleState, slot: Slot, job: Job, extra: Extra, atk: number, third: boolean): void {
  const fromX = s.heroX;
  const main = castBase(s, slot, job, atk);
  applyExtra(s, slot, extra);
  if (third) finish(s, slot, JOBS[job].role, atk, main, fromX);
}

/** 정해 둔 적을 따라가는 타격. 그사이 쓰러진 적은 건너뛴다. */
export function runTracked(s: BattleState): void {
  for (const d of s.tracked) {
    if (s.tick < d.tick) continue;
    const e = s.enemies.find((v) => v.id === d.enemyId);
    if (!e) continue;
    hitEnemy(s, e, d.atk, d.scale, true);
    s.events.push({ type: 'strike', x: e.x, radiusM: 0.6 });
  }
  s.tracked = s.tracked.filter((d) => s.tick < d.tick);
}
