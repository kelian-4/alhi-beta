export const heroColors: string[];
export function makeCanvas(width: number, height: number): HTMLCanvasElement;
export function mulberry(seed: number): () => number;
export function leatherCanvas(color: string, seed: number, size: number): HTMLCanvasElement;
export function coverCanvas(input: { color: string; period: string; seed: number }): HTMLCanvasElement;
export function backCoverCanvas(input: { color: string; seed: number }): HTMLCanvasElement;
export function coverImage(kind: 'front' | 'back', input: { period: string; index: number }): string;
export function spineCanvas(input: { color: string; band: boolean; title: string | null; seed: number }): HTMLCanvasElement;
export function pageEdgeCanvas(): HTMLCanvasElement;
