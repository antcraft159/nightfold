import { describe, expect, it } from 'vitest';
import { stepBattle } from '../../src/core/battle';
import { computeDamage } from '../../src/core/combat';
import { spawnBoss, spawnEnemy } from '../../src/core/director';
import { applyResult, newProgress, nextCrafts, parseProgress, type Progress } from '../../src/core/progress';
import { type BattleState, type Commands, createBattle, type EnemyKind, IDLE, isInked, isStunned, shieldOf, type Soldier } from '../../src/core/state';
import { CRAFTS, craftRole, craftScale, type Effect, EFFECTS, type Form, FORMS } from '../../src/data/crafts';
import { HEROES, heroInfo, STARTERS } from '../../src/data/heroes';
import { JOBS, ROLE_FINISH } from '../../src/data/jobs';
import { RECRUITS } from '../../src/data/recruits';
import { buildBattle, type Party, STAGES } from '../../src/data/stages';

const step = (s: BattleState, c: Partial<Commands> = {}) => stepBattle(s, { ...IDLE, ...c });
/** 그 형태(또는 효과)를 쓰는 대원 하나 */
const withForm = (form: Form, not: Effect[] = ['gust', 'pull']) => CRAFTS.find((c) => c.form === form && !not.includes(c.effect))!;
/** 형태를 정하지 않으면 제자리에서 앞의 적을 맞히는 형태로 고른다. */
const withEffect = (effect: Effect, form?: Form) => CRAFTS.find((c) => c.effect === effect && (form ? c.form === form : c.form !== 'rush' && c.form !== 'vault'))!;
function arena(id: string) {
  const s = createBattle(buildBattle('1-1', [STARTERS[0]!, STARTERS[1]!, id] as unknown as Party));
  s.nextWave = 99;
  s.heroX = 30;
  for (const h of s.heroes) h.attackReadyTick = 1e9;
  return s;
}
function enemy(s: BattleState, x: number, kind: EnemyKind = 'scout') {
  const e = spawnEnemy(s, kind, x);
  e.hp = e.maxHp = 100_000;
  e.def = 0;
  e.recoverUntil = 1e9;
  return e;
}
function soldier(s: BattleState, x: number): Soldier {
  const u: Soldier = { id: s.nextId++, kind: 'shield', x, hp: 620, maxHp: 620, shield: { amount: 0, until: 0 }, attackReadyTick: 1e9, nextShotBonus: 0, huskBurst: null };
  s.soldiers.push(u);
  return u;
}
const lost = (e: { hp: number; maxHp: number }) => e.maxHp - e.hp;
/** 기술을 쓴다. 쓴 틱이 지나므로 남은 시간은 1틱 줄어 있다. */
const use = (s: BattleState) => step(s, { swap: 2, skill: true });
const rejected = (s: BattleState) => s.events.some((e) => e.type === 'reject' && e.reason === 'noTarget');
const hit = (c: { id: string; form: Form; effect: Effect }) => computeDamage(heroInfo(c.id).def.atk, craftScale(c.form, c.effect), 0);

describe('새 대원 100명의 명단', () => {
  it('100명이고 ID, 이름, 기술 이름이 기존 대원을 포함해 모두 다르다', () => {
    expect(CRAFTS.length).toBe(100);
    expect(HEROES.length).toBe(155);
    for (const key of [(h: (typeof HEROES)[number]) => h.def.id, (h: (typeof HEROES)[number]) => h.def.name, (h: (typeof HEROES)[number]) => h.def.skill.name])
      expect(new Set(HEROES.map(key)).size).toBe(HEROES.length);
  });
  it('형태와 효과의 짝이 한 번씩만 쓰이고, 기술 설명 문장도 100개가 모두 다르다', () => {
    expect(new Set(CRAFTS.map((c) => `${c.form}:${c.effect}`)).size).toBe(100);
    expect(new Set(CRAFTS.map((c) => heroInfo(c.id).skill)).size).toBe(100);
    for (const f of Object.keys(FORMS)) expect(CRAFTS.filter((c) => c.form === f).length).toBe(10);
    for (const e of Object.keys(EFFECTS)) expect(CRAFTS.filter((c) => c.effect === e).length).toBeGreaterThanOrEqual(4);
  });
  it('기존 기술과 사실상 같은 짝은 쓰지 않는다', () => {
    const banned = ['whirl:edge', 'rake:rust', 'rush:edge', 'vault:edge', 'pierce:edge', 'pierce:ink', 'pierce:doze', 'far:edge', 'cluster:burn', 'jab:strip', 'pierce:burn', 'pierce:offbeat'];
    expect(CRAFTS.filter((c) => banned.includes(`${c.form}:${c.effect}`))).toEqual([]);
  });
  it('역할은 효과가 정하고, 없으면 형태가 정한다. 설명의 피해 비율은 실제 값이다', () => {
    for (const c of CRAFTS) {
      const h = heroInfo(c.id);
      expect(h.def.role).toBe(EFFECTS[c.effect].role ?? FORMS[c.form].role);
      expect(h.skill).toContain(`${Math.round(craftScale(c.form, c.effect) * 100)}% 피해`);
      expect(h.third).toBe(ROLE_FINISH[craftRole(c.form, c.effect)].text);
    }
  });
});

