import raw from '../../data/first-battle.json';
import type { Effect, Form } from './crafts';
import type { Extra, Job, JobRole } from './jobs';

export type SoldierKind = 'shield' | 'ranged' | 'siege';
export type MinionKind = 'scout' | 'block' | 'gun' | 'rush' | 'flyer';
export type BossKind = 'warden' | 'nalgeop' | 'seedvault' | 'blankmaster';

export interface InkLaneSkill {
  kind: 'inkLane';
  name: string;
  cooldownTicks: number;
  lengthM: number;
  lifeTicks: number;
  inkMarkTicks: number;
  uniqueTargets: number;
  finisher: { markedSlow: number; durationTicks: number };
}
export interface DashSkill {
  kind: 'dash';
  name: string;
  cooldownTicks: number;
  distanceM: number;
  damageScale: number;
  finisher: { allyMinionSpeedBonus: number; durationTicks: number };
}
export interface PressSkill {
  kind: 'press';
  name: string;
  cooldownTicks: number;
  radiusM: number;
  damageScale: number;
  finisher: { baseExtraScale: number; inkMarkedExtraScale: number };
}
interface SkillBase {
  name: string;
  cooldownTicks: number;
}
export type CampaignSkill = SkillBase &
  (
    | { kind: 'tent'; lengthM: number; lifeTicks: number; capacity: number; finisher: { healShare: number } }
    | { kind: 'stitch'; targets: number; heal: number; finisher: { benchHealFraction: number } }
    | { kind: 'snipe'; rangeM: number; damageScale: number; finisher: { delayTicks: number; radiusM: number; damageScale: number } }
    | { kind: 'wick'; nextShotBonus: number; finisher: { command: number } }
    | { kind: 'halt'; rangeM: number; targets: number; stunTicks: number; bossStagger: number; finisher: { defDown: number; durationTicks: number } }
    | { kind: 'guard'; radiusM: number; lifeTicks: number; share: number; capacity: number; finisher: { defBonus: number } }
    | { kind: 'leap'; rangeM: number; damageScale: number; landBehindM: number; finisher: { lureTicks: number; lureRadiusM: number } }
    | { kind: 'ash'; rangeM: number; radiusM: number; lifeTicks: number; hitEveryTicks: number; damageScale: number; finisher: { inkMarkTicks: number } }
    | { kind: 'pry'; rangeM: number; damageScale: number; stripShield: number; finisher: { shieldTicks: number } }
    | { kind: 'delay'; rangeM: number; targets: number; delayTicks: number; finisher: { inkMarkTicks: number } }
    | { kind: 'husk'; targets: number; shield: number; durationTicks: number; finisher: { radiusM: number; pushM: number } }
    | { kind: 'types'; lengthM: number; count: number; gapTicks: number; damageScale: number; finisher: { slow: number; durationTicks: number } }
    /** 후보 명단의 직업 기술. 수치는 jobs.ts 에, 마무리는 역할마다 하나씩 있다. */
    | { kind: 'job'; job: Job; extra: Extra }
    /** 새로 만든 100명의 기술: 형태 하나와 효과 하나의 짝. crafts.ts */
    | { kind: 'craft'; form: Form; effect: Effect; /** 직업을 바꿔 쓴 합류 대원만: 원래 역할과 작업반 부가 효과 */ role?: JobRole; extra?: Extra }
  );
export type SkillDef = InkLaneSkill | DashSkill | PressSkill | CampaignSkill;
export type SkillKind = SkillDef['kind'];

export interface HeroDef {
  id: string;
  name: string;
  role: string;
  hp: number;
  atk: number;
  def: number;
  attackRangeM: number;
  basicAttackTicks: number;
  speedMps: number;
  skill: SkillDef;
}
export interface SoldierDef {
  id: SoldierKind;
  name: string;
  key: string;
  cost: number;
  cooldownTicks: number;
  hp: number;
  atk: number;
  attackTicks: number;
  speedMps: number;
  attackRangeM: number;
}
export interface MinionDef {
  id: MinionKind;
  name: string;
  hp: number;
  def: number;
  speedMps: number;
  atk: number;
  attackTicks: number;
  attackRangeM: number;
  /** 나올 때부터 두르고 있는 보호막 */
  shield: number;
}
export type SpawnRule =
  | { kind: 'fixed'; x: number }
  | { kind: 'front'; offset: number; max: number }
  /** 전선 뒤에서 나와 아군을 쫓아온다 */
  | { kind: 'rear'; offset: number; min: number };
