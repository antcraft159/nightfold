import type { MinionKind } from '../data/battleData';
import { craftScale, type Effect, EFFECTS as E, type Form, FORMS as F, craftRole } from '../data/crafts';
import { grantShield, healHero, hitEnemy } from './combat';
import type { Extra, JobRole } from '../data/jobs';
import { ahead, applyExtra, around, finish, front } from './jobs';
import { addStagger, clampHeroX, inkEnemy } from './skills';
import { type BattleState, type Enemy, EPS, isBoss, isMinion, shieldOf, type Slot } from './state';

const real = (e: Enemy) => e.kind !== 'wall';
/** 형태가 고르는 적. 움직이는 형태는 이미 움직인 뒤에 부른다(from: 떠난 자리). */
function pick(s: BattleState, form: Form, from: number): Enemy[] {
  switch (form) {
    case 'jab':
      return ahead(s, F.jab.rangeM).slice(0, 1);
    case 'rake':
      return ahead(s, F.rake.rangeM);
    case 'whirl':
      return around(s, F.whirl.rangeM).filter(real);
    case 'far':
      return ahead(s, F.far.rangeM).slice(-1);
    case 'cluster': {
      let best: Enemy[] = [];
      for (const c of around(s, F.cluster.rangeM).filter(real)) {
        const group = s.enemies.filter((e) => real(e) && Math.abs(e.x - c.x) <= F.cluster.radiusM + EPS);
        if (group.length > best.length) best = group;
      }
      return best;
    }
    case 'rush':
      return s.enemies.filter((e) => real(e) && e.x >= Math.min(from, s.heroX) - EPS && e.x <= Math.max(from, s.heroX) + EPS);
    case 'vault':
      return around(s, F.vault.radiusM).filter(real);
    case 'pierce':
      return ahead(s, F.pierce.rangeM).slice(0, F.pierce.targets);
    case 'chain': {
      const list = ahead(s, F.chain.rangeM).slice(0, 1);
      while (list.length && list.length < F.chain.targets) {
        const last = list.at(-1)!;
        const next = s.enemies
          .filter((e) => real(e) && !list.includes(e) && Math.abs(e.x - last.x) <= F.chain.hopM + EPS)
          .sort((a, b) => Math.abs(a.x - last.x) - Math.abs(b.x - last.x) || a.id - b.id)[0];
        if (!next) break;
        list.push(next);
      }
      return list;
    }
    case 'pick':
      return ahead(s, F.pick.rangeM).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp || a.id - b.id).slice(0, 1);
  }
}

export const craftHasTarget = (s: BattleState, form: Form): boolean => form === 'rush' || form === 'vault' || pick(s, form, s.heroX).length > 0;

function affect(s: BattleState, slot: Slot, effect: Effect, list: Enemy[], atk: number): void {
  const n = list.length;
  switch (effect) {
    case 'edge':
    case 'strip':
      return;
    case 'frost':
      for (const e of list) {
        e.slowAmount = Math.max(s.tick < e.slowUntil ? e.slowAmount : 0, E.frost.slow);
        e.slowUntil = Math.max(e.slowUntil, s.tick + E.frost.ticks);
      }
      return;
    case 'doze':
      for (const e of list) if (isMinion(e)) e.stunUntil = Math.max(e.stunUntil, s.tick + E.doze.stunTicks);
      if (list.some(isBoss)) addStagger(s, E.doze.bossStagger);
      return;
    case 'ink':
      for (const e of list) inkEnemy(s, e, E.ink.ticks);
      return;
    case 'rust':
      for (const e of list) {
        e.defDown = Math.max(s.tick < e.defDownUntil ? e.defDown : 0, E.rust.defDown);
        e.defDownUntil = Math.max(e.defDownUntil, s.tick + E.rust.ticks);
      }
      return;
    case 'crack':
      for (const e of list) {
        e.vulnBonus = Math.max(s.tick < e.vulnUntil ? e.vulnBonus : 0, E.crack.bonus);
        e.vulnUntil = Math.max(e.vulnUntil, s.tick + E.crack.ticks);
        s.events.push({ type: 'aura', what: 'vuln', x: e.x });
      }
      return;
    case 'gust':
      for (const e of list.filter(isMinion)) {
        e.x = Math.min(s.data.cutter.x - 1, Math.max(0, e.x + (e.x >= s.heroX ? E.gust.pushM : -E.gust.pushM)));
        e.heldBy = null;
      }
      return;
    case 'pull':
      for (const e of list.filter(isMinion)) {
        const gap = e.x - s.heroX;
        e.x -= Math.sign(gap) * Math.min(Math.abs(gap), E.pull.pullM);
        e.heldBy = null;
      }
      return;
    case 'burn':
      for (const e of list) for (let i = 1; i <= E.burn.hits; i++) s.tracked.push({ enemyId: e.id, tick: s.tick + E.burn.everyTicks * i, atk, scale: E.burn.scale });
      return;
    case 'offbeat':
      for (const e of list.filter(isMinion)) e.attackReadyTick = s.tick + s.data.enemies[e.kind as MinionKind].attackTicks;
      return;
    case 'dew':
      if (n) healHero(s, slot, E.dew.heal * Math.min(n, E.dew.cap));
      return;
    case 'drum': {
      const gain = Math.min(s.data.command.cap - s.command, E.drum.gain * Math.min(n, E.drum.cap));
      s.command += gain;
      if (gain > 0) s.events.push({ type: 'gain', what: 'command', x: s.heroX, amount: gain });
      return;
    }
    case 'flag':
      for (const e of list.filter(isMinion)) {
        e.tauntUntil = Math.max(e.tauntUntil, s.tick + E.flag.tauntTicks);
        e.heldBy = null;
        s.events.push({ type: 'aura', what: 'taunt', x: e.x });
      }
      if (n) grantShield(s, s.heroes[slot], E.flag.shield, E.flag.shieldTicks);
      return;
    case 'paste': {
      const u = front(s, 1)[0];
      if (u && n) grantShield(s, u, E.paste.shield * Math.min(n, E.paste.cap), E.paste.ticks);
    }
  }
}

/** 형태대로 적을 골라 때리고 → 효과를 남기고 → (세 번째면) 역할 마무리 */
export function castCraft(s: BattleState, slot: Slot, skill: { form: Form; effect: Effect; role?: JobRole; extra?: Extra }, atk: number, third: boolean): void {
  const { form, effect } = skill;
  const from = s.heroX;
  if (form === 'rush') s.heroX = clampHeroX(s, from + s.facing * F.rush.moveM);
  if (form === 'vault') s.heroX = clampHeroX(s, from + s.facing * F.vault.moveM);
  const list = pick(s, form, from);
  const scale = craftScale(form, effect);
  if (effect === 'strip') for (const e of list) e.shield.amount -= Math.min(shieldOf(s, e), E.strip.strip);
  for (const e of list) hitEnemy(s, e, atk, scale);
  affect(s, slot, effect, list, atk);
  if (form === 'whirl' || form === 'vault') s.events.push({ type: 'strike', x: s.heroX, radiusM: form === 'whirl' ? F.whirl.rangeM : F.vault.radiusM });
  else if (form !== 'rush' && form !== 'jab' && form !== 'rake') for (const e of list) s.events.push({ type: 'snipe', fromX: s.heroX, toX: e.x });
  if (skill.extra) applyExtra(s, slot, skill.extra);
  if (third) finish(s, slot, skill.role ?? craftRole(form, effect), atk, list[0], from);
}
