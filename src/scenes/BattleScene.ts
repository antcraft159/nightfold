import Phaser from 'phaser';
import { THEMES } from '../art/campaign';
import { C, type Motion, partOf, PARTS, type PartName, renderGround, renderHouses, renderPart, renderSky, type Rig, rigOf } from '../art/paper';
import type { Cue, Sound } from '../audio/Sound';
import { previewRelay } from '../core/relay';
import type { BattleSession } from '../core/session';
import { bossDanger, type BattleEvent, type BattleState, type Enemy, isBoss, isInked, isStaggered, isStunned, shieldOf, type Slot, type Soldier } from '../core/state';
import { ASSUMED, type BossKind } from '../data/battleData';
import { HEROES } from '../data/heroes';
import { AURA_TEXT, ROLE_CUE, SKILL_CUE } from './cues';
import { craftRole } from '../data/crafts';
import { JOBS } from '../data/jobs';

export const FIELD_W = 1280;
export const FIELD_H = 476;
const PPM = 40; // 1280px 에 32m
const LEFT_PAD_M = 4;
const WORLD_W = (100 + LEFT_PAD_M + 6) * PPM;
const GROUND_TOP = 338;
const FOOT_Y = 376;
const TEX = 2;

const px = (m: number) => (m + LEFT_PAD_M) * PPM;
const hex = (c: string) => Number.parseInt(c.slice(1), 16);
const COL = {
  ink: hex(C.ink), deep: hex(C.inkDeep), paper: hex(C.paper), brass: hex(C.brass), teal: hex(C.teal),
  danger: hex(C.danger), cold: hex(C.cold), copper: hex(C.copper),
};
/** 쓰이지 않은 그림을 이만큼(초) 지나면 내린다. 다시 필요하면 그때 새로 그린다. */
const IDLE_SEC = 15;
const laneY = (id: number) => FOOT_Y + [0, -11, 9, -5, 14, 4][id % 6]!;

/** 한 점에 모인 유닛도 세어 볼 수 있게 그림만 조금 벌린다. 판정 위치는 그대로다. */
const spread = (id: number) => ((id * 2) % 5 - 2) * 8;

export interface SceneLink {
  session: BattleSession;
  sound: Sound;
  shake: () => boolean;
  /** 사용자가 고른 '가벼운 화면' */
  light: () => boolean;
  onFrame: (events: BattleEvent[]) => void;
}

/** 보스는 영입 뒤의 대원과 같은 인물이다. 크게 그려 쓴다. */
const bossHeroId = (kind: BossKind): string | undefined => HEROES.find((h) => h.recruitOf === kind)?.def.id;
const BOSS_SCALE = 1.75;

interface RigView {
  root: Phaser.GameObjects.Container;
  body: Phaser.GameObjects.Image;
  extras: { img: Phaser.GameObjects.Image; motion: Motion; x: number; y: number; side: 1 | -1 }[];
}
interface UnitView {
  rig?: RigView;
  root: Phaser.GameObjects.Container;
  body: Phaser.GameObjects.Image;
  blade?: Phaser.GameObjects.Image;
  x: number;
  y: number;
  kind: string;
  hop: number;
  lunge: number;
  flash: number;
  seen: boolean;
}
interface Scrap { x: number; y: number; vx: number; vy: number; rot: number; spin: number; life: number; max: number; size: number; color: number }
interface Bolt { x0: number; y0: number; x1: number; y1: number; t: number; dur: number; arc: number; color: number; size: number }
interface Ring { x: number; r: number; life: number; max: number; color: number }
interface FoldFx { from: number; to: number; life: number }

/** 전투 상태를 읽어 그리기만 한다. 피해나 판정은 여기서 계산하지 않는다. */
export class BattleScene extends Phaser.Scene {
  private link!: SceneLink;
  private under!: Phaser.GameObjects.Graphics;
  private over!: Phaser.GameObjects.Graphics;
  private units = new Map<number, UnitView>();
  private heroes: RigView[] = [];
  private props = new Map<number, Phaser.GameObjects.Image>();
  private heroX = 0;
  private heroAct = 0;
  private heroFlash = 0;
  private numbers: { t: Phaser.GameObjects.Text; life: number; vx: number }[] = [];
  private scraps: Scrap[] = [];
  private bolts: Bolt[] = [];
  private rings: Ring[] = [];
  private folds: FoldFx[] = [];
  private lock!: Phaser.GameObjects.Image;
  private cutter!: Phaser.GameObjects.Image;
  private cutterFlash = 0;
  private relayLabel!: Phaser.GameObjects.Text;
  private shellHints!: [Phaser.GameObjects.Text, Phaser.GameObjects.Text];
  private lastNow = 0;
  private clock = 0;
  private tickSoundAt = 0;
  private slowFrames = 0;
  /** 느린 기기에서 저절로 오르는 단계. 1: 장식 줄임, 2: 해상도도 줄임 */
  private strain: 0 | 1 | 2 = 0;
  private idle = new Map<PartName, number>();
  private sweepAt = 0;
  private shakeLeft = 0;

  constructor() {
    super('battle');
  }
  init(link: SceneLink): void {
    this.link = link;
  }

