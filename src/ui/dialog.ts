import { el } from './Hud';

export interface Choice<T> {
  text: string;
  value: T;
  primary?: boolean;
}
/** 화면 위에 뜨는 선택 창. Esc 로 닫으면 cancel 값을 돌려준다. */
export function ask<T>(title: string, body: (string | HTMLElement)[], choices: Choice<T>[], cancel: T): Promise<T> {
  return new Promise((done) => {
    const d = el('dialog', 'ask');
    const box = el('div', 'sheet');
    const h = el('h2', '', title);
    h.id = 'ask-title';
    d.setAttribute('aria-labelledby', h.id);
    box.append(h, ...body.map((b) => (typeof b === 'string' ? el('p', '', b) : b)));
    let result = cancel;
    for (const c of choices) {
      const b = el('button', c.primary ? 'primary' : '', c.text);
      b.type = 'button';
      b.addEventListener('click', () => {
        result = c.value;
        d.close();
      });
      box.append(b);
    }
    d.append(box);
    // 전투 화면의 단축키가 선택 창의 입력을 가져가지 않게 한다.
    d.addEventListener('keydown', (e) => e.stopPropagation());
    d.addEventListener('close', () => {
      d.remove();
      // 전투의 결과·정지 창이 떠 있었다면 그 안으로 포커스를 돌려준다.
      const back = (q: string) => document.querySelector<HTMLElement>(`.overlay:not([hidden]) ${q}`);
      (back('h2[tabindex="-1"]') ?? back('button'))?.focus({ preventScroll: true });
      done(result);
    });
    document.body.append(d);
    d.showModal();
    d.querySelector<HTMLElement>('.primary')?.focus(); // 첫 버튼이 아니라 권하는 선택에 둔다.
  });
}