export interface WaveDef {
  atTick: number;
  spawn: SpawnRule;
  units: { kind: MinionKind; count: number }[];
}
/** 적으로 싸울 때의 큰 기술. 영입 뒤 쓰는 기술은 heroes.ts 에 따로 있다. */
export type BossPattern = { intervalTicks: number; warningTicks: number } & (
  | { type: 'slam'; damage: number; radiusM: number }
  | { type: 'calendar'; damage: number; widthM: number }
  | { type: 'seeds'; count: number; gapM: number; sproutTicks: number; wallHp: number; commandGain: number }
  | { type: 'plates'; damage: number; offsetM: number; radiusM: number }
);
export interface BossDef {
  kind: BossKind;
  name: string;
  spawnX: number;
  spawnAtTick: number;
  spawnWhenAllyCrossesM: number;
  hp: number;
  def: number;
  speedMps: number;
  atk: number;
  attackTicks: number;
  attackRangeM: number;
  pattern: BossPattern;
  stagger: {
    threshold: number;
    pressHitWhenMarkedDuringWindUp: number;
    stunnedTicks: number;
    damageTakenMult: number;
  };
}
export interface BattleData {
  stageId: string;
  stage: string;
  ticksPerSecond: number;
  maxTicks: number;
  meters: number;
  base: { x: number; hp: number; spawnX: number; heroStartX: number };
  cutter: { x: number; hp: number };
  beacon: { x: number; gain: number };
  center: { x: number; radiusM: number; holdTicks: number; newSpawnX: number };
  command: { initial: number; cap: number; ticksPerPoint: number; soldierCap: number };
  heroes: [HeroDef, HeroDef, HeroDef];
  relay: {
    maxGapTicks: number;
    swapCooldownTicks: number;
    respawnTicks: number;
    respawnFraction: number;
    foldMinDistanceM: number;
    foldMaxEnemies: number;
    shield: { radiusM: number; amount: number; durationTicks: number };
  };
  soldiers: Record<SoldierKind, SoldierDef>;
  enemies: Record<MinionKind, MinionDef>;
  waves: WaveDef[];
  boss: BossDef;
}

const SOLDIER_KINDS: readonly SoldierKind[] = ['shield', 'ranged', 'siege'];
/** 첫 전투 JSON 에 있어야 하는 적. 공중 정찰병은 stages.ts 에서 더한다. */
const FIRST_KINDS = ['scout', 'block', 'gun', 'rush'] as const;

/** 경로를 기억하면서 JSON 값을 꺼내는 읽기 도구. 잘못된 값은 위치와 함께 거부한다. */
class Reader {
  constructor(
    private readonly value: unknown,
    private readonly path: string,
  ) {}

  private fail(expected: string): never {
    throw new Error(`전투 데이터 오류: ${this.path} 값은 ${expected}이어야 합니다 (현재 ${JSON.stringify(this.value)}).`);
  }
  at(key: string): Reader {
    if (typeof this.value !== 'object' || this.value === null) this.fail('객체');
    return new Reader((this.value as Record<string, unknown>)[key], `${this.path}.${key}`);
  }
  list(): Reader[] {
    if (!Array.isArray(this.value)) this.fail('배열');
    return this.value.map((v, i) => new Reader(v, `${this.path}[${i}]`));
  }
  entries(): [string, Reader][] {
    if (typeof this.value !== 'object' || this.value === null) this.fail('객체');
    return Object.keys(this.value).map((k) => [k, this.at(k)]);
  }
  num(min = 0): number {
    if (typeof this.value !== 'number' || !Number.isFinite(this.value) || this.value < min) this.fail(`${min} 이상의 수`);
    return this.value;
  }
  pos(): number {
    const n = this.num();
    if (n === 0) this.fail('양수');
    return n;
  }
  ticks(): number {
    const n = this.pos();
    if (!Number.isInteger(n)) this.fail('양의 정수 틱');
    return n;
  }
  str(): string {
    if (typeof this.value !== 'string' || this.value === '') this.fail('빈칸이 아닌 문자열');
    return this.value;
  }
  oneOf<T extends string>(allowed: readonly T[]): T {
    const s = this.str();
    if (!(allowed as readonly string[]).includes(s)) this.fail(allowed.join('/'));
    return s as T;
  }
  spawnRule(): SpawnRule {
    if (typeof this.value === 'number') return { kind: 'fixed', x: this.pos() };
    const m = /^min\((\d+),frontX\+(\d+)\)$/.exec(this.str());
    if (!m) this.fail('숫자 또는 min(최대,frontX+간격) 식');
    return { kind: 'front', max: Number(m[1]), offset: Number(m[2]) };
  }
}

