import { newProgress, parseProgress, type Progress } from '../core/progress';
import { SaveStore } from '../data/saveStore';
import { ask } from './dialog';

type Update = (p: Progress) => Progress;

const summary = (p: Progress) => `완료한 골목 ${p.cleared.length}곳, 대원 ${p.unlocked.length}명, 훈련점 ${p.points}점`;

/** 진행 기록의 유일한 주인. 바꾸는 일은 모두 commit 을 거쳐 저장된다. */
export class ProgressKeeper {
  progress = newProgress();
  /** 저장하지 못해 이 탭에만 남아 있는 상태 */
  temporary = false;
  onChange: () => void = () => {};
  private readonly store = new SaveStore();
  private queue: Promise<void> = Promise.resolve();

  async load(): Promise<void> {
    const r = await this.store.load();
    if (r.status === 'ok') this.progress = r.progress;
    else if (r.status === 'unavailable') this.temporary = true;
    else {
      const backup = r.backup;
      const pick = await ask(
        '저장한 기록을 읽지 못했습니다',
        [r.reason, backup ? `바로 전에 저장한 기록이 남아 있습니다. ${summary(backup)}` : '되살릴 수 있는 이전 기록이 없습니다.'],
        backup
          ? [{ text: '이전 기록으로 복구', value: 'backup', primary: true }, { text: '처음부터 시작', value: 'new' }, { text: '저장하지 않고 둘러보기', value: 'look' }]
          : [{ text: '처음부터 시작', value: 'new', primary: true }, { text: '저장하지 않고 둘러보기', value: 'look' }],
        'look',
      );
      if (pick === 'backup' && backup) await this.replace(backup);
      else if (pick === 'new') await this.replace(newProgress());
      else this.temporary = true;
    }
    this.onChange();
  }

  /** 화면에는 바로 반영하고 저장은 차례대로 한다. */
  commit(update: Update): Promise<void> {
    const next = update(this.progress);
    if (next === this.progress) return this.queue;
    this.progress = next;
    this.onChange();
    this.queue = this.queue.then(() => this.save(update));
    return this.queue;
  }
  private async save(update: Update, force = false): Promise<void> {
    const r = await this.store.save(this.progress, force);
    if (r.status === 'saved') {
      this.progress = { ...this.progress, revision: r.progress.revision };
      this.temporary = false;
    } else if (r.status === 'failed') this.temporary = true;
    else {
      const other = await ask(
        '다른 탭에서 먼저 저장했습니다',
        [`다른 탭의 기록: ${summary(r.other)}`, `이 탭의 기록: ${summary(this.progress)}`],
        [{ text: '다른 탭의 기록에 이번 변경을 더하기', value: true, primary: true }, { text: '이 탭의 기록으로 덮어쓰기', value: false }],
        true,
      );
      if (other) this.progress = update(r.other);
      return this.save(update, !other);
    }
    this.onChange();
  }
  /** 기록 전체를 바꾼다. 바꾸기 직전의 정상 기록은 한 번 되돌릴 수 있게 남는다. */
  async replace(p: Progress): Promise<void> {
    await this.queue;
    this.progress = p;
    await this.save((v) => v, true);
  }

  download(): void {
    const url = URL.createObjectURL(new Blob([JSON.stringify(this.progress, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `nightfold-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async importFile(file: File): Promise<void> {
    let next: Progress;
    try {
      if (file.size > 1_000_000) throw new Error('파일이 너무 큽니다.');
      next = parseProgress(JSON.parse(await file.text()));
    } catch (e) {
      await ask('가져오지 못했습니다', [e instanceof SyntaxError ? 'JSON 파일이 아닙니다.' : e instanceof Error ? e.message : String(e), '지금 기록은 그대로입니다.'], [{ text: '확인', value: null, primary: true }], null);
      return;
    }
    const ok = await ask('이 기록으로 바꿀까요?', [`가져올 기록: ${summary(next)}`, `지금 기록: ${summary(this.progress)}`], [{ text: '바꾸기', value: true, primary: true }, { text: '그만두기', value: false }], false);
    if (ok) await this.replace(next);
  }
  async reset(): Promise<void> {
    const ok = await ask('처음부터 다시 시작할까요?', [`지금 기록이 지워집니다. ${summary(this.progress)}`, '나중에 되돌리고 싶다면 먼저 내보내기로 파일을 받아 두세요.'], [{ text: '지우고 새로 시작', value: true }, { text: '그만두기', value: false, primary: true }], false);
    if (ok) await this.replace(newProgress());
  }
}
