import { type BossKind, type CampaignSkill, FIRST_BATTLE, type HeroDef } from './battleData';
import { CRAFTS, craftRole, craftText, EFFECTS, FORMS } from './crafts';
import { extraText, JOBS, ROLE_FINISH } from './jobs';
import { RECRUITS } from './recruits';

export type Role = '방어' | '근접' | '기동' | '원거리' | '제어' | '지원';
export const ROLES: readonly Role[] = ['방어', '근접', '기동', '원거리', '제어', '지원'];

export interface HeroInfo {
  def: HeroDef & { role: Role };
  district: string;
  look: string;
  /** 기본 기술 설명 */
  skill: string;
  /** 세 번째로 쓸 때 설명 */
  third: string;
  /** 전투 화면의 짧은 안내 */
  hint: string;
  line: string;
  /** 영입 보스면 적으로 나올 때의 종류 */
  recruitOf?: BossKind;
}

/** docs/design.md 4장 역할별 기본값 */
const ROLE_STATS: Record<Role, { hp: number; atk: number; def: number; attackRangeM: number }> = {
  방어: { hp: 1800, atk: 85, def: 60, attackRangeM: 2 },
  근접: { hp: 1350, atk: 125, def: 35, attackRangeM: 2 },
  기동: { hp: 1050, atk: 110, def: 20, attackRangeM: 3 },
  원거리: { hp: 900, atk: 115, def: 15, attackRangeM: 10 },
  제어: { hp: 1000, atk: 90, def: 20, attackRangeM: 8 },
  지원: { hp: 1100, atk: 75, def: 25, attackRangeM: 7 },
};

const hero = (id: string, name: string, role: Role, skill: CampaignSkill): HeroInfo['def'] => ({
  id, name, role, ...ROLE_STATS[role], basicAttackTicks: 60, speedMps: 5, skill,
});
const first = (slot: 0 | 1 | 2) => FIRST_BATTLE.heroes[slot] as HeroInfo['def'];

