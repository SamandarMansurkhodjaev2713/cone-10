import type { Journey, Walk } from '../gl/journey';
import { measure, reach, type Sizes, sizes, wallAt } from '../gl/clay';
import { onPiece, piece, setGlaze, setKind } from '../state/piece';
import { isGlaze, isKind } from '../state/forms';
import { $, $$, onLang, put, root, still, t, upright as phone } from './copy';
import { dayAt, dayOf } from '../state/week';
import { choose, facts, plan, stateOf, taken } from './facts';
import { sound } from './sound';

/** The home page: scroll is the temperature, the canvas is the kiln, the clay is the visitor's. */
export function firingPage(): void {
  facts();
  const scenes = $$('.scene');
  let world: Journey | null = null;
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
  let scrolled = scrollY;
  const read = (): Walk => {
    const y = (scrolled = scrollY);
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
  /** Until then the air is still boiling where the new words are going to stand. */
  let hush = 0;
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
      performance.now() < hush
        ? -1
        : f < 0.135 * share
          ? Math.floor(w.at)
          : f > 1 - 0.045 * share
            ? Math.ceil(w.at)
            : -1;
    if (root.classList.contains('gl'))
      scenes.forEach((s, i) => s.classList.toggle('away', i !== live));
    const end = tops[tops.length - 1]?.end ?? 0;
    // The footer never covers what is being bought: the words and the pot make room for it.
    const lift = Math.min(footHigh, Math.max(0, scrollY - (end - footHigh)));
    if (root.classList.contains('gl')) final?.style.setProperty('--lift', `${lift.toFixed(1)}px`);
    for (const a of asides) a.e.classList.toggle('on', w.at > a.from && w.at < a.to);
    if (!world && w.at > 1 && w.at < 2) put('[data-day]', t.form.dry(dayAt(w.at)));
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
  /**
   * The address names a place only while the page is at that place. Left there after somebody has
   * scrolled on, it would take them back to it from the next page instead of where they were.
   */
  let named = 0;
  let leaves = 0;
  addEventListener(
    'scroll',
    () => {
      if (!location.hash) return;
      clearTimeout(leaves);
      leaves = window.setTimeout(() => {
        if (location.hash && !bound && Math.abs(scrollY - named) > 40)
          history.replaceState(null, '', location.pathname + location.search);
      }, 250);
    },
    { passive: true },
  );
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
  // The scene is gone for good: the same page with its stills, at the same place.
  addEventListener('stills', () => {
    const here = scrollY > 40 ? scenes[Math.round(read().at)] : null;
    world = null;
    root.classList.remove('gl', 'lit', 'fired');
    // Nobody is going to draw the lump up any more: the finished pot stands in its place.
    if (root.dataset['first'] === 'lump') {
      root.dataset['first'] = 'jar';
      const [source, picture] = [$('.still-clay source'), $('.still-clay img')];
      for (const [e, name] of [
        [source, 'srcset'],
        [picture, 'src'],
      ] as const)
        e?.setAttribute(name, (e.getAttribute(name) ?? '').replace('first-lump', 'first-jar'));
    }
    for (const s of scenes) s.classList.remove('away');
    for (const b of $$<HTMLButtonElement>('.again')) b.disabled = true;
    final?.style.removeProperty('--lift');
    survey();
    here?.scrollIntoView({ behavior: 'instant' });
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
    named = top;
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
        setTimeout(follow, 230);
      }, 260);
      hush = performance.now() + 480;
    }
  };
  // A hand on the page outranks a link that was pressed a moment ago.
  for (const kind of ['wheel', 'touchstart', 'keydown'] as const)
    addEventListener(
      kind,
      () => {
        if (!bound) return;
        clearTimeout(bound);
        bound = hush = 0;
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
    const s = (e.target as Element).closest('.scene.away');
    // A pointer has what it presses before its eyes: only the keyboard needs the page moved.
    if (s && (e.target as Element).matches(':focus-visible')) go(s.id, false);
  });

  // ---- controls that work with or without the canvas ---------------------------------------
  for (const r of $$<HTMLInputElement>('input[name="kind"]'))
    r.addEventListener('change', () => isKind(r.value) && setKind(r.value));
  for (const r of $$<HTMLInputElement>('input[name="glaze"]'))
    r.addEventListener('change', () => isGlaze(r.value) && setGlaze(r.value));
  $('.undo')?.addEventListener('click', () => setKind(piece.kind));
  const ranges = $$<HTMLInputElement>('[data-size]');
  const live = () => world?.live ?? piece.clay;
  const showSizes = () => {
    const s = sizes(live());
    for (const r of ranges) {
      const key = r.dataset['size'] as keyof Sizes;
      const [a, b] = reach(live(), key);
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
      const [a, b] = reach(live(), key);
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
  /**
   * Once a visit, and for those who come back another day the same throw at a potter's own speed.
   * What stands in the first picture was decided before anything was painted, and the canvas goes on from it.
   */
  let throwing = root.dataset['first'] === 'lump' ? 1 : 0;
  try {
    if (throwing && localStorage.getItem('cone10.seen')) throwing = 1.7;
    localStorage.setItem('cone10.seen', '1');
    sessionStorage.setItem('cone10.seen', '1');
  } catch {
    // Forbidden storage only means the clay is thrown again on the next visit.
  }
  /** A megabyte of kiln is sent for on the first move down the page, or when nothing else is going on. */
  const wanted = new Promise<void>((done) => {
    if (scrollY > 40 || location.hash) done();
    for (const kind of ['scroll', 'wheel', 'keydown'] as const)
      addEventListener(kind, () => done(), { passive: true, once: true });
    setTimeout(done, 5500);
  });
  const start = async () => {
    const { Journey } = await import('../gl/journey');
    await document.fonts.load('900 60px Cou', '0123456789°');
    await Journey.open(canvas, {
      phone: phone.matches,
      // However it is held, a phone has the graphics chip of a phone.
      small:
        Math.min(screen.width, screen.height) <= 720 || Math.min(innerWidth, innerHeight) <= 480,
      quiet: still.matches,
      font: 'Cou',
      models,
      intro: scrollY < innerHeight * 0.6 ? throwing : 0,
      sound,
      wanted,
      onReady: (j) => {
        world = j;
        if (scrollY > 40) j.hasten();
        follow();
        hands(j);
      },
    });
    canvas.dataset['kiln'] = 'here';
    // The kiln comes up under its own still, and the still goes once it is there.
    setTimeout(() => root.classList.add('fired'), 700);
  };
  // Until the canvas can show a scene its still stands there. The others are asked for only when
  // somebody is waiting for them: on a slow line, or already on the way down.
  const late = () => root.classList.add('late');
  setTimeout(() => root.classList.contains('lit') || late(), 1500);
  addEventListener('scroll', () => scrollY > innerHeight * 0.2 && late(), { passive: true });
  const hands = (j: Journey) => {
    const wall = $('.wall');
    const mine = $('.placing')?.parentElement?.querySelector<HTMLElement>('.mine');
    const here = $('.mine.here');
    let shown = '';
    let shownPeek = -1;
    const touch = $('.touch');
    const undo = $('.undo');
    for (const b of outcomes) b.disabled = false;
    onLang(() => {
      shown = '';
      remeasure();
    });
    addEventListener('covered', (e) => j.cover((e as CustomEvent<boolean>).detail));
    const who = $('.who');
    let asked = -1;
    /**
     * A tag hangs over the lip of its pot, and never under the header. It lives in a scene, and a scene
     * that is still coming up or already leaving is off by as much as it has to go: the canvas is not.
     */
    const follows = (tag: HTMLElement, p: { x: number; y: number }, scene = -1) => {
      const s = tops[scene];
      const off = s ? Math.max(0, s.top - scrolled) + Math.min(0, s.free - scrolled) : 0;
      tag.style.translate = `calc(${p.x.toFixed(1)}px - 50%) max(${(highest - off).toFixed(1)}px, calc(${(p.y - off).toFixed(1)}px - 100% - 14px))`;
    };
    const highest = ($('.top')?.getBoundingClientRect().bottom ?? 58) + 6;
    const remeasure = () => {
      if (phone.matches) j.measure();
      j.wake();
    };
    void document.fonts.ready.then(remeasure);
    const pulls = $$('.pull');
    const fingers = matchMedia('(any-pointer: coarse)');
    let box = '';
    /** The clay itself is what a finger pulls; a hair beside it the page only scrolls. */
    const fit = () => {
      const pull = pulls[j.walk.at < 0.5 ? 0 : 1];
      if (!pull || !fingers.matches || j.walk.at > 1.2 || j.holding) return;
      const b = j.bounds();
      const now = [pulls.indexOf(pull), b.x, b.y, b.w, b.h].map(Math.round).join();
      if (now === box) return;
      box = now;
      Object.assign(pull.style, {
        inset: `${b.y}px auto auto ${b.x}px`,
        width: `${b.w}px`,
        height: `${b.h}px`,
      });
    };
    j.onFrame = () => {
      // The first frame is there, and it is the same picture that has been standing here.
      root.classList.add('lit');
      const text = `${Math.round(j.temperature)}°`;
      if (now && text !== shown) now.textContent = shown = text;
      if (j.holding) document.documentElement.classList.add('touched');
      if (j.walk.at < 1.3 && (j.holding || j.moving)) showSizes();
      fit();
      if (wall) {
        const show = j.walk.at > 0.86 && j.walk.at < 1.13;
        const c = j.live;
        const { height, belly } = sizes(c);
        let thin = 1;
        for (let i = 12; i < c.r.length - 2; i++) thin = Math.min(thin, wallAt(c, i));
        const weak = c.shake > 0.12;
        const says = !show
          ? ''
          : weak
            ? t.form.thin
            : t.form.wall(
                (height * 100).toFixed(1),
                (belly * 100).toFixed(1),
                (thin * 1000).toFixed(1),
              );
        if (wall.textContent !== says) wall.textContent = says;
        wall.classList.toggle('thin', weak);
      }
      const found = j.walk.at > 6.44 && j.walk.at < 6.95;
      here?.classList.toggle('on', found && j.walk.at > 6.5 && j.walk.at < 6.88);
      touch?.classList.toggle('on', j.walk.at < 0.9 && !j.moving);
      // The clay dries by the clock, and the note counts the days that can be seen on it.
      const day = j.walk.at > 1 && j.walk.at < 2 ? dayOf(j.dried) : 0;
      if (day) put('[data-day]', t.form.dry(day));
      // Once it has been pulled the same place offers the way back, as soon as the hand is off.
      const back = piece.touched && !j.moving && !j.holding && j.walk.at < 1.12;
      undo?.classList.toggle('on', back);
      if (touch && j.walk.at < 1.2) {
        const lip = j.tip('wheel');
        follows(touch, lip);
        if (undo) follows(undo, lip);
      }
      const loading = Math.abs(j.walk.at - 3) < 0.15;
      const label = found ? here : loading ? mine : null;
      if (label) follows(label, j.tip('kiln'), loading ? 3 : -1);
      mine?.classList.toggle('on', loading);
      if (who) {
        // Whoever looks at a place, in the kiln or on the plan, is told there and then whether it is free.
        const id = loading && j.pointed !== j.place ? j.pointed : -1;
        if (id !== asked) {
          asked = id;
          who.classList.toggle('on', id >= 0);
          if (id >= 0) who.textContent = stateOf(id);
        }
        if (id >= 0) follows(who, j.spotTip(id), 3);
      }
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
    /**
     * A finger on the clay. A quick one is on its way down the page and passes; one that rests
     * for a moment, or goes sideways, has taken hold, and from then on the page keeps still.
     */
    const finger = { id: -1, x: 0, y: 0, timer: 0 };
    const take = (id: number, x: number, y: number) => {
      clearTimeout(finger.timer);
      finger.id = -1;
      if (!j.grab(x, y)) return false;
      active = id;
      root.classList.add('on-clay');
      return true;
    };
    const keep = (e: TouchEvent) => active >= 0 && e.cancelable && e.preventDefault();
    for (const p of pulls) p.addEventListener('touchmove', keep, { passive: false });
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
      if (touch) {
        if (active >= 0 || finger.id >= 0 || !(e.target as Element).closest('.pull')) return;
        const rests = () => take(finger.id, finger.x, finger.y) && navigator.vibrate?.(8);
        Object.assign(finger, { id: e.pointerId, x: e.clientX, y: e.clientY });
        finger.timer = window.setTimeout(rests, 110);
        return;
      }
      if (take(e.pointerId, e.clientX, e.clientY)) {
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
      if (e.pointerId === finger.id) {
        const dx = e.clientX - finger.x;
        if (Math.abs(dx) < 6 || Math.abs(dx) < Math.abs(e.clientY - finger.y)) return;
        if (!take(e.pointerId, finger.x, finger.y)) return;
      }
      if (active >= 0 && e.pointerId !== active) return;
      if (active < 0 && (e.pointerType !== 'mouse' || !free(e))) return;
      j.move(e.clientX, e.clientY);
      if (active < 0) {
        root.classList.toggle('over-clay', j.turnable || j.touches(e.clientX, e.clientY, 0.004));
        const id = j.pick(e.clientX, e.clientY);
        root.classList.toggle('over-place', id >= 0 && !taken(id));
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
      if (e.pointerId === finger.id) {
        clearTimeout(finger.timer);
        finger.id = -1;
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
    for (const kind of ['wheel', 'keydown', 'pointerdown', 'touchstart'] as const)
      addEventListener(kind, () => j.hasten(), { passive: true, once: true });
    addEventListener('sound', () => j.wake());
  };
  // Two frames: the words are painted before a single byte of 3D is asked for.
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      // Whatever does not come, the page is whole without it: its stills are already there.
      start().catch(() => world ?? dispatchEvent(new Event('stills')));
    }),
  );
}
