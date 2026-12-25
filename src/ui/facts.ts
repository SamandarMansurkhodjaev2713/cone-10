import {
  dateOf,
  freeIn,
  PLACES,
  suggested,
  untilOpen,
  numberOf,
  shelfOf,
  byBurner,
  onTop,
} from '../state/calendar';
import { cardWhere, pin } from './card';
import {
  calendar,
  deposit,
  firing,
  held,
  onPiece,
  piece,
  price,
  setPlace,
  why,
} from '../state/piece';
import { still, $, $$, onLang, put, root, t } from './copy';

/** Shelf and number alone, for lines that go on to say what the place does. */
const spot = (id: number) => t.held.where(shelfOf(id), numberOf(id));
export const placeName = (id: number) =>
  t.place.name(shelfOf(id), numberOf(id), byBurner(id), onTop(id));

/** Every number that depends on today or on the piece. The build wrote the same ones for its own day. */
export function facts(): void {
  const all = () => {
    const now = Date.now();
    const f = firing();
    const first = calendar[0];
    root.dataset['glaze'] = piece.glaze;
    root.classList.toggle('touched', piece.touched);
    const kind = t.forms[piece.kind].name;
    const card = held();
    const lit = t.date(dateOf(f));
    if (first)
      put('[data-next]', card ? t.held.next(lit) : t.next(t.date(dateOf(first)), freeIn(first)));
    put('[data-left]', card ? t.held.move(lit) : t.place.left(lit, freeIn(f)));
    put('[data-place-title]', card ? t.held.place : t.place.title);
    // What has been bought is not offered again: the same button now opens the card.
    put('[data-cta]', card ? t.held.cta : t.cta);
    put('[data-go]', card ? t.held.nav : t.nav.order);
    pin();
    put('[data-kind]', piece.touched ? t.form.yours(kind) : kind);
    put('[data-price]', t.money(price()));
    put('[data-fact="price"]', t.cooling.price(kind, t.money(price())));
    put(
      '[data-fact="deposit"]',
      card ? t.held.deposit(t.money(card.paid)) : t.cooling.deposit(t.money(deposit())),
    );
    const left = untilOpen(f, now);
    put('[data-days]', String(left.days));
    put('[data-until]', f.opens > now ? t.open.until(left.days, left.hours) : t.open.now);
    put(
      '[data-yours]',
      `${t.open.yours(piece.touched ? t.form.yours(kind) : kind, t.glazes[piece.glaze].name)} ${piece.place === null ? t.open.pick : t.place.chosen(spot(piece.place)) + ' ' + t.place.why[why(piece.place)]}`,
    );
    const glazed = t.glazes[piece.glaze].name;
    put(
      '[data-mine-now]',
      card
        ? t.held.mine(kind, glazed, cardWhere(card))
        : t.footer.mine(kind, glazed, t.money(price())),
    );
    t.glazes[piece.glaze].outcomes.forEach((o, i) => {
      put(`[data-out="${i}"]`, o);
      const shot = $<HTMLImageElement>(`[data-outcome="${i}"] img`);
      const src = shot?.src.replace(/glaze-\w+-/, `glaze-${piece.glaze}-`);
      if (shot && src && shot.src !== src) shot.src = src;
    });
    for (const r of $$<HTMLInputElement>('input[name="kind"]')) r.checked = r.value === piece.kind;
    for (const r of $$<HTMLInputElement>('input[name="glaze"]'))
      r.checked = r.value === piece.glaze;
  };
  const dates = () => {
    $('[data-dates]')?.replaceChildren(
      ...calendar
        .slice(0, 3)
        .map((f) =>
          Object.assign(document.createElement('li'), { textContent: t.dateShort(dateOf(f)) }),
        ),
    );
    $$('[data-table] tbody tr').forEach((tr, i) => {
      const f = calendar[i];
      if (!f) return;
      const cells = [
        t.dateShort(dateOf(f)),
        `${t.dateShort(dateOf(f, 2))}, 18:00`,
        t.kilnPage.of(freeIn(f)),
      ];
      [...tr.children].forEach((c, k) => (c.textContent = cells[k] ?? ''));
    });
  };
  dates();
  all();
  onPiece(all);
  onLang(() => {
    dates();
    all();
  });
  setInterval(all, 60_000);
}

