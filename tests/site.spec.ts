import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

const PAGES = ['', 'forms/', 'glazes/', 'kiln/', 'unloaded/', 'order/', '404.html'];
const SIZES = [
  [1920, 1080],
  [1440, 900],
  [1280, 720],
  [1200, 550],
  [768, 1024],
  [390, 844],
  [360, 740],
  [320, 640],
] as const;

test.use({ locale: 'en-US' });

const errors = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page, browserName }) => {
  const list: string[] = [];
  errors.set(page, list);
  page.on('console', (m) => m.type() === 'error' && list.push(m.text()));
  page.on('pageerror', (e) => list.push(e.message));
  // WebKit without a graphics chip draws with the processor and does not say so.
  if (browserName === 'webkit' && process.platform !== 'darwin')
    await page.addInitScript(() => {
      HTMLCanvasElement.prototype.getContext = () => null;
    });
});
test.afterEach(({ page }) => {
  expect(errors.get(page)).toEqual([]);
});

/** Waits for the scene. A machine without a graphics chip shows the stills, as it does to its visitors. */
const lit = async (page: Page) => {
  const real = await page.evaluate(() => document.documentElement.classList.contains('gl'));
  if (real) await page.locator('.lit .world').waitFor();
  return real;
};

/** The front between two pages has gone over: closing the page under it would count as an error. */
const arrived = async (page: Page) => {
  await expect(page.locator('h1')).toBeVisible();
  const burning = () =>
    page.evaluate(() =>
      document.getAnimations().some((a) => (a as CSSAnimation).animationName === 'climb'),
    );
  await expect.poll(burning).toBe(false);
};

/** Scrolls so that a scene is held on screen, and waits for its words. */
const hold = async (page: Page, id: string) => {
  await page.evaluate((id) => {
    const s = document.getElementById(id);
    const high = document.querySelector<HTMLElement>('.stage')?.offsetHeight ?? innerHeight;
    // The footer comes up over the last scene, so that one is held at its beginning.
    const deep = id === 'open' ? 0.02 : 0.5;
    if (s) scrollTo({ top: s.offsetTop + (s.offsetHeight - high) * deep, behavior: 'instant' });
  }, id);
  await expect(page.locator(`#${id}`)).not.toHaveClass(/away/);
  // Words arrive under a wipe, and what is not wiped in yet cannot be pressed.
  await page
    .locator(`#${id} .copy`)
    .evaluate((e) => Promise.allSettled(e.getAnimations().map((a) => a.finished)));
};

test('from the clay to a reserved place, by mouse', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('h1')).toBeVisible();
  await hold(page, 'form');
  await page.locator('input[name="kind"][value="bowl"]').check();
  await expect(page.locator('[data-price]')).toHaveText('€85');
  await hold(page, 'glaze');
  await page.locator('input[name="glaze"][value="shino"]').check();
  await expect(page.locator('.outcomes img').first()).toHaveAttribute('src', /glaze-shino-0/);
  await hold(page, 'place');
  await page.locator('[data-plan] button:not([data-taken])').first().click();
  await expect(page.locator('[data-says]')).toContainText('yours');
  await hold(page, 'open');
  await page.locator('#open .glazed').click();
  await expect(page).toHaveURL(/order\/$/);
  await expect(page.locator('#o-kind')).toHaveValue('bowl');
  await expect(page.locator('#o-glaze')).toHaveValue('shino');
  await expect(page.locator('#o-place')).not.toHaveValue('');
  await page.locator('#o-name').fill('Ada');
  await page.locator('#o-email').fill('ada@example.com');
  await page.locator('form.order button[type="submit"]').click();
  await expect(page.locator('.done h2')).toContainText('Your bowl is on shelf');
});

