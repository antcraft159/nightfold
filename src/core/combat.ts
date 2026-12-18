import { type BattleState, type DamageSource, type Enemy, EPS, isBoss, isStaggered, type PendingDamage, type Shield, shieldOf, type Slot, type Soldier, type TargetRef, troops } from './state';

/** 공격력 × 배율 × 100 ÷ (100 + 방어력) × 받는 피해 배율. 타격마다 마지막에 반올림한다. */
export function computeDamage(atk: number, scale: number, def: number, takenMult = 1): number {
  return Math.round((atk * scale * 100 * takenMult) / (100 + Math.max(0, def)) + 1e-9);
}

/** 취약 효과가 겹치면 가장 높은 하나만 적용한다 (설계서 4장). */
export function takenMultOf(s: BattleState, e: Enemy): number {
  const stagger = isBoss(e) && isStaggered(s) ? s.data.boss.stagger.damageTakenMult : 1;
  return Math.max(stagger, s.tick < e.vulnUntil ? 1 + e.vulnBonus : 1);
}

export const defOf = (s: BattleState, e: Enemy): number => Math.max(0, e.def - (s.tick < e.defDownUntil ? e.defDown : 0));

/** 여울틀이 피해를 대신 받는 동안의 추가 방어력까지 더한다. */
export function heroDefense(s: BattleState, slot: Slot): number {
  const up = s.heroes[slot].defUp;
  const base = s.data.heroes[slot].def + (s.tick < up.until ? up.amount : 0);
  return s.guards.reduce((d, g) => (g.slot === slot && s.tick < g.until ? Math.max(d, base + g.defBonus) : d), base);
}

export function hitEnemy(s: BattleState, e: Enemy, atk: number, scale: number, heavy = false): void {
  s.pending.push({ ref: { t: 'enemy', id: e.id }, amount: computeDamage(atk, scale, defOf(s, e), takenMultOf(s, e)), source: 'ally', heavy });
}

export function hitAlly(s: BattleState, ref: TargetRef, atk: number, source: DamageSource): void {
  const def = ref.t === 'hero' ? heroDefense(s, ref.slot) : 0;
  s.pending.push({ ref, amount: computeDamage(atk, 1, def), source, heavy: source === 'slam' || source === 'calendar' || source === 'plates' });
}

export function grantShield(s: BattleState, u: { shield: Shield }, amount: number, durationTicks: number): void {
  // 더 큰 쪽 하나만 남긴다. 작은 보호막으로 큰 보호막의 시간을 늘릴 수 없다.
  const left = shieldOf(s, u);
  const until = s.tick + durationTicks;
  if (amount > left) u.shield = { amount, until };
  else if (amount === left) u.shield.until = Math.max(u.shield.until, until);
}

/** 보호막부터 깎고 남은 값만 체력에 반영한다. */
function absorb(s: BattleState, u: { hp: number; shield: Shield }, amount: number): { lost: number; absorbed: number } {
  const absorbed = Math.min(shieldOf(s, u), amount);
  u.shield.amount -= absorbed;
  const lost = Math.min(u.hp, amount - absorbed);
  u.hp -= lost;
  return { lost, absorbed };
}

const missing = (u: Soldier) => u.maxHp - u.hp;
/** 잃은 체력이 많은 순, 같으면 먼저 생성된 순 */
export const mostHurt = (s: BattleState): Soldier[] => troops(s).filter((u) => missing(u) > 0).sort((a, b) => missing(b) - missing(a) || a.id - b.id);

export function healSoldier(s: BattleState, u: Soldier, amount: number): void {
  const gain = Math.min(missing(u), Math.round(amount));
  if (gain <= 0) return;
  u.hp += gain;
  s.events.push({ type: 'heal', target: 'soldier', id: u.id, x: u.x, amount: gain, bench: false });
}
export function healHero(s: BattleState, slot: Slot, amount: number): void {
  const h = s.heroes[slot];
  const gain = Math.min(s.data.heroes[slot].hp - h.hp, Math.round(amount));
  if (h.hp <= 0 || gain <= 0) return;
  h.hp += gain;
  s.events.push({ type: 'heal', target: 'hero', id: slot, x: s.heroX, amount: gain, bench: slot !== s.active });
}

