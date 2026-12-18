import type { BattleData, BossKind, MinionKind, SkillKind, SoldierKind } from '../data/battleData';

export type Slot = 0 | 1 | 2;
export type Facing = 1 | -1;
/** wall 은 씨앗금고의 낱알이 자란 방벽. 움직이지도 공격하지도 않는다. */
export type EnemyKind = MinionKind | BossKind | 'wall';
/** 피해 원인 집계 키. 보스는 평타와 큰 기술을 나눈다. */
export type DamageSource = EnemyKind | 'slam' | 'calendar' | 'plates';

export interface Commands {
  move: -1 | 0 | 1;
  swap: Slot | null;
  summon: SoldierKind[];
  skill: boolean;
}
export const IDLE: Commands = { move: 0, swap: null, summon: [], skill: false };

/** 모든 *Tick / *Until 값은 전투 시작부터 센 절대 틱이다. tick < until 이면 효과가 살아 있다. */
export interface Shield {
  amount: number;
  until: number;
}
export interface HeroState {
  slot: Slot;
  hp: number;
  shield: Shield;
  skillReadyTick: number;
  attackReadyTick: number;
  /** 쓰러져 있을 때만 값이 있다. */
  respawnTick: number | null;
  /** 부가 효과: 다음 기본 공격에 더하는 피해 */
  nextHitBonus: number;
  /** 부가 효과: 잠시 오르는 방어력 */
  defUp: { amount: number; until: number };
}
export interface Soldier {
  id: number;
  kind: SoldierKind;
  x: number;
  hp: number;
  maxHp: number;
  shield: Shield;
  attackReadyTick: number;
  /** 유리 심지: 다음 한 발의 추가 피해 비율 */
  nextShotBonus: number;
  /** 껍질 당번 마무리: 보호막이 끝날 때 터진다 */
  huskBurst: { radiusM: number; pushM: number } | null;
  /** 목수의 벽이면 사라질 틱. 벽은 걷지도 때리지도 않고 병사 정원에 들지 않는다. */
  wallUntil?: number;
}
export interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  hp: number;
  maxHp: number;
  def: number;
  flying: boolean;
  shield: Shield;
  /** -1 은 수선국 쪽, 1 은 전선을 뒤에서 쫓는 중 */
  dir: 1 | -1;
  stunUntil: number;
  defDown: number;
  defDownUntil: number;
  attackReadyTick: number;
  /** 다음 공격을 한 번 늦출 틱 수 */
  attackDelay: number;
  /** 돌격 후 경직이 끝나는 틱 */
  recoverUntil: number;
  inkUntil: number;
  slowUntil: number;
  slowAmount: number;
  /** 길을 막은 방패병 ID */
  heldBy: number | null;
  /** 문지기의 도발: 이때까지 서 있는 대원만 노린다 */
  tauntUntil: number;
  /** 제어 마무리: 이때까지 받는 피해가 vulnBonus 만큼 는다 */
  vulnUntil: number;
  vulnBonus: number;
}
export interface BossState {
  enemyId: number;
  slamNextTick: number;
  /** 예고 중이면 발동할 틱 */
  slamLandTick: number | null;
  gauge: number;
  stunnedUntil: number | null;
  /** 예고한 순간에 정해진 위험 자리. 강타는 보스를 따라가므로 비어 있다. */
  aimX: number[];
}
export interface InkLane {
  id: number;
  from: number;
  to: number;
  until: number;
  marked: number[];
}
export interface SpeedLane {
  id: number;
  from: number;
  to: number;
  until: number;
  bonus: number;
}
export interface Shell {
  id: number;
  x: number;
  landTick: number;
  atk: number;
}
export interface Tent { id: number; from: number; to: number; until: number; left: number; blocked: number; healShare: number }
export interface Guard { slot: Slot; x: number; radiusM: number; until: number; share: number; left: number; defBonus: number }
export interface Decoy { id: number; x: number; radiusM: number; until: number }
export interface AshZone { id: number; x: number; radiusM: number; until: number; nextHitTick: number; everyTicks: number; atk: number; scale: number; inkTicks: number; marked: number[] }
export interface SlowZone { id: number; from: number; to: number; until: number; amount: number }
/** 조금 뒤에 떨어지는 아군 타격 */
export interface Strike { id: number; x: number; landTick: number; radiusM: number; atk: number; scale: number; heavy: boolean; leavesSlow: { amount: number; ticks: number } | null }
export interface Seed { id: number; x: number; growTick: number }
/** 정해 둔 적을 따라가 조금 뒤에 들어가는 타격 */
export interface Tracked { enemyId: number; tick: number; atk: number; scale: number }
export interface Chain {
  slots: Slot[];
  startX: number;
  lastTick: number;
}
export type Outcome = 'running' | 'won' | 'lost';
export type LoseReason = 'baseDestroyed' | 'timeout';

