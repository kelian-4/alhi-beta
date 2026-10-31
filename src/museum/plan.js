export const SPACING = 3.4;
export const DOOR_W = 1.5;
export const DOOR_H = 2.4;
export const WALL_H = 4.4;
export const MIN_SIZE = 14;
export const MAX_NORTH = 6;
export const PLAYER_RADIUS = 0.35;
export const EYE_HEIGHT = 1.65;

const FACING = {
  north: { normal: [0, 1], rotY: 0 },
  east: { normal: [-1, 0], rotY: -Math.PI / 2 },
  west: { normal: [1, 0], rotY: Math.PI / 2 },
};

function lineUp(count) {
  return Array.from({ length: count }, (_, i) => (i - (count - 1) / 2) * SPACING);
}

export function planHall(periods) {
  const total = periods.length;
  const northCount = Math.min(total, MAX_NORTH);
  const rest = total - northCount;
  const eastCount = Math.ceil(rest / 2);
  const westCount = rest - eastCount;
  const width = Math.max(MIN_SIZE, northCount * SPACING + 3);
  const depth = Math.max(MIN_SIZE, Math.max(eastCount, westCount) * SPACING + 3);

  const doors = [];
  let index = 0;
  const place = (wall, count, at) => {
    lineUp(count).forEach((offset) => {
      const [x, z] = at(offset);
      doors.push({
        period: periods[index++],
        wall,
        x,
        z,
        rotY: FACING[wall].rotY,
        normal: FACING[wall].normal,
      });
    });
  };
  place("north", northCount, (o) => [o, -depth / 2]);
  place("east", eastCount, (o) => [width / 2, o]);
  place("west", westCount, (o) => [-width / 2, o]);

  const board = { x: 0, z: depth * 0.12, width: 3.6, depth: 0.3 };

  return {
    width,
    depth,
    doors,
    board,
    spawn: { x: 0, z: depth / 2 - 2, yaw: 0 },
    bounds: { minX: -width / 2, maxX: width / 2, minZ: -depth / 2, maxZ: depth / 2 },
    obstacles: [
      {
        minX: board.x - board.width / 2,
        maxX: board.x + board.width / 2,
        minZ: board.z - board.depth / 2,
        maxZ: board.z + board.depth / 2,
      },
    ],
  };
}

export function moveVector(forward, strafe, yaw, speed, dt) {
  const length = Math.hypot(forward, strafe);
  if (length === 0) return { dx: 0, dz: 0 };
  const scale = (speed * dt) / Math.max(length, 1);
  const f = forward * scale;
  const s = strafe * scale;
  return {
    dx: -Math.sin(yaw) * f + Math.cos(yaw) * s,
    dz: -Math.cos(yaw) * f - Math.sin(yaw) * s,
  };
}

function blocked(x, z, plan, radius) {
  const { minX, maxX, minZ, maxZ } = plan.bounds;
  if (x < minX + radius || x > maxX - radius || z < minZ + radius || z > maxZ - radius) return true;
  return plan.obstacles.some(
    (o) => x > o.minX - radius && x < o.maxX + radius && z > o.minZ - radius && z < o.maxZ + radius,
  );
}

export function resolveMove(position, dx, dz, plan, radius = PLAYER_RADIUS) {
  let { x, z } = position;
  if (!blocked(x + dx, z, plan, radius)) x += dx;
  if (!blocked(x, z + dz, plan, radius)) z += dz;
  return { x, z };
}
