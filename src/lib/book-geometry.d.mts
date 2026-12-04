import type { BufferGeometry } from 'three';

export function createBookGeometry(simple?: boolean): BufferGeometry;
export function bookGroupKey(book: { color: string; band: boolean }, lowDetail: boolean): string;
