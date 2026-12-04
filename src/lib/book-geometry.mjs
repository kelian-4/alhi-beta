import { BoxGeometry, BufferAttribute } from "three";

export function createBookGeometry(simple = false) {
  const geometry = new BoxGeometry(1, 1, 1);
  const source = geometry.getIndex().array;
  const order = [0, 1, 2, 5, 3, 4];
  const sorted = new source.constructor(source.length);
  order.forEach((face, i) => sorted.set(source.subarray(face * 6, face * 6 + 6), i * 6));
  geometry.setIndex(new BufferAttribute(sorted, 1));
  geometry.clearGroups();
  if (simple) {
    geometry.addGroup(0, 30, 0);
    geometry.addGroup(30, 6, 1);
    return geometry;
  }
  geometry.addGroup(0, 12, 0);
  geometry.addGroup(12, 12, 1);
  geometry.addGroup(24, 6, 2);
  geometry.addGroup(30, 6, 3);
  return geometry;
}

export function bookGroupKey(book, lowDetail) {
  return lowDetail ? book.color : `${book.color}|${book.band}`;
}
