import { describe, expect, it } from 'vitest';
import core from '../../data/core.json';
import { stepBattle } from '../../src/core/battle';
import { grantShield, hitAlly } from '../../src/core/combat';
import { spawnBoss, spawnEnemy } from '../../src/core/director';
import { type BattleState, type Commands, createBattle, type EnemyKind, IDLE, isInked, shieldOf, type Soldier } from '../../src/core/state';
import type { SoldierKind } from '../../src/data/battleData';
import { CORE_COUNT, HEROES, STARTERS } from '../../src/data/heroes';
import { buildBattle, type Party } from '../../src/data/stages';

const id = (name: string) => HEROES.find((h) => h.def.name === name)!.def.id;
const step = (s: BattleState, c: Partial<Commands> = {}) => stepBattle(s, { ...IDLE, ...c });
const run = (s: BattleState, ticks: number) => {
  for (let i = 0; i < ticks; i++) step(s);
};
/** 시험할 대원을 세 번째 칸에 둔 전투. 적 부대는 나오지 않는다. */
function arena(name: string, stage = '1-1') {
  const rest = STARTERS.filter((v) => v !== id(name)).slice(0, 2);
  const s = createBattle(buildBattle(stage, [rest[0]!, rest[1]!, id(name)] as unknown as Party));
  s.nextWave = 99;
  s.heroX = 30;
  for (const h of s.heroes) h.attackReadyTick = 1e9; // 평타는 빼고 기술만 잰다.
  return s;
}
function enemy(s: BattleState, x: number, kind: EnemyKind = 'scout', frozen = true) {
  const e = spawnEnemy(s, kind, x);
  e.hp = e.maxHp = 100_000;
  e.def = 0;
  if (frozen) e.recoverUntil = 1e9;
  return e;
}
function soldier(s: BattleState, x: number, hp = 620, kind: SoldierKind = 'shield'): Soldier {
  const u: Soldier = { id: s.nextId++, kind, x, hp, maxHp: 620, shield: { amount: 0, until: 0 }, attackReadyTick: 1e9, nextShotBonus: 0, huskBurst: null };
  s.soldiers.push(u);
  return u;
}
const lost = (e: { hp: number; maxHp: number }) => e.maxHp - e.hp;
/** 기본 기술만 쓴다. */
const use = (s: BattleState) => step(s, { swap: 2, skill: true });
/** 앞의 둘을 이은 것으로 두고 같은 자리에서 세 번째로 쓴다(덧대기). */
const useThird = (s: BattleState) => {
  s.chain = { slots: [0, 1], startX: s.heroX, lastTick: s.tick };
  use(s);
  expect(s.events.some((e) => e.type === 'finisher')).toBe(true);
};

it('개별 대원 15명의 ID, 이름, 역할, 기술 이름, 대기시간이 data/core.json 과 같다', () => {
  const ours = HEROES.slice(0, CORE_COUNT).map((h) => [h.def.id, h.def.name, h.def.role, h.def.skill.name, h.def.skill.cooldownTicks / 60, h.district]);
  expect(ours).toEqual(core.map((c) => [c.id, c.name, c.role, c.skill, c.cooldownSeconds, c.district]));
});

