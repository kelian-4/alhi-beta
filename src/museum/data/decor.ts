export interface Plinth {
  height: number;
  width: number;
}

export type Mount = 'floor' | 'wall' | 'ceiling';

export interface DecorModel {
  file: string;
  height: number;
  halfX: number;
  halfZ: number;
  yaw: number;
  statue?: boolean;
  plinth?: Plinth;
  mount?: Mount;
  elevation?: number;
}

const bust = { height: 0.95, width: 0.7 };
const stand = (width: number) => ({ height: 0.9, width });

export const DECOR: Record<string, DecorModel> = {
  'buste-anubis': { file: 'buste-anubis.glb', height: 0.9, halfX: 0.4, halfZ: 0.4, yaw: 0, statue: true, plinth: bust },
  'buste-bastet': { file: 'buste-bastet.glb', height: 0.85, halfX: 0.4, halfZ: 0.4, yaw: 0, statue: true, plinth: bust },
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
  'jarre-grecque': { file: 'jarre-grecque.glb', height: 1.1, halfX: 0.32, halfZ: 0.4, yaw: 0 },
  obelisque: { file: 'obelisque.glb', height: 2.8, halfX: 0.65, halfZ: 0.65, yaw: 0, statue: true },
  'colonne-fine': { file: 'colonne-fine.glb', height: 2.8, halfX: 0.42, halfZ: 0.42, yaw: 0 },
  'colonne-temple': { file: 'colonne-temple.glb', height: 3, halfX: 0.5, halfZ: 0.5, yaw: 0 },
  'statue-ra': { file: 'statue-ra.glb', height: 0.95, halfX: 0.35, halfZ: 0.35, yaw: 0, statue: true, plinth: { height: 1, width: 0.6 } },
  'pot-plante': { file: 'pot-plante.glb', height: 0.9, halfX: 0.36, halfZ: 0.36, yaw: 0 },
  'pot-fleuri': { file: 'pot-fleuri.glb', height: 1, halfX: 0.3, halfZ: 0.42, yaw: 0 },
  'pot-tour': { file: 'pot-tour.glb', height: 1.1, halfX: 0.25, halfZ: 0.25, yaw: 0 },
  bananier: { file: 'bananier.glb', height: 1.1, halfX: 0.48, halfZ: 0.55, yaw: 0 },
  palmier: { file: 'palmier.glb', height: 2.2, halfX: 0.98, halfZ: 0.98, yaw: 0 },
  cristaux: { file: 'cristaux.glb', height: 1.8, halfX: 0.38, halfZ: 0.4, yaw: 0, statue: true },
  cloche: { file: 'cloche.glb', height: 1.6, halfX: 0.38, halfZ: 0.38, yaw: 0 },
  'vase-brise': { file: 'vase-brise.glb', height: 0.6, halfX: 0.7, halfZ: 0.7, yaw: 0 },
  tambour: { file: 'tambour.glb', height: 0.9, halfX: 0.58, halfZ: 0.58, yaw: 0 },
  'sculpture-girafe': { file: 'sculpture-girafe.glb', height: 1, halfX: 0.35, halfZ: 0.55, yaw: 0, statue: true, plinth: stand(0.7) },
  'sculpture-paon': { file: 'sculpture-paon.glb', height: 0.9, halfX: 0.46, halfZ: 0.46, yaw: 0, statue: true, plinth: stand(0.9) },
  'sculpture-ours': { file: 'sculpture-ours.glb', height: 0.9, halfX: 0.36, halfZ: 0.6, yaw: 0, statue: true, plinth: stand(0.7) },
  'sculpture-cheval': { file: 'sculpture-cheval.glb', height: 1.1, halfX: 0.35, halfZ: 0.85, yaw: 0, statue: true, plinth: stand(0.6) },
  'sculpture-pingouin': { file: 'sculpture-pingouin.glb', height: 0.9, halfX: 0.6, halfZ: 0.35, yaw: 0, statue: true, plinth: stand(0.7) },
  'sculpture-poussin': { file: 'sculpture-poussin.glb', height: 0.9, halfX: 0.76, halfZ: 0.56, yaw: 0, statue: true, plinth: stand(0.7) },
  'sculpture-lion': { file: 'sculpture-lion.glb', height: 0.9, halfX: 0.4, halfZ: 0.75, yaw: 0, statue: true, plinth: stand(0.7) },
  'sculpture-raptor': { file: 'sculpture-raptor.glb', height: 0.9, halfX: 0.48, halfZ: 0.52, yaw: 0, statue: true, plinth: stand(0.7) },
  'sculpture-sphinx': { file: 'sculpture-sphinx.glb', height: 0.9, halfX: 0.56, halfZ: 0.35, yaw: 0, statue: true, plinth: stand(0.7) },
  'sculpture-hibou': { file: 'sculpture-hibou.glb', height: 0.8, halfX: 0.8, halfZ: 0.85, yaw: 0, statue: true, plinth: stand(0.7) },
  'sculpture-lama': { file: 'sculpture-lama.glb', height: 0.9, halfX: 0.35, halfZ: 0.47, yaw: 0, statue: true, plinth: stand(0.7) },
  'sculpture-tortue': { file: 'sculpture-tortue.glb', height: 0.9, halfX: 0.76, halfZ: 0.4, yaw: 0, statue: true, plinth: stand(0.7) },
  'sculpture-kangourou': { file: 'sculpture-kangourou.glb', height: 0.9, halfX: 0.53, halfZ: 0.45, yaw: 0, statue: true, plinth: stand(0.7) },
  banquette: { file: 'banquette.glb', height: 0.55, halfX: 0.78, halfZ: 0.3, yaw: 0 },
  tabouret: { file: 'tabouret.glb', height: 0.5, halfX: 0.26, halfZ: 0.26, yaw: 0 },
  fauteuil: { file: 'fauteuil.glb', height: 0.9, halfX: 0.32, halfZ: 0.3, yaw: 0 },
  'chaise-longue': { file: 'chaise-longue.glb', height: 0.85, halfX: 0.8, halfZ: 0.34, yaw: 0 },
  'chaise-spectateur': { file: 'chaise-spectateur.glb', height: 0.85, halfX: 0.28, halfZ: 0.28, yaw: 0 },
  'table-ronde': { file: 'table-ronde.glb', height: 0.7, halfX: 0.64, halfZ: 0.64, yaw: 0 },
  'table-basse': { file: 'table-basse.glb', height: 0.6, halfX: 0.74, halfZ: 0.42, yaw: 0 },
  jardiniere: { file: 'jardiniere.glb', height: 0.6, halfX: 0.8, halfZ: 0.26, yaw: 0 },
  'etagere-basse': { file: 'etagere-basse.glb', height: 1, halfX: 1.02, halfZ: 0.48, yaw: 0 },
  'etagere-haute': { file: 'etagere-haute.glb', height: 2.2, halfX: 0.46, halfZ: 0.46, yaw: 0 },
  applique: { file: 'applique.glb', height: 0.45, halfX: 0.25, halfZ: 0.1, yaw: 0, mount: 'wall', elevation: 2 },
  lustre: { file: 'lustre.glb', height: 1.6, halfX: 0.75, halfZ: 0.45, yaw: 0, mount: 'ceiling' },
  'suspension-lanterne': { file: 'suspension-lanterne.glb', height: 1.5, halfX: 0.3, halfZ: 0.3, yaw: 0, mount: 'ceiling' },
  'barre-lumineuse': { file: 'barre-lumineuse.glb', height: 0.3, halfX: 1.55, halfZ: 0.2, yaw: 0, mount: 'ceiling' },
  'guirlande-murale': { file: 'guirlande-murale.glb', height: 1.2, halfX: 1.9, halfZ: 0.25, yaw: 0, mount: 'wall', elevation: 2.3 },
  'guirlande-lumineuse': { file: 'guirlande-lumineuse.glb', height: 0.3, halfX: 2.05, halfZ: 0.05, yaw: 0, mount: 'wall', elevation: 3.4 },
  'arbre-petit': { file: 'arbre-petit.glb', height: 4.5, halfX: 2.1, halfZ: 1.9, yaw: 0 },
  'arbre-moyen': { file: 'arbre-moyen.glb', height: 7, halfX: 3.8, halfZ: 4.2, yaw: 0 },
  'arbre-grand': { file: 'arbre-grand.glb', height: 8, halfX: 5.3, halfZ: 3.2, yaw: 0 },
  'buisson-rond': { file: 'buisson-rond.glb', height: 1.1, halfX: 0.97, halfZ: 0.65, yaw: 0 },
  'buisson-long': { file: 'buisson-long.glb', height: 1.1, halfX: 1.15, halfZ: 0.6, yaw: 0 },
  fontaine: { file: 'fontaine.glb', height: 1.5, halfX: 3.4, halfZ: 3.4, yaw: 0 },
  cloture: { file: 'cloture.glb', height: 0.9, halfX: 1.58, halfZ: 0.06, yaw: 0 },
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
  'buste-anubis',
  'buste-bastet',
  'jarre-grecque',
  'obelisque',
  'colonne-fine',
  'colonne-temple',
  'statue-ra',
  'pot-plante',
  'pot-fleuri',
  'pot-tour',
  'bananier',
  'palmier',
  'cristaux',
  'cloche',
  'vase-brise',
  'sculpture-girafe',
  'sculpture-paon',
  'sculpture-ours',
  'sculpture-cheval',
  'sculpture-pingouin',
  'sculpture-poussin',
  'sculpture-lion',
  'sculpture-raptor',
  'sculpture-sphinx',
  'sculpture-hibou',
  'sculpture-lama',
  'sculpture-tortue',
  'sculpture-kangourou',
];

