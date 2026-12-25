import { isKind } from '../state/forms';
import { $, $$, root, still } from './copy';
import { sound } from './sound';

/** Small and thick rings high, wide and open rings low. */
const PITCH = {
  cup: 1.72,
  tea: 1.5,
  bowl: 1,
  plate: 1.28,
  vase: 0.88,
  bottle: 1.12,
  jar: 0.76,
  jug: 0.82,
};

let fades = 0;
/** Asking to hear a pot is asking for sound: the first knock turns it on. */
const strike = (struck: Element | null, pitch?: number) => {
  const heard = sound.ask();
  dispatchEvent(new Event('sound'));
  void heard.then(() => sound.whole(pitch));
  // For as long as it rings, the pot in the header rings with it, and so does what was struck.
  clearTimeout(fades);
  root.classList.remove('ringing');
  void root.offsetWidth;
  root.classList.add('ringing');
  fades = window.setTimeout(() => root.classList.remove('ringing'), 1600);
  if (still.matches) return;
  const shiver = Array.from({ length: 13 }, (_, i) => ({
    transform: `translateX(${((i % 2 ? 1 : -1) * 3.2 * (1 - i / 12) ** 1.6).toFixed(2)}px)`,
  }));
  struck?.animate(shiver, { duration: 460, easing: 'linear' });
};

/** Potters knock on what comes out of the kiln: a whole pot rings, and each has its own note. */
export function knocking(): void {
  const listen = $('.listen');
  listen?.addEventListener('click', () => strike(listen));
  for (const b of $$<HTMLButtonElement>('.knock'))
    b.addEventListener('click', () => {
      const kind = b.dataset['kindOf'];
      strike(b.firstElementChild, isKind(kind) ? PITCH[kind] : 1);
      // Three rings go out from the pot, so that a phone on silent has rung as well.
      b.classList.remove('rings');
      void b.offsetWidth;
      b.classList.add('rings');
    });
}
