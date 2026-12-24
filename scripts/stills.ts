import { Color, Mesh, PerspectiveCamera, Quaternion, Scene, Vector3 } from 'three';
import { ceramicUniforms } from '../src/gl/ceramic';
import { workshopLight } from '../src/gl/light';
import { Kiln } from '../src/gl/kiln';
import { makePath, writePath } from '../src/gl/path';
import { Portrait } from '../src/gl/portrait';
import { Room } from '../src/gl/room';
import { Pot, potGeometry } from '../src/gl/pot';
import { Journey } from '../src/gl/journey';
import { Stage, type View } from '../src/gl/stage';
import { type Clay, lump, throwForm } from '../src/gl/clay';
import { FIRST, span } from '../src/state/first';
import { piece, setKind } from '../src/state/piece';
import { sound } from '../src/ui/sound';
import { formOf, GLAZES, type Glaze, type Kind } from '../src/state/forms';
import { shards } from './shards';

type Shoot = (
  kind: Kind,
  glaze: Glaze,
  seed: number,
  run: number,
  rust: number,
  turn: number,
) => void;
declare global {
  interface Window {
    shoot: Shoot;
    wall: () => Promise<void>;
    shelf: () => Promise<string>;
    ware: (rows: [Kind, Glaze][], cell: number) => string;
    first: (what: Kind | 'lump', way: 'land' | 'tall') => Promise<{ sheet: string; mini: string }>;
  }
}
const canvas = document.querySelector('canvas');

/** The 404: a glazed vase that did not survive, and the pieces of its shoulder lying where they fell. */
function broken(canvas: HTMLCanvasElement): void {
  const stage = new Stage(canvas, false);
  const room = new Room(workshopLight(stage.renderer), false);
  const path = makePath();
  writePath(throwForm(formOf('vase')), path);
  const u = ceramicUniforms(path);
  u.uGlaze.value = 0;
  u.uSeed.value = 1;
  u.uGlazed.value = 1;
  u.uFired.value = 2;
  u.uCrackle.value = 1;
  const pot = shards(u);
  room.scene.add(pot);
  room.set('table', new Pot(potGeometry(true)));
  // Where each shard fell, which way it turned, how far it leans on its neighbours.
  const lie: [number, number, number, number][] = [
    [0.1, 0.1, 0.4, 0.05],
    [-0.12, 0.05, 2.3, -0.04],
    [0.03, 0.15, 4.1, 0.03],
    [-0.055, 0.17, 5.6, 0],
  ];
  pot.children.forEach((m, i) => {
    const pose = lie[i - 1];
    if (!pose) return;
    const [x, z, turn, lean] = pose;
    const a = m.userData['angle'] as number;
    // Dropped shards settle like an upturned saucer: outside up, resting on the broken edge.
    m.quaternion
      .setFromAxisAngle(new Vector3(0, 1, 0), turn)
      .multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), lean))
      .multiply(
        new Quaternion().setFromUnitVectors(
          new Vector3(Math.cos(a), 0, Math.sin(a)),
          new Vector3(0, 1, 0),
        ),
      );
    // Whatever the pose, the lowest point of a shard rests on the table.
    m.updateMatrixWorld();
    const mesh = m as Mesh;
    const p = mesh.geometry.getAttribute('position');
    let low = Infinity;
    let cx = 0;
    let cz = 0;
    const v = m.position.clone();
    for (let k = 0; k < p.count; k++) {
      v.fromBufferAttribute(p, k).applyMatrix4(m.matrixWorld);
      low = Math.min(low, v.y);
      cx += v.x / p.count;
      cz += v.z / p.count;
    }
    m.position.y -= low;
    m.position.x += x - cx;
    m.position.z += z - cz;
  });
  stage.resize(canvas.clientWidth, canvas.clientHeight);
  const camera = new PerspectiveCamera(26, canvas.clientWidth / canvas.clientHeight, 0.05, 6);
  camera.position.set(0.05, 0.3, 0.72);
  camera.lookAt(0, 0.062, 0.05);
  stage.render(
    {
      scene: room.scene,
      camera,
      back: new Color().setRGB(0.749, 0.839, 0.776),
      shimmer: 0,
      glow: 0,
      exposure: 1,
      steam: 0,
      shadows: true,
      pose: null,
    },
    null,
    0,
    1,
  );
}

const view = (scene: Scene, camera: PerspectiveCamera, back: Color): View => ({
  scene,
  camera,
  back,
  shimmer: 0,
  glow: 0,
  exposure: 1,
  steam: 0,
  shadows: true,
  pose: null,
});

