import { expect, test } from '@playwright/test';

/**
 * Words over a scene that heats up: measured on real pixels, between scenes as well as inside them.
 * The text is made transparent, the picture behind each word is read back, and the worst 2 % of
 * those pixels has to stay at 4.5:1 against the colour of the text.
 */
test('text keeps 4.5:1 at every temperature', async ({ page, isMobile }) => {
  test.setTimeout(240_000);
  await page.addInitScript(() => sessionStorage.setItem('cone10.seen', '1'));
  await page.goto('./');
  await page.waitForTimeout(6000);
  const height = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  const steps = isMobile ? 26 : 34;
  const worst: { y: number; text: string; ratio: number }[] = [];
  for (let i = 0; i <= steps; i++) {
    await page.evaluate((y) => scrollTo({ top: y, behavior: 'instant' }), (height * i) / steps);
    await page.waitForTimeout(700);
    const words = await page.evaluate(() => {
      const hats = [...document.querySelectorAll('.top > *, .scale')].map((q) =>
        q.getBoundingClientRect(),
      );
      const cover = document.querySelector('.foot')?.getBoundingClientRect().top ?? Infinity;
      const out: { text: string; colour: number[]; box: number[] }[] = [];
      for (const e of document.querySelectorAll<HTMLElement>(
        'main :is(h1,h2,p,span,dt,dd,b,a,summary,legend,button), .tag, .foot p, .foot li',
      )) {
        const own = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent?.trim());
        const r = e.getBoundingClientRect();
        if (
          !own ||
          r.width < 4 ||
          r.bottom < 0 ||
          r.top > innerHeight ||
          r.right < 0 ||
          r.left > innerWidth
        )
          continue;
        if (
          e.closest('.away') ||
          // Already under the footer, which comes up over the last scene.
          (!e.closest('.foot') && r.bottom > cover) ||
          getComputedStyle(e).visibility === 'hidden' ||
          e.closest('[aria-disabled]')
        )
          continue;
        const c = (getComputedStyle(e).color.match(/[\d.]+/g) ?? []).map(Number);
        // Only the letters: a colour chip or a frame inside the same element is not their background.
        const lines = [...e.childNodes]
          .filter((n) => n.nodeType === 3 && n.textContent?.trim())
          .flatMap((n) => {
            const range = document.createRange();
            range.selectNodeContents(n);
            return [...range.getClientRects()];
          });
        for (const b of lines) {
          // Words on their way under a label of the header are hidden there, not badly lit.
          if (
            hats.some(
              (q) => b.left < q.right && b.right > q.left && b.top < q.bottom && b.bottom > q.top,
            )
          )
            continue;
          const x = b.left + b.width / 2;
          const y = b.top + b.height / 2;
          if (y < 0 || y > innerHeight || x < 0 || x > innerWidth) continue;
          // Something solid in front of the word, such as the header, hides it: nothing to read there.
          const top = document.elementsFromPoint(x, y).find((q) => !q.matches('canvas'));
          if (
            top &&
            !top.contains(e) &&
            !e.contains(top) &&
            top.closest('.top, .scale, .foot, .sheet, .plate')
          )
            continue;
          out.push({
            text: (e.textContent ?? '').trim().slice(0, 28),
            colour: c,
            // The line box is taller than its letters: digits fill the middle two thirds.
            box: [b.left, b.top + b.height * 0.18, b.width, b.height * 0.66],
          });
        }
      }
      const s = document.createElement('style');
      s.id = 'ghost';
      s.textContent =
        '*{color:transparent!important;-webkit-text-fill-color:transparent!important;text-decoration-color:transparent!important}';
      document.head.append(s);
      return out;
    });
    const png = (await page.screenshot({ type: 'png', scale: 'css' })).toString('base64');
    const ratios = await page.evaluate(
      async ([data, list]) => {
        document.getElementById('ghost')?.remove();
        const bitmap = await createImageBitmap(
          await (await fetch(`data:image/png;base64,${data}`)).blob(),
        );
        const c = new OffscreenCanvas(bitmap.width, bitmap.height);
        const g = c.getContext('2d');
        if (!g) return [];
        g.drawImage(bitmap, 0, 0);
        const lin = (v: number) =>
          v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4;
        const lum = (r = 0, gr = 0, b = 0) => 0.2126 * lin(r) + 0.7152 * lin(gr) + 0.0722 * lin(b);
        return list.map((w) => {
          const [x = 0, y = 0, bw = 1, bh = 1] = w.box;
          const px = g.getImageData(
            Math.max(0, x),
            Math.max(0, y),
            Math.max(1, bw),
            Math.max(1, bh),
          ).data;
          const ink = lum(...w.colour);
          const all: number[] = [];
          for (let k = 0; k < px.length; k += 4 * 7) {
            if ((px[k + 3] ?? 0) === 0) continue;
            const l = lum(px[k], px[k + 1], px[k + 2]);
            all.push((Math.max(l, ink) + 0.05) / (Math.min(l, ink) + 0.05));
          }
          all.sort((a, b) => a - b);
          return all[Math.floor(all.length * 0.02)] ?? 21;
        });
      },
      [png, words] as const,
    );
    ratios.forEach((ratio, k) => {
      if (ratio < 4.5)
        worst.push({ y: i, text: words[k]?.text ?? '', ratio: Math.round(ratio * 100) / 100 });
    });
  }
  expect(worst).toEqual([]);
});
