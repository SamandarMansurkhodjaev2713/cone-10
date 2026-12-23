import {
  BackSide,
  BoxGeometry,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  type Side,
  type Texture,
  type WebGLRenderer,
} from 'three';

/**
 * The workshop as the clay sees it: one tall north window with six panes on the left, a pale wall
 * opposite, a dark floor. Everything wet or glazed reflects this one window, so the light has a source.
 */
export function workshopLight(renderer: WebGLRenderer): Texture {
  const s = new Scene();
  const basic = (r: number, g: number, b: number, side: Side = BackSide) => {
    const m = new MeshBasicMaterial({ side });
    m.color.setRGB(r, g, b);
    return m;
  };
  const wall = basic(0.5, 0.52, 0.49);
  const room = new Mesh(new BoxGeometry(6, 3.4, 6), [
    basic(0.5, 0.49, 0.45),
    basic(0.2, 0.21, 0.2),
    basic(0.62, 0.62, 0.6),
    basic(0.09, 0.075, 0.06),
    wall,
    basic(0.3, 0.3, 0.28),
  ]);
  room.position.y = 1.2;
  s.add(room);
  const pane = basic(13, 14.2, 15, DoubleSide);
  for (let c = 0; c < 2; c++)
    for (let r = 0; r < 3; r++) {
      const p = new Mesh(new PlaneGeometry(0.86, 0.66), pane);
      p.position.set(-2.6, 0.75 + r * 0.74, 0.55 + c * 0.96);
      p.rotation.y = Math.PI / 2 - 0.1;
      s.add(p);
    }
  const strip = new Mesh(new PlaneGeometry(0.5, 1.5), basic(2.2, 2.0, 1.7, DoubleSide));
  strip.position.set(2.7, 1.3, -0.6);
  strip.rotation.y = -Math.PI / 2;
  s.add(strip);
  const gen = new PMREMGenerator(renderer);
  const map = gen.fromScene(s, 0.015, 0.05, 20).texture;
  gen.dispose();
  s.traverse((o) => {
    if (o instanceof Mesh) {
      (o.geometry as PlaneGeometry).dispose();
      for (const m of [o.material].flat() as MeshBasicMaterial[]) m.dispose();
    }
  });
  return map;
}
