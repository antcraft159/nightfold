import { heroInfo, isHeroId, type Role, ROLES, STARTERS } from '../data/heroes';
import { noTraining, type Party, stageDef, STAGES, TRAINING_COST, TRAINING_MAX, type Training } from '../data/stages';

export const SCHEMA_VERSION = 1;
const FIRST_CLEAR_POINTS = 3;
const REPEAT_POINTS = 1;
const RECRUIT_BASE_FRACTION = 0.5;
/** 중복 지급을 막으려고 기억하는 최근 결과 수 */
const REMEMBERED_RESULTS = 200;

/** 기록에 담는 수의 상한. 이보다 크면 손상된 값으로 본다. */
const MAX_COUNT = 1e9;
export interface Progress {
  schemaVersion: number;
  /** 저장할 때마다 1씩 오른다. 다른 탭의 저장을 알아보는 데 쓴다. */
  revision: number;
  party: Party;
  cleared: string[];
  unlocked: string[];
  training: Training;
  points: number;
  results: string[];
}
export interface BattleResult {
  resultId: string;
  stageId: string;
  won: boolean;
  baseFraction: number;
}
export interface Gain {
  points: number;
  heroId: string | null;
  /** 재도전 승리로 함께 합류한 새 대원(둘까지) */
  extraIds: string[];
  recruitId: string | null;
  openedStage: string | null;
  /** 보스를 이겼지만 기지 체력이 모자라 영입하지 못했다 */
  recruitMissed: boolean;
}

export const newProgress = (): Progress => ({
  schemaVersion: SCHEMA_VERSION,
  revision: 0,
  party: [...STARTERS] as unknown as Party,
  cleared: [],
  unlocked: [...STARTERS],
  training: noTraining(),
  points: 0,
  results: [],
});

export function isStageOpen(p: Progress, stageId: string): boolean {
  const i = STAGES.findIndex((s) => s.id === stageId);
  return i === 0 || (i > 0 && p.cleared.includes(STAGES[i - 1]!.id));
}
/** 장 마지막 전투를 이긴 뒤, 아직 보스를 영입하지 않았을 때 */
/** 이 골목을 다시 이기면 합류할 다음 대원 */
export function nextJoin(p: Progress, stageId: string): string | null {
  return stageDef(stageId).joinIds.find((id) => !p.unlocked.includes(id)) ?? null;
}
/** 이 골목을 다시 이기면 함께 합류할 새 대원 */
export const CRAFTS_PER_WIN = 2;
export function nextCrafts(p: Progress, stageId: string): string[] {
  return stageDef(stageId).craftIds.filter((id) => !p.unlocked.includes(id)).slice(0, CRAFTS_PER_WIN);
}
export function isRecruitOpen(p: Progress, stageId: string): boolean {
  const r = stageDef(stageId).recruitId;
  return r !== undefined && p.cleared.includes(stageId) && !p.unlocked.includes(r);
}

/** 전투 결과를 한 번만 반영한다. 같은 결과 ID 를 다시 넣으면 gain 이 null 이고 기록도 그대로다. */
export function applyResult(p: Progress, r: BattleResult): { progress: Progress; gain: Gain | null } {
  if (p.results.includes(r.resultId) || !isStageOpen(p, r.stageId)) return { progress: p, gain: null };
  const results = [...p.results, r.resultId].slice(-REMEMBERED_RESULTS);
  const gain: Gain = { points: 0, heroId: null, extraIds: [], recruitId: null, openedStage: null, recruitMissed: false };
  if (!r.won) return { progress: { ...p, results }, gain };
  const stage = stageDef(r.stageId);
  const first = !p.cleared.includes(stage.id);
  gain.points = first ? FIRST_CLEAR_POINTS : REPEAT_POINTS;
  if (first) {
    gain.heroId = stage.rewardHeroId;
    gain.openedStage = STAGES[STAGES.indexOf(stage) + 1]?.id ?? null;
  } else {
    gain.heroId = nextJoin(p, stage.id);
    gain.extraIds = nextCrafts(p, stage.id);
    if (isRecruitOpen(p, stage.id)) {
      if (r.baseFraction >= RECRUIT_BASE_FRACTION) gain.recruitId = stage.recruitId!;
      else gain.recruitMissed = true;
    }
  }
  const joined = [gain.heroId, gain.recruitId, ...gain.extraIds].filter((id): id is string => id !== null && !p.unlocked.includes(id));
  return {
    progress: {
      ...p,
      results,
      points: Math.min(MAX_COUNT, p.points + gain.points),
      cleared: first ? [...p.cleared, stage.id] : p.cleared,
      unlocked: [...p.unlocked, ...joined],
    },
    gain,
  };
}