describe('합류', () => {
  let n = 0;
  const win = (p: Progress, stageId: string) => applyResult(p, { resultId: `c${n++}`, stageId, won: true, baseFraction: 1 });
  it('골목 아홉 곳이 100명을 한 번씩 담고, 다시 이길 때마다 둘씩 합류한다', () => {
    expect(STAGES.flatMap((s) => s.craftIds).sort()).toEqual(CRAFTS.map((c) => c.id).sort());
    let p = win(newProgress(), '1-1').progress;
    const pool = STAGES[0]!.craftIds;
    expect(pool.some((id) => p.unlocked.includes(id))).toBe(false);
    for (let i = 0; i < pool.length; i += 2) {
      expect(nextCrafts(p, '1-1')).toEqual(pool.slice(i, i + 2));
      const r = win(p, '1-1');
      expect(r.gain?.extraIds).toEqual(pool.slice(i, i + 2));
      p = r.progress;
    }
    expect(win(p, '1-1').gain?.extraIds).toEqual([]);
    expect(parseProgress(structuredClone(p))).toEqual(p);
    const fresh = win(newProgress(), '1-1').progress;
    expect(() => parseProgress({ ...fresh, unlocked: [...fresh.unlocked, STAGES[1]!.craftIds[0]!] })).toThrow('얻은 기록');
  });
});

describe('형태: 누구를 때리는가', () => {
  const cast = (form: Form, xs: number[], setup: (s: BattleState) => void = () => {}) => {
    const c = withForm(form);
    const s = arena(c.id);
    const es = xs.map((x) => enemy(s, x));
    setup(s);
    use(s);
    return { s, c, hits: es.map((e) => lost(e) >= hit(c)) };
  };
  it('찌르기: 앞쪽 3m 의 가장 가까운 하나. 없으면 못 쓴다', () => {
    expect(cast('jab', [31, 32, 34, 29]).hits).toEqual([true, false, false, false]);
    expect(rejected(cast('jab', [34]).s)).toBe(true);
  });
  it('훑기: 앞쪽 5m 전부, 뒤는 아니다', () => expect(cast('rake', [31, 35, 36, 28]).hits).toEqual([true, true, false, false]));
  it('돌리기: 앞뒤 3m 전부', () => expect(cast('whirl', [27, 28, 33, 34]).hits).toEqual([true, true, true, false]));
  it('멀리 쏘기: 앞쪽 10m 의 가장 먼 하나', () => expect(cast('far', [31, 39, 41]).hits).toEqual([false, true, false]));
  it('무리 덮기: 10m 안에서 가장 많이 모인 곳 2m', () => expect(cast('cluster', [31, 36, 37, 38, 22]).hits).toEqual([false, true, true, true, false]));
  it('내달리기: 6m 달리며 지나친 적. 적이 없어도 달린다', () => {
    const r = cast('rush', [31, 35, 37]);
    expect([r.hits, r.s.heroX]).toEqual([[true, true, false], 36]);
    expect(cast('rush', []).s.heroX).toBe(36);
  });
  it('뛰어내리기: 5m 뛰어 내린 자리 2m', () => {
    const r = cast('vault', [31, 33, 36, 38]);
    expect([r.hits, r.s.heroX]).toEqual([[false, true, true, false], 35]);
  });
  it('세 번 꿰기: 앞쪽 10m 의 가까운 셋', () => expect(cast('pierce', [31, 33, 38, 39]).hits).toEqual([true, true, true, false]));
  it('잇기: 가장 가까운 적에서 3m 씩 넷까지 이어진다', () => {
    expect(cast('chain', [32, 35, 37, 40, 42, 50]).hits).toEqual([true, true, true, true, false, false]);
    expect(cast('chain', [32, 36]).hits).toEqual([true, false]);
  });
  it('골라 치기: 앞쪽 10m 에서 가장 많이 다친 하나', () => {
    const c = withForm('pick');
    const s = arena(c.id);
    const [a, b] = [enemy(s, 31), enemy(s, 38)];
    b.hp = 60_000;
    use(s);
    expect([lost(a), b.hp]).toEqual([0, 60_000 - hit(c)]);
  });
});

