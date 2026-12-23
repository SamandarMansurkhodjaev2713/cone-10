import { nearest, freeIn, dateOf, PLACES, shelfOf } from '../state/calendar';
import { isGlaze, isKind } from '../state/forms';
import {
  calendar,
  deposit,
  firing,
  onPiece,
  piece,
  price,
  setFiring,
  setGlaze,
  setKind,
  setPlace,
} from '../state/piece';
import { sizes } from '../gl/clay';
import { $, $$, need, put, root, still, t } from './copy';
import { placeName } from './facts';

export function orderPage(): void {
  const form = $<HTMLFormElement>('form.order');
  const done = $('.done');
  if (!form || !done) return;
  const kind = need<HTMLSelectElement>('#o-kind');
  const glaze = need<HTMLSelectElement>('#o-glaze');
  const load = need<HTMLSelectElement>('#o-firing');
  const place = need<HTMLSelectElement>('#o-place');
  const name = need<HTMLInputElement>('#o-name');
  const email = need<HTMLInputElement>('#o-email');
  const submit = need<HTMLButtonElement>('button[type="submit"]');
  const near = need('.near');
  const full = need('.full');

  const fill = () => {
    root.dataset['glaze'] = piece.glaze;
    kind.value = piece.kind;
    glaze.value = piece.glaze;
    load.replaceChildren(
      ...calendar.map((f, i) => new Option(t.order.left(t.date(dateOf(f)), freeIn(f)), String(i))),
    );
    load.value = String(piece.firing);
    const f = firing();
    place.replaceChildren(
      new Option(t.order.choose, ''),
      ...[...Array(PLACES).keys()]
        .filter((i) => !f.load[i])
        .map((i) => new Option(placeName(i), String(i))),
    );
    place.value = piece.place === null ? '' : String(piece.place);
    const rows: [string, string][] = [
      [
        `${t.forms[piece.kind].name}, ${t.glazes[piece.glaze].name.toLowerCase()}`,
        t.money(price()),
      ],
      [t.order.now, t.money(deposit())],
      [t.order.later, t.order.rest(t.money(price() - deposit()))],
    ];
    $('.sum tbody', form)?.replaceChildren(
      ...rows.map(([a, b]) => {
        const tr = document.createElement('tr');
        const th = Object.assign(document.createElement('th'), { scope: 'row', textContent: a });
        tr.append(th, Object.assign(document.createElement('td'), { textContent: b }));
        return tr;
      }),
    );
    if (!submit.disabled)
      put('form.order button[type="submit"] span', t.order.pay(t.money(deposit())));
    const s = sizes(piece.clay);
    put('[data-size]', t.order.size(Math.round(s.height * 100), Math.round(s.belly * 100)));
  };
  fill();
  onPiece(fill);
  kind.addEventListener('change', () => isKind(kind.value) && setKind(kind.value));
  glaze.addEventListener('change', () => isGlaze(glaze.value) && setGlaze(glaze.value));
  load.addEventListener('change', () => {
    full.replaceChildren();
    setFiring(Number(load.value));
  });
  place.addEventListener('change', () => {
    setPlace(place.value === '' ? null : Number(place.value));
    say(place, '');
    near.replaceChildren();
  });

  const say = (field: HTMLElement, text: string) => {
    put(`#${field.id}-e`, text);
    if (text) field.setAttribute('aria-invalid', 'true');
    else field.removeAttribute('aria-invalid');
  };
  for (const f of [name, email]) f.addEventListener('input', () => say(f, ''));
  const lineButton = (text: string, act: () => void) => {
    const b = Object.assign(document.createElement('button'), {
      type: 'button',
      className: 'line',
      textContent: text,
    });
    b.addEventListener('click', act);
    return b;
  };

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (submit.getAttribute('aria-busy') === 'true') return;
    near.replaceChildren();
    say(place, piece.place === null ? t.order.errPlace : '');
    say(name, name.value.trim() ? '' : t.order.errName);
    say(email, /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim()) ? '' : t.order.errEmail);
    const wrong = $<HTMLElement>('[aria-invalid="true"]', form);
    if (wrong) {
      wrong.focus();
      return;
    }
    submit.setAttribute('aria-busy', 'true');
    put('form.order button[type="submit"] span', t.order.paying);
    setTimeout(answer, still.matches ? 0 : 1400);
  });

  const answer = () => {
    submit.removeAttribute('aria-busy');
    put('form.order button[type="submit"] span', t.order.pay(t.money(deposit())));
    const race = need<HTMLInputElement>('#d-race');
    const noRoom = need<HTMLInputElement>('#d-full');
    const f = firing();
    const guest = { who: 'JK', kind: 'vase', glaze: 'celadon', seed: 1 } as const;
    if (noRoom.checked) {
      noRoom.checked = false;
      f.load = f.load.map((g) => g ?? guest);
      const next = Math.min(calendar.length - 1, piece.firing + 1);
      setPlace(null);
      const p = document.createElement('p');
      p.textContent = t.order.fullText(t.dateShort(dateOf(calendar[next] ?? firing())));
      const move = lineButton(t.order.fullMove, () => {
        full.replaceChildren();
        setFiring(next);
        place.focus();
      });
      full.replaceChildren(p, move);
      move.focus();
      return;
    }
    const mine = piece.place;
    if (mine === null) return;
    if (race.checked) {
      race.checked = false;
      f.load[mine] = guest;
      const two = nearest(f, mine);
      setPlace(null);
      say(place, t.order.errTaken);
      near.replaceChildren(
        ...two.map((id) =>
          lineButton(placeName(id), () => {
            setPlace(id);
            say(place, '');
            near.replaceChildren();
            submit.focus();
          }),
        ),
      );
      near.querySelector('button')?.focus();
      return;
    }
    put('.done h2', t.order.done(t.forms[piece.kind].name, shelfOf(mine)));
    put('.done-text', t.order.doneText(t.date(dateOf(f, 2))));
    form.hidden = true;
    done.hidden = false;
    scrollTo({ top: 0, behavior: 'instant' });
    done.focus({ preventScroll: true });
  };
  $('[data-change]')?.addEventListener('click', () => {
    done.hidden = true;
    form.hidden = false;
    kind.focus();
  });
  $('[data-another]')?.addEventListener('click', () => {
    setPlace(null);
    setKind(piece.kind);
    location.href = '../#form';
  });

  const canvas = $<HTMLCanvasElement>('.preview canvas');
  if (canvas && root.classList.contains('gl'))
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        void import('../gl/portrait').then(({ Portrait }) => {
          const p = new Portrait(canvas);
          const draw = () => p.piece();
          draw();
          onPiece(draw);
          addEventListener('resize', draw);
        });
      }),
    );
  $$('.preview .still').forEach((s) => (s.hidden = root.classList.contains('gl')));
}
