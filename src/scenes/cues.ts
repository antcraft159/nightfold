import type { Cue } from '../audio/Sound';
import type { SkillKind } from '../data/battleData';
import type { JobRole } from '../data/jobs';

/** 평면 화면과 입체 화면이 함께 쓰는 소리·문구 표 */
export const SKILL_CUE: Record<SkillKind, Cue> = {
  inkLane: 'ruler', dash: 'dash', press: 'press', tent: 'cloth', stitch: 'cloth', snipe: 'snap', wick: 'chime', halt: 'snap',
  guard: 'cloth', leap: 'dash', ash: 'cloth', pry: 'press', delay: 'ruler', husk: 'chime', types: 'ruler', job: 'snap', craft: 'snap',
};
export const ROLE_CUE: Record<JobRole, Cue> = { 방어: 'cloth', 근접: 'press', 기동: 'dash', 원거리: 'snap', 제어: 'ruler', 지원: 'chime' };
export const AURA_TEXT = { haste: '공격 속도 +20%', intercept: '포탄 가로채기', evade: '잠행', taunt: '도발', vuln: '피해 +25%', wall: '덧댄 대들보' } as const;
