export const OUTSIDE = {
  file: 'prairie.webp',
  sunU: 0.599,
  yaw: 2.545,
  radius: 90,
  eye: 1.6,
  ground: 0x948a55,
};

export function sunAngle(u: number, yaw: number): number {
  const phi = u * 2 * Math.PI;
  const x = Math.cos(phi);
  const z = Math.sin(phi);
  const rx = x * Math.cos(yaw) + z * Math.sin(yaw);
  const rz = -x * Math.sin(yaw) + z * Math.cos(yaw);
  return (Math.atan2(rx, rz) * 180) / Math.PI;
}