test('a paid place is remembered: first screen, last screen, both languages', async ({ page }) => {
  await page.goto('order/');
  await page.locator('#o-place').selectOption({ index: 1 });
  await page.locator('#o-name').fill('Ada Bell');
  await page.locator('#o-email').fill('ada@example.com');
  await page.locator('form.order button[type="submit"]').click();
  await expect(page.locator('.done .card')).toContainText('AB');
  await page.goto('./?lang=en');
  for (const words of ['Shelf', 'Полка']) {
    await expect(page.locator('.hero .card')).toContainText(words);
    await expect(page.locator('.hero .act')).toBeHidden();
    await expect(page.locator('#open [data-cta]')).not.toHaveText(/Reserve|Занять/);
    await expect(page.locator('.menu .to-order span')).not.toHaveText(/Reserve|Занять/);
    await page.reload();
    await expect(page.locator('.hero .card')).toContainText(words);
    if (words === 'Shelf') await page.goto('ru/');
  }
  // The card follows the piece until the kiln is lit.
  await page.goto('./?lang=en#glaze');
  await page.locator('input[name="glaze"][value="iron"]').check({ force: true });
  await expect(page.locator('.hero .card-pot')).toHaveClass(/sw-iron/);
  await page.goto('order/');
  await expect(page.locator('form.order')).toBeHidden();
  await page.locator('[data-change]').click();
  await expect(page.locator('#o-email')).toBeHidden();
  await page.locator('form.order button[type="submit"]').click();
  await expect(page.locator('.done h2')).toBeVisible();
  // Another piece is a new order; the first one stays in the kiln.
  await page.locator('[data-another]').click();
  await expect(page).toHaveURL(/#form$/);
  await expect(page.locator('[data-plan] [aria-label*="taken by AB"]')).toHaveCount(1);
  await expect(page.locator('.hero [data-cta]')).toHaveText(/Reserve/);
});

test('a wrong address inside /ru/ is lost in Russian', async ({ page, request }) => {
  const body = await (await request.get('404.html')).text();
  await page.route('**/ru/nope/deep', (r) => r.fulfill({ contentType: 'text/html', body }));
  await page.goto('ru/nope/deep');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  await expect(page.locator('h1')).toContainText('не пережила');
  await expect(page.locator('h1')).toHaveCount(1);
  await expect
    .poll(() => page.locator('.shard img').evaluate((e) => (e as HTMLImageElement).naturalWidth))
    .toBeGreaterThan(0);
  await page.locator('main .glazed').click();
  await expect(page).toHaveURL(/\/ru\/$/);
  await arrived(page);
});

test('the same way with the keyboard alone', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'WebKit leaves links out of the tab order by default');
  await page.goto('./#place');
  await page.locator('[data-plan] button[tabindex="0"]').focus();
  for (let i = 0; i < 42; i++) {
    const free = await page.evaluate(() => !document.activeElement?.hasAttribute('data-taken'));
    if (free) break;
    await page.keyboard.press(i % 7 === 6 ? 'ArrowUp' : i % 14 < 7 ? 'ArrowRight' : 'ArrowLeft');
  }
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-plan] [aria-pressed="true"]')).toHaveCount(1);
  await page.goto('order/');
  await page.locator('#o-name').focus();
  await page.keyboard.type('Ada');
  await page.keyboard.press('Tab');
  await page.keyboard.type('ada@example.com');
  await page.keyboard.press('Enter');
  await expect(page.locator('.done')).toBeFocused();
});

test('the form says what is missing, and what happens when a place is taken', async ({ page }) => {
  await page.goto('order/');
  await page.locator('form.order button[type="submit"]').click();
  await expect(page.locator('#o-place-e')).toHaveText('Choose a place in the kiln first.');
  await expect(page.locator('#o-email-e')).not.toBeEmpty();
  await expect(page.locator('#o-place')).toBeFocused();
  await page.locator('#o-place').selectOption({ index: 1 });
  await page.locator('#o-name').fill('Ada');
  await page.locator('#o-email').fill('ada@example.com');
  await page.locator('summary').click();
  await page.locator('#d-race').check();
  await page.locator('form.order button[type="submit"]').click();
  await expect(page.locator('.near button')).toHaveCount(2);
  await page.locator('.near button').first().click();
  await page.locator('#d-full').check();
  await page.locator('form.order button[type="submit"]').click();
  await expect(page.locator('.full')).toContainText('This load is full');
  await page.locator('.full button').click();
  await expect(page.locator('#o-firing')).toHaveValue('1');
});

test('menu: opens, holds the focus, closes with Escape', async ({ page }) => {
  await page.goto('./');
  await page.locator('.spy').click();
  await expect(page.locator('#menu nav a').first()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('.spy')).toBeFocused();
  await expect(page.locator('#menu')).toBeHidden();
});

