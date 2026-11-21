export const DEPTH_RATIO = 0.62;
export const PROMO_DEPTH_RATIO = 0.66;
export const SHELF_DEPTH_MARGIN = 0.16;
export const MAX_TILT = 0.026;
export const BACK_GAP = 0.04;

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

const round = (n) => Math.round(n * 1000) / 1000 + 0;

export function planShelf3d({ room, frame, rows, unit }) {
  const toWorld = (rect) => ({
    x: round(rect.x + rect.w / 2 - room.w / 2),
    y: round(room.h / 2 - (rect.y + rect.h / 2)),
    w: round(rect.w),
    h: round(rect.h),
  });
  const shelfDepth = Math.max(...rows.flatMap((row) => row.items.map((item) => item.rect.h))) * PROMO_DEPTH_RATIO * (1 + SHELF_DEPTH_MARGIN);
  const frontPlane = 0;
  const backZ = -(shelfDepth + unit * BACK_GAP);

  const planks = [];
  const books = [];
  rows.forEach((row, rowIndex) => {
    const plank = toWorld(row.plank);
    planks.push({ ...plank, d: round(shelfDepth), z: round(frontPlane - shelfDepth / 2), row: rowIndex });
    const rand = random(1009 * (rowIndex + 1) + 17);
    row.items.forEach((item, index) => {
      const rect = toWorld(item.rect);
      const promo = item.type === "promo";
      const depth = round(Math.min(shelfDepth * 0.96, item.rect.h * (promo ? PROMO_DEPTH_RATIO : DEPTH_RATIO + (rand() - 0.5) * 0.14)));
      const tilt = promo ? 0 : round((rand() - 0.5) * 2 * MAX_TILT * (index % 5 === 0 ? 1 : 0.3));
      const pull = promo ? 0 : round(rand() * unit * 0.5);
      books.push({
        kind: item.type,
        period: item.period ?? null,
        variant: item.variant ?? 0,
        color: item.color ?? null,
        band: Boolean(item.band),
        row: rowIndex,
        x: rect.x,
        y: rect.y,
        w: rect.w,
        h: rect.h,
        d: depth,
        z: round(frontPlane - pull - depth / 2),
        tilt,
        seed: Math.floor(rand() * 1e9),
      });
    });
  });

  const frameWorld = toWorld(frame);
  return {
    room: { w: room.w, h: room.h },
    shelfDepth: round(shelfDepth),
    backZ: round(backZ),
    frame: { ...frameWorld, d: round(shelfDepth + unit * BACK_GAP * 2), z: round(frontPlane - (shelfDepth + unit * BACK_GAP * 2) / 2) },
    planks,
    books,
  };
}