/** A kiln with nothing in it, at the cones. */
async function oven(stage: Stage, only: RegExp): Promise<Kiln> {
  const kiln = new Kiln(workshopLight(stage.renderer), false);
  await kiln.load(fetch('/models/kiln.bin').then((r) => r.arrayBuffer()));
  for (const o of kiln.scene.children)
    if (o instanceof Mesh && !Array.isArray(o.material))
      o.visible = only.test(o.material.customProgramCacheKey());
  kiln.update({
    heat: 1262,
    fired: 2,
    burn: 0,
    day: 0,
    shade: 0,
    dawn: 0,
    out: 1,
    plug: 0,
    raw: 0,
    gas: 0,
    time: 1,
  });
  return kiln;
}

/** Its back wall: what is seen behind the menu. */
async function wall(canvas: HTMLCanvasElement): Promise<void> {
  const stage = new Stage(canvas, false);
  const kiln = await oven(stage, /-(brick|still)$/);
  stage.resize(canvas.clientWidth, canvas.clientHeight);
  const camera = new PerspectiveCamera(20, canvas.clientWidth / canvas.clientHeight, 0.05, 6);
  camera.position.set(0.02, 0.86, 1.35);
  camera.lookAt(0.02, 0.8, -0.95);
  const v = view(kiln.scene, camera, new Color(0, 0, 0));
  v.glow = 0.45;
  v.exposure = 0.92;
  stage.render(v, null, 0, 1);
}

/** Cuts a scene out of its background: what differs between black and grey behind it is not covered. */
class Scissors {
  private readonly small = document.createElement('canvas');
  private readonly g: CanvasRenderingContext2D | null;
  private readonly empty: ImageData;
  constructor(
    private readonly stage: Stage,
    private readonly camera: PerspectiveCamera,
    private readonly w: number,
    private readonly h: number,
  ) {
    this.small.width = w;
    this.small.height = h;
    this.g = this.small.getContext('2d', { willReadFrequently: true });
    if (this.g) this.g.imageSmoothingQuality = 'high';
    this.empty = this.take(new Scene(), 0.5);
  }
  private take(scene: Scene, back: number): ImageData {
    const { stage, g, w, h } = this;
    stage.render(view(scene, this.camera, new Color(back, back, back)), null, 0, 1);
    if (!g) return new ImageData(w, h);
    g.clearRect(0, 0, w, h);
    g.drawImage(stage.canvas, 0, 0, w, h);
    return g.getImageData(0, 0, w, h);
  }
  cut(scene: Scene): ImageData {
    const picture = this.take(scene, 0);
    const onGrey = this.take(scene, 0.5).data;
    const out = picture.data;
    for (let k = 0; k < out.length; k += 4) {
      const wall = this.empty.data[k + 1] ?? 128;
      const a = 1 - ((onGrey[k + 1] ?? 0) - (out[k + 1] ?? 0)) / wall;
      const cover = a < 0.02 ? 0 : a > 0.985 ? 1 : a;
      for (let c = 0; c < 3; c++) out[k + c] = cover ? (out[k + c] ?? 0) / cover : 0;
      out[k + 3] = cover * 255;
    }
    return picture;
  }
}

/** The edge of a shelf at the same heat, as long as the menu is wide. */
async function shelf(canvas: HTMLCanvasElement): Promise<string> {
  const stage = new Stage(canvas, false);
  const kiln = await oven(stage, /-shelf$/);
  const [w, h] = [1400, 72];
  stage.resize(w, h);
  const camera = new PerspectiveCamera(1.64, w / h, 0.05, 6);
  camera.position.set(0, 0.568, 1.7);
  camera.lookAt(0, 0.517, -0.16);
  camera.updateMatrixWorld();
  const sheet = document.createElement('canvas');
  sheet.width = w;
  sheet.height = h;
  sheet.getContext('2d')?.putImageData(new Scissors(stage, camera, w, h).cut(kiln.scene), 0, 0);
  return sheet.toDataURL('image/webp', 0.8);
}