  create(): void {
    this.units.clear();
    this.props.clear();
    this.heroes = [];
    this.numbers = [];
    this.scraps = [];
    this.bolts = [];
    this.rings = [];
    this.folds = [];
    this.clock = this.heroAct = this.heroFlash = this.cutterFlash = this.shakeLeft = this.tickSoundAt = this.sweepAt = this.slowFrames = 0;
    this.idle.clear();
    this.makeTextures();

    this.add.image(0, 0, 'sky').setOrigin(0).setScrollFactor(0).setDepth(0);
    for (let i = 0; i < 3; i++) {
      this.add.image(i * 1280 - 40, GROUND_TOP + 2, 'far').setOrigin(0, 1).setScrollFactor(0.3, 1).setDepth(1);
      this.add.image(i * 1280 - 40, GROUND_TOP + 2, 'near').setOrigin(0, 1).setScrollFactor(0.62, 1).setDepth(2);
    }
    for (let x = 0; x < WORLD_W; x += 1280) this.add.image(x, GROUND_TOP, 'ground').setOrigin(0).setDepth(3);

    const d = this.link.session.state.data;
    this.stand('bureau', d.base.x, GROUND_TOP + 14, 10);
    this.stand('beacon', d.beacon.x, GROUND_TOP + 12, 10);
    this.stand('flag', d.center.x, GROUND_TOP + 12, 10);
    this.cutter = this.stand('cutter', d.cutter.x + 1.2, GROUND_TOP + 30, 10);
    this.lock = this.stand('lock', d.cutter.x + 1.7, GROUND_TOP - 90, 11);
    for (const [m, name] of [[25, '첫 봉화'], [50, '중앙 거점'], [75, '경고선'], [100, '재단기']] as const)
      this.label(px(m), 452, `${m}m ${name}`, 15, C.copperDark).setDepth(4);

    this.under = this.add.graphics().setDepth(20);
    this.over = this.add.graphics().setDepth(900);
    this.relayLabel = this.label(0, 0, '', 17, C.paper).setDepth(910).setVisible(false);
    this.relayLabel.setStroke(C.inkDeep, 5);
    this.shellHints = [0, 1].map((i) =>
      this.label(i ? FIELD_W - 12 : 12, 250, '', 22, C.paper)
        .setOrigin(i, 0.5)
        .setScrollFactor(0)
        .setStroke('#8E2F20', 7)
        .setDepth(950)
        .setVisible(false),
    ) as [Phaser.GameObjects.Text, Phaser.GameObjects.Text];

    this.heroes = d.heroes.map((h) => this.buildRig(rigOf(h.id)));
    for (const h of this.heroes) h.root.setVisible(false);
    this.heroX = this.link.session.state.heroX;
    const cam = this.cameras.main;
    cam.setOrigin(0, 0);
    this.fit();
    cam.scrollX = this.cameraGoal();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.fit, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off(Phaser.Scale.Events.RESIZE, this.fit, this));
    this.lastNow = performance.now();
    this.draw(this.link.session.state, 0); // 시작하자마자 멈춰도 빈 거리로 보이지 않게 한다.
  }

  private fit(): void {
    this.cameras.main.setZoom(this.scale.width / FIELD_W);
  }
  private makeTextures(): void {
    // 배경만 미리 만든다. 나머지는 partImage 가 처음 쓰일 때 만들고, 전투를 떠나면 게임과 함께 모두 해제된다.
    if (this.textures.exists('sky')) return;
    const d = this.link.session.state.data;
    const t = THEMES[d.stageId] ?? THEMES['1-1']!;
    this.textures.addCanvas('sky', renderSky(FIELD_W, FIELD_H, t));
    this.textures.addCanvas('far', renderHouses(1280, 330, 11, false, t));
    this.textures.addCanvas('near', renderHouses(1280, 260, 42, true, t));
    this.textures.addCanvas('ground', renderGround(1280, FIELD_H - GROUND_TOP, t));
  }
  private buildRig(rig: Rig): RigView {
    const root = this.add.container(0, 0);
    const body = this.partImage(rig.body, 0, 0);
    const extras = rig.extras.map((e) => ({ img: this.partImage(e.part, e.x, e.y, e.flip), motion: e.motion, x: e.x, y: e.y, side: e.flip ? (-1 as const) : (1 as const) }));
    const behind = extras.filter((_, i) => rig.extras[i]!.behind).map((e) => e.img);
    root.add([...behind, body, ...extras.map((e) => e.img).filter((i) => !behind.includes(i))]);
    return { root, body, extras };
  }
  private moveRig(rig: RigView, dt: number, act: number, moving: boolean): void {
    const t = this.clock;
    for (const { img, motion, x, y, side } of rig.extras)
      switch (motion) {
        case 'sweep': img.setRotation(Math.sin(t * 4) * 0.12 - act * 1.1); break;
        case 'wheel': img.rotation += dt * ((moving ? 11 : 1.2) + act * 26); break;
        case 'clampL': img.setRotation(0.35 - act * 0.75).setX(x + act * 8); break;
        case 'clampR': img.setRotation(-0.35 + act * 0.75).setX(x - act * 8); break;
        case 'sway': img.setRotation(Math.sin(t * 3.2) * 0.13 - act * 0.6); break;
        case 'swing': img.setRotation(Math.sin(t * 2.4) * 0.06 - act * 1.5); break;
        case 'lift': img.setY(y - act * 20 + Math.sin(t * 5) * 1.2); break;
        case 'flap': img.setRotation(side * (Math.sin(t * (moving ? 18 : 6)) * 0.22 + act * 0.5)); break;
        case 'open': img.setScale((0.72 + act * 0.5) / TEX, (0.8 + act * 0.35) / TEX); break;
      }
  }
  private partImage(name: PartName, x: number, y: number, flip = false): Phaser.GameObjects.Image {
    const p = partOf(name);
    if (!this.textures.exists(name)) this.textures.addCanvas(name, renderPart(name, TEX));
    this.idle.delete(name);
    return this.add.image(x, y, name).setOrigin(p.ox / p.w, p.oy / p.h).setScale(flip ? -1 / TEX : 1 / TEX, 1 / TEX);
  }
  /** 화면에 남은 그림이 하나도 쓰지 않는 텍스처를 내린다. 쓰러진 보스와 지나간 적의 그림이 대상이다. */
  private sweepTextures(): void {
    if (this.clock < this.sweepAt) return;
    this.sweepAt = this.clock + 3;
    const used = new Set<string>();
    const walk = (list: Phaser.GameObjects.GameObject[]) => {
      for (const o of list) {
        if (o instanceof Phaser.GameObjects.Image) used.add(o.texture.key);
        else if (o instanceof Phaser.GameObjects.Container) walk(o.list);
      }
    };
    walk(this.children.list);
    for (const name of Object.keys(PARTS) as PartName[]) {
      if (used.has(name) || !this.textures.exists(name)) {
        this.idle.delete(name);
        continue;
      }
      const since = this.idle.get(name);
      if (since === undefined) this.idle.set(name, this.clock);
      else if (this.clock - since >= IDLE_SEC) {
        this.textures.remove(name);
        this.idle.delete(name);
      }
    }
  }
  private stand(name: PartName, m: number, y: number, depth: number): Phaser.GameObjects.Image {
    return this.partImage(name, px(m), y).setDepth(depth);
  }
  private label(x: number, y: number, text: string, size: number, color: string): Phaser.GameObjects.Text {
    return this.add
      .text(x, y, text, { fontFamily: 'system-ui, -apple-system, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif', fontSize: `${size}px`, fontStyle: 'bold', color })
      .setOrigin(0.5)
      .setResolution(2);
  }

  override update(): void {
    const now = performance.now();
    const delta = now - this.lastNow;
    this.lastNow = now;
    const { session } = this.link;
    const events = session.advance(delta);
    for (const e of events) this.react(e);
    if (!session.paused) {
      const dt = Math.min(delta, 100) / 1000;
      this.clock += dt;
      this.watchQuality(delta);
      this.draw(session.state, dt);
      this.sweepTextures();
    }
    this.link.onFrame(events);
  }
  /** 느린 기기에서는 장식부터 줄인다. */
  private watchQuality(delta: number): void {
    this.slowFrames = delta > 26 ? this.slowFrames + 1 : Math.max(0, this.slowFrames - 0.5);
    if (this.slowFrames <= 90 || this.strain === 2) return;
    this.slowFrames = 0;
    this.strain = this.strain === 0 && !this.link.light() ? 1 : 2;
    if (this.strain === 2) this.game.events.emit('nf-strain');
  }
  private get lowQuality(): boolean {
    return this.strain > 0 || this.link.light();
  }

  // ── 이벤트 → 연출과 소리
  private react(e: BattleEvent): void {
    const s = this.link.session.state;
    const play = (c: Cue) => this.link.sound.play(c);
    switch (e.type) {
      case 'swap':
        play('swap');
        this.burst(s.heroX, 40, COL.paper, 8);
        break;
      case 'reject':
        play('reject');
        break;
      case 'summon':
        play('summon');
        break;
      case 'skill':
        this.heroAct = 0.45;
        {
          const sk = s.data.heroes[e.slot].skill;
          const role = sk.kind === 'job' ? JOBS[sk.job].role : sk.kind === 'craft' ? (sk.role ?? craftRole(sk.form, sk.effect)) : null;
          play(role ? ROLE_CUE[role] : SKILL_CUE[e.kind]);
          if (role === '기동') for (let i = 0; i <= 5; i++) this.burst(e.fromX + (i / 5) * (e.toX - e.fromX), 20, COL.paper, 3);
        }
        if (e.kind === 'press' || e.kind === 'pry') {
          this.rings.push({ x: e.toX, r: 3, life: 0.35, max: 0.35, color: COL.copper });
          this.shake(0.12);
        } else if (e.kind === 'dash' || e.kind === 'leap') for (let i = 0; i <= 5; i++) this.burst(e.fromX + (i / 5) * (e.toX - e.fromX), 20, COL.paper, 3);
        break;
      case 'fold':
        play('fold');
        this.folds.push({ from: e.fromX, to: e.toX, life: 0.7 });
        this.shake(0.18);
        break;
      case 'patch':
        play('patch');
        this.rings.push({ x: e.x, r: 4, life: 0.6, max: 0.6, color: COL.teal });
        this.floatText(e.x, 120, `덧대기 +${e.amount}`, C.teal, 22);
        break;
      case 'snipe':
        this.bolt(e.fromX, 50, e.toX, 34, 0.12, 2, COL.paper, 6);
        break;
      case 'strike':
        play('press');
        this.rings.push({ x: e.x, r: e.radiusM, life: 0.35, max: 0.35, color: COL.paper });
        this.burst(e.x, 12, COL.paper, 12);
        break;
      case 'burst':
        play('snap');
        this.rings.push({ x: e.x, r: 2, life: 0.4, max: 0.4, color: COL.brass });
        break;
      case 'tentBlock':
        play('cloth');
        this.floatText(e.x, 130, `막음 ${e.amount}`, C.teal, 18);
        break;
      case 'heal':
        if (!e.bench) this.floatText(e.x, 100, `+${e.amount}`, '#B5E39B', 17);
        break;
      case 'calendar':
        play('fold');
        this.folds.push({ from: e.x - 3, to: e.x + 3, life: 0.5 });
        if (e.hit) this.shake(0.3);
        break;
      case 'plates':
        play('slam');
        for (const x of e.xs) {
          this.rings.push({ x, r: 2, life: 0.4, max: 0.4, color: COL.danger });
          this.burst(x, 10, COL.paper, 18);
        }
        this.shake(0.3);
        break;
      case 'seeds':
        play('ruler');
        break;
      case 'seedTaken':
        play('chime');
        this.floatText(e.x, 60, `지휘력 +${e.gain}`, '#FFD777', 18);
        break;
      case 'gain':
        play('chime');
        this.floatText(e.x, e.what === 'base' ? 150 : 60, e.what === 'base' ? `수선국 +${e.amount}` : `지휘력 +${e.amount}`, e.what === 'base' ? '#B5E39B' : '#FFD777', 18);
        break;
      case 'aura':
        this.rings.push({ x: e.x, r: 1.5, life: 0.4, max: 0.4, color: e.what === 'taunt' || e.what === 'vuln' ? COL.danger : COL.teal });
        if (e.what !== 'taunt' && e.what !== 'vuln') this.floatText(e.x, 128, AURA_TEXT[e.what], C.teal, 18);
        break;
      case 'sprout':
        play('cloth');
        this.burst(e.x, 20, 0x93ae63, 14);
        break;
      case 'finisher':
        this.burst(e.x, 50, COL.brass, 16);
        break;
      case 'attack': {
        if (e.by === 'hero') this.heroAct = Math.max(this.heroAct, 0.18);
        else {
          const u = this.units.get(e.id);
          if (u) u.lunge = 0.2;
        }
        const ranged = e.kind === 'ranged' || e.kind === 'siege' || (e.by === 'hero' && s.data.heroes[e.id as Slot].attackRangeM > 6);
        if (e.kind === 'gun') this.bolt(e.fromX, 70, e.toX, 6, ASSUMED.shellWarningTicks / 60, 170, COL.deep, 8);
        else if (ranged) this.bolt(e.fromX, 34, e.toX, 34, e.kind === 'siege' ? 0.34 : 0.14, e.kind === 'siege' ? 90 : 4, e.kind === 'ranged' ? COL.brass : COL.deep, e.kind === 'siege' ? 8 : 4);
        break;
      }
      case 'damage': {
        play('hit');
        if (e.target === 'hero') this.heroFlash = 0.12;
        else if (e.target === 'cutter') this.cutterFlash = 0.12;
        else if (e.target !== 'base') {
          const u = this.units.get(e.id);
          if (u) u.flash = 0.06;
        }
        const ally = e.target !== 'enemy' && e.target !== 'cutter';
        if (e.absorbed > 0 && (ally || e.absorbed > 40)) this.floatText(e.x, 100, `보호막 −${e.absorbed}`, C.teal, 15);
        if (e.amount > 0 && (!this.lowQuality || e.heavy))
          this.floatText(e.x, e.target === 'cutter' ? 190 : e.heavy ? 112 : 82, String(e.amount), ally ? '#FF9A84' : e.heavy ? '#FFD777' : C.paper, e.heavy ? 29 : 18);
        break;
      }
      case 'death':
        play('fall');
        this.burst(e.x, 36, e.target === 'enemy' ? COL.cold : COL.paper, e.target === 'enemy' && s.data.boss.kind === e.kind ? 60 : 14);
        break;
      case 'shellLand':
        play('shell');
        this.burst(e.x, 8, COL.deep, 10);
        break;
      case 'slamWarn':
        this.tickSoundAt = 0;
        break;
      case 'slam':
        play('slam');
        this.rings.push({ x: e.x, r: 4, life: 0.4, max: 0.4, color: COL.danger });
        this.burst(e.x, 10, COL.paper, 26);
        this.shake(0.35);
        break;
      case 'bossSpawn':
        play('boss');
        break;
      case 'stagger':
        play('stagger');
        this.shake(0.2);
        break;
      case 'unlock':
        play('unlock');
        break;
      case 'beacon':
        play('beacon');
        this.burst(s.data.beacon.x, 110, COL.brass, 20);
        break;
      case 'center':
        play('center');
        this.burst(s.data.center.x, 110, COL.teal, 20);
        break;
      case 'end':
        play(e.outcome === 'won' ? 'win' : 'lose');
        if (e.outcome === 'won') this.burst(s.data.cutter.x, 120, COL.cold, 80);
        break;
    }
  }
  private shake(sec: number): void {
    if (this.link.shake()) this.shakeLeft = Math.max(this.shakeLeft, sec);
  }
  private burst(m: number, up: number, color: number, n: number): void {
    const room = (this.lowQuality ? 40 : 220) - this.scraps.length;
    for (let i = 0; i < Math.min(n, room); i++) {
      const life = 0.4 + Math.random() * 0.5;
      this.scraps.push({
        x: px(m) + (Math.random() - 0.5) * 30, y: FOOT_Y - up + (Math.random() - 0.5) * 30,
        vx: (Math.random() - 0.5) * 320, vy: -60 - Math.random() * 220,
        rot: Math.random() * 6, spin: (Math.random() - 0.5) * 16, life, max: life, size: 3 + Math.random() * 5, color,
      });
    }
  }
  private bolt(m0: number, up0: number, m1: number, up1: number, dur: number, arc: number, color: number, size: number): void {
    if (this.bolts.length < 80) this.bolts.push({ x0: px(m0), y0: FOOT_Y - up0, x1: px(m1), y1: FOOT_Y - up1, t: 0, dur, arc, color, size });
  }
  private floatText(m: number, up: number, text: string, color: string, size: number): void {
    let n = this.numbers.find((v) => v.life <= 0);
    if (!n) {
      if (this.numbers.length >= 26) return;
      n = { t: this.label(0, 0, '', 18, C.paper).setDepth(920).setStroke(C.inkDeep, 5), life: 0, vx: 0 };
      this.numbers.push(n);
    }
    n.life = 0.8;
    n.vx = (Math.random() - 0.5) * 50;
    n.t.setText(text).setColor(color).setFontSize(size).setPosition(px(m) + (Math.random() - 0.5) * 70, FOOT_Y - up - Math.random() * 26).setVisible(true).setAlpha(1);
  }

  // ── 매 화면 그리기
  private cameraGoal(): number {
    const s = this.link.session.state;
    const focus = s.active === null ? s.data.base.heroStartX : s.heroX;
    const lead = s.facing > 0 ? 0.34 : 0.56;
    return Phaser.Math.Clamp(px(focus) - FIELD_W * lead, 0, WORLD_W - FIELD_W);
  }
  private draw(s: BattleState, dt: number): void {
    const cam = this.cameras.main;
    cam.scrollX += (this.cameraGoal() - cam.scrollX) * (1 - Math.exp(-dt * 4.5));
    this.shakeLeft = Math.max(0, this.shakeLeft - dt);
    cam.scrollY = this.shakeLeft > 0 ? Math.sin(this.clock * 90) * 5 * Math.min(1, this.shakeLeft * 6) : 0;

    this.under.clear();
    this.over.clear();
    this.drawGround(s);
    this.drawRelay(s);
    this.drawUnits(s, dt);
    this.drawHero(s, dt);
    this.drawEffects(dt);
    this.drawShellHints(s);

    this.lock.setVisible(s.cutterLocked);
    this.lock.y = GROUND_TOP - 90 + Math.sin(this.clock * 2) * 3;
    this.cutterFlash = Math.max(0, this.cutterFlash - dt);
    this.cutter.x = px(s.data.cutter.x + 1.2) + (this.cutterFlash > 0 ? Math.sin(this.clock * 80) * 3 : 0);
  }

  /** 바닥 띠. 원근 때문에 위쪽이 살짝 좁다. */
  private band(m0: number, m1: number, color: number, alpha: number, y0 = 352, y1 = 412): void {
    const g = this.under;
    g.fillStyle(color, alpha);
    const [a, b] = [px(m0), px(m1)];
    g.fillTriangle(a + 6, y0, b + 6, y0, b - 6, y1).fillTriangle(a + 6, y0, b - 6, y1, a - 6, y1);
  }
  /** 적 위험 구역: 톱니 테두리 + 줄어드는 눈금 */
  private dangerBand(from: number, to: number, left: number): void {
    const g = this.under;
    const x0 = px(from);
    const x1 = px(to);
    this.band(from, to, COL.danger, 0.2 + 0.18 * (1 - left));
    const teeth = Math.max(4, Math.round((x1 - x0) / 16));
    const w = (x1 - x0) / teeth;
    g.fillStyle(COL.danger, 0.95);
    for (let i = 0; i < teeth; i++) {
      const x = x0 + i * w;
      g.fillTriangle(x + 6, 352, x + w + 6, 352, x + w / 2 + 6, 362);
      g.fillTriangle(x - 6, 412, x + w - 6, 412, x + w / 2 - 6, 402);
    }
    g.fillStyle(COL.deep, 0.8).fillRect(x0, 417, x1 - x0, 7);
    g.fillStyle(COL.danger, 1).fillRect(x0 + 1, 418, (x1 - x0 - 2) * left, 5);
  }
  private drawGround(s: BattleState): void {
    const g = this.under;
    const { beacon, center, boss } = s.data;
    if (s.beaconLit) g.fillStyle(COL.brass, 0.25 + 0.06 * Math.sin(this.clock * 5)).fillCircle(px(beacon.x), GROUND_TOP - 94, 46);
    const held = s.centerCaptured ? 1 : s.centerHeldTicks / center.holdTicks;
    g.fillStyle(COL.teal, s.centerCaptured ? 0.16 : 0.1).fillEllipse(px(center.x), 386, center.radiusM * 2 * PPM, 60);
    if (held > 0 && !s.centerCaptured) {
      g.fillStyle(COL.deep, 0.8).fillRect(px(center.x) - 50, 424, 100, 9);
      g.fillStyle(COL.teal, 1).fillRect(px(center.x) - 49, 425, 98 * held, 7);
    }
    if (!s.bossSpawned)
      for (let y = 344; y < 440; y += 18) g.fillStyle(COL.danger, 0.75).fillRect(px(boss.spawnWhenAllyCrossesM) - 2, y, 4, 10);

    for (const l of s.speedLanes) {
      this.band(l.from, l.to, COL.brass, 0.22, 366, 396);
      const shift = (this.clock * 60) % 34;
      g.lineStyle(3, COL.brass, 0.9);
      for (let x = px(l.from) + shift; x < px(l.to) - 8; x += 34) {
        g.beginPath();
        g.moveTo(x, 374);
        g.lineTo(x + 8, 381);
        g.lineTo(x, 388);
        g.strokePath();
      }
    }
    for (const l of s.inkLanes) {
      const left = (l.until - s.tick) / 240;
      this.band(Math.min(l.from, l.to), Math.max(l.from, l.to), COL.ink, 0.35 + 0.4 * left, 368, 400);
      g.lineStyle(2, COL.paper, 0.6 * left + 0.2);
      for (let m = Math.ceil(Math.min(l.from, l.to)); m < Math.max(l.from, l.to); m += 1.5) {
        g.strokeRect(px(m) + 6, 377, 22, 14);
        g.lineBetween(px(m) + 11, 384, px(m) + 23, 384);
      }
    }
    for (const v of s.shells) this.dangerBand(v.x - ASSUMED.shellRadiusM, v.x + ASSUMED.shellRadiusM, (v.landTick - s.tick) / ASSUMED.shellWarningTicks);
    this.drawFields(s);
    for (const z of bossDanger(s)) {
      this.dangerBand(z.from, z.to, z.left);
      if (boss.pattern.type === 'plates') {
        // 내려오는 활판. 그림자가 먼저 닿아 있다.
        const y = 340 - 250 * z.left;
        this.over.fillStyle(COL.deep, 1).fillRect(px(z.from) - 3, y - 25, px(z.to) - px(z.from) + 6, 31);
        this.over.fillStyle(COL.paper, 1).fillRect(px(z.from), y - 22, px(z.to) - px(z.from), 22);
      } else if (boss.pattern.type === 'calendar') {
        // 양끝부터 말려 올라오는 종이
        const curl = 14 + 46 * (1 - z.left);
        this.over.fillStyle(COL.paper, 0.9);
        this.over.fillTriangle(px(z.from), 412, px(z.from) + curl, 412, px(z.from) + curl * 0.8, 412 - curl);
        this.over.fillTriangle(px(z.to), 412, px(z.to) - curl, 412, px(z.to) - curl * 0.8, 412 - curl);
      }
    }
    const b = s.boss;
    if (b?.slamLandTick != null) {
      const left = (b.slamLandTick - s.tick) / boss.pattern.warningTicks;
      if (this.clock >= this.tickSoundAt) {
        this.link.sound.play('tick');
        this.tickSoundAt = this.clock + 0.07 + 0.25 * left;
      }
    }
  }

  /** 대원이 깔아 둔 것과 씨앗금고의 낱알 */
  private drawFields(s: BattleState): void {
    const g = this.under;
    const seen = new Set<number>();
    const prop = (id: number, part: PartName, x: number, y: number) => {
      seen.add(id);
      let img = this.props.get(id);
      if (!img) this.props.set(id, (img = this.partImage(part, 0, 0).setDepth(60)));
      return img.setPosition(x, y);
    };
    for (const a of s.ashes) {
      this.band(a.x - a.radiusM, a.x + a.radiusM, 0x5a2a1c, 0.5, 362, 404);
      for (let i = 0; i < 12; i++) {
        const k = (this.clock * 0.7 + i * 0.37) % 1;
        g.fillStyle(0xff9a4d, 1 - k).fillCircle(px(a.x - a.radiusM + ((i * 0.618) % 1) * a.radiusM * 2), 398 - k * 60, 3.4 * (1 - k) + 1);
      }
    }
    for (const z of s.slowZones) {
      this.band(z.from, z.to, COL.cold, 0.35, 362, 404);
      g.lineStyle(2, COL.paper, 0.9);
      for (let x = px(z.from) + 8; x < px(z.to) - 16; x += 24) g.strokeRect(x, 376, 16, 14);
    }
    for (const v of s.strikes) g.lineStyle(3, COL.paper, 0.9).strokeEllipse(px(v.x), 386, v.radiusM * 2 * PPM, 34);
    for (const v of s.guards) {
      g.fillStyle(0x5e99a6, 0.26).fillEllipse(px(v.x), 386, v.radiusM * 2 * PPM, 62);
      g.lineStyle(3, 0x9bd6cd, 0.9).strokeEllipse(px(v.x), 386, v.radiusM * 2 * PPM * (0.96 + 0.04 * Math.sin(this.clock * 6)), 62);
    }
    for (const t of s.tents) {
      const o = this.over;
      const [a, b] = [px(t.from), px(t.to)];
      const top = 248;
      o.lineStyle(4, COL.copper, 1).lineBetween(a + 6, 400, a + 6, top + 30).lineBetween(b - 6, 400, b - 6, top + 30);
      const n = 6;
      for (let i = 0; i < n; i++) {
        const x0 = a + ((b - a) / n) * i;
        const x1 = a + ((b - a) / n) * (i + 1);
        o.fillStyle(i % 2 ? COL.paper : COL.teal, 0.92).fillTriangle(x0, top + 34, x1, top + 34, (a + b) / 2, top);
      }
      this.bar((a + b) / 2, top - 12, 70, t.left / 400, COL.teal);
    }
    for (const d of s.decoys) {
      g.lineStyle(4, COL.copper, 1).lineBetween(px(d.x), 396, px(d.x), 330);
      const img = prop(d.id, 'pinwheel', px(d.x), 326);
      img.rotation = this.clock * 9;
    }
    for (const v of s.seeds) {
      const left = (v.growTick - s.tick) / 300;
      prop(v.id, 'seed', px(v.x), 396).setScale((1 + 0.5 * (1 - left)) / TEX);
      g.fillStyle(COL.deep, 0.8).fillRect(px(v.x) - 18, 404, 36, 6);
      g.fillStyle(0x93ae63, 1).fillRect(px(v.x) - 17, 405, 34 * left, 4);
    }
    for (const [id, img] of this.props)
      if (!seen.has(id)) {
        img.destroy();
        this.props.delete(id);
      }
  }

  /** 첫 위치 표식과, 지금 세 번째 기술을 쓰면 나올 결과 */
  private drawRelay(s: BattleState): void {
    const p = previewRelay(s);
    this.relayLabel.setVisible(p !== null);
    if (!p) return;
    const g = this.under;
    const x0 = px(p.startX);
    const x1 = px(s.heroX);
    const fold = p.bonus === 'fold';
    if (fold) {
      const [a, b] = x0 < x1 ? [x0, x1] : [x1, x0];
      g.fillStyle(COL.brass, 0.14).fillRect(a, 350, b - a, 66);
      g.lineStyle(2, COL.brass, 0.6);
      for (let x = a; x < b - 14; x += 18) g.lineBetween(x, 416, x + 14, 350);
      g.lineStyle(4, COL.brass, 1).lineBetween(a, 346, a, 420).lineBetween(b, 346, b, 420);
    } else if (p.readyForThird) {
      g.lineStyle(4, COL.teal, 0.95).strokeRect(x1 - 34, 356, 52, 44).strokeRect(x1 - 18, 366, 52, 44);
    }
    // 접힌 종이 귀퉁이 모양의 첫 표식
    g.fillStyle(COL.paper, 1).fillTriangle(x0 - 16, 346, x0 + 16, 346, x0 - 16, 378);
    g.fillStyle(COL.brass, 1).fillTriangle(x0 + 16, 346, x0 - 16, 378, x0 + 10, 372);
    this.relayLabel
      .setText(fold ? `길 접기 ${p.distanceM.toFixed(1)}m · 적 ${p.enemies}` : `덧대기 ${p.distanceM.toFixed(1)}m`)
      .setColor(fold ? '#FFD777' : C.teal)
      .setPosition((x0 + x1) / 2, 434);
  }

  private unitView(id: number, kind: Enemy['kind'] | Soldier['kind'] | 'beam'): UnitView {
    let v = this.units.get(id);
    if (!v) {
      const heroId = bossHeroId(kind as BossKind);
      const rig = heroId ? this.buildRig(rigOf(heroId)) : undefined;
      const body = rig ? rig.body : this.partImage(kind as PartName, 0, 0);
      if (rig) rig.root.setScale(-BOSS_SCALE, BOSS_SCALE);
      const big = rig !== undefined || kind === 'warden';
      const root = this.add.container(0, 0, [rig ? rig.root : body]).setDepth(big ? 90 : kind === 'wall' ? 95 : 100 + laneY(id));
      v = { rig, root, body, x: Number.NaN, y: laneY(id), kind, hop: id * 1.7, lunge: 0, flash: 0, seen: true };
      if (kind === 'warden') {
        v.blade = this.partImage('wardenBlade', 0, -150);
        root.add(v.blade);
      }
      this.units.set(id, v);
    }
    return v;
  }
  private place(v: UnitView, m: number, dt: number, dir: 1 | -1, offset: number): void {
    const goal = px(m) + offset;
    if (Number.isNaN(v.x)) v.x = goal;
    const before = v.x;
    v.x += (goal - v.x) * (1 - Math.exp(-dt * (Math.abs(goal - v.x) > 30 ? 12 : 26)));
    const walking = Math.abs(v.x - before) > 8 * dt;
    v.hop += dt * (walking ? 11 : 2.5);
    v.lunge = Math.max(0, v.lunge - dt);
    v.flash = Math.max(0, v.flash - dt);
    v.root.setPosition(v.x + dir * Math.sin((v.lunge / 0.2) * Math.PI) * 12, v.y - (walking ? Math.abs(Math.sin(v.hop)) * 6 : 0));
    v.root.setScale(1, 1 + Math.sin(v.hop) * 0.015);
    v.root.setRotation(walking ? Math.sin(v.hop) * 0.05 : 0);
    this.tint(v.body, v.flash > 0);
    this.under.fillStyle(COL.deep, 0.28).fillEllipse(v.x, v.y + 2, v.blade || v.rig ? 170 : 46, v.blade || v.rig ? 22 : 10);
    v.seen = true;
    const left = this.cameras.main.scrollX;
    v.root.setVisible(v.x > left - 200 && v.x < left + FIELD_W + 200); // 화면 밖은 그리지 않는다.
  }
  private tint(img: Phaser.GameObjects.Image, on: boolean): void {
    if (on) img.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    else if (img.isTinted || img.tintMode !== Phaser.TintModes.MULTIPLY) img.clearTint().setTintMode(Phaser.TintModes.MULTIPLY);
  }
  private bar(x: number, y: number, w: number, frac: number, color: number, shield = 0): void {
    const g = this.over;
    g.fillStyle(COL.deep, 0.85).fillRect(x - w / 2 - 1, y - 1, w + 2, 7);
    g.fillStyle(color, 1).fillRect(x - w / 2, y, w * Phaser.Math.Clamp(frac, 0, 1), 5);
    if (shield > 0) g.fillStyle(COL.paper, 1).fillRect(x - w / 2, y - 5, w * Math.min(1, shield), 3);
  }
  private drawUnits(s: BattleState, dt: number): void {
    for (const v of this.units.values()) v.seen = false;
    for (const u of s.soldiers) this.drawSoldier(s, u, dt);
    for (const e of s.enemies) this.drawEnemy(s, e, dt);
    for (const [id, v] of this.units)
      if (!v.seen) {
        v.root.destroy();
        this.units.delete(id);
      }
  }
  private drawSoldier(s: BattleState, u: Soldier, dt: number): void {
    const wall = u.wallUntil !== undefined;
    const v = this.unitView(u.id, wall ? 'beam' : u.kind);
    this.place(v, u.x, dt, 1, wall ? 0 : spread(u.id));
    const sh = shieldOf(s, u);
    if (u.hp < u.maxHp || sh > 0) this.bar(v.x, v.y - 78, 40, u.hp / u.maxHp, COL.teal, sh / 180);
  }
  private drawEnemy(s: BattleState, e: Enemy, dt: number): void {
    const v = this.unitView(e.id, e.kind);
    const boss = isBoss(e);
    this.place(v, e.x, dt, e.dir, boss || e.kind === 'wall' ? 0 : spread(e.id));
    if (!boss && e.dir === 1) v.root.scaleX = -1;
    if (e.flying) v.root.y -= 34 + Math.sin(this.clock * 3 + e.id) * 5;
    if (v.rig) {
      const wind = s.boss?.slamLandTick != null;
      this.moveRig(v.rig, dt, wind ? 0.6 + 0.4 * Math.sin(this.clock * 12) : Math.sin((v.lunge / 0.2) * Math.PI), false);
      for (const x of v.rig.extras) this.tint(x.img, v.flash > 0);
      if (isStaggered(s)) v.root.setRotation(Math.sin(this.clock * 14) * 0.03 - 0.05);
    }
    if (v.blade && s.boss) {
      const wind = s.boss.slamLandTick;
      const goal = isStaggered(s) ? -96 : wind === null ? -138 : -150 - 18 * (1 - (wind - s.tick) / 120);
      v.blade.y += (goal - v.blade.y) * (1 - Math.exp(-dt * 18));
      if (v.lunge > 0) v.blade.y = -92;
      this.tint(v.blade, v.flash > 0);
      if (isStaggered(s)) v.root.setRotation(Math.sin(this.clock * 14) * 0.03 - 0.05);
    }
    const top = v.y - (boss ? 204 : e.kind === 'block' ? 96 : e.flying ? 138 : 78);
    if (!boss) this.bar(v.x, top, 42, e.hp / e.maxHp, COL.danger, shieldOf(s, e) / 200);
    const g = this.over;
    if (isStunned(s, e)) g.fillStyle(COL.paper, 1).fillRect(v.x - 8, top + 12, 5, 14).fillRect(v.x + 3, top + 12, 5, 14);
    if (s.tick < e.vulnUntil) g.lineStyle(2, COL.danger, 0.9).strokeRect(v.x - 24, top - 4, 48, 13);
    if (s.tick < e.tauntUntil) g.fillStyle(COL.danger, 1).fillTriangle(v.x - 36, top - 2, v.x - 24, top - 2, v.x - 30, top + 9);
    if (s.tick < e.defDownUntil) g.fillStyle(COL.brass, 1).fillTriangle(v.x + 24, top - 2, v.x + 36, top - 2, v.x + 30, top + 9);
    if (isInked(s, e)) {
      // 머리 위 주소표와 남은 시간
      const y = top - 24;
      g.fillStyle(COL.paper, 1).fillRect(v.x - 15, y, 30, 15);
      g.lineStyle(2, COL.deep, 1).strokeRect(v.x - 15, y, 30, 15).lineBetween(v.x - 9, y + 5, v.x + 9, y + 5);
      g.fillStyle(COL.ink, 1).fillRect(v.x - 11, y + 9, (22 * (e.inkUntil - s.tick)) / 240, 4);
    }
    if (s.tick < e.slowUntil) g.lineStyle(3, COL.teal, 0.9).strokeEllipse(v.x, v.y, boss ? 150 : 50, 12);
  }
  private drawHero(s: BattleState, dt: number): void {
    this.heroX += (s.heroX - this.heroX) * (1 - Math.exp(-dt * (Math.abs(s.heroX - this.heroX) > 1 ? 16 : 34)));
    if (Math.abs(s.heroX - this.heroX) > 12) this.heroX = s.heroX;
    this.heroAct = Math.max(0, this.heroAct - dt);
    this.heroFlash = Math.max(0, this.heroFlash - dt);
    this.heroes.forEach((h, i) => h.root.setVisible(i === s.active));
    if (s.active === null) return;
    const slot: Slot = s.active;
    const h = this.heroes[slot]!;
    const x = px(this.heroX);
    const y = FOOT_Y + 4;
    const t = this.clock;
    const act = Math.sin(Math.min(1, this.heroAct / 0.45) * Math.PI);
    const wheeled = s.data.heroes[slot].skill.kind === 'dash';
    const low = s.data.heroes[slot].skill.kind === 'inkLane';
    const bob = s.moving ? Math.abs(Math.sin(t * 13)) * (wheeled ? 2 : 6) : Math.sin(t * 3) * 1.2;
    h.root.setPosition(x, y - bob).setDepth(100 + y);
    h.root.setScale(s.facing * 1.12, 1.12 * (low ? 1 - act * 0.14 : 1 + Math.sin(t * 3) * 0.012));
    h.root.setRotation(s.moving ? s.facing * 0.06 : 0);
    this.moveRig(h, dt, act, s.moving);
    for (const img of [h.body, ...h.extras.map((e) => e.img)]) this.tint(img, this.heroFlash > 0.06);
    this.under.fillStyle(COL.deep, 0.32).fillEllipse(x, y + 2, 66, 12);
    this.under.lineStyle(3, COL.brass, 0.9).strokeEllipse(x, y + 2, 74, 16);
    const hero = s.heroes[slot];
    const sh = shieldOf(s, hero);
    this.bar(x, y - 122, 62, hero.hp / s.data.heroes[slot].hp, COL.brass, sh / 180);
    if (sh > 0) this.over.lineStyle(3, COL.teal, 0.8).strokeRoundedRect(x - 42, y - 112, 84, 116, 10);
  }

  private drawEffects(dt: number): void {
    const g = this.over;
    for (const f of this.folds) {
      f.life -= dt;
      // 양쪽 종이가 세워졌다가 마지막 지점으로 포개진다.
      const k = Phaser.Math.Clamp(f.life / 0.7, 0, 1);
      const a = px(f.from);
      const b = px(f.to);
      const edge = b + (a - b) * k;
      const mid = (edge + b) / 2;
      const up = 130 * Math.sin(k * Math.PI);
      g.fillStyle(COL.paper, 0.5 * k).fillTriangle(edge, 410, mid, 372 - up, mid, 410);
      g.fillStyle(COL.brass, 0.6 * k).fillTriangle(mid, 372 - up, b, 410, mid, 410);
      g.lineStyle(4, COL.brass, k).lineBetween(mid, 372 - up, mid, 410);
    }
    this.folds = this.folds.filter((f) => f.life > 0);
    for (const r of this.rings) {
      r.life -= dt;
      const k = 1 - Math.max(0, r.life) / r.max;
      g.lineStyle(7 * (1 - k) + 1, r.color, 1 - k).strokeEllipse(px(r.x), 384, r.r * 2 * PPM * (0.35 + 0.65 * k), 64 * (0.35 + 0.65 * k));
    }
    this.rings = this.rings.filter((r) => r.life > 0);
    for (const b of this.bolts) {
      b.t += dt / b.dur;
      const t = Math.min(1, b.t);
      const x = b.x0 + (b.x1 - b.x0) * t;
      const y = b.y0 + (b.y1 - b.y0) * t - Math.sin(t * Math.PI) * b.arc;
      g.fillStyle(COL.paper, 1).fillCircle(x, y, b.size + 1.5);
      g.fillStyle(b.color, 1).fillCircle(x, y, b.size);
    }
    this.bolts = this.bolts.filter((b) => b.t < 1);
    for (const p of this.scraps) {
      p.life -= dt;
      p.vy += 620 * dt;
      p.x += p.vx * dt;
      p.y = Math.min(FOOT_Y + 24, p.y + p.vy * dt);
      p.rot += p.spin * dt;
      const c = Math.cos(p.rot) * p.size;
      const d = Math.sin(p.rot) * p.size;
      g.fillStyle(p.color, Math.max(0, p.life / p.max));
      g.fillTriangle(p.x + c, p.y + d, p.x - d, p.y + c, p.x - c, p.y - d);
    }
    this.scraps = this.scraps.filter((p) => p.life > 0);
    for (const n of this.numbers) {
      if (n.life <= 0) continue;
      n.life -= dt;
      n.t.x += n.vx * dt;
      n.t.y -= 62 * dt;
      n.t.setAlpha(Math.min(1, n.life * 3)).setVisible(n.life > 0);
    }
  }
  /** 화면 밖에 떨어질 공격은 방향 화살표와 남은 초로 알린다. */
  private drawShellHints(s: BattleState): void {
    const left = this.cameras.main.scrollX;
    const soon: [number, number] = [Infinity, Infinity];
    const note = (m: number, land: number) => {
      const x = px(m);
      const side = x < left ? 0 : x > left + FIELD_W ? 1 : -1;
      if (side >= 0) soon[side as 0 | 1] = Math.min(soon[side as 0 | 1], (land - s.tick) / 60);
    };
    for (const v of s.shells) note(v.x, v.landTick);
    const land = s.boss?.slamLandTick;
    if (land != null) for (const z of bossDanger(s)) note((z.from + z.to) / 2, land);
    this.shellHints.forEach((t, i) => {
      const sec = soon[i as 0 | 1];
      t.setVisible(Number.isFinite(sec));
      if (Number.isFinite(sec)) t.setText(i ? `공격 ${sec.toFixed(1)}초 ▶` : `◀ 공격 ${sec.toFixed(1)}초`);
    });
  }
}

