import { Sound } from '../audio/Sound';
import { explainDefeat } from '../core/advice';
import { applyResult, type Gain, isStageOpen } from '../core/progress';
import { BattleSession } from '../core/session';
import type { BattleEvent } from '../core/state';
import { heroInfo } from '../data/heroes';
import { buildBattle, type StageDef, stageDef } from '../data/stages';
import type { Action } from '../input/InputRouter';
import type { BattleView, SceneLink } from '../scenes/BattleScene';
import { button, Home } from './Home';
import { el, Hud } from './Hud';
import { ProgressKeeper } from './ProgressKeeper';
import { loadSettings, saveSettings } from './settings';

interface Running {
  stageDef: StageDef;
  /** 한 판마다 새로 만든다. 같은 ID 의 보상은 한 번만 들어간다. */
  resultId: string;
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

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

export class App {
  private readonly settings = loadSettings();
  private readonly sound = new Sound(this.settings.muted);
  private readonly portrait = matchMedia('(orientation: portrait) and (max-width: 900px)');
  private battle: Running | null = null;

  readonly keeper = new ProgressKeeper();
  private readonly home: Home;

  constructor(private readonly host: HTMLElement) {
    this.home = new Home(host, this.keeper, (id) => void this.startBattle(id));
    this.keeper.onChange = () => {
      if (!this.battle) this.home.render();
    };
    void this.keeper.load().then(() => {
      this.home.stageId = this.home.nextStage();
      this.home.render();
    });
  }
  /** 시험용 읽기 통로 */
  get session(): BattleSession | null {
    return this.battle?.session ?? null;
  }

