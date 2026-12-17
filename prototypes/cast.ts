import { grantShield, healHero, healSoldier } from '../src/core/combat';
import type { BattleState, Slot, Soldier } from '../src/core/state';
import type { Lab } from './lab';
import { type Candidate, type Extra, type ExtraKind, readExtra } from './select';
import { type Cast, FINISHERS, front, SKILLS } from './skills';

const hurtBench = (s: BattleState, slot: Slot) =>
  s.heroes.filter((h) => h.slot !== slot && h.hp > 0).sort((a, b) => a.hp / s.data.heroes[a.slot].hp - b.hp / s.data.heroes[b.slot].hp || a.slot - b.slot)[0];
const byGap = (s: BattleState, far: boolean): Soldier | undefined =>
  [...s.soldiers].sort((a, b) => (far ? -1 : 1) * (Math.abs(a.x - s.heroX) - Math.abs(b.x - s.heroX)) || a.id - b.id)[0];

/** 반(team)마다 붙는 작은 부가 효과 */
export const EXTRAS: Record<ExtraKind, (lab: Lab, amount: number) => void> = {
  selfHeal: ({ s, slot }, n) => healHero(s, slot, n),
  selfShield: ({ s, slot }, n) => grantShield(s, s.heroes[slot], n, 240),
  // 여울틀의 보호 구역을 나눠 받는 몫 없이 써서 방어력만 올린다.
  selfDef: ({ s, slot }, n) => void s.guards.push({ slot, x: s.heroX, radiusM: 0, until: s.tick + 240, share: 0, left: 1, defBonus: n }),
  nextHit: (lab, n) => void (lab.nextHitBonus = Math.max(lab.nextHitBonus, n)),
  baseRepair: ({ s }, n) => void (s.baseHp = Math.min(s.data.base.hp, s.baseHp + n)),
  command: ({ s }, n) => void (s.command = Math.min(s.data.command.cap, s.command + n)),
  frontHeal: ({ s }, n) => {
    const u = front(s, 1)[0];
    if (u) healSoldier(s, u, n);
  },
  farHeal: ({ s }, n) => {
    const u = byGap(s, true);
    if (u) healSoldier(s, u, n);
  },
  nearShield: ({ s }, n) => {
    const u = byGap(s, false);
    if (u) grantShield(s, u, n, 180);
  },
  benchHeal: ({ s, slot }, n) => {
    const h = hurtBench(s, slot);
    if (h) healHero(s, h.slot, n);
  },
};

/** 기본 기술 → 부가 효과 → (세 번째면) 역할 마무리. 쓸 대상이 없으면 아무 일도 하지 않는다. */
export function castCandidate(lab: Lab, c: Candidate, third: boolean, extra: Extra | null = readExtra(c.effect)): boolean {
  const { s } = lab;
  const skill = SKILLS[c.profession];
  const finish = FINISHERS[c.role];
  if (!skill || !finish) throw new Error(`규칙이 없습니다: ${c.profession} / ${c.role}`);
  const fromX = s.heroX;
  const cast: Cast = { lab, s, atk: s.data.heroes[lab.slot].atk, main: undefined };
  if (!skill.cast(cast)) return false;
  if (extra) EXTRAS[extra.kind](lab, extra.amount);
  if (third) finish(cast, fromX);
  return true;
}
