import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { stepBattle } from '../../src/core/battle';
import { computeDamage, heroDefense } from '../../src/core/combat';
import { spawnBoss, spawnEnemy } from '../../src/core/director';
import { applyResult, newProgress, nextJoin, parseProgress, type Progress } from '../../src/core/progress';
import { type BattleState, bossEnemy, type Commands, createBattle, type EnemyKind, IDLE, isInked, shieldOf, type Soldier, troops } from '../../src/core/state';
import type { SoldierKind } from '../../src/data/battleData';
import { CORE_COUNT, HEROES, heroInfo, STARTERS } from '../../src/data/heroes';
import { EXTRA_KINDS, JOBS } from '../../src/data/jobs';
import { CRAFTS } from '../../src/data/crafts';
import { RECRUITS } from '../../src/data/recruits';
import { buildBattle, type Party, STAGES } from '../../src/data/stages';

const step = (s: BattleState, c: Partial<Commands> = {}) => stepBattle(s, { ...IDLE, ...c });
const run = (s: BattleState, ticks: number) => {
  for (let i = 0; i < ticks; i++) step(s);
};
/** 시험할 대원을 세 번째 칸에 둔 전투. 적 부대는 나오지 않는다. */
function arena(id: string, stage = '1-1') {
  const s = createBattle(buildBattle(stage, [STARTERS[0]!, STARTERS[1]!, id] as unknown as Party));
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
function soldier(s: BattleState, x: number, hp = 620, kind: SoldierKind = 'shield'): Soldier {
  const u: Soldier = { id: s.nextId++, kind, x, hp, maxHp: 620, shield: { amount: 0, until: 0 }, attackReadyTick: 1e9, nextShotBonus: 0, huskBurst: null };
  s.soldiers.push(u);
  return u;
}
const lost = (e: { hp: number; maxHp: number }) => e.maxHp - e.hp;
const use = (s: BattleState) => step(s, { swap: 2, skill: true });
const useThird = (s: BattleState) => {
  s.chain = { slots: [0, 1], startX: s.heroX, lastTick: s.tick };
  use(s);
  expect(s.events.some((e) => e.type === 'finisher')).toBe(true);
};
const dmg = (atk: number, scale: number) => computeDamage(atk, scale, 0);
const rejected = (s: BattleState) => s.events.some((e) => e.type === 'reject' && e.reason === 'noTarget');

describe('명단', () => {
  const all = JSON.parse(readFileSync('data/candidates.json', 'utf8')) as Record<string, string | number>[];
  const report = readFileSync('reports/candidates.md', 'utf8');
  it('40명의 ID, 이름, 구역, 작업반, 역할, 직업, 기술 이름, 대기시간, 부가 효과가 data/candidates.json 과 같다', () => {
    expect(RECRUITS.length).toBe(40);
    expect(new Set(RECRUITS.map((r) => r.id)).size).toBe(40);
    expect(HEROES.length).toBe(CORE_COUNT + 40 + CRAFTS.length);
    const tail: Record<string, RegExp> = {
      selfHeal: /자신의 체력 (\d+) 회복\.$/, selfShield: /자신에게 4초간 보호막 (\d+) 부여\.$/, selfDef: /자신에게 4초간 방어력 (\d+) 추가\.$/, nextHit: /다음 기본 공격에 피해 (\d+) 추가\.$/,
      baseRepair: /아군 기지의 체력 (\d+) 복구\.$/, command: /지휘력 (\d+) 획득\.$/, frontHeal: /전열 병사 한 명의 체력 (\d+) 회복\.$/, farHeal: /가장 먼 아군 병사의 체력 (\d+) 회복\.$/,
      nearShield: /가까운 병사 한 명에게 3초간 보호막 (\d+) 부여\.$/, benchHeal: /대기 중인 생존 영웅 한 명의 체력 (\d+) 회복\.$/,
    };
    for (const r of RECRUITS) {
      const c = all.find((v) => v.id === r.id)!;
      const { def } = heroInfo(r.id);
      expect([r.name, r.district, r.team, def.role, r.job, def.skill.name, def.skill.cooldownTicks / 60]).toEqual([c.name, c.district, c.team, c.role, c.profession, c.skill, c.cooldownSeconds]);
      expect(Number(tail[r.extra.kind]!.exec(String(c.effect))?.[1])).toBe(r.extra.amount);
      expect(JOBS[r.job].role).toBe(c.role);
    }
  });
  it('합치거나 보류한 ID 는 다시 쓰지 않았고, 남기기로 한 13명은 모두 들어 있다', () => {
    const rows = [...report.matchAll(/^\| (NF-\d{3}-\d{2}) \|.*\| ([^|]+) \|$/gm)].map((m) => [m[1]!, m[2]!.trim()] as const);
    expect(rows.length).toBe(60);
    const ids = new Set(RECRUITS.map((r) => r.id));
    expect(rows.filter(([id, verdict]) => ids.has(id) !== verdict.includes('남기기'))).toEqual([]);
  });
  it('직업 29개, 부가 효과 10종이 모두 쓰이고 같은 직업의 둘은 부가 효과가 다르다', () => {
    expect(new Set(RECRUITS.map((r) => r.job)).size).toBe(Object.keys(JOBS).length);
    expect(new Set(RECRUITS.map((r) => r.extra.kind)).size).toBe(EXTRA_KINDS.length);
    const pairs = RECRUITS.map((r) => `${r.job}/${r.extra.kind}`);
    expect(new Set(pairs).size).toBe(40);
    const roles = Object.fromEntries(['방어', '근접', '기동', '원거리', '제어', '지원'].map((role) => [role, RECRUITS.filter((r) => JOBS[r.job].role === role).length]));
    expect(roles).toEqual({ 방어: 6, 근접: 7, 기동: 7, 원거리: 7, 제어: 7, 지원: 6 });
  });
});

describe('합류', () => {
  let n = 0;
  const win = (p: Progress, stageId: string) => applyResult(p, { resultId: `j${n++}`, stageId, won: true, baseFraction: 1 });
  it('골목 아홉 곳의 합류 명단이 40명을 한 번씩 담는다', () => {
    const ids = STAGES.flatMap((s) => s.joinIds);
    expect([...ids].sort()).toEqual(RECRUITS.map((r) => r.id).sort());
  });
  it('첫 승리 뒤 다시 이길 때마다 차례로 한 명씩 합류하고, 다 모이면 더 주지 않는다', () => {
    let p = win(newProgress(), '1-1').progress;
    expect(p.unlocked).not.toContain('NF-005-11');
    const pool = STAGES[0]!.joinIds;
    for (const id of pool) {
      expect(nextJoin(p, '1-1')).toBe(id);
      const r = win(p, '1-1');
      expect(r.gain).toMatchObject({ heroId: id, points: 1 });
      p = r.progress;
    }
    expect([nextJoin(p, '1-1'), win(p, '1-1').gain?.heroId]).toEqual([null, null]);
    expect(parseProgress(structuredClone(p))).toEqual(p);
  });
  it('모든 골목을 끝까지 돌면 155명이 모이고, 얻은 적 없는 대원이 든 기록은 거부한다', () => {
    let p = newProgress();
    for (const s of STAGES) for (let i = 0; i <= Math.max(s.joinIds.length, Math.ceil(s.craftIds.length / 2)); i++) p = win(p, s.id).progress;
    expect([p.unlocked.length, new Set(p.unlocked).size]).toEqual([155, 155]);
    expect(parseProgress(structuredClone(p))).toEqual(p);
    const fresh = win(newProgress(), '1-1').progress;
    expect(() => parseProgress({ ...fresh, unlocked: [...fresh.unlocked, 'NF-009-10'] })).toThrow('얻은 기록');
  });
});

describe('직업 기술', () => {
  it('탈꾼: 주위 3m 에 155%, 마무리는 주 대상에 180%. 부가: 가장 먼 병사 회복', () => {
    const s = arena('NF-070-05');
    const [a, b, c] = [enemy(s, 28), enemy(s, 33), enemy(s, 34)];
    const far = soldier(s, 60, 100);
    soldier(s, 31, 100);
    useThird(s);
    expect([lost(a), lost(b), lost(c)]).toEqual([dmg(125, 1.55) + dmg(125, 1.8), dmg(125, 1.55), 0]);
    expect(far.hp).toBe(140);
  });
  it('뱃사공: 앞의 둘에 110% 뒤 3m 물러나고, 마무리는 먼 적을 120% 로 치고 돌아온다. 부가: 기지 복구', () => {
    const s = arena('NF-005-01');
    const es = [31, 33, 34, 36].map((x) => enemy(s, x));
    s.baseHp -= 100;
    use(s);
    expect([es.map(lost), s.heroX, s.data.base.hp - s.baseHp]).toEqual([[121, 121, 0, 0], 27, 64]);
    const t = arena('NF-005-01');
    const fs = [31, 36].map((x) => enemy(t, x));
    useThird(t);
    // 36m 의 적은 기본 기술(5m)에 닿지 않고, 물러난 27m 에서 본 가장 먼 적이라 마무리만 맞는다.
    expect([fs.map(lost), t.heroX]).toEqual([[121, dmg(110, 1.2)], 30]);
  });
  it('측량사: 앞 5m 에 4초 45% 감속. 부가: 방어력', () => {
    const s = arena('NF-028-13');
    use(s);
    expect(s.slowZones).toMatchObject([{ from: 30, to: 35, amount: 0.45, until: 240 }]);
    expect(heroDefense(s, 2)).toBe(20 + 12);
    run(s, 240);
    expect([s.slowZones.length, heroDefense(s, 2)]).toEqual([0, 20]);
  });
  it('지휘자: 5초간 병사 공격 속도 20%, 병사가 없으면 못 쓴다. 부가: 자신 보호막', () => {
    const s = arena('NF-052-02');
    use(s);
    expect(rejected(s)).toBe(true);
    const u = soldier(s, 40, 620, 'ranged');
    enemy(s, 44);
    u.attackReadyTick = 0;
    use(s);
    expect(u.attackReadyTick - (s.tick - 1)).toBe(Math.round(s.data.soldiers.ranged.attackTicks / 1.2));
    expect(shieldOf(s, s.heroes[2])).toBe(60);
    run(s, 300);
    u.attackReadyTick = 0;
    step(s);
    expect(u.attackReadyTick - (s.tick - 1)).toBe(s.data.soldiers.ranged.attackTicks);
  });
  it('대장장이: 선두 적을 세 번 65%. 부가: 지휘력', () => {
    const s = arena('NF-099-02');
    const [a, b] = [enemy(s, 28), enemy(s, 31)];
    const before = s.command;
    use(s);
    expect([lost(a), lost(b), s.command - before]).toEqual([3 * dmg(125, 0.65), 0, 7]);
  });
  it('잠수부: 4m 나아가고 0.5초 동안 포격을 피한다. 부가: 자신 회복', () => {
    const s = arena('NF-001-07');
    s.heroes[2].hp = 500;
    use(s);
    expect([s.heroX, s.heroes[2].hp]).toEqual([34, 528]);
    s.shells.push({ id: 900, x: 34, landTick: s.tick + 28, atk: 95 }, { id: 901, x: 34, landTick: s.tick + 40, atk: 95 });
    run(s, 30);
    expect(s.heroes[2].hp).toBe(528);
    run(s, 15);
    expect(s.heroes[2].hp).toBeLessThan(528);
  });
  it('관측원: 가장 먼 적에게 0.8초 뒤 210%, 마무리는 주위 2m 에 110%. 부가: 먼 병사 회복', () => {
    const s = arena('NF-030-01');
    const [nearE, farE, side] = [enemy(s, 32), enemy(s, 39), enemy(s, 40.5)];
    useThird(s);
    expect([lost(nearE), lost(farE), lost(side)]).toEqual([0, dmg(115, 1.1), dmg(115, 1.1)]);
    run(s, 47);
    expect(lost(farE)).toBe(dmg(115, 1.1));
    step(s);
    expect(lost(farE)).toBe(dmg(115, 1.1) + dmg(115, 2.1));
  });
  it('전령: 모든 병사가 4초간 35% 빨라진다', () => {
    const s = arena('NF-043-03');
    const u = soldier(s, 10);
    const speed = s.data.soldiers.shield.speedMps;
    use(s);
    const from = u.x;
    step(s);
    expect(u.x - from).toBeCloseTo((speed * 1.35) / 60);
    run(s, 240);
    const x = u.x;
    step(s);
    expect(u.x - x).toBeCloseTo(speed / 60);
  });
  it('등대지기: 3초 안의 포탄 셋을 가로채고 넷째는 맞는다. 부가: 다음 기본 공격 +64', () => {
    const s = arena('NF-004-01');
    const u = soldier(s, 50);
    use(s);
    for (let i = 0; i < 4; i++) s.shells.push({ id: 900 + i, x: 50, landTick: s.tick + i, atk: 95 });
    run(s, 3);
    expect(u.hp).toBe(620);
    step(s);
    expect(u.hp).toBe(525);
    const e = enemy(s, 31);
    s.heroes[2].attackReadyTick = 0;
    step(s);
    expect(lost(e)).toBe(85 + 64);
    s.heroes[2].attackReadyTick = 0;
    step(s);
    expect(lost(e)).toBe(85 + 64 + 85);
  });
  it('집배원: 6m 달리며 지나친 적에 80%', () => {
    const s = arena('NF-051-01');
    const [a, b] = [enemy(s, 33), enemy(s, 37)];
    use(s);
    expect([s.heroX, lost(a), lost(b)]).toEqual([36, 88, 0]);
  });
  it('불꽃지기: 앞의 둘에게 4초간 초당 35%', () => {
    const s = arena('NF-038-01');
    const es = [32, 35, 38].map((x) => enemy(s, x));
    use(s);
    run(s, 59);
    expect(es.map(lost)).toEqual([0, 0, 0]);
    run(s, 181);
    expect(es.map(lost)).toEqual([4 * dmg(115, 0.35), 4 * dmg(115, 0.35), 0]);
    expect(s.tracked.length).toBe(0);
  });
  it('필경사: 앞의 셋에 먹표 4초, 마무리는 주위 적이 피해를 25% 더 받는다', () => {
    const s = arena('NF-005-11');
    const es = [31, 33, 35, 37].map((x) => enemy(s, x));
    useThird(s);
    expect(es.map((e) => isInked(s, e))).toEqual([true, true, true, false]);
    s.heroes[2].attackReadyTick = 0;
    step(s);
    expect(lost(es[0]!)).toBe(computeDamage(90, 1, 0, 1.25));
    s.heroes[2].attackReadyTick = 1e9;
    run(s, 240);
    s.heroes[2].attackReadyTick = 0;
    step(s);
    expect(lost(es[0]!)).toBe(computeDamage(90, 1, 0, 1.25) + 90);
  });
  it('목수: 2m 앞에 체력 320 벽이 3초 서고 병사 정원에 들지 않는다. 부가: 지휘력', () => {
    const s = arena('NF-009-10');
    const before = s.command;
    use(s);
    expect(s.soldiers).toMatchObject([{ x: 32, hp: 320, wallUntil: 180 }]);
    expect([troops(s).length, s.command - before]).toEqual([0, 8]);
    const e = spawnEnemy(s, 'scout', 36);
    run(s, 170);
    expect(e.x).toBeGreaterThan(32);
    expect(s.soldiers[0]!.hp).toBeLessThan(320);
    expect(s.soldiers[0]!.x).toBe(32);
    run(s, 12);
    expect(s.soldiers.length).toBe(0);
  });
  it('곡예사: 5m 뛰어 내린 자리 2m 에 130%. 부가: 앞선 병사 회복', () => {
    const s = arena('NF-003-08');
    const [a, b] = [enemy(s, 31), enemy(s, 36)];
    const u = soldier(s, 50, 100);
    use(s);
    expect([s.heroX, lost(a), lost(b), u.hp]).toEqual([35, 0, 143, 152]);
  });
  it('직조사: 앞 10m 모두에게 80%, 0.5초 뒤 한 번 더', () => {
    const s = arena('NF-016-10');
    const es = [31, 39, 41].map((x) => enemy(s, x));
    use(s);
    expect(es.map(lost)).toEqual([92, 92, 0]);
    run(s, 30);
    expect(es.map(lost)).toEqual([184, 184, 0]);
  });
  it('약사: 자신과 병사 가운데 가장 다친 둘을 140씩', () => {
    const s = arena('NF-067-08');
    const us = [300, 500, 610].map((hp, i) => soldier(s, 40 + i, hp));
    s.heroes[2].hp = 700; // 400 을 잃어 가장 많이 다쳤다
    use(s);
    expect([s.heroes[2].hp, ...us.map((u) => u.hp)]).toEqual([840, 440, 500, 610]);
  });
  it('종지기: 앞선 병사 둘에게 보호막 150, 마무리는 최대 체력 25%. 부가: 대기 대원 회복', () => {
    const s = arena('NF-006-02');
    const us = [40, 50, 60].map((x) => soldier(s, x));
    s.heroes[0].hp = 100;
    use(s);
    expect([us.map((u) => shieldOf(s, u)), s.heroes[0].hp]).toEqual([[0, 150, 150], 148]);
    const t = arena('NF-006-02');
    const vs = [31, 32].map((x) => soldier(t, x));
    useThird(t);
    expect(vs.map((u) => shieldOf(t, u))).toEqual([180, 180]); // 덧대기 180 이 마무리 155 보다 크다
    const w = arena('NF-006-02');
    const ws = [60, 70].map((x) => soldier(w, x));
    useThird(w);
    expect(ws.map((u) => shieldOf(w, u))).toEqual([155, 155]);
  });
  it('나무꾼: 선두 적의 보호막 200 을 떼고 140%', () => {
    const s = arena('NF-058-07', '3-1');
    const e = enemy(s, 31, 'block');
    e.shield.amount = 250;
    use(s);
    expect([e.shield.amount, lost(e)]).toEqual([0, dmg(125, 1.4) - 50]);
  });
  it('도예가: 가까운 적에 120%, 주변 2m 에 50%', () => {
    const s = arena('NF-071-09');
    const [a, b, c] = [enemy(s, 33), enemy(s, 35), enemy(s, 36)];
    use(s);
    expect([lost(a), lost(b), lost(c)]).toEqual([138, dmg(115, 0.5), 0]);
  });
  it('제본사: 일반 적 둘의 발을 2초 묶는다. 보스는 묶이지 않는다', () => {
    const s = arena('NF-014-01');
    const es = [33, 35, 37].map((x) => spawnEnemy(s, 'scout', x));
    spawnBoss(s);
    const boss = bossEnemy(s)!;
    boss.x = 31;
    use(s);
    const held = [es[0]!.x, es[1]!.x];
    run(s, 100);
    expect([es[0]!.x, es[1]!.x, boss.slowUntil]).toEqual([...held, 0]);
    expect(es[2]!.x).toBeLessThan(37);
  });
  it('문지기: 도발된 적 둘은 병사를 지나쳐 대원만 때린다', () => {
    const s = arena('NF-002-08');
    const u = soldier(s, 33);
    const es = [34, 35].map((x) => spawnEnemy(s, 'scout', x));
    const hp = s.heroes[2].hp;
    use(s);
    expect(shieldOf(s, s.heroes[2])).toBe(40);
    run(s, 110);
    expect(u.hp).toBe(620);
    expect(s.heroes[2].hp + shieldOf(s, s.heroes[2])).toBeLessThan(hp + 40);
    expect(es.every((e) => Math.abs(e.x - s.heroX) <= 2)).toBe(true);
  });
  it('조율사: 가까운 일반 적은 공격을 다시 준비하고, 예고 중인 보스에게는 무력화 25', () => {
    const s = arena('NF-077-09');
    const e = spawnEnemy(s, 'scout', 33);
    e.attackReadyTick = 0;
    use(s);
    expect(e.attackReadyTick).toBe(s.tick - 1 + s.data.enemies.scout.attackTicks);
    const t = arena('NF-077-09');
    spawnBoss(t);
    bossEnemy(t)!.x = 34;
    use(t);
    expect(rejected(t)).toBe(true);
    t.boss!.slamLandTick = t.tick + 100;
    use(t);
    expect(t.boss!.gauge).toBe(25);
  });
  it('안내원: 가장 다친 병사 셋을 100씩. 부가: 지휘력', () => {
    const s = arena('NF-089-04');
    const us = [100, 200, 300, 400].map((hp, i) => soldier(s, 40 + i, hp));
    use(s);
    expect(us.map((u) => u.hp)).toEqual([200, 300, 400, 400]);
  });
  it('석공: 앞 3m 에 150% 와 3초간 방어력 10 감소', () => {
    const s = arena('NF-033-03');
    const [a, b] = [enemy(s, 32), enemy(s, 29)];
    a.def = 10;
    use(s);
    expect([lost(a), lost(b), a.defDown, a.defDownUntil - (s.tick - 1)]).toEqual([computeDamage(125, 1.5, 10), 0, 10, 180]);
  });
  it('기수: 4m 나아가고 지나온 길에 3초 가속 60%', () => {
    const s = arena('NF-084-01');
    use(s);
    expect(s.heroX).toBe(34);
    expect(s.speedLanes).toMatchObject([{ from: 30, to: 34, bonus: 0.6, until: 180 }]);
  });
  it('검표원: 일반 적 둘을 1.5초 멈추고 보스에게는 무력화 25', () => {
    const s = arena('NF-042-08');
    const es = [32, 34, 36].map((x) => spawnEnemy(s, 'scout', x));
    spawnBoss(s);
    bossEnemy(s)!.x = 37;
    use(s);
    expect([es.map((e) => e.stunUntil > 0), s.boss!.gauge, shieldOf(s, s.heroes[2])]).toEqual([[true, true, false], 25, 56]);
    expect(es[0]!.stunUntil - (s.tick - 1)).toBe(90);
  });
  it('수리공: 기지 85 복구, 마무리는 대원과 병사 20% 회복. 부가: 가까운 병사 보호막', () => {
    const s = arena('NF-007-04');
    s.baseHp -= 200;
    s.heroes[2].hp = 100;
    const [a, b] = [soldier(s, 31, 100), soldier(s, 60, 100)];
    useThird(s);
    expect([s.data.base.hp - s.baseHp, s.heroes[2].hp, a.hp, b.hp]).toEqual([115, 100 + 220, 224, 224]);
    expect([shieldOf(s, a), shieldOf(s, b)]).toEqual([180, 0]); // 가까운 병사는 덧대기 180 이 부가 60 보다 크다
  });
  it('인쇄공: 주위 3m 에 120%, 먹표 대상은 190%', () => {
    const s = arena('NF-005-13');
    const [a, b] = [enemy(s, 29), enemy(s, 32)];
    b.inkUntil = 999;
    use(s);
    expect([lost(a), lost(b)]).toEqual([150, dmg(125, 1.9)]);
  });
  it('궁수: 앞의 셋에게 105% 씩. 적이 없으면 못 쓰고 대기시간도 돌지 않는다', () => {
    const s = arena('NF-016-01');
    use(s);
    expect([rejected(s), s.heroes[2].skillReadyTick]).toEqual([true, 0]);
    const es = [31, 34, 38, 39].map((x) => enemy(s, x));
    use(s);
    expect(es.map(lost)).toEqual([dmg(115, 1.05), dmg(115, 1.05), dmg(115, 1.05), 0]);
    expect(s.heroes[2].skillReadyTick).toBe(s.tick - 1 + 660);
  });
});
