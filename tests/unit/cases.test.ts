import { describe, expect, it } from 'vitest';
import raw from '../../data/test-cases.json';
import { stepBattle } from '../../src/core/battle';
import { spawnEnemy } from '../../src/core/director';
import { BattleSession } from '../../src/core/session';
import { type BattleState, type Commands, createBattle, IDLE, type Slot } from '../../src/core/state';
import { FIRST_BATTLE } from '../../src/data/battleData';

/** data/test-cases.json 의 given 값을 실제 전투 함수에 넣는다. */
function given<T>(id: number): T {
  const c = raw.find((v) => v.id === id);
  if (!c) throw new Error(`시험 ${id} 없음`);
  return c.given as T;
}
const expected = (id: number) => raw.find((v) => v.id === id)!.expect;
const battle = () => createBattle(FIRST_BATTLE);
const step = (s: BattleState, c: Partial<Commands> = {}) => stepBattle(s, { ...IDLE, ...c });
const until = (s: BattleState, tick: number) => {
  while (s.tick < tick) step(s);
};
/** 움직이지도 공격하지도 않는 적을 세운다. 체력은 충분히 크게 둔다. */
function dummy(s: BattleState, x: number, def?: number) {
  const e = spawnEnemy(s, 'scout', x);
  e.hp = e.maxHp = 100_000;
  e.recoverUntil = Number.MAX_SAFE_INTEGER;
  if (def !== undefined) e.def = def;
  return e;
}
const heavyHits = (s: BattleState, id: number) =>
  s.events.flatMap((e) => (e.type === 'damage' && e.target === 'enemy' && e.id === id ? [e.amount] : []));

