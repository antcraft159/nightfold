import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { applyResult, assignParty, isRecruitOpen, isStageOpen, newProgress, parseProgress, type Progress, train } from '../../src/core/progress';
import { SaveStore } from '../../src/data/saveStore';
import { CORE_COUNT, HEROES } from '../../src/data/heroes';
import { STAGES } from '../../src/data/stages';

let n = 0;
const win = (p: Progress, stageId: string, baseFraction = 1, resultId = `r${n++}`) => applyResult(p, { resultId, stageId, won: true, baseFraction });

describe('보상과 성장', () => {
  it('다음 저장에서 깨질 만큼 큰 값은 처음부터 거절한다', () => {
    for (const key of ['points', 'revision'] as const) {
      expect(() => parseProgress({ ...newProgress(), [key]: Number.MAX_SAFE_INTEGER })).toThrow();
      expect(parseProgress({ ...newProgress(), [key]: 1000 })[key]).toBe(1000);
    }
  });
  it('첫 승리는 대원과 3점, 같은 결과를 다시 넣어도 한 번만 준다', () => {
    const a = win(newProgress(), '1-1', 1, 'same');
    expect(a.gain).toMatchObject({ points: 3, heroId: 'NF-022-01', openedStage: '1-2' });
    const b = win(a.progress, '1-1', 1, 'same');
    expect([b.gain, b.progress]).toEqual([null, a.progress]);
    expect(win(a.progress, '1-1').gain).toMatchObject({ points: 1, heroId: 'NF-005-11', openedStage: null });
  });
  it('지면 아무것도 얻지 못하고 잠긴 골목의 결과는 받지 않는다', () => {
    const p = newProgress();
    expect(applyResult(p, { resultId: 'x', stageId: '1-1', won: false, baseFraction: 0 }).progress).toMatchObject({ points: 0, cleared: [] });
    expect(isStageOpen(p, '1-2')).toBe(false);
    expect(win(p, '1-2').gain).toBeNull();
  });
  it('보스는 첫 승리가 아니라 기지 50% 이상인 다음 승리에 합류한다', () => {
    let p = newProgress();
    for (const id of ['1-1', '1-2']) p = win(p, id).progress;
    const first = win(p, '1-3');
    expect([first.gain?.heroId, first.gain?.recruitId, isRecruitOpen(first.progress, '1-3')]).toEqual(['NF-036-01', null, true]);
    const weak = win(first.progress, '1-3', 0.49);
    expect([weak.gain?.recruitId, weak.gain?.recruitMissed]).toEqual([null, true]);
    const ok = win(weak.progress, '1-3', 0.5);
    expect([ok.gain?.recruitId, isRecruitOpen(ok.progress, '1-3')]).toEqual(['NF-083-01', false]);
    expect(win(ok.progress, '1-3').gain?.recruitId).toBeNull();
  });
  it('아홉 골목과 세 영입을 마치면 개별 대원 15명이 모이고, 재도전 세 번으로 아홉이 더 합류한다', () => {
    let p = newProgress();
    for (const s of STAGES) p = win(p, s.id).progress;
    for (const s of STAGES) if (s.recruitId) p = win(p, s.id).progress;
    expect([p.unlocked.length, new Set(p.unlocked).size, p.points]).toEqual([24, 24, 30]);
    expect(HEROES.slice(0, CORE_COUNT).every((h) => p.unlocked.includes(h.def.id))).toBe(true);
    expect(parseProgress(structuredClone(p))).toEqual(p);
  });
  it('훈련은 3점, 5단계까지. 편성은 보유 대원만, 같은 대원이면 자리를 바꾼다', () => {
    let p: Progress = { ...newProgress(), points: 17 };
    for (let i = 0; i < 7; i++) p = train(p, '근접');
    expect([p.training.근접, p.points]).toEqual([5, 2]);
    expect(train(p, '방어')).toBe(p);
    expect(assignParty(p, 0, 'NF-022-01')).toBe(p);
    expect(assignParty(p, 0, 'NF-015-01').party).toEqual(['NF-015-01', 'NF-008-01', 'NF-001-01']);
  });
  it('어긋난 기록은 이유와 함께 거부한다', () => {
    const p = newProgress();
    for (const [change, why] of [
      [{ points: -1 }, '훈련점'],
      [{ party: ['NF-001-01', 'NF-008-01', 'NF-022-01'] }, '편성'],
      [{ party: ['NF-001-01', 'NF-001-01', 'NF-008-01'] }, '중복'],
      [{ unlocked: [...p.unlocked, 'NF-095-01'] }, '백지감독'],
      [{ cleared: ['1-3'] }, '순서'],
      [{ schemaVersion: 2 }, '새로운 버전'],
    ] as const)
      expect(() => parseProgress({ ...p, ...change })).toThrow(why);
  });
});

