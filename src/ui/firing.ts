import type { Journey, Walk } from '../gl/journey';
import { LIMIT, measure, type Sizes, sizes, wallAt } from '../gl/clay';
import { onPiece, piece, setGlaze, setKind } from '../state/piece';
import { isGlaze, isKind } from '../state/forms';
import { $, $$, onLang, root, still, t } from './copy';
import { choose, facts, plan } from './facts';
import { sound } from './sound';

const RANGE: Record<keyof Sizes, [number, number]> = {
  height: [LIMIT.hMin, LIMIT.hMax],
  belly: [0.05, LIMIT.rMax * 2],
  rim: [LIMIT.rMin * 2, LIMIT.rMax * 2],
};

/** The home page: scroll is the temperature, the canvas is the kiln, the clay is the visitor's. */
export function firingPage(): void {
  facts();
  const scenes = $$('.scene');
  let world: Journey | null = null;
  const phone = matchMedia('(max-width: 720px)');
  const now = $('.now');
  // Asked for now: later the address may belong to the other language, one folder deeper.
  const models = new URL(`${root.dataset['root'] ?? './'}models/`, location.href).href;
  const marks = $$<HTMLAnchorElement>('.scale a');

  // ---- where we are ------------------------------------------------------------------------
  /** Where a scene begins, where the way to the next one starts, and where its words let go. */
  let tops: { top: number; end: number; free: number }[] = [];
  const foot = $('.foot');
  let footHigh = 0;
  const final = $('.final');
  const survey = () => {
    // The last scene stays where it is while the footer comes up over it.
    footHigh = foot?.getBoundingClientRect().height ?? 0;
    root.style.setProperty('--foot', `${footHigh}px`);
    const high = $('.stage')?.offsetHeight ?? innerHeight;
    const linger = root.classList.contains('gl') ? high * 0.2 : 0;
    tops = scenes.map((s, i) => {
      const free = s.offsetTop + s.offsetHeight - high;
      return { top: s.offsetTop, end: i < scenes.length - 1 ? free - linger : free, free };
    });
  };
  const read = (): Walk => {
    const y = scrollY;
    for (let i = 0; i < tops.length; i++) {
      const s = tops[i];
      const next = tops[i + 1];
      if (!s) break;
      if (y <= s.end || !next)
        return { at: i, hold: Math.min(1, Math.max(0, (y - s.top) / Math.max(1, s.end - s.top))) };
      if (y < next.top) return { at: i + (y - s.end) / (next.top - s.end), hold: 1 };
    }
    return { at: 0, hold: 0 };
  };
  let current = '';
  /** The page is about to be somewhere far: a timer, and until it rings the scroll says nothing. */
  let bound = 0;
  /** A few words between two scenes, where the picture does the talking: from, to. */
  const asides = $$('.aside').map((e) => ({
    e,
    from: Number(e.dataset['from']),
    to: Number(e.dataset['to']),
  }));
  const follow = () => {
    if (bound) return;
    const w = read();
    const f = w.at - Math.floor(w.at);
    // Words leave after a seventh of a screen, however long the way to the next scene is, and come
    // when the scene is all but there: any earlier and they would still be travelling over the pot.
    const a = tops[Math.floor(w.at)];
    const b = tops[Math.floor(w.at) + 1];
    const share = a && b ? innerHeight / Math.max(innerHeight, b.top - a.end) : 1;
    const live =
      f < 0.135 * share ? Math.floor(w.at) : f > 1 - 0.045 * share ? Math.ceil(w.at) : -1;
    if (root.classList.contains('gl'))
      scenes.forEach((s, i) => s.classList.toggle('away', i !== live));
    const end = tops[tops.length - 1]?.end ?? 0;
    // The footer never covers what is being bought: the words and the pot make room for it.
    const lift = Math.min(footHigh, Math.max(0, scrollY - (end - footHigh)));
    if (root.classList.contains('gl')) final?.style.setProperty('--lift', `${lift.toFixed(1)}px`);
    for (const a of asides) a.e.classList.toggle('on', w.at > a.from && w.at < a.to);
    const id = scenes[Math.round(w.at)]?.id ?? 'clay';
    const stop = id === 'form' ? 'clay' : id;
    if (stop !== current) {
      current = stop;
      for (const a of marks)
        if (a.hash === `#${stop}`) a.setAttribute('aria-current', 'step');
        else a.removeAttribute('aria-current');
    }
    if (!world) return;
    world.follow(w, lift);
  };
  survey();
  follow();
  addEventListener('scroll', follow, { passive: true });
  let wide = innerWidth;
  addEventListener('resize', () => {
    // A phone's address bar changes the height on every scroll; only a real resize is worth a new target.
    survey();
    if (innerWidth !== wide || !phone.matches) {
      wide = innerWidth;
      if (world) world.phone = phone.matches;
      world?.size();
    }
    follow();
  });
  onLang(() => {
    survey();
    follow();
    showSizes();
  });
  const go = (id: string, soft: boolean) => {
    const i = scenes.findIndex((s) => s.id === id);
    const s = tops[i];
    if (!s) return;
    const top = i === 0 ? 0 : s.top + (i === tops.length - 1 ? 0 : (s.end - s.top) * 0.3);
    clearTimeout(bound);
    const near = Math.abs(top - scrollY) < innerHeight * 1.5;
    if (!soft || still.matches || !world) scrollTo({ top, behavior: 'instant' });
    else if (near) scrollTo({ top, behavior: 'smooth' });
    else {
      // The words burn off where they stand while the air starts to boil; under it the page is
      // simply somewhere else. Nobody is flown through the scenes in between.
      for (const x of scenes) x.classList.add('away');
      world.follow({ at: i, hold: i === tops.length - 1 ? 0 : 0.3 }, 0, true);
      bound = window.setTimeout(() => {
        bound = 0;
        scrollTo({ top, behavior: 'instant' });
        follow();
      }, 260);
    }
  };
  // A hand on the page outranks a link that was pressed a moment ago.
  for (const kind of ['wheel', 'touchstart', 'keydown'] as const)
    addEventListener(
      kind,
      () => {
        if (!bound) return;
        clearTimeout(bound);
        bound = 0;
        follow();
      },
      { passive: true },
    );
  document.addEventListener('click', (e) => {
    const a = (e.target as Element).closest<HTMLAnchorElement>('a[href^="#"]');
    if (!a) return;
    e.preventDefault();
    go(a.hash.slice(1), true);
    history.replaceState(null, '', a.hash);
  });
  // An address with a place in it is honoured once; coming back or reloading, the browser knows better.
  const [visit] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
  if (location.hash && visit?.type !== 'reload' && visit?.type !== 'back_forward')
    requestAnimationFrame(() => go(location.hash.slice(1), false));
  // Tabbing into a scene that is not on screen brings its temperature with it.
  document.addEventListener('focusin', (e) => {
    const s = (e.target as Element).closest('.scene');
    if (!s) return;
    const last = tops[tops.length - 1];
    const under = s.id === 'open' && last && scrollY > last.end - (foot?.offsetHeight ?? 0) + 40;
    if (under || s.classList.contains('away')) go(s.id, false);
  });

  // ---- controls that work with or without the canvas ---------------------------------------
  for (const r of $$<HTMLInputElement>('input[name="kind"]'))
    r.addEventListener('change', () => isKind(r.value) && setKind(r.value));
  for (const r of $$<HTMLInputElement>('input[name="glaze"]'))
    r.addEventListener('change', () => isGlaze(r.value) && setGlaze(r.value));
  $('.reset')?.addEventListener('click', () => setKind(piece.kind));
  const ranges = $$<HTMLInputElement>('[data-size]');
  const showSizes = () => {
    const s = sizes(world?.live ?? piece.clay);
    for (const r of ranges) {
      const key = r.dataset['size'] as keyof Sizes;
      const [a, b] = RANGE[key];
      if (document.activeElement !== r)
        r.value = String(Math.round(((s[key] - a) / (b - a)) * 100));
      const text = t.cm(s[key]);
      const out = r.previousElementSibling;
      if (out && out.textContent !== text) out.textContent = text;
      r.setAttribute('aria-valuetext', text);
    }
  };
  for (const r of ranges)
    r.addEventListener('input', () => {
      const key = r.dataset['size'] as keyof Sizes;
      const [a, b] = RANGE[key];
      const to = a + ((b - a) * Number(r.value)) / 100;
      if (world) world.edit((c) => measure(c, key, to));
      else measure(piece.clay, key, to);
      showSizes();
    });
  onPiece(showSizes);
  showSizes();
  const outcomes = $$<HTMLButtonElement>('[data-outcome]');
  for (const b of outcomes)
    b.addEventListener('click', () => world?.foresee(Number(b.dataset['outcome'])));
  plan((id) => world?.point(id));

  // ---- the canvas arrives after the words ---------------------------------------------------
  const canvas = $<HTMLCanvasElement>('.world');
  if (!canvas || !root.classList.contains('gl')) return;
  /** Once a visit, and for those who come back another day the same throw at a potter's own speed. */
  let throwing = 1;
  try {
    if (localStorage.getItem('cone10.seen')) throwing = 1.8;
    if (sessionStorage.getItem('cone10.seen')) throwing = 0;
    localStorage.setItem('cone10.seen', '1');
    sessionStorage.setItem('cone10.seen', '1');
  } catch {
    // Forbidden storage only means the clay is thrown again on the next visit.
  }
  const start = async () => {
    const { Journey } = await import('../gl/journey');
    await document.fonts.load('900 60px Cou', '0123456789°');
    await Journey.open(canvas, {
      phone: phone.matches,
      quiet: still.matches,
      font: 'Cou',
      models,
      intro: scrollY < 40 && !piece.touched ? throwing : 0,
      sound,
      onReady: (j) => {
        world = j;
        follow();
        canvas.classList.add('lit');
        hands(j);
      },
    });
    canvas.dataset['kiln'] = 'here';
  };
  /** The lump lands hard enough for the words beside it to feel it. */
  const jolt = () => {
    for (const [i, e] of $$('.hero > *').entries())
      e.animate(
        [
          { transform: 'none' },
          { transform: `translateY(${7 - i * 2}px) rotate(${i ? 0.15 : -0.35}deg)`, offset: 0.16 },
          { transform: 'none' },
        ],
        { duration: 380, delay: i * 18, easing: 'cubic-bezier(.2, 0, .2, 1)' },
      );
  };
  const hands = (j: Journey) => {
    const wall = $('.wall');
    const mine = $('.placing')?.parentElement?.querySelector<HTMLElement>('.mine');
    const here = $('.mine.here');
    let shown = '';
    let shownPeek = -1;
    const touch = $('.touch');
    for (const b of outcomes) b.disabled = false;
    onLang(() => {
      shown = '';
      if (phone.matches) j.measure();
      j.wake();
    });
    addEventListener('covered', (e) => j.cover((e as CustomEvent<boolean>).detail));
    /** A tag hangs over the lip of its pot. */
    const follows = (tag: HTMLElement, p: { x: number; y: number }) => {
      tag.style.translate = `calc(${p.x.toFixed(1)}px - 50%) calc(${p.y.toFixed(1)}px - 100% - 14px)`;
    };
    j.onHit = jolt;
    j.onFrame = () => {
      const text = `${Math.round(j.temperature)}°`;
      if (now && text !== shown) now.textContent = shown = text;
      if (j.holding) document.documentElement.classList.add('touched');
      if (j.walk.at < 1.3 && (j.holding || j.moving)) showSizes();
      if (wall) {
        const show = j.walk.at > 0.86 && j.walk.at < 1.13 && (j.holding || piece.touched);
        const c = j.live;
        let thin = 1;
        for (let i = 12; i < c.r.length - 2; i++) thin = Math.min(thin, wallAt(c, i));
        const weak = c.shake > 0.25;
        const says = !show ? '' : weak ? t.form.thin : t.form.wall((thin * 1000).toFixed(1));
        if (wall.textContent !== says) wall.textContent = says;
        wall.classList.toggle('thin', weak);
      }
      const found = j.walk.at > 6.44 && j.walk.at < 6.95;
      here?.classList.toggle('on', found && j.walk.at > 6.5 && j.walk.at < 6.88);
      touch?.classList.toggle('on', j.walk.at < 0.9 && !j.moving);
      if (touch && j.walk.at < 1.1) follows(touch, j.tip('wheel'));
      const label = found ? here : Math.abs(j.walk.at - 3) < 0.15 ? mine : null;
      if (label) follows(label, j.tip('kiln'));
      if (shownPeek !== j.peeking) {
        shownPeek = j.peeking;
        outcomes.forEach((b, i) => b.setAttribute('aria-pressed', String(i === shownPeek)));
      }
    };
    const free = (e: PointerEvent) =>
      !(e.target as Element).closest(
        'a, button, input, label, summary, .sheet, .top, .scale, .menu',
      );
    let active = -1;
    let turning = -1;
    let lastX = 0;
    let lastT = 0;
    addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !free(e)) return;
      const touch = e.pointerType !== 'mouse';
      if (j.turnable) {
        turning = e.pointerId;
        lastX = e.clientX;
        lastT = e.timeStamp;
        root.classList.add('on-clay');
        return;
      }
      if (touch && !(e.target as Element).closest('.pull')) return;
      if (j.grab(e.clientX, e.clientY)) {
        active = e.pointerId;
        root.classList.add('on-clay');
        if (touch) navigator.vibrate?.(8);
        e.preventDefault();
        return;
      }
      const id = j.pick(e.clientX, e.clientY);
      if (id >= 0) choose(id);
    });
    addEventListener('pointermove', (e) => {
      if (e.pointerId === turning) {
        j.spin(e.clientX - lastX, e.timeStamp - lastT);
        lastX = e.clientX;
        lastT = e.timeStamp;
        return;
      }
      if (active >= 0 && e.pointerId !== active) return;
      if (active < 0 && (e.pointerType !== 'mouse' || !free(e))) return;
      j.move(e.clientX, e.clientY);
      if (active < 0) {
        root.classList.toggle('over-clay', j.turnable || j.touches(e.clientX, e.clientY, 0.004));
        const id = j.pick(e.clientX, e.clientY);
        root.classList.toggle('over-place', id >= 0);
        j.point(id);
      }
    });
    const drop = (e: PointerEvent) => {
      if (e.pointerId === turning) {
        turning = -1;
        j.letGo();
        root.classList.remove('on-clay');
        return;
      }
      if (e.pointerId !== active) return;
      active = -1;
      j.release();
      root.classList.remove('on-clay');
      showSizes();
    };
    addEventListener('pointerup', drop);
    addEventListener('pointercancel', drop);
    // Taps on the shelves of the kiln itself, for fingers.
    addEventListener('click', (e) => {
      if (
        (e as PointerEvent).pointerType !== 'touch' ||
        (e.target as Element).closest('.copy, .top')
      )
        return;
      const id = j.pick(e.clientX, e.clientY);
      if (id >= 0) choose(id);
    });
    for (const kind of ['wheel', 'keydown', 'touchstart'] as const)
      addEventListener(kind, () => j.hasten(), { passive: true, once: true });
    addEventListener('sound', () => j.wake());
  };
  // Two frames: the words are painted before a single byte of 3D is asked for.
  requestAnimationFrame(() => requestAnimationFrame(() => void start()));
}
