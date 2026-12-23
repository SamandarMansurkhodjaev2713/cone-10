import { dateOf, freeIn, untilOpen } from '../state/calendar';
import { FORMS } from '../state/forms';
import { calendar } from './built';
import { type Ctx, cta, footer, glazeRadios, link, nextLine } from './parts';

export const outline = (id: string) => {
  const f = FORMS.find((x) => x.id === id);
  if (!f) return '';
  const h = Math.max(...f.outline.map((p) => p[1]));
  const w = Math.max(...f.outline.map((p) => p[0]));
  const k = 30 / Math.max(w * 1.05, h * 0.62);
  const right = f.outline.map(([r, z]) => `${(40 + r * k).toFixed(1)} ${(58 - z * k).toFixed(1)}`);
  const left = f.outline
    .map(([r, z]) => `${(40 - r * k).toFixed(1)} ${(58 - z * k).toFixed(1)}`)
    .reverse();
  return `M${right.join('L')}L${left.join('L')}Z`;
};

export function home(c: Ctx): string {
  const { t } = c;
  const first = calendar[0];
  const left = first ? untilOpen(first, Date.now()) : { days: 0, hours: 0 };
  const still = (s: string) => `<div class="still still-${s}" aria-hidden="true"></div>`;
  const stop = (id: string, deg: string, name: string) =>
    `<li><a href="#${id}"><b>${deg}</b> <span>${name}</span></a></li>`;
  const size = (id: 'height' | 'belly' | 'rim') =>
    `<label class="size"><span>${t.form[id]}</span><output for="s-${id}"></output><input type="range" id="s-${id}" data-size="${id}" min="0" max="100" step="1"></label>`;
  return `<canvas class="world" aria-hidden="true"></canvas>
<nav class="scale" aria-label="${t.nav.curve}"><ol>${stop('clay', '20°', t.stops.clay)}${stop('place', '60°', t.stops.place)}${stop('quartz', '573°', t.stops.quartz)}${stop('glaze', '1060°', t.stops.glaze)}${stop('cone', '1285°', t.stops.cone)}${stop('cooling', t.hours, t.stops.cooling)}${stop('open', '20°', t.stops.open)}</ol><i class="mercury"></i></nav>
<main>
<section class="scene" id="clay" data-hold=".35"><div class="stage">${still('clay')}<div class="copy hero">
<h1>${t.hero.title}</h1><p class="lead">${t.hero.lead}</p><p class="act">${cta(c)}</p></div><p class="tag touch" aria-hidden="true">${t.hero.touch}</p><p class="tag next" data-next>${nextLine(c)}</p></div></section>
<section class="scene" id="form" data-hold=".9"><div class="stage">${still('form')}<div class="pull" aria-hidden="true"></div><p class="tag wall" role="status"></p><div class="copy sheet pale form">
<h2>${t.form.title}</h2><p class="lead wide-only">${t.form.lead}</p><p class="lead phone-only">${t.form.leadPhone}</p>
<p class="picked"><b data-kind></b> <span data-price></span></p>
<fieldset class="kinds"><legend>${t.form.pick}</legend>${FORMS.map((f) => `<label><input type="radio" name="kind" value="${f.id}"${f.id === 'jar' ? ' checked' : ''}><svg viewBox="4 2 72 60" aria-hidden="true"><path d="${outline(f.id)}"/></svg><span>${t.forms[f.id].name}</span></label>`).join('')}</fieldset>
<details class="sizes"><summary>${t.form.sizes}</summary>${size('height')}${size('belly')}${size('rim')}</details><button type="button" class="line reset">${t.form.reset}</button></div></div></section>
<section class="scene" id="place" data-hold=".9"><div class="stage">${still('place')}<p class="tag mine" aria-hidden="true">${t.place.yours}</p><div class="copy sheet dark placing">
<h2>${t.place.title}</h2><p class="lead">${t.place.lead}</p><p class="left" data-left>${first ? t.place.left(t.date(dateOf(first)), freeIn(first)) : ''}</p>
<div class="plan" data-plan></div><p class="says" role="status" data-says>${t.place.none}</p><p class="key"><span><i class="k-free"></i>${t.place.free}</span><span><i class="k-taken"></i>${t.place.taken}</span><span><i class="k-yours"></i>${t.place.yours}</span></p></div></div></section>
<section class="scene" id="quartz" data-hold=".7"><div class="stage">${still('quartz')}<div class="copy plate dark"><h2>${t.quartz.title}</h2><p>${t.quartz.lead}</p></div></div></section>
<section class="scene" id="glaze" data-hold=".9"><div class="stage">${still('glaze')}<div class="copy glazing"><h2>${t.glaze.title}</h2><p class="lead">${t.glaze.lead}</p>${glazeRadios(c, 'glaze')}</div>
<ol class="outcomes">${t.glazes.tenmoku.outcomes.map((o, i) => `<li><button type="button" class="again" data-outcome="${i}" aria-pressed="${i === 0}">${i + 1}</button><span data-out="${i}">${o}</span></li>`).join('')}</ol></div></section>
<section class="scene" id="cone" data-hold="1.5"><div class="stage">${still('cone')}<div class="copy plate dark"><h2>${t.cone.title}</h2><p>${t.cone.lead}</p><p class="wide-only">${t.cone.note}</p></div></div></section>
<section class="scene" id="cooling" data-hold=".7"><div class="stage">${still('cooling')}<div class="copy sheet dark cool"><h2>${t.cooling.title}</h2><p class="lead">${t.cooling.lead}</p>
<dl><div><dt>${t.cooling.facts.price}</dt><dd data-fact="price">${t.cooling.price(t.forms.jar.name, t.money(150))}</dd></div><div><dt>${t.cooling.facts.deposit}</dt><dd data-fact="deposit">${t.cooling.deposit(t.money(45))}</dd></div><div><dt>${t.cooling.facts.delivery}</dt><dd>${t.cooling.delivery}</dd></div><div><dt>${t.cooling.facts.oven}</dt><dd>${t.cooling.oven}</dd></div><div><dt>${t.cooling.facts.cracks}</dt><dd>${t.cooling.cracks}</dd></div></dl></div></div></section>
<section class="scene" id="open" data-hold=".5"><div class="stage">${still('open')}<div class="copy sheet pale final"><h2 data-count><b data-days>${left.days}</b> <span data-until>${t.open.until(left.days, left.hours)}</span></h2>
<p class="lead" data-yours>${t.open.yours(t.forms.jar.name, t.glazes.tenmoku.name)} ${t.open.pick}</p><p class="act">${cta(c)}</p><p class="more"><a class="line" href="${link(c, 'unloaded')}">${t.open.last}</a><button type="button" class="line sound listen" aria-pressed="false">${t.open.listen}</button></p></div></div></section>
</main>${footer(c)}`;
}
