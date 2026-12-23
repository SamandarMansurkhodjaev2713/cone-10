/** The eight forms: outer outline in decimetres from the foot to the lip, wall and price. */
export type Kind = 'cup' | 'tea' | 'bowl' | 'plate' | 'vase' | 'bottle' | 'jar' | 'jug';
export interface Form {
  id: Kind;
  price: number;
  /** Wall at the foot and at the lip, metres. */
  wall: [number, number];
  outline: [number, number][];
}
export const FORMS: Form[] = [
  {
    id: 'cup',
    price: 64,
    wall: [0.006, 0.0032],
    outline: [
      [0.27, 0],
      [0.29, 0.04],
      [0.4, 0.14],
      [0.435, 0.36],
      [0.42, 0.62],
      [0.435, 0.86],
    ],
  },
  {
    id: 'tea',
    price: 60,
    wall: [0.006, 0.0034],
    outline: [
      [0.25, 0],
      [0.27, 0.04],
      [0.38, 0.12],
      [0.47, 0.27],
      [0.5, 0.44],
      [0.51, 0.52],
    ],
  },
  {
    id: 'bowl',
    price: 85,
    wall: [0.0075, 0.0036],
    outline: [
      [0.36, 0],
      [0.37, 0.06],
      [0.55, 0.2],
      [0.72, 0.42],
      [0.8, 0.7],
    ],
  },
  {
    id: 'plate',
    price: 78,
    wall: [0.0075, 0.0045],
    outline: [
      [0.62, 0],
      [0.63, 0.06],
      [0.85, 0.09],
      [1.08, 0.14],
      [1.3, 0.28],
    ],
  },
  {
    id: 'vase',
    price: 140,
    wall: [0.008, 0.0036],
    outline: [
      [0.35, 0],
      [0.37, 0.06],
      [0.43, 0.3],
      [0.4, 0.8],
      [0.45, 1.3],
      [0.62, 1.64],
    ],
  },
  {
    id: 'bottle',
    price: 160,
    wall: [0.008, 0.0034],
    outline: [
      [0.42, 0],
      [0.45, 0.06],
      [0.6, 0.3],
      [0.655, 0.62],
      [0.6, 0.95],
      [0.36, 1.22],
      [0.19, 1.42],
      [0.17, 1.64],
      [0.22, 1.82],
    ],
  },
  {
    id: 'jar',
    price: 150,
    wall: [0.008, 0.0042],
    outline: [
      [0.5, 0],
      [0.52, 0.06],
      [0.7, 0.3],
      [0.76, 0.65],
      [0.69, 1.0],
      [0.55, 1.14],
      [0.54, 1.2],
      [0.57, 1.27],
    ],
  },
  {
    id: 'jug',
    price: 180,
    wall: [0.008, 0.0036],
    outline: [
      [0.42, 0],
      [0.44, 0.06],
      [0.6, 0.32],
      [0.62, 0.62],
      [0.47, 0.95],
      [0.41, 1.16],
      [0.47, 1.38],
    ],
  },
];
export const isKind = (x: unknown): x is Kind => FORMS.some((f) => f.id === x);
export const formOf = (k: Kind): Form => FORMS.find((f) => f.id === k) ?? (FORMS[0] as Form);

export type Glaze = 'celadon' | 'tenmoku' | 'ash' | 'shino' | 'iron';
export const GLAZES: Glaze[] = ['celadon', 'tenmoku', 'ash', 'shino', 'iron'];
export const isGlaze = (x: unknown): x is Glaze => GLAZES.includes(x as Glaze);