  // ── 전투 시작과 정리
  private newSession(stageId: string): BattleSession {
    const { party, training } = this.keeper.progress;
    return new BattleSession(buildBattle(stageId, party, training));
  }
  private async startBattle(stageId: string): Promise<void> {
    if (this.battle || !isStageOpen(this.keeper.progress, stageId)) return;
    this.sound.unlock();

    const root = el('div', 'battle');
    const stage = el('div', 'stage');
    stage.tabIndex = 0;
    stage.setAttribute('role', 'application');
    const def = stageDef(stageId);
    stage.setAttribute('aria-label', `${def.name} 전투`);
    const session = this.newSession(stageId);
    const field = el('div', 'field');
    const overlay = el('div', 'overlay');
    const hud = new Hud(session.state.data);
    hud.setMuted(this.sound.muted);
    stage.append(field, hud.toast, hud.top, hud.bottom, overlay);
    root.append(stage);
    this.home.release();
    this.host.replaceChildren(root);

    const run: Running = {
      root, stage, field, hud, overlay,
      session,
      stageDef: def,
      resultId: newId(),
      view: null,
      listeners: new AbortController(),
      resize: new ResizeObserver(() => this.layout()),
    };
    this.battle = run;
    this.layout();
    run.resize.observe(root);
    this.openOverlay([el('h2', '', '골목을 펴는 중'), button('처음으로', '', () => this.leaveBattle())]);
    try {
      // 입체 전장이 기본이다. 그래픽 가속이 없거나 평면 화면을 골랐으면 평면으로 연다.
      let mount3d: typeof import('../scenes/Battle3D').mountBattle3D | null = null;
      if (!this.settings.flat) ({ mountBattle3D: mount3d } = await import('../scenes/Battle3D'));
      if (this.battle !== run) return;
      if (mount3d) {
        try {
          run.view = mount3d(field, stage.clientWidth, this.sceneLink(run));
        } catch {
          field.replaceChildren();
        }
      }
      if (!run.view) {
        const { mountBattle } = await import('../scenes/BattleScene');
        if (this.battle !== run) return;
        run.view = mountBattle(field, stage.clientWidth, this.sceneLink(run));
      }
      this.hookInput(run);
      this.begin(run);
    } catch (err) {
      if (this.battle !== run) return;
      console.error(err);
      this.openOverlay([
        el('h2', '', '전장을 불러오지 못했습니다'),
        el('p', '', '연결과 브라우저의 그래픽 가속 설정을 확인한 뒤 다시 시도하세요.'),
        button('다시 시도', 'primary', () => { this.leaveBattle(); void this.startBattle(stageId); }),
        // 배포가 바뀌어 예전 파일이 없어졌을 수 있다. 저장되지 않은 임시 진행이면 권하지 않는다.
        ...(this.keeper.temporary ? [] : [button('새로고침', '', () => location.reload())]),
        button('처음으로', '', () => this.leaveBattle()),
      ]);
    }
  }
  private sceneLink(run: Running): SceneLink {
    return {
      session: run.session,
      sound: this.sound,
      shake: () => this.settings.shake,
      light: () => this.settings.light,
      onFrame: (events) => this.onFrame(run, events),
    };
  }
  private begin(run: Running): void {
    run.session.canResume = () => !this.portrait.matches;
    run.session.onPauseChange = (paused) => {
      if (paused) return this.showPause();
      this.sound.unlock();
      this.closeOverlay();
    };
    this.closeOverlay();
    const touch = matchMedia('(pointer: coarse)').matches;
    run.hud.say(touch ? '방패병과 사수를 눌러 전열을 만드세요' : 'Q 방패병, W 사수를 불러 전열을 만드세요', 6);
    if (this.portrait.matches || document.hidden || !document.hasFocus() || document.querySelector('dialog[open]')) run.session.pause();
  }
  private restart(): void {
    const run = this.battle;
    if (!run?.view) return;
    this.sound.unlock();
    run.session.onPauseChange = () => {};
    run.session.input.setEnabled(false);
    run.session = this.newSession(run.stageDef.id);
    run.resultId = newId();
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
    this.sound.dispose();
    this.home.render();
    this.host.querySelector<HTMLElement>('#start')?.focus();
  }
  private onFrame(run: Running, events: BattleEvent[]): void {
    if (this.battle !== run) return;
    run.hud.update(run.session, events);
    const s = run.session.state;
    const tipAt = run.stageDef.id === '1-1' ? 13 * 60 : 6 * 60;
    if (s.tick >= tipAt && s.tick < tipAt + 6 && !run.session.paused) run.hud.say(run.stageDef.tip, 5, 2);
    if (events.some((e) => e.type === 'end')) {
      // 보상은 결과 창을 기다리지 않고 바로 기록한다.
      const { session } = run;
      const gain = this.settle(run);
      window.setTimeout(() => this.battle === run && run.session === session && this.showResult(run, gain), 700);
    }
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
    // 아주 작은 화면은 버튼을 두 줄로 놓을 높이를 더 쓴다.
    const mini = width < 540 || w < 540;
    // 조작부 144px 를 뺀 높이에 전장이 들어가는 폭. 버튼이 들어갈 360px 아래로는 줄이지 않는다.
    const full = mini ? Math.floor(Math.min(w, Math.max(360, ((h - 144) * 1280) / 476))) : width;
    run.stage.style.width = `${full}px`;
    run.stage.style.height = `${Math.floor(mini ? Math.min(h, (full * 9) / 16 + 60) : (width * 9) / 16)}px`;
    run.stage.classList.toggle('mini', mini);
    run.stage.style.setProperty('--u', `${width / 1280}px`);
    run.stage.classList.toggle('compact', width < 900);
    run.view?.resize(full);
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
    window.addEventListener('keyup', (e) => {
      // 맥은 Cmd 를 누른 동안 뗀 키를 알려 주지 않는다.
      if (e.key === 'Meta') router().releaseAll();
      else router().keyUp(e.code);
    }, opt);

    const downs = new Map<number, Element>();
    let clickHold = 0;
    run.stage.addEventListener('pointerdown', (e) => {
      const t = e.target as Element;
      const act = t.closest<HTMLElement>('[data-act]')?.dataset.act as Action | undefined;
      if (!run.overlay.hidden) return;
      if (act && (e.pointerType !== 'mouse' || e.button === 0)) {
        e.preventDefault();
        run.session.input.pointerDown(e.pointerId, act);
        const b = t.closest('[data-act]')!;
        b.classList.add('down');
        downs.set(e.pointerId, b);
      }
      if (!t.closest('.chips')) run.stage.focus({ preventScroll: true });
    }, opt);
    const end = (e: PointerEvent) => {
      router().pointerEnd(e.pointerId);
      downs.get(e.pointerId)?.classList.remove('down');
      downs.delete(e.pointerId);
    };
    // 화면 낭독기와 보조 기기는 포인터 없이 click 만 보낸다.
    run.stage.addEventListener('click', (e) => {
      const act = (e.target as Element).closest<HTMLElement>('[data-act]')?.dataset.act as Action | undefined;
      if (!act || e.detail !== 0 || !run.overlay.hidden) return;
      router().pointerDown(-1, act);
      window.clearTimeout(clickHold);
      clickHold = window.setTimeout(() => router().pointerEnd(-1), 300);
    }, opt);
    window.addEventListener('pointerup', end, opt);
    window.addEventListener('pointercancel', end, opt);
    // 누른 버튼이 포커스를 가져가거나 여백 클릭으로 전장 포커스가 풀리지 않게 한다.
    run.root.addEventListener('mousedown', (e) => {
      if (!(e.target as Element).closest('.overlay')) e.preventDefault();
    }, opt);
    run.root.addEventListener('contextmenu', (e) => e.preventDefault(), opt);

    const halt = () => {
      if (!run.view) return;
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
      if (!run.view) return;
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
  /** titleFirst: 기술 키를 연타하던 손이 결과를 넘기지 않도록 버튼 대신 제목에 포커스를 둔다. */
  private openOverlay(children: HTMLElement[], titleFirst = false): void {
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
    const first = titleFirst ? title : box.querySelector<HTMLElement>('button');
    if (first === title && title) title.tabIndex = -1;
    (first ?? run.stage).focus({ preventScroll: true });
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
      this.toggle('가벼운 화면', this.settings.light, (v) => {
        this.settings.light = v;
        saveSettings(this.settings);
        this.layout();
      }),
      this.toggle('평면 화면 (다음 전투부터)', this.settings.flat, (v) => {
        this.settings.flat = v;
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
  private settle(run: Running): Gain | null {
    const s = run.session.state;
    const result = { resultId: run.resultId, stageId: run.stageDef.id, won: s.outcome === 'won', baseFraction: s.baseHp / s.data.base.hp };
    const { gain } = applyResult(this.keeper.progress, result);
    void this.keeper.commit((p) => applyResult(p, result).progress);
    return gain;
  }
  private showResult(run: Running, gain: Gain | null): void {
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
    const next = gain?.openedStage ?? null;
    if (won) {
      body.push(el('p', '', `재단기가 멈췄습니다. ${run.stageDef.name}의 주소가 지도에 다시 찍혔습니다.`));
      const got = el('ul', 'gains');
      for (const id of [gain?.heroId, gain?.recruitId, ...(gain?.extraIds ?? [])]) if (id) got.append(el('li', '', `${heroInfo(id).def.name} 합류`));
      if (gain) got.append(el('li', '', `훈련점 +${gain.points}`));
      if (gain?.openedStage) got.append(el('li', '', `새 골목 ${gain.openedStage} ${stageDef(gain.openedStage).name}`));
      if (gain?.openedStage !== undefined && gain?.heroId === run.stageDef.rewardHeroId && run.stageDef.recruitId) got.append(el('li', '', `${heroInfo(run.stageDef.recruitId).def.name} 영입 도전이 열렸습니다`));
      if (gain?.recruitMissed) got.append(el('li', '', '영입 실패: 기지 체력을 50% 이상 남겨야 합니다'));
      body.push(got);
    }
    else {
      const why = explainDefeat(s);
      body.push(el('p', '', s.loseReason === 'timeout' ? '4분이 지나 새벽 인쇄가 시작됐습니다.' : '수선국이 무너졌습니다.'), el('p', 'cause', why.cause), el('p', 'tip', why.tip));
    }
    this.openOverlay([
      el('h2', won ? 'won' : 'lost', won ? '골목을 지켰습니다' : '골목이 접혔습니다'),
      ...body,
      stats,
      ...(next ? [button('다음 골목으로', 'primary', () => {
        this.leaveBattle();
        this.home.stageId = next;
        this.home.render();
        this.host.querySelector<HTMLElement>('#start')?.focus();
      })] : []),
      button('다시 시작', next ? '' : 'primary', () => this.restart()),
      button('처음으로', '', () => this.leaveBattle()),
    ], true);
  }
}
