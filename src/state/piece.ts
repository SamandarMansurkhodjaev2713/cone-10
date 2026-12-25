import { type Clay, clone, ROWS, tame, throwForm } from '../gl/clay';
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
  /** Its place is paid for: from now on the last shelf card speaks of this piece. */
  held: boolean;
}

/** What is pinned to the shelf under a piece somebody has paid for. */
export interface Card {
  who: string;
  kind: Kind;
  glaze: Glaze;
  /** The day of its firing, whole days since 1970: the order of the firings changes, the day does not. */
  day: number;
  place: number;
  paid: number;
}

const KEY = 'cone10.piece';
const CARDS = 'cone10.cards';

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
    held: false,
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
      fresh.clay = tame({ r, z, mass, groove, shake: 0, rest: fresh.clay.rest });
      fresh.touched = true;
    }
    if (o['firing'] === 1 || o['firing'] === 2 || o['firing'] === 3) fresh.firing = o['firing'];
    fresh.held = o['held'] === true;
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

const isCard = (c: Partial<Card> | null): c is Card =>
  !!c &&
  isKind(c.kind) &&
  isGlaze(c.glaze) &&
  typeof c.who === 'string' &&
  Number.isInteger(c.day) &&
  Number.isInteger(c.place) &&
  (c.place ?? -1) >= 0 &&
  (c.place ?? PLACES) < PLACES;
/** Cards of firings still to come. A pot that is out of the kiln has gone home, and so has its card. */
export const cards: Card[] = [];
const written = read(CARDS);
try {
  const all = (JSON.parse(written ?? '[]') as Partial<Card>[]).filter(isCard);
  const waits = (c: Card | undefined) => !!c && calendar.some((f) => f.day === c.day);
  if (!waits(all.at(-1))) piece.held = false;
  cards.push(...all.filter(waits));
} catch {
  piece.held = false;
}
/** The card of the piece on the wheel, if it has one. */
export const held = (): Card | null => (piece.held ? (cards.at(-1) ?? null) : null);
/** Every other piece of this visitor stands in the kiln among the guests; the one in hand is not a guest. */
function shelve(): void {
  for (const c of cards) {
    const f = calendar.find((x) => x.day === c.day);
    if (f)
      f.load[c.place] =
        c === held()
          ? null
          : { who: c.who, kind: c.kind, glaze: c.glaze, seed: luck(c.place).seed };
  }
}
shelve();
const own = held();
if (own) {
  piece.firing = calendar.findIndex((f) => f.day === own.day);
  piece.place = own.place;
}
if (piece.place !== null && firing().load[piece.place]) piece.place = null;
// Coming back with the browser's own button may bring a page from before the place was paid for.
addEventListener('pageshow', (e) => {
  if (e.persisted && read(CARDS) !== written) location.reload();
});

export type Change = 'shape' | 'glaze' | 'place' | 'load' | 'card';
const listeners = new Set<(what: Change) => void>();
export const onPiece = (f: (what: Change) => void): void => void listeners.add(f);

export function tell(what: Change): void {
  for (const f of listeners) f(what);
}
export function keep(): void {
  const c = piece.clay;
  // Until the kiln is lit everything may still change, and the card says so by itself.
  const card = held();
  if (card && piece.place !== null) {
    Object.assign(card, {
      kind: piece.kind,
      glaze: piece.glaze,
      day: firing().day,
      place: piece.place,
    });
    write(CARDS, JSON.stringify(cards));
  }
  write(
    KEY,
    JSON.stringify({
      kind: piece.kind,
      glaze: piece.glaze,
      firing: piece.firing,
      place: piece.place,
      touched: piece.touched,
      held: piece.held,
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
  // A place that is paid for can be moved, not dropped.
  if (id !== null || !piece.held) piece.place = id;
  keep();
  tell('place');
}
export function setFiring(i: number): void {
  piece.firing = i;
  piece.place = null;
  keep();
  tell('load');
}

/** The place is paid for: a card is written and the page remembers it from now on. */
export function hold(name: string): void {
  if (piece.place === null || piece.held) return;
  const [a = '', b = ''] = name.trim().split(/\s+/);
  const letters = b ? [[...a][0], [...b][0]] : [...a].slice(0, 2);
  cards.push({
    who: letters.join('').toUpperCase(),
    kind: piece.kind,
    glaze: piece.glaze,
    day: firing().day,
    place: piece.place,
    paid: deposit(),
  });
  piece.held = true;
  keep();
  tell('card');
}
/** A fresh lump for the wheel; the piece that has a card goes on standing in the kiln. */
export function another(): void {
  piece.held = false;
  shelve();
  piece.place = null;
  setKind(piece.kind);
  tell('card');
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