test('menu: can be turned back halfway, from where it is', async ({ page }) => {
  await page.goto('./');
  const [before, after] = await page.evaluate(async () => {
    const wide = () => document.querySelector('.eye')?.getBoundingClientRect().width ?? 0;
    const press = (s: string) => document.querySelector<HTMLElement>(s)?.click();
    // Shut again before the first step: there is nothing to walk back from.
    press('.spy');
    press('.plug');
    if (wide()) return [0, wide()];
    press('.spy');
    const from = wide();
    // A slow machine takes its time to begin.
    for (let i = 0; i < 300 && wide() < from * 1.4; i++) await new Promise(requestAnimationFrame);
    const was = wide();
    press('.plug');
    return [was, wide()];
  });
  // Neither end of the way: it turns round where it was.
  expect(before).toBeGreaterThan(0);
  expect(Math.abs((after ?? 0) - (before ?? 0))).toBeLessThan((before ?? 0) * 0.45);
  await expect(page.locator('#menu')).toBeHidden();
  await expect(page.locator('.spy')).toHaveAttribute('aria-expanded', 'false');
});

test('menu: opening and closing keep the place and the width of the page', async ({ page }) => {
  await page.goto('./');
  await hold(page, 'glaze');
  const at = () => page.evaluate(() => [scrollY, document.body.clientWidth]);
  const before = await at();
  await page.locator('.spy').click();
  await expect(page.locator('#menu nav a').first()).toBeFocused();
  expect(await at()).toEqual(before);
  await page.locator('.plug').click();
  await expect(page.locator('#menu')).toBeHidden();
  expect(await at()).toEqual(before);
});

test('a link to a far scene opens it; nobody is flown through the ones between', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'the scale is a desktop part');
  await page.goto('./');
  test.skip(!(await lit(page)), 'needs a graphics chip');
  const visited = page.evaluate(
    () =>
      new Promise<number>((done) => {
        const seen = new Set([scrollY]);
        addEventListener('scroll', () => seen.add(scrollY));
        setTimeout(() => done(seen.size), 1500);
      }),
  );
  await page.locator('.scale a[href="#cone"]').click();
  // Where it was, and where it is.
  expect(await visited).toBeLessThanOrEqual(2);
  await expect(page.locator('#cone h2')).toBeInViewport();
  await expect(page.locator('#cone')).not.toHaveClass(/away/);
  // A reload keeps the place on the page, not the one in the address.
  await hold(page, 'glaze');
  const y = await page.evaluate(() => scrollY);
  await page.reload();
  await lit(page);
  expect(Math.abs((await page.evaluate(() => scrollY)) - y)).toBeLessThan(40);
});