export const SEAT_POOL: readonly string[] = ['banc-pierre', 'banc-bois', 'canape', 'banquette', 'fauteuil', 'chaise-longue', 'chaise-spectateur', 'tabouret'];

export const CENTER_POOL: readonly string[] = [
  'table-ronde',
  'table-basse',
  'tambour',
  'vase-brise',
  'cristaux',
  'sculpture-girafe',
  'sculpture-paon',
  'sculpture-ours',
  'sculpture-cheval',
  'sculpture-pingouin',
  'sculpture-poussin',
  'sculpture-lion',
  'sculpture-raptor',
  'sculpture-sphinx',
  'sculpture-hibou',
  'sculpture-lama',
  'sculpture-tortue',
  'sculpture-kangourou',
  'statue-ra',
  'buste-anubis',
  'buste-bastet',
];

export const EDGE_POOL: readonly string[] = [
  'etagere-basse',
  'etagere-haute',
  'jardiniere',
  'banquette',
  'banc-pierre',
  'banc-bois',
  'canape',
  'chaise-longue',
  'table-basse',
  'tambour',
  'pot-fleuri',
];

export const WALL_POOL: readonly string[] = ['applique', 'guirlande-murale', 'guirlande-lumineuse'];

export const CEILING_POOL: readonly string[] = ['lustre', 'suspension-lanterne', 'barre-lumineuse'];
