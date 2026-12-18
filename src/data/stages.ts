import { type BattleData, type BossDef, type BossKind, type BossPattern, FIRST_BATTLE, type HeroDef, type MinionKind, type SpawnRule, type WaveDef } from './battleData';
import { heroInfo, type Role } from './heroes';

export type Training = Record<Role, number>;
export const TRAINING_MAX = 5;
export const TRAINING_COST = 3;
export const TRAINING_STEP = 0.02;

export interface StageDef {
  id: string;
  chapter: 1 | 2 | 3;
  name: string;
  goal: string;
  tip: string;
  rewardHeroId: string;
  boss: BossKind;
  /** 영입 도전으로 합류하는 대원. 장 마지막 전투에만 있다. */
  recruitId?: string;
  /** 첫 승리 뒤 다시 이길 때마다 차례로 한 명씩 합류하는 대원 */
  joinIds: readonly string[];
  /** 새로 만든 100명 가운데 이 골목에서 합류하는 대원. 재도전 승리마다 둘씩 온다. */
  craftIds: readonly string[];
  waves: WaveDef[];
}

const FRONT: SpawnRule = { kind: 'front', offset: 18, max: 95 };
const REAR: SpawnRule = { kind: 'rear', offset: 14, min: 4 };
const at = (x: number): SpawnRule => ({ kind: 'fixed', x });
const wave = (sec: number, units: Partial<Record<MinionKind, number>>, spawn: SpawnRule = FRONT): WaveDef => ({
  atTick: sec * 60,
  spawn,
  units: (Object.entries(units) as [MinionKind, number][]).map(([kind, count]) => ({ kind, count })),
});
const late = (units: Partial<Record<MinionKind, number>>, spawn?: SpawnRule) => [150, 180, 210].map((t) => wave(t, units, spawn));

