import { describe, expect, it } from 'vitest';
import raw from '../../data/first-battle.json';
import { stepBattle } from '../../src/core/battle';
import { computeDamage, grantShield } from '../../src/core/combat';
import { spawnBoss, spawnEnemy } from '../../src/core/director';
import { type BattleEvent, type BattleState, type Commands, createBattle, IDLE } from '../../src/core/state';
import { FIRST_BATTLE, parseBattleData } from '../../src/data/battleData';
import { InputRouter } from '../../src/input/InputRouter';
import { playBot } from './bot';

const battle = () => createBattle(FIRST_BATTLE);
const step = (s: BattleState, c: Partial<Commands> = {}) => stepBattle(s, { ...IDLE, ...c });
function run(policy: (s: BattleState) => Commands) {
  const s = battle();
  const log: (BattleEvent & { at: number })[] = [];
  while (s.outcome === 'running') {
    stepBattle(s, policy(s));
    log.push(...s.events.map((e) => ({ ...e, at: s.tick })));
  }
  return { s, log };
}

describe('한 판 완주', () => {
  it('명령만으로 파수꾼과 재단기를 쓰러뜨려 이긴다', () => {
    const { s, log } = run(playBot);
    const unlock = log.find((e) => e.type === 'unlock');
    console.log('승리 조작기', { 초: s.tick / 60, 결과: s.outcome, 기지: s.baseHp, 재단기: s.cutterHp, 통계: s.stats, 보스처치: unlock && unlock.at / 60 });
    expect(s.outcome).toBe('won');
    expect(log.filter((e) => e.type === 'bossSpawn')).toHaveLength(1);
    const early = log.filter((e) => e.type === 'damage' && e.target === 'cutter' && e.at < unlock!.at);
    expect(early).toEqual([]);
  });
  it('아무것도 하지 않으면 진다', () => {
    const { s } = run(() => IDLE);
    console.log('무입력', { 초: s.tick / 60, 이유: s.loseReason, 기지: s.baseHp, 통계: s.stats });
    expect(s.outcome).toBe('lost');
  });
  it('전열을 비우고 앞으로만 달리면 기지가 무너져 진다', () => {
    const { s } = run((b) => ({ ...IDLE, move: b.heroX < 70 ? 1 : 0 }));
    console.log('기지 방치', { 초: s.tick / 60, 이유: s.loseReason, 기지: s.baseHp });
    expect([s.outcome, s.loseReason]).toEqual(['lost', 'baseDestroyed']);
  });
  it('같은 입력이면 결과도 같다', () => {
    expect(run(playBot).s).toEqual(run(playBot).s);
  });
});

