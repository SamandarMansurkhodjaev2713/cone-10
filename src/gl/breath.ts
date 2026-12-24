/** Hands the thread back until the next frame has been drawn. In a hidden tab frames never come, so a timer does. */
export const breath = (): Promise<void> =>
  new Promise((done) => {
    if (document.hidden) setTimeout(done);
    else requestAnimationFrame(() => done());
  });

/** A file that did not come is asked for twice more: a tunnel, a lift, a page left and come back to. */
export async function again<T>(ask: () => Promise<T>): Promise<T> {
  for (const pause of [1200, 4000]) {
    try {
      return await ask();
    } catch {
      await new Promise((ok) => setTimeout(ok, pause));
    }
  }
  return ask();
}