export interface BattleView {
  restart(link: SceneLink): void;
  resize(cssWidth: number): void;
  /** 지금 올라와 있는 그림. 자산 해제 시험이 읽는다. */
  textures(): { key: string; w: number; h: number }[];
  destroy(): void;
}

const pixelWidth = (cssWidth: number, light: boolean) =>
  Math.round(light ? Math.min(960, cssWidth) : Math.min(1920, cssWidth * Math.min(window.devicePixelRatio || 1, 2)));

export function mountBattle(parent: HTMLElement, cssWidth: number, link: SceneLink): BattleView {
  let css = cssWidth;
  let strained = false;
  const w = pixelWidth(css, link.light());
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    width: w,
    height: Math.round((w * FIELD_H) / FIELD_W),
    backgroundColor: C.inkDeep,
    banner: false,
    autoFocus: false,
    disableContextMenu: true,
    audio: { noAudio: true },
    // 조작은 InputRouter 와 HTML 버튼이 맡는다. 캔버스 좌표를 입력에 쓰지 않는다.
    input: { keyboard: false, mouse: false, touch: false, gamepad: false },
    scale: { mode: Phaser.Scale.NONE },
  });
  game.scene.add('battle', BattleScene, true, link);
  const fit = () => {
    const nw = pixelWidth(css, strained || link.light());
    if (nw !== game.scale.width) game.scale.resize(nw, Math.round((nw * FIELD_H) / FIELD_W));
  };
  game.events.on('nf-strain', () => {
    strained = true;
    fit();
  });
  return {
    restart: (next) => void game.scene.start('battle', next),
    resize(next) {
      css = next;
      fit();
    },
    textures: () =>
      game.textures.getTextureKeys().map((key) => {
        const { width: w, height: h } = game.textures.get(key).getSourceImage() as HTMLCanvasElement;
        return { key, w, h };
      }),
    destroy: () => game.destroy(true),
  };
}
