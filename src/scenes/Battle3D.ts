import * as THREE from 'three';
import { THEMES } from '../art/campaign';
import { C, type Motion, partOf, type PartName, renderGround, renderHouses, renderPart, renderSky, type Rig, rigOf } from '../art/paper';
import type { Cue } from '../audio/Sound';
import { previewRelay } from '../core/relay';
import { bossDanger, type BattleEvent, type BattleState, type Enemy, isBoss, isInked, isStaggered, isStunned, shieldOf, type Slot, type Soldier } from '../core/state';
import { ASSUMED, type BossKind } from '../data/battleData';
import { HEROES } from '../data/heroes';
import { craftRole } from '../data/crafts';
import { JOBS } from '../data/jobs';
import type { BattleView, SceneLink } from './BattleScene';
import { AURA_TEXT, ROLE_CUE, SKILL_CUE } from './cues';

/**
 * 입체 전장. 종이 조각 그림을 깊이가 있는 공간에 세우고 원근 카메라로 본다.
 * 전투 상태를 읽어 그리기만 한다. 판정은 평면 화면과 똑같이 src/core 가 한다.
 */
const W = 1280;
const H = 476;
/** 그림 40px 이 1m */
const PPM = 40;
const TEX = 2;
const IDLE_SEC = 15;
const BOSS_SCALE = 1.75;
/** 땅 위 표시를 그리는 판: 가로 48m, 깊이 7.5m */
const DECAL = { w: 48, d: 7.5, back: -3, ppm: 20 } as const;
/** 카메라 높이와 거리, 그리고 z=0 에서 화면에 담을 높이 범위(m) */
const CAM = { y: 6.4, z: 18.6, low: -2.9, high: 9.4 } as const;
const FULL_H = (H * 2 * (CAM.y - CAM.low)) / (CAM.high - CAM.low);
const FONT = 'system-ui, -apple-system, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';

const laneZ = (id: number) => ([0, -11, 9, -5, 14, 4][id % 6]! / PPM) * 2.2;
const spread = (id: number) => ((((id * 2) % 5) - 2) * 8) / PPM;
const bossHeroId = (kind: BossKind): string | undefined => HEROES.find((h) => h.recruitOf === kind)?.def.id;
const rgba = (hex: string, a: number) => `rgba(${Number.parseInt(hex.slice(1, 3), 16)},${Number.parseInt(hex.slice(3, 5), 16)},${Number.parseInt(hex.slice(5, 7), 16)},${a})`;

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const FRAG = `uniform sampler2D map; uniform float flash; varying vec2 vUv;
void main(){ vec4 c = texture2D(map, vUv); if (c.a < 0.4) discard; gl_FragColor = vec4(mix(c.rgb, vec3(1.0), flash), 1.0);
#include <colorspace_fragment>
}`;

interface Node3 {
  pivot: THREE.Group;
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  name: PartName;
}
interface RigView {
  root: THREE.Group;
  nodes: Node3[];
  extras: { node: Node3; motion: Motion; x: number; y: number; side: 1 | -1 }[];
}
interface UnitView {
  root: THREE.Group;
  rig?: RigView;
  nodes: Node3[];
  blade?: Node3;
  x: number;
  z: number;
  hop: number;
  lunge: number;
  flash: number;
  seen: boolean;
  big: boolean;
}
interface Scrap { x: number; y: number; z: number; vx: number; vy: number; rot: number; spin: number; life: number; max: number; size: number; color: string }
interface Bolt { x0: number; y0: number; x1: number; y1: number; t: number; dur: number; arc: number; color: string; size: number }
interface Ring { x: number; r: number; life: number; max: number; color: string }
interface Num { text: string; color: string; size: number; x: number; y: number; vx: number; life: number }

class Battle3D {
  readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera((Math.atan((CAM.y - CAM.low) / CAM.z) * 360) / Math.PI, W / FULL_H, 1, 200);
  private readonly hudScene = new THREE.Scene();
  private readonly hudCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly unit = new THREE.PlaneGeometry(1, 1);
  private readonly store = new Map<string, { tex: THREE.CanvasTexture; w: number; h: number; users: number; idle: number | null }>();
  private readonly fixed: { key: string; tex: THREE.CanvasTexture; w: number; h: number }[] = [];
  private readonly world = new THREE.Group();
  private readonly overCanvas = document.createElement('canvas');
  private readonly decalCanvas = document.createElement('canvas');
  private readonly o = this.overCanvas.getContext('2d')!;
  private readonly d = this.decalCanvas.getContext('2d')!;
  private overTex = new THREE.CanvasTexture(this.overCanvas);
  private readonly decalTex = new THREE.CanvasTexture(this.decalCanvas);
  private readonly overMat: THREE.MeshBasicMaterial;
  private decalMesh!: THREE.Mesh;
  private decalX = 0;
  private units = new Map<number, UnitView>();
  private heroes: RigView[] = [];
  private props = new Map<number, Node3>();
  private cutter!: Node3;
  private lock!: Node3;
  private camX = 16;
  private heroX = 0;
  private heroAct = 0;
  private heroFlash = 0;
  private cutterFlash = 0;
  private numbers: Num[] = [];
  private scraps: Scrap[] = [];
  private bolts: Bolt[] = [];
  private rings: Ring[] = [];
  private folds: { from: number; to: number; life: number }[] = [];
  private lastNow = performance.now();
  private clock = 0;
  private tickSoundAt = 0;
  private slowFrames = 0;
  private strain: 0 | 1 | 2 = 0;
  private sweepAt = 0;
  private shakeLeft = 0;
  private readonly v = new THREE.Vector3();
  onStrain: () => void = () => {};

