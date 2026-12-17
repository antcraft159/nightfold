import { heroPortrait } from '../art/paper';
import { previewRelay } from '../core/relay';
import type { BattleSession } from '../core/session';
import { type BattleEvent, bossEnemy, isStaggered, type RejectReason, shieldOf, type Slot } from '../core/state';
import type { BattleData, BossPattern, SoldierKind } from '../data/battleData';
import { heroInfo } from '../data/heroes';
import type { Action } from '../input/InputRouter';

const REJECT: Record<RejectReason, string> = {
  noTarget: '기술이 닿는 대상이 없습니다',
  swapCooldown: '아직 교대할 수 없습니다',
  heroDown: '쓰러진 대원입니다',
  skillCooldown: '기술을 준비하는 중입니다',
  command: '지휘력이 부족합니다',
  summonCooldown: '병사를 준비하는 중입니다',
  soldierCap: '병사는 12명까지입니다',
};
const BOSS_WARN: Record<BossPattern['type'], string> = {
  slam: '강타 예고! 톱니 구역을 벗어나세요',
  calendar: '바닥이 접힙니다! 톱니 구역을 벗어나세요',
  seeds: '낱알을 굴립니다! 5초 안에 밟으세요',
  plates: '인쇄판이 내려옵니다! 두 판을 피하세요',
};
const KINDS: readonly SoldierKind[] = ['shield', 'ranged', 'siege'];

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}
/** 값이 바뀔 때만 DOM 을 건드린다. */
function setText(e: HTMLElement, v: string): void {
  if (e.textContent !== v) e.textContent = v;
}
function setVar(e: HTMLElement, name: string, v: number): void {
  const s = v.toFixed(3);
  if (e.style.getPropertyValue(name) !== s) e.style.setProperty(name, s);
}
const sec = (ticks: number) => Math.max(0, ticks / 60);

export class Hud {
  readonly top = el('header', 'top');
  readonly bottom = el('footer', 'bottom');
  readonly toast = el('p', 'toast');
  readonly pauseBtn = el('button', 'chip', 'Ⅱ');
  readonly muteBtn = el('button', 'chip');
  private readonly base = this.gauge('기지', 'base');
  private readonly command = this.gauge('지휘력', 'command');
  private readonly time = el('div', 'time');
  private readonly goal = el('div', 'goal');
  private readonly cutter = this.gauge('재단기', 'cutter');
  private readonly boss: ReturnType<Hud['gauge']>;
  private readonly stagger = this.gauge('무력화', 'stagger');
  private readonly cells: HTMLElement[] = [];
  private readonly relay = el('div', 'relay');
  private readonly hint = el('div', 'hint');
  private readonly hintTime = el('span', 'extra');
  private readonly hintText = el('span');
  private readonly hintTail = el('span', 'extra');
  private readonly slots: { btn: HTMLButtonElement; hp: HTMLElement; note: HTMLElement }[] = [];
  private readonly skill = el('button', 'act skill');
  private readonly skillName = el('b');
  private readonly skillNote = el('small');
  private readonly troops = new Map<SoldierKind, { btn: HTMLButtonElement; note: HTMLElement }>();
  private toastUntil = 0;
  private toastRank = 0;

  constructor(private readonly data: BattleData) {
    this.boss = this.gauge(data.boss.name.replace('재단 ', ''), 'boss');
    this.pauseBtn.setAttribute('aria-label', '일시정지');
    const left = el('div', 'col');
    left.append(this.base.root, this.command.root);
    const mid = el('div', 'col mid');
    mid.append(this.time, this.goal);
    const right = el('div', 'col');
    const bossRow = el('div', 'row');
    bossRow.append(this.boss.root, this.stagger.root);
    right.append(this.cutter.root, bossRow);
    const chips = el('div', 'chips');
    chips.append(this.muteBtn, this.pauseBtn);
    this.top.append(left, mid, right, chips);

    const moves = el('div', 'pad moves');
    moves.append(this.action('left', 'act move', '◀', '왼쪽 이동'), this.action('right', 'act move', '▶', '오른쪽 이동'));

    const crew = el('div', 'crew');
    const cells = el('div', 'cells');
    for (let i = 0; i < 3; i++) {
      const c = el('span', 'cell');
      this.cells.push(c);
      cells.append(c);
    }
    this.hint.append(this.hintTime, this.hintText, this.hintTail);
    this.relay.append(cells, this.hint);
    const slots = el('div', 'slots');
    data.heroes.forEach((h, i) => {
      const btn = this.action(`swap${i as Slot}`, 'act slot', '', `${h.name}로 교대`);
      const text = el('span', 'who');
      const note = el('small');
      text.append(el('b', '', h.name), note);
      const hp = el('i', 'hp');
      btn.append(heroPortrait(h.id, 72), text, hp, el('kbd', '', String(i + 1)));
      this.slots.push({ btn, hp, note });
      slots.append(btn);
    });
    crew.append(this.relay, slots);

    const acts = el('div', 'pad acts');
    this.bind(this.skill, 'skill', '기술 사용');
    this.skill.append(this.skillName, this.skillNote, el('kbd', '', 'Space'));
    acts.append(this.skill);
    for (const k of KINDS) {
      const d = data.soldiers[k];
      const btn = this.action(k, 'act troop', '', `${d.name} 소환, 지휘력 ${d.cost}`);
      const note = el('small');
      btn.append(el('b', '', d.name), note, el('kbd', '', d.key));
      this.troops.set(k, { btn, note });
      acts.append(btn);
    }
    this.bottom.append(moves, crew, acts);
    this.toast.setAttribute('role', 'status');
  }