export interface BattleStats {
  kills: number;
  relays: number;
  folds: number;
  patches: number;
  staggers: number;
  taken: Partial<Record<DamageSource, number>>;
}

export type RejectReason = 'noTarget' | 'swapCooldown' | 'heroDown' | 'skillCooldown' | 'command' | 'summonCooldown' | 'soldierCap';

export type BattleEvent =
  | { type: 'swap'; slot: Slot; auto: boolean }
  | { type: 'summon'; kind: SoldierKind; id: number }
  | { type: 'reject'; action: 'swap' | 'skill' | 'summon'; reason: RejectReason }
  | { type: 'skill'; slot: Slot; kind: SkillKind; step: 1 | 2 | 3; fromX: number; toX: number; facing: Facing }
  | { type: 'fold'; fromX: number; toX: number; enemyIds: number[] }
  | { type: 'patch'; x: number; amount: number }
  | { type: 'finisher'; slot: Slot; x: number }
  | { type: 'mark'; enemyId: number }
  | { type: 'attack'; by: 'hero' | 'soldier' | 'enemy'; id: number; kind: string; fromX: number; toX: number }
  | { type: 'damage'; target: 'hero' | 'soldier' | 'enemy' | 'base' | 'cutter'; id: number; x: number; amount: number; absorbed: number; heavy: boolean }
  | { type: 'death'; target: 'hero' | 'soldier' | 'enemy'; id: number; kind: string; x: number }
  | { type: 'respawn'; slot: Slot }
  | { type: 'wave'; units: { kind: MinionKind; count: number }[]; rear: boolean }
  | { type: 'beacon' }
  | { type: 'center' }
  | { type: 'bossSpawn' }
  | { type: 'slamWarn' }
  | { type: 'slam'; x: number }
  | { type: 'stagger' }
  | { type: 'staggerEnd' }
  | { type: 'unlock' }
  | { type: 'shellWarn'; id: number; x: number }
  | { type: 'shellLand'; x: number }
  | { type: 'tentBlock'; x: number; amount: number }
  | { type: 'heal'; target: 'hero' | 'soldier'; id: number; x: number; amount: number; bench: boolean }
  | { type: 'strike'; x: number; radiusM: number }
  | { type: 'burst'; x: number }
  | { type: 'snipe'; fromX: number; toX: number }
  | { type: 'seeds' }
  | { type: 'seedTaken'; x: number; gain: number }
  | { type: 'gain'; what: 'command' | 'base'; x: number; amount: number }
  | { type: 'aura'; what: 'haste' | 'intercept' | 'evade' | 'taunt' | 'vuln' | 'wall'; x: number }
  | { type: 'sprout'; x: number }
  | { type: 'calendar'; x: number; hit: boolean }
  | { type: 'plates'; xs: number[] }
  | { type: 'end'; outcome: 'won' | 'lost' };

export type TargetRef =
  | { t: 'hero'; slot: Slot }
  | { t: 'soldier'; id: number }
  | { t: 'enemy'; id: number }
  | { t: 'base' }
  | { t: 'cutter' };
export interface PendingDamage {
  ref: TargetRef;
  amount: number;
  source: DamageSource | 'ally';
  heavy: boolean;
}

export interface BattleState {
  data: BattleData;
  tick: number;
  outcome: Outcome;
  loseReason: LoseReason | null;
  baseHp: number;
  cutterHp: number;
  cutterLocked: boolean;
  command: number;
  heroes: [HeroState, HeroState, HeroState];
  /** 전장에 선 대원. 셋 다 쓰러지면 null. */
  active: Slot | null;
  heroX: number;
  facing: Facing;
  moving: boolean;
  lastSwapTick: number;
  chain: Chain | null;
  soldiers: Soldier[];
  enemies: Enemy[];
  boss: BossState | null;
  bossSpawned: boolean;
  inkLanes: InkLane[];
  speedLanes: SpeedLane[];
  shells: Shell[];
  tents: Tent[];
  guards: Guard[];
  decoys: Decoy[];
  ashes: AshZone[];
  slowZones: SlowZone[];
  strikes: Strike[];
  seeds: Seed[];
  tracked: Tracked[];
  /** 지휘자: 병사 공격 속도 */
  haste: { until: number; bonus: number };
  /** 등대지기: 남은 가로채기 수 */
  intercept: { until: number; left: number };
  /** 잠수부: 이때까지 서 있는 대원은 포격에 맞지 않는다 */
  evadeUntil: number;
  /** 백지감독의 인쇄판이 노리는 자리 */
  lastSkill: { x: number; facing: Facing } | null;
  summonReadyTick: Record<SoldierKind, number>;
  soldierSpawnX: number;
  nextWave: number;
  beaconLit: boolean;
  centerHeldTicks: number;
  centerCaptured: boolean;
  nextId: number;
  pending: PendingDamage[];
  events: BattleEvent[];
  stats: BattleStats;
}

