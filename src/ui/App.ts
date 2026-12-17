import { heroPortrait } from '../art/paper';
import { Sound } from '../audio/Sound';
import { explainDefeat } from '../core/advice';
import { BattleSession } from '../core/session';
import type { BattleEvent } from '../core/state';
import { FIRST_BATTLE } from '../data/battleData';
import type { Action } from '../input/InputRouter';
import type { BattleView, SceneLink } from '../scenes/BattleScene';
import { el, Hud } from './Hud';
import { loadSettings, saveSettings } from './settings';

const ABOUT: readonly { skill: string; third: string; line: string }[] = [
  { skill: '앞쪽 8m에 먹선을 깔아 적 다섯에게 먹표를 찍습니다.', third: '먹표가 찍힌 적을 3초간 60% 늦춥니다.', line: '주소가 번져도 돌아갈 집은 있어.' },
  { skill: '앞으로 5m 달리며 지나친 적에게 피해를 줍니다.', third: '지나간 길에서 병사가 5초간 60% 빨라집니다.', line: '한 골목만 더 가면, 이 편지도 도착해.' },
  { skill: '주위 3m 안의 적을 두 판으로 찍습니다.', third: '한 번 더 찍고, 먹표가 있으면 더 세게 찍습니다.', line: '양쪽을 잘 맞춰. 틈에 글자가 끼지 않게.' },
];

const button = (text: string, cls: string, onClick: () => void): HTMLButtonElement => {
  const b = el('button', cls, text);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
};

interface Running {
  root: HTMLElement;
  stage: HTMLElement;
  field: HTMLElement;
  hud: Hud;
  overlay: HTMLElement;
  session: BattleSession;
  view: BattleView | null;
  listeners: AbortController;
  resize: ResizeObserver;
}

export class App {
  private readonly settings = loadSettings();
  private readonly sound = new Sound(this.settings.muted);
  private readonly portrait = matchMedia('(orientation: portrait) and (max-width: 900px)');
  private battle: Running | null = null;
  private starting = false;

  constructor(private readonly host: HTMLElement) {
    this.showHome();
  }
  /** 시험용 읽기 통로 */
  get session(): BattleSession | null {
    return this.battle?.session ?? null;
  }

  // ── 처음 화면
  private showHome(): void {
    const page = el('main', 'home');
    const head = el('div', 'intro');
    head.append(
      el('p', 'stage-no', `${FIRST_BATTLE.stageId} ${FIRST_BATTLE.stage}`),
      el('h1', '', '밤접이 수선국'),
      el('p', 'lead', '골목이 지도에서 지워지기 전에, 4분 안에 재단 파수꾼을 쓰러뜨리고 재단기를 멈추세요.'),
    );
    const start = button('전투 시작', 'primary', () => void this.startBattle());
    start.id = 'start';
    head.append(start, el('p', 'rotate-note', '전투는 가로 화면에서 진행합니다.'));

    const crew = el('section', 'cards');
    crew.setAttribute('aria-label', '출전 대원');
    FIRST_BATTLE.heroes.forEach((h, i) => {
      const a = ABOUT[i]!;
      const card = el('article', 'card');
      const name = el('h2', '', h.name);
      name.append(el('small', '', h.role));
      card.append(heroPortrait(i, 112), name, el('p', 'quote', `“${a.line}”`), el('p', 'sk', `${h.skill.name}: ${a.skill}`), el('p', 'fin', `세 번째로 쓰면: ${a.third}`));
      crew.append(card);
    });

    const how = el('section', 'how');
    const rules = el('div');
    rules.append(
      el('h2', '', '셋을 이어 길을 바꾸기'),
      el('p', '', '3초 안에 서로 다른 세 대원의 기술을 이으세요. 첫 기술과 세 번째 기술을 쓴 자리가 4m 이상 떨어지면 사이의 적이 한곳에 모이고(길 접기), 가까우면 아군이 보호막을 얻습니다(덧대기).'),
    );
    const keys = el('table');
    for (const [k, v] of [
      ['← → 또는 A D', '이동. 기본 공격은 자동입니다'],
      ['1 2 3', '대원 교대'],
      ['Space', '기술'],
      ['Q W E', '방패병, 사수, 공성병 소환'],
      ['Esc', '일시정지'],
    ] as const) {
      const tr = el('tr');
      tr.append(el('th', '', k), el('td', '', v));
      keys.append(tr);
    }
    how.append(rules, keys);
    page.append(head, crew, how);
    this.host.replaceChildren(page);
  }

