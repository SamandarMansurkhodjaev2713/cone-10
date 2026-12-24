/**
 * Where the reader was. The entry in the history keeps it itself: written once, on the way out, and
 * read once, on the way back. Left to the browser, an address with a place in it wins over the place
 * where the page was really left, and Safari takes the reader there from every link.
 */
export function place(): void {
  const write = (address?: string) => {
    try {
      history.replaceState({ y: Math.round(scrollY) }, '', address);
    } catch {
      // Safari allows a hundred of these in half a minute. The browser's own memory is still there.
    }
  };
  addEventListener(
    'click',
    (e) => {
      const a = (e.target as Element).closest<HTMLAnchorElement>('a[href]');
      if (!a || a.origin !== location.origin || a.pathname === location.pathname) return;
      // The language changes in place, and the address with it.
      if (a.dataset['lang'] === undefined) write(location.pathname + location.search);
    },
    { capture: true },
  );
  addEventListener('pagehide', () => write());

  // The same address asked for afresh inherits the old entry; it is a new visit all the same.
  const [visit] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
  const at = (history.state as { y?: unknown } | null)?.y;
  if (typeof at !== 'number' || visit?.type === 'navigate') return;
  let moved = false;
  for (const kind of ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const)
    addEventListener(kind, () => (moved = true), { once: true, passive: true });
  const put = () => {
    if (!moved && Math.abs(scrollY - at) > 2) scrollTo({ top: at, behavior: 'instant' });
  };
  put();
  // The page may still be growing, and the browser puts it where it thinks best once more at the end.
  addEventListener('load', () => [0, 60, 250].forEach((wait) => setTimeout(put, wait)));
}