describe('data/test-cases.json', () => {
  for (const id of [1, 2]) {
    it(`${id} 연계 시간 경계`, () => {
      const g = given<{ lastTick: number; nextTick: number }>(id);
      const s = battle();
      until(s, g.lastTick);
      step(s, { skill: true });
      expect(s.chain?.lastTick).toBe(g.lastTick);
      until(s, g.nextTick);
      step(s, { swap: 1, skill: true });
      expect(s.chain?.slots).toEqual(id === 1 ? [0, 1] : [1]);
    });
  }

  for (const id of [3, 4]) {
    it(`${id} 교대 대기 경계`, () => {
      const { elapsedTicks } = given<{ elapsedTicks: number }>(id);
      const s = battle();
      step(s, { swap: 1 });
      until(s, elapsedTicks);
      step(s, { swap: 2, skill: true });
      const used = s.events.filter((e) => e.type === 'skill');
      if (id === 3) {
        expect(s.active).toBe(1);
        expect(used).toEqual([]);
        expect(s.heroes.map((h) => h.skillReadyTick)).toEqual([0, 0, 0]);
      } else {
        expect(s.active).toBe(2);
        expect(used).toMatchObject([{ slot: 2, step: 1 }]);
      }
    });
  }

  /** 첫 기술을 startX, 세 번째 기술을 endX 에서 쓴다. 마지막은 달각손. */
  function relayAt(s: BattleState, startX: number, endX: number) {
    s.heroX = startX;
    step(s, { skill: true });
    until(s, 36);
    step(s, { swap: 1, skill: true });
    until(s, 72);
    s.heroX = endX;
    step(s, { swap: 2, skill: true });
  }

  it('5 덧대기', () => {
    const g = given<{ startX: number; endX: number }>(5);
    const s = battle();
    const e = dummy(s, 32);
    for (const x of [g.endX - 3.9, g.endX + 4.1])
      s.soldiers.push({ id: s.nextId++, kind: 'shield', x, hp: 620, maxHp: 620, shield: { amount: 0, until: 0 }, attackReadyTick: 1e9, nextShotBonus: 0, huskBurst: null });
    s.summonReadyTick.shield = 0;
    // 병사가 시험 중 걸어가지 않도록 위치를 마지막에 다시 맞춘다.
    s.heroX = g.startX;
    step(s, { skill: true });
    until(s, 36);
    step(s, { swap: 1, skill: true });
    until(s, 72);
    s.heroX = g.endX;
    s.soldiers[0]!.x = g.endX - 3.9;
    s.soldiers[1]!.x = g.endX + 4.1;
    step(s, { swap: 2, skill: true });
    expect(s.heroes[2].shield.amount).toBe(180);
    expect(s.soldiers.map((u) => u.shield.amount)).toEqual([180, 0]);
    expect(s.events.some((v) => v.type === 'fold')).toBe(false);
    expect(e.x).toBe(32);
  });

  it('6 길 접기', () => {
    const g = given<{ startX: number; endX: number; enemyX: number[] }>(6);
    const s = battle();
    const es = g.enemyX.map((x) => dummy(s, x));
    relayAt(s, g.startX, g.endX);
    expect(es.map((e) => e.x)).toEqual([29, 34, 34, 34, 35]);
    expect(s.heroes[2].shield.amount).toBe(0);
  });

  it('7 역방향 접기', () => {
    const g = given<{ startX: number; endX: number; enemyX: number[] }>(7);
    const s = battle();
    const es = g.enemyX.map((x) => dummy(s, x));
    relayAt(s, g.startX, g.endX);
    expect(es.map((e) => e.x)).toEqual([30, 30, 30, 30, 30, 35, 36]);
  });

  for (const id of [8, 9]) {
    it(`${id} 달각손 연계 피해`, () => {
      const g = given<{ atk: number; def: number; ink: boolean }>(id);
      expect(FIRST_BATTLE.heroes[2].atk).toBe(g.atk);
      const s = battle();
      s.heroes[2].attackReadyTick = 1e9; // 평타를 빼고 기술 피해만 잰다.
      const e = dummy(s, 41, g.def);
      s.heroX = g.ink ? 40 : 20; // 먹선이 닿거나 닿지 않는 자리
      step(s, { skill: true });
      until(s, 36);
      step(s, { swap: 1, skill: true });
      until(s, 72);
      s.heroX = 40;
      step(s, { swap: 2, skill: true });
      expect(s.tick < e.inkUntil).toBe(g.ink);
      expect(heavyHits(s, e.id).reduce((a, b) => a + b, 0)).toBe(expected(id));
    });
  }

  it('10 기술 순서에 따라 덧대기 뒤 전진', () => {
    const g = given<{ order: Slot[]; x: number }>(10);
    const s = battle();
    s.heroX = g.x;
    g.order.forEach((slot, i) => {
      until(s, i * 36);
      step(s, { swap: slot, skill: true });
    });
    const types = s.events.map((e) => e.type);
    expect(types).toContain('patch');
    expect(types.indexOf('patch')).toBeLessThan(types.indexOf('skill'));
    expect(s.heroes[1].shield.amount).toBe(180);
    expect(s.heroX).toBe(35);
    expect(s.speedLanes).toMatchObject([{ from: 30, to: 35, bonus: 0.6 }]);
  });

  it('11 첫 소환', () => {
    const g = given<{ command: number; regenerateTicks: number }>(11);
    const s = battle();
    expect(s.command).toBe(g.command);
    step(s, { summon: ['shield', 'ranged'] });
    expect(s.command).toBe(0);
    until(s, g.regenerateTicks);
    expect(s.soldiers).toHaveLength(2);
    expect(s.command).toBe(9);
  });

  it('12 지휘력 부족', () => {
    const g = given<{ command: number }>(12);
    const s = battle();
    s.command = g.command;
    step(s, { summon: ['shield'] });
    expect([s.command, s.summonReadyTick.shield, s.soldiers.length]).toEqual([19, 0, 0]);
  });

  it('13 시간과 경고선이 겹쳐도 보스는 하나', () => {
    const g = given<{ elapsedSeconds: number; frontX: number }>(13);
    const s = battle();
    s.tick = g.elapsedSeconds * 60;
    s.nextWave = s.data.waves.length;
    s.heroX = g.frontX;
    for (let i = 0; i < 120; i++) step(s);
    expect(s.enemies.filter((e) => e.kind === 'warden')).toHaveLength(1);
  });

  it('14 동시 파괴는 패배', () => {
    const s = battle();
    s.bossSpawned = true;
    s.cutterLocked = false;
    s.cutterHp = 1;
    s.baseHp = 1;
    s.heroX = 99;
    const e = spawnEnemy(s, 'scout', 1);
    e.hp = e.maxHp = 1e6;
    step(s);
    expect([s.baseHp, s.cutterHp]).toEqual([0, 0]);
    expect([s.outcome, s.loseReason]).toEqual(['lost', 'baseDestroyed']);
  });

  it('15 포커스 상실 뒤 자동 이동 없음', () => {
    const session = new BattleSession(FIRST_BATTLE);
    session.input.keyDown('ArrowRight');
    session.advance(50);
    const x = session.state.heroX;
    expect(x).toBeGreaterThan(6);
    session.pause(); // blur
    session.advance(50);
    expect(session.paused).toBe(true);
    session.resume();
    session.input.keyDown('ArrowRight', true); // 계속 누르고 있어 생긴 반복 입력
    session.advance(50);
    expect(session.state.heroX).toBe(x);
    session.input.keyDown('ArrowRight');
    session.advance(50);
    expect(session.state.heroX).toBeGreaterThan(x);
  });

  it('16 재시작 초기화', () => {
    const old = new BattleSession(FIRST_BATTLE);
    old.state.baseHp = 1;
    old.state.heroes[0].hp = 3;
    old.input.keyDown('KeyQ');
    old.input.keyDown('Space');
    old.advance(50);
    const s = new BattleSession(FIRST_BATTLE).state;
    expect(s.heroes.map((h) => h.hp)).toEqual([1000, 1050, 1350]);
    expect([s.command, s.soldiers.length, s.heroX, s.tick, s.baseHp]).toEqual([50, 0, 6, 0, 6000]);
    expect([...s.heroes.map((h) => h.skillReadyTick), ...Object.values(s.summonReadyTick)]).toEqual([0, 0, 0, 0, 0, 0]);
  });

  it('17 보스 무력화', () => {
    const g = given<{ start: number }>(17);
    const s = battle();
    s.heroX = 85;
    step(s); // 75m 경고선으로 등장
    const boss = s.boss!;
    const e = s.enemies.find((v) => v.id === boss.enemyId)!;
    boss.gauge = g.start;
    boss.slamNextTick = s.tick;
    step(s);
    expect(boss.slamLandTick).not.toBeNull();
    s.heroX = e.x;
    step(s, { skill: true }); // 먹표
    until(s, s.tick + 1);
    const t = s.tick;
    step(s, { swap: 2, skill: true });
    expect(boss.slamLandTick).toBeNull();
    expect(boss.stunnedUntil).toBe(t + 240);
    until(s, t + 240);
    expect(boss.gauge).toBe(100);
    step(s);
    expect([boss.gauge, boss.stunnedUntil]).toEqual([0, null]);
    expect(s.events.some((v) => v.type === 'slam')).toBe(false);
  });

  it('18 동시 터치', () => {
    const { pointers } = given<{ pointers: [number, number] }>(18);
    const session = new BattleSession(FIRST_BATTLE);
    const log = [];
    session.input.pointerDown(pointers[0], 'right');
    log.push(...session.advance(50));
    session.input.pointerDown(pointers[1], 'skill');
    log.push(...session.advance(50), ...session.advance(50));
    const x = session.state.heroX;
    expect(x).toBeCloseTo(6 + (9 * 5) / 60);
    session.input.pointerEnd(pointers[0]);
    log.push(...session.advance(50));
    expect(session.state.heroX).toBe(x);
    expect(log.filter((e) => e.type === 'skill')).toHaveLength(1);
  });
});
