import { calendar } from './built';
import type { Copy } from '../content/en';
import { dateOf, freeIn } from '../state/calendar';
import { GLAZES } from '../state/forms';

export type PageName = 'home' | 'forms' | 'glazes' | 'kiln' | 'unloaded' | 'order' | 'lost';
export interface Ctx {
  t: Copy;
  page: PageName;
  /** Path from this page to the root of its language, and to the root of the site. */
  up: string;
  root: string;
}
export const PATHS: Record<PageName, string> = {
  home: '',
  forms: 'forms/',
  glazes: 'glazes/',
  kiln: 'kiln/',
  unloaded: 'unloaded/',
  order: 'order/',
  lost: '404.html',
};
export const link = (c: Ctx, to: PageName, hash = '') => `${c.up}${PATHS[to]}${hash}` || './';

/** A strip of glaze that lies along the top of the button and runs off its lower edge when it warms up. */
export const melt = `<svg class="melt" viewBox="0 0 240 34" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0h240v7c-9 0-9 9-17 9s-7-6-15-6-8 15-17 15-8-13-16-13-9 5-17 5-8-7-16-7-7 21-17 21-9-19-17-19-8 6-16 6-8-8-16-8-8 13-17 13-7-11-15-11-8 5-15 5-7-4-14-4-7 3-15 3z"/></svg>`;
export const cta = (c: Ctx, text = c.t.cta, extra = '') =>
  `<a class="glazed ${extra}" href="${link(c, 'order')}"><span>${text}</span>${melt}</a>`;

export function head(c: Ctx): string {
  const { t, root } = c;
  const title = t.titles[c.page];
  const here = c.page === 'lost' ? '' : PATHS[c.page];
  // GitHub Pages serves this one file at any depth, so its relative paths need a fixed base.
  const base =
    c.page === 'lost'
      ? `<script>document.write('<base href="'+(/github\\.io$/.test(location.hostname)?'/'+location.pathname.split('/')[1]+'/':'/')+'">')</script>`
      : '';
  return `<meta charset="utf-8">${base}<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${title}</title><meta name="description" content="${t.description}"><meta name="theme-color" content="#bfd6c6">
<meta property="og:title" content="${title}"><meta property="og:description" content="${t.description}"><meta property="og:type" content="website"><meta property="og:image" content="${root}cover.jpg">
${c.page === 'lost' ? '<meta name="robots" content="noindex">' : `<link rel="alternate" hreflang="en" href="${root}${here}"><link rel="alternate" hreflang="ru" href="${root}ru/${here}">`}
<link rel="icon" href="${root}icon.svg" type="image/svg+xml">
<link rel="preload" href="${root}fonts/coustard-b.woff2" as="font" type="font/woff2" crossorigin>${t.lang === 'ru' ? `<link rel="preload" href="${root}fonts/bitter-c.woff2" as="font" type="font/woff2" crossorigin>` : ''}
<script>(function(d,l){d.classList.add('js');var s=null;try{s=localStorage.getItem('cone10.lang')}catch(e){}
var q=new URLSearchParams(location.search).get('lang');if(q)try{localStorage.setItem('cone10.lang',q)}catch(e){}
if(${c.page === 'home' && t.lang === 'en'}&&!q&&!s&&document.referrer.indexOf(location.origin)!==0&&/^ru\\b/i.test(navigator.language||'')){d.dataset.leaving='';l.replace('ru/'+l.hash);return}
if(s==='ru'&&!q&&${c.page === 'home' && t.lang === 'en'}&&!document.referrer){d.dataset.leaving='';l.replace('ru/'+l.hash);return}
try{if(document.createElement('canvas').getContext('webgl2'))d.classList.add('gl')}catch(e){}})(document.documentElement,location)</script>`;
}

export function header(c: Ctx): string {
  const { t } = c;
  const other =
    c.t.lang === 'en'
      ? `${c.root}ru/${PATHS[c.page === 'lost' ? 'home' : c.page]}`
      : `${c.root}${PATHS[c.page === 'lost' ? 'home' : c.page]}?lang=en`;
  const here = (p: PageName) => (p === c.page ? ' aria-current="page"' : '');
  return `<header class="top"><a class="skip" href="${link(c, 'order')}">${t.nav.skip}</a><a class="tag brand" href="${link(c, 'home')}"${here('home')}>${t.brand}</a>${c.page === 'home' ? '<span class="tag now" aria-hidden="true">20°</span>' : ''}
<a class="tag lang" href="${other}" hreflang="${t.other.lang}" lang="${t.other.lang}" aria-label="${t.other.short}, ${t.other.label}">${t.other.short}</a>
${c.page === 'order' ? '' : `<a class="tag go" href="${link(c, 'order')}">${t.nav.order}</a>`}
<button class="spy" type="button" aria-expanded="false" aria-controls="menu" aria-label="${t.nav.menu}"><i></i></button></header>
<div class="menu" id="menu" role="dialog" aria-modal="true" aria-label="${t.nav.pages}" hidden><div class="hole"><nav aria-label="${t.nav.pages}">
${(['home', 'forms', 'glazes', 'kiln', 'unloaded', 'order'] as const).map((p) => `<a href="${link(c, p)}"${here(p)}>${t.nav[p]}</a>`).join('')}</nav>
<p class="menu-foot"><button type="button" class="line sound" aria-pressed="false">${t.nav.soundOff}</button><a class="line" href="${other}" hreflang="${t.other.lang}" lang="${t.other.lang}">${t.other.label}</a></p></div>
<button type="button" class="plug">${t.nav.close}</button></div>`;
}

export function footer(c: Ctx): string {
  const { t } = c;
  return `<footer class="foot"><p class="foot-name">${t.brand}</p><div><p>${t.footer.who}</p><p><a class="line" href="mailto:hello@cone10.example">hello@cone10.example</a></p></div>
<div><p id="next-firings">${t.footer.next}</p><ol aria-labelledby="next-firings" data-dates>${calendar
    .slice(0, 3)
    .map((f) => `<li>${t.dateShort(dateOf(f))}</li>`)
    .join('')}</ol></div><p class="foot-note">${t.footer.demo}</p></footer>`;
}
export const nextLine = (c: Ctx) => {
  const f = calendar[0];
  return f ? c.t.next(c.t.date(dateOf(f)), freeIn(f)) : '';
};
export const glazeRadios = (c: Ctx, name: string) =>
  `<fieldset class="swatches"><legend>${c.t.glaze.legend}</legend>${GLAZES.map((g) => `<label class="sw sw-${g}"><input type="radio" name="${name}" value="${g}"${g === 'tenmoku' ? ' checked' : ''}><i></i><span>${c.t.glazes[g].name}</span></label>`).join('')}</fieldset>`;
