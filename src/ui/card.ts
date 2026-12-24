import { throwForm } from '../gl/clay';
import { calendar, type Card, cards, held, piece } from '../state/piece';
import { dateOf, numberOf, shelfOf } from '../state/calendar';
import { formOf } from '../state/forms';
import { $$, root, t } from './copy';

/** The very pot from the wheel, as a flat silhouette standing on the bottom of a 100 by 100 box. */
function silhouette(c: Card): string {
  const { r, z } = c === held() ? piece.clay : throwForm(formOf(c.kind));
  const k = 96 / Math.max(...z, ...Array.from(r, (x) => x * 2));
  const side = (s: number) =>
    Array.from(r, (x, i) => `${(50 + s * x * k).toFixed(1)} ${(98 - (z[i] ?? 0) * k).toFixed(1)}`);
  return `M${side(1).join('L')}L${side(-1).reverse().join('L')}Z`;
}
const el = (tag: string, name: string, text = '') =>
  Object.assign(document.createElement(tag), { className: name, textContent: text });

export const cardWhere = (c: Card) => t.held.where(shelfOf(c.place), numberOf(c.place));

function write(c: Card): HTMLElement {
  const here = root.dataset['page'] === 'order';
  const a = el(here ? 'div' : 'a', 'card');
  const where = cardWhere(c);
  if (a instanceof HTMLAnchorElement) {
    a.href = `${root.dataset['root'] ?? './'}${t.lang === 'ru' ? 'ru/' : ''}order/`;
    a.setAttribute('aria-label', t.held.label(c.who, where));
  }
  const pot = el('i', `card-pot sw-${c.glaze}`);
  const skin = el('i', '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="${silhouette(c)}"/></svg>`;
  skin.style.setProperty('--shape', `url("data:image/svg+xml,${encodeURIComponent(svg)}")`);
  pot.append(skin);
  const f = calendar.find((x) => x.day === c.day);
  const when = f ? t.held.when(t.dateShort(dateOf(f)), t.dateShort(dateOf(f, 2))) : '';
  a.append(
    pot,
    el('b', 'card-who', c.who),
    el('span', 'card-where', where),
    el('span', 'card-when', when),
  );
  return a;
}

/** Once a place is paid for, its card hangs on the first screen, by the last one and on the order page. */
export function pin(): void {
  const c = cards.at(-1);
  root.classList.toggle('held', piece.held);
  root.classList.toggle('carded', c !== undefined);
  for (const slot of $$('[data-card]')) {
    slot.hidden = !c;
    if (c) slot.replaceChildren(write(c));
  }
}
