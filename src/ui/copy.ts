import { type Copy, en } from '../content/en';
import { ru } from '../content/ru';

export const t: Copy = document.documentElement.lang === 'ru' ? ru : en;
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