describe('대원 기술과 마무리', () => {
  it('우산등: 앞 4m 포격을 400까지 막고 절반을 회복으로 돌린다', () => {
    const s = arena('우산등');
    const hurt = soldier(s, 60, 100);
    useThird(s);
    const hp = s.heroes[2].hp;
    for (let i = 0; i < 5; i++) s.shells.push({ id: i, x: 31, landTick: s.tick, atk: 95 });
    s.heroX = 31;
    step(s);
    expect(s.tents[0]?.left ?? 0).toBe(0); // 475 중 400
    expect(hurt.hp).toBe(100);
    step(s);
    expect(hurt.hp).toBe(300);
    // 남은 75 는 덧대기 보호막이 받는다.
    expect([s.heroes[2].hp, shieldOf(s, s.heroes[2])]).toEqual([hp, 180 - Math.round(75 / 1.6)]);
  });
  it('북실개: 가장 다친 셋을 120씩, 대기 대원은 15%', () => {
    const s = arena('북실개');
    const us = [100, 200, 300, 400].map((hp, i) => soldier(s, 50 + i, hp));
    s.heroes[0].hp = 100;
    s.heroes[1].hp = 0;
    s.heroes[1].respawnTick = 1e9;
    useThird(s);
    expect(us.map((u) => u.hp)).toEqual([220, 320, 420, 400]);
    expect([s.heroes[0].hp, s.heroes[1].hp]).toEqual([250, 0]);
  });
  it('북실개: 병사가 없으면 자신을 120 회복', () => {
    const s = arena('북실개');
    s.heroes[2].hp = 500;
    use(s);
    expect(s.heroes[2].hp).toBe(620);
  });
  it('모서리잠: 가장 먼 적 170%, 1초 뒤 반경 2m 190%', () => {
    const s = arena('모서리잠');
    const [near, far, by, out] = [32, 41, 39.5, 43].map((x) => enemy(s, x));
    useThird(s);
    expect([near, far, by, out].map((e) => lost(e!))).toEqual([0, 196, 0, 0]); // 115×1.7=195.5
    run(s, 59);
    expect(lost(far!)).toBe(196);
    step(s);
    expect([near, far, by, out].map((e) => lost(e!))).toEqual([0, 196 + 219, 219, 219]);
  });
  it('새벽공: 다음 한 발만 50% 강해지고 지휘력 20, 상한 100', () => {
    const s = arena('새벽공');
    const u = soldier(s, 30, 620, 'ranged');
    const e = enemy(s, 35);
    s.command = 90;
    u.attackReadyTick = 0;
    useThird(s);
    expect([lost(e), s.command, u.nextShotBonus]).toEqual([72, 100, 0]);
    run(s, 60);
    expect(lost(e)).toBe(72 + 48);
  });
  it('딱표: 일반 적 셋 2초 정지, 보스 무력화 25, 방어력 25 감소', () => {
    const s = arena('딱표');
    const es = [31, 33, 35, 37].map((x) => enemy(s, x, 'scout', false));
    spawnBoss(s);
    const boss = s.enemies.at(-1)!;
    boss.x = 38;
    const t = s.tick;
    useThird(s);
    expect(es.map((e) => e.stunUntil)).toEqual([t + 120, t + 120, t + 120, 0]);
    expect([s.boss!.gauge, boss.stunUntil, boss.defDown]).toEqual([25, 0, 25]);
    const x = es[1]!.x;
    run(s, 119);
    expect(es[1]!.x).toBe(x);
    run(s, 5);
    expect(es[1]!.x).toBeLessThan(x);
  });
  it('여울틀: 40%를 500까지 대신 받고 세 번째면 방어력 +40', () => {
    for (const third of [false, true]) {
      const s = arena('여울틀');
      const u = soldier(s, 33);
      u.hp = u.maxHp = 5000;
      (third ? useThird : use)(s);
      s.heroes[2].shield.amount = u.shield.amount = 0;
      hitAlly(s, { t: 'soldier', id: u.id }, 100, 'scout');
      step(s);
      expect(lost(u)).toBe(60);
      expect(1800 - s.heroes[2].hp).toBe(third ? 20 : 25); // 40 ÷ 2.0, 40 ÷ 1.6
      hitAlly(s, { t: 'soldier', id: u.id }, 2000, 'scout');
      step(s);
      expect(lost(u)).toBe(60 + 2000 - 460);
    }
  });
  it('여울틀: 대신 받은 피해는 보호막부터 줄고 패인 집계에 남는다', () => {
    const s = arena('여울틀');
    const u = soldier(s, 31);
    useThird(s);
    u.shield.amount = 0;
    hitAlly(s, { t: 'soldier', id: u.id }, 200, 'gun');
    step(s);
    // 몫 80 을 방어력 100 으로 줄여 40. 덧대기 180 에서 먼저 빠진다.
    expect([shieldOf(s, s.heroes[2]), s.heroes[2].hp, lost(u)]).toEqual([140, 1800, 120]);
    s.heroes[2].shield.amount = 0;
    hitAlly(s, { t: 'soldier', id: u.id }, 200, 'gun');
    step(s);
    expect([s.heroes[2].hp, s.stats.taken.gun]).toEqual([1760, 120 + 120 + 40]);
  });
  it('여울틀: 더 버틸 수 없으면 대신 받지 않는다', () => {
    const s = arena('여울틀');
    const u = soldier(s, 31);
    use(s);
    s.heroes[2].hp = 1;
    hitAlly(s, { t: 'soldier', id: u.id }, 300, 'scout');
    step(s);
    expect([lost(u), s.heroes[2].hp]).toEqual([300, 1]);
  });
  it('모서리잠: 가장 먼 적이 여럿이면 먼저 나온 적', () => {
    const s = arena('모서리잠');
    const [a, b] = [enemy(s, 38), enemy(s, 38)];
    use(s);
    expect([lost(a) > 0, lost(b)]).toEqual([true, 0]);
  });
  it('보호막: 작은 것으로 큰 것의 시간을 늘리지 못한다', () => {
    const s = arena('먹솔');
    const u = soldier(s, 30);
    grantShield(s, u, 300, 60);
    grantShield(s, u, 180, 600);
    run(s, 61);
    expect(shieldOf(s, u)).toBe(0);
    grantShield(s, u, 100, 600);
    grantShield(s, u, 180, 60);
    expect(shieldOf(s, u)).toBe(180);
  });
  it('바람귀: 가까운 적을 넘어 2m 뒤로, 바람개비가 적을 부른다', () => {
    const s = arena('바람귀');
    const e = enemy(s, 34);
    const walker = enemy(s, 26, 'scout', false);
    useThird(s);
    expect([lost(e), s.heroX]).toEqual([110, 36]);
    run(s, 60);
    expect(walker.x).toBeGreaterThan(27.9); // 왼쪽으로 가지 않고 30m 로 끌려온다.
    run(s, 180);
    expect(s.decoys).toEqual([]);
  });
  it('잿눈금: 큰 무리에 4초간 초당 35%, 세 번째면 먹표', () => {
    const s = arena('잿눈금');
    const lone = enemy(s, 31);
    const pack = [37, 38, 39].map((x) => enemy(s, x));
    useThird(s);
    expect(pack.every((e) => isInked(s, e)) && !isInked(s, lone)).toBe(true);
    run(s, 300);
    expect([lone, ...pack].map(lost)).toEqual([0, 160, 160, 160]); // 115×0.35=40 씩 네 번
  });
  it('조각숨: 선두의 보호막을 300까지 떼어 두르고 150% 피해', () => {
    const s = arena('조각숨');
    const [a, b] = [enemy(s, 28), enemy(s, 31)];
    a.shield.amount = 350;
    useThird(s);
    expect([a.shield.amount, lost(a), lost(b)]).toEqual([0, 138, 0]); // 188 중 50 은 남은 보호막이 받는다.
    expect(shieldOf(s, s.heroes[2])).toBe(300);
  });
  it('날접쇠(영입): 앞의 둘이 1초 늦게 공격하고 먹표 3초', () => {
    const s = arena('날접쇠');
    const es = [31, 32, 33].map((x) => enemy(s, x));
    const t = s.tick;
    useThird(s);
    expect(es.map((e) => e.inkUntil)).toEqual([t + 180, t + 180, 0]);
  });
  it('날접쇠(영입): 걸어오는 적도 닿은 뒤 1초 늦게 때린다', () => {
    const firstHit = (use: boolean) => {
      const s = arena('날접쇠');
      enemy(s, 38, 'scout', false);
      step(s, { swap: 2, skill: use });
      for (let i = 0; i < 900; i++) {
        step(s);
        if (s.events.some((v) => v.type === 'attack' && v.by === 'enemy')) return s.tick;
      }
      throw new Error('공격하지 않음');
    };
    expect(firstHit(true) - firstHit(false)).toBe(60);
  });
  it('씨앗금고(영입): 병사 둘 보호막 220, 끝날 때 적을 2m 민다', () => {
    const s = arena('씨앗금고');
    const us = [50, 51, 45].map((x) => soldier(s, x));
    const e = enemy(s, 52);
    useThird(s);
    expect(us.map((u) => shieldOf(s, u))).toEqual([220, 220, 0]);
    run(s, 239);
    expect(e.x).toBe(52);
    run(s, 2);
    expect(e.x).toBeGreaterThanOrEqual(54);
  });
  it('백지감독(영입): 10m 에 활자 셋 75%, 마지막 자리 40% 감속', () => {
    const s = arena('백지감독');
    const es = [31, 35, 39, 41].map((x) => enemy(s, x));
    useThird(s);
    run(s, 40);
    expect(es.map(lost)).toEqual([86, 86, 86, 0]);
    expect(s.slowZones).toMatchObject([{ amount: 0.4 }]);
    const w = enemy(s, 39, 'scout', false);
    run(s, 60);
    expect(39 - w.x).toBeCloseTo(1.2, 1);
  });
  it('필요한 대상이 없으면 대기시간과 연계를 쓰지 않는다', () => {
    for (const name of ['모서리잠', '딱표', '바람귀', '잿눈금', '조각숨', '날접쇠', '새벽공', '씨앗금고']) {
      const s = arena(name);
      s.chain = { slots: [0], startX: 30, lastTick: 0 };
      use(s);
      expect([name, s.heroes[2].skillReadyTick, s.chain?.slots.length]).toEqual([name, 0, 1]);
      expect(s.events).toContainEqual({ type: 'reject', action: 'skill', reason: 'noTarget' });
    }
  });
});

