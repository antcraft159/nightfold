import { assignParty, isRecruitOpen, isStageOpen, nextCrafts, nextJoin, train } from '../core/progress';
import { type HeroInfo, HEROES, heroInfo, type Role, ROLES } from '../data/heroes';
import { bossDef, type Party, stageDef, STAGES, TRAINING_COST, TRAINING_MAX } from '../data/stages';
import { el } from './Hud';
import { Portraits } from './portraits';
import type { ProgressKeeper } from './ProgressKeeper';

type Tab = 'go' | 'crew' | 'train' | 'save';
const TABS: readonly [Tab, string][] = [['go', '출전'], ['crew', '대원'], ['train', '훈련'], ['save', '기록']];

/** docs/design.md 6장의 상황별 추천 순서 */
const PRESETS: readonly { name: string; party: Party }[] = [
  { name: '적 모으기', party: ['NF-001-01', 'NF-008-01', 'NF-015-01'] },
  { name: '전열 보호', party: ['NF-001-01', 'NF-015-01', 'NF-008-01'] },
  { name: '포격 버티기', party: ['NF-064-01', 'NF-057-01', 'NF-022-01'] },
  { name: '보스 약점', party: ['NF-050-01', 'NF-071-01', 'NF-036-01'] },
  { name: '대기 회복', party: ['NF-077-01', 'NF-043-01', 'NF-029-01'] },
];

export const button = (text: string, cls: string, onClick: () => void): HTMLButtonElement => {
  const b = el('button', cls, text);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
};
const matches = (h: HeroInfo, query: string, role: string): boolean => {
  const q = query.trim();
  return (role === '' || h.def.role === role) && (q === '' || [h.def.name, h.def.role, h.district, h.def.skill.name].some((v) => v.includes(q)));
};
const howToGet = (id: string): string => {
  const s = STAGES.find((v) => v.rewardHeroId === id || v.recruitId === id || v.joinIds.includes(id) || v.craftIds.includes(id))!;
  if (s.craftIds.includes(id)) return `${s.id} ${s.name} 재도전 승리 (새 대원 ${s.craftIds.indexOf(id) + 1}번째, 한 번에 둘씩)`;
  if (s.joinIds.includes(id)) return `${s.id} ${s.name} 재도전 승리 (${s.joinIds.indexOf(id) + 1}번째 합류)`;
  return s.rewardHeroId === id ? `${s.id} ${s.name} 첫 승리` : `${s.id} 영입 도전 (기지 체력 50% 이상)`;
};

/** 전투 밖 화면: 골목 선택, 편성, 명단, 훈련, 기록 */
export class Home {
  private tab: Tab = 'go';
  stageId: string;
  private query = '';
  readonly portraits = new Portraits();
  private role = '';

  constructor(
    private readonly host: HTMLElement,
    private readonly keeper: ProgressKeeper,
    private readonly onStart: (stageId: string) => void,
  ) {
    this.stageId = this.nextStage();
  }
  /** 열린 골목 가운데 아직 이기지 못한 첫 골목 */
  nextStage(): string {
    const p = this.keeper.progress;
    return STAGES.find((s) => isStageOpen(p, s.id) && !p.cleared.includes(s.id))?.id ?? STAGES.at(-1)!.id;
  }

  /** 전투로 떠날 때 초상 메모리를 돌려준다. */
  release(): void {
    this.portraits.release();
  }
  render(): void {
    this.release();
    if (!isStageOpen(this.keeper.progress, this.stageId)) this.stageId = this.nextStage();
    const focused = (document.activeElement as HTMLElement | null)?.dataset?.key;
    const page = el('main', 'home');
    const head = el('header', 'masthead');
    const nav = el('nav', 'tabs');
    for (const [id, name] of TABS) {
      const b = button(name, 'tab', () => {
        this.tab = id;
        this.render();
      });
      b.dataset.key = `tab-${id}`;
      if (this.tab === id) b.setAttribute('aria-current', 'page');
      nav.append(b);
    }
    head.append(el('h1', '', '밤접이 수선국'), nav);
    page.append(head);
    if (this.keeper.temporary) {
      const warn = el('div', 'warn');
      warn.setAttribute('role', 'alert');
      warn.append(el('p', '', '임시 진행 중입니다. 이 브라우저에 저장하지 못해 창을 닫으면 기록이 사라집니다.'), button('기록 내보내기', '', () => this.keeper.download()));
      page.append(warn);
    }
    page.append(...{ go: () => this.goTab(), crew: () => this.crewTab(), train: () => this.trainTab(), save: () => this.saveTab() }[this.tab]());
    this.host.replaceChildren(page);
    if (!focused || document.querySelector('dialog[open]')) return;
    const again = this.host.querySelector<HTMLButtonElement>(`[data-key="${focused}"]`);
    // 쓰던 버튼이 사라졌거나 잠겼으면 지금 탭으로 옮겨 포커스를 잃지 않는다.
    (again && !again.disabled ? again : this.host.querySelector<HTMLElement>('.tab[aria-current]'))?.focus({ preventScroll: true });
  }

