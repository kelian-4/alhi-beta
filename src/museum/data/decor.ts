export interface Plinth {
  height: number;
  width: number;
}

export interface DecorModel {
  file: string;
  height: number;
  radius: number;
  yaw: number;
  plinth?: Plinth;
}

export const DECOR: Record<string, DecorModel> = {
  'statue-grecque-1': { file: 'statue-grecque-1.glb', height: 1.8, radius: 0.6, yaw: 0, plinth: { height: 0.3, width: 0.95 } },
  'statue-grecque-2': { file: 'statue-grecque-2.glb', height: 1.8, radius: 0.6, yaw: 0, plinth: { height: 0.3, width: 0.95 } },
  'buste-anubis': { file: 'buste-anubis.glb', height: 0.9, radius: 0.55, yaw: 0, plinth: { height: 0.95, width: 0.7 } },
  'buste-bastet': { file: 'buste-bastet.glb', height: 0.85, radius: 0.5, yaw: 0, plinth: { height: 0.95, width: 0.7 } },
  amphore: { file: 'amphore.glb', height: 1.1, radius: 0.5, yaw: 0 },
  plante: { file: 'plante.glb', height: 0.95, radius: 0.4, yaw: 0 },
};
