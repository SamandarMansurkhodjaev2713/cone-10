import { dateOf, freeIn } from '../state/calendar';
import { FORMS, GLAZES } from '../state/forms';
import { calendar } from './built';
import { type Ctx, footer, link, coat } from './parts';

const img = (c: Ctx, name: string, alt: string, w: number, h: number, eager = false) =>
  `<img src="${c.root}stills/${name}.webp" width="${w}" height="${h}" alt="${alt}"${eager ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async">`;
const DRESS = {
  cup: 'celadon',
  tea: 'shino',
  bowl: 'tenmoku',
  plate: 'ash',
  vase: 'celadon',
  bottle: 'iron',
  jar: 'shino',
  jug: 'tenmoku',
} as const;

export function formsPage(c: Ctx): string {
  const { t } = c;
  return `<main class="page"><h1>${t.formsPage.title}</h1><p class="lead">${t.formsPage.lead}</p>
<ul class="ware">${FORMS.map((f, i) => `<li><button type="button" class="set" data-use-kind="${f.id}">${img(c, `form-${f.id}`, t.formsPage.alt(t.forms[f.id].name, t.glazes[DRESS[f.id]].name), 800, 800, i < 2)}</button><h2>${t.forms[f.id].name} <b>${t.money(f.price)}</b></h2><p>${t.forms[f.id].note}</p><button type="button" class="line" data-use-kind="${f.id}">${t.formsPage.use}</button></li>`).join('')}</ul></main>${footer(c)}`;
}

export function glazesPage(c: Ctx): string {
  const { t } = c;
  return `<main class="page"><h1>${t.glazesPage.title}</h1><p class="lead">${t.glazesPage.lead}</p>
<ul class="buckets">${GLAZES.map((g, i) => `<li><h2>${t.glazes[g].name}</h2><div class="three" role="group" tabindex="0" aria-label="${t.glazes[g].name}">${t.glazes[g].outcomes.map((o, k) => `<figure>${img(c, `glaze-${g}-${k}`, t.glazesPage.alt(t.glazes[g].name, o), 640, 640, i === 0)}<figcaption>${o}</figcaption></figure>`).join('')}</div><button type="button" class="line" data-use-glaze="${g}">${t.glazesPage.use(t.glazes[g].name)}</button></li>`).join('')}</ul></main>${footer(c)}`;
}

export function kilnPage(c: Ctx): string {
  const { t } = c;
  const k = t.kilnPage;
  return `<main class="page ember"><h1>${k.title}</h1><figure class="hot">${img(c, 'kiln-hot', k.alt, 1600, 1000, true)}<figcaption>${k.figure}</figcaption></figure>
<div class="two"><section><h2>${k.where}</h2><p>${k.where1}</p><p>${k.where2}</p><p><a class="line" href="${link(c, 'home', '#place')}">${k.choose}</a></p></section><section><h2>${k.table}</h2><table data-table><thead><tr><th scope="col">${k.friday}</th><th scope="col">${k.opens}</th><th scope="col">${k.free}</th></tr></thead><tbody>${calendar.map((f) => `<tr><th scope="row">${t.dateShort(dateOf(f))}</th><td>${t.dateShort(dateOf(f, 2))}, 18:00</td><td>${k.of(freeIn(f))}</td></tr>`).join('')}</tbody></table></section></div>
<div class="two cones"><figure class="hot">${img(c, 'cones', k.conesAlt, 1200, 900)}</figure><section><h2>${k.why}</h2><p>${k.whyText}</p><p>${t.cone.note}</p></section></div></main>${footer(c)}`;
}

export function unloadedPage(c: Ctx): string {
  const { t } = c;
  return `<main class="page"><h1>${t.unloadedPage.title}</h1><p class="lead">${t.unloadedPage.lead}</p>
<div class="shelfful">${t.unloadedPage.items.map((u, i) => `<figure>${img(c, `out-${i}`, `${u.name}.`, 800, 800, i < 2)}<figcaption><b>${u.name}</b> ${u.text}</figcaption></figure>`).join('')}</div></main>${footer(c)}`;
}

export function orderPage(c: Ctx): string {
  const { t } = c;
  const o = t.order;
  const err = (id: string) => `<p class="err" id="${id}-e" role="alert"></p>`;
  return `<main class="page ordering"><h1>${o.title}</h1><div class="desk"><form class="order" novalidate><p class="demo">${o.demo}</p><div class="full" role="status"></div>
<div class="field"><label for="o-kind">${o.form}</label><select id="o-kind">${FORMS.map((f) => `<option value="${f.id}">${o.option(t.forms[f.id].name, t.money(f.price))}</option>`).join('')}</select></div>
<div class="field"><label for="o-glaze">${o.glaze}</label><select id="o-glaze">${GLAZES.map((g) => `<option value="${g}">${t.glazes[g].name}</option>`).join('')}</select></div>
<div class="field"><label for="o-firing">${o.firing}</label><select id="o-firing">${calendar.map((f, i) => `<option value="${i}">${o.left(t.date(dateOf(f)), freeIn(f))}</option>`).join('')}</select></div>
<div class="field"><label for="o-place">${o.place}</label><select id="o-place" aria-describedby="o-place-e"><option value="">${o.choose}</option></select>${err('o-place')}<p class="near"></p></div>
<div class="field"><label for="o-name">${o.name}</label><input id="o-name" autocomplete="name" aria-describedby="o-name-e">${err('o-name')}</div>
<div class="field"><label for="o-email">${o.email}</label><input id="o-email" type="email" autocomplete="email" inputmode="email" aria-describedby="o-email-e">${err('o-email')}</div>
<table class="sum"><tbody></tbody></table><button type="submit" class="glazed"><span>${t.cta}</span>${coat}</button><p class="demo under">${o.demo}</p>
<details><summary>${o.controls}</summary><label class="check"><input type="checkbox" id="d-race"> ${o.race}</label><label class="check"><input type="checkbox" id="d-full"> ${o.full}</label></details></form>
<div class="done" tabindex="-1" hidden><h2></h2><p class="done-text"></p><p>${o.doneNote}</p><p><button type="button" class="line" data-change>${o.change}</button> <button type="button" class="line" data-another>${o.another}</button></p></div>
<aside class="preview"><canvas aria-hidden="true"></canvas><div class="still still-order" aria-hidden="true"></div><p data-size></p><p><a class="line" href="${link(c, 'home', '#form')}">${o.reshape}</a></p></aside></div></main>${footer(c)}`;
}

export function lostPage(c: Ctx): string {
  const { t } = c;
  return `<main class="page lost"><div class="shard" aria-hidden="true">${img(c, 'shard', '', 1200, 900, true)}</div><h1>${t.lost.title}</h1><p class="lead">${t.lost.lead}</p><p><a class="glazed" href="${link(c, 'home')}"><span>${t.lost.back}</span>${coat}</a></p></main>${footer(c)}`;
}
