import type { BattleState, DamageSource } from './state';

const ADVICE: Partial<Record<DamageSource, { name: string; tip: string }>> = {
  scout: { name: '정찰병의 근접 공격', tip: '방패병 하나는 적 둘만 막습니다. 먹솔 → 톱니비 → 달각손으로 무리를 접어 한 번에 정리하세요.' },
  block: { name: '방패병의 근접 공격', tip: '방어력이 높은 적에게는 먹표를 먼저 찍고 달각손을 세 번째로 쓰세요.' },
  gun: { name: '포병의 포격', tip: '톱니 테두리가 보이면 1초 안에 벗어나고, 톱니비로 파고들어 포병부터 잡으세요.' },
  rush: { name: '돌격병의 돌진', tip: '90초 전에 방패병을 보충해 두면 돌격병이 부딪힌 뒤 2초 동안 멈춥니다.' },
  warden: { name: '재단 파수꾼의 공격', tip: '방패병을 앞에 세우고 교대하며 싸우세요. 쓰러지기 전에 바꾸면 연계도 끊기지 않습니다.' },
  flyer: { name: '공중 정찰병의 공격', tip: '공중 정찰병은 사수와 대원만 맞힐 수 있습니다. 사수를 늘리고 대원을 사수 곁에 두세요.' },
  nalgeop: { name: '날접쇠의 공격', tip: '방패병을 앞에 세우고 대원은 교대하며 싸우세요.' },
  seedvault: { name: '씨앗금고의 공격', tip: '낱알을 밟아 얻은 지휘력으로 방패병을 계속 보충하세요.' },
  blankmaster: { name: '백지감독의 공격', tip: '방패병을 앞에 세우고 대원은 교대하며 싸우세요.' },
  calendar: { name: '날접쇠의 바닥 접기', tip: '톱니 구역이 생기면 2초 안에 3m 이상 걸어 나오세요. 맞으면 연계도 지워집니다.' },
  plates: { name: '백지감독의 인쇄판', tip: '기술을 쓴 자리를 바로 떠나세요. 두 판 사이 1m 틈은 언제나 안전합니다.' },
  slam: { name: '재단 파수꾼의 강타', tip: '강타 예고 2초 동안 먹표를 찍고 맞쪽 인쇄를 맞히세요. 두 번이면 강타가 끊깁니다.' },
};

export function explainDefeat(s: BattleState): { cause: string; tip: string } {
  const worst = (Object.entries(s.stats.taken) as [DamageSource, number][]).sort((a, b) => b[1] - a[1])[0];
  if (!worst || worst[1] === 0)
    return { cause: '받은 피해는 거의 없지만 재단기를 멈추지 못했습니다.', tip: '75m 경고선을 일찍 넘으면 보스도 일찍 나옵니다. 공성병과 함께 서둘러 전진하세요.' };
  const a = ADVICE[worst[0]] ?? { name: '적의 공격', tip: '방패병을 앞에 세우고 교대하며 싸우세요.' };
  return { cause: `가장 큰 피해는 ${a.name} (${Math.round(worst[1]).toLocaleString('ko-KR')})`, tip: a.tip };
}
