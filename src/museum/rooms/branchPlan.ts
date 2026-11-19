import type { RoomBounds, WallId } from '../scene/Room';
import type { PlacedRoom } from './floorPlan';

export function shiftBranch(floor: readonly PlacedRoom[], hall: RoomBounds, doorOffset: number, thickness: number): PlacedRoom[] {
  const first = floor[0].bounds;
  const dx = (hall.west + hall.east) / 2 + doorOffset - (first.west + first.east) / 2;
  const dz = hall.north - thickness - first.south;
  return floor.map((placed, index) => ({
    bounds: {
      west: placed.bounds.west + dx,
      east: placed.bounds.east + dx,
      south: placed.bounds.south + dz,
      north: placed.bounds.north + dz,
    },
    doors: { ...placed.doors, previous: index === 0 ? ('sud' as WallId) : placed.doors.previous },
    layout: placed.layout,
  }));
}