  // ── 전투 시작과 정리
  private async startBattle(): Promise<void> {
    if (this.starting || this.battle) return;
    this.starting = true;
    this.sound.unlock();

    const root = el('div', 'battle');
    const stage = el('div', 'stage');
    stage.tabIndex = 0;
    stage.setAttribute('role', 'application');
    stage.setAttribute('aria-label', '먹물 광장 전투');
    const field = el('div', 'field');
    const overlay = el('div', 'overlay');
    const hud = new Hud(FIRST_BATTLE);
    hud.setMuted(this.sound.muted);
    stage.append(field, hud.toast, hud.top, hud.bottom, overlay);
    root.append(stage);
    this.host.replaceChildren(root);

    const run: Running = {
      root, stage, field, hud, overlay,
      session: new BattleSession(FIRST_BATTLE),
      view: null,
      listeners: new AbortController(),
      resize: new ResizeObserver(() => this.layout()),
    };
    this.battle = run;
    this.layout();
    this.openOverlay([el('h2', '', '골목을 펴는 중')]);
    try {
      const { mountBattle } = await import('../scenes/BattleScene');
      if (this.battle !== run) return;
      this.hookInput(run);
      run.view = mountBattle(field, stage.clientWidth, this.sceneLink(run));
      run.resize.observe(root);
      this.begin(run);
    } catch (err) {
      console.error(err);
      this.openOverlay([
        el('h2', '', '전장을 불러오지 못했습니다'),
        el('p', '', '연결과 브라우저의 그래픽 가속 설정을 확인한 뒤 다시 시도하세요.'),
        button('다시 시도', 'primary', () => { this.leaveBattle(); void this.startBattle(); }),
        button('처음으로', '', () => this.leaveBattle()),
      ]);
    } finally {
      this.starting = false;
    }
  }
  private sceneLink(run: Running): SceneLink {
    return {
      session: run.session,
      sound: this.sound,
      shake: () => this.settings.shake,
      onFrame: (events) => this.onFrame(run, events),
    };
  }
  private begin(run: Running): void {
    run.session.onPauseChange = (paused) => (paused ? this.showPause() : this.closeOverlay());
    this.closeOverlay();
    const touch = matchMedia('(pointer: coarse)').matches;
    run.hud.say(touch ? '방패병과 사수를 눌러 전열을 만드세요' : 'Q 방패병, W 사수를 불러 전열을 만드세요', 6);
    if (this.portrait.matches || document.hidden || !document.hasFocus()) run.session.pause();
  }
  private restart(): void {
    const run = this.battle;
    if (!run?.view) return;
    this.sound.unlock();
    run.session.onPauseChange = () => {};
    run.session.input.setEnabled(false);
    run.session = new BattleSession(FIRST_BATTLE);
    run.view.restart(this.sceneLink(run));
    this.begin(run);
  }
  private leaveBattle(): void {
    const run = this.battle;
    if (!run) return;
    this.battle = null;
    run.listeners.abort();
    run.resize.disconnect();
    run.session.input.setEnabled(false);
    run.view?.destroy();
    this.showHome();
    this.host.querySelector<HTMLElement>('#start')?.focus();
  }
  private onFrame(run: Running, events: BattleEvent[]): void {
    if (this.battle !== run) return;
    run.hud.update(run.session, events);
    const s = run.session.state;
    if (s.tick >= 13 * 60 && s.tick < 13 * 60 + 6 && !run.session.paused) run.hud.say('먹솔 기술 → 톱니비 기술 → 달각손 기술 순서로 이어 보세요', 5, 2);
    if (events.some((e) => e.type === 'end')) window.setTimeout(() => this.battle === run && run.session.over && this.showResult(run), 700);
  }