/** 수선대 12명과 영입 보스 3명. 수치는 docs/design.md 4~5장과 data/core.json 을 옮긴 것이다. */
const CORE: readonly HeroInfo[] = [
  {
    def: first(0), district: '먹물장', look: '꼬리가 넓적한 먹솔인 오소리',
    skill: '앞쪽 8m에 먹선을 깔아 적 다섯에게 4초간 먹표를 찍습니다.',
    third: '먹표가 찍힌 적을 3초간 60% 늦춥니다.', hint: '먹표 적 60% 감속',
    line: '주소가 번져도 돌아갈 집은 있어.',
  },
  {
    def: first(1), district: '옥상우체촌', look: '편지봉투 몸에 외발 톱니가 달린 우편 기계',
    skill: '앞으로 5m 달리며 지나친 적에게 90% 피해를 줍니다.',
    third: '지나간 길에서 병사가 5초간 60% 빨라집니다.', hint: '병사 가속 길',
    line: '한 골목만 더 가면, 이 편지도 도착해.',
  },
  {
    def: first(2), district: '쇳소리골', look: '구리 집게가 가슴을 감싼 짧은 다리 인쇄공',
    skill: '주위 3m 안의 적을 두 판으로 찍어 160% 피해를 줍니다.',
    third: '160% 로 한 번 더 찍고, 먹표가 있으면 220% 로 찍습니다.', hint: '재인쇄 (먹표 2.2배)',
    line: '양쪽을 잘 맞춰. 틈에 글자가 끼지 않게.',
  },
  {
    def: hero('NF-022-01', '우산등', '방어', { kind: 'tent', name: '천막 받치기', cooldownTicks: 720, lengthM: 4, lifeTicks: 240, capacity: 400, finisher: { healShare: 0.5 } }),
    district: '젖은극장', look: '종이 부채가 지붕처럼 펼쳐지는 키 큰 장대 인형',
    skill: '앞쪽 4m에 천막을 펴 4초간 포격을 400까지 막습니다.',
    third: '천막이 걷힐 때 막은 피해의 절반만큼 가장 다친 병사를 회복합니다.', hint: '막은 포격 절반 회복',
    line: '비가 그칠 때까지 무대는 내가 받칠게.',
  },
  {
    def: hero('NF-029-01', '북실개', '지원', { kind: 'stitch', name: '시침질', cooldownTicks: 840, targets: 3, heal: 120, finisher: { benchHealFraction: 0.15 } }),
    district: '실비단항', look: '세 발로 걷는 나무 북에 실타래를 얹은 재봉 도구',
    skill: '가장 다친 병사 셋을 120씩 회복합니다. 병사가 없으면 자신을 회복합니다.',
    third: '살아 있는 대기 대원을 최대 체력의 15%만큼 회복합니다.', hint: '대기 대원 15% 회복',
    line: '끊어진 줄은 이으면 돼. 하나, 둘, 다 왔지?',
  },
  {
    def: hero('NF-036-01', '모서리잠', '원거리', { kind: 'snipe', name: '쪽수 세기', cooldownTicks: 660, rangeM: 12, damageScale: 1.7, finisher: { delayTicks: 60, radiusM: 2, damageScale: 1.9 } }),
    district: '숨은책방', look: '책 모서리에 앉은 네모난 나방',
    skill: '12m 안의 가장 먼 적에게 170% 피해를 주고 그 자리를 기억합니다.',
    third: '1초 뒤 기억한 자리의 반경 2m에 190% 피해를 줍니다.', hint: '1초 뒤 190% 재타격',
    line: '빈 쪽마다 나가는 길을 적어 두었어.',
  },
  {
    def: hero('NF-043-01', '새벽공', '지원', { kind: 'wick', name: '유리 심지', cooldownTicks: 840, nextShotBonus: 0.5, finisher: { command: 20 } }),
    district: '빛조각뜰', look: '투명한 목 안에서 심지가 자라는 등불새',
    skill: '모든 병사의 다음 한 발이 50% 강해집니다.',
    third: '지휘력을 20 돌려받습니다.', hint: '지휘력 +20',
    line: '새벽이 오기 전에 등불을 다 켜 둘게.',
  },
  {
    def: hero('NF-050-01', '딱표', '제어', { kind: 'halt', name: '개찰 정지', cooldownTicks: 780, rangeM: 9, targets: 3, stunTicks: 120, bossStagger: 25, finisher: { defDown: 25, durationTicks: 240 } }),
    district: '고요정거장', look: '옆으로 걷는 개찰구',
    skill: '앞쪽 9m의 일반 적 셋을 2초 멈춥니다. 보스에게는 무력화 25를 쌓습니다.',
    third: '4초 동안 표적의 방어력을 25 낮춥니다.', hint: '방어력 25 감소',
    line: '그 표로는 이 문을 못 지나가.',
  },
  {
    def: hero('NF-057-01', '여울틀', '방어', { kind: 'guard', name: '수위 맞추기', cooldownTicks: 720, radiusM: 4, lifeTicks: 300, share: 0.4, capacity: 500, finisher: { defBonus: 40 } }),
    district: '해진제방', look: '수문을 어깨에 받치고 걷는 청동 거북',
    skill: '5초간 반경 4m 병사가 받는 피해의 40%를 500까지 대신 받습니다.',
    third: '대신 받는 동안 자신의 방어력이 40 오릅니다.', hint: '방어력 40 증가',
    line: '물이 넘치면 내 등부터 젖을 거야.',
  },
  {
    def: hero('NF-064-01', '바람귀', '기동', { kind: 'leap', name: '엇갈린 골목', cooldownTicks: 540, rangeM: 8, damageScale: 1, landBehindM: 2, finisher: { lureTicks: 180, lureRadiusM: 6 } }),
    district: '바람굴시장', look: '양쪽 귀 길이가 다른 풍향계',
    skill: '앞쪽 8m 안의 가장 가까운 적을 뛰어넘어 100% 피해를 주고 2m 뒤에 내립니다.',
    third: '떠난 자리에 3초간 적을 꾀는 바람개비를 둡니다.', hint: '바람개비로 유인',
    line: '지붕 위로 가면 길이 하나 더 있지.',
  },
  {
    def: hero('NF-071-01', '잿눈금', '원거리', { kind: 'ash', name: '불씨 재기', cooldownTicks: 660, rangeM: 10, radiusM: 2, lifeTicks: 240, hitEveryTicks: 60, damageScale: 0.35, finisher: { inkMarkTicks: 240 } }),
    district: '굴뚝다락', look: '눈금통 배낭을 진 숯빛 도마뱀',
    skill: '10m 안의 가장 큰 무리에 재를 뿌려 4초간 초당 35% 피해를 줍니다.',
    third: '재가 덮인 적에게 4초간 먹표를 찍습니다.', hint: '재 위의 적에게 먹표',
    line: '마지막 불씨가 몇 눈금 남았는지 보자.',
  },
  {
    def: hero('NF-077-01', '조각숨', '근접', { kind: 'pry', name: '자개 떼기', cooldownTicks: 600, rangeM: 3, damageScale: 1.5, stripShield: 300, finisher: { shieldTicks: 300 } }),
    district: '자개회랑', look: '한쪽 팔이 넓은 주걱인 조개 장인',
    skill: '3m 안의 선두 적에게서 보호막을 300까지 떼고 150% 피해를 줍니다.',
    third: '떼어 낸 보호막을 5초 동안 자신이 두릅니다.', hint: '떼어 낸 보호막 착용',
    line: '벽 속에 갇힌 이름도 살살 떼면 나와.',
  },
  {
    def: hero('NF-083-01', '날접쇠', '제어', { kind: 'delay', name: '빈 날짜', cooldownTicks: 780, rangeM: 9, targets: 2, delayTicks: 60, finisher: { inkMarkTicks: 180 } }),
    district: '달력언덕', look: '빈 달력 두 장을 물고 걷는 새 모양 자동인형', recruitOf: 'nalgeop',
    skill: '앞쪽 9m의 적 둘이 다음 공격을 1초 늦게 합니다.',
    third: '그 둘에게 3초간 먹표를 찍습니다.', hint: '둘에게 먹표',
    line: '지운 날짜를 하루씩 돌려놓을게.',
  },
  {
    def: hero('NF-089-01', '씨앗금고', '방어', { kind: 'husk', name: '껍질 당번', cooldownTicks: 720, targets: 2, shield: 220, durationTicks: 240, finisher: { radiusM: 2, pushM: 2 } }),
    district: '씨앗창고', look: '네 다리 위에 포개진 꼬투리 서랍', recruitOf: 'seedvault',
    skill: '가장 앞선 병사 둘에게 4초간 보호막 220을 줍니다.',
    third: '보호막이 끝날 때 2m 안의 적을 2m 밀어냅니다.', hint: '끝날 때 적 밀어내기',
    line: '비운 서랍에는 다시 심을 씨앗을 넣자.',
  },
  {
    def: hero('NF-095-01', '백지감독', '원거리', { kind: 'types', name: '닫는 활자', cooldownTicks: 660, lengthM: 10, count: 3, gapTicks: 12, damageScale: 0.75, finisher: { slow: 0.4, durationTicks: 240 } }),
    district: '마지막인쇄소', look: '도르래에 매달린 빈 인쇄판', recruitOf: 'blankmaster',
    skill: '앞쪽 10m에 활자 셋을 차례로 떨어뜨려 하나당 75% 피해를 줍니다.',
    third: '마지막 활자 자리에 4초간 40% 감속 구역을 남깁니다.', hint: '마지막 자리 40% 감속',
    line: '빈칸은 지우는 자리가 아니었군.',
  },
];

