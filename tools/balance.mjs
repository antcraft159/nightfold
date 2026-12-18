// 대원마다 같은 동료 둘과 세 골목을 자동 조작으로 돌려 세기를 잰다: node tools/balance.mjs
// 점수는 승리까지 걸린 초(낮을수록 강함). 지면 제한 시간에 벌점을 더한다.
import { createServer } from 'vite';

process.chdir(new URL('..', import.meta.url).pathname);
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
const load = (p) => server.ssrLoadModule(p);
const [{ HEROES, STARTERS, CORE_COUNT }, { CRAFTS }, { buildBattle }, { createBattle }, { stepBattle }, { playBot }] = await Promise.all(
  ['/src/data/heroes.ts', '/src/data/crafts.ts', '/src/data/stages.ts', '/src/core/state.ts', '/src/core/battle.ts', '/tests/unit/bot.ts'].map(load),
);
const STAGES = ['1-2', '2-2', '3-2'];
function score(id) {
  const mates = STARTERS.filter((v) => v !== id).slice(0, 2);
  let sec = 0, base = 0, lost = 0;
  for (const stage of STAGES) {
    const s = createBattle(buildBattle(stage, [id, mates[0], mates[1]]));
    while (s.outcome === 'running') stepBattle(s, playBot(s));
    sec += s.tick / 60 + (s.outcome === 'won' ? 0 : 120);
    base += s.baseHp / s.data.base.hp;
    lost += s.outcome === 'won' ? 0 : 1;
  }
  return { sec: sec / STAGES.length, base: base / STAGES.length, lost };
}
const rows = HEROES.map((h, i) => {
  const c = CRAFTS.find((v) => v.id === h.def.id);
  const k = h.def.skill;
  return { name: h.def.name, role: h.def.role, group: i < CORE_COUNT ? '개별' : c ? '새 대원' : '합류', form: k.kind === 'craft' ? k.form : '', effect: k.kind === 'craft' ? k.effect : '', ...score(h.def.id) };
});
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const sd = (a) => Math.sqrt(mean(a.map((v) => (v - mean(a)) ** 2)));
const line = (label, list) => `${label.padEnd(10)} ${String(list.length).padStart(3)}명  평균 ${mean(list.map((r) => r.sec)).toFixed(1)}초  편차 ${sd(list.map((r) => r.sec)).toFixed(1)}  기지 ${(mean(list.map((r) => r.base)) * 100).toFixed(0)}%  패 ${list.reduce((n, r) => n + r.lost, 0)}`;
for (const g of ['개별', '합류', '새 대원']) console.log(line(g, rows.filter((r) => r.group === g)));
const crafted = rows.filter((r) => r.form);
console.log('\n형태별');
for (const f of [...new Set(crafted.map((r) => r.form))]) console.log(line(f, crafted.filter((r) => r.form === f)));
console.log('\n효과별');
for (const e of [...new Set(crafted.map((r) => r.effect))]) console.log(line(e, crafted.filter((r) => r.effect === e)));
console.log('\n역할별(전체)');
for (const role of [...new Set(rows.map((r) => r.role))]) console.log(line(role, rows.filter((r) => r.role === role)));
const sorted = [...crafted].sort((a, b) => a.sec - b.sec);
console.log('\n가장 강한 여섯:', sorted.slice(0, 6).map((r) => `${r.name} ${r.sec.toFixed(0)}`).join(', '));
console.log('가장 약한 여섯:', sorted.slice(-6).map((r) => `${r.name} ${r.sec.toFixed(0)}${r.lost ? ` (패 ${r.lost})` : ''}`).join(', '));
await server.close();
