import { expect, test } from '@playwright/test';
import { LIMIT, pull, ROWS, settle, sizes, throwForm, wallAt } from '../src/gl/clay';
import { firings, freeIn, nearest, suggested, untilOpen } from '../src/state/calendar';
import { FORMS, formOf } from '../src/state/forms';

test.describe('clay', () => {
  test('pulling up makes it taller and thinner, and no clay appears or disappears', () => {
    const c = throwForm(formOf('cup'));
    const mass = c.mass.reduce((a, b) => a + b, 0);
    const before = { h: sizes(c).height, wall: wallAt(c, 50) };
    for (let i = 0; i < 60; i++) pull(c, 50, 0, 0.01, 1 / 60);
    expect(sizes(c).height).toBeGreaterThan(before.h * 1.1);
    expect(wallAt(c, 50)).toBeLessThan(before.wall);
    expect(c.mass.reduce((a, b) => a + b, 0)).toBeCloseTo(mass, 12);
  });

  test('at its end the wall trembles and goes no further', () => {
    const c = throwForm(formOf('cup'));
    for (let i = 0; i < 400; i++) pull(c, 60, 0.03, 0.03, 1 / 60);
    const { height, belly } = sizes(c);
    expect(c.shake).toBeGreaterThan(0.2);
    for (let i = 0; i < 400; i++) pull(c, 60, 0.03, 0.03, 1 / 60);
    expect(sizes(c).height).toBeCloseTo(height, 3);
    expect(sizes(c).belly).toBeCloseTo(belly, 3);
    expect(height).toBeLessThanOrEqual(LIMIT.hMax + 1e-6);
    for (let i = 0; i < 120; i++) settle(c, 1 / 60);
    expect(c.shake).toBe(0);
  });

  test('whatever a stranger does, a pot comes out: a good foot, a round wall, no flying saucer', () => {
    // One long pull each way at every height, and then the same hands all over the place.
    const ways = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
      [-1, -1],
    ] as const;
    // Every measure is taken at every row, and only the ones that are out of bounds are kept.
    const wrong: string[] = [];
    for (const f of FORMS) {
      const good = throwForm(f);
      const thrown = sizes(good);
      const stands = ((good.r[0] ?? 0) * 2) / thrown.belly;
      const check = (c: ReturnType<typeof throwForm>, how: string) => {
        const { height, belly } = sizes(c);
        const bent = (n: number) => Math.log((c.r[n] ?? 1) / (c.rest.r[n] ?? 1));
        if (height < thrown.height * 0.74) wrong.push(`${how}: pressed flat`);
        if (belly > thrown.belly * 1.45) wrong.push(`${how}: too wide`);
        // Never flatter than the potter's own form by much, and never as flat as a saucer.
        if (belly / height > (thrown.belly / thrown.height) * 1.6) wrong.push(`${how}: a saucer`);
        if (((c.r[0] ?? 0) * 2) / belly < stands * 0.66) wrong.push(`${how}: no foot`);
        for (let i = 2; i < ROWS - 2; i++) {
          if (!((c.z[i] ?? 0) > (c.z[i - 1] ?? 0))) wrong.push(`${how}: folded at ${i}`);
          if (!(Math.abs(bent(i - 1) - 2 * bent(i) + bent(i + 1)) < 0.009))
            wrong.push(`${how}: a kink at ${i}`);
        }
      };
      for (const row of [6, 20, 40, 60, 80, 95])
        for (const [x, y] of ways) {
          const c = throwForm(f);
          for (let i = 0; i < 300; i++) pull(c, row, x * 0.08, y * 0.08, 1 / 60);
          check(c, `${f.id} at ${row} by ${x} ${y}`);
        }
      const c = throwForm(f);
      for (let i = 0; i < 900; i++) {
        const n = Math.floor(i / 30);
        pull(c, 5 + ((n * 37) % 90), Math.sin(n * 2.4) * 0.08, Math.cos(n * 1.7) * 0.05, 1 / 30);
        if (i % 30 === 29) check(c, `${f.id} by many hands, ${n}`);
      }
    }
    expect(wrong).toEqual([]);
  });
});

test.describe('calendar', () => {
  test('one moment gives one load, and the kiln opens at 18:00 in Berlin', () => {
    const now = Date.UTC(2026, 11, 23, 12);
    const [first] = firings(now);
    if (!first) throw new Error('no firing');
    expect(new Date(first.opens).toISOString()).toBe('2027-01-10T17:00:00.000Z');
    expect(freeIn(first)).toBe(11);
    expect(untilOpen(first, now)).toEqual({ days: 18, hours: 5 });
    expect(JSON.stringify(firings(now + 3600e3)[0]?.load)).toBe(JSON.stringify(first.load));
  });
  test('summer time is counted', () => {
    const f = firings(Date.UTC(2027, 5, 1))[0];
    expect(new Date(f?.opens ?? 0).getUTCHours()).toBe(16);
  });
  test('suggested and nearest places are free', () => {
    const f = firings(Date.UTC(2026, 11, 23))[0];
    if (!f) throw new Error('no firing');
    expect(f.load[suggested(f)]).toBeNull();
    for (const id of nearest(f, 10)) expect(f.load[id]).toBeNull();
  });
});
