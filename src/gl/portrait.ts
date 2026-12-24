import { Color, Vector3 } from 'three';
import { formOf, GLAZES, type Glaze, type Kind } from '../state/forms';
import { luck, piece } from '../state/piece';
import { type Clay, throwForm } from './clay';
import { workshopLight } from './light';
import { Pot, potGeometry } from './pot';
import { Room } from './room';
import { Stage } from './stage';

export interface Sitting {
  clay: Clay;
  jug: boolean;
  glaze: Glaze;
  seed: number;
  run: number;
  rust: number;
  turn?: number;
}

/** One fired piece on the clean table, one frame at a time. The order page and the stills use it. */
export class Portrait {
  private readonly stage: Stage;
  private readonly room: Room;
  private readonly pot: Pot;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.stage = new Stage(canvas, false);
    this.room = new Room(workshopLight(this.stage.renderer), false);
    this.pot = new Pot(potGeometry(false));
    this.room.scene.add(this.pot.root);
  }

  piece(): void {
    this.draw({
      clay: piece.clay,
      jug: piece.kind === 'jug',
      glaze: piece.glaze,
      ...luck(piece.place),
    });
  }

  form(kind: Kind, glaze: Glaze, seed: number, run: number, rust: number, turn = 0.9): void {
    this.draw({ clay: throwForm(formOf(kind)), jug: kind === 'jug', glaze, seed, run, rust, turn });
  }

  private draw(s: Sitting): void {
    this.pot.shape(s.clay, s.jug);
    const u = this.pot.u;
    u.uGlaze.value = GLAZES.indexOf(s.glaze);
    u.uSeed.value = s.seed;
    u.uRun.value = s.run;
    u.uRust.value = s.rust;
    u.uGlazed.value = 1;
    u.uFired.value = 2;
    u.uTurn.value = s.turn ?? 0.9;
    this.room.set('table', this.pot);
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    this.stage.resize(w, h);
    const cam = this.room.camera;
    const { height, belly } = this.pot.path;
    const size = Math.max(height / 0.58, (belly * 2) / (0.66 * (w / h)), 0.13);
    const d = size / (2 * Math.tan((cam.fov / 2) * (Math.PI / 180))) + 0.05;
    cam.aspect = w / h;
    const at = new Vector3(0, height * 0.44, 0);
    cam.position.set(0, at.y + Math.sin(0.27) * d, Math.cos(0.27) * d);
    cam.lookAt(at);
    cam.updateProjectionMatrix();
    this.stage.render(
      {
        scene: this.room.scene,
        camera: cam,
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
}
