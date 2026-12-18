/** 후보 명단의 직업 기술. 수치는 기획 명단의 문장을 옮긴 것이고, 문장에 없는 값은 후보 선별 보고서에 적은 가정이다. */
export const JOB_NUM = {
  탈꾼: { radiusM: 3, scale: 1.55 },
  뱃사공: { rangeM: 5, targets: 2, scale: 1.1, backM: 3 },
  측량사: { lengthM: 5, slow: 0.45, ticks: 240 },
  지휘자: { haste: 0.2, ticks: 300 },
  대장장이: { rangeM: 3, hits: 3, scale: 0.65 },
  잠수부: { moveM: 4, evadeTicks: 30 },
  관측원: { rangeM: 10, delayTicks: 48, scale: 2.1 },
  전령: { bonus: 0.35, ticks: 240 },
  등대지기: { shells: 3, ticks: 180 },
  집배원: { moveM: 6, scale: 0.8 },
  불꽃지기: { rangeM: 10, targets: 2, hits: 4, everyTicks: 60, scale: 0.35 },
  필경사: { rangeM: 8, targets: 3, inkTicks: 240 },
  목수: { aheadM: 2, hp: 320, ticks: 180 },
  곡예사: { moveM: 5, radiusM: 2, scale: 1.3 },
  직조사: { rangeM: 10, scale: 0.8, returnTicks: 30 },
  약사: { targets: 2, heal: 140 },
  종지기: { targets: 2, shield: 150, ticks: 240 },
  나무꾼: { rangeM: 3, scale: 1.4, strip: 200 },
  도예가: { rangeM: 10, scale: 1.2, splashM: 2, splashScale: 0.5 },
  제본사: { rangeM: 8, targets: 2, ticks: 120 },
  문지기: { rangeM: 8, targets: 2, ticks: 120 },
  조율사: { rangeM: 8, bossStagger: 25 },
  안내원: { targets: 3, heal: 100 },
  석공: { rangeM: 3, scale: 1.5, defDown: 10, ticks: 180 },
  기수: { moveM: 4, bonus: 0.6, ticks: 180 },
  검표원: { rangeM: 8, targets: 2, stunTicks: 90, bossStagger: 25 },
  수리공: { repair: 85 },
  인쇄공: { radiusM: 3, scale: 1.2, inkedScale: 1.9 },
  궁수: { rangeM: 10, targets: 3, scale: 1.05 },
} as const;
export type Job = keyof typeof JOB_NUM;

