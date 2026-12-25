// Photographs the site's own scenes: pictures for the inner pages and for browsers without WebGL.
// Needs the dev server: npm run dev, then node scripts/stills.mjs [clay|scenes|ware|menu]
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const only = process.argv[2];
const site = process.env.SITE ?? 'http://127.0.0.1:5103/';
const out = new URL('../public/stills/', import.meta.url).pathname;
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  channel: 'chromium',
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
});

/** Screenshot → WebP through the browser itself, so no image tools are needed. */
async function save(page, name, quality = 0.8, clip, folder = out) {
  const png = await page.screenshot({ type: 'png', clip });
  const url = await page.evaluate(
    async ([data, q]) => {
      const bitmap = await createImageBitmap(
        await (await fetch(`data:image/png;base64,${data}`)).blob(),
      );
      const c = new OffscreenCanvas(bitmap.width, bitmap.height);
      c.getContext('2d').drawImage(bitmap, 0, 0);
      const blob = await c.convertToBlob({ type: 'image/webp', quality: q });
      return new Promise((ok) => {
        const r = new FileReader();
        r.onload = () => ok(r.result);
        r.readAsDataURL(blob);
      });
    },
    [png.toString('base64'), quality],
  );
  const bytes = Buffer.from(url.split(',')[1], 'base64');
  writeFileSync(`${folder}${name}.webp`, bytes);
  console.log(name, Math.round(bytes.length / 1024), 'KB');
}

const put = (folder, name, url) => {
  const bytes = Buffer.from(url.split(',')[1], 'base64');
  writeFileSync(`${folder}${name}.webp`, bytes);
  console.log(name, Math.round(bytes.length / 1024), 'KB');
};

if (!only || only === 'menu') {
  const assets = new URL('../src/assets/', import.meta.url).pathname;
  const keep = (name, url) => put(assets, name, url);
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  page.on('console', (m) => m.type() === 'error' && console.log(m.text().slice(0, 600)));
  page.on('pageerror', (e) => console.log(e.message));
  await page.goto(`${site}stills.html#menu`);
  await page.waitForFunction(() => window.wall);
  await page.evaluate(() => window.wall());
  await save(page, 'glow', 0.72, undefined, assets);
  await page.setViewportSize({ width: 900, height: 900 });
  await page.reload();
  await page.waitForFunction(() => window.ware);
  const url = await page.evaluate(() =>
    window.ware(
      [
        ['jar', 'tenmoku'],
        ['vase', 'celadon'],
        ['bottle', 'shino'],
        ['tea', 'iron'],
        ['jug', 'ash'],
        ['bowl', 'celadon'],
      ],
      288,
    ),
  );
  keep('ware', url);
  await page.reload();
  await page.waitForFunction(() => window.shelf);
  keep('shelf', await page.evaluate(() => window.shelf()));
  await page.close();
}

if (!only || only === 'clay') {
  const mini = {};
  const kinds = process.env.ONLY?.split(' ') ?? [
    'lump',
    'jar',
    'cup',
    'tea',
    'bowl',
    'plate',
    'vase',
    'bottle',
    'jug',
  ];
  for (const way of ['land', 'tall'])
    for (const kind of kinds) {
      const page = await browser.newPage({ viewport: { width: 1800, height: 1700 } });
      page.on('console', (m) => m.type() === 'error' && console.log(m.text().slice(0, 600)));
      page.on('pageerror', (e) => console.log(e.message));
      await page.goto(`${site}stills.html#clay`);
      await page.waitForFunction(() => window.first);
      const got = await page.evaluate((a) => window.first(...a), [kind, way]);
      put(out, `first-${kind}-${way}`, got.sheet);
      if (kind === 'lump') mini[way] = got.mini;
      await page.close();
    }
  if (mini.land)
    writeFileSync(
      new URL('../src/pages/mini.ts', import.meta.url).pathname,
      `/** The first picture at a thirtieth of its size. Written by \`scripts/stills.mjs clay\`. */
export const MINI = {
  land: '${mini.land}',
  tall: '${mini.tall}',
} as const;
`,
    );
}