test('sound: one button in the header, silent until pressed, remembered', async ({ page }) => {
  await page.goto('kiln/');
  const ear = page.locator('.hear');
  await expect(ear).toBeVisible();
  await expect(ear).toHaveAttribute('aria-pressed', 'false');
  await ear.click();
  await expect(ear).toHaveAttribute('aria-pressed', 'true');
  await page.goto('forms/');
  await expect(page.locator('.hear')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('.hear').click();
  await expect(page.locator('.hear')).toHaveAttribute('aria-pressed', 'false');
});

test('language: links win, the choice is kept, nothing reloads', async ({ page }) => {
  await page.goto('kiln/');
  await page.evaluate(() => ((window as unknown as { same: number }).same = 1));
  await page.locator('.spy').click();
  await page.locator('.menu-foot a').click();
  await expect(page).toHaveURL(/ru\/kiln\/$/);
  await expect(page.locator('h1')).toHaveText('Печь');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  expect(await page.evaluate(() => (window as unknown as { same?: number }).same)).toBe(1);
  await page.goBack();
  await expect(page.locator('h1')).toHaveText('The kiln');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

for (const path of ['', 'forms/', 'glazes/', 'kiln/', 'unloaded/', 'order/'])
  test(`language: /${path || 'home'} after the switch reads like the page itself`, async ({
    page,
  }) => {
    const words = () =>
      page.evaluate(() => {
        // The sizes are read off the clay itself, and it is still growing when the page opens.
        const skip = '.now, .said, .wall, .size output, [data-until], script, style';
        const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        const out: string[] = [document.title];
        for (let n = walk.nextNode(); n; n = walk.nextNode()) {
          const text = (n.nodeValue ?? '').trim();
          if (text && !n.parentElement?.closest(skip)) out.push(text);
        }
        for (const e of document.querySelectorAll('[aria-label], img[alt]'))
          out.push(e.getAttribute('aria-label') ?? e.getAttribute('alt') ?? '');
        for (const e of document.querySelectorAll('a')) out.push(e.href.replace('?lang=en', ''));
        return out;
      });
    await page.goto(`ru/${path}`);
    await page.waitForLoadState('networkidle');
    const served = await words();
    await page.goto(`./${path}?lang=en`);
    await page.waitForLoadState('networkidle');
    await page.locator('[data-lang]').first().dispatchEvent('click');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
    await expect(page.locator('.wiping')).toHaveCount(0);
    expect(await words()).toEqual(served);
  });

test('language: a half-filled order survives the switch, focus stays on it', async ({ page }) => {
  await page.goto('order/?lang=en');
  await page.locator('#o-name').fill('Vera');
  await page.locator('form.order button[type="submit"]').click();
  await expect(page.locator('#o-place-e')).toHaveText('Choose a place in the kiln first.');
  const link = page.locator('[data-lang]').first();
  await link.focus();
  await link.dispatchEvent('click');
  await expect(page).toHaveURL(/\/ru\/order\/$/);
  await expect(page.locator('#o-name')).toHaveValue('Vera');
  await expect(page.locator('#o-place-e')).toHaveText('Сначала выберите место в печи.');
  await expect(page.locator('.said')).toHaveText('Страница теперь на русском');
  if (await link.isVisible()) await expect(link).toBeFocused();
});

test.describe('a Russian browser', () => {
  test.use({ locale: 'ru-RU' });
  test('is taken to /ru/ on its first visit only', async ({ page }) => {
    await page.goto('./');
    await expect(page).toHaveURL(/\/ru\/$/);
    // WebKit reports a module cut off by the next visit as an error of the page.
    await page.waitForLoadState('networkidle');
    await page.goto('./?lang=en');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await page.waitForLoadState('networkidle');
    await page.goto('./');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  });
});

for (const lang of ['', 'ru/'])
  test(`Back from the order returns to the same place: /${lang}`, async ({ page }) => {
    const y = () => page.evaluate(() => Math.round(scrollY));
    const ways: [string, 'top' | 'middle' | 'end'][] = [
      ['#clay .glazed', 'top'],
      ['.menu .to-order', 'top'],
      ['.menu .to-forms', 'middle'],
      ['#open .glazed', 'end'],
      ['#open .more a', 'end'],
    ];
    if ((page.viewportSize()?.width ?? 0) > 720) ways.push(['.top .go', 'top']);
    for (const [link, from] of ways) {
      await page.goto(lang || './?lang=en');
      await page.evaluate((from) => {
        const far = document.documentElement.scrollHeight - innerHeight;
        scrollTo({ top: { top: 0, middle: far * 0.55, end: far }[from], behavior: 'instant' });
      }, from);
      // The page goes on growing for a moment: its fonts come in.
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(300);
      const before = await y();
      if (link.startsWith('.menu')) await page.locator('[data-menu]').click();
      await page.locator(link).click();
      await expect(page).toHaveURL(/(order|unloaded|forms)\/$/);
      await arrived(page);
      await page.goBack();
      await expect(page.locator('#clay h1')).toBeAttached();
      await arrived(page);
      expect(Math.abs((await y()) - before), `${link} from the ${from}`).toBeLessThan(60);
    }
  });

for (const lang of ['', 'ru/'])
  test(`Back forgets an old address and a long scroll: /${lang}`, async ({ page }) => {
    const y = () => page.evaluate(() => Math.round(scrollY));
    await page.goto(lang || './?lang=en');
    await page.waitForLoadState('load');
    for (const [share, link] of [
      [0, '#clay .glazed'],
      [0.5, '.menu .to-forms'],
      [1, '#open .more a'],
    ] as const) {
      // A place from the scale stays in the address until the reader moves on.
      await page.evaluate(() =>
        document.querySelector<HTMLElement>('.scale a[href="#open"]')?.click(),
      );
      await expect(page).toHaveURL(/#open$/);
      await expect.poll(y).toBeGreaterThan(2000);
      // Two hundred steps of scrolling without a rest, and gone straight away.
      const before = await page.evaluate(async (share) => {
        const far = document.documentElement.scrollHeight - innerHeight;
        for (let i = 1; i <= 200; i++) {
          scrollTo({ top: far * (0.3 + 0.7 * (i / 200) * share), behavior: 'instant' });
          await new Promise(requestAnimationFrame);
        }
        scrollTo({ top: far * share, behavior: 'instant' });
        return Math.round(scrollY);
      }, share);
      await page.evaluate((link) => document.querySelector<HTMLElement>(link)?.click(), link);
      await expect(page).toHaveURL(/(order|unloaded|forms)\/$/);
      await arrived(page);
      await page.goBack();
      await expect(page.locator('#clay h1')).toBeAttached();
      await arrived(page);
      await page.waitForTimeout(400);
      expect(Math.abs((await y()) - before), `${link} from ${share}`).toBeLessThan(40);
    }
  });

test('after a change of language in place every file is still found', async ({ page }) => {
  const lost: string[] = [];
  page.on('response', (r) => r.status() >= 400 && lost.push(r.url()));
  await page.goto('./?lang=en');
  const icon = await page.locator('link[rel="icon"]').evaluate((l) => (l as HTMLLinkElement).href);
  // The second press comes while the sponge is still on its way, and is not lost.
  for (const to of ['ru', 'en']) {
    await page.waitForTimeout(450);
    await page.evaluate(() => document.querySelector<HTMLElement>('[data-lang]')?.click());
    await expect(page.locator('html')).toHaveAttribute('lang', to);
    const [now, stills] = await page.evaluate(() => [
      document.querySelector<HTMLLinkElement>('link[rel="icon"]')?.href,
      [...document.querySelectorAll('source')].map((s) => new URL(s.srcset, location.href).href),
    ]);
    expect(now).toBe(icon);
    for (const url of stills as string[])
      expect(url).toContain(icon.replace('icon.svg', 'stills/'));
  }
  await hold(page, 'glaze');
  await page.locator('input[name="glaze"][value="ash"]').check({ force: true });
  await hold(page, 'open');
  expect(lost).toEqual([]);
});

test('no address leads out of the site while the language changes', async ({ page, baseURL }) => {
  // The site lives in a folder, as it does on GitHub: a wrong step up is then a step outside.
  const [site, folder] = [new URL(baseURL ?? ''), '/somebody/cone-10/'];
  const outside: string[] = [];
  page.on('request', (r) => {
    const { protocol, pathname } = new URL(r.url());
    if (/^http/.test(protocol) && !pathname.startsWith(folder)) outside.push(pathname);
  });
  page.on('response', (r) => void (r.status() >= 400 && outside.push(`${r.status()} ${r.url()}`)));
  await page.route(`**${folder}**`, async (route) => {
    const url = new URL(route.request().url());
    url.pathname = site.pathname + url.pathname.slice(folder.length);
    await route.fulfill({ response: await route.fetch({ url: url.href }) });
  });
  const addresses = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('body [href], body [src], body [srcset]')].map((e) => {
        const to =
          e.getAttribute('srcset') ?? e.getAttribute('src') ?? e.getAttribute('href') ?? '';
        return new URL(to, document.baseURI).pathname;
      }),
    );
  for (const file of ['', 'order/', 'unloaded/']) {
    await page.goto(`${site.origin}${folder}${file}?lang=en`);
    const html = page.locator('html');
    await expect(page.locator('.said')).toBeAttached();
    await page.waitForTimeout(600);
    const english = await addresses();
    // Everything is looked at on every frame, the ones between two languages too.
    await page.evaluate((root) => {
      const strays = new Set<string>();
      Object.assign(window, { strays });
      const look = (): void => {
        for (const a of document.querySelectorAll('a'))
          if (a.protocol !== 'mailto:' && !a.pathname.startsWith(root)) strays.add(a.href);
        requestAnimationFrame(look);
      };
      look();
    }, folder);
    for (const lang of ['ru', 'en', 'ru', 'en']) {
      await page.locator('.lang').dblclick();
      await expect(html).toHaveAttribute('lang', lang);
      await expect(page.locator('.wiping')).toHaveCount(0);
    }
    // Back changes the address first and the words after it: the links must not follow the address alone.
    await page.goBack();
    await expect(html).toHaveAttribute('lang', 'ru');
    await expect(page.locator('.wiping')).toHaveCount(0);
    await page.goForward();
    await expect(html).toHaveAttribute('lang', 'en');
    await expect(page.locator('.wiping')).toHaveCount(0);
    expect(new URL(page.url()).pathname).toBe(folder + file);
    expect(await addresses()).toEqual(english);
    // Back while the sponge is still on the wall: one after the other, and the last wish holds.
    await page.locator('.lang').click();
    await expect(html).toHaveAttribute('lang', 'ru');
    await page.evaluate(() => history.back());
    await expect(html).toHaveAttribute('lang', 'en');
    await expect(page.locator('.wiping')).toHaveCount(0);
    expect(await addresses()).toEqual(english);
    expect(
      await page.evaluate(() => [...(window as unknown as { strays: string[] }).strays]),
    ).toEqual([]);
  }
  expect(outside).toEqual([]);
});

test('the plan of the kiln stands still under the finger, and taken means taken', async ({
  page,
  isMobile,
}) => {
  await page.goto('./?lang=en');
  await hold(page, 'place');
  const plan = page.locator('[data-plan]');
  const free = plan.locator('button:not([data-taken])');
  const at = async () => Math.round((await plan.boundingBox())?.y ?? 0);
  const before = await at();
  for (let i = 0; i < (await free.count()); i++) {
    const b = free.nth(i);
    if (isMobile) await b.tap();
    else await b.click();
    await expect(b).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-says]')).toContainText('yours');
    expect(await at()).toBe(before);
  }
  const taken = plan.locator('button[data-taken]').first();
  await taken.click({ force: true });
  await expect(taken).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('[data-says]')).toContainText('taken');
  await expect(plan.locator('[aria-pressed="true"]')).toHaveCount(1);
  expect(await at()).toBe(before);
});

