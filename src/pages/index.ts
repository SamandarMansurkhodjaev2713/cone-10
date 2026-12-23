import type { Copy } from '../content/en';
import { home } from './home';
import { formsPage, glazesPage, kilnPage, lostPage, orderPage, unloadedPage } from './inner';
import { type Ctx, head, header, type PageName, PATHS } from './parts';

const BODY: Record<PageName, (c: Ctx) => string> = {
  home,
  forms: formsPage,
  glazes: glazesPage,
  kiln: kilnPage,
  unloaded: unloadedPage,
  order: orderPage,
  lost: lostPage,
};

export function render(page: PageName, t: Copy): string {
  const depth = (PATHS[page].endsWith('/') ? 1 : 0) + (t.lang === 'ru' ? 1 : 0);
  const root = '../'.repeat(depth) || './';
  const up = PATHS[page].endsWith('/') ? '../' : './';
  const c: Ctx = { t, page, up, root };
  return `<!doctype html>
<html lang="${t.lang}" data-page="${page}" data-root="${root}">
<head>${head(c)}
<script type="module" src="/src/main.ts"></script></head>
<body>${header(c)}${BODY[page](c)}</body></html>`;
}