describe('보스의 전투 패턴', () => {
  /** 보스를 85m 에 세우고 첫 예고까지 돌린다. */
  function boss(stage: string) {
    const s = createBattle(buildBattle(stage, STARTERS as unknown as Party));
    s.nextWave = 99;
    s.heroX = 40;
    spawnBoss(s);
    s.enemies[0]!.recoverUntil = 1e9; // 걷지 않게 한다.
    let warn = 0;
    while (s.boss!.slamLandTick === null) {
      warn = s.tick;
      step(s);
    }
    return { s, warn };
  }
  it('날접쇠: 9초마다 대원 자리 6m, 2초 뒤 220 피해와 연계 삭제', () => {
    const { s, warn } = boss('1-3');
    expect([warn, s.enemies[0]!.maxHp, s.boss!.aimX]).toEqual([540, 5200, [40]]);
    s.heroX = 43; // 경계는 맞는다
    s.chain = { slots: [0], startX: 40, lastTick: s.tick + 119 };
    run(s, 120);
    expect([1000 - s.heroes[0].hp, s.chain]).toEqual([Math.round(220 / 1.2), null]);
    const b = boss('1-3').s;
    b.heroX = 43.1;
    run(b, 120);
    expect(b.heroes[0].hp).toBe(1000);
  });
  it('씨앗금고: 12초마다 낱알 셋, 밟으면 지휘력 4, 5초 뒤 체력 250 방벽', () => {
    const { s, warn } = boss('2-3');
    expect([warn, s.enemies[0]!.maxHp]).toEqual([720, 6400]);
    run(s, 120);
    expect(s.seeds.map((v) => v.x)).toEqual([82, 79, 76]);
    s.heroX = 78;
    s.command = 10;
    const before = s.tick;
    step(s, { move: 1 });
    run(s, 10);
    while (s.heroX < 79) step(s, { move: 1 });
    expect(s.seeds).toHaveLength(2);
    expect(s.command).toBe(10 + 4 + Math.floor(s.tick / 12) - Math.floor(before / 12));
    s.heroX = 40;
    run(s, 300);
    expect(s.enemies.filter((e) => e.kind === 'wall').map((e) => [e.x, e.hp])).toEqual([[82, 250], [76, 250]]);
  });
  it('백지감독: 15초마다 마지막 기술 자리와 5m 앞, 가운데 틈은 안전', () => {
    const place = (x: number) => {
      const { s, warn } = boss('3-3');
      expect([warn, s.enemies[0]!.maxHp]).toEqual([900, 7600]);
      s.boss!.aimX = [];
      s.boss!.slamLandTick = null;
      s.boss!.slamNextTick = s.tick + 1;
      step(s, { skill: true });
      step(s);
      expect(s.boss!.aimX).toEqual([40, 45]);
      s.heroX = x;
      run(s, 120);
      return 1000 - s.heroes[0].hp;
    };
    expect([38, 40, 42.5, 45, 47.2].map(place)).toEqual([0, 250, 0, 250, 0]); // 중심에서 꼭 2m 인 38m 는 안전
  });
  it('큰 기술 예고 중 먹표와 맞쪽 인쇄 두 번이면 전용 보스도 끊긴다', () => {
    for (const stage of ['1-3', '2-3', '3-3']) {
      const { s } = boss(stage);
      s.boss!.gauge = 50;
      s.enemies[0]!.inkUntil = 1e9;
      s.heroX = 84;
      step(s, { swap: 2, skill: true });
      expect([s.boss!.slamLandTick, s.boss!.stunnedUntil! > s.tick]).toEqual([null, true]);
    }
  });
});

