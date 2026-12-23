import { FORMS } from '../state/forms';

/** A form as a flat silhouette standing on y = 58 of an 80 × 60 box. */
export const outline = (id: string) => {
  const f = FORMS.find((x) => x.id === id);
  if (!f) return '';
  const h = Math.max(...f.outline.map((p) => p[1]));
  const w = Math.max(...f.outline.map((p) => p[0]));
  const k = 30 / Math.max(w * 1.05, h * 0.62);
  const right = f.outline.map(([r, z]) => `${(40 + r * k).toFixed(1)} ${(58 - z * k).toFixed(1)}`);
  const left = f.outline
    .map(([r, z]) => `${(40 - r * k).toFixed(1)} ${(58 - z * k).toFixed(1)}`)
    .reverse();
  return `M${right.join('L')}L${left.join('L')}Z`;
};