  // ── 출전
  private goTab(): HTMLElement[] {
    const p = this.keeper.progress;
    const stage = stageDef(this.stageId);
    const recruit = isRecruitOpen(p, stage.id);

    const brief = el('section', 'brief');
    const info = el('div', 'info');
    const list = el('dl', 'facts');
    const fact = (k: string, v: string) => list.append(el('dt', '', k), el('dd', '', v));
    fact('보스', bossDef(stage.boss).name);
    if (!p.cleared.includes(stage.id)) fact('첫 승리', `${heroInfo(stage.rewardHeroId).def.name} 합류, 훈련점 3점`);
    else {
      const join = [nextJoin(p, stage.id), ...nextCrafts(p, stage.id)].filter((id): id is string => id !== null);
      const pool = [...stage.joinIds, ...stage.craftIds];
      if (recruit) fact('영입 도전', `기지 체력 50% 이상으로 이기면 ${heroInfo(stage.recruitId!).def.name} 합류`);
      fact('재도전 승리', join.length ? `${join.map((id) => heroInfo(id).def.name).join(', ')} 합류, 훈련점 1점` : '훈련점 1점');
      fact('합류한 대원', `${pool.filter((id) => p.unlocked.includes(id)).length} / ${pool.length}`);
    }
    const start = button(recruit ? '영입 도전' : '전투 시작', 'primary', () => this.onStart(stage.id));
    start.id = 'start';
    info.append(el('p', 'stage-no', `${stage.id} ${stage.name}`), el('p', 'lead', stage.goal), list, start, el('p', 'rotate-note', '전투는 가로 화면에서 진행합니다.'));

    const map = el('div', 'map');
    for (const s of STAGES) {
      const open = isStageOpen(p, s.id);
      const state = !open ? '잠김' : isRecruitOpen(p, s.id) ? '영입 도전' : !p.cleared.includes(s.id) ? '도전 가능' : nextJoin(p, s.id) || nextCrafts(p, s.id).length ? '합류 대기' : '완료';
      const b = button('', `alley ${open ? '' : 'locked'} ${p.cleared.includes(s.id) ? 'done' : ''}`, () => {
        this.stageId = s.id;
        this.render();
      });
      b.dataset.key = `stage-${s.id}`;
      b.disabled = !open;
      b.setAttribute('aria-pressed', String(s.id === stage.id));
      b.append(el('b', '', s.id), el('span', '', s.name), el('small', '', state));
      map.append(b);
    }
    brief.append(info, map);

    const party = el('section', 'party');
    party.append(el('h2', '', '출전 순서'));
    const cards = el('div', 'cards');
    p.party.forEach((id, i) => cards.append(this.partyCard(id, i as 0 | 1 | 2)));
    party.append(cards);
    const ready = PRESETS.filter((v) => v.party.every((id) => p.unlocked.includes(id)));
    const row = el('div', 'presets');
    row.append(el('span', '', '추천 순서'));
    for (const v of ready) {
      const b = button(v.name, 'small', () => void this.keeper.commit((q) => (v.party.every((id) => q.unlocked.includes(id)) ? { ...q, party: v.party } : q)));
      b.title = v.party.map((id) => heroInfo(id).def.name).join(' → ');
      b.dataset.key = `preset-${v.name}`;
      b.setAttribute('aria-pressed', String(v.party.every((id, i) => p.party[i] === id)));
      row.append(b);
    }
    party.append(row);
    return [brief, party, this.howTo()];
  }
  private partyCard(id: string, slot: 0 | 1 | 2): HTMLElement {
    const h = heroInfo(id);
    const card = el('article', 'card');
    const name = el('h3', '', h.def.name);
    name.append(el('small', '', h.def.role));
    const change = button('대원 바꾸기', 'small', () => void this.pick(slot));
    change.dataset.key = `slot-${slot}`;
    change.setAttribute('aria-label', `${slot + 1}번 ${h.def.name} 바꾸기`);
    card.append(this.portraits.make(id, 112), el('span', 'order', String(slot + 1)), name, el('p', 'quote', `“${h.line}”`), el('p', '', `${h.def.skill.name}: ${h.skill}`), el('p', 'fin', `세 번째로 쓰면: ${h.third}`), change);
    return card;
  }
  private async pick(slot: 0 | 1 | 2): Promise<void> {
    const p = this.keeper.progress;
    this.query = this.role = '';
    const wrap = el('div', 'picker');
    const faces = new Portraits(); // 뒤의 처음 화면이 다시 그려져도 창의 초상은 남는다.
    const picked = await new Promise<string | null>((done) => {
      const d = el('dialog', 'ask wide');
      let result: string | null = null;
      const draw = this.filtered(
        HEROES.filter((h) => p.unlocked.includes(h.def.id)),
        (h) => {
          const at = p.party.indexOf(h.def.id);
          const b = button('', 'pick', () => {
            result = h.def.id;
            d.close();
          });
          const text = el('span');
          text.append(el('b', '', h.def.name), el('small', '', `${h.def.role}${at >= 0 ? `, 지금 ${at + 1}번` : ''}`), el('span', '', h.skill));
          b.append(faces.make(h.def.id, 56), text);
          return b;
        },
      );
      wrap.append(el('h2', '', `${slot + 1}번에 설 대원`), draw, button('그만두기', '', () => d.close()));
      wrap.classList.add('sheet');
      d.append(wrap);
      d.addEventListener('close', () => {
        faces.release();
        d.remove();
        done(result);
      });
      document.body.append(d);
      d.showModal();
    });
    if (picked) await this.keeper.commit((q) => assignParty(q, slot, picked));
    this.host.querySelector<HTMLElement>(`[data-key="slot-${slot}"]`)?.focus({ preventScroll: true });
  }
  private howTo(): HTMLElement {
    const how = el('section', 'how');
    const rules = el('div');
    rules.append(
      el('h2', '', '셋을 이어 길을 바꾸기'),
      el('p', '', '3초 안에 서로 다른 세 대원의 기술을 이으세요. 첫 기술과 세 번째 기술을 쓴 자리가 4m 이상 떨어지면 사이의 적이 한곳에 모이고(길 접기), 가까우면 아군이 보호막을 얻습니다(덧대기).'),
    );
    const keys = el('table');
    for (const [k, v] of [['← → 또는 A D', '이동. 기본 공격은 자동입니다'], ['1 2 3', '대원 교대'], ['Space', '기술'], ['Q W E', '방패병, 사수, 공성병 소환'], ['Esc', '일시정지']] as const) {
      const tr = el('tr');
      tr.append(el('th', '', k), el('td', '', v));
      keys.append(tr);
    }
    how.append(rules, keys);
    return how;
  }