describe('효과: 맞은 적에게 남기는 것', () => {
  /** 훑기나 세 번 꿰기처럼 여럿을 맞히는 형태로 잰다. */
  const cast = (effect: Effect, form?: Form) => {
    const c = withEffect(effect, form);
    const s = arena(c.id);
    return { s, c };
  };
  it('벼린: 다른 효과 없이 피해만 125%', () => {
    const { s, c } = cast('edge');
    const e = enemy(s, 31);
    use(s);
    expect(lost(e)).toBe(hit(c));
    expect(craftScale(c.form, 'edge')).toBeCloseTo(FORMS[c.form].scale * 1.25, 2);
  });
  it('서리: 3초간 40% 감속', () => {
    const { s } = cast('frost');
    const e = enemy(s, 31);
    use(s);
    expect([e.slowAmount, e.slowUntil - s.tick]).toEqual([0.4, 179]);
  });
  it('잠: 일반 적은 1초 멈추고 보스는 무력화 15', () => {
    const { s } = cast('doze');
    const e = enemy(s, 31);
    use(s);
    expect([isStunned(s, e), e.stunUntil - s.tick]).toEqual([true, 59]);
    const t = arena(withEffect('doze').id);
    t.heroX = 80;
    spawnBoss(t);
    t.enemies.at(-1)!.x = 81;
    use(t);
    expect(t.boss!.gauge).toBe(15);
  });
  it('먹: 4초 먹표', () => {
    const { s } = cast('ink');
    const e = enemy(s, 31);
    use(s);
    expect([isInked(s, e), e.inkUntil - s.tick]).toEqual([true, 239]);
  });
  it('녹: 4초간 방어력 8 감소', () => {
    const { s } = cast('rust');
    const e = enemy(s, 31);
    use(s);
    expect([e.defDown, e.defDownUntil - s.tick]).toEqual([8, 239]);
  });
  it('틈: 3초간 받는 피해 +20%', () => {
    const { s } = cast('crack');
    const e = enemy(s, 31);
    use(s);
    expect([e.vulnBonus, e.vulnUntil - s.tick]).toEqual([0.2, 179]);
  });
  it('바람: 일반 적을 2m 밀어낸다', () => {
    const { s } = cast('gust', 'jab');
    const e = enemy(s, 31);
    use(s);
    expect(e.x).toBe(33);
  });
  it('자석: 일반 적을 2m 끌어오되 자신을 넘기지는 않는다', () => {
    const { s } = cast('pull', 'rake');
    const [a, b] = [enemy(s, 31), enemy(s, 34)];
    use(s);
    expect([a.x, b.x]).toEqual([30, 32]);
  });
  it('불: 3초간 초마다 25% 를 더 준다', () => {
    const { s, c } = cast('burn');
    const e = enemy(s, 31);
    use(s);
    const first = lost(e);
    for (let i = 0; i < 185; i++) step(s);
    expect(lost(e) - first).toBe(3 * computeDamage(heroInfo(c.id).def.atk, 0.25, 0));
  });
  it('끌: 보호막을 150까지 떼고 때린다', () => {
    const { s, c } = cast('strip');
    const e = enemy(s, 31);
    e.shield = { amount: 200, until: 1e9 };
    use(s);
    expect([shieldOf(s, e), lost(e)]).toEqual([0, hit(c) - 50]);
  });
  it('엇박: 일반 적이 공격을 처음부터 다시 준비한다', () => {
    const { s } = cast('offbeat');
    const e = enemy(s, 31);
    e.attackReadyTick = s.tick + 2;
    use(s);
    expect(e.attackReadyTick - s.tick).toBe(s.data.enemies.scout.attackTicks - 1);
  });
  it('이슬: 맞힌 적 하나마다 자신을 22 회복한다', () => {
    const { s } = cast('dew', 'pierce');
    for (const x of [31, 32, 33]) enemy(s, x);
    s.heroes[2].hp = 100;
    use(s);
    expect(s.heroes[2].hp).toBe(166);
  });
  it('북: 맞힌 적 하나마다 지휘력 3, 넷까지', () => {
    const { s } = cast('drum', 'rake');
    for (const x of [31, 32, 33, 34, 34.5]) enemy(s, x);
    s.command = 20;
    use(s);
    expect(Math.round(s.command)).toBe(32);
  });
  it('깃: 일반 적이 2초간 자신만 노리고 자신은 보호막 60', () => {
    const { s } = cast('flag');
    const e = enemy(s, 31);
    use(s);
    expect([e.tauntUntil - s.tick, shieldOf(s, s.heroes[2])]).toEqual([119, 60]);
  });
  it('덧: 맞힌 적 하나마다 가장 앞선 병사에게 보호막 45', () => {
    const { s } = cast('paste', 'pierce');
    for (const x of [31, 32]) enemy(s, x);
    const [back, lead] = [soldier(s, 20), soldier(s, 29)];
    use(s);
    expect([shieldOf(s, back), shieldOf(s, lead)]).toEqual([0, 90]);
  });
});

