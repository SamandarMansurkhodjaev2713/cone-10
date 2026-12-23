import { Portrait } from '../src/gl/portrait';
import type { Glaze, Kind } from '../src/state/forms';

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
if (canvas) {
  const portrait = new Portrait(canvas);
  window.shoot = (...a) => portrait.form(...a);
}
