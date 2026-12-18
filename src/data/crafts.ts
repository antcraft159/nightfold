import type { JobRole } from './jobs';

/**
 * 기획 명단 밖에서 새로 만든 100명의 기술. 공격하는 모양(형태)과 맞은 적에게 남기는 것(효과)을 하나씩 짝지었고,
 * 같은 짝은 한 번만 쓴다. 기존 대원의 기술과 사실상 같은 짝은 뺐다. 수치는 모두 이 파일에서 정한 가정이다.
 */
export const FORMS = {
  jab: { role: '근접', scale: 1.7, rangeM: 3, word: '송곳', verb: '찌르기', text: '앞쪽 3m의 가장 가까운 적', look: '길게 벼린 종이 송곳', line: '한 발 앞이면 충분해.' },
  rake: { role: '근접', scale: 1.0, rangeM: 5, word: '빗', verb: '훑기', text: '앞쪽 5m의 모든 적', look: '살이 성긴 큰 빗', line: '한 번 훑으면 줄이 맞아.' },
  whirl: { role: '근접', scale: 0.95, rangeM: 3, word: '고리', verb: '돌리기', text: '주위 3m의 모든 적', look: '허리에 두른 둥근 고리', line: '내 둘레로는 못 지나가.' },
  far: { role: '원거리', scale: 1.5, rangeM: 10, word: '살', verb: '멀리 쏘기', text: '앞쪽 10m의 가장 먼 적', look: '깃이 긴 화살 한 대', line: '맨 뒤에 숨은 녀석부터야.' },
  cluster: { role: '원거리', scale: 0.9, rangeM: 10, radiusM: 2, word: '그물', verb: '무리 덮기', text: '10m 안의 가장 큰 무리 2m 안의 적', look: '추를 단 종이 그물', line: '뭉쳐 있으면 한 번에 덮여.' },
  rush: { role: '기동', scale: 0.85, moveM: 6, word: '바퀴', verb: '내달리기', text: '앞으로 6m 달리며 지나친 적', look: '발에 단 작은 바퀴', line: '멈추면 넘어지니까 그냥 달려.' },
  vault: { role: '기동', scale: 1.0, moveM: 5, radiusM: 2, word: '뜀', verb: '뛰어내리기', text: '앞으로 5m 뛰어 내린 자리 2m 안의 적', look: '휘어지는 긴 장대', line: '내려설 자리는 뛰고 나서 봐.' },
  pierce: { role: '원거리', scale: 0.9, rangeM: 10, targets: 3, word: '바늘', verb: '세 번 꿰기', text: '앞쪽 10m의 가까운 적 셋', look: '실을 꿴 굵은 바늘', line: '셋까지는 한 땀이야.' },
  chain: { role: '원거리', scale: 0.85, rangeM: 8, hopM: 3, targets: 4, word: '사슬', verb: '잇기', text: '앞쪽 8m의 가장 가까운 적과 거기서 3m씩 이어진 적 넷까지', look: '고리를 엮은 종이 사슬', line: '하나만 잡으면 줄줄이 딸려 와.' },
  pick: { role: '원거리', scale: 1.6, rangeM: 10, word: '집게', verb: '골라 치기', text: '앞쪽 10m에서 가장 많이 다친 적', look: '끝이 가는 긴 집게', line: '비틀거리는 쪽부터 집어내자.' },
} as const;
export type Form = keyof typeof FORMS;