/** 부동소수점 거리 비교용 여유. 0.001mm 단위라 3.99m 와 4m 를 섞지 않는다. */
export const EPS = 1e-6;

export function createBattle(data: BattleData): BattleState {
  const hero = (slot: Slot): HeroState => ({
    slot,
    hp: data.heroes[slot].hp,
    shield: { amount: 0, until: 0 },
    skillReadyTick: 0,
    attackReadyTick: 0,
    respawnTick: null,
    nextHitBonus: 0,
    defUp: { amount: 0, until: 0 },
  });
  return {
    data,
    tick: 0,
    outcome: 'running',
    loseReason: null,
    baseHp: data.base.hp,
    cutterHp: data.cutter.hp,
    cutterLocked: true,
    command: data.command.initial,
    heroes: [hero(0), hero(1), hero(2)],
    active: 0,
    heroX: data.base.heroStartX,
    facing: 1,
    moving: false,
    lastSwapTick: -data.relay.swapCooldownTicks,
    chain: null,
    soldiers: [],
    enemies: [],
    boss: null,
    bossSpawned: false,
    inkLanes: [],
    speedLanes: [],
    shells: [],
    tents: [],
    guards: [],
    decoys: [],
    ashes: [],
    slowZones: [],
    strikes: [],
    seeds: [],
    tracked: [],
    haste: { until: 0, bonus: 0 },
    intercept: { until: 0, left: 0 },
    evadeUntil: 0,
    lastSkill: null,
    summonReadyTick: { shield: 0, ranged: 0, siege: 0 },
    soldierSpawnX: data.base.spawnX,
    nextWave: 0,
    beaconLit: false,
    centerHeldTicks: 0,
    centerCaptured: false,
    nextId: 1,
    pending: [],
    events: [],
    stats: { kills: 0, relays: 0, folds: 0, patches: 0, staggers: 0, taken: {} },
  };
}

const BOSS_KINDS: readonly string[] = ['warden', 'nalgeop', 'seedvault', 'blankmaster'] satisfies BossKind[];
export const isBoss = (e: Enemy): boolean => BOSS_KINDS.includes(e.kind);
/** 길 접기, 정지, 유인이 통하는 일반 적. 보스와 방벽은 빠진다. */
export const isMinion = (e: Enemy): boolean => e.kind !== 'wall' && !isBoss(e);
export const isStunned = (s: BattleState, e: Enemy): boolean => s.tick < e.stunUntil;
export const isInked = (s: BattleState, e: Enemy): boolean => s.tick < e.inkUntil;
export const isStaggered = (s: BattleState): boolean => s.boss?.stunnedUntil != null && s.tick < s.boss.stunnedUntil;
export const isTaunted = (s: BattleState, e: Enemy): boolean => s.tick < e.tauntUntil && s.active !== null && isMinion(e);
/** 벽을 뺀 진짜 병사 */
export const troops = (s: BattleState): Soldier[] => s.soldiers.filter((u) => u.wallUntil === undefined);
export const shieldOf = (s: BattleState, u: { shield: Shield }): number => (s.tick < u.shield.until ? u.shield.amount : 0);

export function bossEnemy(s: BattleState): Enemy | undefined {
  const id = s.boss?.enemyId;
  return id === undefined ? undefined : s.enemies.find((e) => e.id === id);
}

/** 전선: 살아 있는 아군 가운데 가장 앞선 위치. 아무도 없으면 병사 생성 위치. */
export function frontX(s: BattleState): number {
  let x = s.data.base.spawnX;
  if (s.active !== null) x = Math.max(x, s.heroX);
  for (const u of s.soldiers) x = Math.max(x, u.x);
  return x;
}

export interface DangerZone {
  from: number;
  to: number;
  /** 남은 예고 시간 비율. 1 에서 0 으로 줄어든다. */
  left: number;
}
/** 보스가 예고한 위험 구역. 화면 표시와 판정이 같은 값을 쓴다. */
export function bossDanger(s: BattleState): DangerZone[] {
  const b = s.boss;
  const e = bossEnemy(s);
  if (!b || !e || b.slamLandTick === null) return [];
  const p = s.data.boss.pattern;
  const left = (b.slamLandTick - s.tick) / p.warningTicks;
  const zone = (x: number, r: number): DangerZone => ({ from: x - r, to: x + r, left });
  switch (p.type) {
    case 'slam':
      return [zone(e.x, p.radiusM)];
    case 'calendar':
      return b.aimX.map((x) => zone(x, p.widthM / 2));
    case 'plates':
      return b.aimX.map((x) => zone(x, p.radiusM));
    case 'seeds':
      return [];
  }
}