/** 후보 명단에서 온 40명. 능력치는 역할 기본값, 기술은 직업, 마무리는 역할 공통이다. */
const JOINED: readonly HeroInfo[] = RECRUITS.map((r) => {
  const job = JOBS[r.job];
  const fin = ROLE_FINISH[job.role];
  const cooldownTicks = { 방어: 720, 근접: 600, 기동: 540, 원거리: 660, 제어: 780, 지원: 840 }[job.role];
  return {
    def: hero(r.id, r.name, job.role, r.craft
      ? { kind: 'craft', name: r.skillName, cooldownTicks, form: r.craft[0], effect: r.craft[1], role: job.role, extra: r.extra }
      : { kind: 'job', name: r.skillName, cooldownTicks, job: r.job, extra: r.extra }),
    district: r.district,
    look: `${r.team} 표식을 단 종이 인형. ${job.look}`,
    skill: `${r.craft ? craftText(...r.craft) : job.text} ${extraText(r.extra)}`,
    third: fin.text,
    hint: fin.hint,
    line: r.line,
  };
});

const ROLE_COOLDOWN = { 방어: 720, 근접: 600, 기동: 540, 원거리: 660, 제어: 780, 지원: 840 } as const;
/** 새로 만든 100명. 기술은 형태와 효과의 짝이고 같은 짝은 없다. 마무리는 역할 공통이다. */
const CRAFTED: readonly HeroInfo[] = CRAFTS.map((c) => {
  const role = craftRole(c.form, c.effect);
  const fin = ROLE_FINISH[role];
  return {
    def: hero(c.id, c.name, role, { kind: 'craft', name: c.skillName, cooldownTicks: ROLE_COOLDOWN[role], form: c.form, effect: c.effect }),
    district: c.district,
    look: `${c.district} 색 옷의 종이 인형. ${FORMS[c.form].look}, 가슴에 ${EFFECTS[c.effect].word} 표식`,
    skill: craftText(c.form, c.effect),
    third: fin.text,
    hint: fin.hint,
    line: `${FORMS[c.form].line} ${EFFECTS[c.effect].line}`,
  };
});

export const HEROES: readonly HeroInfo[] = [...CORE, ...JOINED, ...CRAFTED];
export const CORE_COUNT = CORE.length;

const BY_ID = new Map(HEROES.map((h) => [h.def.id, h]));
export const STARTERS: readonly string[] = HEROES.slice(0, 3).map((h) => h.def.id);

export function heroInfo(id: string): HeroInfo {
  const h = BY_ID.get(id);
  if (!h) throw new Error(`없는 대원 ID입니다 (${id}).`);
  return h;
}
export const isHeroId = (id: string): boolean => BY_ID.has(id);
