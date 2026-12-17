import { newProgress, parseProgress, type Progress } from '../core/progress';

const STORE = 'slots';
const CURRENT = 'current';
const PREVIOUS = 'previous';

export type LoadResult =
  | { status: 'ok'; progress: Progress }
  /** 기록을 읽지 못했다. backup 은 직전 정상 기록. */
  | { status: 'corrupt'; reason: string; backup: Progress | null }
  | { status: 'unavailable' };
/** conflict: 다른 탭이 먼저 저장했다. other 가 그 기록이다. */
export type SaveResult = { status: 'saved'; progress: Progress } | { status: 'conflict'; other: Progress } | { status: 'failed' };

const done = <T>(r: IDBRequest<T>): Promise<T> =>
  new Promise((ok, no) => {
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });

function tryParse(raw: unknown): Progress | null {
  try {
    return parseProgress(raw);
  } catch {
    return null;
  }
}

/** 현재 기록과 직전 정상 기록을 함께 둔다. 둘은 한 트랜잭션에서 바뀌므로 중간에 끊겨도 이전 기록이 남는다. */
export class SaveStore {
  constructor(
    private readonly name = 'nightfold',
    private readonly factory: IDBFactory | undefined = globalThis.indexedDB,
  ) {}

  private async open(): Promise<IDBDatabase> {
    if (!this.factory) throw new Error('IndexedDB 없음');
    const r = this.factory.open(this.name, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    const db = await done(r);
    db.onversionchange = () => db.close();
    return db;
  }

  async load(): Promise<LoadResult> {
    let db: IDBDatabase | undefined;
    try {
      db = await this.open();
      const s = db.transaction(STORE).objectStore(STORE);
      const [cur, prev] = await Promise.all([done<unknown>(s.get(CURRENT)), done<unknown>(s.get(PREVIOUS))]);
      if (cur === undefined && prev === undefined) return { status: 'ok', progress: newProgress() };
      try {
        return { status: 'ok', progress: parseProgress(cur) };
      } catch (e) {
        return { status: 'corrupt', reason: e instanceof Error ? e.message : String(e), backup: tryParse(prev) };
      }
    } catch {
      return { status: 'unavailable' };
    } finally {
      db?.close();
    }
  }

  /** p.revision 은 이 탭이 마지막으로 본 저장 횟수다. force 면 다른 탭의 기록이나 깨진 기록도 덮어쓴다. */
  async save(p: Progress, force = false): Promise<SaveResult> {
    let db: IDBDatabase | undefined;
    try {
      db = await this.open();
      const tx = db.transaction(STORE, 'readwrite');
      const finished = new Promise<void>((ok, no) => {
        tx.oncomplete = () => ok();
        tx.onabort = tx.onerror = () => no(tx.error);
      });
      finished.catch(() => {}); // 아래에서 먼저 실패하면 여기 오류는 따로 알리지 않는다.
      const s = tx.objectStore(STORE);
      const cur = tryParse(await done<unknown>(s.get(CURRENT)));
      if (cur && cur.revision !== p.revision && !force) return { status: 'conflict', other: cur };
      const next: Progress = { ...p, revision: Math.max(p.revision, cur?.revision ?? 0) + 1 };
      if (cur) s.put(cur, PREVIOUS); // 깨진 기록은 직전 정상 기록을 밀어내지 않는다.
      s.put(next, CURRENT);
      await finished;
      return { status: 'saved', progress: next };
    } catch {
      return { status: 'failed' };
    } finally {
      db?.close();
    }
  }
}
