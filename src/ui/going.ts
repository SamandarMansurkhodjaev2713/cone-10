import { $$, root } from './copy';

/** Another page of this site, opened in the same tab. */
const leads = (e: Event): HTMLAnchorElement | null => {
  const a = (e.target as Element | null)?.closest?.<HTMLAnchorElement>('a[href]') ?? null;
  const here = a?.origin === location.origin && a.pathname !== location.pathname;
  return a && here && !a.target && a.dataset['lang'] === undefined ? a : null;
};

/**
 * The way to another page. The page is asked for as soon as somebody reaches for its link, and what
 * was pressed stays pressed and hot until the new page is there, however slow the line is.
 */
export function going(): void {
  const asked = new Set<string>();
  const warm = (a: HTMLAnchorElement | null) => {
    const url = a?.href.replace(/#.*/, '');
    if (!url || asked.has(url)) return;
    asked.add(url);
    void fetch(url, { priority: 'low' }).catch(() => asked.delete(url));
  };
  for (const kind of ['pointerover', 'touchstart', 'focusin'] as const)
    addEventListener(kind, (e) => warm(leads(e)), { passive: true });
  // Most of those who press anything here press the main button.
  setTimeout(() => warm(document.querySelector<HTMLAnchorElement>('a.glazed')), 3000);
  addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = leads(e);
    if (!a) return;
    a.dataset['going'] = '';
    root.classList.add('going');
  });
  // Back again: the browser kept the page as it was left, with the link still hot.
  addEventListener('pageshow', (e) => {
    if (!e.persisted) return;
    root.classList.remove('going');
    for (const a of $$('[data-going]')) delete a.dataset['going'];
  });
}