function readSkill(r: Reader): SkillDef {
  const common = { name: r.at('name').str(), cooldownTicks: r.at('cooldownTicks').ticks() };
  const f = r.at('finisher');
  const kind = r.at('kind').oneOf(['inkLane', 'dash', 'press'] as const);
  switch (kind) {
    case 'inkLane':
      return {
        ...common,
        kind,
        lengthM: r.at('lengthM').pos(),
        lifeTicks: r.at('lifeTicks').ticks(),
        inkMarkTicks: r.at('inkMarkTicks').ticks(),
        uniqueTargets: r.at('uniqueTargets').ticks(),
        finisher: { markedSlow: f.at('markedSlow').pos(), durationTicks: f.at('durationTicks').ticks() },
      };
    case 'dash':
      return {
        ...common,
        kind,
        distanceM: r.at('distanceM').pos(),
        damageScale: r.at('damageScale').pos(),
        finisher: {
          allyMinionSpeedBonus: f.at('allyMinionSpeedBonus').pos(),
          durationTicks: f.at('durationTicks').ticks(),
        },
      };
    case 'press':
      return {
        ...common,
        kind,
        radiusM: r.at('radiusM').pos(),
        damageScale: r.at('damageScale').pos(),
        finisher: {
          baseExtraScale: f.at('baseExtraScale').pos(),
          inkMarkedExtraScale: f.at('inkMarkedExtraScale').pos(),
        },
      };
  }
}

function keyed<K extends string, T extends { id: string }>(items: T[], kinds: readonly K[], label: string): Record<K, T> {
  const out = {} as Record<K, T>;
  for (const item of items) {
    if (out[item.id as K]) throw new Error(`전투 데이터 오류: ${label} ID가 중복됩니다 (${item.id}).`);
    out[item.id as unknown as K] = item;
  }
  for (const k of kinds) if (!out[k]) throw new Error(`전투 데이터 오류: ${label} ${k} 항목이 없습니다.`);
  return out;
}

/** 공중 정찰병은 정찰병과 수치가 같고 날아다니는 점만 다르다. */
function withFlyer(e: Record<(typeof FIRST_KINDS)[number], MinionDef>): Record<MinionKind, MinionDef> {
  return { ...e, flyer: { ...e.scout, id: 'flyer', name: '공중 정찰병' } };
}

