import { Color, type PerspectiveCamera, Vector3 } from 'three';
import type { Sound } from '../audio/sound';
import { again, breath } from './breath';
import { isBack, onTop, suggested } from '../state/calendar';
import { formOf, GLAZES } from '../state/forms';
import { firing, keep, luck, onPiece, piece, tell } from '../state/piece';
import { daysAt } from '../state/week';
import {
  type Clay,
  clone,
  lump,
  mix as mixClay,
  pull,
  rowAt,
  ROWS,
  settle,
  sizes,
  throwForm,
  wallOut,
} from './clay';
import { Digits } from './digits';
import { fit, Kiln, placeAt } from './kiln';
import { workshopLight } from './light';
import { Pot, potGeometry } from './pot';
import { Room } from './room';
import { Stage, type View } from './stage';

export const STOPS = [
  'clay',
  'form',
  'glaze',
  'place',
  'quartz',
  'cone',
  'cooling',
  'open',
] as const;
export type Stop = (typeof STOPS)[number];

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Heat never starts or stops at once: slow to take, slow to let go. */
const ease = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** How far a value closes in on its target in `dt`, whatever the frame rate. */
const near = (dt: number, tau: number) => 1 - Math.exp(-dt / tau);

/** Seconds for the air to boil once over the frame when the page goes somewhere far. */
const LEAP = 0.72;
/**
 * The first throw, in seconds. The page opens with a lump of clay on the wheel, the canvas takes over
 * at the same lump: it runs off centre, is coned up and pressed true, and is drawn up into a pot.
 */
const THROW = { centred: 0.9, whole: 2.2 };

interface Frame {
  p: Vector3;
  t: Vector3;
  /** Where the target sits on screen, −1…1. */
  sx: number;
  sy: number;
  /** How much wider than usual the lens is: inside the kiln there is no room to step back. */
  lens: number;
}
const CREAM = new Color(1.6, 1.32, 1.02);
const SOOT = new Color(0.012, 0.006, 0.004);
const FOV = 30;
const TAN = Math.tan((FOV / 2) * (Math.PI / 180));
/** How the pot is put down after the wheel: the same way on the table and on the shelf. */
const TURNED = 0.9;

export interface Walk {
  /** 0…7, fractional between scenes. */
  at: number;
  /** 0…1 inside the scene the page is holding. */
  hold: number;
}
/** Holds and passages laid end to end, so both can be smoothed as one number. */
const along = (w: Walk) => {
  const i = Math.floor(w.at);
  return w.at === i ? i * 2 + w.hold : i * 2 + 1 + (w.at - i);
};
const walkAt = (s: number): Walk => {
  const i = Math.floor(s / 2);
  const f = s - i * 2;
  return f <= 1 ? { at: i, hold: f } : { at: i + f - 1, hold: 1 };
};

export class Journey {
  walk: Walk = { at: 0, hold: 0 };
  temperature = 20;
  phone: boolean;
  private readonly room: Room;
  private readonly kiln: Kiln;
  private readonly pot: Pot;
  private readonly mine: Pot;
  private readonly digits: Digits;
  private readonly roomView: View;
  private readonly tableView: View;
  private readonly kilnView: View;
  private readonly quiet: boolean;
  private shown: Clay;
  private start: Clay | null = null;
  private intro = 1;
  /** The very first throw, not a change of form. */
  private fresh = false;
  /** A hand on the clay before it is a pot: it rises faster, and then belongs to that hand. */
  private hurry = 1;
  private early: { x: number; y: number } | null = null;
  private wrung = false;
  /** 1 while the camera is down at the wheel, 0 at the first composed frame. */
  private close = 0;
  private opened: () => void = () => undefined;
  private readonly thrown = new Promise<void>((done) => (this.opened = done));
  private along = 0;
  private goal = 0;
  private stamp = 0;
  private turn = 0.6;
  private speed = 0;
  /** A finished pot turned by a finger: how far, and how fast it still goes. */
  private twist = 0;
  private glide = 0;
  private twisting = false;
  private greeted = false;
  private knocks = 0;
  private hand: { row: number; x: number; y: number; r0: number; z0: number } | null = null;
  private hover = { y: 0, k: 0 };
  private hoverPlace = -1;
  /** How far the footer has pushed the last scene up, px. */
  private lift = 0;
  private lifted = 0;
  /** 0 at rest, else how far hot air has carried us to a place more than a scene away. */
  private leap = 0;
  private left = 20;
  private time = 0;
  private lastTouch = performance.now();
  private raf = 0;
  private lastFrame = 0;
  private slow = 0;
  private calm = 0;
  /** Share of the pixel budget each scene can afford while something moves, learnt on this very machine. */
  private readonly share: number[];
  /** The same for hot air over a page that stands still. */
  private resting = 1;
  /** The beat of the display, ms. */
  private beat = 16.7;
  private width = 1;
  private height = 1;
  private flash = 0;
  /** How much of the glaze is on: it runs down the pot again when another bucket is chosen. */
  private dip = 1;
  /** Days on the drying board. They pass one after another even when the page is thrown past them. */
  private days = 0;
  private readonly mint = new Color();
  private peek = -1;
  private fired = -1;
  private glaze = piece.glaze;
  private ready = false;
  /** There is a picture on the canvas that can be kept. */
  private lastDraw = false;
  /** No frame is asked for until the programs of the workshop are built: the driver does it on the side. */
  private built = false;
  /** 0…1: someone who scrolled ahead of the kiln sees it arrive, not appear. */
  private arrived = 0;
  private stopped = false;
  /** Frames in a row that took a quarter of a second and more. */
  private crawl = 0;
  private covered = false;

  static async open(
    canvas: HTMLCanvasElement,
    o: {
      phone: boolean;
      /** Draws for a small graphics chip. */
      small: boolean;
      quiet: boolean;
      font: string;
      models: string;
      /** 0 no throw, 1 the whole of it, more than 1 for somebody who has seen it before. */
      intro: number;
      sound: Sound;
      onReady: (j: Journey) => void;
      /** Resolves when somebody is on the way down, or has been here for a while. */
      wanted: Promise<unknown>;
    },
  ): Promise<Journey> {
    // Three steps with a breath between them: a finger on the page is never kept waiting for all of it.
    const stage = new Stage(canvas, o.small);
    await breath();
    const env = workshopLight(stage.renderer);
    await breath();
    const j = new Journey(canvas, stage, env, o);
    j.size();
    // In the middle of the pour, so that nothing of it is new to the driver later.
    j.stageRoom(1.84, true);
    await j.stage.compile(j.tableView);
    await breath();
    await j.stage.compileLens();
    await breath();
    j.stage.rehearse(j.tableView);
    await breath();
    // The first screen needs no kiln: it is sent for once the throw is over and somebody comes closer.
    j.built = true;
    j.wake();
    o.onReady(j);
    await j.thrown;
    await o.wanted;
    const download = again(async () => {
      const r = await fetch(`${o.models}kiln.bin`);
      if (!r.ok) throw new Error(`kiln.bin: ${r.status}`);
      return r.arrayBuffer();
    });
    // Unpacking would be felt under the fingers of somebody who is just pulling the clay.
    const calm = async () => {
      while (j.holding) await breath();
    };
    await j.kiln.load(download, calm);
    await calm();
    j.kiln.seat(firing(), j.place);
    await breath();
    for (const t of j.kiln.pictures) {
      if (t) j.stage.renderer.initTexture(t);
      await breath();
    }
    await j.stage.compileGently(j.kilnView);
    j.stage.prepare();
    await j.rehearse();
    j.ready = true;
    j.wake();
    return j;
  }

