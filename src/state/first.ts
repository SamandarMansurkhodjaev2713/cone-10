import { sizes, throwForm } from '../gl/clay';
import { FORMS } from './forms';

/** A phone, or a tablet held like one: the pot stands over the words. The same line is in the styles. */
export const UPRIGHT =
  '(max-width: 720px) and (max-aspect-ratio: 1/1), (max-width: 1100px) and (max-aspect-ratio: 4/5)';

/**
 * The first frame of the scene as a picture. It is cut out of its wall by `scripts/stills.mjs clay` and
 * laid where the camera will show the same wheel, so the canvas can take over without a seam.
 * All lengths are shares of the frame's height, measured from the middle of the pot.
 */
export interface FirstFrame {
  left: number;
  right: number;
  up: number;
  down: number;
  /** Pixels of the picture for one height of the frame. */
  px: number;
  /** The camera of the scene: the pot takes this share of the height, or of the width. */
  high: number;
  wide: number;
  /** The screen the picture is taken for. */
  aspect: number;
}
export const FIRST: Record<'land' | 'tall', FirstFrame> = {
  land: {
    left: 1.32,
    right: 0.78,
    up: 0.6,
    down: 0.6,
    px: 860,
    high: 0.42,
    wide: 0.34,
    aspect: 1.82,
  },
  tall: {
    left: 0.5,
    right: 0.5,
    up: 0.7,
    down: 0.95,
    px: 1000,
    high: 0.36,
    wide: 0.78,
    aspect: 0.462,
  },
};
/** Of the pot's size that the camera steps back further than it needs: `look` in the journey adds 5 cm. */
export const STEP = 0.05 * 2 * Math.tan((15 * Math.PI) / 180);
/** Never closer than this, however small the piece. */
export const NEAREST = 0.17;

/** How much workbench fits into the height of the frame, metres. */
export const span = (f: FirstFrame, high: number, wide: number, aspect: number, share = f.high) =>
  Math.max(high / share, wide / (aspect * f.wide), NEAREST) + STEP;

/** Height and width of every form, and what the picture of it spans, millimetres. */
export const firstSizes = () =>
  Object.fromEntries(
    FORMS.map((form) => {
      const { height, belly } = sizes(throwForm(form));
      const of = (f: FirstFrame) => Math.round(span(f, height, belly, f.aspect) * 1e4) / 10;
      return [
        form.id,
        [height, belly].map((x) => Math.round(x * 1e4) / 10).concat(of(FIRST.land), of(FIRST.tall)),
      ];
    }),
  );
