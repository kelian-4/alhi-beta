export const PALETTE = ["#5b2330", "#6e2433", "#3a2a1f", "#4a3a2a", "#27382f", "#1f3a3a", "#2c2b33", "#5a4630", "#7a3b2a", "#35405a", "#4d2f3f", "#6b5a3a"];

export function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const round = (n) => Math.round(n * 10000) / 10000 + 0;

export const extentOf = (w, h, tilt) => w * Math.cos(tilt) + h * Math.sin(Math.abs(tilt));

export function fillShelfRow({ seed, left, width, floor, height, clearDepth, reserved = null }) {
  const rand = random(seed);
  const books = [];
  let cursor = left + 0.01;
  const end = left + width - 0.01;
  while (cursor < end - 0.02) {
    const w = 0.022 + rand() * 0.03;
    const h = height * (0.62 + rand() * 0.3);
    const d = Math.min(clearDepth, 0.17 + rand() * 0.1);
    const wanted = rand() < 0.045;
    const tilt = wanted ? 0.22 + rand() * 0.2 : (rand() - 0.5) * 0.012;
    const extent = extentOf(w, h, tilt);
    if (reserved && cursor < reserved.to && cursor + extent > reserved.from) {
      cursor = reserved.to;
      continue;
    }
    if (cursor + extent > end) break;
    const colorIndex = Math.floor(rand() * PALETTE.length);
    const band = rand() < 0.55;
    const bookSeed = Math.floor(rand() * 1e9);
    const pull = rand() < 0.2 ? rand() * 0.02 : 0;
    books.push({
      x: round(cursor + extent / 2),
      y: round(floor + (h / 2) * Math.cos(tilt) + (w / 2) * Math.sin(Math.abs(tilt))),
      w: round(w),
      h: round(h),
      d: round(d),
      color: PALETTE[colorIndex],
      band,
      tilt: round(tilt),
      seed: bookSeed,
      pull: round(pull),
    });
    cursor += extent + 0.0008 + rand() * 0.0022;
  }
  return books;
}

export const CASE = { width: 4.2, height: 2.6, depth: 0.42, side: 0.07, top: 0.13, base: 0.14, plank: 0.03, rows: 5 };
export const FRONT_Z = 0.02;

export function rowGeometry() {
  const inner = CASE.height - CASE.top - CASE.base;
  const rowHeight = (inner - (CASE.rows - 1) * CASE.plank) / CASE.rows;
  return Array.from({ length: CASE.rows }, (_, i) => ({ index: i, floor: round(CASE.base + i * (rowHeight + CASE.plank)), height: round(rowHeight) }));
}

export function planCaseRows(salt, reservedByRow = {}) {
  const innerWidth = CASE.width - 2 * CASE.side;
  const clearDepth = CASE.depth - 0.06;
  return rowGeometry().map((row) => ({
    ...row,
    books: fillShelfRow({ seed: salt + 7919 * (row.index + 3), left: -innerWidth / 2, width: innerWidth, floor: row.floor, height: row.height, clearDepth, reserved: reservedByRow[row.index] ?? null }),
  }));
}
