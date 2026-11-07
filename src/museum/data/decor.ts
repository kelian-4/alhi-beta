export interface Plinth {
  height: number;
  width: number;
}

export interface DecorModel {
  file: string;
  height: number;
  halfX: number;
  halfZ: number;
  yaw: number;
  plinth?: Plinth;
}

const bust = { height: 0.95, width: 0.7 };

export const DECOR: Record<string, DecorModel> = {
  'buste-anubis': { file: 'buste-anubis.glb', height: 0.9, halfX: 0.4, halfZ: 0.4, yaw: 0, plinth: bust },
  'buste-bastet': { file: 'buste-bastet.glb', height: 0.85, halfX: 0.4, halfZ: 0.4, yaw: 0, plinth: bust },
  'buste-pierre': { file: 'buste-pierre.glb', height: 0.55, halfX: 0.35, halfZ: 0.35, yaw: 0, plinth: { height: 1, width: 0.6 } },
  colonne: { file: 'colonne.glb', height: 2.8, halfX: 0.42, halfZ: 0.42, yaw: 0 },
  'banc-pierre': { file: 'banc-pierre.glb', height: 0.5, halfX: 0.9, halfZ: 0.35, yaw: 0 },
  'banc-bois': { file: 'banc-bois.glb', height: 0.8, halfX: 0.98, halfZ: 0.45, yaw: 0 },
  canape: { file: 'canape.glb', height: 0.85, halfX: 1, halfZ: 0.42, yaw: 0 },
  amphore: { file: 'amphore.glb', height: 1.1, halfX: 0.4, halfZ: 0.3, yaw: 0 },
  'vase-gris': { file: 'vase-gris.glb', height: 0.9, halfX: 0.45, halfZ: 0.3, yaw: 0 },
  'vase-vert': { file: 'vase-vert.glb', height: 0.8, halfX: 0.3, halfZ: 0.3, yaw: 0 },
  jarre: { file: 'jarre.glb', height: 0.8, halfX: 0.34, halfZ: 0.4, yaw: 0 },
  plante: { file: 'plante.glb', height: 0.95, halfX: 0.3, halfZ: 0.3, yaw: 0 },
  monstera: { file: 'monstera.glb', height: 0.9, halfX: 0.55, halfZ: 0.62, yaw: 0 },
  topiaire: { file: 'topiaire.glb', height: 1, halfX: 0.25, halfZ: 0.25, yaw: 0 },
  lampadaire: { file: 'lampadaire.glb', height: 1.7, halfX: 0.25, halfZ: 0.25, yaw: 0 },
};

export const CORNER_POOL: readonly string[] = [
  'plante',
  'topiaire',
  'monstera',
  'vase-gris',
  'vase-vert',
  'jarre',
  'amphore',
  'lampadaire',
  'colonne',
  'buste-pierre',
  'buste-anubis',
  'buste-bastet',
];

export const SEAT_POOL: readonly string[] = ['banc-pierre', 'banc-bois', 'canape'];