export type JobRole = '방어' | '근접' | '기동' | '원거리' | '제어' | '지원';
/** needs: 기술을 쓰려면 꼭 있어야 하는 것 */
export const JOBS: Record<Job, { role: JobRole; needs: 'enemy' | 'troop' | 'none'; text: string; look: string }> = {
  탈꾼: { role: '근접', needs: 'enemy', text: '주위 3m 안의 적에게 돌면서 155% 피해를 줍니다.', look: '부채 두 장과 나무 가면' },
  뱃사공: { role: '기동', needs: 'enemy', text: '앞쪽 5m의 적 둘에게 110% 피해를 주고 3m 물러납니다.', look: '물갈퀴가 달린 삼각 노' },
  측량사: { role: '제어', needs: 'none', text: '앞쪽 5m 바닥에 4초간 45% 감속 구역을 긋습니다.', look: '다리가 긴 나무 컴퍼스' },
  지휘자: { role: '지원', needs: 'troop', text: '5초간 병사의 공격 속도를 20% 높입니다.', look: '지휘봉 두 자루와 주름 악보' },
  대장장이: { role: '근접', needs: 'enemy', text: '3m 안의 선두 적을 세 번 두드려 매번 65% 피해를 줍니다.', look: '납작한 금속 장갑' },
  잠수부: { role: '기동', needs: 'none', text: '앞으로 4m 잠행하며 0.5초 동안 포격에 맞지 않습니다.', look: '둥근 잠수통과 물갈퀴 신발' },
  관측원: { role: '원거리', needs: 'enemy', text: '앞쪽 10m의 가장 먼 적에게 0.8초 뒤 210% 피해를 줍니다.', look: '긴 눈금자와 렌즈' },
  전령: { role: '지원', needs: 'troop', text: '모든 병사를 4초간 35% 빠르게 합니다.', look: '여러 장 겹친 신호 깃발' },
  등대지기: { role: '방어', needs: 'none', text: '3초 동안 아군에게 떨어지는 포탄 셋을 가로챕니다.', look: '반사판 두 겹이 달린 등대 모자' },
  집배원: { role: '기동', needs: 'none', text: '앞으로 6m 달리며 지나친 적에게 80% 피해를 줍니다.', look: '외발 우편 수레' },
  불꽃지기: { role: '원거리', needs: 'enemy', text: '앞쪽 10m의 적 둘에게 4초간 초당 35% 피해를 줍니다.', look: '돌아가는 작은 구리 화로' },
  필경사: { role: '제어', needs: 'enemy', text: '앞쪽 8m의 적 셋에게 4초간 먹표를 찍습니다.', look: '삼각 잉크 접시와 갈대 펜' },
  목수: { role: '방어', needs: 'none', text: '2m 앞에 3초간 피해 320을 버티는 벽을 세웁니다. 벽은 적 둘을 막습니다.', look: '사다리 모양의 접이식 등짐' },
  곡예사: { role: '기동', needs: 'none', text: '앞으로 5m 뛰어 내린 자리 2m 안에 130% 피해를 줍니다.', look: '좌우 길이가 다른 균형 막대' },
  직조사: { role: '원거리', needs: 'enemy', text: '앞쪽 10m의 모든 적에게 80% 피해를 주고 0.5초 뒤 한 번 더 줍니다.', look: '발판으로 움직이는 베틀' },
  약사: { role: '지원', needs: 'none', text: '자신과 병사 가운데 가장 다친 둘을 140씩 회복합니다.', look: '초승달 약병을 꽂은 앞치마' },
  종지기: { role: '방어', needs: 'troop', text: '가장 앞선 병사 둘에게 4초간 보호막 150을 줍니다.', look: '나무 타종추와 작은 종' },
  나무꾼: { role: '근접', needs: 'enemy', text: '3m 안의 선두 적에게서 보호막을 200까지 떼고 140% 피해를 줍니다.', look: '두 갈래 끌과 넓은 나무 신발' },
  도예가: { role: '원거리', needs: 'enemy', text: '앞쪽 10m의 가장 가까운 적에게 120%, 그 주변 2m에 50% 피해를 줍니다.', look: '둥근 유약 단지' },
  제본사: { role: '제어', needs: 'enemy', text: '앞쪽 8m의 일반 적 둘의 발을 2초간 묶습니다.', look: '실을 뽑아내는 작은 종이 상자' },
  문지기: { role: '방어', needs: 'enemy', text: '앞쪽 8m의 일반 적 둘이 2초간 자신만 노리게 합니다.', look: '경첩이 달린 반원형 문짝' },
  조율사: { role: '제어', needs: 'enemy', text: '앞쪽 8m의 가장 가까운 일반 적이 공격을 처음부터 다시 준비하게 합니다. 큰 기술을 예고하는 보스에게는 무력화 25를 쌓습니다.', look: '고리 모양 소리굽쇠' },
  안내원: { role: '지원', needs: 'troop', text: '가장 다친 병사 셋을 100씩 회복합니다.', look: '접으면 부채가 되는 지도' },
  석공: { role: '근접', needs: 'enemy', text: '앞쪽 3m의 적에게 150% 피해를 주고 3초간 방어력을 10 낮춥니다.', look: '돌 쐐기 두 개를 실은 허리띠' },
  기수: { role: '기동', needs: 'none', text: '앞으로 4m 나아가고 지나온 길에 3초간 병사 60% 가속 구간을 남깁니다.', look: '세 갈래 깃발' },
  검표원: { role: '제어', needs: 'enemy', text: '앞쪽 8m의 일반 적 둘을 1.5초 멈춥니다. 보스에게는 무력화 25를 쌓습니다.', look: '작은 깃발과 둥근 표 집게' },
  수리공: { role: '지원', needs: 'none', text: '수선국의 체력을 85 복구합니다.', look: '작은 집 지붕을 닮은 수리 도구함' },
  인쇄공: { role: '근접', needs: 'enemy', text: '주위 3m 안의 적에게 120%, 먹표가 찍힌 적에게는 190% 피해를 줍니다.', look: '잉크통과 원통형 누름돌' },
  궁수: { role: '원거리', needs: 'enemy', text: '앞쪽 10m의 적 셋에게 각각 105% 피해를 줍니다.', look: '종이 살촉 묶음과 접이식 활' },
};

