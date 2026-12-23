import { Color, type Mesh, PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { ceramicUniforms } from '../src/gl/ceramic';
import { workshopLight } from '../src/gl/light';
import { makePath, writePath } from '../src/gl/path';
import { Portrait } from '../src/gl/portrait';
import { Room } from '../src/gl/room';
import { Stage } from '../src/gl/stage';
import { throwForm } from '../src/gl/clay';
import { formOf, type Glaze, type Kind } from '../src/state/forms';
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
  room.set('table', []);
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
    },
    null,
    0,
    1,
  );
}

if (canvas && location.hash === '#shard') broken(canvas);
else if (canvas) {
  const portrait = new Portrait(canvas);
  window.shoot = (...a) => portrait.form(...a);
}