describe('IndexedDB 저장', () => {
  const put = async (f: IDBFactory, key: string, value: unknown) => {
    const db = await new Promise<IDBDatabase>((ok) => {
      const r = f.open('nightfold', 1);
      r.onsuccess = () => ok(r.result);
    });
    await new Promise<void>((ok) => {
      const tx = db.transaction('slots', 'readwrite');
      tx.objectStore('slots').put(value, key);
      tx.oncomplete = () => ok();
    });
    db.close();
  };
  it('저장한 뒤 다시 열면 그대로 이어진다', async () => {
    const f = new IDBFactory();
    const r = await new SaveStore('nightfold', f).save(win(newProgress(), '1-1').progress);
    if (r.status !== 'saved') throw new Error(r.status);
    expect(r.progress.revision).toBe(1);
    expect(await new SaveStore('nightfold', f).load()).toEqual({ status: 'ok', progress: r.progress });
  });
  it('현재 기록이 깨지면 직전 정상 기록을 내놓고, 깨진 기록이 백업을 밀어내지 않는다', async () => {
    const f = new IDBFactory();
    const store = new SaveStore('nightfold', f);
    const a = await store.save(newProgress());
    if (a.status !== 'saved') throw new Error();
    await store.save(win(a.progress, '1-1').progress);
    await put(f, 'current', { schemaVersion: 1, points: 'x' });
    const broken = await store.load();
    expect(broken).toMatchObject({ status: 'corrupt', backup: { revision: 1 } });
    if (broken.status !== 'corrupt') throw new Error();
    await store.save(broken.backup!, true);
    expect(await store.load()).toMatchObject({ status: 'ok', progress: { revision: 2 } });
  });
  it('다른 탭이 먼저 저장했으면 덮어쓰지 않고 알린다', async () => {
    const f = new IDBFactory();
    const [tab1, tab2] = [new SaveStore('nightfold', f), new SaveStore('nightfold', f)];
    const seen = newProgress();
    await tab1.save({ ...seen, points: 9 });
    expect(await tab2.save(seen)).toMatchObject({ status: 'conflict', other: { points: 9 } });
    expect(await tab1.load()).toMatchObject({ progress: { points: 9 } });
    expect(await tab2.save(seen, true)).toMatchObject({ status: 'saved', progress: { revision: 2, points: 0 } });
  });
  it('쓰는 도중 끊기면 이전 기록이 남는다', async () => {
    const f = new IDBFactory();
    const store = new SaveStore('nightfold', f);
    const a = await store.save({ ...newProgress(), points: 5 });
    if (a.status !== 'saved') throw new Error();
    // 복제할 수 없는 값이라 put 이 실패하고 트랜잭션이 취소된다.
    const r = await store.save({ ...a.progress, points: 6, results: [(() => {}) as unknown as string] });
    expect(r.status).toBe('failed');
    expect(await store.load()).toMatchObject({ status: 'ok', progress: { points: 5, revision: 1 } });
  });
  it('IndexedDB 를 쓸 수 없으면 unavailable 과 failed 를 돌려준다', async () => {
    const store = new SaveStore('nightfold', { open: () => { throw new Error('막힘'); } } as unknown as IDBFactory);
    expect([(await store.load()).status, (await store.save(newProgress())).status]).toEqual(['unavailable', 'failed']);
  });
});