describe('스테이지 고유 규칙', () => {
  it('공중 정찰병은 방패병을 지나 사수를 노리고 방패병은 맞히지 못한다', () => {
    const s = arena('달각손', '1-2');
    s.heroX = 80;
    s.bossSpawned = true;
    const shield = soldier(s, 22);
    shield.attackReadyTick = 0;
    const archer = soldier(s, 10, 620, 'ranged');
    const f = enemy(s, 24, 'flyer', false);
    run(s, 60);
    expect([shield.hp, lost(f)]).toEqual([620, 0]);
    expect(f.x).toBeLessThan(shield.x);
    run(s, 300);
    expect(archer.hp).toBeLessThan(620);
  });
  it('뒤에서 나온 적은 전선을 쫓다가 앞에 아군이 없으면 돌아선다', () => {
    const s = arena('달각손', '3-1');
    const e = enemy(s, 20, 'scout', false);
    e.dir = 1;
    run(s, 60);
    expect(e.x).toBeCloseTo(22, 1);
    s.heroX = 10;
    run(s, 30);
    expect(e.x).toBeLessThan(22);
  });
  it('장마다 일반 적 체력 15%, 공격력 10%씩 오르고 훈련은 공격력 2%씩 오른다', () => {
    const d = buildBattle('3-1', STARTERS as unknown as Party, { 방어: 0, 근접: 5, 기동: 0, 원거리: 0, 제어: 1, 지원: 0 });
    expect([d.enemies.scout.hp, d.enemies.scout.atk, d.boss.hp]).toEqual([338, 36, 4800]);
    expect(d.heroes.map((h) => h.atk)).toEqual([90 * 1.02, 110, 125 * 1.1]);
  });
});