test('every press is seen at once, however slow the line is', async ({ page }) => {
  await page.goto('./?lang=en');
  await expect(page.locator('.said')).toBeAttached();
  await page.route(/\/(ru|order)\/$/, async (r) => {
    await new Promise((ok) => setTimeout(ok, 900));
    await r.continue();
  });
  // Asked in the same breath as the press: whatever is there by then is in the next frame.
  const seen = (press: string, sign: string) =>
    page.evaluate(
      ([press, sign]) => {
        document.querySelector<HTMLElement>(press as string)?.click();
        return document.querySelector(sign as string) !== null;
      },
      [press, sign],
    );
  expect(await seen('.lang', '.wiping')).toBe(true);
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  await expect(page.locator('.wiping')).toHaveCount(0);
  expect(await seen('.listen', '.ringing .hear[aria-pressed="true"]')).toBe(true);
  expect(await seen('.hero .glazed', '.going .glazed[data-going]')).toBe(true);
  await page.waitForURL(/order/);
  await arrived(page);
});

test('what a hand has done to the clay can be taken back beside it', async ({ page, isMobile }) => {
  test.skip(isMobile, 'pulled with a mouse');
  await page.goto('./?lang=en');
  test.skip(!(await lit(page)), 'needs a graphics chip');
  await expect(page.locator('.touch')).toHaveClass(/on/, { timeout: 20_000 });
  const tag = await page.locator('.touch').boundingBox();
  if (!tag) throw new Error('no clay');
  const [x, y] = [tag.x + tag.width / 2 + 60, tag.y + tag.height + 120];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 170, y, { steps: 12 });
  await page.waitForTimeout(400);
  await page.mouse.up();
  await expect(page.locator('html')).toHaveClass(/touched/);
  await page.locator('.undo').click({ timeout: 20_000 });
  await expect(page.locator('html')).not.toHaveClass(/touched/);
  await expect(page.locator('.undo')).not.toHaveClass(/on/);
});