/** mult: 효과가 붙는 만큼 피해를 깎는 비율. role: 형태의 역할 대신 쓰는 역할. */
export const EFFECTS = {
  edge: { mult: 1.25, role: null, word: '쇠', adj: '벼린', text: '다른 효과 없이 피해가 큽니다.', line: '꾸밈은 없어. 날만 세웠지.', color: '#C9D2D6' },
  frost: { mult: 0.85, role: '제어', slow: 0.4, ticks: 180, word: '서리', adj: '서리 낀', text: '맞은 적은 3초간 40% 느려집니다.', line: '발끝부터 차가워질걸.', color: '#BFE4F2' },
  doze: { mult: 0.7, role: '제어', stunTicks: 60, bossStagger: 15, word: '잠', adj: '재우는', text: '맞은 일반 적은 1초 멈춥니다. 보스가 맞으면 무력화 15를 쌓습니다.', line: '잠깐 눈 좀 붙여.', color: '#C7B8E8' },
  ink: { mult: 0.85, role: null, ticks: 240, word: '먹', adj: '먹 묻힌', text: '맞은 적에게 4초간 먹표를 찍습니다.', line: '주소는 내가 찍어 둘게.', color: '#2B3A40' },
  rust: { mult: 0.95, role: null, defDown: 8, ticks: 240, word: '녹', adj: '녹슨', text: '맞은 적의 방어력이 4초간 8 낮아집니다.', line: '단단한 것부터 녹이 슬어.', color: '#B8693C' },
  crack: { mult: 0.8, role: null, bonus: 0.2, ticks: 180, word: '틈', adj: '틈 내는', text: '맞은 적은 3초간 피해를 20% 더 받습니다.', line: '금 간 데를 다 같이 두드려.', color: '#E66A4E' },
  gust: { mult: 0.95, role: null, pushM: 2, word: '바람', adj: '바람 실은', text: '맞은 일반 적을 2m 밀어냅니다.', line: '거기 말고 저만치 가 있어.', color: '#D9F0E4' },
  pull: { mult: 0.85, role: '제어', pullM: 2, word: '자석', adj: '당기는', text: '맞은 일반 적을 자신 쪽으로 2m 끌어옵니다.', line: '멀리 서 있지 말고 이리 와.', color: '#8E3F56' },
  burn: { mult: 0.7, role: null, hits: 3, everyTicks: 60, scale: 0.25, word: '불', adj: '불붙은', text: '맞은 적은 3초간 초당 25% 피해를 더 받습니다.', line: '불씨는 붙여 놓고 가는 거야.', color: '#FF9A4D' },
  strip: { mult: 0.95, role: null, strip: 150, word: '끌', adj: '벗기는', text: '때리기 전에 보호막을 150까지 뗍니다.', line: '겉껍질부터 벗기자.', color: '#D9A441' },
  offbeat: { mult: 0.8, role: '제어', word: '엇박', adj: '엇박', text: '맞은 일반 적은 공격을 처음부터 다시 준비합니다.', line: '박자를 놓치면 손이 꼬이지.', color: '#A996B8' },
  dew: { mult: 0.9, role: '지원', heal: 22, cap: 5, word: '이슬', adj: '이슬 맺힌', text: '맞힌 적 하나마다 자신을 22 회복합니다(다섯까지).', line: '한 방울씩 모으면 버틸 만해.', color: '#B5E39B' },
  drum: { mult: 0.85, role: '지원', gain: 3, cap: 4, word: '북', adj: '북 울리는', text: '맞힌 적 하나마다 지휘력 3을 얻습니다(넷까지).', line: '북소리에 맞춰 다음 병사를 불러.', color: '#FFD777' },
  flag: { mult: 0.8, role: '방어', tauntTicks: 120, shield: 60, shieldTicks: 240, word: '깃', adj: '깃 세운', text: '맞은 일반 적은 2초간 자신만 노리고, 자신은 4초간 보호막 60을 얻습니다.', line: '깃발 든 쪽을 봐. 나야.', color: '#C4553F' },
  paste: { mult: 0.92, role: '방어', shield: 45, cap: 4, ticks: 240, word: '덧', adj: '덧대는', text: '맞힌 적 하나마다 가장 앞선 병사에게 4초간 보호막 45를 줍니다(넷까지).', line: '때린 만큼 앞줄에 덧대 줄게.', color: '#5E99A6' },
} as const;
export type Effect = keyof typeof EFFECTS;

export const craftRole = (form: Form, effect: Effect): JobRole => EFFECTS[effect].role ?? FORMS[form].role;
export const craftScale = (form: Form, effect: Effect): number => Math.round(FORMS[form].scale * EFFECTS[effect].mult * 100) / 100;
export const craftNeedsEnemy = (form: Form): boolean => form !== 'rush' && form !== 'vault';