/** Six pots cut out, molten in the upper row and out of the kiln in the lower one: they stand in the menu. */
function ware(canvas: HTMLCanvasElement, rows: [Kind, Glaze][], cell: number): string {
  const stage = new Stage(canvas, false);
  const room = new Room(workshopLight(stage.renderer), false);
  const dark = new Scene();
  const pot = new Pot(potGeometry(false));
  const sheet = document.createElement('canvas');
  sheet.width = cell * rows.length;
  sheet.height = cell * 2;
  room.scene.traverse((o) => {
    if (o instanceof Mesh) o.visible = false;
  });
  stage.resize(canvas.clientWidth, canvas.clientWidth);
  const camera = new PerspectiveCamera(16, 1, 0.05, 6);
  const scissors = new Scissors(stage, camera, cell, cell);
  rows.forEach(([kind, glaze], i) => {
    pot.shape(throwForm(formOf(kind)), kind === 'jug');
    const u = pot.u;
    u.uGlaze.value = GLAZES.indexOf(glaze);
    u.uRun.value = 0.3;
    u.uGlazed.value = 1;
    u.uFired.value = 2;
    u.uTurn.value = 0.9 + i;
    const { height, belly } = pot.path;
    const wide = kind === 'jug' ? belly * 2 + 0.05 : belly * 2;
    const size = Math.max(height / 0.88, wide / 0.92);
    const d = size / (2 * Math.tan((camera.fov / 2) * (Math.PI / 180)));
    // The foot stands on the lower edge of the picture.
    camera.position.set(0, size * 0.47 + d * 0.13, d);
    camera.lookAt(0, size * 0.47, 0);
    camera.updateMatrixWorld();
    for (const [row, scene, heat] of [
      [0, dark, 1212],
      [1, room.scene, 20],
    ] as const) {
      scene.add(pot.root);
      u.uHeat.value = heat;
      u.uLit.value = heat > 300 ? 0 : 1;
      u.uFloor.value.setScalar(heat > 300 ? 0 : 0.36);
      sheet.getContext('2d')?.putImageData(scissors.cut(scene), i * cell, row * cell);
    }
  });
  return sheet.toDataURL('image/webp', 0.84);
}

/** The wheel with a raw pot on it, cut out: what stands on the first screen until the scene is there. */
async function first(
  canvas: HTMLCanvasElement,
  what: Kind | 'lump',
  way: 'land' | 'tall',
): Promise<{ sheet: string; mini: string }> {
  const kind = what === 'lump' ? 'jar' : what;
  const f = FIRST[way];
  const [w, h] = [Math.round((f.left + f.right) * f.px), Math.round((f.up + f.down) * f.px)];
  Object.assign(canvas.style, { width: `${w}px`, height: `${h}px` });
  setKind(kind);
  const journey = await Journey.open(canvas, {
    phone: false,
    small: false,
    quiet: true,
    font: 'Cou',
    models: '/models/',
    intro: 0,
    sound,
    onReady: () => undefined,
    wanted: Promise.resolve(),
  });
  // The same wheel as on the page, seen through a wider window: only the frame of the shot is replaced.
  const j = journey as unknown as {
    stopped: boolean;
    speed: number;
    shown: Clay;
    reshape: () => void;
    stage: Stage;
    room: Room;
    pot: Pot;
    look: (...a: unknown[]) => { sx: number; sy: number; lens: number };
    roomFrame: (at: number) => unknown;
    stageRoom: (at: number, table: boolean) => void;
  };
  j.stopped = true;
  j.speed = 7;
  const high = piece.clay.z[piece.clay.z.length - 1] ?? 0.1;
  const tall = span(f, high, j.pot.path.belly * 2, f.aspect);
  j.roomFrame = () => {
    const sx = (2 * f.left) / (f.left + f.right) - 1;
    const sy = 1 - (2 * f.up) / (f.up + f.down);
    const shot = j.look([0, high * 0.45, 0], tall / (2 * Math.tan(Math.PI / 12)), 0.235, 0, sx, sy);
    shot.lens = f.up + f.down;
    return shot;
  };
  if (what === 'lump') {
    j.shown = lump(piece.clay);
    j.reshape();
  }
  j.stageRoom(0, false);
  const sheet = document.createElement('canvas');
  [sheet.width, sheet.height] = [w, h];
  const cut = new Scissors(j.stage, j.room.camera, w, h).cut(j.room.scene);
  sheet.getContext('2d')?.putImageData(cut, 0, 0);
  // Half a kilobyte of the same picture travels inside the page and is there before anything else.
  const small = document.createElement('canvas');
  [small.width, small.height] = [Math.round(w / 34), Math.round(h / 34)];
  const g = small.getContext('2d');
  if (g) {
    g.imageSmoothingQuality = 'high';
    g.drawImage(sheet, 0, 0, small.width, small.height);
  }
  return { sheet: sheet.toDataURL('image/webp', 0.82), mini: small.toDataURL('image/webp', 0.5) };
}

if (canvas && location.hash === '#shard') broken(canvas);
else if (canvas && location.hash === '#clay') window.first = (...a) => first(canvas, ...a);
else if (canvas && location.hash === '#menu') {
  window.wall = () => wall(canvas);
  window.shelf = () => shelf(canvas);
  window.ware = (rows, cell) => ware(canvas, rows, cell);
} else if (canvas) {
  const portrait = new Portrait(canvas);
  window.shoot = (...a) => portrait.form(...a);
}
