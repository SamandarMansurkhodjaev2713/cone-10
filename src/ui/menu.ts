import { sound } from './sound';
import { $, $$, root, still, t } from './copy';

/** The spyhole: a plug comes out of the door and the way to every page is behind it. */
export function menu(): void {
  const box = $('.menu');
  const spy = $<HTMLButtonElement>('.spy');
  const plug = $<HTMLButtonElement>('.plug');
  if (!box || !spy || !plug) return;
  const behind = $$('main, .foot, .top, .scale, .skip');
  let timer = 0;
  const set = (open: boolean) => {
    clearTimeout(timer);
    spy.setAttribute('aria-expanded', String(open));
    for (const e of behind) e.inert = open;
    root.style.overflow = open ? 'hidden' : '';
    if (open) {
      box.hidden = false;
      void box.offsetWidth; // the closed hole has to be painted once, or there is nothing to open from
      box.classList.add('open');
      $<HTMLAnchorElement>('nav a', box)?.focus({ preventScroll: true });
    } else {
      box.classList.remove('open');
      timer = window.setTimeout(() => (box.hidden = true), still.matches ? 0 : 700);
      spy.focus({ preventScroll: true });
    }
  };
  spy.addEventListener('click', () => set(true));
  plug.addEventListener('click', () => set(false));
  box.addEventListener('click', (e) => {
    if (e.target === box) set(false);
    const a = (e.target as Element).closest('a');
    // A link to the page we are already on only has to close the hole.
    if (a && a.pathname === location.pathname && a.origin === location.origin && !a.search) {
      e.preventDefault();
      set(false);
      scrollTo({ top: 0, behavior: 'instant' });
    }
  });
  box.addEventListener('keydown', (e) => {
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
  const buttons = $$<HTMLButtonElement>('.sound');
  for (const b of buttons)
    b.addEventListener('click', () => {
      void sound.toggle().then((on) => {
        for (const x of buttons) {
          x.setAttribute('aria-pressed', String(on));
          if (!x.classList.contains('listen')) x.textContent = on ? t.nav.soundOn : t.nav.soundOff;
        }
        dispatchEvent(new Event('sound'));
        if (on) sound.ping(1);
      });
    });
}
