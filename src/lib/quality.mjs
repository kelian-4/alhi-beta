export const TIERS = {
  basse: { name: "basse", pixelRatio: 1, antialias: false, shadows: false, shadowSize: 0, anisotropy: 1, minFrameMs: 33, dust: false, spots: 4, decorMax: 4 },
  moyenne: { name: "moyenne", pixelRatio: 1.5, antialias: true, shadows: true, shadowSize: 1024, anisotropy: 4, minFrameMs: 0, dust: true, spots: 8, decorMax: 7 },
  haute: { name: "haute", pixelRatio: 2, antialias: true, shadows: true, shadowSize: 2048, anisotropy: 8, minFrameMs: 0, dust: true, spots: Infinity, decorMax: Infinity },
};

const ORDER = ["basse", "moyenne", "haute"];

export function pickTier({ override = null, deviceMemory, cores, shortSide, coarse = false, saveData = false }) {
  if (override && TIERS[override]) return TIERS[override];
  let score = 2;
  if (saveData) score = 0;
  if (typeof deviceMemory === "number") score = Math.min(score, deviceMemory <= 2 ? 0 : deviceMemory <= 4 ? 1 : 2);
  if (typeof cores === "number") score = Math.min(score, cores <= 2 ? 0 : cores <= 4 ? 1 : 2);
  if (coarse) score = Math.min(score, 1);
  if (typeof shortSide === "number" && shortSide < 520) score = Math.min(score, 1);
  return TIERS[ORDER[score]];
}

export function currentTier() {
  const nav = typeof navigator === "undefined" ? {} : navigator;
  const params = typeof window === "undefined" ? new URLSearchParams() : new URLSearchParams(window.location.search);
  const coarse = typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches;
  const shortSide = typeof window === "undefined" ? undefined : Math.min(window.innerWidth, window.innerHeight);
  return pickTier({
    override: params.get("qualite"),
    deviceMemory: nav.deviceMemory,
    cores: nav.hardwareConcurrency,
    shortSide,
    coarse,
    saveData: Boolean(nav.connection && nav.connection.saveData),
  });
}

export function lowerTier(tier) {
  return TIERS[ORDER[Math.max(0, ORDER.indexOf(tier.name) - 1)]];
}

export function createFrameMonitor({ warmup = 60, window: size = 90, limitMs = 26 } = {}) {
  let seen = 0;
  let total = 0;
  let count = 0;
  let done = false;
  return {
    push(deltaMs) {
      if (done) return false;
      seen += 1;
      if (seen <= warmup) return false;
      total += Math.min(deltaMs, 250);
      count += 1;
      if (count < size) return false;
      done = true;
      return total / count > limitMs;
    },
  };
}
