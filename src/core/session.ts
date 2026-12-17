import type { BattleData } from '../data/battleData';
import { InputRouter } from '../input/InputRouter';
import { stepBattle } from './battle';
import { type BattleEvent, type BattleState, createBattle } from './state';

const MAX_STEPS_PER_FRAME = 5;
/** 이보다 긴 멈춤은 따라잡지 않고 일시정지한다. */
const STALL_MS = 500;

/** 고정 틱 진행과 일시정지를 맡는다. 장면과 HUD 는 여기서 상태를 읽기만 한다. */
export class BattleSession {
  readonly state: BattleState;
  readonly input: InputRouter;
  private acc = 0;
  private _paused = false;
  onPauseChange: (paused: boolean) => void = () => {};
  /** 세로 화면처럼 이어 할 수 없는 동안 false */
  canResume: () => boolean = () => true;

  constructor(data: BattleData) {
    this.state = createBattle(data);
    this.input = new InputRouter(() => (this._paused ? this.resume() : this.pause()));
  }
  get paused(): boolean {
    return this._paused;
  }
  get over(): boolean {
    return this.state.outcome !== 'running';
  }
  pause(): void {
    if (this._paused || this.over) return;
    this._paused = true;
    this.input.setEnabled(false);
    this.onPauseChange(true);
  }
  resume(): void {
    if (!this._paused || !this.canResume()) return;
    this._paused = false;
    this.acc = 0;
    this.input.setEnabled(true);
    this.onPauseChange(false);
  }
  /** 화면 한 장만큼 진행하고 그 사이 생긴 이벤트를 모아 돌려준다. */
  advance(deltaMs: number): BattleEvent[] {
    if (this._paused || this.over) return [];
    if (deltaMs > STALL_MS) {
      this.pause();
      return [];
    }
    const tickMs = 1000 / this.state.data.ticksPerSecond;
    this.acc += deltaMs;
    const events: BattleEvent[] = [];
    let steps = 0;
    while (this.acc >= tickMs - 1e-6 && steps < MAX_STEPS_PER_FRAME && !this.over) {
      stepBattle(this.state, this.input.take());
      events.push(...this.state.events);
      this.acc -= tickMs;
      steps++;
    }
    if (steps === MAX_STEPS_PER_FRAME) this.acc = Math.min(this.acc, tickMs);
    return events;
  }
}
