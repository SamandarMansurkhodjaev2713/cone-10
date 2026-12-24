import { dateOf, freeIn, untilOpen } from '../state/calendar';
import { FIRST, firstSizes, NEAREST, STEP, UPRIGHT } from '../state/first';
import { FORMS } from '../state/forms';
import { calendar } from './built';
import { MINI } from './mini';
import { outline } from './outline';
import { cardSlot, type Ctx, cta, glazeRadios, img, link, nextLine } from './parts';

const [land, tall] = [FIRST.land, FIRST.tall];
/** The wheel and the clay on it, in the first paint: the canvas takes over at the same spot. */
const firstPicture = (root: string) =>
  `<picture class="still still-clay" aria-hidden="true"><source media="${UPRIGHT}" srcset="${root}stills/first-lump-tall.webp" width="${(tall.left + tall.right) * tall.px}" height="${(tall.up + tall.down) * tall.px}"><img src="${root}stills/first-lump-land.webp" width="${(land.left + land.right) * land.px}" height="${(land.up + land.down) * land.px}" alt="" fetchpriority="high" decoding="sync" onload="this.style.background='none'"></picture>`;
/** The same picture at a thirtieth of its size, there with the first letter: the sharp one comes down over it. */
const firstMini = `<style>[data-first=lump]:not(.lit) .still-clay img{background:url(${MINI.land}) 0 0/100% 100%}@media ${UPRIGHT}{[data-first=lump]:not(.lit) .still-clay img{background-image:url(${MINI.tall})}}</style>`;
/**
 * Runs before anything is painted. It repeats what `measure` and `roomFrame` of the journey do with the
 * first scene, so that the picture stands where the camera will show the same thing. Millimetres.
 * Once a visit it is a lump that is going to be drawn up; whoever has been here finds a finished pot.
 */
const firstPlace = `<script>(function(d,K){var s=d.querySelector('.still-clay'),q=matchMedia('${UPRIGHT}'),k='jar',l=d.documentElement.classList.contains('gl')&&!matchMedia('(prefers-reduced-motion:reduce)').matches;
try{if(sessionStorage.getItem('cone10.seen'))l=false;var o=JSON.parse(localStorage.getItem('cone10.piece'));if(o){if(K[o.kind])k=o.kind;if(k!=='jar'||o.touched||o.held)l=false}}catch(e){}
d.documentElement.dataset.first=l?'lump':k;
if(!l){var a=s.children;a[0].srcset=a[0].srcset.replace('lump',k);a[1].src=a[1].src.replace('lump',k)}
function fit(){var W=s.offsetWidth,H=s.offsetHeight,u=q.matches,x=72,y=57,f=${land.high},w=${land.wide};
if(u){var h=d.querySelector('.hero'),n=d.querySelector('.next'),t=h.offsetTop+h.offsetHeight+64,b=n.offsetTop+6;x=50;y=(t+b)/H*50;w=${tall.wide};f=Math.min(${tall.high},Math.max(.16,(b-t)/H)*.86)}
var z=Math.max(K[k][0]/f,K[k][1]/(W/H*w),${NEAREST * 1000})+${(STEP * 1000).toFixed(1)};
s.style.cssText='--x:'+x+'%;--y:'+y.toFixed(2)+'%;--s:'+(K[k][u?3:2]/z).toFixed(4)}
fit();addEventListener('resize',fit);d.fonts.ready.then(fit)})(document,${JSON.stringify(firstSizes())})</script>`;