describe('전투 규칙', () => {
  it('보호막부터 깎고 방어력은 0 아래로 내려가지 않는다', () => {
    expect(computeDamage(100, 1, -50)).toBe(100);
    const s = battle();
    grantShield(s, s.heroes[0], 180, 180);
    s.pending.push({ ref: { t: 'hero', slot: 0 }, amount: 200, source: 'scout', heavy: false });
    step(s);
    expect([s.heroes[0].hp, s.heroes[0].shield.amount]).toEqual([980, 0]);
  });
  it('병사 12명이면 소환을 거부한다', () => {
    const s = battle();
    for (let i = 0; i < 12; i++) {
      s.command = 100;
      s.summonReadyTick.shield = 0;
      step(s, { summon: ['shield'] });
    }
    s.command = 100;
    s.summonReadyTick.shield = 0;
    step(s, { summon: ['shield'] });
    expect([s.soldiers.length, s.summonReadyTick.shield, s.command]).toEqual([12, 0, 100]);
  });
  it('방패병 하나는 적 둘만 막고 셋째는 지나간다', () => {
    const s = battle();
    s.heroX = 60;
    step(s, { summon: ['shield'] });
    s.soldiers[0]!.hp = 1e6;
    s.soldiers[0]!.attackReadyTick = 1e9;
    s.soldiers[0]!.x = 20;
    const es = [21, 21.2, 21.4].map((x) => spawnEnemy(s, 'scout', x));
    for (let i = 0; i < 240; i++) step(s);
    expect(es.filter((e) => e.heldBy !== null)).toHaveLength(2);
    expect(es[2]!.x).toBeLessThan(18);
  });
  it('봉화는 병사만 켜고 중앙 거점은 3초 뒤 생성 위치를 바꾼다', () => {
    const s = battle();
    s.heroX = 30;
    step(s);
    expect(s.beaconLit).toBe(false);
    s.command = 60;
    step(s, { summon: ['shield'] });
    s.soldiers[0]!.x = 25;
    step(s);
    expect([s.beaconLit, s.command]).toEqual([true, 55]);
    s.soldiers[0]!.x = 46;
    for (let i = 0; i < 179; i++) step(s);
    expect(s.centerCaptured).toBe(false);
    step(s);
    expect([s.centerCaptured, s.soldierSpawnX]).toEqual([true, 45]);
  });
  it('대원이 쓰러지면 연계를 비우고 다음 대원이 이어받으며 15초 뒤 절반으로 돌아온다', () => {
    const s = battle();
    step(s, { skill: true });
    s.heroes[0].hp = 0;
    step(s);
    const t = s.tick - 1;
    expect([s.active, s.chain]).toEqual([1, null]);
    s.heroes[1].hp = 0;
    step(s);
    s.heroes[2].hp = 0;
    step(s);
    expect(s.active).toBeNull();
    s.heroX = 40;
    while (s.tick <= t + 900) step(s);
    expect([s.active, s.heroes[0].hp, s.heroX]).toEqual([0, 500, 6]);
  });
  it('파수꾼은 등장 8초 뒤 예고하고 2초 뒤 강타한다', () => {
    const s = battle();
    s.nextWave = 99;
    spawnBoss(s);
    const at: Record<string, number> = {};
    while (s.tick < 1100) {
      const t = s.tick;
      step(s);
      for (const e of s.events) if (e.type === 'slamWarn' || e.type === 'slam') at[`${e.type}${Object.keys(at).length}`] = t;
    }
    expect(at).toEqual({ slamWarn0: 480, slam1: 600, slamWarn2: 960, slam3: 1080 });
  });
  it('길 접기는 보스를 옮기거나 무력화하지 않는다', () => {
    const s = battle();
    s.nextWave = 99;
    spawnBoss(s);
    const e = s.enemies[0]!;
    e.x = 32;
    e.recoverUntil = 1e9;
    s.heroX = 30;
    step(s, { skill: true });
    while (s.tick < 36) step(s);
    step(s, { swap: 1, skill: true });
    while (s.tick < 72) step(s);
    step(s, { swap: 2, skill: true });
    expect(s.events.some((v) => v.type === 'fold')).toBe(true);
    expect([e.x, s.boss!.gauge]).toEqual([32, 0]);
  });
});

describe('입력과 데이터', () => {
  it('양쪽 이동을 함께 누르면 멈추고 하나를 떼면 남은 쪽으로 간다', () => {
    const i = new InputRouter();
    i.keyDown('KeyA');
    i.pointerDown(7, 'right');
    expect(i.move).toBe(0);
    i.pointerEnd(7);
    expect(i.move).toBe(-1);
  });
  it('누르고 있는 기술 키는 한 번만 나간다', () => {
    const i = new InputRouter();
    i.keyDown('Space');
    expect(i.take().skill).toBe(true);
    i.keyDown('Space', true);
    expect(i.take().skill).toBe(false);
  });
  it('잘못된 데이터는 위치를 알려 주며 거부한다', () => {
    const broken = structuredClone(raw) as { heroes: { skill: { cooldownTicks: number } }[]; waves: { atSeconds: number }[] };
    broken.heroes[1]!.skill.cooldownTicks = -1;
    expect(() => parseBattleData(broken)).toThrow('battle.heroes[1].skill.cooldownTicks');
    const unsorted = structuredClone(raw);
    unsorted.waves[1]!.atSeconds = 5;
    expect(() => parseBattleData(unsorted)).toThrow('시간순');
  });
});