/** The plan of the kiln: 42 buttons, one tab stop, arrows walk the shelves. */
export function plan(point: (id: number) => void): void {
  const box = $('[data-plan]');
  if (!box) return;
  const says = (id: number | null) => {
    const f = firing();
    if (id === null)
      return piece.place === null
        ? t.place.none
        : `${t.place.chosen(spot(piece.place))} ${t.place.why[why(piece.place)]}`;
    const guest = f.load[id];
    return guest
      ? `${placeName(id)}, ${t.place.state(guest.who)}.`
      : `${spot(id)}, ${t.place.state(id === piece.place ? 'yours' : 'free')}. ${t.place.why[why(id)]}`;
  };
  let focus = 14;
  const paint = () => {
    const f = firing();
    const had = box.contains(document.activeElement);
    if (piece.place !== null) focus = piece.place;
    const maybe = piece.place === null ? suggested(f) : -1;
    put('.mine:not(.who, .here)', piece.place === null ? t.place.maybe : t.place.yours);
    box.replaceChildren(
      ...[2, 1, 0].map((s) => {
        const row = document.createElement('div');
        row.className = 'shelf-row';
        row.setAttribute('role', 'group');
        row.setAttribute('aria-label', t.place.shelf(s + 1));
        const cells = [1, 0]
          .flatMap((back) => [0, 1, 2, 3, 4, 5, 6].map((c) => s * 14 + back * 7 + c))
          .map((id) => {
            const guest = f.load[id];
            const mine = piece.place === id;
            return `<button type="button" data-id="${id}" tabindex="${id === focus ? 0 : -1}" aria-pressed="${mine}"${guest ? ' data-taken aria-disabled="true"' : id === maybe ? ' data-maybe' : ''} aria-label="${placeName(id)}, ${t.place.state(guest ? guest.who : mine ? 'yours' : 'free')}"><i aria-hidden="true">${guest ? guest.who : ''}</i></button>`;
          });
        row.innerHTML = `<b aria-hidden="true">${t.place.shelf(s + 1)}</b><div>${cells.join('')}</div>`;
        return row;
      }),
    );
    if (had) $<HTMLButtonElement>(`[data-id="${focus}"]`, box)?.focus({ preventScroll: true });
    put('[data-says]', says(null));
    // The line under the plan keeps the height of its longest answer, or the plan would move away from
    // under the finger that is pressing it.
    const long = Array.from({ length: PLACES }, (_, id) => says(id)).concat(t.place.none);
    const line = $('[data-says]')?.parentElement;
    if (line) line.dataset['long'] = long.reduce((a, b) => (b.length > a.length ? b : a));
  };
  const idOf = (e: Event) => {
    const b = (e.target as Element).closest<HTMLElement>('[data-id]');
    return b ? Number(b.dataset['id']) : null;
  };
  box.addEventListener('click', (e) => {
    const id = idOf(e);
    if (id === null) return;
    focus = id;
    choose(id);
    put('[data-says]', says(id));
    if (!taken(id) || still.matches) return;
    // Somebody else's pot stands there, and it does not give way.
    $(`[data-id="${id}"] i`, box)?.animate(
      [0, -4, 3, -2, 0].map((x) => ({ transform: `translateX(${x}px)` })),
      { duration: 260 },
    );
  });
  for (const kind of ['pointerover', 'focusin'] as const)
    box.addEventListener(kind, (e) => {
      const id = idOf(e);
      if (id === null) return;
      point(id);
      put('[data-says]', says(id));
    });
  box.addEventListener('pointerleave', () => {
    point(-1);
    put('[data-says]', says(null));
  });
  box.addEventListener('keydown', (e) => {
    const id = idOf(e);
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[
      e.key
    ];
    if (id === null || !step) return;
    e.preventDefault();
    const row = Math.floor(id / 7) + (step[1] ?? 0);
    const col = (id % 7) + (step[0] ?? 0);
    if (row < 0 || row * 7 >= PLACES || col < 0 || col > 6) return;
    focus = row * 7 + col;
    for (const b of $$<HTMLButtonElement>('[data-id]', box)) b.tabIndex = -1;
    const next = $<HTMLButtonElement>(`[data-id="${focus}"]`, box);
    if (next) {
      next.tabIndex = 0;
      next.focus({ preventScroll: true });
    }
  });
  paint();
  onPiece((what) => (what === 'place' || what === 'load') && paint());
  onLang(paint);
}

export const taken = (id: number) => Boolean(firing().load[id]);
/** "free", or "taken" and by whom. */
export const stateOf = (id: number) => t.place.state(firing().load[id]?.who ?? 'free');

export function choose(id: number): void {
  if (taken(id)) return;
  setPlace(piece.place === id ? null : id);
}
