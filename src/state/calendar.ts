import { FORMS, GLAZES, type Glaze, type Kind } from './forms';

const DAY = 864e5;
const HOUR = 36e5;
/** The kiln fires every other Friday, counted from this one. Whole days since 1970, so no time zone can move them. */
const FIRST = Date.UTC(2027, 0, 8) / DAY;
const ZONE = 'Europe/Berlin';

const parts = new Intl.DateTimeFormat('en-GB', {
  timeZone: ZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
});

/** What the clock on the workshop wall says, written as if it were UTC. */
function wallClock(t: number): number {
  const v = Object.fromEntries(parts.formatToParts(t).map((p) => [p.type, Number(p.value)]));
  return Date.UTC(
    v['year'] ?? 1970,
    (v['month'] ?? 1) - 1,
    v['day'] ?? 1,
    v['hour'] ?? 0,
    v['minute'] ?? 0,
  );
}

function workshopTime(day: number, hour: number): number {
  const wanted = day * DAY + hour * HOUR;
  return wanted - (wallClock(wanted) - wanted);
}

export interface Firing {
  /** Whole days since 1970. */
  day: number;
  opens: number;
  /** 42 places; null is free. */
  load: (Guest | null)[];
}
export interface Guest {
  who: string;
  kind: Kind;
  glaze: Glaze;
  seed: number;
}

export const PLACES = 42;
export const shelfOf = (id: number) => Math.floor(id / 14) + 1;
export const numberOf = (id: number) => (id % 14) + 1;
export const columnOf = (id: number) => id % 7;
export const isBack = (id: number) => id % 14 > 6;
export const byBurner = (id: number) => columnOf(id) === 0 || columnOf(id) === 6;
export const onTop = (id: number) => id >= 28;

function dice(seed: number): () => number {
  let t = (seed * 1664525 + 1013904223) >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

const BOOKED = [31, 17, 8, 2];
/** The two places behind the spy hole: the best view, so the potters let them go last. */
const LAST = [38, 31];
const LETTERS = 'ABCDEFGHIJKLMNOPRSTVWYZ';

function loadOf(day: number, booked: number): (Guest | null)[] {
  const roll = dice(day);
  const ids = [...Array(PLACES).keys()];
  for (let k = PLACES - 1; k > 0; k--) {
    const j = Math.floor(roll() * (k + 1));
    [ids[k], ids[j]] = [ids[j] as number, ids[k] as number];
  }
  ids.sort((a, b) => LAST.indexOf(a) - LAST.indexOf(b));
  const load: (Guest | null)[] = Array.from({ length: PLACES }, () => null);
  const letter = () => LETTERS[Math.floor(roll() * LETTERS.length)] ?? 'A';
  for (const id of ids.slice(0, booked))
    load[id] = {
      who: letter() + letter(),
      kind: FORMS[Math.floor(roll() * FORMS.length)]?.id ?? 'cup',
      glaze: GLAZES[Math.floor(roll() * GLAZES.length)] ?? 'celadon',
      seed: Math.floor(roll() * 3),
    };
  return load;
}

export function firings(now: number): Firing[] {
  const today = Math.floor(wallClock(now) / DAY);
  let day = FIRST;
  while (day - today < 1) day += 14;
  return BOOKED.map((booked, i) => ({
    day: day + 14 * i,
    opens: workshopTime(day + 14 * i + 2, 18),
    load: loadOf(day + 14 * i, booked),
  }));
}

export const freeIn = (f: Firing) => f.load.filter((g) => g === null).length;

export function untilOpen(f: Firing, now: number): { days: number; hours: number } {
  const ms = Math.max(0, f.opens - now);
  return { days: Math.floor(ms / DAY), hours: Math.floor((ms % DAY) / HOUR) };
}

/** Two free places closest to `id`, measured in the kiln, not on the plan. */
export function nearest(f: Firing, id: number): number[] {
  const at = (i: number) => [columnOf(i) * 0.152, isBack(i) ? 0.28 : 0, shelfOf(i) * 0.4] as const;
  const a = at(id);
  const far = (i: number) => Math.hypot(...at(i).map((v, k) => v - (a[k] ?? 0)));
  return [...Array(PLACES).keys()]
    .filter((i) => i !== id && !f.load[i])
    .sort((x, y) => far(x) - far(y))
    .slice(0, 2);
}

/** Where a new piece is set down when the visitor has not chosen: the most visible free place,
 * the one behind the spy hole if it can be had. */
export function suggested(f: Firing): number {
  const order = [31, 30, 32, 17, 16, 18, 15, 3, 2, 4, 19, 1, 5, 14, 20];
  return order.find((i) => !f.load[i]) ?? f.load.findIndex((g) => !g);
}

export const dateOf = (f: Firing, plus = 0) => new Date((f.day + plus) * DAY + DAY / 2);
