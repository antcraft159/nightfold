import { stepBattle } from '../src/core/battle';
import { computeDamage, defOf, hitAlly, takenMultOf } from '../src/core/combat';
import { type BattleState, type Enemy, EPS, IDLE, type Slot } from '../src/core/state';
import type { MinionKind } from '../src/data/battleData';

interface Timed {
  until: number;
}
/** 지금 엔진에 없는 개념을 전투 상태 바깥에 두고 stepBattle 앞뒤에서 처리한다. */
export interface Lab {
  s: BattleState;
  slot: Slot;
  /** 나중에 특정 적에게 들어가는 타격 */
  delayed: { enemyId: number; tick: number; atk: number; scale: number }[];
  haste: (Timed & { bonus: number })[];
  intercept: (Timed & { left: number }) | null;
  evadeUntil: number;
  barrier: (Timed & { id: number; x: number }) | null;
  taunts: (Timed & { enemyId: number })[];
  vulnerable: (Timed & { enemyId: number; bonus: number })[];
  nextHitBonus: number;
}
export const newLab = (s: BattleState, slot: Slot): Lab => ({
  s, slot, delayed: [], haste: [], intercept: null, evadeUntil: 0, barrier: null, taunts: [], vulnerable: [], nextHitBonus: 0,
});

/** 도발된 적은 대원에게 다가가 대원만 때린다. 엔진의 이동·공격은 그동안 멈춰 둔다. */
function driveTaunted(lab: Lab, e: Enemy): void {
  const { s } = lab;
  if (s.active === null || !(e.kind in s.data.enemies)) return;
  const def = s.data.enemies[e.kind as MinionKind];
  const gap = s.heroX - e.x;
  if (Math.abs(gap) > def.attackRangeM + EPS) e.x += Math.sign(gap) * Math.min(Math.abs(gap), def.speedMps / s.data.ticksPerSecond);
  else if (s.tick >= e.attackReadyTick) {
    e.attackReadyTick = s.tick + def.attackTicks;
    hitAlly(s, { t: 'hero', slot: s.active }, def.atk, e.kind);
  }
}

export function stepLab(lab: Lab): void {
  const { s } = lab;
  const alive = (v: Timed) => s.tick < v.until;

  for (const d of lab.delayed) {
    const e = d.tick <= s.tick ? s.enemies.find((v) => v.id === d.enemyId) : undefined;
    if (e) s.pending.push({ ref: { t: 'enemy', id: e.id }, amount: computeDamage(d.atk, d.scale, defOf(s, e), takenMultOf(s, e)), source: 'ally', heavy: true });
  }
  lab.delayed = lab.delayed.filter((d) => d.tick > s.tick);

  if (lab.intercept && alive(lab.intercept)) {
    const n = Math.min(lab.intercept.left, s.shells.length);
    s.shells.splice(0, n);
    lab.intercept.left -= n;
  }
  if (s.tick < lab.evadeUntil) s.shells = s.shells.filter((v) => v.landTick > s.tick || Math.abs(v.x - s.heroX) > 1.5 + EPS);

  lab.taunts = lab.taunts.filter(alive);
  const held = lab.taunts.flatMap((t) => {
    const e = s.enemies.find((v) => v.id === t.enemyId);
    if (!e) return [];
    driveTaunted(lab, e);
    const saved = e.recoverUntil;
    e.recoverUntil = s.tick + 1;
    return [{ e, saved }];
  });

  const ready = new Map(s.soldiers.map((u) => [u.id, u.attackReadyTick]));
  const now = s.tick;
  stepBattle(s, IDLE);
  for (const { e, saved } of held) e.recoverUntil = saved;

  lab.haste = lab.haste.filter((h) => now < h.until);
  const bonus = Math.max(0, ...lab.haste.map((h) => h.bonus));
  if (bonus > 0)
    for (const u of s.soldiers)
      if (u.attackReadyTick !== ready.get(u.id)) u.attackReadyTick = now + Math.round((u.attackReadyTick - now) / (1 + bonus));

  // 벽은 제자리에 선 방패병으로 대신한다. 공격하지 않고 시간이 지나면 사라진다.
  const b = lab.barrier;
  if (b) {
    const u = s.soldiers.find((v) => v.id === b.id);
    if (u) u.x = b.x;
    if (!u || s.tick >= b.until) {
      s.soldiers = s.soldiers.filter((v) => v.id !== b.id);
      lab.barrier = null;
    }
  }

  lab.vulnerable = lab.vulnerable.filter((v) => now < v.until);
  for (const ev of [...s.events]) {
    if (ev.type === 'damage' && ev.target === 'enemy') {
      const v = lab.vulnerable.find((w) => w.enemyId === ev.id);
      const e = v && s.enemies.find((w) => w.id === ev.id);
      if (v && e) e.hp = Math.max(0, e.hp - Math.round(ev.amount * v.bonus));
    }
    if (ev.type === 'attack' && ev.by === 'hero' && lab.nextHitBonus > 0) {
      const e = s.enemies.find((w) => Math.abs(w.x - ev.toX) < 0.01);
      if (e) e.hp = Math.max(0, e.hp - lab.nextHitBonus);
      lab.nextHitBonus = 0;
    }
  }
}
