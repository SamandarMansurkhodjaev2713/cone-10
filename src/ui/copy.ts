import { type Copy, en } from '../content/en';
import { ru } from '../content/ru';

export const t: Copy = document.documentElement.lang === 'ru' ? ru : en;
export const root = document.documentElement;
export const $ = <T extends Element = HTMLElement>(s: string, from: ParentNode = document): T | null =>
  from.querySelector<T>(s);
export const $$ = <T extends Element = HTMLElement>(s: string, from: ParentNode = document): T[] => [
  ...from.querySelectorAll<T>(s),
];
export const put = (s: string, text: string): void => {
  for (const e of $$(s)) if (e.textContent !== text) e.textContent = text;
};
export const still = matchMedia('(prefers-reduced-motion: reduce)');