test('a messenger gets a whole address and a picture of the right size', async ({ request }) => {
  for (const at of ['./', 'ru/', 'order/', 'ru/kiln/']) {
    const html = await (await request.get(at)).text();
    expect(html, at).toMatch(/property="og:image" content="https:\/\/[^"]+\/cone-10\/cover\.jpg"/);
    expect(html, at).toContain('name="twitter:card" content="summary_large_image"');
  }
  const cover = await (await request.get('cover.jpg')).body();
  expect(cover.byteLength).toBeLessThan(300_000);
});

test('an impatient wheel never leaves a panel under the header', async ({ page, isMobile }) => {
  test.skip(isMobile, 'on a phone the panels stand at the bottom');
  for (const [width, height] of [
    [1512, 830],
    [1440, 780],
    [1280, 720],
  ] as const)
    for (const lang of ['./?lang=en', 'ru/']) {
      await page.setViewportSize({ width, height });
      await page.goto(lang);
      for (const id of ['form', 'place']) {
        await hold(page, id);
        await page.evaluate(() => document.fonts.ready);
        const [title, head] = await page.evaluate(
          (id) =>
            [`#${id} h2`, '.top'].map((s) => {
              const r = document.querySelector(s)?.getBoundingClientRect();
              return s === '.top' ? (r?.bottom ?? 0) : (r?.top ?? 0);
            }),
          id,
        );
        expect(title, `${id} ${lang} at ${width}`).toBeGreaterThan((head ?? 0) - 8);
      }
    }
});

