export const CASE = { width: 4.2, height: 2.6, depth: 0.42, side: 0.07, top: 0.13, base: 0.14, plank: 0.03, rows: 5 };
export const PROMO_ROW = 2;
export const FRONT_Z = 0.02;
export const PROMO = { thickness: 0.065, height: 0.42, depth: 0.308, gap: 0.014, cover: 0.005, out: 0.05, margin: 0.06 };
export const TABLE = { x: 0, z: 1.3, width: 1.8, depth: 1.0, top: 0.76, thickness: 0.05 };
export const LAMP = { x: -0.62, z: 1.05, height: 0.42 };
export const BASE_VIEW = { fov: 44, position: [0, 1.55, 3.9], target: [0, 1.3, 0], span: 4.5 };
export const PORTRAIT_VIEW = { fov: 50, position: [0, 1.45, 3.2], target: [0, 1.0, 0.35], span: 1.7 };
export const READING = { fov: 38, maxHeight: 0.72, centerY: 0.54, landscapeFrom: 1.15, spreadWidth: 0.94, singleWidth: 0.9, minPage: 260 };
export const TIMES = { pull: 0.55, lift: 0.3, flight: 1.5, land: 0.45, zoom: 0.6 };
export const HOVER_PULL = 0.035;
export const PALETTE = ["#5b2330", "#6e2433", "#3a2a1f", "#4a3a2a", "#27382f", "#1f3a3a", "#2c2b33", "#5a4630", "#7a3b2a", "#35405a", "#4d2f3f", "#6b5a3a"];

function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const round = (n) => Math.round(n * 10000) / 10000 + 0;

export function rowGeometry() {
  const inner = CASE.height - CASE.top - CASE.base;
  const rowHeight = (inner - (CASE.rows - 1) * CASE.plank) / CASE.rows;
  return Array.from({ length: CASE.rows }, (_, i) => ({ index: i, floor: round(CASE.base + i * (rowHeight + CASE.plank)), height: round(rowHeight) }));
}

export const extentOf = (w, h, tilt) => w * Math.cos(tilt) + h * Math.sin(Math.abs(tilt));

export function promoSpan(count) {
  return count * PROMO.thickness + Math.max(0, count - 1) * PROMO.gap;
}

export function planLibrary(periods) {
  const rows = rowGeometry();
  const innerWidth = CASE.width - 2 * CASE.side;
  const left = -innerWidth / 2;
  const clearDepth = CASE.depth - 0.06;
  const promos = [];
  const span = promoSpan(periods.length);
  const planRows = rows.map((row) => {
    const rand = random(7919 * (row.index + 3));
    const books = [];
    const reserved = row.index === PROMO_ROW ? { from: -span / 2 - PROMO.margin, to: span / 2 + PROMO.margin } : null;
    let cursor = left + 0.01;
    const end = left + innerWidth - 0.01;
    while (cursor < end - 0.02) {
      const w = 0.022 + rand() * 0.03;
      const h = row.height * (0.62 + rand() * 0.3);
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
      const seed = Math.floor(rand() * 1e9);
      const pull = rand() < 0.2 ? rand() * 0.02 : 0;
      books.push({
        x: round(cursor + extent / 2),
        y: round(row.floor + (h / 2) * Math.cos(tilt) + (w / 2) * Math.sin(Math.abs(tilt))),
        w: round(w),
        h: round(h),
        d: round(d),
        color: PALETTE[colorIndex],
        band,
        tilt: round(tilt),
        seed,
        pull: round(pull),
      });
      cursor += extent + 0.0008 + rand() * 0.0022;
    }
    return { ...row, books };
  });
  const rowOfPromo = rows[PROMO_ROW];
  periods.forEach((period, i) => {
    promos.push({
      period,
      x: round(-span / 2 + PROMO.thickness / 2 + i * (PROMO.thickness + PROMO.gap)),
      floor: rowOfPromo.floor,
      w: PROMO.thickness,
      h: PROMO.height,
      d: PROMO.depth,
      index: i,
    });
  });
  return { rows: planRows, promos, table: TABLE, lamp: LAMP };
}