  /** 1280×720 비율을 유지해 맞추고 남는 공간은 여백으로 둔다. */
  private layout(): void {
    const run = this.battle;
    if (!run) return;
    const style = getComputedStyle(run.root);
    const w = run.root.clientWidth - Number.parseFloat(style.paddingLeft) - Number.parseFloat(style.paddingRight);
    const h = run.root.clientHeight - Number.parseFloat(style.paddingTop) - Number.parseFloat(style.paddingBottom);
    const width = Math.floor(Math.min(w, (h * 16) / 9));
    if (width <= 0) return;
    run.stage.style.width = `${width}px`;
    run.stage.style.height = `${Math.floor((width * 9) / 16)}px`;
    run.stage.style.setProperty('--u', `${width / 1280}px`);
    run.stage.classList.toggle('compact', width < 900);
    run.view?.resize(width);
  }

  // ── 입력 연결. 전투를 떠나면 AbortController 로 한꺼번에 해제한다.
  private hookInput(run: Running): void {
    const opt = { signal: run.listeners.signal };
    const router = () => run.session.input;
    run.stage.addEventListener('keydown', (e) => {
      if (e.isComposing && e.code === '') return;
      // 대화상자와 실제 버튼에서는 Space·Enter 같은 기본 동작을 그대로 둔다.
      const onControl = e.target instanceof Element && e.target !== run.stage && e.target.closest('button,input,label') !== null;
      if (onControl && e.code !== 'Escape') return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (router().keyDown(e.code, e.repeat)) e.preventDefault();
    }, opt);
    window.addEventListener('keyup', (e) => router().keyUp(e.code), opt);

    run.stage.addEventListener('pointerdown', (e) => {
      const t = e.target as Element;
      const act = t.closest<HTMLElement>('[data-act]')?.dataset.act as Action | undefined;
      if (!run.overlay.hidden) return;
      if (act && (e.pointerType !== 'mouse' || e.button === 0)) {
        e.preventDefault();
        run.session.input.pointerDown(e.pointerId, act);
        t.closest('[data-act]')!.classList.add('down');
      }
      if (!t.closest('.chips')) run.stage.focus({ preventScroll: true });
    }, opt);
    const end = (e: PointerEvent) => {
      router().pointerEnd(e.pointerId);
      for (const b of run.stage.querySelectorAll('.down')) b.classList.remove('down');
    };
    window.addEventListener('pointerup', end, opt);
    window.addEventListener('pointercancel', end, opt);
    // 누른 버튼이 포커스를 가져가거나 여백 클릭으로 전장 포커스가 풀리지 않게 한다.
    run.root.addEventListener('mousedown', (e) => {
      if (!(e.target as Element).closest('.overlay')) e.preventDefault();
    }, opt);
    run.root.addEventListener('contextmenu', (e) => e.preventDefault(), opt);

    const halt = () => {
      router().releaseAll();
      run.session.pause();
    };
    window.addEventListener('blur', halt, opt);
    document.addEventListener('visibilitychange', () => document.hidden && halt(), opt);
    window.addEventListener('pagehide', halt, opt);
    run.stage.addEventListener('focusout', () => {
      window.setTimeout(() => {
        if (this.battle === run && !run.stage.contains(document.activeElement)) halt();
      });
    }, opt);
    this.portrait.addEventListener('change', () => {
      if (this.portrait.matches) halt();
      if (run.session.paused) this.showPause();
    }, opt);

    run.hud.pauseBtn.addEventListener('click', () => run.session.pause(), opt);
    run.hud.muteBtn.addEventListener('click', () => {
      this.setMuted(!this.sound.muted);
      run.stage.focus({ preventScroll: true });
    }, opt);
  }
  private setMuted(m: boolean): void {
    this.settings.muted = this.sound.muted = m;
    if (!m) this.sound.unlock();
    this.battle?.hud.setMuted(m);
    saveSettings(this.settings);
  }