it('세 번째로 쓰면 역할 마무리가 이어진다', () => {
  const c = CRAFTS.find((v) => craftRole(v.form, v.effect) === '근접' && v.form === 'jab')!;
  const s = arena(c.id);
  const e = enemy(s, 31);
  s.chain = { slots: [0, 1], startX: s.heroX, lastTick: s.tick };
  use(s);
  expect(lost(e)).toBe(hit(c) + computeDamage(heroInfo(c.id).def.atk, ROLE_FINISH.근접.scale, 0));
});

describe('155명의 기술이 모두 다르다', () => {
  /** 기술의 내용만 본 표식: 개별 대원은 종류, 합류 대원은 직업, 나머지는 형태와 효과 */
  const sign = (h: (typeof HEROES)[number]) => {
    const k = h.def.skill;
    return k.kind === 'job' ? `job:${k.job}` : k.kind === 'craft' ? `craft:${k.form}:${k.effect}` : k.kind;
  };
  it('같은 내용의 기술을 쓰는 대원이 없다', () => {
    const seen = new Map<string, string[]>();
    for (const h of HEROES) seen.set(sign(h), [...(seen.get(sign(h)) ?? []), h.def.name]);
    expect([...seen.values()].filter((v) => v.length > 1)).toEqual([]);
    expect(new Set(HEROES.map((h) => h.skill)).size).toBe(HEROES.length);
  });
  it('직업이 겹치던 11명은 이름·역할·부가 효과는 그대로 두고 기술만 바꿨다', () => {
    const changed = RECRUITS.filter((r) => r.craft);
    expect(changed.length).toBe(11);
    for (const r of changed) {
      const twin = RECRUITS.find((v) => v.job === r.job && v !== r)!;
      expect([twin.craft, heroInfo(twin.id).def.skill.kind]).toEqual([undefined, 'job']);
      const k = heroInfo(r.id).def.skill;
      expect(k.kind === 'craft' && [k.role, k.extra]).toEqual([JOBS[r.job].role, r.extra]);
      expect(heroInfo(r.id).def.role).toBe(JOBS[r.job].role);
    }
    expect(RECRUITS.filter((r) => !r.craft).map((r) => r.job).sort()).toEqual(Object.keys(JOBS).sort());
  });
  it('바꾼 기술도 부가 효과와 원래 역할의 마무리를 낸다 (불화살 궁수)', () => {
    const s = arena('NF-073-10');
    const e = enemy(s, 38);
    const r = RECRUITS.find((v) => v.id === 'NF-073-10')!;
    const atk = heroInfo(r.id).def.atk;
    s.chain = { slots: [0, 1], startX: s.heroX, lastTick: s.tick };
    use(s);
    // 멀리 쏘기 + 원거리 마무리(목표 주위 110%)
    expect(lost(e)).toBe(computeDamage(atk, craftScale('far', 'burn'), 0) + computeDamage(atk, ROLE_FINISH.원거리.scale, 0));
    for (let i = 0; i < 185; i++) step(s);
    expect(lost(e)).toBe(computeDamage(atk, craftScale('far', 'burn'), 0) + computeDamage(atk, ROLE_FINISH.원거리.scale, 0) + 3 * computeDamage(atk, 0.25, 0));
  });
});
