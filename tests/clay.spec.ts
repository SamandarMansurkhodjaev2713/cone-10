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

  test('a wall pulled too thin starts to shake and gives way less', () => {
    const c = throwForm(formOf('cup'));
    for (let i = 0; i < 400; i++) {
      pull(c, 60, 0.02, 0.02, 1 / 60);
      settle(c, 1 / 60, 1);
    }
    expect(c.shake).toBeGreaterThan(0.2);
    expect(sizes(c).height).toBeLessThanOrEqual(LIMIT.hMax + 1e-6);
    for (const r of c.r) expect(r).toBeLessThanOrEqual(LIMIT.rMax + 1e-6);
  });

  test('any amount of rough handling leaves a section that can be drawn', () => {
    for (const f of FORMS) {
      const c = throwForm(f);
      for (let i = 0; i < 500; i++)
        pull(c, 5 + ((i * 37) % (ROWS - 6)), Math.sin(i) * 0.05, Math.cos(i * 1.7) * 0.05, 1 / 30);
      for (let i = 1; i < ROWS; i++) {
        expect(Number.isFinite(c.r[i])).toBe(true);
        expect(c.z[i] ?? 0).toBeGreaterThan(c.z[i - 1] ?? 0);
        expect(c.r[i] ?? 0).toBeGreaterThanOrEqual(LIMIT.rMin - 1e-6);
      }
    }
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
