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
/** Messengers and search engines want whole addresses: a relative picture is not opened by any of them. */
export const HOST = 'https://samandarmansurkhodjaev2713.github.io/cone-10/';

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

/**
 * The main button is a glazed tile: bare clay, two rows of drips, the coat that hides where they start,
 * and the crazing that shows only when the form was filled in wrong.
 */
export const coat = `<i class="run"></i><i class="run late"></i><i class="coat"></i><svg class="craze" viewBox="0 0 240 44" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="M0 14c7 1 12 5 19 3s8-9 13-8 13 12 21 10 9-8 16-5 14 14 23 12 9-11 16-9 17 9 27 7 12-13 21-12 16 11 26 9 12-9 19-6 21 9 39 7M32 9c-1-4-5-5-6-9M53 19c-4 7-2 14-9 25M69 14c5-4 3-9 7-14M92 26c-1 7 5 9 4 18M108 17c1-6-4-9-3-17M135 24c-1 8-7 9-8 20M156 12c5-3 5-8 10-12M182 21c4 7 1 14 6 23M201 15c3-5 7-7 8-15M19 17c-6 8-3 15-9 27M48 33c13-3 22 5 45 2M96 37c12-1 20-5 33-3M186 34c9-2 17 5 25 1 7-2 9 6 29 5M216 17c0 8 4 11 2 18M0 31c5 2 7-1 14 0"/></svg>`;
export const img = (c: Ctx, name: string, alt: string, w: number, h: number, eager = false) =>
  `<img src="${c.root}stills/${name}.webp" width="${w}" height="${h}" alt="${alt}"${eager ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async">`;
export const cta = (c: Ctx, text = c.t.cta, extra = '') =>
  `<a class="glazed ${extra}" href="${link(c, 'order')}"><span${text === c.t.cta ? ' data-cta' : ''}>${text}</span>${coat}</a>`;
/** Where the shelf card of a paid place is put, once there is one. */
export const cardSlot = '<div class="card-slot" data-card hidden></div>';

/**
 * The first script of every page: language, a paid place, and whether there is a graphics chip.
 * A change of pages that is cut short by another one is nobody's error.
 * Where the processor would have to draw the scene itself the stills are the better picture.
 */
export function head(c: Ctx): string {
  const { t, root } = c;
  const title = t.titles[c.page];
  const here = c.page === 'lost' ? '' : PATHS[c.page];
  // The host serves this one file at any depth, so its relative paths need a fixed base; the build
  // puts the folder of the site here. Written by a script it would be too late for the preloader.
  const base = c.page === 'lost' ? '<base href="/">' : '';
  return `<meta charset="utf-8">${base}<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${title}</title><meta name="description" content="${t.description}"><meta name="theme-color" content="#bfd6c6">
<meta property="og:title" content="${title}"><meta property="og:description" content="${t.description}"><meta property="og:type" content="website"><meta property="og:site_name" content="Cone 10"><meta property="og:locale" content="${t.lang === 'ru' ? 'ru_RU' : 'en_US'}">${c.page === 'lost' ? '' : `<meta property="og:url" content="${HOST}${t.lang === 'ru' ? 'ru/' : ''}${here}">`}
<meta property="og:image" content="${HOST}cover.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image">
${c.page === 'lost' ? '<meta name="robots" content="noindex">' : `<link rel="alternate" hreflang="en" href="${HOST}${here}"><link rel="alternate" hreflang="ru" href="${HOST}ru/${here}">`}
<link rel="icon" href="${root}icon.svg" type="image/svg+xml">
<link rel="preload" href="${root}fonts/coustard-b.woff2" as="font" type="font/woff2" crossorigin>${t.lang === 'ru' ? `<link rel="preload" href="${root}fonts/bitter-c.woff2" as="font" type="font/woff2" crossorigin>` : ''}
<script>(function(d,l){d.classList.add('js');['pageswap','pagereveal'].forEach(function(n){addEventListener(n,function(e){var v=e.viewTransition,no=function(){};if(v)[v.ready,v.finished,v.updateCallbackDone].forEach(function(p){p&&p.catch(no)})})});addEventListener('unhandledrejection',function(e){if(/ViewTransition/.test(e.reason&&e.reason.message))e.preventDefault()});var s=null;try{s=localStorage.getItem('cone10.lang')}catch(e){}
var q=new URLSearchParams(location.search).get('lang');if(q)try{localStorage.setItem('cone10.lang',q)}catch(e){}
if(${c.page === 'home' && t.lang === 'en'}&&!q&&!s&&document.referrer.indexOf(location.origin)!==0&&/^ru\\b/i.test(navigator.language||'')){d.dataset.leaving='';l.replace('ru/'+l.hash);return}
if(s==='ru'&&!q&&${c.page === 'home' && t.lang === 'en'}&&!document.referrer){d.dataset.leaving='';l.replace('ru/'+l.hash);return}
try{if(/"held":true/.test(localStorage.getItem('cone10.piece')))d.classList.add('held');if((localStorage.getItem('cone10.cards')||'').length>2)d.classList.add('carded')}catch(e){}
try{var g=document.createElement('canvas').getContext('webgl2',{failIfMajorPerformanceCaveat:true}),i=g&&g.getExtension('WEBGL_debug_renderer_info');
if(g&&!/swiftshader|llvmpipe|softpipe|basic render/i.test(i?g.getParameter(i.UNMASKED_RENDERER_WEBGL):''))d.classList.add('gl')}catch(e){}})(document.documentElement,location)</script>`;
}

