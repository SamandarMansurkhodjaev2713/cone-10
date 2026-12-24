import { type Copy, en } from '../content/en';
import { ru } from '../content/ru';
import { UPRIGHT } from '../state/first';

/** The words of the language the page is in now. The language can change without a reload. */
export let t: Copy = document.documentElement.lang === 'ru' ? ru : en;
export const speak = (lang: string): void => {
  t = lang === 'ru' ? ru : en;
  dispatchEvent(new Event('lang'));
};
/** Runs after the markup has changed language: whatever a script has written is written again. */
export const onLang = (f: () => void): void => addEventListener('lang', f);
export const root = document.documentElement;
export const $ = <T extends Element = HTMLElement>(
  s: string,
  from: ParentNode = document,
): T | null => from.querySelector<T>(s);
export const $$ = <T extends Element = HTMLElement>(
  s: string,
  from: ParentNode = document,
): T[] => [...from.querySelectorAll<T>(s)];
/** For markup this file's own page has written: a missing node is a bug, so it is loud. */
export const need = <T extends Element = HTMLElement>(s: string): T => {
  const e = document.querySelector<T>(s);
  if (!e) throw new Error(`No ${s} on this page`);
  return e;
};
export const put = (s: string, text: string): void => {
  for (const e of $$(s)) if (e.textContent !== text) e.textContent = text;
};
export const still = matchMedia('(prefers-reduced-motion: reduce)');
export const upright = matchMedia(UPRIGHT);
