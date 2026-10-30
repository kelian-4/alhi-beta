export const SHELF_INNER = 150;
export const PROMOS_PER_ROW = 6;
export const MIN_ROWS = 3;

const GAP = 0.2;
const PROMO_SIZES = [
  { w: 6.2, h: 15.6 },
  { w: 7, h: 17.2 },
  { w: 5.8, h: 14.8 },
  { w: 6.6, h: 16.4 },
];
const COLORS = ["#6b3a2a", "#2f4a3b", "#27384f", "#8a6a2b", "#5a2b3a", "#3b3b45", "#7a4a2e", "#33493f", "#4a3a5c", "#a08a5a"];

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

const round = (n) => Math.round(n * 100) / 100;

function fillers(width, rand) {
  const out = [];
  let used = 0;
  while (width - used >= 1.8) {
    const remaining = width - used;
    let w = 2 + rand() * 2.6;
    if (w > remaining) w = remaining;
    if (remaining - w < 1.8 && remaining - w > 0) w = remaining;
    out.push({
      type: "filler",
      w: round(w),
      h: round(10.5 + rand() * 6.5),
      color: COLORS[Math.floor(rand() * COLORS.length)],
      band: rand() > 0.62,
    });
    used += w + GAP;
  }
  return out;
}

function promoWidth(count, startIndex) {
  let sum = 0;
  for (let i = 0; i < count; i++) sum += PROMO_SIZES[(startIndex + i) % PROMO_SIZES.length].w;
  return sum + GAP * Math.max(0, count - 1);
}

function decorativeRow(seed) {
  const rand = random(seed * 7919 + 13);
  return { items: fillers(SHELF_INNER, rand), promos: 0 };
}

function promoRow(periods, offset, seed) {
  const rand = random(seed * 104729 + 7);
  const free = SHELF_INNER - promoWidth(periods.length, offset) - GAP * 2;
  const side = Math.max(0, free / 2);
  const items = [
    ...fillers(side, rand),
    ...periods.map((period, i) => {
      const size = PROMO_SIZES[(offset + i) % PROMO_SIZES.length];
      return { type: "promo", period, variant: (offset + i) % PROMO_SIZES.length, w: size.w, h: size.h };
    }),
    ...fillers(side, rand),
  ];
  return { items, promos: periods.length };
}

export function buildShelfRows(periods) {
  const chunks = [];
  for (let i = 0; i < periods.length; i += PROMOS_PER_ROW) chunks.push(periods.slice(i, i + PROMOS_PER_ROW));
  const rows = [decorativeRow(1)];
  chunks.forEach((chunk, i) => rows.push(promoRow(chunk, i * PROMOS_PER_ROW, i + 2)));
  let seed = 50;
  while (rows.length < MIN_ROWS || rows[rows.length - 1].promos > 0) rows.push(decorativeRow(seed++));
  return rows;
}

export function rowWidth(row) {
  const widths = row.items.reduce((sum, item) => sum + item.w, 0);
  return widths + GAP * Math.max(0, row.items.length - 1);
}