/** The pots on the shelves of the menu, in the order they stand in the picture. */
const WARE = ['home', 'forms', 'glazes', 'kiln', 'unloaded', 'order'] as const;

/** A pot that rings, or one that has been hushed. */
const EAR =
  '<svg viewBox="0 0 28 24" aria-hidden="true"><path d="M9.5 6.5h9M11 6.8c-4.4 3-4 10.2-.6 13.2h7.2c3.4-3 3.8-10.2-.6-13.2"/><path class="wave" d="M4.6 9c-1.2 2.8-1.2 6.2 0 9"/><path class="wave" d="M23.4 9c1.2 2.8 1.2 6.2 0 9"/><path class="hush" d="M4.5 21.500l19-18"/></svg>';

export function header(c: Ctx): string {
  const { t } = c;
  const other =
    c.t.lang === 'en'
      ? `${c.root}ru/${PATHS[c.page === 'lost' ? 'home' : c.page]}`
      : `${c.root}${PATHS[c.page === 'lost' ? 'home' : c.page]}?lang=en`;
  const here = (p: PageName) => (p === c.page ? ' aria-current="page"' : '');
  return `<header class="top"><a class="skip" href="${link(c, 'order')}">${t.nav.skip}</a><a class="tag brand" href="${link(c, 'home')}"${here('home')}>${t.brand}</a>${c.page === 'home' ? '<span class="tag now" aria-hidden="true">20°</span>' : ''}
<a class="tag lang" data-lang href="${other}" hreflang="${t.other.lang}" lang="${t.other.lang}" aria-label="${t.other.short}, ${t.other.label}">${t.other.short}</a>
${c.page === 'order' ? '' : `<a class="tag go" href="${link(c, 'order')}" data-go>${t.nav.order}</a>`}
<button class="tag sound hear" type="button" aria-pressed="false" aria-label="${t.nav.sound}">${EAR}</button>
<button class="spy" data-menu type="button" aria-expanded="false" aria-controls="menu" aria-label="${t.nav.menu}"><i aria-hidden="true">${t.nav.brick}</i></button></header>
<div class="menu" id="menu" role="dialog" aria-modal="true" aria-label="${t.nav.pages}" hidden><div class="door"><div class="eye"><div class="hole"><nav aria-label="${t.nav.pages}">
${WARE.map((p, i) => `<a class="to-${p}" href="${link(c, p)}"${here(p)}><i class="stood" style="--n: ${i}"><b></b></i><span${p === 'order' ? ' data-go' : ''}>${t.nav[p]}</span></a>`).join('')}</nav>
<p class="menu-foot"><button type="button" class="line sound" aria-pressed="false">${t.nav.soundOff}</button><a class="line" data-lang href="${other}" hreflang="${t.other.lang}" lang="${t.other.lang}">${t.other.label}</a></p></div><i class="glare"></i><i class="lid"></i></div>
<button type="button" class="plug"><span>${t.nav.close}</span></button></div></div>`;
}

export function footer(c: Ctx): string {
  const { t } = c;
  return `<footer class="foot${c.page === 'home' ? ' slim' : ''}"><div class="foot-act"><p class="foot-name">${t.brand}</p>${c.page === 'home' || c.page === 'order' || c.page === 'lost' ? '' : `<p data-mine-now>${t.footer.mine(t.forms.jar.name, t.glazes.tenmoku.name, t.money(150))}</p>${cta(c)}`}</div><div><p>${t.footer.who}</p><p><a class="line" href="mailto:hello@cone10.example">hello@cone10.example</a></p></div>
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