  private gauge(name: string, cls: string) {
    const root = el('div', `gauge ${cls}`);
    const value = el('span', 'val');
    root.append(el('i', 'fill'), el('span', 'name', name), value);
    return { root, value };
  }
  private bind(b: HTMLButtonElement, action: Action, label: string): void {
    b.type = 'button';
    b.tabIndex = -1; // 키보드는 단축키로 조작한다.
    b.dataset.act = action;
    b.setAttribute('aria-label', label);
  }
  private action(action: Action, cls: string, text: string, label: string): HTMLButtonElement {
    const b = el('button', cls, text);
    this.bind(b, action, label);
    return b;
  }

  setMuted(m: boolean): void {
    this.muteBtn.textContent = m ? '소리 꺼짐' : '소리 켜짐';
    this.muteBtn.setAttribute('aria-pressed', String(m));
    this.muteBtn.setAttribute('aria-label', m ? '소리 켜기' : '소리 끄기');
  }
  /** rank 가 낮은 안내는 지금 떠 있는 중요한 안내를 덮지 않는다. */
  say(text: string, seconds: number, rank = 1): void {
    const now = performance.now();
    if (now < this.toastUntil && rank < this.toastRank) return;
    setText(this.toast, text);
    this.toast.classList.add('on');
    this.toastUntil = now + seconds * 1000;
    this.toastRank = rank;
  }

  private announce(events: BattleEvent[]): void {
    for (const e of events) {
      switch (e.type) {
        case 'reject': this.say(REJECT[e.reason], 0.9, 0); break;
        case 'wave': {
          const list = e.units.map((u) => `${this.data.enemies[u.kind].name} ${u.count}`).join(', ');
          this.say(e.rear ? `뒤쪽에서 적 등장: ${list}` : `적 등장: ${list}`, 3, e.rear ? 2 : 1);
          break;
        }
        case 'beacon': this.say(`봉화 점화, 지휘력 +${this.data.beacon.gain}`, 2.5); break;
        case 'center': this.say('중앙 거점 점령, 병사가 45m에서 합류합니다', 3); break;
        case 'bossSpawn': this.say(`${this.data.boss.name} 등장! 큰 기술을 예고할 때 무력화를 노리세요`, 4.5, 3); break;
        case 'slamWarn': this.say(BOSS_WARN[this.data.boss.pattern.type], 1.9, 2); break;
        case 'stagger': this.say('무력화! 4초 동안 피해 30% 증가', 3, 3); break;
        case 'unlock': this.say('재단기 잠금 해제! 공성병과 함께 부수세요', 4, 3); break;
        case 'death':
          if (e.target === 'hero') this.say(`${this.data.heroes[e.id as Slot].name} 쓰러짐, 15초 뒤 복귀`, 2.5, 2);
          break;
      }
    }
  }