/** 1-1 은 data/first-battle.json 그대로다. 나머지 부대 구성은 7장의 목표에 맞춰 정한 시험값이다. */
export const STAGES: readonly StageDef[] = [
  {
    id: '1-1', chapter: 1, name: '먹물 광장', boss: 'warden', rewardHeroId: 'NF-022-01',
    goal: '먹표를 찍고 병력이 몰린 구간을 접는다.', tip: '먹솔 → 톱니비 → 달각손 순서로 기술을 이어 보세요',
    waves: FIRST_BATTLE.waves,
    joinIds: ['NF-005-11', 'NF-005-13', 'NF-006-02', 'NF-007-04', 'NF-005-01'],
    craftIds: ['NF-201-01', 'NF-202-01', 'NF-203-01', 'NF-204-01', 'NF-205-01', 'NF-206-01', 'NF-207-01', 'NF-208-01', 'NF-209-01', 'NF-210-01', 'NF-211-01'],
  },
  {
    id: '1-2', chapter: 1, name: '수레 지붕길', boss: 'warden', rewardHeroId: 'NF-029-01',
    goal: '공중 정찰병에게서 사수를 지킨다.', tip: '공중 정찰병은 방패병을 넘어 사수를 노립니다. 대원이 곁을 지키세요',
    waves: [wave(12, { flyer: 3 }, at(32)), wave(32, { flyer: 3, scout: 3 }), wave(58, { block: 2, flyer: 2 }), wave(84, { rush: 2, flyer: 3 }), wave(110, { gun: 1, scout: 3 }), ...late({ flyer: 3 })],
    joinIds: ['NF-009-10', 'NF-014-01', 'NF-001-07', 'NF-028-13', 'NF-022-12'],
    craftIds: ['NF-212-01', 'NF-213-01', 'NF-214-01', 'NF-215-01', 'NF-216-01', 'NF-217-01', 'NF-218-01', 'NF-219-01', 'NF-220-01', 'NF-221-01', 'NF-222-01'],
  },
  {
    id: '1-3', chapter: 1, name: '달력 언덕', boss: 'nalgeop', rewardHeroId: 'NF-036-01', recruitId: 'NF-083-01',
    goal: '날접쇠가 접어 버릴 바닥에서 빠져나온다.', tip: '날접쇠가 말아 올리는 6m 바닥에 남으면 연계가 지워집니다',
    waves: [wave(12, { scout: 4 }, at(32)), wave(35, { block: 2, scout: 3 }), wave(62, { gun: 2, flyer: 2 }), wave(92, { rush: 3 }), ...late({ scout: 3 })],
    joinIds: ['NF-084-01', 'NF-085-09', 'NF-038-01', 'NF-042-08', 'NF-004-01'],
    craftIds: ['NF-223-01', 'NF-224-01', 'NF-225-01', 'NF-226-01', 'NF-227-01', 'NF-228-01', 'NF-229-01', 'NF-230-01', 'NF-231-01', 'NF-232-01', 'NF-233-01'],
  },
  {
    id: '2-1', chapter: 2, name: '실비단 부두', boss: 'warden', rewardHeroId: 'NF-043-01',
    goal: '거점을 점령해 보급 거리를 줄인다.', tip: '중앙 거점의 수비대를 걷어 내고 병사를 3초간 세워 두세요',
    waves: [wave(1, { block: 2, scout: 2, gun: 1 }, at(49)), wave(26, { scout: 4 }), wave(52, { rush: 3 }), wave(80, { block: 2, gun: 2 }), wave(110, { flyer: 4 }), ...late({ scout: 4 })],
    joinIds: ['NF-030-01', 'NF-033-03', 'NF-043-03', 'NF-044-03', 'NF-003-08'],
    craftIds: ['NF-234-01', 'NF-235-01', 'NF-236-01', 'NF-237-01', 'NF-238-01', 'NF-239-01', 'NF-240-01', 'NF-241-01', 'NF-242-01', 'NF-243-01', 'NF-244-01'],
  },
  {
    id: '2-2', chapter: 2, name: '닫힌 개찰구', boss: 'warden', rewardHeroId: 'NF-050-01',
    goal: '후열의 포병 앞으로 접힘선을 옮긴다.', tip: '톱니비로 방패병을 뚫고 포병 앞에서 세 번째 기술을 쓰세요',
    waves: [wave(12, { block: 2, gun: 2 }, at(34)), wave(38, { block: 2, scout: 2, gun: 2 }), wave(66, { rush: 2, gun: 2 }), wave(95, { block: 3, gun: 2 }), ...late({ scout: 2, gun: 1 })],
    joinIds: ['NF-052-02', 'NF-051-01', 'NF-050-07', 'NF-002-08'],
    craftIds: ['NF-245-01', 'NF-246-01', 'NF-247-01', 'NF-248-01', 'NF-249-01', 'NF-250-01', 'NF-251-01', 'NF-252-01', 'NF-253-01', 'NF-254-01', 'NF-255-01'],
  },
  {
    id: '2-3', chapter: 2, name: '빈 저장고', boss: 'seedvault', rewardHeroId: 'NF-057-01', recruitId: 'NF-089-01',
    goal: '씨앗금고가 놓친 낱알을 먼저 밟는다.', tip: '낱알을 밟으면 지휘력 4를 얻고, 놓치면 5초 뒤 방벽이 됩니다',
    waves: [wave(12, { scout: 5 }, at(32)), wave(36, { block: 2, gun: 1 }), wave(62, { scout: 2, flyer: 3 }), wave(92, { block: 1, rush: 3 }), ...late({ scout: 3 })],
    joinIds: ['NF-089-04', 'NF-091-13', 'NF-058-07', 'NF-060-07'],
    craftIds: ['NF-256-01', 'NF-257-01', 'NF-258-01', 'NF-259-01', 'NF-260-01', 'NF-261-01', 'NF-262-01', 'NF-263-01', 'NF-264-01', 'NF-265-01', 'NF-266-01'],
  },
  {
    id: '3-1', chapter: 3, name: '바람굴 시장', boss: 'warden', rewardHeroId: 'NF-064-01',
    goal: '반대편에서 접근하는 적을 뒤로 유인한다.', tip: '적이 등 뒤에서도 나옵니다. 왼쪽을 향해 기술을 쓰고 접으세요',
    waves: [wave(12, { scout: 4 }, at(32)), wave(32, { rush: 2, scout: 2 }, REAR), wave(56, { block: 2, gun: 1 }), wave(74, { scout: 4 }, REAR), wave(98, { block: 1, rush: 2 }, REAR), wave(150, { scout: 3 }, REAR), wave(180, { scout: 3 }), wave(210, { rush: 2 }, REAR)],
    joinIds: ['NF-070-05', 'NF-067-08', 'NF-066-08', 'NF-016-10'],
    craftIds: ['NF-267-01', 'NF-268-01', 'NF-269-01', 'NF-270-01', 'NF-271-01', 'NF-272-01', 'NF-273-01', 'NF-274-01', 'NF-275-01', 'NF-276-01', 'NF-277-01'],
  },
  {
    id: '3-2', chapter: 3, name: '식은 화로', boss: 'warden', rewardHeroId: 'NF-071-01',
    goal: '덧대기로 공성병을 살려 재단기에 보낸다.', tip: '제자리에서 셋을 이으면 곁의 공성병까지 보호막 180을 얻습니다',
    waves: [wave(12, { scout: 3, gun: 2 }, at(34)), wave(36, { block: 2, gun: 2 }), wave(62, { rush: 3 }), wave(86, { block: 2, gun: 3 }), wave(112, { flyer: 3 }), ...late({ scout: 2, gun: 1 })],
    joinIds: ['NF-071-09', 'NF-073-10', 'NF-077-09', 'NF-079-01'],
    craftIds: ['NF-278-01', 'NF-279-01', 'NF-280-01', 'NF-281-01', 'NF-282-01', 'NF-283-01', 'NF-284-01', 'NF-285-01', 'NF-286-01', 'NF-287-01', 'NF-288-01'],
  },
  {
    id: '3-3', chapter: 3, name: '마지막 인쇄소', boss: 'blankmaster', rewardHeroId: 'NF-077-01', recruitId: 'NF-095-01',
    goal: '백지감독의 인쇄판을 피해 남은 주소를 복구한다.', tip: '인쇄판은 마지막으로 기술을 쓴 자리와 5m 앞에 떨어집니다',
    waves: [wave(12, { scout: 5 }, at(32)), wave(34, { block: 3, scout: 2 }), wave(60, { gun: 2, flyer: 3 }), wave(90, { rush: 3 }, REAR), wave(112, { block: 2, gun: 1 }), ...late({ scout: 3 })],
    joinIds: ['NF-099-02', 'NF-097-09', 'NF-095-07', 'NF-016-01'],
    craftIds: ['NF-289-01', 'NF-290-01', 'NF-291-01', 'NF-292-01', 'NF-293-01', 'NF-294-01', 'NF-295-01', 'NF-296-01', 'NF-297-01', 'NF-298-01', 'NF-299-01', 'NF-300-01'],
  },
];