/** 여울틀이 병사 대신 받는 몫을 떼어 내고 병사에게 남는 피해를 돌려준다. */
function shareWithGuard(s: BattleState, u: Soldier, amount: number, report: (slot: Slot, lost: number, absorbed: number) => void): number {
  // 대기석에서 쓰러지지는 않는다. 더 버틸 수 없으면 대신 받지 않는다.
  const g = s.guards.find((v) => s.tick < v.until && v.left > 0 && s.heroes[v.slot].hp > 1 && Math.abs(v.x - u.x) <= v.radiusM + EPS);
  if (!g) return amount;
  const taken = Math.min(g.left, Math.round(amount * g.share));
  g.left -= taken;
  const h = s.heroes[g.slot];
  const dealt = computeDamage(taken, 1, heroDefense(s, g.slot));
  const absorbed = Math.min(shieldOf(s, h), dealt);
  h.shield.amount -= absorbed;
  const lost = Math.min(h.hp - 1, dealt - absorbed);
  h.hp -= lost;
  report(g.slot, lost, absorbed);
  if (h.hp <= 1) g.left = 0;
  return amount - taken;
}

function applyOne(s: BattleState, p: PendingDamage): void {
  const emit = (target: 'hero' | 'soldier' | 'enemy' | 'base' | 'cutter', id: number, x: number, amount: number, absorbed = 0) =>
    s.events.push({ type: 'damage', target, id, x, amount, absorbed, heavy: p.heavy });
  const record = (lost: number) => {
    if (p.source !== 'ally') s.stats.taken[p.source] = (s.stats.taken[p.source] ?? 0) + lost;
  };
  switch (p.ref.t) {
    case 'hero': {
      const h = s.heroes[p.ref.slot];
      if (h.hp <= 0) return;
      const { lost, absorbed } = absorb(s, h, p.amount);
      record(lost);
      emit('hero', h.slot, s.heroX, lost, absorbed);
      return;
    }
    case 'soldier': {
      const id = p.ref.id;
      const u = s.soldiers.find((v) => v.id === id);
      if (!u || u.hp <= 0) return;
      const { lost, absorbed } = absorb(
        s,
        u,
        shareWithGuard(s, u, p.amount, (slot, guardLost, guardAbsorbed) => {
          record(guardLost);
          if (slot === s.active) emit('hero', slot, s.heroX, guardLost, guardAbsorbed);
        }),
      );
      record(lost);
      emit('soldier', u.id, u.x, lost, absorbed);
      return;
    }
    case 'enemy': {
      const id = p.ref.id;
      const e = s.enemies.find((v) => v.id === id);
      if (!e) return;
      // 같은 틱의 마무리 타격은 앞 타격으로 쓰러졌어도 그 자리에 표시한다.
      const absorbed = Math.min(shieldOf(s, e), p.amount);
      e.shield.amount -= absorbed;
      e.hp = Math.max(0, e.hp - (p.amount - absorbed));
      emit('enemy', e.id, e.x, p.amount - absorbed, absorbed);
      return;
    }
    case 'base': {
      const lost = Math.min(s.baseHp, p.amount);
      s.baseHp -= lost;
      record(lost);
      emit('base', 0, s.data.base.x, lost);
      return;
    }
    case 'cutter':
      if (s.cutterLocked) return;
      s.cutterHp = Math.max(0, s.cutterHp - p.amount);
      emit('cutter', 0, s.data.cutter.x, p.amount);
  }
}

export function applyPending(s: BattleState): void {
  for (const p of s.pending) applyOne(s, p);
  s.pending.length = 0;
}
