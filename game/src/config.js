// Course definition: 12 gates over 4 legs, 4 seed-drop fields, coastal strip.
// One source of truth for every number the HUD and screenshots show.
export const LEGS = [
  { name: 'Haor Wetlands', z0: 0, z1: 2200 },
  { name: 'Tea Hills', z0: 2200, z1: 4400 },
  { name: 'Alpine Lake', z0: 4400, z1: 6600 },
  { name: 'Coast Run', z0: 6600, z1: 8800 },
];
// x lateral, y altitude (world units; 1 unit = 10 ft on the HUD), z along course.
export const GATES = [
  { x: -60, y: 95, z: 700 }, { x: 70, y: 88, z: 1300 }, { x: -30, y: 85, z: 1900 },
  { x: 90, y: 150, z: 2600 }, { x: -110, y: 175, z: 3300 }, { x: 40, y: 160, z: 4000 },
  { x: -80, y: 300, z: 4700 }, { x: 100, y: 360, z: 5400 }, { x: -40, y: 386, z: 6100 },
  { x: 80, y: 190, z: 6800 }, { x: -60, y: 120, z: 7500 }, { x: 0, y: 70, z: 8150 },
];
export const GATE_R = 34;
// Seed fields sit just past gates 2, 5, 8 and 10; drop with Space.
export const FIELDS = [
  { x: 40, z: 1620, r: 95 }, { x: -60, z: 3650, r: 95 },
  { x: 30, z: 5780, r: 95 }, { x: 30, z: 7120, r: 95 },
];
export const STRIP = { x: 0, z0: 8380, z1: 8780, halfW: 26 };
export const START = { x: 0, y: 100, z: 0, heading: 0, speed: 52 };
export const TIMER_START = 150; // seconds; each gate adds 8
export const BEST_KEY = 'monsoon-seeder-best';
export function legAt(z) {
  for (let i = LEGS.length - 1; i >= 0; i--) if (z >= LEGS[i].z0) return i;
  return 0;
}
