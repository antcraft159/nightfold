import { heroPortrait } from '../art/paper';

/** 화면 가까이 온 초상만 그리고, 벗어나면 그림 메모리를 돌려준다. */
export class Portraits {
  private readonly ids = new WeakMap<Element, { id: string; size: number }>();
  private readonly live = new Set<HTMLCanvasElement>();
  private readonly watcher = new IntersectionObserver(
    (entries) => {
      for (const e of entries) (e.isIntersecting ? this.paint : this.clear).call(this, e.target as HTMLCanvasElement);
    },
    { rootMargin: '200px' },
  );

  get drawn(): number {
    return this.live.size;
  }
  make(id: string, size: number): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = c.height = 0;
    c.setAttribute('aria-hidden', 'true');
    this.ids.set(c, { id, size });
    this.watcher.observe(c);
    return c;
  }
  private paint(c: HTMLCanvasElement): void {
    const v = this.ids.get(c);
    if (!v || this.live.has(c)) return;
    const art = heroPortrait(v.id, v.size);
    c.width = art.width;
    c.height = art.height;
    c.getContext('2d')!.drawImage(art, 0, 0);
    art.width = art.height = 0;
    this.live.add(c);
  }
  private clear(c: HTMLCanvasElement): void {
    c.width = c.height = 0;
    this.live.delete(c);
  }
  /** 화면을 새로 그리거나 떠날 때 모두 놓는다. */
  release(): void {
    this.watcher.disconnect();
    for (const c of [...this.live]) this.clear(c);
  }
}
