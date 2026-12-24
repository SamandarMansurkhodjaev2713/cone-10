import type { Copy } from '../content/en';
import { ru } from '../content/ru';
import { home } from './home';
import { formsPage, glazesPage, kilnPage, lostPage, orderPage, unloadedPage } from './inner';
import { type Ctx, footer, head, header, type PageName, PATHS } from './parts';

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
  const body = (x: Ctx) => `${header(x)}${BODY[page](x)}${footer(x)}`;
  return `<!doctype html>
<html lang="${t.lang}" data-page="${page}" data-root="${root}">
<head>${head(c)}
<script type="module" src="/src/main.ts"></script></head>
<body>${body(c)}${page === 'lost' ? inRussian(body({ ...c, t: ru, up: './ru/' })) : ''}</body></html>`;
}

/**
 * The host answers every wrong address with the same file, so that file speaks both languages.
 * Inside /ru/ the Russian page takes its place before the first script of the site has run.
 */
const inRussian = (body: string) => `<template id="ru">${body}</template>
<script>(function(d){if(!/\\/ru(\\/|$)/.test(location.pathname))return;d.documentElement.lang='ru';d.title=${JSON.stringify(ru.titles.lost)};
var r=d.getElementById('ru').content;d.body.replaceChildren(r)})(document)</script>`;