  private constructor(
    canvas: HTMLCanvasElement,
    private readonly stage: Stage,
    env: ReturnType<typeof workshopLight>,
    private readonly o: {
      phone: boolean;
      /** Draws for a small graphics chip. */
      small: boolean;
      quiet: boolean;
      font: string;
      intro: number;
      sound: Sound;
    },
  ) {
    this.phone = o.phone;
    this.quiet = o.quiet;
    this.share = o.small
      ? [1, 1, 1, 0.88, 0.85, 0.86, 0.86, 0.88]
      : [1, 1, 0.9, 0.78, 0.74, 0.76, 0.76, 0.78];
    this.room = new Room(env, o.small);
    this.kiln = new Kiln(env, o.small);
    const geometry = potGeometry(o.small);
    this.pot = new Pot(geometry);
    this.mine = new Pot(geometry, this.pot.path);
    this.room.scene.add(this.pot.root);
    this.mine.material.envMap = env;
    this.mine.u.uBurn.value = this.kiln.burn.value;
    this.mine.u.uLit = this.kiln.lit;
    this.mine.root.traverse((o) => (o.renderOrder = -3));
    this.kiln.scene.add(this.mine.root);
    this.digits = new Digits(o.font);
    this.kiln.scene.add(this.digits.mesh);
    this.shown = clone(piece.clay);
    if (o.intro && !o.quiet) {
      this.start = lump(piece.clay);
      this.shown = clone(this.start);
      this.intro = 0;
      this.hurry = o.intro;
      this.fresh = true;
    } else this.opened();
    // The wheel in the picture is already turning.
    if (!o.quiet) this.speed = 7;
    this.reshape();
    const view = (scene: View['scene'], camera: PerspectiveCamera): View => ({
      scene,
      camera,
      back: new Color().setRGB(0.749, 0.839, 0.776),
      shimmer: 0,
      glow: 0,
      exposure: 1,
      steam: 0,
      shadows: true,
      pose: null,
    });
    // One room, two moments of it: each is set up right before it is drawn.
    this.roomView = view(this.room.scene, this.room.camera);
    this.tableView = view(this.room.scene, this.room.camera);
    this.roomView.pose = () => this.stageRoom(this.walk.at, false);
    this.tableView.pose = () => this.stageRoom(this.walk.at, true);
    this.tableView.steam = 1;
    this.mint.copy(this.roomView.back);
    this.kilnView = view(this.kiln.scene, this.kiln.camera);
    this.kilnView.back.setRGB(0.05, 0.03, 0.02);
    onPiece((what) => {
      if (what === 'shape') {
        this.fresh = false;
        this.opened();
        this.start = clone(this.shown);
        this.intro = this.quiet ? 1 : 0.001;
        if (this.quiet) this.shown = clone(piece.clay);
        this.speed = Math.max(this.speed, 5);
      }
      if (this.ready && (what === 'place' || what === 'load')) this.kiln.seat(firing(), this.place);
      if (this.glaze !== piece.glaze) {
        this.glaze = piece.glaze;
        if (this.quiet) this.dip = 1;
        else if (this.peek < 0) this.dip = 0;
        else this.flash = 1;
      }
      this.reshape();
      this.wake();
    });
    addEventListener('visibilitychange', () => {
      if (document.hidden) {
        cancelAnimationFrame(this.raf);
        this.raf = 0;
      } else {
        this.wake();
      }
    });
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.leave();
    });
  }
  /** The driver has gone, or there is no chip behind it: the page goes on with its stills. */
  private leave(): void {
    this.stopped = true;
    cancelAnimationFrame(this.raf);
    dispatchEvent(new Event('stills'));
  }

  /**
   * Draws the kiln nobody has seen yet into a tiny target, one object a frame.
   * The driver finishes shadows and uploads now, not in the middle of the first scroll.
   */
  private async rehearse(): Promise<void> {
    const parts = this.kiln.scene.children.filter((c) => c.visible && 'isMesh' in c);
    for (const p of parts) p.visible = false;
    for (const p of parts) {
      p.visible = true;
      this.stageKiln(5, 1285);
      this.stage.rehearse(this.kilnView);
      p.visible = false;
      await breath();
    }
    for (const p of parts) p.visible = true;
    // Once with the door in place and once half taken down.
    for (const at of [5.5, 6.5]) {
      this.stageKiln(at, 900);
      this.stage.rehearse(this.kilnView);
      await breath();
    }
    this.stamp++;
  }

  /** The place on the shelf: chosen, or the one we would suggest. */
  get place(): number {
    return piece.place ?? suggested(firing());
  }

  size(): void {
    const c = this.stage.canvas;
    this.width = c.clientWidth;
    this.height = c.clientHeight;
    if (this.phone) this.measure();
    this.stage.resize(this.width, this.height);
    for (const cam of [this.room.camera, this.kiln.camera]) {
      cam.fov = FOV;
      cam.aspect = this.width / this.height;
    }
    this.wake();
  }

  /** An impatient hand never makes the pot jump, and never waits: what is left takes 0.4 s. */
  hasten(): void {
    this.hurry = Math.max(this.hurry, ((1 - this.intro) * THROW.whole) / 0.4);
  }
  finishIntro(): void {
    if (this.intro < 1) {
      this.intro = 1;
      this.fresh = false;
      this.room.drops.end();
      this.opened();
      this.shown = clone(piece.clay);
      this.start = null;
      this.reshape();
      this.wake();
    }
  }

  private reshape(): void {
    this.stamp++;
    const jug = piece.kind === 'jug' && this.intro >= 1;
    this.pot.shape(this.shown, jug);
    this.mine.follow(this.shown, jug);
    const g = GLAZES.indexOf(piece.glaze);
    for (const p of [this.pot, this.mine]) p.u.uGlaze.value = g;
    const l = luck(piece.place);
    this.mine.u.uSeed.value = l.seed;
    this.mine.u.uRun.value = l.run;
    this.mine.u.uRust.value = l.rust;
  }

  // ---- hands -------------------------------------------------------------------------------

  /** Screen point → radius and height on the pot's silhouette plane, in metres. */
  private onClay(x: number, y: number): { r: number; y: number; side: number } {
    const cam = this.room.camera;
    const ndc = new Vector3((x / this.width) * 2 - 1, 1 - (y / this.height) * 2, 0.5).unproject(
      cam,
    );
    const dir = ndc.sub(cam.position);
    const t = -cam.position.z / dir.z;
    const p = cam.position.clone().addScaledVector(dir, t);
    return { r: Math.abs(p.x), y: p.y, side: Math.sign(p.x) };
  }
  get wheelNear(): boolean {
    return this.walk.at < 1.35;
  }
  touches(x: number, y: number, slack = 0.012): boolean {
    if (!this.wheelNear) return false;
    const p = this.onClay(x, y);
    const c = this.shown;
    const row = rowAt(c, p.y, p.r);
    return (
      p.y > -0.008 - slack && p.y < (c.z[ROWS - 1] ?? 0) + slack && p.r < (c.r[row] ?? 0) + slack
    );
  }
  grab(x: number, y: number): boolean {
    if (!this.touches(x, y, this.phone ? 0.03 : 0.012)) return false;
    if (this.fresh && this.intro < 1) {
      this.early = { x, y };
      this.hasten();
      return true;
    }
    this.finishIntro();
    const p = this.onClay(x, y);
    const row = Math.max(5, rowAt(this.shown, p.y, p.r));
    this.hand = {
      row,
      x: p.r,
      y: p.y,
      r0: p.r - (this.shown.r[row] ?? 0),
      z0: p.y - (this.shown.z[row] ?? 0),
    };
    this.wake();
    return true;
  }
  move(x: number, y: number): void {
    if (this.early) this.early = { x, y };
    const p = this.onClay(x, y);
    if (this.hand) {
      this.hand.x = p.r;
      this.hand.y = p.y;
    } else {
      const over = this.touches(x, y, 0.004);
      this.hover.k = over ? 1 : 0;
      if (over) this.hover.y = p.y;
    }
    this.lastTouch = performance.now();
    if (this.wheelNear) this.wake();
  }
  release(): void {
    this.early = null;
    if (!this.hand) return;
    this.hand = null;
    piece.touched = true;
    piece.clay = clone(this.shown);
    keep();
    tell('glaze');
    this.wake();
  }
  /** Days the pot on the shelf has been drying, as far as can be seen. */
  get dried(): number {
    return this.leap > 0 ? 0 : this.days;
  }
  get holding(): boolean {
    return this.hand !== null;
  }
  get moving(): boolean {
    return this.intro < 1 || this.shown.shake > 0;
  }
  get live(): Clay {
    return this.shown;
  }
  /** Keyboard and sliders write straight into the clay on the wheel. */
  edit(f: (c: Clay) => void): void {
    this.finishIntro();
    f(this.shown);
    piece.touched = true;
    piece.clay = clone(this.shown);
    this.speed = Math.max(this.speed, 5);
    this.lastTouch = performance.now();
    this.reshape();
    keep();
    this.wake();
  }

  /** Whether a finger here turns the finished pieces. */
  get turnable(): boolean {
    return Math.abs(this.walk.at - 2) < 0.14 || this.walk.at > 6.9;
  }
  /** A finger drawn across the finished pots: `dx` in pixels, `dt` in ms since the last move. */
  spin(dx: number, dt: number): void {
    const a = (dx / Math.min(this.width, 700)) * 5.2;
    this.twist += a;
    this.twisting = true;
    this.glide = lerp(this.glide, clamp((a / Math.max(4, dt)) * 1000, -14, 14), 0.4);
    this.wake();
  }
  letGo(): void {
    this.twisting = false;
    this.wake();
  }

  /** Which of the three outcomes the visitor is being shown ahead of time, or −1: the glaze is raw. */
  get peeking(): number {
    return this.peek;
  }
  /** A look ahead: a breath of heat, and the pot is fired. The same outcome again takes it back. */
  foresee(outcome: number): void {
    this.peek = outcome === this.peek ? -1 : outcome;
    if (this.peek < 0) this.dip = this.quiet ? 1 : 0;
    else this.flash = this.quiet ? 0 : 1;
    if (!this.quiet) this.glide = this.peek < 0 ? 2.6 : 7;
    this.wake();
  }

  // ---- the kiln plan -----------------------------------------------------------------------

  pick(x: number, y: number): number {
    if (!this.ready || Math.abs(this.walk.at - 3) > 0.12) return -1;
    let best = -1;
    let d = Infinity;
    for (let id = 0; id < 42; id++) {
      const p = placeAt(id);
      const q = p
        .clone()
        .setY(p.y + 0.05)
        .project(this.kiln.camera);
      const e = placeAt(id)
        .setX(p.x + 0.076)
        .project(this.kiln.camera);
      const k = Math.max(12, ((e.x - q.x) * this.width) / 2);
      const n = Math.hypot(((q.x + 1) / 2) * this.width - x, ((1 - q.y) / 2) * this.height - y) / k;
      if (n < 1.15 && n < d) {
        d = n;
        best = id;
      }
    }
    return best;
  }
  /** The place somebody is looking at, or -1. */
  get pointed(): number {
    return this.hoverPlace;
  }
  /** Over what stands on a place of the shelf, or over the bare place, on screen. */
  spotTip(id: number): { x: number; y: number } {
    const g = firing().load[id];
    const s = g ? sizes(throwForm(formOf(g.kind))) : null;
    const v = placeAt(id);
    v.y += s ? s.height * fit(s.belly / 2, s.height) : 0.012;
    v.project(this.kiln.camera);
    return { x: ((v.x + 1) / 2) * this.width, y: ((1 - v.y) / 2) * this.height };
  }
  point(id: number): void {
    if (id === this.hoverPlace || !this.ready) return;
    this.hoverPlace = id;
    this.kiln.mark(firing(), this.place, id);
    this.wake();
  }

  /** The lip of the pot on screen: on the wheel, or among the others in the kiln. */
  tip(where: 'wheel' | 'kiln'): { x: number; y: number } {
    if (where === 'wheel') {
      // The far side of the lip is the highest line of the pot on screen.
      const c = this.shown;
      const p = new Vector3(0, c.z[ROWS - 1] ?? 0.1, -(c.r[ROWS - 1] ?? 0)).project(
        this.room.camera,
      );
      return { x: ((p.x + 1) / 2) * this.width, y: ((1 - p.y) / 2) * this.height };
    }
    const r = this.mine.root;
    const v = r.position
      .clone()
      .setY(r.position.y + this.mine.path.height * r.scale.y)
      .project(this.kiln.camera);
    return { x: ((v.x + 1) / 2) * this.width, y: ((1 - v.y) / 2) * this.height };
  }

  /** The box the clay takes on screen, px: where a finger pulls it. Everywhere else a finger scrolls. */
  bounds(): { x: number; y: number; w: number; h: number } {
    const cam = this.room.camera;
    const { r, z } = this.shown;
    const wide = Math.max(...r) + 0.008;
    const at = (x: number, y: number) => this.spot.set(x, y, 0).project(cam);
    const px = (v: Vector3) => [((v.x + 1) / 2) * this.width, ((1 - v.y) / 2) * this.height];
    const [left = 0, bottom = 0] = px(at(-wide, -0.004));
    const [right = 0, top = 0] = px(at(wide, (z[ROWS - 1] ?? 0.1) + 0.012));
    return { x: left, y: top, w: right - left, h: bottom - top };
  }

  // ---- time --------------------------------------------------------------------------------

  /** Nothing is drawn while something else covers the whole screen. */
  cover(on: boolean): void {
    this.covered = on;
    if (!on) this.wake();
  }

  wake(): void {
    if (!this.built) return;
    if (this.raf || document.hidden || this.stopped || this.covered) return;
    this.lastFrame = 0;
    this.raf = requestAnimationFrame(this.frame);
  }
  onFrame: (() => void) | null = null;

  private readonly frame = (now: number): void => {
    this.raf = 0;
    const gap = this.lastFrame ? now - this.lastFrame : 16;
    this.lastFrame = now;
    const dt = Math.min(0.05, gap / 1000);
    this.time += dt;
    const more = this.step(dt);
    this.watch(gap, this.along === this.goal && !this.hand && this.temperature > 300);
    // The last frame before the clock stops is the one people look at longest: it is always sharp.
    // Hot air keeps the clock running over a page that stands still, and there people look too.
    const rests = this.along === this.goal && this.leap === 0 && !this.hand && this.intro >= 1;
    // The budget is for big screens: a small window is always drawn in full.
    const { slack } = this.stage;
    const spare = Math.min(1, (this.share[Math.round(this.walk.at)] ?? 1) * slack);
    const goal = !more ? 1 : rests ? Math.max(this.resting, spare) : spare;
    const gone = goal - this.stage.quality;
    const sharpening = Math.abs(gone) > 0.004 && this.leap === 0;
    if (this.leap === 0)
      this.stage.quality = sharpening
        ? this.stage.quality + gone * near(dt, rests ? 0.16 : 0.35)
        : goal;
    this.draw();
    this.lastDraw = true;
    this.onFrame?.();
    if ((more || sharpening) && !this.covered && !this.stopped)
      this.raf = requestAnimationFrame(this.frame);
  };

  /**
   * Spends fewer pixels where frames miss the beat of the display. The change is eased over a third of a
   * second and only lives while things move: a picture at rest is always drawn in full.
   */
  private watch(gap: number, rests: boolean): void {
    // Seconds of this mean that a processor is drawing; a single long frame is only somebody else's.
    this.crawl = gap > 250 ? this.crawl + 1 : Math.max(0, this.crawl - 2);
    if (this.crawl > 8) this.leave();
    if (gap > 200) return;
    this.beat = clamp(gap < this.beat ? lerp(this.beat, gap, 0.2) : this.beat * 1.0006, 6.5, 17);
    this.calm += gap;
    // Standing still, only frames that can be seen one by one are too long.
    const long = rests ? 30 : this.beat * 1.45;
    this.slow = clamp(this.slow + (gap > long ? 1 : -0.15), 0, 20);
    if (this.slow <= 5 || this.calm < 400) return;
    this.slow = this.calm = 0;
    if (rests) this.resting = Math.max(0.55, this.resting * 0.84);
    else {
      // What was learnt in one scene holds for its neighbours: they are the same room.
      const i = Math.round(this.walk.at);
      const kiln = i > 2;
      const { slack } = this.stage;
      const to = (Math.min(1, (this.share[i] ?? 1) * slack) * 0.8) / slack;
      this.share.forEach((s, k) => {
        if (k > 2 === kiln)
          this.share[k] = Math.max(0.42 / slack, k === i ? to : Math.min(s, to * 1.12));
      });
    }
  }

  /** Where the page has scrolled to. The camera follows it in about a tenth of a second. */
  follow(w: Walk, lift: number, far = false): void {
    this.goal = along(w);
    this.lifted = lift;
    if (this.quiet) this.lift = lift;
    // Someone who jumps straight to another scene takes a finished pot along.
    if (this.goal > 1.5) this.finishIntro();
    // Far places are not flown to: the air boils once over the whole frame, and we are there.
    if (this.quiet || far || Math.abs(this.goal - this.along) > 3) {
      if (!this.quiet && this.lastDraw && !this.leap) {
        this.stage.freeze();
        this.left = this.temperature;
        this.leap = 0.001;
        this.o.sound.gust();
      }
      this.along = this.goal;
      this.lift = this.lifted;
      this.walk = walkAt(this.along);
    }
    this.wake();
  }

  /**
   * Whether what stands between the lens and the visitor's piece is out of the way. It goes and comes by
   * the clock: left to the scroll it would stay half there, like a shadow, wherever somebody stops.
   */
  private get inTheWay(): boolean {
    const { at } = this.walk;
    return !(at < 2.7 || (at > 3.72 && at < 4.79) || (at > 5.08 && at < 5.5) || at > 6.37);
  }
  private cleared = 0;

  private step(dt: number): boolean {
    let busy = false;
    const clear = this.inTheWay ? 0 : 1;
    if (this.cleared !== clear) {
      const by = this.quiet || this.leap > 0 ? 1 : dt / 0.32;
      this.cleared = clamp(this.cleared + clamp(clear - this.cleared, -by, by));
      busy = true;
    }
    if (this.along !== this.goal) {
      this.along += (this.goal - this.along) * near(dt, 0.075);
      if (Math.abs(this.goal - this.along) < 0.0008) this.along = this.goal;
      this.walk = walkAt(this.along);
      busy = true;
    }
    if (this.leap > 0) {
      this.leap += dt / LEAP;
      if (this.leap >= 1) this.leap = 0;
      busy = true;
    }
    if (this.lift !== this.lifted) {
      this.lift += (this.lifted - this.lift) * near(dt, 0.075);
      if (Math.abs(this.lifted - this.lift) < 0.3) this.lift = this.lifted;
      busy = true;
    }
    if (this.close > 0 && !this.fresh) {
      this.close = this.close < 0.002 ? 0 : this.close * Math.exp(-dt / 0.09);
      busy = true;
    }
    if (this.room.drops.step(dt)) busy = true;
    const { pour } = this.room;
    if (pour.mesh.visible) {
      busy = true;
      if (Math.random() < dt * 34) {
        const [x, y, z] = pour.lands;
        this.room.drops.spit(x, y, z, pour.mesh.material.color);
      }
    }
    if (this.ready && this.arrived < 1) {
      this.arrived = Math.min(1, this.arrived + dt / 0.5);
      busy = true;
    }
    const idle = (performance.now() - this.lastTouch) / 1000;
    if (this.wheelNear) {
      if (this.intro < 1) {
        this.intro = Math.min(1, this.intro + dt / (this.fresh ? THROW.whole / this.hurry : 1.1));
        const t = this.intro * THROW.whole;
        if (this.fresh) {
          // The lens leans in to the hands and steps back as the wall comes up.
          this.close = 0.6 * ease(0, 0.8, t) * (1 - ease(0.95, THROW.whole, t));
          if (!this.wrung && t >= 0.22) {
            // Pressed for the first time, the lump throws its water off.
            this.wrung = true;
            this.room.drops.burst(this.start?.r[0] ?? 0.04);
          }
        }
        const from = this.fresh ? THROW.centred / THROW.whole : 0.14;
        if (this.start) mixClay(this.start, piece.clay, ease(from, 1, this.intro), this.shown);
        if (this.intro >= 1) {
          this.fresh = false;
          this.opened();
          this.start = null;
          this.shown = clone(piece.clay);
          const e = this.early;
          this.early = null;
          if (e) this.grab(e.x, e.y);
        }
        this.reshape();
        busy = true;
      } else if (this.hand) {
        const h = this.hand;
        const dx = h.x - h.r0 - (this.shown.r[h.row] ?? 0);
        const dy = h.y - h.z0 - (this.shown.z[h.row] ?? 0);
        pull(this.shown, h.row, dx * 0.5, dy * 0.5, dt);
        this.reshape();
        this.lastTouch = performance.now();
        busy = true;
      } else if (settle(this.shown, dt)) {
        this.reshape();
        busy = true;
      }
      const want = this.quiet ? 0 : this.hand ? 6.6 : this.intro < 1 ? 7.4 : idle < 60 ? 2.1 : 0;
      this.speed += (want - this.speed) * near(dt, want > this.speed ? 0.3 : 1.1);
      if (this.speed > 0.02) busy = true;
      else this.speed = 0;
      this.turn = (this.turn + this.speed * dt) % (Math.PI * 200);
    }
    // The first time it stands there glazed, somebody has just let go of the banding wheel.
    if (!this.greeted && !this.quiet && this.walk.at > 1.97 && this.walk.at < 2.1) {
      this.greeted = true;
      this.glide = 2.6;
    }
    if (this.glide !== 0 && !this.twisting) {
      this.twist += this.glide * dt;
      this.glide = Math.abs(this.glide) < 0.03 ? 0 : this.glide * Math.exp(-dt / 0.85);
      busy = true;
    }
    if (this.flash > 0) {
      this.flash = Math.max(0, this.flash - dt / 1.6);
      busy = true;
    }
    const days = daysAt(this.walk.at);
    if (this.days !== days) {
      // Never more than two dawns a second: a flashing room is not a week, and it hurts the eyes.
      const by = Math.max(0.03, dt * (this.walk.at > 1.99 || this.walk.at < 1.05 ? 1e3 : 2.2));
      this.days = this.quiet ? days : this.days + clamp(days - this.days, -by, by);
      busy = true;
    }
    if (this.dip < 1) {
      this.dip = Math.min(1, this.dip + dt / 1.1);
      busy = true;
    }
    // The look ahead is over once the pot is on its way to the kiln.
    if (this.peek >= 0 && Math.abs(this.walk.at - 2) > 0.1) this.foresee(this.peek);
    const k = this.hover.k;
    const u = this.pot.u.uFinger.value;
    // While the first piece grows, somebody's finger is already drawing the wall up.
    const rise = this.fresh
      ? clamp((this.intro * THROW.whole - THROW.centred) / (THROW.whole - THROW.centred))
      : 0;
    // And until somebody has tried, the page itself shows on the way what a finger does to wet clay.
    const shows = !this.quiet && !piece.touched && !this.hand && this.intro >= 1;
    const by = shows ? clamp((this.walk.at - 0.08) / 0.84) : 0;
    const drawing = (rise > 0 && rise < 0.92) || (by > 0 && by < 1);
    const depth = this.hand ? 0.55 : drawing ? 0.5 : k * 0.5;
    u.y += (depth - u.y) * near(dt, 0.07);
    u.z += ((this.hand || drawing ? 1 : k * 0.6) - u.z) * near(dt, 0.12);
    if (Math.abs(depth - u.y) > 0.004) busy = true;
    if (drawing) u.x = (this.shown.z[ROWS - 1] ?? 0) * (rise > 0 ? rise : 0.12 + 0.8 * by);
    else u.x = this.hand ? (this.shown.z[this.hand.row] ?? 0) : this.hover.y;
    // Hot air never stands still, so the fire keeps the clock running; cold scenes let it sleep.
    const lit = this.walk.at > 3.05 && this.walk.at < 4.5;
    if (!this.quiet && (this.temperature > 300 || lit)) busy = true;
    const at = this.walk.at;
    this.o.sound.update({
      heat: this.temperature,
      spin: this.wheelNear ? this.speed : 0,
      touch: this.hand ? 1 : this.room.pour.mesh.visible ? 0.7 : 0,
      ringing: at > 6.42 ? lerp(1, 0.25, ease(6.6, 7, at)) : 0,
      gas: ease(3.06, 3.2, at) * (1 - ease(5.06, 5.2, at)),
    });
    if (this.o.sound.on && at > 6.42) busy = true;
    return busy;
  }

  // ---- the shot list -----------------------------------------------------------------------

  private aim(cam: PerspectiveCamera, f: Frame): void {
    cam.position.copy(f.p);
    cam.lookAt(f.t);
    cam.fov = (Math.atan(TAN * f.lens) * 360) / Math.PI;
    cam.updateProjectionMatrix();
    cam.projectionMatrix.elements[8] = -f.sx;
    cam.projectionMatrix.elements[9] = -f.sy;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    cam.updateMatrixWorld();
  }
  /** Frames are lent, not made: a shot uses at most a dozen and gives them back with the next one. */
  private readonly frames: Frame[] = Array.from({ length: 12 }, () => ({
    p: new Vector3(),
    t: new Vector3(),
    sx: 0,
    sy: 0,
    lens: 1,
  }));
  private lent = 0;
  private readonly ink = new Color();
  private readonly spot = new Vector3();
  private lend(sx: number, sy: number): Frame {
    const f = this.frames[this.lent++ % this.frames.length] as Frame;
    f.sx = sx;
    f.sy = sy;
    f.lens = 1;
    return f;
  }
  private blend(a: Frame, b: Frame, t: number): Frame {
    const f = this.lend(lerp(a.sx, b.sx, t), lerp(a.sy, b.sy, t));
    f.p.lerpVectors(a.p, b.p, t);
    f.t.lerpVectors(a.t, b.t, t);
    f.lens = lerp(a.lens, b.lens, t);
    return f;
  }
  private look(
    target: readonly [number, number, number],
    distance: number,
    rise: number,
    side: number,
    sx: number,
    sy: number,
  ): Frame {
    const f = this.lend(sx, sy);
    f.t.set(...target);
    f.p
      .set(Math.sin(side) * Math.cos(rise), Math.sin(rise), Math.cos(side) * Math.cos(rise))
      .multiplyScalar(distance)
      .add(f.t);
    return f;
  }

  /**
   * The frame that both worlds share. While the air boils the visitor's pot stays where it is, to the
   * pixel, and everything round it changes: the workshop into the kiln, the kiln into the workshop.
   * On the shelf it stands a little smaller, so the lens stands closer. `push` is how far it has crept in.
   */
  private kept(inside: boolean, push: number): Frame {
    const ph = this.phone;
    const { height, belly } = this.mine.path;
    const k = fit(belly, height);
    const spot = placeAt(this.place);
    const aspect = this.width / this.height;
    const size = Math.max(
      (height * k) / (ph ? 0.34 : 0.4),
      (belly * 2 * k) / (aspect * (ph ? 0.7 : 0.3)),
      0.22,
    );
    const d = (size / (2 * TAN) + 0.04) / (inside ? 1 : k);
    const f = this.look(
      inside ? [spot.x, spot.y + 0.0006 + height * k * 0.5, spot.z] : [0, height * 0.5, 0],
      d * (1 - 0.16 * push),
      0.1,
      spot.x > 0 ? -0.1 : 0.1,
      0,
      ph ? 0.08 : -0.16,
    );
    return f;
  }

  private roomFrame(at: number): Frame {
    const c = piece.clay;
    const h = c.z[ROWS - 1] ?? 0.1;
    const w = this.pot.path.belly * 2;
    const aspect = this.width / this.height;
    const ph = this.phone;
    const size = (fh: number, fw: number) => Math.max(h / fh, w / (aspect * fw), 0.17) / (2 * TAN);
    // Over the words the pot takes what they leave; a phone on its side has less room beside them.
    const { hero: under, glaze: between } = this.free;
    const strip = !ph && this.height <= 480;
    const hero = this.look(
      [0, h * 0.45, 0],
      size(ph ? Math.min(0.36, under.share * 0.86) : 0.42, ph ? 0.78 : 0.34) + 0.05,
      0.235,
      0,
      ph ? 0 : 0.44,
      ph ? under.y : -0.14,
    );
    const form = this.look(
      [0, h * 0.45, 0],
      size(ph ? 0.38 : 0.5, ph ? 0.8 : 0.42) + 0.05,
      0.2,
      0,
      ph ? 0 : -0.36,
      ph ? 0.2 : -0.1,
    );
    // The lens leans in while the glaze is poured, and steps back to hear the choice.
    const lean = ease(1.5, 1.74, at) * (1 - ease(1.82, 1.985, at));
    // On the table: words to the left of it, the buckets to the right, on a phone all of them below.
    const table = this.look(
      [0, h * 0.45, 0],
      (size(ph ? Math.min(0.32, between.share * 0.86) : 0.44, ph ? 0.66 : strip ? 0.19 : 0.25) +
        0.05) *
        (1 - 0.27 * lean),
      0.17 + 0.13 * lean,
      0,
      ph ? 0 : strip ? lerp(-0.19, 0, lean) : this.width < 1150 ? -0.05 : 0.02,
      ph ? between.y : -0.2,
    );
    if (at > 2) return this.blend(table, this.kept(false, 0), ease(0, 0.28, at - 2));
    const shot =
      at > 1
        ? this.blend(form, table, ease(0, 0.9, at - 1))
        : this.blend(hero, form, ease(0, 1, at));
    if (this.close <= 0) return shot;
    // Down at the wheel, an arm's length from the lump.
    const low = this.look(
      [0, 0.03, 0],
      (ph ? 0.165 / Math.max(aspect, 0.4) : 0.25) / (2 * TAN),
      0.3,
      -0.2,
      hero.sx,
      ph ? -0.2 : hero.sy,
    );
    return this.blend(shot, low, this.close);
  }
  private readonly free = {
    hero: { share: 0.4, y: -0.33 },
    glaze: { share: 0.34, y: 0.14 },
    place: { share: 0.4, y: 0.45 },
    cooling: { share: 0.4, y: 0.36 },
    open: { share: 0.4, y: 0.36 },
  };

  /**
   * What the words of an upright screen leave of it: the share of its height, and where the middle of
   * that strip is for the camera. Words grow with the language, and with a card on the first screen.
   */
  measure(): void {
    const get = (s: string) => document.querySelector<HTMLElement>(s);
    const strip = (top: number, bottom: number) => ({
      share: Math.max(0.16, (bottom - top) / this.height),
      y: 1 - (top + bottom) / this.height,
    });
    const [hero, next] = [get('.hero'), get('.next')];
    // The tag that says "pull it" hangs over the lip.
    if (hero && next)
      this.free.hero = strip(hero.offsetTop + hero.offsetHeight + 64, next.offsetTop + 6);
    const [glazing, words, bucket] = [
      get('.glazing'),
      get('.glazing > div'),
      get('.glazing > .bucket'),
    ];
    if (glazing && words && bucket)
      this.free.glaze = strip(
        glazing.offsetTop + words.offsetTop + words.offsetHeight + 8,
        glazing.offsetTop + bucket.offsetTop + 6,
      );
    for (const id of ['place', 'cooling', 'open'] as const) {
      const sheet = document.querySelector<HTMLElement>(`#${id} .sheet`);
      const top = (sheet?.offsetTop ?? this.height * 0.5) / this.height;
      const head = 66 / this.height;
      this.free[id] = { share: Math.max(0.12, top - head), y: 1 - (top + head) };
    }
  }

  private kilnFrame(at: number): Frame {
    const aspect = this.width / this.height;
    const ph = this.phone;
    const spot = placeAt(this.place);
    const k = fit(this.mine.path.belly, this.mine.path.height);
    const h = this.mine.path.height * k;
    const w = this.mine.path.belly * 2 * k;
    const wide = (): Frame => {
      const { share, y } = this.free.place;
      // On a narrow screen the lens steps back when the burners at the sides are lit.
      const across = at < 4 ? lerp(1.27, 1.56, ease(0.06, 0.32, at - 3)) : 1.27;
      const frame = ph ? Math.max(across / aspect, 0.95 / share) : clamp(1.95 / aspect, 1.12, 1.42);
      const d = frame / (2 * TAN);
      const f = this.lend(ph ? 0 : -0.35, ph ? (at > 4 ? 0.06 : y) : 0);
      // The sheet has left, so the kiln takes the middle of the screen.
      if (ph && at < 4) f.sy = lerp(y, 0.1, ease(0.08, 0.4, at - 3));
      f.p.set(ph ? 0 : 0.12, ph ? 1 : 0.86, ph ? d - 0.1 : d);
      f.t.set(ph ? 0 : 0.02, ph ? 0.66 : 0.62, ph ? -0.3 : -0.2);
      return f;
    };
    const beside = (fh: number, fw: number, sx: number, sy: number, side: number): Frame =>
      this.look(
        [spot.x, spot.y + h * 0.5, spot.z],
        Math.max(h / fh, w / (aspect * fw), 0.24) / (2 * TAN) + 0.04,
        0.1,
        side,
        sx,
        sy,
      );
    const kept = (push: number) => this.kept(true, push);
    /** Your own piece among its neighbours, in the middle of the glow. */
    const mine = (push: number): Frame =>
      beside(
        ph ? 0.3 : 0.36 + push,
        ph ? 0.52 : 0.4,
        0,
        ph ? 0.04 : -0.04,
        spot.x > 0 ? -0.12 : 0.12,
      );
    /** The same with the door shut: the lens stays between the piece and the bricks, and opens up. */
    const inner = (): Frame => {
      const f = mine(0.02);
      const room = (0.1 - f.t.z) / (f.p.z - f.t.z);
      if (room >= 1) return f;
      f.p.lerpVectors(f.t, f.p, room);
      f.lens = 1 / room;
      return f;
    };
    const cones = (): Frame => {
      const frame = ph ? 0.15 / aspect : Math.max(0.19, 0.22 / aspect);
      return this.look(
        [0.294, 0.566, -0.21],
        frame / (2 * TAN),
        0.13,
        -0.16,
        ph ? 0 : 0.36,
        ph ? 0.0 : -0.2,
      );
    };
    /** Between your piece and the cones: two shelves of melting glass. */
    const hearth = (): Frame => {
      const frame = ph ? Math.max(0.42 / aspect, 0.7) : 0.66;
      const f = this.lend(0, ph ? 0.1 : 0.04);
      const x = lerp(spot.x, 0.294, 0.5);
      f.p.set(x + 0.1, 0.8, -0.2 + frame / (2 * TAN));
      f.t.set(x, 0.72, -0.2);
      return f;
    };
    const shut = (): Frame => {
      const frame = ph ? 0.36 / aspect : 0.5;
      const f = this.lend(ph ? 0 : -0.36, ph ? this.free.cooling.y : 0.05);
      f.p.set(0.05, 1.03, 0.2 + frame / (2 * TAN));
      f.t.set(0.007, 0.975, 0.2);
      return f;
    };
    const up = this.lift / this.height;
    const open = beside(
      ph ? Math.min(0.32, (this.free.open.share - up) * 0.76) : 0.46,
      ph ? 0.62 : 0.3,
      ph ? 0 : 0.4,
      ph ? this.free.open.y + up : -0.14 + up,
      spot.x > 0 ? -0.16 : 0.16,
    );
    const x1 = clamp(spot.x, -0.4, 0.4);
    /** The whole face of the kiln, or on a phone the strip of it your place is behind. */
    const front = (): Frame => {
      const f = this.lend(0, 0);
      const frame = ph ? Math.max(0.86 / aspect, 1.62) : Math.max(1.78, 2.5 / aspect);
      const x = ph ? x1 : 0;
      f.p.set(x * 0.8 + 0.05, 0.84, 0.2 + frame / (2 * TAN));
      f.t.set(x, 0.74, 0.1);
      return f;
    };
    /** Up at the crown of the arch, where the first brick is drawn. */
    const crown = (): Frame => {
      const f = this.lend(0, 0);
      const frame = ph ? 0.62 / aspect : 0.92;
      f.p.set(ph ? x1 * 0.6 : 0.1, 1.27, 0.2 + frame / (2 * TAN));
      f.t.set(ph ? x1 * 0.6 : 0.03, ph ? 1.12 : 1.22, 0.1);
      return f;
    };
    /** Through the first gap: your piece, framed by the bricks that are still there. */
    const found = (push: number): Frame =>
      beside(
        (ph ? 0.25 : 0.23) + 0.05 * push,
        (ph ? 0.42 : 0.24) + 0.05 * push,
        0,
        ph ? 0.06 : -0.02,
        0,
      );
    /** At the spy hole, where the potter looks at the cones from. */
    const spy = (z: number): Frame => {
      const f = this.lend(0, 0);
      f.p.set(0.007, 1.02, z);
      // Through the hole one looks at one's own piece; whoever is on the lower shelves is below it.
      f.t.set(spot.x, spot.y + h * 0.5, spot.z);
      if (spot.y < 0.8) f.t.set(0.012, 1.0 - 0.1 * clamp(0.3 - z), z - 0.6);
      return f;
    };
    if (at < 3) return this.blend(kept(0), wide(), ease(0.5, 1, at - 2));
    if (at <= 4) return this.blend(wide(), kept(0), ease(ph ? 0.4 : 0.05, 0.95, at - 3));
    if (at <= 5) {
      // The glaze melts right before the lens; then a step back to see all of it glow, and in to the cones.
      const f = at - 4;
      const back = this.blend(kept(ease(0, 0.5, f)), mine(0), ease(0.3, 0.6, f));
      if (f < 0.64) return back;
      const whole = this.blend(back, hearth(), ease(0.64, 0.86, f));
      return f < 0.8 ? whole : this.blend(whole, cones(), ease(0.8, 1, f));
    }
    // From the cones to your own piece, then out the way the potter looks in: through the door.
    if (at <= 6) {
      const f = at - 5;
      const home = this.blend(cones(), inner(), ease(0.05, 0.26, f));
      const inside = f < 0.22 ? home : this.blend(home, spy(0.05), ease(0.22, 0.46, f));
      if (f < 0.4) return inside;
      const out = this.blend(spy(0.05), shut(), ease(0.4, 0.96, f));
      return this.blend(inside, out, ease(0.4, 0.52, f));
    }
    const f = at - 6;
    if (f < 0.18) return this.blend(shut(), crown(), ease(0, 0.13, f));
    // Down the notch to your piece, back to see the whole wall go, and in again to stand before it.
    if (f < 0.55) return this.blend(crown(), found(ease(0.36, 0.55, f)), ease(0.2, 0.42, f));
    const away = this.blend(found(1), front(), ease(0.55, 0.74, f));
    return f < 0.72 ? away : this.blend(away, open, ease(0.72, 1, f));
  }

  private heatAt(at: number, hold: number): number {
    const f = at - Math.floor(at);
    const e = ease(0, 1, f);
    switch (Math.floor(at)) {
      case 0:
        return 20;
      case 1:
        return 20;
      case 2:
        return lerp(20, 60, e);
      case 3:
        return f === 0 ? 60 : lerp(60, 565, e);
      case 4:
        return f === 0 ? lerp(565, 581, hold) : lerp(581, 1236, ease(0, 0.76, f));
      case 5:
        return f === 0 ? lerp(1236, 1287, ease(0.05, 0.85, hold)) : lerp(1287, 985, e);
      case 6:
        return f === 0 ? lerp(985, 900, hold) : lerp(900, 20, ease(0, 0.09, f));
      default:
        return 20;
    }
  }

  private draw(): void {
    const { at, hold } = this.walk;
    const f = at - Math.floor(at);
    const seg = Math.floor(at);
    // Two fronts of hot air: the clay dries on its way from the wheel to the table, and from the
    // table it goes into the kiln. After that nobody leaves the kiln until the door comes down.
    const change = seg === 1 || seg === 2;
    const mix = change
      ? this.quiet
        ? ease(0.45, 0.55, f)
        : seg === 1
          ? ease(0.12, 0.36, f)
          : ease(0.28, 0.66, f)
      : 0;
    const heat = this.heatAt(at, hold);
    // On a leap the thermometer runs all the degrees in between.
    this.temperature = this.leap > 0 ? lerp(this.left, heat, ease(0, 1, this.leap)) : heat;
    const leap = ease(0, 1, this.leap) * 0.998 + (this.leap > 0 ? 0.001 : 0);
    const early = this.arrived < 1;
    let kiln = seg < 2 ? 0 : seg === 2 ? mix : 1;
    if (early) kiln *= ease(0, 1, this.arrived);

    if (kiln > 0) this.stageKiln(at, heat);
    if (early || seg === 2) {
      this.kilnView.steam = 0.3;
      this.stage.render(this.standing(seg), this.kilnView, kiln, this.time, leap);
    } else if (seg === 1) this.stage.render(this.roomView, this.tableView, mix, this.time, leap);
    else this.stage.render(seg < 2 ? this.roomView : this.kilnView, null, 0, this.time, leap);
  }
  /** The side of the workshop a scene is in; somebody who scrolled past an unready kiln waits at the table. */
  private standing(seg: number): View {
    return seg < 2 ? this.roomView : this.tableView;
  }

  private stageRoom(at: number, table: boolean): void {
    const p = this.pot;
    const u = p.u;
    // The breath of heat comes up fast and dies slowly; the look ahead is swapped at its brightest.
    const gone = 1 - this.flash;
    const flash = gone < 0.14 ? ease(0, 0.14, gone) : (this.flash / 0.86) ** 1.4;
    if (gone >= 0.13 || this.peek < 0) this.fired = this.peek;
    const fired = table && this.fired >= 0;
    const seed = Math.max(0, this.fired);
    const dried = table ? this.days / 7 : 0;
    u.uWet.value = table ? 0.65 * (1 - dried) : 1 - 0.35 * ease(1, 1.12, at);
    u.uFired.value = fired ? 2 : 0;
    u.uRaw.value = fired ? 0 : 1;
    // Dry, it is glazed: the front of the glaze climbs down the wall.
    u.uGlazed.value = table ? (this.quiet ? 1 : Math.min(ease(1.66, 1.985, at), this.dip)) : 0;
    u.uHeat.value = 20 + (table ? flash * 1130 : 0);
    u.uTime.value = this.time;
    u.uSeed.value = seed;
    u.uRun.value = [0.15, 0.6, 0.12][seed] ?? 0.2;
    u.uRust.value = [0.2, 0.75, 0.1][seed] ?? 0.2;
    // It is turned under the stream and comes to rest as the last of it falls.
    const poured = u.uGlazed.value;
    u.uTurn.value = table ? TURNED + this.twist - (1 - poured) * 2.6 : this.turn;
    const c = piece.clay;
    const high = c.z[ROWS - 1] ?? 0.1;
    this.room.pour.set(
      table && !fired ? poured : 1,
      GLAZES.indexOf(piece.glaze),
      high,
      (y) => wallOut(c, y),
      this.time,
    );
    u.uShake.value = table ? 0 : this.shown.shake;
    u.uBlur.value = table ? 0 : clamp((this.speed - 1.5) / 4);
    this.land(p);
    this.room.set(table ? 'table' : 'wheel', p);
    const night = this.room.day(table && !this.quiet ? this.days : 0);
    this.room.spin(this.turn, clamp((this.speed - 1) / 4), 1);
    this.room.foot((this.shown.r[0] ?? 0.04) * p.root.scale.x);
    this.aim(this.room.camera, this.roomFrame(at));
    const view = table ? this.tableView : this.roomView;
    view.glow = table ? flash : 0;
    view.back.copy(this.mint).multiplyScalar(1 - 0.09 * night);
    const wobble = this.shown.shake > 0 ? this.turn : 0;
    view.shadows = this.moved(
      0,
      this.stamp,
      table ? 1 : 0,
      table ? poured + this.days * 9 : 0,
      wobble,
    );
  }

  private readonly last = [new Float64Array(4).fill(NaN), new Float64Array(4).fill(NaN)] as const;
  /** Shadows are drawn again only when one of these has changed since the scene was last staged. */
  private moved(scene: 0 | 1, a: number, b: number, c: number, d: number): boolean {
    const l = this.last[scene];
    const same = l[0] === a && l[1] === b && l[2] === c && l[3] === d;
    l[0] = a;
    l[1] = b;
    l[2] = c;
    l[3] = d;
    return !same;
  }

  /** The lump runs off centre like every lump does, is coned up between the hands and pressed true. */
  private land(p: Pot): void {
    if (!this.fresh) {
      p.root.position.set(0, 0, 0);
      p.root.rotation.x = p.root.rotation.z = 0;
      p.root.scale.setScalar(1);
      return;
    }
    const t = this.intro * THROW.whole;
    const cone = 0.24 * ease(0.12, 0.48, t) * (1 - ease(0.52, THROW.centred, t));
    const off = 0.0085 * ease(0, 0.16, t) * (1 - ease(0.3, THROW.centred, t));
    p.root.position.set(Math.cos(this.turn) * off, 0, -Math.sin(this.turn) * off);
    p.root.rotation.set(-Math.sin(this.turn) * off * 7, 0, -Math.cos(this.turn) * off * 7);
    p.root.scale.set(1 - cone * 0.55, 1 + cone, 1 - cone * 0.55);
  }

  private stageKiln(at: number, heat: number): void {
    const m = this.mine;
    const k = fit(m.path.belly, m.path.height);
    m.root.scale.setScalar(k);
    const spot = placeAt(this.place);
    m.root.position.set(spot.x, spot.y + 0.0006, spot.z);
    const u = m.u;
    u.uTurn.value = TURNED + this.twist;
    // Raw glaze is mud: it stays dust until it melts, and never goes back.
    const past = at > 5;
    const raw = past ? 0 : 1 - ease(1070, 1210, heat);
    u.uFired.value = past ? 2 : 2 * ease(500, 1150, heat);
    u.uGlazed.value = 1;
    u.uRaw.value = raw;
    u.uHeat.value = heat + 8;
    const gas = at < 5 ? 1 : 1 - ease(5.04, 5.16, at);
    u.uGas.value = gas;
    u.uCrackle.value = ease(6.3, 7, at);
    u.uTime.value = this.time;
    const day =
      at < 5
        ? (1 - 0.9 * ease(3.2, 3.78, at)) * (1 - ease(4.05, 4.3, at))
        : at < 5.2
          ? 0
          : at < 6
            ? 0.2 * ease(5.5, 5.9, at)
            : lerp(0.2, 1, ease(6.02, 6.16, at));
    // The door comes down brick by brick; the lens goes in when the last ones are on their way.
    const out = at < 5.1 ? 1 : clamp((at - 6.065) / 0.815);
    if (at > 5.1) {
      const n = this.kiln.taken;
      if (n !== this.knocks && out > 0 && out < 1) this.o.sound.knock();
      this.knocks = n;
    }
    this.kiln.after = at > 5;
    this.kiln.porch.visible = at < 4.4;
    this.kiln.notch(this.place);
    this.kiln.update({
      heat,
      day,
      out,
      shade: at > 6 ? lerp(0.56, 1, ease(6.72, 6.95, at)) : 1,
      dawn: at > 6 ? 0.85 * (1 - ease(6.3, 6.9, at)) : 0,
      plug: at > 5.1 && at < 6.15 ? 1 : 0,
      // The gas is lit as soon as the loading is over; by the quartz the walls glow on their own.
      burn:
        at < 5
          ? ease(3.06, 3.24, at) * lerp(1, 0.22, ease(3.62, 3.92, at)) * (1 - ease(4.1, 4.5, at))
          : 0,
      fired: u.uFired.value,
      raw,
      gas,
      time: this.time,
    });
    m.material.envMapIntensity = this.kiln.indoors * (at > 6 ? 1.15 : 1);
    u.uFloor.value.copy(this.kiln.floor);
    this.kiln.showTiles(at < 4 ? 1 - ease(3.3, 3.6, at) : 0);
    this.kiln.clear(
      this.place,
      ease(0, 1, this.cleared),
      // Beside the big number nothing may stand; in the open kiln the prop belongs to the picture.
      at < 5 || isBack(this.place) ? 1 : 0,
    );
    const cam = this.kiln.camera;
    this.aim(cam, this.kilnFrame(at));
    this.kilnView.shimmer = this.quiet ? 0 : ease(350, 900, heat) * (at > 5.6 ? 0.35 : 1);
    this.kilnView.glow = ease(420, 900, heat) * (at > 5.7 ? 0.5 : 1);
    // Red heat is dim, and the eye opens up to it: the edges and the glaze have to be seen in it.
    const dim = ease(620, 780, heat) * (1 - ease(830, 960, heat));
    this.kilnView.exposure = lerp(1.0, 0.92, ease(900, 1285, heat)) * (1 + 0.8 * dim);
    this.kilnView.glow *= 1 - 0.55 * ease(1050, 1285, heat);
    // Behind the kiln it is night while it cools; on the third morning the workshop is light.
    const morning = ease(6.02, 6.2, at);
    this.kilnView.back.setRGB(
      lerp(0.05, 0.749, morning),
      lerp(0.03, 0.839, morning),
      lerp(0.02, 0.776, morning),
    );
    this.number(at, heat, spot, m.path.height * k, m.path.belly * k);
    const pose = day > 0 ? 2 : 0;
    this.kilnView.shadows =
      this.moved(1, this.stamp * 97 + this.place, out, pose, this.kiln.state) && day > 0;
  }

  /** The big number: straw on dull red, soot on straw. It stands behind the piece, or behind the cones. */
  private number(at: number, heat: number, spot: Vector3, h: number, belly: number): void {
    const ink = this.ink.copy(CREAM).lerp(SOOT, ease(880, 1010, heat));
    this.digits.write(`${Math.round(heat)}°`);
    const cam = this.kiln.camera;
    const aspect = this.width / this.height;
    if (at < 4.5) {
      const show = ease(3.6, 3.86, at) * (1 - ease(4.07, 4.2, at));
      const z = spot.z - belly - 0.015;
      const d = cam.position.z - z;
      const frame = d * 2 * TAN;
      const wide = frame * aspect * (this.phone ? 0.9 : 0.74);
      // On a wide screen the height decides: the number stands clear of the header.
      const height = Math.min(wide / this.digits.span, frame * (this.phone ? 0.72 : 0.35));
      const x = cam.position.x + ((spot.x - cam.position.x) * d) / (cam.position.z - spot.z);
      this.digits.place(
        cam,
        this.spot.set(
          x,
          spot.y +
            0.004 +
            (this.phone
              ? Math.max(0, h - height * 0.62)
              : onTop(this.place)
                ? // Nothing above the top shelf: the number stands clear of the row.
                  h * 0.36
                : Math.max(0, h - height * 0.62) * 0.2),
          z,
        ),
        height,
        ink,
        show,
      );
      return;
    }
    // Gone before the lens moves on: half a number behind the words says nothing.
    const show = ease(4.92, 4.985, at) * (1 - ease(5.015, 5.07, at));
    const z = -0.2385;
    const d = cam.position.z - z;
    const frame = d * 2 * TAN;
    const height = Math.min(
      (frame * aspect * (this.phone ? 0.86 : 0.5)) / this.digits.span,
      frame * 0.6,
    );
    const x = this.phone ? 0.294 : 0.294 - frame * aspect * 0.33;
    this.digits.place(
      cam,
      this.spot.set(x, 0.5325 + frame * (this.phone ? 0.2 : 0.15), z),
      height,
      ink,
      show,
    );
  }
}