  // ── 대원 명단
  /** 이름·구역·기술 검색과 역할 거르기. 목록만 다시 그려 입력 중인 글자를 지킨다. */
  private filtered(heroes: readonly HeroInfo[], item: (h: HeroInfo) => HTMLElement): HTMLElement {
    const box = el('div', 'finder');
    const bar = el('div', 'bar');
    const q = el('input');
    q.type = 'search';
    q.placeholder = '이름, 구역, 기술';
    q.setAttribute('aria-label', '대원 검색');
    q.value = this.query;
    const sel = el('select');
    sel.setAttribute('aria-label', '역할');
    for (const r of ['', ...ROLES]) sel.append(new Option(r || '모든 역할', r, false, r === this.role));
    const list = el('div', 'list');
    const draw = () => {
      const found = heroes.filter((h) => matches(h, this.query, this.role));
      list.replaceChildren(...(found.length ? found.map(item) : [el('p', 'none', '조건에 맞는 대원이 없습니다.')]));
    };
    q.addEventListener('input', () => {
      this.query = q.value;
      draw();
    });
    sel.addEventListener('change', () => {
      this.role = sel.value;
      draw();
    });
    bar.append(q, sel);
    box.append(bar, list);
    draw();
    return box;
  }
  private crewTab(): HTMLElement[] {
    const p = this.keeper.progress;
    const s = el('section', 'crewlist');
    s.append(
      el('h2', '', `대원 ${p.unlocked.length} / ${HEROES.length}`),
      this.filtered(HEROES, (h) => {
        const own = p.unlocked.includes(h.def.id);
        const card = el('article', `row-card ${own ? '' : 'locked'}`);
        const text = el('div');
        const name = el('h3', '', h.def.name);
        name.append(el('small', '', `${h.def.role}, ${h.district}`));
        text.append(name);
        if (!own) text.append(el('p', 'fin', `얻는 법: ${howToGet(h.def.id)}`));
        text.append(el('p', '', `${h.def.skill.name} (${h.def.skill.cooldownTicks / 60}초): ${h.skill}`), el('p', '', `세 번째: ${h.third}`));
        card.append(this.portraits.make(h.def.id, 84), text);
        return card;
      }),
    );
    return [s];
  }