export function stageDef(id: string): StageDef {
  const s = STAGES.find((v) => v.id === id);
  if (!s) throw new Error(`없는 스테이지입니다 (${id}).`);
  return s;
}

/** 적으로 만나는 보스. 이동과 평타는 파수꾼과 같고 큰 기술만 다르다. 큰 기술은 모두 2초 먼저 예고한다. */
const BOSSES: Record<Exclude<BossKind, 'warden'>, { name: string; hp: number; pattern: BossPattern }> = {
  nalgeop: { name: '날접쇠', hp: 5200, pattern: { type: 'calendar', intervalTicks: 540, warningTicks: 120, widthM: 6, damage: 220 } },
  seedvault: { name: '씨앗금고', hp: 6400, pattern: { type: 'seeds', intervalTicks: 720, warningTicks: 120, count: 3, gapM: 3, sproutTicks: 300, wallHp: 250, commandGain: 4 } },
  blankmaster: { name: '백지감독', hp: 7600, pattern: { type: 'plates', intervalTicks: 900, warningTicks: 120, offsetM: 5, radiusM: 2, damage: 300 } },
};
export function bossDef(kind: BossKind): BossDef {
  return kind === 'warden' ? FIRST_BATTLE.boss : { ...FIRST_BATTLE.boss, kind, ...BOSSES[kind], def: 25 };
}

export const noTraining = (): Training => ({ 방어: 0, 근접: 0, 기동: 0, 원거리: 0, 제어: 0, 지원: 0 });

/** 3장의 방패병은 자개 보호막을 두른다. 조각숨이 떼어 낼 대상이다. */
const CHAPTER_3_BLOCK_SHIELD = 200;

export type Party = readonly [string, string, string];

/** 스테이지, 편성, 훈련 단계를 한 판의 전투 데이터로 합친다. */
export function buildBattle(stageId: string, party: Party, training: Training = noTraining()): BattleData {
  const stage = stageDef(stageId);
  if (new Set(party).size !== 3) throw new Error('서로 다른 대원 셋이 필요합니다.');
  const heroes = party.map((id): HeroDef => {
    const { def } = heroInfo(id);
    return { ...def, atk: def.atk * (1 + TRAINING_STEP * training[def.role]) };
  }) as [HeroDef, HeroDef, HeroDef];
  const step = stage.chapter - 1;
  const enemies = { ...FIRST_BATTLE.enemies };
  for (const kind of Object.keys(enemies) as MinionKind[]) {
    const e = enemies[kind];
    enemies[kind] = {
      ...e,
      hp: Math.round(e.hp * (1 + 0.15 * step)),
      atk: Math.round(e.atk * (1 + 0.1 * step)),
      shield: kind === 'block' && stage.chapter === 3 ? CHAPTER_3_BLOCK_SHIELD : 0,
    };
  }
  return { ...FIRST_BATTLE, stageId, stage: stage.name, heroes, enemies, waves: stage.waves, boss: bossDef(stage.boss) };
}