/** 편성에 대원을 넣는다. 이미 다른 칸에 있으면 두 칸을 맞바꾼다. */
export function assignParty(p: Progress, slot: 0 | 1 | 2, heroId: string): Progress {
  if (!p.unlocked.includes(heroId)) return p;
  const party = [...p.party] as [string, string, string];
  const other = party.indexOf(heroId);
  if (other >= 0) party[other as 0 | 1 | 2] = party[slot];
  party[slot] = heroId;
  return { ...p, party };
}
export function train(p: Progress, role: Role): Progress {
  if (p.training[role] >= TRAINING_MAX || p.points < TRAINING_COST) return p;
  return { ...p, points: p.points - TRAINING_COST, training: { ...p.training, [role]: p.training[role] + 1 } };
}

/** 저장본이나 가져온 파일을 검사한다. 하나라도 어긋나면 이유를 담아 거부한다. */
export function parseProgress(raw: unknown): Progress {
  const bad = (why: string): never => {
    throw new Error(`기록을 읽을 수 없습니다: ${why}`);
  };
  if (typeof raw !== 'object' || raw === null) return bad('형식이 다릅니다.');
  const v = raw as Record<string, unknown>;
  if (typeof v.schemaVersion !== 'number') return bad('버전이 없습니다.');
  if (v.schemaVersion > SCHEMA_VERSION) return bad('더 새로운 버전의 게임에서 만든 기록입니다.');
  if (v.schemaVersion !== SCHEMA_VERSION) return bad('지원하지 않는 버전입니다.');
  const count = (x: unknown, name: string): number => (typeof x === 'number' && Number.isInteger(x) && x >= 0 && x <= MAX_COUNT ? x : bad(`${name} 값이 잘못됐습니다.`));
  const ids = (x: unknown, name: string, ok: (id: string) => boolean): string[] => {
    if (!Array.isArray(x) || !x.every((i): i is string => typeof i === 'string' && ok(i))) return bad(`${name}에 없는 항목이 있습니다.`);
    return new Set(x).size === x.length ? [...x] : bad(`${name}에 중복이 있습니다.`);
  };
  const cleared = ids(v.cleared, '완료한 골목', (id) => STAGES.some((s) => s.id === id));
  if (!cleared.every((id) => STAGES.slice(0, cleared.length).some((s) => s.id === id))) bad('완료한 골목의 순서가 맞지 않습니다.');
  const unlocked = ids(v.unlocked, '보유 대원', isHeroId);
  for (const id of STARTERS) if (!unlocked.includes(id)) bad('처음 세 대원이 없습니다.');
  for (const id of unlocked)
    if (!STARTERS.includes(id) && !STAGES.some((s) => cleared.includes(s.id) && (s.rewardHeroId === id || s.recruitId === id || s.joinIds.includes(id) || s.craftIds.includes(id))))
      bad(`${heroInfo(id).def.name}을(를) 얻은 기록이 없습니다.`);
  for (const s of STAGES) if (cleared.includes(s.id) && !unlocked.includes(s.rewardHeroId)) bad('전투 보상이 빠져 있습니다.');
  const party = ids(v.party, '편성', (id) => unlocked.includes(id));
  if (party.length !== 3) bad('편성은 세 명이어야 합니다.');
  const t = (typeof v.training === 'object' && v.training !== null ? v.training : bad('훈련 기록이 없습니다.')) as Record<string, unknown>;
  const training = noTraining();
  for (const role of ROLES) {
    training[role] = count(t[role], `${role} 훈련`);
    if (training[role] > TRAINING_MAX) bad(`${role} 훈련 단계가 너무 높습니다.`);
  }
  const results = ids(v.results, '결과 기록', (id) => id.length > 0 && id.length <= 64);
  return {
    schemaVersion: SCHEMA_VERSION, revision: count(v.revision, '저장 횟수'), party: party as unknown as Party,
    cleared, unlocked, training, points: count(v.points, '훈련점'), results: results.slice(-REMEMBERED_RESULTS),
  };
}
