import { Sound } from '../audio/sound';

export const sound = new Sound();
// Nobody wants to look for the tab that roars.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) sound.sleep();
  else sound.wake();
});