  // ── 훈련
  private trainTab(): HTMLElement[] {
    const p = this.keeper.progress;
    const s = el('section', 'training');
    s.append(el('h2', '', `훈련점 ${p.points}점`), el('p', '', `한 단계에 ${TRAINING_COST}점이 들고, 그 역할 대원의 공격력이 2%씩 오릅니다.`));
    const rows = el('div', 'rows');
    for (const role of ROLES) {
      const lv = p.training[role];
      const row = el('div', 'train-row');
      const pips = el('span', 'pips');
      pips.setAttribute('role', 'img');
      pips.setAttribute('aria-label', `${lv}단계`);
      for (let i = 0; i < TRAINING_MAX; i++) pips.append(el('i', i < lv ? 'on' : ''));
      const b = button(lv >= TRAINING_MAX ? '최고 단계' : `훈련 (${TRAINING_COST}점)`, 'small', () => void this.keeper.commit((q) => train(q, role as Role)));
      b.disabled = lv >= TRAINING_MAX || p.points < TRAINING_COST;
      b.dataset.key = `train-${role}`;
      b.setAttribute('aria-label', `${role} 훈련`);
      row.append(el('b', '', role), pips, el('span', '', `공격력 +${lv * 2}%`), b);
      rows.append(row);
    }
    s.append(rows);
    return [s];
  }

  // ── 기록
  private saveTab(): HTMLElement[] {
    const p = this.keeper.progress;
    const s = el('section', 'saves');
    const file = el('input');
    file.type = 'file';
    file.accept = 'application/json,.json';
    file.hidden = true;
    file.addEventListener('change', () => {
      const f = file.files?.[0];
      file.value = '';
      if (f) void this.keeper.importFile(f);
    });
    const acts = el('div', 'presets');
    const exp = button('내보내기', 'small', () => this.keeper.download());
    const imp = button('가져오기', 'small', () => file.click());
    const reset = button('처음부터 다시', 'small', () => void this.keeper.reset());
    [exp, imp, reset].forEach((b, i) => (b.dataset.key = `save-${i}`));
    acts.append(exp, imp, reset, file);
    s.append(
      el('h2', '', '진행 기록'),
      el('p', '', `완료한 골목 ${p.cleared.length} / ${STAGES.length}, 대원 ${p.unlocked.length} / ${HEROES.length}, 훈련점 ${p.points}점`),
      el('p', '', this.keeper.temporary ? '저장되지 않은 임시 상태입니다.' : p.revision ? '이 브라우저에 저장돼 있습니다.' : '첫 전투를 마치면 이 브라우저에 저장합니다.'),
      el('p', '', '기록은 다른 기기와 자동으로 맞춰지지 않습니다. 브라우저 데이터를 지우면 함께 사라지니 가끔 내보내 두세요.'),
      acts,
    );
    return [s];
  }
}