/** 역할마다 같은 세 번째 기술 마무리 */
export const ROLE_FINISH = {
  근접: { scale: 1.8, text: '주 대상에게 180% 추가타를 넣습니다.', hint: '주 대상 180% 추가타' },
  기동: { rangeM: 10, scale: 1.2, text: '앞쪽 10m의 가장 먼 적을 120%로 치고 기술을 쓴 자리로 돌아옵니다.', hint: '먼 적 120% 치고 복귀' },
  제어: { rangeM: 8, targets: 5, bonus: 0.25, ticks: 240, text: '주위 8m의 적 다섯이 4초간 피해를 25% 더 받습니다.', hint: '적 다섯 받는 피해 +25%' },
  지원: { fraction: 0.2, text: '자신과 모든 병사를 최대 체력의 20%만큼 회복합니다.', hint: '대원과 병사 20% 회복' },
  원거리: { radiusM: 2, scale: 1.1, text: '목표 주위 2m에 110% 피해를 더 줍니다.', hint: '목표 주위 110% 폭발' },
  방어: { targets: 2, fraction: 0.25, ticks: 300, text: '가장 앞선 병사 둘에게 5초간 최대 체력 25%의 보호막을 줍니다.', hint: '전열 보호막 25%' },
} as const;

export const EXTRA_KINDS = ['selfHeal', 'selfShield', 'selfDef', 'nextHit', 'baseRepair', 'command', 'frontHeal', 'farHeal', 'nearShield', 'benchHeal'] as const;
export type ExtraKind = (typeof EXTRA_KINDS)[number];
/** 작업반마다 붙는 작은 부가 효과. 기술이 성공하면 한 번 발동한다. */
export interface Extra {
  kind: ExtraKind;
  amount: number;
}
export const EXTRA_TICKS = { selfShield: 240, selfDef: 240, nearShield: 180 } as const;
export const extraText = (e: Extra): string =>
  ({
    selfHeal: `자신을 ${e.amount} 회복합니다.`,
    selfShield: `자신에게 4초간 보호막 ${e.amount}을 줍니다.`,
    selfDef: `4초간 자신의 방어력이 ${e.amount} 오릅니다.`,
    nextHit: `다음 기본 공격에 피해 ${e.amount}을 더합니다.`,
    baseRepair: `수선국의 체력을 ${e.amount} 복구합니다.`,
    command: `지휘력 ${e.amount}을 얻습니다.`,
    frontHeal: `가장 앞선 병사를 ${e.amount} 회복합니다.`,
    farHeal: `가장 먼 병사를 ${e.amount} 회복합니다.`,
    nearShield: `가까운 병사에게 3초간 보호막 ${e.amount}을 줍니다.`,
    benchHeal: `가장 다친 대기 대원을 ${e.amount} 회복합니다.`,
  })[e.kind];