export function home(c: Ctx): string {
  const { t } = c;
  const first = calendar[0];
  const left = first ? untilOpen(first, Date.now()) : { days: 0, hours: 0 };
  const still = (s: string) =>
    `<picture class="still still-${s}" aria-hidden="true"><source media="${UPRIGHT}" srcset="${c.root}stills/${s}-tall.webp"><img src="${c.root}stills/${s}.webp" alt="" loading="lazy" decoding="async"></picture>`;
  const stop = (id: string, deg: string, name: string) =>
    `<li><a href="#${id}" aria-label="${deg} ${name}"><b>${deg}</b> <span>${name}</span></a></li>`;
  const size = (id: 'height' | 'belly' | 'rim') =>
    `<label class="size"><span>${t.form[id]}</span><output for="s-${id}"></output><input type="range" id="s-${id}" data-size="${id}" min="0" max="100" step="1"></label>`;
  const aside = (from: number, to: number, words: string, more = '') =>
    `<p class="tag aside" data-from="${from}" data-to="${to}"${more}>${words}</p>`;
  return `<canvas class="world" aria-hidden="true"></canvas>
<nav class="scale" aria-label="${t.nav.curve}"><ol>${stop('clay', '20°', t.stops.clay)}${stop('glaze', '20°', t.stops.glaze)}${stop('place', '60°', t.stops.place)}${stop('quartz', '573°', t.stops.quartz)}${stop('cone', '1285°', t.stops.cone)}${stop('cooling', t.hours, t.stops.cooling)}${stop('open', '20°', t.stops.open)}</ol><i class="mercury"></i></nav>
<main>
<p class="tag touch" aria-hidden="true">${t.hero.touch}</p>
<section class="scene" id="clay" style="--hold: .5; --pass: -.25"><div class="stage">${firstMini}${firstPicture(c.root)}<div class="pull" aria-hidden="true"></div><div class="copy hero">
<h1>${t.hero.title}</h1><p class="lead">${t.hero.lead}</p>${cardSlot}<p class="act">${cta(c)}</p></div><p class="tag next" data-next>${nextLine(c)}</p>${firstPlace}</div></section>
<section class="scene" id="form" style="--hold: .9; --pass: .7"><div class="stage">${still('form')}<div class="pull" aria-hidden="true"></div><p class="tag wall" role="status"></p><div class="copy sheet pale form">
<h2>${t.form.title}</h2><p class="lead wide-only">${t.form.lead}</p><p class="lead phone-only">${t.form.leadPhone}</p>
<p class="picked"><b data-kind></b> <span data-price></span></p>
<fieldset class="kinds"><legend>${t.form.pick}</legend>${FORMS.map((f) => `<label><input type="radio" name="kind" value="${f.id}"${f.id === 'jar' ? ' checked' : ''}><svg viewBox="4 2 72 60" aria-hidden="true"><path d="${outline(f.id)}"/></svg><span>${t.forms[f.id].name}</span></label>`).join('')}</fieldset>
<details class="sizes"><summary>${t.form.sizes}</summary>${size('height')}${size('belly')}${size('rim')}</details><button type="button" class="line reset">${t.form.reset}</button></div></div></section>
${aside(1.13, 1.6, t.form.week, ' data-day')}
${aside(1.64, 1.96, t.form.dip)}
<section class="scene" id="glaze" style="--hold: 1.1"><div class="stage">${still('glaze')}<div class="copy glazing"><div><h2>${t.glaze.title}</h2><p class="lead">${t.glaze.lead}</p></div>
<div class="bucket">${glazeRadios(c, 'glaze')}<p class="hint">${t.glaze.hint}</p><ol class="outcomes">${t.glazes.tenmoku.outcomes.map((o, i) => `<li><button type="button" class="again" data-outcome="${i}" aria-pressed="false" disabled><i>${img(c, `glaze-tenmoku-${i}`, '', 640, 640)}</i><span data-out="${i}">${o}</span></button></li>`).join('')}</ol></div></div></div></section>
${aside(2.12, 2.96, t.place.load)}
<section class="scene" id="place" style="--hold: .9"><div class="stage">${still('place')}<p class="tag mine" aria-hidden="true">${t.place.yours}</p><p class="tag mine who" aria-hidden="true"></p><div class="copy sheet dark placing">
<h2 data-place-title>${t.place.title}</h2><p class="lead">${t.place.lead}</p><p class="left" data-left>${first ? t.place.left(t.date(dateOf(first)), freeIn(first)) : ''}</p>
<div class="plan" data-plan></div><p class="says" role="status"><span data-says>${t.place.none}</span></p><p class="key"><span><i class="k-free"></i>${t.place.free}</span><span><i class="k-taken"></i>${t.place.taken}</span><span><i class="k-yours"></i>${t.place.yours}</span></p></div></div></section>
${aside(3.15, 3.88, t.place.night)}
<section class="scene" id="quartz" style="--hold: .7; --pass: 1"><div class="stage">${still('quartz')}<div class="copy plate dark"><h2>${t.quartz.title}</h2><p>${t.quartz.lead}</p></div></div></section>
${aside(4.06, 4.455, t.quartz.red)}
${aside(4.46, 4.94, t.quartz.melt)}
<section class="scene" id="cone" style="--hold: 1.5; --pass: .6"><div class="stage">${still('cone')}<div class="copy plate dark"><h2>${t.cone.title}</h2><p>${t.cone.lead}</p><p class="wide-only">${t.cone.note}</p></div></div></section>
${aside(5.12, 5.95, t.cone.shut)}
<section class="scene" id="cooling" style="--hold: .7; --pass: 2.2"><div class="stage">${still('cooling')}<div class="copy sheet dark cool"><h2>${t.cooling.title}</h2><p class="lead">${t.cooling.lead}</p>
<dl><div><dt>${t.cooling.facts.price}</dt><dd data-fact="price">${t.cooling.price(t.forms.jar.name, t.money(150))}</dd></div><div><dt>${t.cooling.facts.deposit}</dt><dd data-fact="deposit">${t.cooling.deposit(t.money(45))}</dd></div><div><dt>${t.cooling.facts.delivery}</dt><dd>${t.cooling.delivery}</dd></div><div><dt>${t.cooling.facts.oven}</dt><dd>${t.cooling.oven}</dd></div><div><dt>${t.cooling.facts.cracks}</dt><dd>${t.cooling.cracks}</dd></div></dl></div></div></section>
${aside(6.045, 6.65, t.cooling.morning)}
${aside(6.66, 6.975, t.cooling.warm)}
<p class="tag mine here" aria-hidden="true">${t.place.yours}</p>
<section class="scene" id="open" style="--hold: .9"><div class="stage">${still('open')}<div class="copy sheet pale final"><h2 data-count><b data-days>${left.days}</b> <span data-until>${t.open.until(left.days, left.hours)}</span></h2>
<p class="lead" data-yours>${t.open.yours(t.forms.jar.name, t.glazes.tenmoku.name)} ${t.open.pick}</p><p class="act">${cta(c)}</p><p class="more"><a class="line" href="${link(c, 'unloaded')}">${t.open.last}</a><button type="button" class="line listen">${t.open.listen}</button></p></div></div></section>
</main>`;
}
