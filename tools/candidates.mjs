// 후보 표본을 다시 재고 reports/candidates.md 를 만든다: node tools/candidates.mjs [제작에 걸린 분]
import { readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';

process.chdir(new URL('..', import.meta.url).pathname);
const LIMIT = 0.2;
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
const load = (p) => server.ssrLoadModule(p);
const [{ loadCandidates, pickSamples, readExtra }, bench, { SKILLS, PROTO_ASSUMED }, { HEROES }] = await Promise.all(
  ['/prototypes/select.ts', '/prototypes/bench.ts', '/prototypes/skills.ts', '/src/data/heroes.ts'].map(load),
);
const { profileCandidate, profileHero, distances, group, SCENES, METRICS, hpPerCommand } = bench;

const all = loadCandidates();
const picks = pickSamples(all);
const jobOf = new Map(picks.map((c) => [c.id, c.profession]));
const t0 = performance.now();
const full = picks.map((c) => profileCandidate(c));
const heroes = HEROES.map(profileHero);
const benchMs = performance.now() - t0;
const bare = picks.filter((_, i) => i % 2 === 0).map((c) => profileCandidate(c, null));
const dist = distances([...full, ...heroes]);
const bareDist = distances([...full, ...bare, ...heroes]);
const groupsFull = group(full, LIMIT, dist);
const groupsBare = group(bare, LIMIT, bareDist);

// 코드 줄 수: prototypes/skills.ts 의 @직업 표시 사이
const lines = {};
let cur = null;
for (const l of readFileSync('prototypes/skills.ts', 'utf8').split('\n')) {
  const m = /^\s*\/\/ @(\S+)/.exec(l);
  if (m) cur = m[1] === '끝' ? null : m[1];
  else if (cur && l.trim()) lines[cur] = (lines[cur] ?? 0) + 1;
}
const code = (f) => readFileSync(f, 'utf8').split('\n').filter((l) => l.trim()).length;
const tests = (readFileSync('tests/unit/prototypes.test.ts', 'utf8').match(/\bit(\.each)?\(/g) ?? []).length;

const EXTRA = { selfHeal: '자신 회복', selfShield: '자신 보호막', selfDef: '자신 방어력', nextHit: '다음 공격', baseRepair: '기지 복구', command: '지휘력', frontHeal: '앞줄 회복', farHeal: '먼 병사 회복', nearShield: '가까운 병사 보호막', benchHeal: '대기 대원 회복' };
/** 받침에 맞춰 과/와를 붙인다. */
const and = (w) => w + ((w.charCodeAt(w.length - 1) - 0xac00) % 28 ? '과' : '와');
const nearest = (p) => heroes.filter((h) => h.role === p.role).map((h) => ({ h, d: bareDist(p, h) })).sort((a, b) => a.d - b.d)[0];
const what = (p) => {
  const best = {};
  for (const v of SCENES) for (const m of METRICS) if (Math.abs(p.base[v][m]) > Math.abs(best[m] ?? 0)) best[m] = p.base[v][m];
  return METRICS.filter((m) => Math.abs(best[m] ?? 0) >= 0.5).map((m) => `${m} ${+best[m].toFixed(1)}`).join(', ') || '잰 차이 없음';
};

// 부가 효과를 뺀 직업 묶음마다 하나만 남긴다.
const verdicts = groupsBare.map((g) => {
  const jobs = g.map((p) => ({ p, job: jobOf.get(p.id), near: nearest(p) }));
  const usable = jobs.filter((j) => !SKILLS[j.job].missing);
  if (!usable.length) return { jobs, verdict: '보류', keep: null, why: jobs.map((j) => SKILLS[j.job].missing).join(' / ') };
  const clash = usable.filter((j) => j.near.d <= LIMIT).sort((a, b) => a.near.d - b.near.d)[0];
  if (clash) return { jobs, verdict: '합치기', keep: null, into: clash.near.h.name, why: `기존 ${and(clash.near.h.name)} 차이 ${clash.near.d.toFixed(2)}` };
  // 기존 대원과 가장 먼 직업을 남긴다.
  const keep = [...usable].sort((a, b) => b.near.d - a.near.d || (a.p.id < b.p.id ? -1 : 1))[0];
  return { jobs, verdict: '남기기', keep, why: `가장 가까운 기존 대원 ${and(keep.near.h.name)} 차이 ${keep.near.d.toFixed(2)}` };
});
const kept = verdicts.filter((v) => v.keep);
const status = new Map();
for (const v of verdicts) for (const j of v.jobs) for (const c of picks.filter((x) => x.profession === j.job)) {
  const held = SKILLS[j.job].missing;
  status.set(c.id, held ? '보류' : v.keep && c.id === v.keep.p.id ? '**남기기**' : v.keep ? `합치기 → ${v.keep.p.id}` : `합치기 → 기존 ${v.into}`);
}
const tally = (k) => [...status.values()].filter((v) => v.includes(k)).length;
const pairGap = picks.filter((_, i) => i % 2 === 0).map((c, i) => ({ job: c.profession, d: dist(full[2 * i], full[2 * i + 1]), cmd: [picks[2 * i], picks[2 * i + 1]].some((x) => readExtra(x.effect).kind === 'command') }));
const same = pairGap.filter((v) => v.d <= LIMIT);
const needs = {};
for (const [job, v] of Object.entries(SKILLS)) for (const n of v.needs) (needs[n] ??= []).push(job);
const minutes = process.argv[2];
const row = (...c) => `| ${c.join(' | ')} |`;

const md = `# 후보 60명 표본 제작과 선별

\`data/candidates.json\` 의 1,315명에서 직업마다 2명씩 60명을 골라 규칙을 실제로 만들고 같은 장면에서 쟀다. 이 파일은 \`node tools/candidates.mjs\` 가 만든다. 게임에는 들어가지 않는다.

## 결론

| 항목 | 값 |
|---|---|
| 60명이 주는 서로 다른 경험 (차이 ${LIMIT} 이하를 한 묶음) | **${groupsFull.length}묶음** |
| 반 부가 효과를 빼고 본 30개 직업 | **${groupsBare.length}묶음** |
| 남기기 / 합치기 / 보류 | **${tally('남기기')}명** / ${tally('합치기')}명 / ${tally('보류')}명 |

- 같은 직업의 두 후보는 30쌍 가운데 ${same.length}쌍이 한 묶음이다. 부가 효과의 수치가 작아 반이 달라도 다르게 느껴지기 어렵다.
- 벌어진 ${30 - same.length}쌍(${pairGap.filter((v) => v.d > LIMIT).map((v) => v.job).join(', ')})은 ${pairGap.filter((v) => v.d > LIMIT).every((v) => v.cmd) ? '모두 한쪽이 지휘력을 준다' : '부가 효과 차이가 컸다'}. 지휘력 1점은 방패병 체력 ${hpPerCommand().toFixed(0)}의 값어치라서 다른 부가 효과보다 훨씬 세다. 쓰기로 한다면 수치부터 낮춰야 한다.
- 따라서 1,315명은 사실상 직업 기술 30개에 작은 부가 효과와 공통 마무리 6종을 붙인 조합이다. 남긴 후보도 전용 마무리를 새로 써야 기존 대원만큼 구별된다.

## 고른 기준

1. 파일에 나온 직업 순서대로 본다.
2. 그때까지 가장 적게 뽑힌 부가 효과를 가진 후보를 먼저 고르고, 같으면 ID가 빠른 쪽을 고른다.
3. 같은 직업의 두 번째는 첫 번째와 부가 효과 종류가 달라야 한다.

부가 효과는 10종이며 각각 6명씩 나왔다.

## 잰 방법

장면 ${SCENES.length}개(${SCENES.join(', ')})를 5초씩 기술 없이 한 번, 기술을 쓰고 한 번 돌려 차이를 뺐다. 기본 기술과 세 번째 마무리를 따로 쟀다. 적은 쓰러지지 않게 체력을 높였다. 지표는 ${METRICS.join(', ')}다.

피해 감소·회복·기지·지휘력은 체력으로 바꿔 같은 자로 재고 나머지는 저마다의 최댓값으로 나눴다. 모든 장면과 지표에서 **가장 크게 벌어진 값**이 두 후보의 차이다. 역할이 같고 묶음 안 모든 쌍의 차이가 ${LIMIT} 이하면 한 묶음으로 본다. 효과의 방향이 반대면 차이가 1을 넘을 수 있다. 기준값 ${LIMIT}는 문서에 없어 새로 정했다.

| 기준값 | ${[0.1, 0.15, 0.2, 0.25, 0.3].join(' | ')} |
|---|---|---|---|---|---|
| 60명의 묶음 수 | ${[0.1, 0.15, 0.2, 0.25, 0.3].map((v) => group(full, v, dist).length).join(' | ')} |

## 직업 묶음과 제안

| 직업 묶음 | 역할 | 제안 | 이유 | 대표의 기본 기술 측정값 (장면 중 최대) |
|---|---|---|---|---|
${verdicts.map((v) => row(v.jobs.map((j) => (v.keep === j ? `**${j.job}**` : j.job)).join(', '), v.jobs[0].p.role, v.verdict, v.why, what((v.keep ?? v.jobs[0]).p))).join('\n')}

합치거나 보류한 ID는 다시 쓰지 않는다. 새 캐릭터에는 새 ID를 준다. 원본 명단은 고치지 않았고 이 표는 제안이다.

## 60명

| ID | 이름 | 직업 | 부가 효과 | 제안 |
|---|---|---|---|---|
${picks.map((c) => { const e = readExtra(c.effect); return row(c.id, c.name, c.profession, `${EXTRA[e.kind]} ${e.amount}`, status.get(c.id)); }).join('\n')}

## 비용

### 실제로 잰 것

| 항목 | 값 |
|---|---|
| 만든 규칙 | 직업 기술 30개(이 가운데 ${Object.values(SKILLS).filter((v) => v.missing).length}개는 일부 또는 전부 효과 없음), 부가 효과 10종, 공통 마무리 6종 |
| 직업 기술 코드 | 합계 ${Object.values(lines).reduce((a, b) => a + b, 0)}줄, 직업당 ${Math.min(...Object.values(lines))}~${Math.max(...Object.values(lines))}줄 |
| 나머지 프로토타입 코드 | ${code('prototypes/lab.ts') + code('prototypes/cast.ts') + code('prototypes/bench.ts') + code('prototypes/select.ts')}줄 (엔진 보완, 부가 효과, 측정, 고르기) |
| 시험 | \`tests/unit/prototypes.test.ts\` 의 시험 블록 ${tests}개 |
| 측정 실행 | 60명과 기존 15명, 장면 ${SCENES.length}개에 ${(benchMs / 1000).toFixed(1)}초 |
${minutes ? `| 제작에 걸린 시간 | Claude 가 코드·시험·측정을 만든 경과 시간 약 ${minutes}분. 사람의 작업 시간이 아니다 |\n` : ''}
| 새로 필요했던 엔진 개념 | 쓰는 직업 |
|---|---|
${Object.entries(needs).map(([n, j]) => row(n, j.join(', '))).join('\n')}

| 직업 | 코드 줄 | 직업 | 코드 줄 | 직업 | 코드 줄 |
|---|---|---|---|---|---|
${Array.from({ length: 10 }, (_, i) => row(...Object.entries(lines).slice(i * 3, i * 3 + 3).flat())).join('\n')}

### 추정

- 남긴 ${kept.length}명을 게임에 넣으려면 규칙을 \`src/core\` 로 옮기는 일 말고도 몸통과 움직이는 부품 그림, 초상, 기술 연출, 소리, 전용 마무리, 설명 문구가 한 명씩 필요하다. 그림 쪽 일이 규칙보다 클 것으로 보지만 재지 않았다.
- 새 엔진 개념이 필요 없는 직업(${Object.entries(SKILLS).filter(([, v]) => !v.needs.length).length}개)이 먼저 만들기 쉽다.

### 재지 않은 것

- 그림, 소리, 연출 제작. 60명 모두 만들지 않았다.
- 사람이 조작했을 때의 느낌과 연계 난이도. 묶음은 계산 결과만 보고 나눴다.
- 사람이 만들 때 드는 시간.

## 못 만든 부분

${Object.entries(SKILLS).filter(([, v]) => v.missing).map(([job, v]) => `- ${job}: ${v.missing}.`).join('\n')}

## 문서에 없어 정한 값

- 근접 기술의 사거리 ${PROTO_ASSUMED.meleeM}m, 원거리 ${PROTO_ASSUMED.rangedM}m, 제어와 도발 ${PROTO_ASSUMED.controlM}m, 뱃사공이 치는 거리 ${PROTO_ASSUMED.retreatRangeM}m, 주변 피해 반경 ${PROTO_ASSUMED.splashM}m.
- 잠수부의 회피는 ${PROTO_ASSUMED.evadeTicks / 60}초, 직조사의 되돌아오는 타격은 ${PROTO_ASSUMED.weaveReturnTicks / 60}초 뒤, 기수의 가속은 톱니비와 같은 ${PROTO_ASSUMED.bannerBonus * 100}%.
- 목수의 벽은 ${PROTO_ASSUMED.barrierAheadM}m 앞에 세우며 체력 320인 방패병처럼 적 둘을 막는다.
- 기동 마무리는 앞쪽 ${PROTO_ASSUMED.farStrikeM}m 안에서 가장 먼 적을 친다. 방어 마무리의 전열은 앞선 병사 ${PROTO_ASSUMED.frontCount}명이다.
- 능력치는 역할 기본값을 썼다.
`;
writeFileSync('reports/candidates.md', md);
await server.close();
console.log(md.slice(0, 900));
