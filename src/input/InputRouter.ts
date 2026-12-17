import type { Commands, Slot } from '../core/state';
import type { SoldierKind } from '../data/battleData';

export type Action = 'left' | 'right' | 'skill' | `swap${Slot}` | SoldierKind;

/** 한글 입력기가 켜져 있어도 같은 자리를 읽도록 key 가 아닌 code 를 쓴다. */
const KEY_ACTIONS: Record<string, Action | 'pause'> = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  Space: 'skill',
  Digit1: 'swap0',
  Digit2: 'swap1',
  Digit3: 'swap2',
  Numpad1: 'swap0',
  Numpad2: 'swap1',
  Numpad3: 'swap2',
  KeyQ: 'shield',
  KeyW: 'ranged',
  KeyE: 'siege',
  Escape: 'pause',
};

/** 키보드와 포인터를 같은 명령으로 바꾼다. DOM 을 모르므로 그대로 단위 시험할 수 있다. */
export class InputRouter {
  private readonly keys = new Map<string, 'left' | 'right'>();
  private readonly pointers = new Map<number, 'left' | 'right'>();
  private swap: Slot | null = null;
  private summon: SoldierKind[] = [];
  private skill = false;
  private enabled = true;

  constructor(private readonly onPause: () => void = () => {}) {}

  /** 게임이 쓰는 키면 true. 호출한 쪽에서 기본 동작을 막는다. */
  keyDown(code: string, repeat = false): boolean {
    const action = KEY_ACTIONS[code];
    if (!action) return false;
    if (repeat) return true;
    if (action === 'pause') this.onPause();
    else if (action === 'left' || action === 'right') {
      if (this.enabled) this.keys.set(code, action);
    } else this.press(action);
    return true;
  }
  keyUp(code: string): void {
    this.keys.delete(code);
  }
  pointerDown(id: number, action: Action): void {
    if (action === 'left' || action === 'right') {
      if (this.enabled) this.pointers.set(id, action);
    } else this.press(action);
  }
  /** 손을 뗌, 취소, 캡처 상실 모두 같은 경로로 들어온다. */
  pointerEnd(id: number): void {
    this.pointers.delete(id);
  }
  /** 포커스 상실·일시정지: 눌린 키, 터치 ID, 대기 중 명령을 모두 비운다. */
  releaseAll(): void {
    this.keys.clear();
    this.pointers.clear();
    this.clearQueue();
  }
  setEnabled(on: boolean): void {
    this.enabled = on;
    if (!on) this.releaseAll();
  }
  get move(): -1 | 0 | 1 {
    const held = [...this.keys.values(), ...this.pointers.values()];
    const l = held.includes('left');
    const r = held.includes('right');
    return l === r ? 0 : r ? 1 : -1;
  }
  /** 이번 틱의 명령을 꺼낸다. 이동은 유지되고 나머지는 한 번만 나간다. */
  take(): Commands {
    const c: Commands = { move: this.move, swap: this.swap, summon: this.summon, skill: this.skill };
    this.clearQueue();
    return c;
  }

  private clearQueue(): void {
    this.swap = null;
    this.summon = [];
    this.skill = false;
  }
  private press(action: Exclude<Action, 'left' | 'right'>): void {
    if (!this.enabled) return;
    switch (action) {
      case 'skill':
        this.skill = true;
        break;
      case 'swap0':
        this.swap = 0;
        break;
      case 'swap1':
        this.swap = 1;
        break;
      case 'swap2':
        this.swap = 2;
        break;
      default:
        if (!this.summon.includes(action)) this.summon.push(action);
    }
  }
}
