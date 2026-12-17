import { type BattleState, type DamageSource, type Enemy, type PendingDamage, type Shield, type TargetRef, isStaggered, shieldOf } from './state';

/** 공격력 × 배율 × 100 ÷ (100 + 방어력) × 받는 피해 배율. 타격마다 마지막에 반올림한다. */
export function computeDamage(atk: number, scale: number, def: number, takenMult = 1): number {
  return Math.round((atk * scale * 100 * takenMult) / (100 + Math.max(0, def)) + 1e-9);
}

export function takenMultOf(s: BattleState, e: Enemy): number {
  return e.kind === 'warden' && isStaggered(s) ? s.data.boss.stagger.damageTakenMult : 1;
}

export function hitEnemy(s: BattleState, e: Enemy, atk: number, scale: number, heavy = false): void {
  s.pending.push({ ref: { t: 'enemy', id: e.id }, amount: computeDamage(atk, scale, e.def, takenMultOf(s, e)), source: 'ally', heavy });
}

export function hitAlly(s: BattleState, ref: TargetRef, atk: number, source: DamageSource): void {
  const def = ref.t === 'hero' ? s.data.heroes[ref.slot].def : 0;
  s.pending.push({ ref, amount: computeDamage(atk, 1, def), source, heavy: source === 'slam' });
}

export function grantShield(s: BattleState, u: { shield: Shield }, amount: number, durationTicks: number): void {
  u.shield = { amount: Math.max(shieldOf(s, u), amount), until: Math.max(u.shield.until, s.tick + durationTicks) };
}

/** 보호막부터 깎고 남은 값만 체력에 반영한다. */
function absorb(s: BattleState, u: { hp: number; shield: Shield }, amount: number): { lost: number; absorbed: number } {
  const absorbed = Math.min(shieldOf(s, u), amount);
  u.shield.amount -= absorbed;
  const lost = Math.min(u.hp, amount - absorbed);
  u.hp -= lost;
  return { lost, absorbed };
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
      const { lost, absorbed } = absorb(s, u, p.amount);
      record(lost);
      emit('soldier', u.id, u.x, lost, absorbed);
      return;
    }
    case 'enemy': {
      const id = p.ref.id;
      const e = s.enemies.find((v) => v.id === id);
      if (!e) return;
      // 같은 틱의 마무리 타격은 앞 타격으로 쓰러졌어도 그 자리에 표시한다.
      e.hp = Math.max(0, e.hp - p.amount);
      emit('enemy', e.id, e.x, p.amount);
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