  constructor(
    parent: HTMLElement,
    width: number,
    private link: SceneLink,
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(1);
    this.renderer.autoClear = false;
    this.renderer.setClearColor(C.inkDeep);
    parent.append(this.renderer.domElement);
    this.scene.add(this.world);
    this.camera.setViewOffset(W, FULL_H, 0, FULL_H - H, W, H);
    this.decalCanvas.width = DECAL.w * DECAL.ppm;
    this.decalCanvas.height = DECAL.d * DECAL.ppm;
    for (const t of [this.overTex, this.decalTex]) t.colorSpace = THREE.SRGBColorSpace;
    this.overMat = new THREE.MeshBasicMaterial({ map: this.overTex, transparent: true, depthTest: false, depthWrite: false, premultipliedAlpha: true });
    this.overTex.premultiplyAlpha = this.decalTex.premultiplyAlpha = true;
    this.hudScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.overMat));
    this.resize(width);
    this.build();
    this.renderer.setAnimationLoop(() => this.frame());
  }

  // ── 크기와 정리
  resize(width: number): void {
    const h = Math.round((width * H) / W);
    if (this.renderer.domElement.width === width && this.renderer.domElement.height === h) return;
    this.renderer.setSize(width, h, false);
    // 숫자와 체력 막대를 그리는 겹판은 올리는 비용 때문에 1.5배까지만 키운다.
    const k = Math.min(1.5, width / W);
    this.overCanvas.width = Math.round(W * k);
    this.overCanvas.height = Math.round(H * k);
    this.overTex.dispose();
    this.overTex = new THREE.CanvasTexture(this.overCanvas);
    this.overTex.colorSpace = THREE.SRGBColorSpace;
    this.overTex.premultiplyAlpha = true;
    this.overMat.map = this.overTex;
    if (this.decalMesh) this.paint(0);
  }
  restart(link: SceneLink): void {
    this.link = link;
    this.clear();
    this.build();
  }
  textures(): { key: string; w: number; h: number }[] {
    return [...this.fixed.map(({ key, w, h }) => ({ key, w, h })), ...[...this.store].map(([key, v]) => ({ key, w: v.w, h: v.h }))];
  }
  private clear(): void {
    for (const u of this.units.values()) this.dropNodes(u.root, [...u.nodes, ...(u.rig?.nodes ?? [])]);
    for (const h of this.heroes) this.dropNodes(h.root, h.nodes);
    for (const p of this.props.values()) this.dropNodes(p.pivot, [p]);
    this.units.clear();
    this.props.clear();
    this.heroes = [];
    this.world.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        if (o.geometry !== this.unit) o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      }
    });
    this.world.clear();
    for (const f of this.fixed) f.tex.dispose();
    this.fixed.length = 0;
    for (const v of this.store.values()) v.tex.dispose();
    this.store.clear();
    this.numbers = [];
    this.scraps = [];
    this.bolts = [];
    this.rings = [];
    this.folds = [];
    this.clock = this.heroAct = this.heroFlash = this.cutterFlash = this.shakeLeft = this.tickSoundAt = this.sweepAt = this.slowFrames = 0;
  }
  destroy(): void {
    this.renderer.setAnimationLoop(null);
    this.clear();
    this.unit.dispose();
    this.overTex.dispose();
    this.decalTex.dispose();
    this.overMat.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }

  // ── 그림을 세우는 도구
  private texture(name: PartName) {
    let v = this.store.get(name);
    if (!v) {
      const c = renderPart(name, TEX);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      this.store.set(name, (v = { tex, w: c.width, h: c.height, users: 0, idle: null }));
    }
    v.users++;
    v.idle = null;
    return v.tex;
  }
  /** 원점이 그림의 기준점(발밑, 축)에 오도록 세운 조각. x, y 는 2D 그림 좌표(px, 아래가 +). */
  private node(name: PartName, x = 0, y = 0, flip = false, z = 0): Node3 {
    const p = partOf(name);
    const mat = new THREE.ShaderMaterial({ uniforms: { map: { value: this.texture(name) }, flash: { value: 0 } }, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(this.unit, mat);
    mesh.scale.set(p.w / PPM, p.h / PPM, 1);
    mesh.position.set((p.w / 2 - p.ox) / PPM, (p.oy - p.h / 2) / PPM, 0);
    const pivot = new THREE.Group();
    pivot.add(mesh);
    pivot.position.set(x / PPM, -y / PPM, z);
    if (flip) pivot.scale.x = -1;
    return { pivot, mesh, name };
  }
  private dropNodes(root: THREE.Object3D, nodes: Node3[]): void {
    root.removeFromParent();
    for (const n of nodes) {
      n.mesh.material.dispose();
      const v = this.store.get(n.name);
      if (v) v.users--;
    }
  }
  private buildRig(rig: Rig): RigView {
    const root = new THREE.Group();
    const body = this.node(rig.body);
    root.add(body.pivot);
    const extras = rig.extras.map((e, i) => {
      const node = this.node(e.part, e.x, e.y, e.flip, (e.behind ? -0.03 : 0.03) + i * 0.004);
      root.add(node.pivot);
      return { node, motion: e.motion, x: e.x, y: e.y, side: e.flip ? (-1 as const) : (1 as const) };
    });
    return { root, nodes: [body, ...extras.map((e) => e.node)], extras };
  }
  private moveRig(rig: RigView, dt: number, act: number, moving: boolean): void {
    const t = this.clock;
    for (const { node, motion, x, y, side } of rig.extras) {
      const p = node.pivot;
      switch (motion) {
        case 'sweep': p.rotation.z = -(Math.sin(t * 4) * 0.12 - act * 1.1) * side; break;
        case 'wheel': p.rotation.z -= dt * ((moving ? 11 : 1.2) + act * 26); break;
        case 'clampL': p.rotation.z = -(0.35 - act * 0.75); p.position.x = (x + act * 8) / PPM; break;
        case 'clampR': p.rotation.z = 0.35 - act * 0.75; p.position.x = (x - act * 8) / PPM; break;
        case 'sway': p.rotation.z = -(Math.sin(t * 3.2) * 0.13 - act * 0.6) * side; break;
        case 'swing': p.rotation.z = -(Math.sin(t * 2.4) * 0.06 - act * 1.5) * side; break;
        case 'lift': p.position.y = -(y - act * 20 + Math.sin(t * 5) * 1.2) / PPM; break;
        case 'flap': p.rotation.z = -(Math.sin(t * (moving ? 18 : 6)) * 0.22 + act * 0.5); break;
        case 'open': p.scale.set(side * (0.72 + act * 0.5), 0.8 + act * 0.35, 1); break;
      }
    }
  }
  private sweepTextures(): void {
    if (this.clock < this.sweepAt) return;
    this.sweepAt = this.clock + 3;
    for (const [key, v] of this.store) {
      if (v.users > 0) v.idle = null;
      else if (v.idle === null) v.idle = this.clock;
      else if (this.clock - v.idle >= IDLE_SEC) {
        v.tex.dispose();
        this.store.delete(key);
      }
    }
  }
  private backdrop(key: string, c: HTMLCanvasElement, repeatX = 1): THREE.CanvasTexture {
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    if (repeatX !== 1) {
      tex.wrapS = THREE.RepeatWrapping;
      tex.repeat.x = repeatX;
    }
    this.fixed.push({ key, tex, w: c.width, h: c.height });
    return tex;
  }

  private build(): void {
    const d = this.link.session.state.data;
    const t = THEMES[d.stageId] ?? THEMES['1-1']!;
    this.scene.background = this.backdrop('sky', renderSky(W, H, t));
    const plane = (tex: THREE.Texture, w: number, h: number, alpha: boolean) =>
      new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: alpha, alphaTest: alpha ? 0.5 : 0 }));
    // 먼 집과 가까운 집. 깊이가 달라 카메라가 움직이면 저절로 어긋나 보인다.
    const far = plane(this.backdrop('far', renderHouses(1280, 330, 11, false, t), 5), 300, 15.4, true);
    far.position.set(50, 15.4 / 2 - 2.6, -16);
    const near = plane(this.backdrop('near', renderHouses(1280, 260, 42, true, t), 5), 212, 8.6, true);
    near.position.set(50, 8.6 / 2 - 0.05, -6);
    const ground = plane(this.backdrop('ground', renderGround(1280, H - 338, t), 6.25), 200, 16, false);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(50, 0, 2);
    const back = new THREE.Mesh(new THREE.PlaneGeometry(320, 12), new THREE.MeshBasicMaterial({ color: t.near[1] }));
    back.rotation.x = -Math.PI / 2;
    back.position.set(50, -0.02, -11.5);
    this.decalMesh = new THREE.Mesh(new THREE.PlaneGeometry(DECAL.w, DECAL.d), new THREE.MeshBasicMaterial({ map: this.decalTex, transparent: true, depthWrite: false, premultipliedAlpha: true }));
    this.decalMesh.rotation.x = -Math.PI / 2;
    this.decalMesh.renderOrder = 2;
    this.world.add(far, near, back, ground, this.decalMesh);

    const stand = (name: PartName, m: number, z: number, up = 0) => {
      const n = this.node(name);
      n.pivot.position.set(m, up, z);
      this.world.add(n.pivot);
      return n;
    };
    stand('bureau', d.base.x, -1.5);
    stand('beacon', d.beacon.x, -1.3);
    stand('flag', d.center.x, -1.3);
    this.cutter = stand('cutter', d.cutter.x + 1.2, -1.2);
    this.lock = stand('lock', d.cutter.x + 1.7, -0.6, 3.2);

    this.heroes = d.heroes.map((h) => {
      const rig = this.buildRig(rigOf(h.id));
      rig.root.visible = false;
      this.world.add(rig.root);
      return rig;
    });
    const s = this.link.session.state;
    this.heroX = s.heroX;
    this.camX = this.cameraGoal();
    this.lastNow = performance.now();
    this.paint(0);
  }

  // ── 매 화면
  private frame(): void {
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
      this.paint(dt);
      this.sweepTextures();
    }
    this.link.onFrame(events);
  }
  private watchQuality(delta: number): void {
    this.slowFrames = delta > 26 ? this.slowFrames + 1 : Math.max(0, this.slowFrames - 0.5);
    if (this.slowFrames <= 90 || this.strain === 2) return;
    this.slowFrames = 0;
    this.strain = this.strain === 0 && !this.link.light() ? 1 : 2;
    if (this.strain === 2) this.onStrain();
  }
  private get lowQuality(): boolean {
    return this.strain > 0 || this.link.light();
  }
  private cameraGoal(): number {
    const s = this.link.session.state;
    const focus = s.active === null ? s.data.base.heroStartX : s.heroX;
    return Math.min(90, Math.max(12, focus + (s.facing > 0 ? 5.1 : -1.9)));
  }
  /** 화면 좌표(논리 1280×476)로 옮긴다. up 은 땅에서의 높이(m). */
  private scr(x: number, up = 0, z = 0): [number, number] {
    this.v.set(x, up, z).project(this.camera);
    return [((this.v.x + 1) / 2) * W, ((1 - this.v.y) / 2) * H];
  }
  private paint(dt: number): void {
    const s = this.link.session.state;
    this.camX += (this.cameraGoal() - this.camX) * (1 - Math.exp(-dt * 4.5));
    this.shakeLeft = Math.max(0, this.shakeLeft - dt);
    const jolt = this.shakeLeft > 0 ? Math.sin(this.clock * 90) * 0.12 * Math.min(1, this.shakeLeft * 6) : 0;
    // 카메라를 숙이지 않고 화면 틀만 아래로 내린다. 숙이면 세로선이 위로 벌어져 건물이 기울어 보인다.
    this.camera.position.set(this.camX, CAM.y + jolt, CAM.z);
    this.camera.lookAt(this.camX, CAM.y + jolt, 0);
    this.camera.updateMatrixWorld();

    const k = this.overCanvas.width / W;
    this.o.setTransform(k, 0, 0, k, 0, 0);
    this.o.clearRect(0, 0, W, H);
    this.o.lineJoin = 'round';
    this.decalX = Math.floor(this.camX - DECAL.w / 2);
    this.decalMesh.position.set(this.decalX + DECAL.w / 2, 0.02, DECAL.back + DECAL.d / 2);
    this.d.setTransform(DECAL.ppm, 0, 0, DECAL.ppm, -this.decalX * DECAL.ppm, -DECAL.back * DECAL.ppm);
    this.d.clearRect(this.decalX, DECAL.back, DECAL.w, DECAL.d);

    this.drawGround(s);
    this.drawRelay(s);
    this.drawUnits(s, dt);
    this.drawHero(s, dt);
    this.drawEffects(dt);
    this.drawHints(s);

    this.lock.pivot.visible = s.cutterLocked;
    this.lock.pivot.position.y = 3.2 + Math.sin(this.clock * 2) * 0.08;
    this.cutterFlash = Math.max(0, this.cutterFlash - dt);
    this.cutter.pivot.position.x = s.data.cutter.x + 1.2 + (this.cutterFlash > 0 ? Math.sin(this.clock * 80) * 0.08 : 0);

    this.decalTex.needsUpdate = true;
    this.overTex.needsUpdate = true;
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    this.renderer.render(this.hudScene, this.hudCam);
  }

  // ── 땅 위 표시 (단위 m, z 는 안쪽이 −)
  private band(m0: number, m1: number, color: string, alpha: number, z0 = -1.5, z1 = 1.7): void {
    this.d.fillStyle = rgba(color, alpha);
    this.d.fillRect(m0, z0, m1 - m0, z1 - z0);
  }
  private oval(m: number, rx: number, rz: number, fill: string | null, stroke: string | null = null, lw = 0.08, z = 0.1): void {
    const g = this.d;
    g.beginPath();
    g.ellipse(m, z, Math.max(0.01, rx), Math.max(0.01, rz), 0, 0, Math.PI * 2);
    if (fill) {
      g.fillStyle = fill;
      g.fill();
    }
    if (stroke) {
      g.lineWidth = lw;
      g.strokeStyle = stroke;
      g.stroke();
    }
  }
  private dangerBand(from: number, to: number, left: number): void {
    const g = this.d;
    this.band(from, to, C.danger, 0.22 + 0.2 * (1 - left));
    const teeth = Math.max(4, Math.round((to - from) / 0.4));
    const w = (to - from) / teeth;
    g.fillStyle = rgba(C.danger, 0.95);
    g.beginPath();
    for (let i = 0; i < teeth; i++) {
      const x = from + i * w;
      g.moveTo(x, -1.5); g.lineTo(x + w, -1.5); g.lineTo(x + w / 2, -1.2);
      g.moveTo(x, 1.7); g.lineTo(x + w, 1.7); g.lineTo(x + w / 2, 1.4);
    }
    g.fill();
    g.fillStyle = rgba(C.inkDeep, 0.8);
    g.fillRect(from, 1.85, to - from, 0.22);
    g.fillStyle = C.danger;
    g.fillRect(from + 0.03, 1.88, (to - from - 0.06) * left, 0.16);
  }
  private poly(pts: [number, number][], fill: string): void {
    const g = this.o;
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
    g.fillStyle = fill;
    g.fill();
  }
  private seg(a: [number, number], b: [number, number], color: string, w: number): void {
    const g = this.o;
    g.beginPath();
    g.moveTo(a[0], a[1]);
    g.lineTo(b[0], b[1]);
    g.lineWidth = w;
    g.strokeStyle = color;
    g.stroke();
  }
  private text(str: string, x: number, y: number, size: number, color: string, stroke: string | null = C.inkDeep, align: CanvasTextAlign = 'center', alpha = 1): void {
    const g = this.o;
    g.globalAlpha = alpha;
    g.font = `bold ${size}px ${FONT}`;
    g.textAlign = align;
    g.textBaseline = 'middle';
    if (stroke) {
      g.lineWidth = Math.max(3, size / 4);
      g.strokeStyle = stroke;
      g.strokeText(str, x, y);
    }
    g.fillStyle = color;
    g.fillText(str, x, y);
    g.globalAlpha = 1;
  }
  private bar(x: number, y: number, w: number, frac: number, color: string, shield = 0): void {
    const g = this.o;
    g.fillStyle = rgba(C.inkDeep, 0.85);
    g.fillRect(x - w / 2 - 1, y - 1, w + 2, 7);
    g.fillStyle = color;
    g.fillRect(x - w / 2, y, w * Math.min(1, Math.max(0, frac)), 5);
    if (shield > 0) {
      g.fillStyle = C.paper;
      g.fillRect(x - w / 2, y - 5, w * Math.min(1, shield), 3);
    }
  }

  private drawGround(s: BattleState): void {
    const g = this.d;
    const { beacon, center, boss } = s.data;
    for (const [m, name] of [[25, '첫 봉화'], [50, '중앙 거점'], [75, '경고선'], [100, '재단기']] as const) {
      const [x, y] = this.scr(m, 0, 3.4);
      this.text(`${m}m ${name}`, x, y, 15, C.copperDark, null);
    }
    if (s.beaconLit) {
      const [x, y] = this.scr(beacon.x, 2.7, -1.3);
      this.o.fillStyle = rgba(C.brass, 0.25 + 0.06 * Math.sin(this.clock * 5));
      this.o.beginPath();
      this.o.arc(x, y, 46, 0, Math.PI * 2);
      this.o.fill();
    }
    const held = s.centerCaptured ? 1 : s.centerHeldTicks / center.holdTicks;
    this.oval(center.x, center.radiusM, 1.5, rgba(C.teal, s.centerCaptured ? 0.2 : 0.13));
    if (held > 0 && !s.centerCaptured) {
      const [x, y] = this.scr(center.x, 0, 2.4);
      this.bar(x, y, 98, held, C.teal);
    }
    if (!s.bossSpawned) {
      g.fillStyle = rgba(C.danger, 0.75);
      for (let z = -1.6; z < 2; z += 0.45) g.fillRect(boss.spawnWhenAllyCrossesM - 0.05, z, 0.1, 0.25);
    }
    for (const l of s.speedLanes) {
      this.band(l.from, l.to, C.brass, 0.22, -0.7, 0.9);
      const shift = (this.clock * 1.5) % 0.85;
      g.strokeStyle = rgba(C.brass, 0.9);
      g.lineWidth = 0.08;
      g.beginPath();
      for (let x = l.from + shift; x < l.to - 0.2; x += 0.85) {
        g.moveTo(x, -0.4); g.lineTo(x + 0.25, 0.1); g.lineTo(x, 0.6);
      }
      g.stroke();
    }
    for (const l of s.inkLanes) {
      const left = (l.until - s.tick) / 240;
      const [a, b] = [Math.min(l.from, l.to), Math.max(l.from, l.to)];
      this.band(a, b, C.ink, 0.35 + 0.4 * left, -0.8, 1);
      g.strokeStyle = rgba(C.paper, 0.6 * left + 0.2);
      g.lineWidth = 0.05;
      for (let m = Math.ceil(a); m < b; m += 1.5) {
        g.strokeRect(m + 0.15, -0.2, 0.55, 0.5);
        g.beginPath();
        g.moveTo(m + 0.28, 0.05); g.lineTo(m + 0.58, 0.05);
        g.stroke();
      }
    }
    for (const v of s.shells) this.dangerBand(v.x - ASSUMED.shellRadiusM, v.x + ASSUMED.shellRadiusM, (v.landTick - s.tick) / ASSUMED.shellWarningTicks);
    this.drawFields(s);
    for (const z of bossDanger(s)) {
      this.dangerBand(z.from, z.to, z.left);
      if (boss.pattern.type === 'plates') {
        // 내려오는 활판
        const up = 0.9 + 6.2 * z.left;
        const [a, b, c, e] = [this.scr(z.from, up + 0.55), this.scr(z.to, up + 0.55), this.scr(z.to, up), this.scr(z.from, up)];
        this.poly([[a[0] - 3, a[1] - 3], [b[0] + 3, b[1] - 3], [c[0] + 3, c[1] + 6], [e[0] - 3, e[1] + 6]], C.inkDeep);
        this.poly([a, b, c, e], C.paper);
      } else if (boss.pattern.type === 'calendar') {
        // 양끝부터 말려 올라오는 종이
        const curl = 0.35 + 1.15 * (1 - z.left);
        this.poly([this.scr(z.from, 0, 1.7), this.scr(z.from + curl, 0, 1.7), this.scr(z.from + curl * 0.8, curl, 1.7)], rgba(C.paper, 0.9));
        this.poly([this.scr(z.to, 0, 1.7), this.scr(z.to - curl, 0, 1.7), this.scr(z.to - curl * 0.8, curl, 1.7)], rgba(C.paper, 0.9));
      }
    }
    const b = s.boss;
    if (b?.slamLandTick != null && this.clock >= this.tickSoundAt) {
      this.link.sound.play('tick');
      this.tickSoundAt = this.clock + 0.07 + (0.25 * (b.slamLandTick - s.tick)) / boss.pattern.warningTicks;
    }
  }

  private drawFields(s: BattleState): void {
    const g = this.d;
    const seen = new Set<number>();
    const prop = (id: number, part: PartName, x: number, up: number, z: number) => {
      seen.add(id);
      let n = this.props.get(id);
      if (!n) {
        this.props.set(id, (n = this.node(part)));
        this.world.add(n.pivot);
      }
      n.pivot.position.set(x, up, z);
      return n.pivot;
    };
    for (const a of s.ashes) {
      this.band(a.x - a.radiusM, a.x + a.radiusM, '#5A2A1C', 0.5, -1.1, 1.3);
      for (let i = 0; i < 12; i++) {
        const k = (this.clock * 0.7 + i * 0.37) % 1;
        const [x, y] = this.scr(a.x - a.radiusM + ((i * 0.618) % 1) * a.radiusM * 2, k * 1.5, ((i * 0.37) % 1) * 2 - 1);
        this.o.fillStyle = rgba('#FF9A4D', 1 - k);
        this.o.beginPath();
        this.o.arc(x, y, 3.4 * (1 - k) + 1, 0, Math.PI * 2);
        this.o.fill();
      }
    }
    for (const z of s.slowZones) {
      this.band(z.from, z.to, C.cold, 0.35, -1.1, 1.3);
      g.strokeStyle = rgba(C.paper, 0.9);
      g.lineWidth = 0.05;
      for (let x = z.from + 0.2; x < z.to - 0.4; x += 0.6) g.strokeRect(x, -0.15, 0.4, 0.45);
    }
    for (const v of s.strikes) this.oval(v.x, v.radiusM, 0.6, null, rgba(C.paper, 0.9), 0.08);
    for (const v of s.tracked) {
      const e = s.enemies.find((w) => w.id === v.enemyId);
      if (e) this.oval(e.x, 0.6, 0.35, null, rgba(C.brass, 0.9), 0.06, laneZ(e.id));
    }
    for (const v of s.guards) this.oval(v.x, v.radiusM, 1.2, 'rgba(94,153,166,.26)', rgba(C.teal, 0.9), 0.08);
    for (const t of s.tents) {
      // 포격을 막는 천막: 기둥 둘과 부채꼴 지붕
      const top = 3.9;
      this.seg(this.scr(t.from + 0.15, 0, 0.6), this.scr(t.from + 0.15, top - 0.8, 0.6), C.copper, 4);
      this.seg(this.scr(t.to - 0.15, 0, 0.6), this.scr(t.to - 0.15, top - 0.8, 0.6), C.copper, 4);
      const n = 6;
      const mid = (t.from + t.to) / 2;
      for (let i = 0; i < n; i++) {
        const x0 = t.from + ((t.to - t.from) / n) * i;
        const x1 = t.from + ((t.to - t.from) / n) * (i + 1);
        this.poly([this.scr(x0, top - 0.85, 0.6), this.scr(x1, top - 0.85, 0.6), this.scr(mid, top, 0)], rgba(i % 2 ? C.paper : C.teal, 0.92));
      }
      const [x, y] = this.scr(mid, top + 0.3);
      this.bar(x, y, 70, t.left / 400, C.teal);
    }
    for (const v of s.decoys) {
      this.seg(this.scr(v.x, 0, 0.3), this.scr(v.x, 1.75, 0.3), C.copper, 4);
      prop(v.id, 'pinwheel', v.x, 1.85, 0.32).rotation.z = -this.clock * 9;
    }
    for (const v of s.seeds) {
      const left = (v.growTick - s.tick) / 300;
      prop(v.id, 'seed', v.x, 0, 0.5).scale.setScalar(1 + 0.5 * (1 - left));
      const [x, y] = this.scr(v.x, 0, 1.2);
      this.bar(x, y, 34, left, '#93AE63');
    }
    for (const [id, n] of this.props)
      if (!seen.has(id)) {
        this.dropNodes(n.pivot, [n]);
        this.props.delete(id);
      }
  }

  /** 첫 위치 표식과, 지금 세 번째 기술을 쓰면 나올 결과 */
  private drawRelay(s: BattleState): void {
    const p = previewRelay(s);
    if (!p) return;
    const g = this.d;
    const fold = p.bonus === 'fold';
    const [a, b] = p.startX < s.heroX ? [p.startX, s.heroX] : [s.heroX, p.startX];
    if (fold) {
      this.band(a, b, C.brass, 0.16, -1.6, 1.8);
      g.strokeStyle = rgba(C.brass, 0.6);
      g.lineWidth = 0.05;
      g.beginPath();
      for (let x = a; x < b - 0.35; x += 0.45) {
        g.moveTo(x, 1.8); g.lineTo(x + 0.35, -1.6);
      }
      g.stroke();
      g.fillStyle = C.brass;
      g.fillRect(a - 0.05, -1.7, 0.1, 3.6);
      g.fillRect(b - 0.05, -1.7, 0.1, 3.6);
    } else if (p.readyForThird) {
      g.strokeStyle = rgba(C.teal, 0.95);
      g.lineWidth = 0.1;
      g.strokeRect(s.heroX - 0.85, -0.5, 1.3, 1.1);
      g.strokeRect(s.heroX - 0.45, -0.2, 1.3, 1.1);
    }
    // 접힌 종이 귀퉁이 모양의 첫 표식
    g.fillStyle = C.paper;
    g.beginPath();
    g.moveTo(p.startX - 0.4, -1.8); g.lineTo(p.startX + 0.4, -1.8); g.lineTo(p.startX - 0.4, -1);
    g.fill();
    g.fillStyle = C.brass;
    g.beginPath();
    g.moveTo(p.startX + 0.4, -1.8); g.lineTo(p.startX - 0.4, -1); g.lineTo(p.startX + 0.25, -1.15);
    g.fill();
    const [x, y] = this.scr((p.startX + s.heroX) / 2, 0, 2.6);
    this.text(fold ? `길 접기 ${p.distanceM.toFixed(1)}m · 적 ${p.enemies}` : `덧대기 ${p.distanceM.toFixed(1)}m`, x, y, 17, fold ? '#FFD777' : C.teal);
  }

  // ── 병사와 적
  private unitView(id: number, kind: Enemy['kind'] | Soldier['kind'] | 'beam'): UnitView {
    let v = this.units.get(id);
    if (!v) {
      const heroId = bossHeroId(kind as BossKind);
      const rig = heroId ? this.buildRig(rigOf(heroId)) : undefined;
      const root = new THREE.Group();
      const nodes: Node3[] = [];
      if (rig) {
        rig.root.scale.set(-BOSS_SCALE, BOSS_SCALE, 1);
        root.add(rig.root);
      } else {
        const body = this.node(kind as PartName);
        nodes.push(body);
        root.add(body.pivot);
      }
      const big = rig !== undefined || kind === 'warden';
      v = { root, rig, nodes, x: Number.NaN, z: big || kind === 'wall' || kind === 'beam' ? -0.2 : laneZ(id), hop: id * 1.7, lunge: 0, flash: 0, seen: true, big };
      if (kind === 'warden') {
        v.blade = this.node('wardenBlade', 0, -150, false, 0.03);
        nodes.push(v.blade);
        root.add(v.blade.pivot);
      }
      this.world.add(root);
      this.units.set(id, v);
    }
    return v;
  }
  private place(v: UnitView, m: number, dt: number, dir: 1 | -1, offset: number, lift = 0): void {
    const goal = m + offset;
    if (Number.isNaN(v.x)) v.x = goal;
    const before = v.x;
    v.x += (goal - v.x) * (1 - Math.exp(-dt * (Math.abs(goal - v.x) > 0.75 ? 12 : 26)));
    const walking = Math.abs(v.x - before) > 0.2 * dt;
    v.hop += dt * (walking ? 11 : 2.5);
    v.lunge = Math.max(0, v.lunge - dt);
    v.flash = Math.max(0, v.flash - dt);
    v.root.position.set(v.x + dir * Math.sin((v.lunge / 0.2) * Math.PI) * 0.3, lift + (walking ? Math.abs(Math.sin(v.hop)) * 0.15 : 0), v.z);
    v.root.scale.set(1, 1 + Math.sin(v.hop) * 0.015, 1);
    v.root.rotation.z = walking ? -Math.sin(v.hop) * 0.05 : 0;
    for (const n of [...v.nodes, ...(v.rig?.nodes ?? [])]) n.mesh.material.uniforms.flash!.value = v.flash > 0 ? 1 : 0;
    this.oval(v.x, v.big ? 2.1 : 0.58, v.big ? 0.5 : 0.22, rgba(C.inkDeep, 0.28), null, 0, v.z + 0.05);
    v.seen = true;
  }
  private drawUnits(s: BattleState, dt: number): void {
    for (const v of this.units.values()) v.seen = false;
    for (const u of s.soldiers) {
      const wall = u.wallUntil !== undefined;
      const v = this.unitView(u.id, wall ? 'beam' : u.kind);
      this.place(v, u.x, dt, 1, wall ? 0 : spread(u.id));
      const sh = shieldOf(s, u);
      if (u.hp < u.maxHp || sh > 0) {
        const [x, y] = this.scr(v.x, wall ? 2.9 : 2, v.z);
        this.bar(x, y, 40, u.hp / u.maxHp, C.teal, sh / 180);
      }
    }
    for (const e of s.enemies) this.drawEnemy(s, e, dt);
    for (const [id, v] of this.units)
      if (!v.seen) {
        this.dropNodes(v.root, [...v.nodes, ...(v.rig?.nodes ?? [])]);
        this.units.delete(id);
      }
  }
  private drawEnemy(s: BattleState, e: Enemy, dt: number): void {
    const v = this.unitView(e.id, e.kind);
    const boss = isBoss(e);
    this.place(v, e.x, dt, e.dir, boss || e.kind === 'wall' ? 0 : spread(e.id), e.flying ? (34 + Math.sin(this.clock * 3 + e.id) * 5) / PPM : 0);
    if (!boss && e.dir === 1) v.root.scale.x = -1;
    if (v.rig) {
      const wind = s.boss?.slamLandTick != null;
      this.moveRig(v.rig, dt, wind ? 0.6 + 0.4 * Math.sin(this.clock * 12) : Math.sin((v.lunge / 0.2) * Math.PI), false);
    }
    if ((v.rig || v.blade) && isStaggered(s)) v.root.rotation.z = -(Math.sin(this.clock * 14) * 0.03 - 0.05);
    if (v.blade && s.boss) {
      const wind = s.boss.slamLandTick;
      const goal = isStaggered(s) ? 96 : wind === null ? 138 : 150 + 18 * (1 - (wind - s.tick) / 120);
      const p = v.blade.pivot.position;
      p.y += (goal / PPM - p.y) * (1 - Math.exp(-dt * 18));
      if (v.lunge > 0) p.y = 92 / PPM;
    }
    const topM = (boss ? 204 : e.kind === 'block' ? 96 : e.flying ? 138 : 78) / PPM;
    const [x, top] = this.scr(v.x, topM, v.z);
    if (!boss) this.bar(x, top, 42, e.hp / e.maxHp, C.danger, shieldOf(s, e) / 200);
    const g = this.o;
    if (isStunned(s, e)) {
      g.fillStyle = C.paper;
      g.fillRect(x - 8, top + 12, 5, 14);
      g.fillRect(x + 3, top + 12, 5, 14);
    }
    if (s.tick < e.vulnUntil) {
      g.lineWidth = 2;
      g.strokeStyle = rgba(C.danger, 0.9);
      g.strokeRect(x - 24, top - 4, 48, 13);
    }
    if (s.tick < e.tauntUntil) this.poly([[x - 36, top - 2], [x - 24, top - 2], [x - 30, top + 9]], C.danger);
    if (s.tick < e.defDownUntil) this.poly([[x + 24, top - 2], [x + 36, top - 2], [x + 30, top + 9]], C.brass);
    if (isInked(s, e)) {
      // 머리 위 주소표와 남은 시간
      const y = top - 24;
      g.fillStyle = C.paper;
      g.fillRect(x - 15, y, 30, 15);
      g.lineWidth = 2;
      g.strokeStyle = C.inkDeep;
      g.strokeRect(x - 15, y, 30, 15);
      this.seg([x - 9, y + 5], [x + 9, y + 5], C.inkDeep, 2);
      g.fillStyle = C.ink;
      g.fillRect(x - 11, y + 9, (22 * (e.inkUntil - s.tick)) / 240, 4);
    }
    if (s.tick < e.slowUntil) this.oval(v.x, boss ? 1.9 : 0.62, 0.26, null, rgba(C.teal, 0.9), 0.07, v.z + 0.05);
  }
  private drawHero(s: BattleState, dt: number): void {
    this.heroX += (s.heroX - this.heroX) * (1 - Math.exp(-dt * (Math.abs(s.heroX - this.heroX) > 1 ? 16 : 34)));
    if (Math.abs(s.heroX - this.heroX) > 12) this.heroX = s.heroX;
    this.heroAct = Math.max(0, this.heroAct - dt);
    this.heroFlash = Math.max(0, this.heroFlash - dt);
    this.heroes.forEach((h, i) => (h.root.visible = i === s.active));
    if (s.active === null) return;
    const slot: Slot = s.active;
    const h = this.heroes[slot]!;
    const t = this.clock;
    const act = Math.sin(Math.min(1, this.heroAct / 0.45) * Math.PI);
    const kind = s.data.heroes[slot].skill.kind;
    const bob = s.moving ? Math.abs(Math.sin(t * 13)) * (kind === 'dash' ? 2 : 6) : Math.sin(t * 3) * 1.2;
    const z = 0.25;
    h.root.position.set(this.heroX, bob / PPM, z);
    h.root.scale.set(s.facing * 1.12, 1.12 * (kind === 'inkLane' ? 1 - act * 0.14 : 1 + Math.sin(t * 3) * 0.012), 1);
    h.root.rotation.z = s.moving ? -s.facing * 0.06 : 0;
    this.moveRig(h, dt, act, s.moving);
    for (const n of h.nodes) n.mesh.material.uniforms.flash!.value = this.heroFlash > 0.06 ? 1 : 0;
    this.oval(this.heroX, 0.82, 0.3, rgba(C.inkDeep, 0.32), rgba(C.brass, 0.9), 0.07, z + 0.05);
    const hero = s.heroes[slot];
    const sh = shieldOf(s, hero);
    const [x, y] = this.scr(this.heroX, 3.05, z);
    this.bar(x, y, 62, hero.hp / s.data.heroes[slot].hp, C.brass, sh / 180);
    if (sh > 0) {
      const [, foot] = this.scr(this.heroX, -0.1, z);
      this.o.lineWidth = 3;
      this.o.strokeStyle = rgba(C.teal, 0.8);
      this.o.beginPath();
      this.o.roundRect(x - 42, y + 10, 84, foot - y - 10, 10);
      this.o.stroke();
    }
  }

  private drawEffects(dt: number): void {
    for (const f of this.folds) {
      f.life -= dt;
      // 양쪽 종이가 세워졌다가 마지막 지점으로 포개진다.
      const k = Math.min(1, Math.max(0, f.life / 0.7));
      const edge = f.to + (f.from - f.to) * k;
      const mid = (edge + f.to) / 2;
      const up = 0.4 + 3.2 * Math.sin(k * Math.PI);
      const [topNear, topFar] = [this.scr(mid, up, 1.8), this.scr(mid, up, -1.6)];
      this.poly([this.scr(edge, 0, 1.8), topNear, topFar, this.scr(edge, 0, -1.6)], rgba(C.paper, 0.55 * k));
      this.poly([topNear, this.scr(f.to, 0, 1.8), this.scr(f.to, 0, -1.6), topFar], rgba(C.brass, 0.6 * k));
      this.seg(topNear, topFar, rgba(C.brass, k), 4);
    }
    this.folds = this.folds.filter((f) => f.life > 0);
    for (const r of this.rings) {
      r.life -= dt;
      const k = 1 - Math.max(0, r.life) / r.max;
      this.oval(r.x, r.r * (0.35 + 0.65 * k), 1.2 * (0.35 + 0.65 * k), null, rgba(r.color, 1 - k), 0.18 * (1 - k) + 0.03);
    }
    this.rings = this.rings.filter((r) => r.life > 0);
    const g = this.o;
    for (const b of this.bolts) {
      b.t += dt / b.dur;
      const t = Math.min(1, b.t);
      const [x, y] = this.scr(b.x0 + (b.x1 - b.x0) * t, b.y0 + (b.y1 - b.y0) * t + Math.sin(t * Math.PI) * b.arc, 0.2);
      g.fillStyle = C.paper;
      g.beginPath();
      g.arc(x, y, b.size + 1.5, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = b.color;
      g.beginPath();
      g.arc(x, y, b.size, 0, Math.PI * 2);
      g.fill();
    }
    this.bolts = this.bolts.filter((b) => b.t < 1);
    for (const p of this.scraps) {
      p.life -= dt;
      p.vy -= 15.5 * dt;
      p.x += p.vx * dt;
      p.y = Math.max(0, p.y + p.vy * dt);
      p.rot += p.spin * dt;
      const [x, y] = this.scr(p.x, p.y, p.z);
      const c = Math.cos(p.rot) * p.size;
      const d = Math.sin(p.rot) * p.size;
      this.poly([[x + c, y + d], [x - d, y + c], [x - c, y - d]], rgba(p.color, Math.max(0, p.life / p.max)));
    }
    this.scraps = this.scraps.filter((p) => p.life > 0);
    for (const n of this.numbers) {
      n.life -= dt;
      n.x += n.vx * dt;
      n.y += 1.55 * dt;
      const [x, y] = this.scr(n.x, n.y, 0.3);
      this.text(n.text, x, y, n.size, n.color, C.inkDeep, 'center', Math.min(1, Math.max(0, n.life * 3)));
    }
    this.numbers = this.numbers.filter((n) => n.life > 0);
  }
  /** 화면 밖에 떨어질 공격은 방향 화살표와 남은 초로 알린다. */
  private drawHints(s: BattleState): void {
    const soon: [number, number] = [Infinity, Infinity];
    const note = (m: number, land: number) => {
      const [x] = this.scr(m);
      const side = x < 0 ? 0 : x > W ? 1 : -1;
      if (side >= 0) soon[side as 0 | 1] = Math.min(soon[side as 0 | 1], (land - s.tick) / 60);
    };
    for (const v of s.shells) note(v.x, v.landTick);
    const land = s.boss?.slamLandTick;
    if (land != null) for (const z of bossDanger(s)) note((z.from + z.to) / 2, land);
    soon.forEach((sec, i) => {
      if (Number.isFinite(sec)) this.text(i ? `공격 ${sec.toFixed(1)}초 ▶` : `◀ 공격 ${sec.toFixed(1)}초`, i ? W - 12 : 12, 250, 22, C.paper, '#8E2F20', i ? 'right' : 'left');
    });
  }

  // ── 이벤트 → 연출과 소리
  private shake(sec: number): void {
    if (this.link.shake()) this.shakeLeft = Math.max(this.shakeLeft, sec);
  }
  private burst(m: number, upPx: number, color: string, n: number): void {
    const room = (this.lowQuality ? 40 : 220) - this.scraps.length;
    for (let i = 0; i < Math.min(n, room); i++) {
      const life = 0.4 + Math.random() * 0.5;
      this.scraps.push({
        x: m + (Math.random() - 0.5) * 0.75, y: Math.max(0, upPx / PPM + (Math.random() - 0.5) * 0.75), z: (Math.random() - 0.5) * 1.6,
        vx: (Math.random() - 0.5) * 8, vy: 1.5 + Math.random() * 5.5,
        rot: Math.random() * 6, spin: (Math.random() - 0.5) * 16, life, max: life, size: 3 + Math.random() * 5, color,
      });
    }
  }
  private bolt(m0: number, up0: number, m1: number, up1: number, dur: number, arcPx: number, color: string, size: number): void {
    if (this.bolts.length < 80) this.bolts.push({ x0: m0, y0: up0 / PPM, x1: m1, y1: up1 / PPM, t: 0, dur, arc: arcPx / PPM, color, size });
  }
  private floatText(m: number, upPx: number, text: string, color: string, size: number): void {
    if (this.numbers.length >= 26) return;
    this.numbers.push({ text, color, size, x: m + (Math.random() - 0.5) * 1.75, y: upPx / PPM + Math.random() * 0.65, vx: (Math.random() - 0.5) * 1.25, life: 0.8 });
  }
  private ring(x: number, r: number, life: number, color: string): void {
    this.rings.push({ x, r, life, max: life, color });
  }
  private react(e: BattleEvent): void {
    const s = this.link.session.state;
    const play = (c: Cue) => this.link.sound.play(c);
    switch (e.type) {
      case 'swap':
        play('swap');
        this.burst(s.heroX, 40, C.paper, 8);
        break;
      case 'reject':
        play('reject');
        break;
      case 'summon':
        play('summon');
        break;
      case 'skill': {
        this.heroAct = 0.45;
        const sk = s.data.heroes[e.slot].skill;
        const role = sk.kind === 'job' ? JOBS[sk.job].role : sk.kind === 'craft' ? (sk.role ?? craftRole(sk.form, sk.effect)) : null;
        play(role ? ROLE_CUE[role] : SKILL_CUE[e.kind]);
        if (e.kind === 'press' || e.kind === 'pry') {
          this.ring(e.toX, 3, 0.35, C.copper);
          this.shake(0.12);
        } else if (e.kind === 'dash' || e.kind === 'leap' || role === '기동') for (let i = 0; i <= 5; i++) this.burst(e.fromX + (i / 5) * (e.toX - e.fromX), 20, C.paper, 3);
        break;
      }
      case 'fold':
        play('fold');
        this.folds.push({ from: e.fromX, to: e.toX, life: 0.7 });
        this.shake(0.18);
        break;
      case 'patch':
        play('patch');
        this.ring(e.x, 4, 0.6, C.teal);
        this.floatText(e.x, 120, `덧대기 +${e.amount}`, C.teal, 22);
        break;
      case 'snipe':
        this.bolt(e.fromX, 50, e.toX, 34, 0.12, 2, C.paper, 6);
        break;
      case 'strike':
        play('press');
        this.ring(e.x, e.radiusM, 0.35, C.paper);
        this.burst(e.x, 12, C.paper, 12);
        break;
      case 'burst':
        play('snap');
        this.ring(e.x, 2, 0.4, C.brass);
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
          this.ring(x, 2, 0.4, C.danger);
          this.burst(x, 10, C.paper, 18);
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
        this.ring(e.x, 1.5, 0.4, e.what === 'taunt' || e.what === 'vuln' ? C.danger : C.teal);
        if (e.what !== 'taunt' && e.what !== 'vuln') this.floatText(e.x, 128, AURA_TEXT[e.what], C.teal, 18);
        break;
      case 'sprout':
        play('cloth');
        this.burst(e.x, 20, '#93AE63', 14);
        break;
      case 'finisher':
        this.burst(e.x, 50, C.brass, 16);
        break;
      case 'attack': {
        if (e.by === 'hero') this.heroAct = Math.max(this.heroAct, 0.18);
        else {
          const u = this.units.get(e.id);
          if (u) u.lunge = 0.2;
        }
        const ranged = e.kind === 'ranged' || e.kind === 'siege' || (e.by === 'hero' && s.data.heroes[e.id as Slot].attackRangeM > 6);
        if (e.kind === 'gun') this.bolt(e.fromX, 70, e.toX, 6, ASSUMED.shellWarningTicks / 60, 170, C.inkDeep, 8);
        else if (ranged) this.bolt(e.fromX, 34, e.toX, 34, e.kind === 'siege' ? 0.34 : 0.14, e.kind === 'siege' ? 90 : 4, e.kind === 'ranged' ? C.brass : C.inkDeep, e.kind === 'siege' ? 8 : 4);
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
        this.burst(e.x, 36, e.target === 'enemy' ? C.cold : C.paper, e.target === 'enemy' && s.data.boss.kind === e.kind ? 60 : 14);
        break;
      case 'shellLand':
        play('shell');
        this.burst(e.x, 8, C.inkDeep, 10);
        break;
      case 'slamWarn':
        this.tickSoundAt = 0;
        break;
      case 'slam':
        play('slam');
        this.ring(e.x, 4, 0.4, C.danger);
        this.burst(e.x, 10, C.paper, 26);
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
        this.burst(s.data.beacon.x, 110, C.brass, 20);
        break;
      case 'center':
        play('center');
        this.burst(s.data.center.x, 110, C.teal, 20);
        break;
      case 'end':
        play(e.outcome === 'won' ? 'win' : 'lose');
        if (e.outcome === 'won') this.burst(s.data.cutter.x, 120, C.cold, 80);
        break;
    }
  }
}

const pixelWidth = (cssWidth: number, light: boolean) =>
  Math.round(light ? Math.min(960, cssWidth) : Math.min(1920, cssWidth * Math.min(window.devicePixelRatio || 1, 2)));

/** 그래픽 가속을 쓸 수 없으면 예외를 던진다. 부르는 쪽이 평면 화면으로 바꾼다. */
export function mountBattle3D(parent: HTMLElement, cssWidth: number, link: SceneLink): BattleView {
  let css = cssWidth;
  let strained = false;
  let current = link;
  const view = new Battle3D(parent, pixelWidth(css, link.light()), link);
  const fit = () => view.resize(pixelWidth(css, strained || current.light()));
  view.onStrain = () => {
    strained = true;
    fit();
  };
  return {
    restart(next) {
      current = next;
      view.restart(next);
    },
    resize(next) {
      css = next;
      fit();
    },
    textures: () => view.textures(),
    destroy: () => view.destroy(),
  };
}
