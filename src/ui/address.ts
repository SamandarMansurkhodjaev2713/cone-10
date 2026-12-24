import { $$ } from './copy';

const NAMES = ['href', 'src', 'srcset'];

/**
 * Every address on the page is written out in full. The language changes the address of the page itself,
 * and whatever was written relative to it would then lead somewhere else, even out of the site.
 */
export function settle(page: Document, at: string): void {
  const whole = (path: string) => new URL(path, at).href;
  const all = NAMES.map((name) => `body [${name}]`);
  for (const e of $$([...all, 'link[rel="icon"]'].join(), page))
    for (const name of NAMES) {
      const to = e.getAttribute(name);
      // A place on the page belongs to whichever language is open.
      if (to && !/^(#|data:|mailto:)/.test(to)) e.setAttribute(name, whole(to));
    }
  const { dataset } = page.documentElement;
  dataset['root'] = whole(dataset['root'] ?? './');
}