if (!only || only === 'ware') {
  const page = await browser.newPage({ viewport: { width: 800, height: 800 } });
  await page.goto(`${site}stills.html`);
  await page.waitForFunction(() => window.shoot);
  const luck = [
    [0.15, 0.2],
    [0.6, 0.75],
    [0.12, 0.1],
  ];
  const shoot = async (name, kind, glaze, seed, turn = 0.9) => {
    const [run, rust] = luck[seed];
    await page.evaluate((a) => window.shoot(...a), [kind, glaze, seed, run, rust, turn]);
    await save(page, name);
  };
  const dress = {
    cup: 'celadon',
    tea: 'shino',
    bowl: 'tenmoku',
    plate: 'ash',
    vase: 'celadon',
    bottle: 'iron',
    jar: 'shino',
    jug: 'tenmoku',
  };
  for (const [kind, glaze] of Object.entries(dress)) await shoot(`form-${kind}`, kind, glaze, 0);
  const items = [
    ['bowl', 'tenmoku', 1],
    ['jar', 'shino', 1],
    ['bottle', 'iron', 2],
    ['jug', 'celadon', 0],
    ['plate', 'ash', 1],
    ['tea', 'shino', 1],
    ['vase', 'celadon', 1],
    ['cup', 'tenmoku', 0],
  ];
  for (const [i, [kind, glaze, seed]] of items.entries())
    await shoot(`out-${i}`, kind, glaze, seed, 2.4 + i);
  const table = await browser.newPage({ viewport: { width: 1200, height: 900 } });
  await table.goto(`${site}stills.html#shard`);
  await table.waitForTimeout(2500);
  await save(table, 'shard');
  await table.close();
  await page.setViewportSize({ width: 640, height: 640 });
  for (const glaze of ['celadon', 'tenmoku', 'ash', 'shino', 'iron'])
    for (const seed of [0, 1, 2]) await shoot(`glaze-${glaze}-${seed}`, 'jar', glaze, seed);
  await page.close();
}

if (!only || only === 'scenes') {
  const shoot = async (options) => {
    const page = await browser.newPage({ locale: 'en-US', reducedMotion: 'reduce', ...options });
    await page.goto(site);
    await page.locator('canvas[data-kiln]').waitFor();
    await page.waitForTimeout(1500);
    return page;
  };
  const bare = (page) =>
    page.addStyleTag({
      content: '.copy,.tag,.top,.scale,.outcomes,.foot,.wall{visibility:hidden!important}',
    });
  const at = async (page, scene, hold) => {
    await page.evaluate(
      ([i, h]) => {
        const s = document.querySelectorAll('.scene')[i];
        const high = document.querySelector('.stage').offsetHeight;
        // Words stay a fifth of a screen longer than their scene; over the last one comes the footer.
        const last = !s.nextElementSibling?.matches('.scene, .aside');
        const top = s.offsetTop + (last ? 4 : (s.offsetHeight - high * 1.2) * h);
        scrollTo({ top, behavior: 'instant' });
      },
      [scene, hold],
    );
    await page.waitForTimeout(1500);
  };
  /** A frame from between two scenes: `f` of the way from one to the next. */
  const between = async (page, scene, f) => {
    await page.evaluate(
      ([i, k]) => {
        const high = document.querySelector('.stage').offsetHeight;
        const [a, b] = [...document.querySelectorAll('.scene')].slice(i, i + 2);
        const end = a.offsetTop + a.offsetHeight - high * 1.2;
        scrollTo({ top: end + (b.offsetTop - end) * k, behavior: 'instant' });
      },
      [scene, f],
    );
    await page.waitForTimeout(1500);
  };
  const page = await shoot({ viewport: { width: 1200, height: 630 } });
  // The picture a messenger shows: the name, the words and the pot. Buttons and dates grow old there.
  const plain = await page.addStyleTag({
    content:
      '.top > :not(.brand), .scale, .touch, .hero .act, .next, [data-next] { visibility: hidden !important }',
  });
  await page.screenshot({
    path: new URL('../public/cover.jpg', import.meta.url).pathname,
    type: 'jpeg',
    quality: 84,
  });
  await plain.evaluate((e) => e.remove());
  await page.setViewportSize({ width: 1440, height: 900 });
  const phone = await shoot({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  await bare(page);
  await bare(phone);
  const names = ['form', 'glaze', 'place', 'quartz', 'cone', 'cooling', 'open'];
  for (const [i, name] of names.entries()) {
    const hold = name === 'cone' ? 0.62 : 0.5;
    await at(page, i + 1, hold);
    await save(page, name, 0.76);
    await at(phone, i + 1, hold);
    await save(phone, `${name}-tall`, 0.72);
  }
  // Frames for the inner pages: the loaded kiln red-hot, the cones, the bricks of the door.
  await page.setViewportSize({ width: 1600, height: 1000 });
  await between(page, 4, 0.8);
  await save(page, 'kiln-hot');
  await page.setViewportSize({ width: 1200, height: 900 });
  await at(page, 5, 0.85);
  await save(page, 'cones', 0.8);
  await page.setViewportSize({ width: 1440, height: 900 });
  await at(page, 6, 0.5);
  await save(page, 'door', 0.6);
}
await browser.close();