test('the clay is on the wheel before the scene is, and its tag waits for the scene', async ({
  page,
}) => {
  let release = () => {};
  const held = new Promise<void>((ok) => (release = ok));
  await page.route(/journey/, async (r) => {
    await held;
    await r.continue();
  });
  await page.goto('./?lang=en');
  const pot = page.locator('.still-clay img');
  await expect.poll(() => pot.evaluate((e) => (e as HTMLImageElement).naturalWidth)).not.toBe(0);
  await expect(page.locator('.still-clay')).toBeVisible();
  await expect(page.locator('.touch')).not.toHaveClass(/on/);
  // Somebody who does not wait finds a picture in every scene.
  await hold(page, 'cone');
  await expect(page.locator('.still-cone img')).toBeVisible();
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  release();
  if (!(await lit(page))) return;
  await expect(page.locator('.still-clay')).toBeHidden();
  await expect(page.locator('.touch')).toHaveClass(/on/);
});

test('there is something to read all the way down', async ({ page }) => {
  await page.goto('./?lang=en');
  if (!(await lit(page))) return;
  const mute = await page.evaluate(async () => {
    const frame = () => new Promise((ok) => requestAnimationFrame(ok));
    const far = document.documentElement.scrollHeight - innerHeight;
    const list: number[] = [];
    for (let i = 0; i <= 100; i++) {
      scrollTo({ top: (far * i) / 100, behavior: 'instant' });
      await frame();
      await frame();
      if (!document.querySelector('.scene:not(.away), .aside.on, .touch.on')) list.push(i);
    }
    return list;
  });
  // The camera may take two steps in silence, never three.
  expect(mute.filter((i) => mute.includes(i + 1) && mute.includes(i + 2))).toEqual([]);
});

test('storage forbidden: the way to the order still works', async ({ page }) => {
  await page.addInitScript(() => {
    for (const k of ['localStorage', 'sessionStorage'])
      Object.defineProperty(window, k, {
        get() {
          throw new DOMException('denied', 'SecurityError');
        },
      });
  });
  await page.goto('order/');
  await page.locator('#o-place').selectOption({ index: 1 });
  await page.locator('#o-name').fill('Ada');
  await page.locator('#o-email').fill('ada@example.com');
  await page.locator('form.order button[type="submit"]').click();
  await expect(page.locator('.done h2')).toBeVisible();
});

test('without WebGL the stills and every word are there', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto('./');
  await expect(page.locator('html')).not.toHaveClass(/gl/);
  await expect(page.locator('.still-clay')).toBeVisible();
  await expect(page.locator('#cooling dl')).toBeVisible();
  await page.locator('#place [data-plan] button:not([data-taken])').first().click();
  await expect(page.locator('[data-says]')).toContainText('yours');
});

test('a passing finger scrolls over the clay, a resting one takes hold of it', async ({
  page,
  browserName,
  isMobile,
}) => {
  test.skip(!isMobile || browserName !== 'chromium', 'drawn with real touches of a phone');
  await page.goto('./');
  test.skip(!(await lit(page)), 'needs a graphics chip');
  await hold(page, 'form');
  await page.waitForTimeout(1500);
  const box = await page.locator('#form .pull').boundingBox();
  if (!box) throw new Error('nothing to pull');
  const x = Math.round(box.x + box.width / 2);
  const y = Math.round(box.y + box.height / 2);
  const cdp = await page.context().newCDPSession(page);
  const at = () => page.evaluate(() => Math.round(scrollY));
  const from = await at();
  const type = 'Input.dispatchTouchEvent';
  const drag = async (rest: number) => {
    await cdp.send(type, { type: 'touchStart', touchPoints: [{ x, y }] });
    await page.waitForTimeout(rest);
    for (let i = 1; i <= 8; i++) {
      await cdp.send(type, { type: 'touchMove', touchPoints: [{ x, y: y - i * 8 }] });
      await page.waitForTimeout(16);
    }
    await cdp.send(type, { type: 'touchEnd', touchPoints: [] });
  };
  await drag(300);
  expect(await at()).toBe(from);
  await expect(page.locator('html')).toHaveClass(/touched/);
  await drag(0);
  await expect.poll(at).toBeGreaterThan(from + 20);
});

