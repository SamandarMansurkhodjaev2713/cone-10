import { sound } from './sound';
import { nearest, freeIn, dateOf, PLACES, shelfOf } from '../state/calendar';
import { isGlaze, isKind } from '../state/forms';
import {
  another,
  calendar,
  deposit,
  firing,
  held,
  hold,
  onPiece,
  piece,
  price,
  setFiring,
  setGlaze,
  setKind,
  setPlace,
} from '../state/piece';
import { sizes } from '../gl/clay';
import { $, $$, need, onLang, put, root, still, t } from './copy';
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

  /** What the button does: takes a deposit once, and after that only writes the card again. */
  const press = () => (held() ? t.held.save : t.order.pay(t.money(deposit())));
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
    const card = held();
    const rows: [string, string][] = [
      [
        `${t.forms[piece.kind].name}, ${t.glazes[piece.glaze].name.toLowerCase()}`,
        t.money(price()),
      ],
      card ? [t.held.paid, t.money(card.paid)] : [t.order.now, t.money(deposit())],
      [t.order.later, t.order.rest(t.money(price() - (card?.paid ?? deposit())))],
    ];
    $('.sum tbody', form)?.replaceChildren(
      ...rows.map(([a, b]) => {
        const tr = document.createElement('tr');
        const th = Object.assign(document.createElement('th'), { scope: 'row', textContent: a });
        tr.append(th, Object.assign(document.createElement('td'), { textContent: b }));
        return tr;
      }),
    );
    put('form.order button[type="submit"] span', press());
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
    say(place, null);
    near.replaceChildren();
  });

  /** What stands on the page now, so that it can be said again in the other language. */
  const said = new Map<HTMLElement, () => string>();
  const say = (field: HTMLElement, words: (() => string) | null) => {
    const text = words?.() ?? '';
    if (words) said.set(field, words);
    else said.delete(field);
    put(`#${field.id}-e`, text);
    if (text) field.setAttribute('aria-invalid', 'true');
    else field.removeAttribute('aria-invalid');
  };
  // Wrong answers craze the glaze on the button; it heals as soon as one of them is put right.
  const glazeState = (s: 'crazed' | 'done' | null) => {
    if (s) submit.dataset['state'] = s;
    else delete submit.dataset['state'];
  };
  form.addEventListener('input', () => glazeState(null));
  for (const f of [name, email]) f.addEventListener('input', () => say(f, null));
  const lines = new WeakMap<Element, () => string>();
  const lineButton = (text: () => string, act: () => void) => {
    const b = Object.assign(document.createElement('button'), {
      type: 'button',
      className: 'line',
      textContent: text(),
    });
    lines.set(b, text);
    b.addEventListener('click', act);
    return b;
  };

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (submit.getAttribute('aria-busy') === 'true') return;
    near.replaceChildren();
    say(place, piece.place === null ? () => t.order.errPlace : null);
    if (!held()) {
      say(name, name.value.trim() ? null : () => t.order.errName);
      const reachable = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim());
      say(
        email,
        reachable ? null : () => (email.value.trim() ? t.order.errAddress : t.order.errEmail),
      );
    }
    const wrong = $<HTMLElement>('[aria-invalid="true"]', form);
    if (wrong) {
      glazeState('crazed');
      sound.dull();
      wrong.focus();
      return;
    }
    glazeState(null);
    if (held()) {
      finish(false);
      return;
    }
    submit.setAttribute('aria-busy', 'true');
    put('form.order button[type="submit"] span', t.order.paying);
    setTimeout(answer, still.matches ? 0 : 1400);
  });

  const answer = () => {
    submit.removeAttribute('aria-busy');
    put('form.order button[type="submit"] span', press());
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
      const words = () => t.order.fullText(t.dateShort(dateOf(calendar[next] ?? firing())));
      p.textContent = words();
      lines.set(p, words);
      const move = lineButton(
        () => t.order.fullMove,
        () => {
          full.replaceChildren();
          setFiring(next);
          place.focus();
        },
      );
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
      glazeState('crazed');
      sound.dull();
      say(place, () => t.order.errTaken);
      near.replaceChildren(
        ...two.map((id) =>
          lineButton(
            () => placeName(id),
            () => {
              setPlace(id);
              say(place, null);
              glazeState(null);
              near.replaceChildren();
              submit.focus();
            },
          ),
        ),
      );
      near.querySelector('button')?.focus();
      return;
    }
    root.classList.add('paying');
    hold(name.value);
    finish(true);
  };
  /** The tile is out of the kiln: a moment to see it before the page changes. */
  const finish = (paid: boolean) => {
    glazeState('done');
    sound.whole();
    put('form.order button[type="submit"] span', t.order.yours);
    setTimeout(
      () => {
        show(paid);
        glazeState(null);
        fill();
        scrollTo({ top: 0, behavior: 'instant' });
        done.focus({ preventScroll: true });
      },
      still.matches ? 0 : 750,
    );
  };
  /** The card in place of the form. The receipt is spoken of once, right after it was paid. */
  const show = (paid: boolean) => {
    need('.done-note').hidden = !paid;
    form.hidden = true;
    done.hidden = false;
    root.classList.remove('rewriting', 'paying');
    thank();
  };
  const thank = () => {
    const card = held();
    put('[data-order-title]', card && !done.hidden ? t.held.title : t.order.title);
    if (!card) return;
    put('.done h2', t.order.done(t.forms[card.kind].name, shelfOf(card.place)));
    put('.done-text', t.order.doneText(t.date(dateOf(firing(), 2))));
  };
  onLang(() => {
    fill();
    for (const [field, words] of [...said]) say(field, words);
    for (const e of [...near.children, ...full.children]) {
      const words = lines.get(e);
      if (words) e.textContent = words();
    }
    if (submit.getAttribute('aria-busy') === 'true')
      put('form.order button[type="submit"] span', t.order.paying);
    thank();
  });
  $('[data-change]')?.addEventListener('click', () => {
    done.hidden = true;
    form.hidden = false;
    root.classList.add('rewriting');
    thank();
    kind.focus();
  });
  $('[data-another]')?.addEventListener('click', () => {
    another();
    location.href = '../#form';
  });

  // Whoever comes back finds the card, not the same offer again.
  if (held()) show(false);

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
