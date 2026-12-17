import { readFileSync } from 'node:fs';
import type { Role } from '../src/data/heroes';

export interface Candidate {
  id: string;
  team: string;
  name: string;
  role: Role;
  skill: string;
  effect: string;
  cooldownSeconds: number;
  finisher: string;
  silhouette: string;
  profession: string;
}
export const EXTRA_KINDS = ['selfHeal', 'selfShield', 'selfDef', 'nextHit', 'baseRepair', 'command', 'frontHeal', 'farHeal', 'nearShield', 'benchHeal'] as const;
export type ExtraKind = (typeof EXTRA_KINDS)[number];
export interface Extra {
  kind: ExtraKind;
  amount: number;
}

const EXTRA_TEXT: readonly [ExtraKind, RegExp][] = [
  ['selfHeal', /자신의 체력 (\d+) 회복\.$/],
  ['selfShield', /자신에게 4초간 보호막 (\d+) 부여\.$/],
  ['selfDef', /자신에게 4초간 방어력 (\d+) 추가\.$/],
  ['nextHit', /다음 기본 공격에 피해 (\d+) 추가\.$/],
  ['baseRepair', /아군 기지의 체력 (\d+) 복구\.$/],
  ['command', /지휘력 (\d+) 획득\.$/],
  ['frontHeal', /전열 병사 한 명의 체력 (\d+) 회복\.$/],
  ['farHeal', /가장 먼 아군 병사의 체력 (\d+) 회복\.$/],
  ['nearShield', /가까운 병사 한 명에게 3초간 보호막 (\d+) 부여\.$/],
  ['benchHeal', /대기 중인 생존 영웅 한 명의 체력 (\d+) 회복\.$/],
];
/** 문장 끝의 반 부가 효과를 읽는다. 모르는 문장은 거부한다. */
export function readExtra(effect: string): Extra {
  for (const [kind, re] of EXTRA_TEXT) {
    const m = re.exec(effect);
    if (m) return { kind, amount: Number(m[1]) };
  }
  throw new Error(`알 수 없는 부가 효과: ${effect}`);
}

export const loadCandidates = (): Candidate[] => JSON.parse(readFileSync('data/candidates.json', 'utf8')) as Candidate[];

/**
 * 파일에 나온 직업 순서대로 둘씩 고른다. 그때까지 가장 적게 뽑힌 부가 효과를 가진 후보를 먼저,
 * 같으면 ID 가 빠른 쪽을 고른다. 한 직업 안에서는 부가 효과가 겹치지 않는다.
 */
export function pickSamples(all: readonly Candidate[]): Candidate[] {
  const used = new Map<ExtraKind, number>();
  const count = (c: Candidate) => used.get(readExtra(c.effect).kind) ?? 0;
  const out: Candidate[] = [];
  for (const job of new Set(all.map((c) => c.profession))) {
    const taken = new Set<ExtraKind>();
    for (let i = 0; i < 2; i++) {
      const pool = all.filter((c) => c.profession === job && !taken.has(readExtra(c.effect).kind));
      const best = pool.reduce((a, b) => (count(b) < count(a) || (count(b) === count(a) && b.id < a.id) ? b : a));
      const { kind } = readExtra(best.effect);
      taken.add(kind);
      used.set(kind, (used.get(kind) ?? 0) + 1);
      out.push(best);
    }
  }
  return out;
}