test('jumping ahead of the first throw still brings the kiln', async ({ page }) => {
  await page.goto('./');
  test.skip(!(await lit(page)), 'needs a graphics chip');
  await hold(page, 'glaze');
  await expect(page.locator('.world')).toHaveAttribute('data-kiln', 'here', { timeout: 30_000 });
});

test('one look at the pot after the fire, and it is raw again', async ({ page }) => {
  await page.goto('./');
  test.skip(!(await lit(page)), 'needs a graphics chip');
  await hold(page, 'glaze');
  const rusty = page.locator('.again').nth(1);
  await rusty.click();
  await expect(rusty).toHaveAttribute('aria-pressed', 'true');
  await rusty.click();
  await expect(rusty).toHaveAttribute('aria-pressed', 'false');
  // Nobody takes the look ahead along into the kiln.
  await rusty.click();
  await hold(page, 'quartz');
  await expect(rusty).toHaveAttribute('aria-pressed', 'false');
});

test('the page ends with the piece and a way to buy it', async ({ page }) => {
  for (const [width, height] of [
    [1440, 780],
    [390, 844],
    [360, 740],
    [1200, 550],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.goto('./');
    test.skip(!(await lit(page)), 'needs a graphics chip');
    await page.evaluate(() => scrollTo({ top: 1e6, behavior: 'instant' }));
    const button = page.locator('#open .glazed');
    await expect(button).toBeInViewport({ ratio: 1 });
    const clear = await button.evaluate((b) => {
      const y = (e: Element | null) => e?.getBoundingClientRect() ?? new DOMRect();
      const days = y(document.querySelector('#open [data-days]'));
      return [
        y(document.querySelector('.foot')).top - y(b).bottom,
        days.top - y(document.querySelector('.top')).bottom,
      ];
    });
    expect(Math.min(...clear)).toBeGreaterThan(-24);
  }
  await page.locator('#open .glazed').click();
  await expect(page).toHaveURL(/order\/$/);
  await arrived(page);
});

test('the footer comes up over the last scene, and nothing runs under the header', async ({
  page,
}) => {
  await page.goto('./');
  test.skip(!(await lit(page)), 'needs a graphics chip');
  await page.evaluate(() => scrollTo({ top: 1e6, behavior: 'instant' }));
  const at = () =>
    page.evaluate(() => {
      const y = (q: string) => document.querySelector(q)?.getBoundingClientRect();
      return {
        head: y('#open h2')?.top ?? 0,
        top: y('.top')?.bottom ?? 0,
        foot: y('.foot')?.bottom,
      };
    });
  const p = await at();
  expect(p.head).toBeGreaterThan(p.top - 24);
  // Its last pixels are a shadow: heights of text are fractions.
  expect(Math.abs((p.foot ?? 0) - (await page.evaluate(() => innerHeight)))).toBeLessThan(2.5);
  // Coming back with the keyboard uncovers what has the focus.
  await page.locator('#open .glazed').focus();
  await expect(page.locator('#open .glazed')).toBeInViewport({ ratio: 1 });
  const free = () =>
    page.evaluate(() => {
      const e = document.querySelector('#open .glazed') as HTMLElement;
      const r = e.getBoundingClientRect();
      return e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    });
  await expect.poll(free).toBe(true);
});

test('reduced motion keeps the order of things', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  await hold(page, 'cone');
  await expect(page.locator('#cone h2')).toBeInViewport();
});

test('without JavaScript the text and the dates are in the page', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(baseURL ?? '');
  await expect(page.locator('h1')).toBeVisible();
  await expect(page.locator('[data-days]')).toHaveText(/^\d+$/);
  await expect(page.locator('#clay .glazed')).toBeVisible();
  await context.close();
});

for (const path of PAGES)
  for (const lang of path === '404.html' ? [''] : ['', 'ru/'])
    test(`axe and sideways scroll: /${lang}${path}`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto(`${lang}${path}`);
      const found = await new AxeBuilder({ page }).analyze();
      expect(found.violations.map((v) => `${v.id}: ${v.nodes[0]?.target.join(' ') ?? ''}`)).toEqual(
        [],
      );
      for (const [width, height] of SIZES) {
        await page.setViewportSize({ width, height });
        const over = await page.evaluate(() => {
          // What is pinned to the window does not widen the page: its last card is asked itself.
          const last = document.querySelector('.top')?.lastElementChild?.getBoundingClientRect();
          return Math.max(document.documentElement.scrollWidth, last?.right ?? 0) - innerWidth;
        });
        expect(over, `${width}×${height}`).toBeLessThanOrEqual(0);
      }
    });
