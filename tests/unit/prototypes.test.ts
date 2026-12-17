import { readdirSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { candidateDef, distances, group, measure, profileCandidate, SCENES } from '../../prototypes/bench';
import { castCandidate } from '../../prototypes/cast';
import { type Lab, newLab, stepLab } from '../../prototypes/lab';
import { type Candidate, EXTRA_KINDS, type ExtraKind, loadCandidates, pickSamples, readExtra } from '../../prototypes/select';
import { FINISHERS, SKILLS } from '../../prototypes/skills';
import { spawnBoss, spawnEnemy } from '../../src/core/director';
import { type BattleState, createBattle, type EnemyKind, isInked, shieldOf, type Soldier } from '../../src/core/state';
import type { SoldierKind } from '../../src/data/battleData';
import { STARTERS } from '../../src/data/heroes';
import { buildBattle, type Party } from '../../src/data/stages';

const all = loadCandidates();
const of = (job: string): Candidate => all.find((c) => c.profession === job)!;

function arena(job: string): { s: BattleState; lab: Lab; c: Candidate; use: (third?: boolean) => boolean; run: (ticks: number) => void } {
  const c = of(job);
  const data = buildBattle('1-1', STARTERS as unknown as Party);
  const s = createBattle({ ...data, heroes: [data.heroes[0], data.heroes[1], candidateDef(c)] });
  s.nextWave = 99;
  s.active = 2;
  s.heroX = 30;
  for (const h of s.heroes) h.attackReadyTick = 1e9;
  const lab = newLab(s, 2);
  return {
    s, lab, c,
    use: (third = false) => castCandidate(lab, c, third, null),
    run: (n) => {
      for (let i = 0; i < n; i++) stepLab(lab);
    },
  };
}
function enemy(s: BattleState, x: number, kind: EnemyKind = 'scout', frozen = true) {
  const e = spawnEnemy(s, kind, x);
  e.hp = e.maxHp = 100_000;
  e.def = 0;
  if (frozen) e.recoverUntil = 1e9;
  return e;
}
function soldier(s: BattleState, x: number, kind: SoldierKind = 'shield', hp?: number): Soldier {
  const max = s.data.soldiers[kind].hp;
  const u: Soldier = { id: s.nextId++, kind, x, hp: hp ?? max, maxHp: max, shield: { amount: 0, until: 0 }, attackReadyTick: 1e9, nextShotBonus: 0, huskBurst: null };
  s.soldiers.push(u);
  return u;
}
const lost = (e: { hp: number; maxHp: number }) => e.maxHp - e.hp;

describe('표본 고르기', () => {
  const picks = pickSamples(all);
  it('직업마다 둘, 부가 효과는 서로 다르다', () => {
    expect(picks).toHaveLength(60);
    const jobs = new Set(picks.map((c) => c.profession));
    expect(jobs.size).toBe(30);
    for (const job of jobs) expect(new Set(picks.filter((c) => c.profession === job).map((c) => readExtra(c.effect).kind)).size).toBe(2);
  });
  it('부가 효과가 고르게 나오고 순서를 바꿔 읽어도 결과가 정해져 있다', () => {
    const n = EXTRA_KINDS.map((k) => picks.filter((c) => readExtra(c.effect).kind === k).length);
    expect(Math.max(...n) - Math.min(...n)).toBeLessThanOrEqual(1);
    expect(pickSamples(loadCandidates()).map((c) => c.id)).toEqual(picks.map((c) => c.id));
  });
  it('1,315명 모두 규칙이 있는 문장이다', () => {
    for (const c of all) {
      expect(readExtra(c.effect).amount).toBeGreaterThan(0);
      expect(SKILLS[c.profession]).toBeDefined();
      expect(FINISHERS[c.role]).toBeDefined();
    }
  });
});

describe('직업 기술', () => {
  // 방어력 0 인 적에게 들어간 피해를 공격력으로 나누면 문장의 배율이 나온다.
  it.each([
    ['탈꾼', [2, -2], [1.55, 1.55]],
    ['대장장이', [2], [1.95]],
    ['집배원', [5, 7], [0.8, 0]],
    ['곡예사', [1, 6], [0, 1.3]],
    ['궁수', [1, 2, 3, 4], [1.05, 1.05, 1.05, 0]],
    ['직조사', [3, 8], [1.6, 1.6]],
    ['도예가', [3, 4, 8], [1.2, 0.5, 0]],
    ['관측원', [3, 9], [0, 2.1]],
    ['불꽃지기', [3, 4, 5], [1.4, 1.4, 0]],
    ['인쇄공', [2], [1.2]],
    ['뱃사공', [1, 2, 3], [1.1, 1.1, 0]],
  ] as const)('%s 의 피해 배율과 대상', (job, at, scales) => {
    const a = arena(job);
    const list = at.map((d) => enemy(a.s, 30 + d));
    expect(a.use()).toBe(true);
    a.run(260);
    list.forEach((e, i) => expect(lost(e) / candidateDef(a.c).atk).toBeCloseTo(scales[i]!, 1));
  });
  it('인쇄공은 먹표 대상에게 더 아프다', () => {
    const a = arena('인쇄공');
    const [plain, inked] = [enemy(a.s, 31), enemy(a.s, 32)];
    inked.inkUntil = 999;
    a.use();
    a.run(1);
    expect(lost(inked)).toBeGreaterThan(lost(plain) * 1.5);
  });
  it('나무꾼은 보호막을 떼고 석공은 방어력을 낮춘다', () => {
    const a = arena('나무꾼');
    const e = enemy(a.s, 32);
    e.shield.amount = 500;
    a.use();
    const afterStrip = shieldOf(a.s, e);
    expect(afterStrip).toBe(300);
    const b = arena('석공');
    const t = enemy(b.s, 32);
    t.def = 50;
    b.use();
    b.run(1);
    const first = lost(t);
    b.use();
    b.run(1);
    expect(lost(t) - first).toBeGreaterThan(first);
  });
  it('필경사는 셋에게 먹표를 찍는다', () => {
    const a = arena('필경사');
    const list = [31, 32, 33, 34].map((x) => enemy(a.s, x));
    a.use();
    expect(list.map((e) => isInked(a.s, e))).toEqual([true, true, true, false]);
  });
  it.each([
    ['측량사', 240],
    ['제본사', 120],
    ['검표원', 90],
  ] as const)('%s 는 걸어오는 적을 늦춘다', (job, ticks) => {
    const gone = (use: boolean) => {
      const a = arena(job);
      a.s.active = null;
      const e = enemy(a.s, 34.5, 'scout', false);
      a.s.active = 2;
      if (use) a.use();
      a.s.active = null;
      a.run(ticks > 120 ? 60 : ticks);
      return 34.5 - e.x;
    };
    expect(gone(true)).toBeLessThan(gone(false) * 0.6);
  });
  it('지휘자는 병사를 더 자주 때리게 한다', () => {
    const hits = (use: boolean) => {
      const a = arena('지휘자');
      const e = enemy(a.s, 31);
      soldier(a.s, 30, 'ranged').attackReadyTick = 0;
      if (use) a.use();
      a.run(290);
      return lost(e);
    };
    expect(hits(true)).toBeGreaterThan(hits(false));
  });
  it('전령과 기수는 병사를 빨리 걷게 한다', () => {
    for (const job of ['전령', '기수']) {
      const walk = (use: boolean) => {
        const a = arena(job);
        const u = soldier(a.s, 30);
        if (use) a.use();
        a.run(60);
        return u.x - 30;
      };
      expect(walk(true)).toBeGreaterThan(walk(false) * 1.2);
    }
  });
  it('등대지기는 포격 셋까지만 가로챈다', () => {
    const a = arena('등대지기');
    a.use();
    for (let i = 0; i < 4; i++) a.s.shells.push({ id: i, x: 30, landTick: 30, atk: 100 });
    a.run(1);
    expect(a.s.shells).toHaveLength(1);
  });
  it('잠수부는 잠행하는 동안 떨어진 포격에 맞지 않는다', () => {
    const hpAfter = (use: boolean) => {
      const a = arena('잠수부');
      if (use) a.use();
      a.s.shells.push({ id: 9, x: a.s.heroX, landTick: 10, atk: 100 });
      a.run(20);
      return a.s.heroes[2].hp;
    };
    expect(hpAfter(true)).toBeGreaterThan(hpAfter(false));
  });
  it('목수의 벽은 적을 세우고 시간이 지나면 사라진다', () => {
    const a = arena('목수');
    a.s.heroX = 20;
    const e = enemy(a.s, 26, 'scout', false);
    a.use();
    a.run(150);
    expect(e.x).toBeGreaterThan(21.9);
    a.run(60);
    expect(a.s.soldiers).toHaveLength(0);
  });
  it('문지기에게 도발된 적은 병사를 두고 대원을 때린다', () => {
    const a = arena('문지기');
    const u = soldier(a.s, 33);
    const e = enemy(a.s, 34, 'scout', false);
    a.use();
    a.run(115);
    expect(a.s.heroes[2].hp).toBeLessThan(a.s.data.heroes[2].hp);
    expect(u.hp).toBe(u.maxHp);
    expect(e.x).toBeLessThan(33);
  });
  it('조율사는 예고한 강타를 끊고, 예고가 없으면 쓰지 못한다', () => {
    const a = arena('조율사');
    spawnBoss(a.s);
    const b = a.s.enemies[0]!;
    b.x = 33;
    b.attackReadyTick = 1e9;
    expect(a.use()).toBe(false);
    a.s.boss!.slamLandTick = 30;
    const before = a.s.heroes[2].hp;
    expect(a.use()).toBe(true);
    a.run(40);
    expect(a.s.heroes[2].hp).toBe(before);
  });
  it('회복과 보호 기술은 필요한 아군에게 간다', () => {
    const heal = (job: string) => {
      const a = arena(job);
      const list = [100, 200, 300, 400].map((hp, i) => soldier(a.s, 20 + i, 'shield', hp));
      const before = list.map((u) => u.hp);
      a.use();
      return list.map((u, i) => u.hp - before[i]!);
    };
    expect(heal('약사')).toEqual([140, 140, 0, 0]);
    expect(heal('안내원')).toEqual([100, 100, 100, 0]);
    const a = arena('종지기');
    const [back, mid, lead] = [20, 21, 22].map((x) => soldier(a.s, x));
    a.use();
    expect([back, mid, lead].map((u) => shieldOf(a.s, u!) > 0)).toEqual([false, true, true]);
    const r = arena('수리공');
    r.s.baseHp -= 50;
    r.use();
    expect(r.s.baseHp).toBe(r.s.data.base.hp);
  });
});

describe('역할 마무리', () => {
  it('근접은 주 대상만, 원거리는 주변까지 더 때린다', () => {
    const gain = (job: string) => {
      const go = (third: boolean) => {
        const a = arena(job);
        const list = [enemy(a.s, 32), enemy(a.s, 33)];
        a.use(third);
        a.run(1);
        return list.map(lost);
      };
      const [x, y] = [go(false), go(true)];
      return y.map((v, i) => v - x[i]!);
    };
    const melee = gain('탈꾼');
    expect(melee[0]).toBeGreaterThan(0);
    expect(melee[1]).toBe(0);
    for (const v of gain('궁수')) expect(v).toBeGreaterThan(0);
  });
  it('기동은 멀리 치고 제자리로 돌아온다', () => {
    const a = arena('집배원');
    const far = enemy(a.s, 45);
    a.use(true);
    a.run(1);
    expect(a.s.heroX).toBe(30);
    expect(lost(far)).toBeGreaterThan(0);
  });
  it('제어는 이후 피해를 25% 늘린다', () => {
    const a = arena('필경사');
    const e = enemy(a.s, 32);
    a.use(true);
    a.s.pending.push({ ref: { t: 'enemy', id: e.id }, amount: 400, source: 'ally', heavy: false });
    a.run(1);
    expect(lost(e)).toBe(500);
  });
  it('지원은 아군을 회복하고 방어는 앞줄에 보호막을 준다', () => {
    const a = arena('수리공');
    const u = soldier(a.s, 25, 'shield', 10);
    a.use(true);
    expect(u.hp - 10).toBe(Math.round(u.maxHp * 0.2));
    const b = arena('등대지기');
    const v = soldier(b.s, 25);
    b.use(true);
    expect(shieldOf(b.s, v)).toBeGreaterThan(0);
  });
});

describe('부가 효과', () => {
  const changes: Record<ExtraKind, (s: BattleState, u: Soldier) => number> = {
    selfHeal: (s) => s.heroes[2].hp,
    selfShield: (s) => shieldOf(s, s.heroes[2]),
    selfDef: (s) => s.guards.reduce((n, g) => n + g.defBonus, 0),
    nextHit: () => 0,
    baseRepair: (s) => s.baseHp,
    command: (s) => s.command,
    frontHeal: (_, u) => u.hp,
    farHeal: (_, u) => u.hp,
    nearShield: (s, u) => shieldOf(s, u),
    benchHeal: (s) => s.heroes[0].hp + s.heroes[1].hp,
  };
  it.each(EXTRA_KINDS.filter((k) => k !== 'nextHit'))('%s 는 정해진 만큼만 바꾼다', (kind) => {
    const a = arena('갑판장');
    const u = soldier(a.s, 25, 'shield', 50);
    for (const h of a.s.heroes) h.hp = 100;
    a.s.baseHp = 100;
    const before = changes[kind](a.s, u);
    castCandidate(a.lab, a.c, false, { kind, amount: 37 });
    expect(changes[kind](a.s, u) - before).toBe(37);
  });
  it('다음 기본 공격 추가 피해는 한 번만 들어간다', () => {
    const total = (amount: number) => {
      const a = arena('갑판장');
      a.s.heroes[2].attackReadyTick = 0;
      const e = enemy(a.s, 31);
      castCandidate(a.lab, a.c, false, { kind: 'nextHit', amount });
      a.run(130);
      return lost(e);
    };
    expect(total(64) - total(0)).toBe(64);
  });
});

describe('측정과 묶기', () => {
  it('아무것도 하지 않으면 모든 지표가 0이다', () => {
    for (const scene of SCENES) {
      const { used, ...o } = measure(scene, candidateDef(of('탈꾼')), () => false);
      expect(used).toBe(false);
      expect(Object.values(o).every((v) => v === 0)).toBe(true);
    }
  });
  it('묶음 안의 모든 쌍은 역할이 같고 기준 거리 안에 있다', () => {
    const list = pickSamples(all).slice(0, 30).map((c) => profileCandidate(c));
    const dist = distances(list);
    const groups = group(list, 0.2, dist);
    expect(groups.flat()).toHaveLength(list.length);
    for (const g of groups) for (const a of g) for (const b of g) {
      expect(a.role).toBe(b.role);
      expect(dist(a, b)).toBeLessThanOrEqual(0.2);
    }
  });
});

it('게임 소스는 프로토타입과 후보 명단을 읽지 않는다', () => {
  const walk = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(`${d}/${f}`).isDirectory() ? walk(`${d}/${f}`) : [`${d}/${f}`]));
  for (const f of walk('src')) expect(readFileSync(f, 'utf8'), f).not.toMatch(/prototypes\/|candidates\.json/);
});