export function parseBattleData(input: unknown): BattleData {
  const r = new Reader(input, 'battle');
  const tps = r.at('ticksPerSecond').ticks();
  const fighter = (u: Reader) => ({
    name: u.at('name').str(),
    hp: u.at('hp').pos(),
    atk: u.at('atk').pos(),
    attackRangeM: u.at('attackRangeM').pos(),
    speedMps: u.at('speedMps').pos(),
  });

  const heroes = r.at('heroes').list().map((h): HeroDef => ({
    ...fighter(h),
    id: h.at('id').str(),
    role: h.at('role').str(),
    def: h.at('def').num(),
    basicAttackTicks: h.at('basicAttackTicks').ticks(),
    skill: readSkill(h.at('skill')),
  }));
  if (heroes.length !== 3 || new Set(heroes.map((h) => h.id)).size !== 3)
    throw new Error('전투 데이터 오류: 서로 다른 대원 ID 셋이 필요합니다.');

  const waves = r.at('waves').list().map((w): WaveDef => ({
    atTick: Math.round(w.at('atSeconds').pos() * tps),
    spawn: w.at('spawnX').spawnRule(),
    units: w.at('units').entries().map(([kind, count]) => {
      if (!(FIRST_KINDS as readonly string[]).includes(kind)) throw new Error(`전투 데이터 오류: 없는 적입니다 (${kind}).`);
      return { kind: kind as MinionKind, count: count.ticks() };
    }),
  }));
  for (let i = 1; i < waves.length; i++)
    if (waves[i]!.atTick <= waves[i - 1]!.atTick) throw new Error('전투 데이터 오류: waves 는 시간순이어야 합니다.');

  const checkpoints = r.at('checkpoints').list();
  if (checkpoints.length !== 2) throw new Error('전투 데이터 오류: 봉화와 중앙 거점이 필요합니다.');
  const [beacon, center] = checkpoints as [Reader, Reader];
  const relay = r.at('relay');
  const boss = r.at('boss');
  const slam = boss.at('slam');
  const stagger = boss.at('stagger');
  const command = r.at('command');
  const perPoint = tps / command.at('gainPerSecond').pos();
  if (!Number.isInteger(perPoint)) throw new Error('전투 데이터 오류: 지휘력 회복 간격이 정수 틱이 아닙니다.');

  return {
    stageId: r.at('stageId').str(),
    stage: r.at('stage').str(),
    ticksPerSecond: tps,
    maxTicks: r.at('maxSeconds').ticks() * tps,
    meters: r.at('meters').pos(),
    base: {
      x: r.at('base').at('x').num(),
      hp: r.at('base').at('hp').pos(),
      spawnX: r.at('base').at('spawnX').pos(),
      heroStartX: r.at('base').at('heroStartX').pos(),
    },
    cutter: { x: r.at('cutter').at('x').pos(), hp: r.at('cutter').at('hp').pos() },
    beacon: { x: beacon.at('x').pos(), gain: beacon.at('gain').pos() },
    center: {
      x: center.at('x').pos(),
      radiusM: center.at('radiusM').pos(),
      holdTicks: center.at('holdTicks').ticks(),
      newSpawnX: center.at('newSpawnX').pos(),
    },
    command: {
      initial: command.at('initial').num(),
      cap: command.at('cap').pos(),
      ticksPerPoint: perPoint,
      soldierCap: command.at('allyMinionCap').ticks(),
    },
    heroes: heroes as [HeroDef, HeroDef, HeroDef],
    relay: {
      maxGapTicks: relay.at('maxGapTicksInclusive').ticks(),
      swapCooldownTicks: relay.at('swapCooldownTicks').ticks(),
      respawnTicks: relay.at('respawnTicks').ticks(),
      respawnFraction: relay.at('respawnFraction').pos(),
      foldMinDistanceM: relay.at('foldMinDistanceM').pos(),
      foldMaxEnemies: relay.at('foldMaxEnemies').ticks(),
      shield: {
        radiusM: relay.at('shieldIfUnder4M').at('radiusM').pos(),
        amount: relay.at('shieldIfUnder4M').at('amount').pos(),
        durationTicks: relay.at('shieldIfUnder4M').at('durationTicks').ticks(),
      },
    },
    soldiers: keyed(
      r.at('soldiers').list().map((s): SoldierDef => ({
        ...fighter(s),
        id: s.at('id').oneOf(SOLDIER_KINDS),
        key: s.at('key').str(),
        cost: s.at('cost').pos(),
        cooldownTicks: s.at('cooldownTicks').ticks(),
        attackTicks: s.at('attackTicks').ticks(),
      })),
      SOLDIER_KINDS,
      '병사',
    ),
    enemies: withFlyer(keyed(
      r.at('enemies').list().map((e): MinionDef => ({
        ...fighter(e),
        id: e.at('id').oneOf(FIRST_KINDS),
        def: e.at('def').num(),
        attackTicks: e.at('attackTicks').ticks(),
        shield: 0,
      })),
      FIRST_KINDS,
      '적',
    )),
    waves,
    boss: {
      ...fighter(boss),
      kind: 'warden',
      def: boss.at('def').num(),
      spawnX: boss.at('spawnX').pos(),
      spawnAtTick: boss.at('spawnWhenAny').at('elapsedSeconds').pos() * tps,
      spawnWhenAllyCrossesM: boss.at('spawnWhenAny').at('allyCrossesM').pos(),
      attackTicks: boss.at('attackTicks').ticks(),
      pattern: {
        type: 'slam',
        intervalTicks: slam.at('intervalTicks').ticks(),
        warningTicks: slam.at('warningTicks').ticks(),
        damage: slam.at('damage').pos(),
        radiusM: slam.at('radiusM').pos(),
      },
      stagger: {
        threshold: stagger.at('threshold').pos(),
        pressHitWhenMarkedDuringWindUp: stagger.at('pressHitWhenMarkedDuringWindUp').pos(),
        stunnedTicks: stagger.at('stunnedTicks').ticks(),
        damageTakenMult: stagger.at('damageTakenMult').pos(),
      },
    },
  };
}

export const FIRST_BATTLE: BattleData = parseBattleData(raw);

/**
 * 기획 JSON에 수치가 없거나 문장으로만 적힌 값. 구현용 가정이며 README에 근거를 적어 둔다.
 */
export const ASSUMED = {
  /** 공성병의 구조물 피해 배율 (note: 구조물 피해 2.5배) */
  siegeStructureScale: 2.5,
  /** 방패병 한 명이 멈춰 세우는 일반 적 수 (note: 일반 적 2명까지 정지) */
  shieldHoldCount: 2,
  /** 돌격병이 부딪힌 뒤 멈추는 시간 (notes: 120틱) */
  rushRecoverTicks: 120,
  /** 포격 예고 시간과 착탄 판정 반경. 설계서에는 예고가 있다고만 적혀 있다. */
  shellWarningTicks: 60,
  shellRadiusM: 1.5,
  /** 한꺼번에 나온 적 사이의 간격 */
  spawnGapM: 1,
} as const;