export function viewFor(aspect, view = BASE_VIEW) {
  const half = (view.fov * Math.PI) / 360;
  const hfov = 2 * Math.atan(Math.tan(half) * aspect);
  const needed = view.span / 2 / Math.tan(hfov / 2);
  const dz = view.position[2] - view.target[2];
  const distance = Math.max(dz, needed);
  const k = distance / dz;
  return {
    fov: view.fov,
    position: [view.position[0], round(view.target[1] + (view.position[1] - view.target[1]) * k), round(view.target[2] + dz * k)],
    target: view.target,
  };
}

export function baseViewFor(aspect) {
  return viewFor(aspect, aspect < 0.9 ? PORTRAIT_VIEW : BASE_VIEW);
}

export function standingCenter(promo) {
  return [promo.x, round(promo.floor + promo.h / 2), round(FRONT_Z - promo.d / 2 + PROMO.out)];
}

export function lyingCenter() {
  return [TABLE.x, round(TABLE.top + PROMO.thickness / 2 + 0.002), TABLE.z + 0.05];
}

export function lyingBasis() {
  return [
    [0, 0, -1],
    [1, 0, 0],
    [0, -1, 0],
  ];
}

export function applyBasis(basis, v) {
  return [0, 1, 2].map((r) => round(basis[r][0] * v[0] + basis[r][1] * v[1] + basis[r][2] * v[2]));
}

export function catmull(points, t) {
  const n = points.length - 1;
  const scaled = Math.min(Math.max(t, 0), 1) * n;
  const i = Math.min(Math.floor(scaled), n - 1);
  const f = scaled - i;
  const p0 = points[Math.max(i - 1, 0)];
  const p1 = points[i];
  const p2 = points[i + 1];
  const p3 = points[Math.min(i + 2, n)];
  return [0, 1, 2].map((k) => {
    const a = -0.5 * p0[k] + 1.5 * p1[k] - 1.5 * p2[k] + 0.5 * p3[k];
    const b = p0[k] - 2.5 * p1[k] + 2 * p2[k] - 0.5 * p3[k];
    const c = -0.5 * p0[k] + 0.5 * p2[k];
    return ((a * f + b) * f + c) * f + p1[k];
  });
}

export function flightPoints(promo) {
  const start = standingCenter(promo);
  const end = lyingCenter();
  const pulled = [start[0], start[1], round(start[2] + 0.22)];
  const lifted = [start[0], round(start[1] + 0.05), round(start[2] + 0.3)];
  const mid = [round(start[0] * 0.45), round(start[1] + 0.2), round(0.9)];
  const above = [end[0], round(TABLE.top + 0.32), end[2]];
  return { start, pulled, lifted, mid, above, end, curve: [lifted, mid, above] };
}

export function readingLayout(width, height) {
  const aspect = width / height;
  const ratio = PROMO.depth / PROMO.height;
  const wide = aspect >= READING.landscapeFrom;
  const spreadFraction = Math.min(READING.maxHeight, (READING.spreadWidth * aspect) / (2 * ratio));
  const landscape = wide && ratio * spreadFraction * height >= READING.minPage;
  const fraction = landscape ? spreadFraction : Math.min(READING.maxHeight, (READING.singleWidth * aspect) / ratio);
  const visible = PROMO.height / fraction;
  const top = lyingCenter()[1] + PROMO.thickness / 2;
  const centerX = lyingCenter()[0];
  const centerZ = lyingCenter()[2];
  const distance = visible / 2 / Math.tan((READING.fov * Math.PI) / 360);
  const cameraZ = centerZ + (0.5 - READING.centerY) * visible;
  return {
    landscape,
    fov: READING.fov,
    position: [centerX, round(top + distance), round(cameraZ)],
    target: [centerX, round(top), round(cameraZ)],
    up: [0, 0, -1],
    cover: { cx: 0.5, cy: READING.centerY, w: round((ratio * fraction) / aspect), h: round(fraction) },
    stageWidth: round(((landscape ? 2 : 1) * ratio * fraction) / aspect),
  };
}
