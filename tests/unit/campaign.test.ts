import { describe, expect, it } from 'vitest';
import { stepBattle } from '../../src/core/battle';
import { type BattleState, createBattle } from '../../src/core/state';
import { HEROES, STARTERS } from '../../src/data/heroes';
import { buildBattle, type Party, STAGES } from '../../src/data/stages';
import { playBot, slowBot } from './bot';

function run(stageId: string, party: Party, policy: (s: BattleState) => ReturnType<typeof playBot>) {
  const s = createBattle(buildBattle(stageId, party));
  let bosses = 0;
  while (s.outcome === 'running') {
    stepBattle(s, policy(s));
    bosses += s.events.filter((e) => e.type === 'bossSpawn').length;
  }
  return { s, bosses };
}
const starters = STARTERS as unknown as Party;

describe('초기 세 명, 훈련 없이 완주', () => {
  for (const stage of STAGES)
    it(`${stage.id} ${stage.name}`, () => {
      const rows = [1, 12, 24, 36].map((every) => {
        const { s, bosses } = run(stage.id, starters, every === 1 ? playBot : slowBot(every));
        expect(bosses).toBe(1);
        return { 반응: `${Math.round((every / 60) * 1000)}ms`, 결과: s.outcome, 초: Math.round(s.tick / 60), 기지: s.baseHp, 쓰러짐: s.loseReason };
      });
      console.log(stage.id, stage.name, stage.boss, rows.map((r) => `${r.반응} ${r.결과 === 'won' ? '승' : `패(${r.쓰러짐})`} ${r.초}초 기지${r.기지}`).join(' | '));
      expect(rows[0]!.결과).toBe('won');
    });
});

it('모든 대원이 실제 전투에서 오류 없이 기술과 마무리를 쓴다', () => {
  const third = new Set<string>();
  for (let i = 0; i < HEROES.length; i++)
    for (const rest of [[0, 1], [2, 1], [0, 2]] as const) {
      const party = [...new Set([HEROES[rest[0]]!, HEROES[rest[1]]!, HEROES[i]!].map((h) => h.def.id))];
      if (party.length < 3) continue;
      const s = createBattle(buildBattle('3-1', party as unknown as Party));
      while (s.outcome === 'running') {
        stepBattle(s, playBot(s));
        for (const e of s.events) if (e.type === 'finisher') third.add(s.data.heroes[e.slot].id);
        for (const e of s.enemies) if (!Number.isFinite(e.x) || !Number.isFinite(e.hp)) throw new Error('잘못된 값');
      }
    }
  expect(HEROES.filter((h) => !third.has(h.def.id)).map((h) => h.def.name)).toEqual([]);
}, 120000);
