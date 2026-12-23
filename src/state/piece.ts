import { type Clay, clone, ROWS, throwForm } from '../gl/clay';
import { byBurner, type Firing, firings, onTop, PLACES } from './calendar';
import { formOf, type Glaze, isGlaze, isKind, type Kind } from './forms';

/** The visitor's piece: one object that every page and every scene reads. */
export interface Piece {
  kind: Kind;
  glaze: Glaze;
  firing: number;
  place: number | null;
  clay: Clay;
  /** True once a hand has been on it. */
  touched: boolean;
}

const KEY = 'cone10.piece';

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null; // Storage can be forbidden; the piece then lives as long as the page.
  }
}
function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Same as above: nothing to do, nothing is lost on this page.
  }
}

const pack = (a: Float32Array, k: number) => Array.from(a, (x) => Math.round(x * k));
const unpack = (a: unknown, k: number): Float32Array | null =>
  Array.isArray(a) && a.length === ROWS && a.every((x) => Number.isFinite(x))
    ? Float32Array.from(a as number[], (x) => x / k)
    : null;

function restore(): Piece {
  const fresh: Piece = {
    kind: 'jar',
    glaze: 'tenmoku',
    firing: 0,
    place: null,
    clay: throwForm(formOf('jar')),
    touched: false,
  };
  const raw = read(KEY);
  if (!raw) return fresh;
  try {
    const o = JSON.parse(raw) as Record<string, unknown>;
    if (isKind(o['kind'])) fresh.kind = o['kind'];
    if (isGlaze(o['glaze'])) fresh.glaze = o['glaze'];
    fresh.clay = throwForm(formOf(fresh.kind));
    const [r, z, mass, groove] = [
      unpack(o['r'], 1e6),
      unpack(o['z'], 1e6),
      unpack(o['m'], 1e11),
      unpack(o['g'], 1e7),
    ];
    if (o['touched'] === true && r && z && mass && groove) {
      fresh.clay = { r, z, mass, groove, shake: 0 };
      fresh.touched = true;
    }
    if (o['firing'] === 1 || o['firing'] === 2 || o['firing'] === 3) fresh.firing = o['firing'];
    if (typeof o['place'] === 'number' && o['place'] >= 0 && o['place'] < PLACES)
      fresh.place = Math.floor(o['place']);
  } catch {
    return fresh;
  }
  return fresh;
}

export const piece: Piece = restore();
export const calendar: Firing[] = firings(Date.now());
export const firing = (): Firing => calendar[piece.firing] ?? (calendar[0] as Firing);
if (piece.place !== null && firing().load[piece.place]) piece.place = null;

export type Change = 'shape' | 'glaze' | 'place' | 'load';
const listeners = new Set<(what: Change) => void>();
export const onPiece = (f: (what: Change) => void): void => void listeners.add(f);

export function tell(what: Change): void {
  for (const f of listeners) f(what);
}
export function keep(): void {
  const c = piece.clay;
  write(
    KEY,
    JSON.stringify({
      kind: piece.kind,
      glaze: piece.glaze,
      firing: piece.firing,
      place: piece.place,
      touched: piece.touched,
      ...(piece.touched && {
        r: pack(c.r, 1e6),
        z: pack(c.z, 1e6),
        m: pack(c.mass, 1e11),
        g: pack(c.groove, 1e7),
      }),
    }),
  );
}

export function setKind(kind: Kind): void {
  piece.kind = kind;
  piece.clay = clone(throwForm(formOf(kind)));
  piece.touched = false;
  keep();
  tell('shape');
}
export function setGlaze(glaze: Glaze): void {
  piece.glaze = glaze;
  keep();
  tell('glaze');
}
export function setPlace(id: number | null): void {
  piece.place = id;
  keep();
  tell('place');
}
export function setFiring(i: number): void {
  piece.firing = i;
  piece.place = null;
  keep();
  tell('load');
}

export const price = () => formOf(piece.kind).price;
export const deposit = () => Math.round(price() * 0.3);

/** Which of the three outcomes this place leans to. */
export function luck(place: number | null): { seed: number; run: number; rust: number } {
  if (place === null) return { seed: 0, run: 0.25, rust: 0.3 };
  return {
    seed: byBurner(place) ? 1 : onTop(place) ? 0 : ((place * 7) % 2) * 2,
    run: onTop(place) ? 0.95 : 0.25,
    rust: byBurner(place) ? 0.75 : 0.28,
  };
}
export const why = (id: number): 'both' | 'burner' | 'top' | 'calm' =>
  byBurner(id) && onTop(id) ? 'both' : byBurner(id) ? 'burner' : onTop(id) ? 'top' : 'calm';
