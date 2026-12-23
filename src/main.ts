import './styles/main.css';
import { isGlaze, isKind } from './state/forms';
import { setGlaze, setKind } from './state/piece';
import { $$, root } from './ui/copy';
import { facts } from './ui/facts';
import { language } from './ui/language';
import { menu } from './ui/menu';

menu();
language();
const page = root.dataset['page'];
// The page may already be on its way to the other language: what it asks for now would be cut off.
const staying = root.dataset['leaving'] === undefined;
if (page === 'home') {
  if (staying) void import('./ui/firing').then((m) => m.firingPage());
} else {
  facts();
  if (page === 'order') void import('./ui/order').then((m) => m.orderPage());
}
for (const b of $$<HTMLElement>('[data-use-kind]'))
  b.addEventListener('click', () => {
    const k = b.dataset['useKind'];
    if (isKind(k)) setKind(k);
    location.href = '../#form';
  });
for (const b of $$<HTMLElement>('[data-use-glaze]'))
  b.addEventListener('click', () => {
    const g = b.dataset['useGlaze'];
    if (isGlaze(g)) setGlaze(g);
    location.href = '../#glaze';
  });