  // ── 겹쳐 뜨는 화면
  private openOverlay(children: HTMLElement[]): void {
    const run = this.battle;
    if (!run) return;
    const box = el('div', 'sheet');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    const title = children[0];
    if (title) {
      title.id = 'overlay-title';
      box.setAttribute('aria-labelledby', title.id);
    }
    box.append(...children);
    run.overlay.replaceChildren(box);
    run.overlay.hidden = false;
    run.hud.top.inert = run.hud.bottom.inert = true;
    (box.querySelector<HTMLElement>('button') ?? run.stage).focus({ preventScroll: true });
  }
  private closeOverlay(): void {
    const run = this.battle;
    if (!run) return;
    run.hud.top.inert = run.hud.bottom.inert = false;
    run.stage.focus({ preventScroll: true }); // 창을 닫기 전에 전장으로 포커스를 옮긴다.
    run.overlay.hidden = true;
    run.overlay.replaceChildren();
  }
  private toggle(text: string, on: boolean, set: (v: boolean) => void): HTMLElement {
    const label = el('label', 'toggle');
    const box = el('input');
    box.type = 'checkbox';
    box.checked = on;
    box.addEventListener('change', () => set(box.checked));
    label.append(box, text);
    return label;
  }
  private showPause(): void {
    const run = this.battle;
    if (!run) return;
    if (this.portrait.matches) {
      this.openOverlay([
        el('h2', '', '기기를 가로로 돌려 주세요'),
        el('p', '', '전투는 멈춰 있습니다. 화면이 돌지 않으면 기기의 세로 고정을 해제하세요.'),
        button('처음으로', '', () => this.leaveBattle()),
      ]);
      return;
    }
    const opts = el('div', 'toggles');
    opts.append(
      this.toggle('소리', !this.settings.muted, (v) => this.setMuted(!v)),
      this.toggle('화면 흔들림', this.settings.shake, (v) => {
        this.settings.shake = v;
        saveSettings(this.settings);
      }),
    );
    this.openOverlay([
      el('h2', '', '잠시 멈춤'),
      button('계속하기', 'primary', () => {
        this.sound.unlock();
        run.session.resume();
      }),
      button('다시 시작', '', () => this.restart()),
      button('처음으로', '', () => this.leaveBattle()),
      opts,
    ]);
  }
  private showResult(run: Running): void {
    const s = run.session.state;
    const won = s.outcome === 'won';
    const t = Math.floor(s.tick / 60);
    const stats = el('dl', 'stats');
    for (const [k, v] of [
      ['전투 시간', `${Math.floor(t / 60)}분 ${t % 60}초`],
      ['남은 기지', s.baseHp.toLocaleString('ko-KR')],
      ['쓰러뜨린 적', `${s.stats.kills}`],
      ['길 접기 / 덧대기', `${s.stats.folds} / ${s.stats.patches}`],
    ] as const) {
      const row = el('div');
      row.append(el('dt', '', k), el('dd', '', v));
      stats.append(row);
    }
    const body: HTMLElement[] = [];
    if (won) body.push(el('p', '', '재단기가 멈췄습니다. 먹물 광장의 주소가 지도에 다시 찍혔습니다.'));
    else {
      const why = explainDefeat(s);
      body.push(el('p', '', s.loseReason === 'timeout' ? '4분이 지나 새벽 인쇄가 시작됐습니다.' : '수선국이 무너졌습니다.'), el('p', 'cause', why.cause), el('p', 'tip', why.tip));
    }
    this.openOverlay([
      el('h2', won ? 'won' : 'lost', won ? '골목을 지켰습니다' : '골목이 접혔습니다'),
      ...body,
      stats,
      button('다시 시작', 'primary', () => this.restart()),
      button('처음으로', '', () => this.leaveBattle()),
    ]);
  }
}
