import { settle } from './address';
import { $, $$, root, speak, still, t } from './copy';
import { lay, wipe } from './wipe';

/** Attributes that carry words or addresses. State such as `aria-pressed` belongs to the live page. */
const WORDS = [
  'href',
  'aria-label',
  'alt',
  'content',
  'hreflang',
  'lang',
  'placeholder',
  'data-root',
];
const clean = (href: string) => {
  const u = new URL(href, location.href);
  return u.origin + u.pathname;
};
const asked = new Map<string, Promise<Document | null>>();

/** The same page in the other language, asked for once, as soon as someone looks at the switch. */
const other = (url: string) => {
  const known = asked.get(url);
  if (known) return known;
  const page = fetch(url)
    .then(async (r) => {
      if (!r.ok) return null;
      const page = new DOMParser().parseFromString(await r.text(), 'text/html');
      if (page.documentElement.dataset['page'] !== root.dataset['page']) return null;
      settle(page, url);
      return page;
    })
    .catch(() => null);
  asked.set(url, page);
  void page.then((d) => d ?? asked.delete(url));
  return page;
};

/** Both pages come out of one template, so they are walked side by side and only words are taken. */
function copyWords(from: Element, to: Element): void {
  for (const name of WORDS) {
    const v = from.getAttribute(name);
    if (v !== null && v !== to.getAttribute(name)) to.setAttribute(name, v);
  }
  const a = [...from.childNodes];
  // What this script itself has put on the page has no pair in the other one.
  const b = [...to.childNodes].filter(
    (n) => !(n instanceof Element && n.matches('.said, .wiping')),
  );
  // Lists built by a script differ from the served ones; the script writes them again itself.
  if (a.length !== b.length) return;
  a.forEach((n, i) => {
    const m = b[i];
    if (!m || m.nodeType !== n.nodeType) return;
    if (n instanceof Element && m instanceof Element) {
      if (n.tagName === m.tagName && !/^(SCRIPT|STYLE)$/i.test(n.tagName)) copyWords(n, m);
    } else if (n.nodeType === Node.TEXT_NODE && m.nodeValue !== n.nodeValue)
      m.nodeValue = n.nodeValue;
  });
}

function copyHead(from: Document, base: string): void {
  document.title = from.title;
  for (const m of $$<HTMLMetaElement>('meta[name], meta[property]')) {
    const key = m.name ? `[name="${m.name}"]` : `[property="${m.getAttribute('property')}"]`;
    const n = from.querySelector<HTMLMetaElement>(`meta${key}`);
    if (n && !n.content.includes('/')) m.content = n.content;
  }
  for (const l of $$<HTMLLinkElement>('link[hreflang]')) {
    const n = from.querySelector(`link[hreflang="${l.hreflang}"]`)?.getAttribute('href');
    if (n) l.href = new URL(n, base).href;
  }
}

export function language(): void {
  const links = $$<HTMLAnchorElement>('[data-lang]');
  if (root.dataset['page'] === 'lost' || !links.length) return;
  const live = document.createElement('p');
  live.className = 'said';
  live.setAttribute('role', 'status');
  document.body.append(live);

  let busy = false;
  let again = false;
  let pressed = 0;
  const swap = (page: Document, url: string, push: boolean) => {
    // What the reader is looking at stays where it is, even if the text above it grows.
    const mark =
      scrollY > 40
        ? document
            .elementsFromPoint(innerWidth / 2, innerHeight * 0.4)
            .find((e) => e.closest('main') && e.matches('section, article, li, p, h1, h2, img'))
        : undefined;
    const before = mark?.getBoundingClientRect().top ?? 0;
    if (push) history.pushState(null, '', url + location.hash);
    root.lang = page.documentElement.lang;
    root.dataset['root'] = page.documentElement.dataset['root'] ?? './';
    copyHead(page, url);
    copyWords(page.body, document.body);
    try {
      localStorage.setItem('cone10.lang', root.lang);
    } catch {
      // Without storage the choice lives as long as the address does.
    }
    speak(root.lang);
    live.textContent = t.nav.said;
    const drift = (mark?.getBoundingClientRect().top ?? 0) - before;
    if (Math.abs(drift) > 1) scrollBy({ top: drift, behavior: 'instant' });
  };

  let settled = false;
  const turn = async (url: string, push: boolean) => {
    if (!settled) settle(document, location.href);
    settled = true;
    const asking = other(url);
    // The sponge is in the hand at once; what it makes room for may still be on its way.
    const put = async () => {
      const page = await asking;
      if (page) swap(page, url, push);
      else location.href = url;
      return page !== null;
    };
    if (still.matches) await put();
    else await wipe(put);
  };
  let doing: Promise<void> = Promise.resolve();
  const ahead = (a: HTMLAnchorElement) => {
    lay();
    void other(clean(a.href));
    void document.fonts.load('900 40px Cyr', 'Я');
  };

  for (const a of links) {
    for (const kind of ['pointerenter', 'focus', 'touchstart'] as const)
      a.addEventListener(kind, () => ahead(a), { passive: true, once: true });
    a.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
      e.preventDefault();
      // A double click is one wish. A press that comes later, under the sponge, is another one.
      if (busy) {
        again = e.timeStamp - pressed > 400 ? !again : again;
        return;
      }
      busy = true;
      pressed = e.timeStamp;
      doing = turn(clean(a.href), true);
      void doing.finally(() => {
        busy = false;
        if (again) a.click();
        again = false;
      });
    });
  }
  // Back in the middle of a change waits for its turn: one sponge, one wall.
  const back = () => {
    const lang = /\/ru\//.test(location.pathname) ? 'ru' : 'en';
    if (lang !== root.lang) return turn(clean(location.href), false);
  };
  addEventListener('popstate', () => {
    doing = doing.then(back, back);
  });
  const first = $<HTMLAnchorElement>('.lang') ?? links[0];
  const idle = () => first && root.dataset['leaving'] === undefined && ahead(first);
  // The other page weighs a few kilobytes; it is fetched when nothing else is going on.
  setTimeout(() => ('requestIdleCallback' in window ? requestIdleCallback(idle) : idle()), 2600);
}