  update(session: BattleSession, events: BattleEvent[]): void {
    const s = session.state;
    this.announce(events);
    if (performance.now() > this.toastUntil) this.toast.classList.remove('on');

    setVar(this.base.root, '--v', s.baseHp / s.data.base.hp);
    setText(this.base.value, `${Math.ceil(s.baseHp).toLocaleString('ko-KR')}`);
    setVar(this.command.root, '--v', s.command / s.data.command.cap);
    setText(this.command.value, `${s.command} / ${s.data.command.cap}`);
    const left = Math.ceil(sec(s.data.maxTicks - s.tick));
    setText(this.time, `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`);
    this.time.classList.toggle('late', left <= 30);
    setText(this.goal, !s.bossSpawned ? '75m까지 전진' : s.cutterLocked ? `${s.data.boss.name.replace('재단 ', '')} 처치` : '재단기 파괴');

    setVar(this.cutter.root, '--v', s.cutterHp / s.data.cutter.hp);
    setText(this.cutter.value, s.cutterLocked ? '잠김' : s.cutterHp.toLocaleString('ko-KR'));
    this.cutter.root.classList.toggle('locked', s.cutterLocked);
    const boss = bossEnemy(s);
    setVar(this.boss.root, '--v', boss ? boss.hp / boss.maxHp : 0);
    setText(this.boss.value, boss ? boss.hp.toLocaleString('ko-KR') : s.bossSpawned ? '처치' : '등장 전');
    const down = isStaggered(s);
    setVar(this.stagger.root, '--v', s.boss ? (down ? sec(s.boss.stunnedUntil! - s.tick) / 4 : s.boss.gauge / 100) : 0);
    setText(this.stagger.value, down ? `${sec(s.boss!.stunnedUntil! - s.tick).toFixed(1)}초` : String(s.boss?.gauge ?? 0));

    // 교대 칸
    const swapWait = s.lastSwapTick + s.data.relay.swapCooldownTicks - s.tick;
    s.heroes.forEach((h, i) => {
      const v = this.slots[i]!;
      const def = s.data.heroes[i as Slot];
      const downed = h.respawnTick !== null;
      const cd = sec(h.skillReadyTick - s.tick);
      setVar(v.btn, '--cd', downed ? sec(h.respawnTick! - s.tick) / 15 : (cd * 60) / def.skill.cooldownTicks);
      setVar(v.hp, '--v', h.hp / def.hp);
      const shield = shieldOf(s, h);
      setText(v.note, downed ? `복귀 ${Math.ceil(sec(h.respawnTick! - s.tick))}초` : shield > 0 ? `보호막 ${shield}` : cd > 0 ? `기술 ${Math.ceil(cd)}초` : '준비됨');
      v.btn.classList.toggle('on', s.active === i);
      v.btn.classList.toggle('off', downed || (s.active !== i && swapWait > 0));
    });

    // 연계
    const p = previewRelay(s);
    setVar(this.relay, '--v', p ? p.ticksLeft / s.data.relay.maxGapTicks : 0);
    this.cells.forEach((c, i) => {
      const slot = p?.filled[i];
      setText(c, slot === undefined ? `${i + 1}` : s.data.heroes[slot].name);
      c.classList.toggle('on', slot !== undefined);
    });
    this.relay.dataset.bonus = p ? p.bonus : '';
    if (!p) {
      setText(this.hintTime, '');
      setText(this.hintText, '서로 다른 셋의 기술을 이으세요');
      setText(this.hintTail, ' (각 3초 안)');
    } else {
      const { foldMinDistanceM, shield } = s.data.relay;
      const bonus =
        p.bonus === 'fold'
          ? `길 접기 · 적 ${p.enemies}명 모으기`
          : p.filled.length === 1
            ? `덧대기 · ${foldMinDistanceM}m 벌리면 길 접기`
            : `덧대기 · 보호막 ${shield.amount}`;
      const last = ([0, 1, 2] as Slot[]).filter((v) => !p.filled.includes(v));
      const tail = p.filled.length === 2 ? ` + ${heroInfo(s.data.heroes[last[0]!].id).hint}` : '';
      setText(this.hintTime, `${sec(p.ticksLeft).toFixed(1)}초 · `);
      setText(this.hintText, bonus);
      setText(this.hintTail, tail);
    }

    // 기술과 병사
    const a = s.active;
    const cd = a === null ? 0 : sec(s.heroes[a].skillReadyTick - s.tick);
    setText(this.skillName, a === null ? '대기' : s.data.heroes[a].skill.name);
    setText(this.skillNote, a === null ? '복귀 중' : cd > 0 ? `${cd.toFixed(1)}초` : '사용 가능');
    setVar(this.skill, '--cd', a === null ? 1 : (cd * 60) / s.data.heroes[a].skill.cooldownTicks);
    this.skill.classList.toggle('off', a === null || cd > 0);
    this.skill.classList.toggle('third', p?.readyForThird === true && cd <= 0);
    for (const k of KINDS) {
      const v = this.troops.get(k)!;
      const d = s.data.soldiers[k];
      const wait = sec(s.summonReadyTick[k] - s.tick);
      const short = d.cost - s.command;
      setVar(v.btn, '--cd', (wait * 60) / d.cooldownTicks);
      setText(v.note, s.soldiers.length >= s.data.command.soldierCap ? '정원 12' : wait > 0 ? `${Math.ceil(wait)}초` : short > 0 ? `${short} 부족` : `지휘 ${d.cost}`);
      v.btn.classList.toggle('off', wait > 0 || short > 0 || s.soldiers.length >= s.data.command.soldierCap);
    }
  }
}