export interface Craft {
  id: string;
  form: Form;
  effect: Effect;
  district: string;
  name: string;
  skillName: string;
}
type Row = readonly [id: string, form: Form, effect: Effect, district: string];

const ROWS: readonly Row[] = [
  ['NF-201-01', 'jab', 'frost', '먹물장'],
  ['NF-202-01', 'rake', 'strip', '실비단항'],
  ['NF-203-01', 'whirl', 'strip', '해진제방'],
  ['NF-204-01', 'far', 'ink', '달력언덕'],
  ['NF-205-01', 'cluster', 'edge', '옥상우체촌'],
  ['NF-206-01', 'rush', 'burn', '숨은책방'],
  ['NF-207-01', 'vault', 'strip', '바람굴시장'],
  ['NF-208-01', 'pierce', 'gust', '씨앗창고'],
  ['NF-209-01', 'chain', 'edge', '쇳소리골'],
  ['NF-210-01', 'pick', 'edge', '빛조각뜰'],
  ['NF-211-01', 'jab', 'doze', '굴뚝다락'],
  ['NF-212-01', 'rake', 'drum', '마지막인쇄소'],
  ['NF-213-01', 'whirl', 'dew', '젖은극장'],
  ['NF-214-01', 'far', 'drum', '고요정거장'],
  ['NF-215-01', 'cluster', 'ink', '자개회랑'],
  ['NF-216-01', 'rush', 'strip', '먹물장'],
  ['NF-217-01', 'vault', 'offbeat', '실비단항'],
  ['NF-218-01', 'pierce', 'flag', '해진제방'],
  ['NF-219-01', 'chain', 'burn', '달력언덕'],
  ['NF-220-01', 'pick', 'burn', '옥상우체촌'],
  ['NF-221-01', 'jab', 'ink', '숨은책방'],
  ['NF-222-01', 'rake', 'flag', '바람굴시장'],
  ['NF-223-01', 'whirl', 'drum', '씨앗창고'],
  ['NF-224-01', 'far', 'flag', '쇳소리골'],
  ['NF-225-01', 'cluster', 'strip', '빛조각뜰'],
  ['NF-226-01', 'rush', 'offbeat', '굴뚝다락'],
  ['NF-227-01', 'vault', 'dew', '마지막인쇄소'],
  ['NF-228-01', 'pierce', 'paste', '젖은극장'],
  ['NF-229-01', 'chain', 'doze', '고요정거장'],
  ['NF-230-01', 'pick', 'gust', '자개회랑'],
  ['NF-231-01', 'jab', 'rust', '먹물장'],
  ['NF-232-01', 'rake', 'paste', '실비단항'],
  ['NF-233-01', 'whirl', 'flag', '해진제방'],
  ['NF-234-01', 'far', 'paste', '달력언덕'],
  ['NF-235-01', 'cluster', 'dew', '옥상우체촌'],
  ['NF-236-01', 'rush', 'dew', '숨은책방'],
  ['NF-237-01', 'vault', 'drum', '바람굴시장'],
  ['NF-238-01', 'pierce', 'frost', '씨앗창고'],
  ['NF-239-01', 'chain', 'ink', '쇳소리골'],
  ['NF-240-01', 'pick', 'offbeat', '빛조각뜰'],
  ['NF-241-01', 'jab', 'crack', '굴뚝다락'],
  ['NF-242-01', 'rake', 'edge', '마지막인쇄소'],
  ['NF-243-01', 'whirl', 'paste', '젖은극장'],
  ['NF-244-01', 'far', 'frost', '고요정거장'],
  ['NF-245-01', 'cluster', 'frost', '자개회랑'],
  ['NF-246-01', 'rush', 'drum', '먹물장'],
  ['NF-247-01', 'vault', 'flag', '실비단항'],
  ['NF-248-01', 'pierce', 'rust', '해진제방'],
  ['NF-249-01', 'chain', 'gust', '달력언덕'],
  ['NF-250-01', 'pick', 'dew', '옥상우체촌'],
  ['NF-251-01', 'jab', 'gust', '숨은책방'],
  ['NF-252-01', 'rake', 'crack', '바람굴시장'],
  ['NF-253-01', 'whirl', 'frost', '씨앗창고'],
  ['NF-254-01', 'far', 'doze', '쇳소리골'],
  ['NF-255-01', 'cluster', 'doze', '빛조각뜰'],
  ['NF-256-01', 'rush', 'flag', '굴뚝다락'],
  ['NF-257-01', 'vault', 'paste', '마지막인쇄소'],
  ['NF-258-01', 'pierce', 'crack', '젖은극장'],
  ['NF-259-01', 'chain', 'offbeat', '고요정거장'],
  ['NF-260-01', 'pick', 'drum', '자개회랑'],
  ['NF-261-01', 'jab', 'pull', '먹물장'],
  ['NF-262-01', 'rake', 'gust', '실비단항'],
  ['NF-263-01', 'whirl', 'doze', '해진제방'],
  ['NF-264-01', 'far', 'rust', '달력언덕'],
  ['NF-265-01', 'cluster', 'rust', '옥상우체촌'],
  ['NF-266-01', 'rush', 'paste', '숨은책방'],
  ['NF-267-01', 'vault', 'frost', '바람굴시장'],
  ['NF-268-01', 'pierce', 'pull', '씨앗창고'],
  ['NF-269-01', 'chain', 'rust', '쇳소리골'],
  ['NF-270-01', 'pick', 'flag', '빛조각뜰'],
  ['NF-271-01', 'jab', 'burn', '굴뚝다락'],
  ['NF-272-01', 'rake', 'pull', '마지막인쇄소'],
  ['NF-273-01', 'whirl', 'rust', '젖은극장'],
  ['NF-274-01', 'far', 'crack', '고요정거장'],
  ['NF-275-01', 'cluster', 'crack', '자개회랑'],
  ['NF-276-01', 'rush', 'ink', '먹물장'],
  ['NF-277-01', 'vault', 'doze', '실비단항'],
  ['NF-278-01', 'pierce', 'strip', '해진제방'],
  ['NF-279-01', 'chain', 'crack', '달력언덕'],
  ['NF-280-01', 'pick', 'paste', '옥상우체촌'],
  ['NF-281-01', 'jab', 'offbeat', '숨은책방'],
  ['NF-282-01', 'rake', 'burn', '바람굴시장'],
  ['NF-283-01', 'whirl', 'burn', '씨앗창고'],
  ['NF-284-01', 'far', 'gust', '쇳소리골'],
  ['NF-285-01', 'cluster', 'gust', '빛조각뜰'],
  ['NF-286-01', 'rush', 'crack', '굴뚝다락'],
  ['NF-287-01', 'vault', 'ink', '마지막인쇄소'],
  ['NF-288-01', 'pierce', 'dew', '젖은극장'],
  ['NF-289-01', 'chain', 'pull', '고요정거장'],
  ['NF-290-01', 'pick', 'frost', '자개회랑'],
  ['NF-291-01', 'jab', 'dew', '먹물장'],
  ['NF-292-01', 'rake', 'offbeat', '실비단항'],
  ['NF-293-01', 'whirl', 'offbeat', '해진제방'],
  ['NF-294-01', 'far', 'pull', '달력언덕'],
  ['NF-295-01', 'cluster', 'pull', '옥상우체촌'],
  ['NF-296-01', 'rush', 'pull', '숨은책방'],
  ['NF-297-01', 'vault', 'rust', '바람굴시장'],
  ['NF-298-01', 'pierce', 'drum', '씨앗창고'],
  ['NF-299-01', 'chain', 'strip', '쇳소리골'],
  ['NF-300-01', 'pick', 'doze', '빛조각뜰'],
];

export const CRAFTS: readonly Craft[] = ROWS.map(([id, form, effect, district]) => ({
  id, form, effect, district,
  name: `${EFFECTS[effect].word}${FORMS[form].word}`,
  skillName: `${EFFECTS[effect].adj} ${FORMS[form].verb}`,
}));
export const craftText = (form: Form, effect: Effect): string =>
  `${FORMS[form].text}에게 ${Math.round(craftScale(form, effect) * 100)}% 피해를 줍니다. ${EFFECTS[effect].text}`;
