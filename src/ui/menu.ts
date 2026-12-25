import glow from '../assets/glow.webp';
import shelf from '../assets/shelf.webp';
import wall from '../assets/wall.webp';
import wallSmall from '../assets/wall-s.webp';
import ware from '../assets/ware.webp';
import { sound } from './sound';
import { $, $$, onLang, root, still, t } from './copy';

/** From the press to the last shelf in the open, ms. Every link can be pressed from the first frame. */
const OPEN = 440;

/**
 * The spyhole. The eye goes up to the kiln door until the hole fills the view, and on the way the
 * brick that closes it is drawn out. One set of animations plays both ways, so it can be turned
 * back at any moment from wherever it is.
 */
export function menu(): void {
  const box = $('.menu');
  const spy = $<HTMLButtonElement>('.spy');
  const plug = $<HTMLButtonElement>('.plug');
  const door = $('.door');
  const eye = $('.eye');
  const lid = $('.lid');
  const glare = $('.glare');
  if (!box || !spy || !plug || !door || !eye || !lid || !glare) return;
  const behind = $$('main, .foot, .top, .scale');
  const cover = (on: boolean) => dispatchEvent(new CustomEvent('covered', { detail: on }));
  let moves: Animation[] = [];
  let open = false;

  /** Measured once per opening, before anything moves. */
  const build = () => {
    for (const m of moves) m.cancel();
    const from = spy.getBoundingClientRect();
    const to = eye.getBoundingClientRect();
    const small = Math.max(from.width / to.width, 0.04);
    const dx = from.x + from.width / 2 - (to.x + to.width / 2);
    const dy = from.y + from.height / 2 - (to.y + to.height / 2);
    door.style.transformOrigin = `${to.x + to.width / 2}px ${to.y + to.height / 2}px`;
    // Walking up to a wall is even in log scale: the last step looks as long as the first.
    const walk = Array.from({ length: 25 }, (_, i) => {
      const k = i / 24;
      // A step, not a creep: quick off the mark, soft at the wall.
      const e = 1 - (1 - k) ** 2.4 * (1 + 0.6 * k);
      const s = small ** (1 - e);
      const left = (1 - s) / (1 - small);
      return { transform: `translate(${dx * left}px, ${dy * left}px) scale(${s})` };
    });
    const timing = (duration: number, delay = 0, easing = 'linear') =>
      ({ duration, delay, easing, fill: 'both' }) as const;
    moves = [
      door.animate(walk, timing(OPEN * 0.84)),
      // Drawn towards us, turned in the hand, and let go.
      lid.animate(
        [
          { transform: 'none', easing: 'cubic-bezier(.5, 0, .6, 1)' },
          {
            transform: 'translateY(3%) scale(1.13) rotate(-1.2deg)',
            offset: 0.34,
            easing: 'cubic-bezier(.5, 0, 1, .8)',
          },
          { transform: 'translateY(190%) scale(1.3) rotate(-9deg)' },
        ],
        timing(OPEN * 0.94, OPEN * 0.06),
      ),
      // Eyes need a moment for the fire.
      glare.animate([{ opacity: 1 }, { opacity: 0 }], timing(OPEN * 0.6, OPEN * 0.4, 'ease-out')),
    ];
  };
  /** Runs a moment after the animations by the clock: an event that never comes would leave the door shut. */
  let clock = 0;
  let sleep = 0;
  const rest = () => {
    if (open) return cover(true);
    box.hidden = true;
    for (const m of moves) m.cancel();
    moves = [];
  };

  const set = (to: boolean) => {
    if (to === open) return;
    open = to;
    spy.setAttribute('aria-expanded', String(open));
    if (open && box.hidden) {
      box.hidden = false;
      build();
    }
    // Everything behind the door is put to sleep a moment later: done at once it would cost the first step.
    clearTimeout(sleep);
    root.style.overflow = open ? 'hidden' : '';
    const settle = () => {
      for (const e of behind) e.inert = open;
    };
    if (open) sleep = window.setTimeout(settle, OPEN * 0.6);
    else settle();
    cover(false);
    const gone = Number(moves[2]?.currentTime ?? 0);
    clearTimeout(clock);
    // Pressed twice before the first step: played backwards from nought it would start from the far end.
    if (!open && gone <= 0) rest();
    else {
      for (const m of moves) {
        m.updatePlaybackRate(still.matches ? (open ? 1000 : -1000) : open ? 1 : -1.2);
        m.play();
      }
      clock = window.setTimeout(rest, (still.matches ? 0 : open ? OPEN - gone : gone / 1.2) + 40);
    }
    setTimeout(() => sound.door(to));
    if (open) ($('nav a[aria-current]', box) ?? $('nav a', box))?.focus({ preventScroll: true });
    else spy.focus({ preventScroll: true });
  };
  // Hidden boxes do not load their pictures; the wall has to be there before the first step towards it.
  const ready = () => {
    for (const src of [
      matchMedia('(max-width: 720px)').matches ? wallSmall : wall,
      glow,
      shelf,
      ware,
    ]) {
      const i = new Image();
      i.src = src;
      void i.decode().catch(() => undefined);
    }
  };
  for (const kind of ['pointerenter', 'focus', 'touchstart'] as const)
    spy.addEventListener(kind, ready, { once: true, passive: true });
  setTimeout(ready, 7000);
  spy.addEventListener('click', () => set(true));
  plug.addEventListener('click', () => set(false));
  box.addEventListener('click', (e) => {
    const a = (e.target as Element).closest('a');
    if (!a && !(e.target as Element).closest('.hole, button')) set(false);
    // A link to the page we are already on only has to close the hole.
    if (a && a.pathname === location.pathname && a.origin === location.origin && !a.search) {
      e.preventDefault();
      set(false);
      scrollTo({ top: 0, behavior: 'instant' });
    }
  });
  addEventListener('keydown', (e) => {
    if (!open) return;
    if (e.key === 'Escape') set(false);
    if (e.key !== 'Tab') return;
    const stops = $$<HTMLElement>('a, button', box);
    const last = stops[stops.length - 1];
    const goal = e.shiftKey ? stops[0] : last;
    if (document.activeElement === goal) {
      e.preventDefault();
      (e.shiftKey ? last : stops[0])?.focus();
    }
  });
  // On a phone the wall is pushed back down with a thumb.
  let from = -1;
  box.addEventListener(
    'touchstart',
    (e) => {
      const inner = (e.target as Element).closest('.hole');
      const first = e.touches[0];
      from =
        first && e.touches.length === 1 && !(inner && inner.scrollTop > 2) ? first.clientY : -1;
    },
    { passive: true },
  );
  box.addEventListener(
    'touchmove',
    (e) => {
      if (from >= 0 && (e.touches[0]?.clientY ?? 0) - from > 70) {
        from = -1;
        set(false);
      }
    },
    { passive: true },
  );
  // Back from another page with the hole still open: the browser kept it as it was left.
  addEventListener('pageshow', (e) => {
    if (!e.persisted || !open) return;
    set(false);
    for (const m of moves) m.finish();
  });
  addEventListener('resize', () => {
    // The hole has moved; the way back to the button has to start from its new place.
    if (!open) return;
    build();
    for (const m of moves) m.finish();
  });

  const buttons = $$<HTMLButtonElement>('.sound');
  const label = () => {
    for (const b of buttons) {
      b.setAttribute('aria-pressed', String(sound.on));
      if (!b.matches('.hear')) b.textContent = sound.on ? t.nav.soundOn : t.nav.soundOff;
    }
  };
  label();
  onLang(label);
  addEventListener('sound', label);
  for (const b of buttons)
    b.addEventListener('click', () => {
      const heard = sound.toggle();
      // Seen at once, heard as soon as the sound is there: the first of it is a finished pot.
      dispatchEvent(new Event('sound'));
      void heard.then((on) => on && sound.whole());
    });
  // The main button answers where the thumb is: the tile sounds at once, and warms while it is held.
  addEventListener(
    'pointerdown',
    (e) => {
      const b = (e.target as Element).closest<HTMLElement>('.glazed:not([disabled])');
      if (!b) return;
      const r = b.getBoundingClientRect();
      b.style.setProperty(
        '--at',
        `${(e.clientX - r.x).toFixed()}px ${(e.clientY - r.y).toFixed()}px`,
      );
      sound.tile();
    },
    { passive: true },
  );
}
