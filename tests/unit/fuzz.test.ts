import { describe, expect, it } from 'vitest';
import { stepBattle } from '../../src/core/battle';
import { type BattleState, type Commands, createBattle, type Slot } from '../../src/core/state';
import type { SoldierKind } from '../../src/data/battleData';
import { HEROES } from '../../src/data/heroes';
import { buildBattle, noTraining, type Party, STAGES } from '../../src/data/stages';

/** 같은 씨앗이면 늘 같은 순서를 내는 난수 */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function randomCommands(r: () => number, held: Commands['move']): Commands {
  const kinds: SoldierKind[] = ['shield', 'ranged', 'siege'];
  return {
    move: r() < 0.03 ? ((Math.floor(r() * 3) - 1) as Commands['move']) : held,
    swap: r() < 0.06 ? (Math.floor(r() * 3) as Slot) : null,
    skill: r() < 0.1,
    summon: r() < 0.08 ? [kinds[Math.floor(r() * 3)]!] : [],
  };
}
/** 어떤 조작에서도 깨지면 안 되는 성질 */
function broken(s: BattleState): string | null {
  const d = s.data;
  const num = (v: number, lo: number, hi: number) => Number.isFinite(v) && v >= lo - 1e-9 && v <= hi + 1e-9;
  if (!num(s.heroX, 0, 100)) return `대원 위치 ${s.heroX}`;
  if (!num(s.command, 0, 100)) return `지휘력 ${s.command}`;
  if (!num(s.baseHp, 0, d.base.hp)) return `기지 ${s.baseHp}`;
  if (!num(s.cutterHp, 0, d.cutter.hp)) return `재단기 ${s.cutterHp}`;
  if (s.cutterLocked && s.cutterHp !== d.cutter.hp) return '잠긴 재단기가 피해를 입음';
  if (s.soldiers.filter((u) => u.wallUntil === undefined).length > 12) return `병사 ${s.soldiers.length}`;
  s.heroes.forEach((h, i) => {
    if (!num(h.hp, 0, d.heroes[i as Slot].hp)) throw new Error(`대원 체력 ${h.hp}`);
  });
  if (s.active !== null && s.heroes[s.active].hp <= 0) return '쓰러진 대원이 서 있음';
  for (const u of s.soldiers) if (!num(u.hp, 0.0001, u.maxHp) || !num(u.x, 0, 100) || u.shield.amount < 0) return `병사 ${JSON.stringify(u)}`;
  for (const e of s.enemies) if (!num(e.hp, 0.0001, e.maxHp) || !num(e.x, -1, 101) || e.shield.amount < 0) return `적 ${JSON.stringify(e)}`;
  const ids = [...s.soldiers, ...s.enemies].map((v) => v.id);
  if (new Set(ids).size !== ids.length) return '유닛 번호 중복';
  if (s.pending.length) return '적용되지 않은 피해';
  return null;
}

describe('무작위 조작', () => {
  const runs = Array.from({ length: 180 }, (_, i) => i + 1);
  it(`아홉 골목에서 ${runs.length}판을 아무렇게나 조작해도 상태가 깨지지 않는다`, () => {
    const used = new Set<string>();
    const ends = new Set<string>();
    for (const seed of runs) {
      const r = rng(seed);
      const pool = HEROES.map((h) => h.def.id);
      // 판마다 한 명은 차례대로 넣어 모든 대원이 적어도 한 번 나오게 한다.
      const must = pool.splice((seed - 1) % pool.length, 1)[0]!;
      const party = [must, ...[0, 1].map(() => pool.splice(Math.floor(r() * pool.length), 1)[0]!)] as unknown as Party;
      const stage = STAGES[seed % STAGES.length]!.id;
      const data = buildBattle(stage, party, noTraining());
      const frozen = JSON.stringify(data);
      const s = createBattle(data);
      let held: Commands['move'] = 0;
      let bosses = 0;
      let guard = 0;
      while (s.outcome === 'running' && guard++ < 20000) {
        const c = randomCommands(r, held);
        held = c.move;
        // 앞으로 나가는 쪽을 조금 더 골라 보스까지 자주 닿게 한다.
        if (held === 0 && r() < 0.02) held = 1;
        stepBattle(s, c);
        bosses += s.events.filter((e) => e.type === 'bossSpawn').length;
        const why = broken(s);
        if (why) throw new Error(`씨앗 ${seed} ${stage} ${party.join()} ${s.tick}틱: ${why}`);
      }
      expect(s.outcome).not.toBe('running');
      expect(bosses).toBeLessThanOrEqual(1);
      expect(JSON.stringify(data)).toBe(frozen);
      for (const id of party) used.add(id);
      ends.add(`${s.outcome}/${s.loseReason ?? ''}`);
    }
    expect(used.size).toBe(HEROES.length);
    expect(ends.size).toBeGreaterThan(1);
  }, 120000);

  it('같은 조작이면 결과가 똑같다', () => {
    const play = () => {
      const r = rng(77);
      const s = createBattle(buildBattle('3-3', ['NF-050-01', 'NF-071-01', 'NF-036-01'], noTraining()));
      while (s.outcome === 'running' && s.tick < 6000) stepBattle(s, randomCommands(r, 1));
      const { data, ...rest } = s;
      return JSON.stringify(rest);
    };
    expect(play()).toBe(play());
  });
});
