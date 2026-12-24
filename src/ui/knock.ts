import { isKind } from '../state/forms';
import { $, $$, still } from './copy';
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

/** Asking to hear a pot is asking for sound: the first knock turns it on. */
const strike = (pitch?: number) => {
  void sound.ask().then(() => {
    dispatchEvent(new Event('sound'));
    sound.whole(pitch);
  });
};

/** Potters knock on what comes out of the kiln: a whole pot rings, and each has its own note. */
export function knocking(): void {
  $('.listen')?.addEventListener('click', () => strike());
  for (const b of $$<HTMLButtonElement>('.knock'))
    b.addEventListener('click', () => {
      const kind = b.dataset['kindOf'];
      strike(isKind(kind) ? PITCH[kind] : 1);
      if (still.matches) return;
      const shiver = Array.from({ length: 13 }, (_, i) => ({
        transform: `translateX(${((i % 2 ? 1 : -1) * 3.2 * (1 - i / 12) ** 1.6).toFixed(2)}px)`,
      }));
      b.firstElementChild?.animate(shiver, { duration: 460, easing: 'linear' });
    });
}
