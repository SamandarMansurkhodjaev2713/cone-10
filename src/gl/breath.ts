/** Hands the thread back until the next frame has been drawn. In a hidden tab frames never come, so a timer does. */
export const breath = (): Promise<void> =>
  new Promise((done) => {
    if (document.hidden) setTimeout(done);
    else requestAnimationFrame(() => done());
  });
