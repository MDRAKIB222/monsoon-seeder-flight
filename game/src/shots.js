// Staged screenshot states ?shot=1..4 — real moments from one run, in order.
// Numbers reconcile: gate 3→6→9→12, timer 1:38→1:12→0:47→0:19,
// pods 4→3→2→1, score 500→1650→2900→3600, slow+low for landing.
import { GATES } from './config.js';
const SHOTS = {
  1: { gate: 2, back: 330, dx: 26, alt: 85, speed: 52, heading: 0.1, bank: -0.18, pitch: 0.03,
    timer: 98, podsLeft: 4, score: 500, fieldsHit: [false, false, false, false] },
  2: { gate: 5, back: 360, dx: -40, alt: 142, speed: 56, heading: -0.08, bank: 0.34, pitch: -0.02,
    timer: 72, podsLeft: 3, score: 1650, fieldsHit: [true, false, false, false] },
  3: { gate: 8, back: 380, dx: 34, alt: 386, speed: 50, heading: 0.06, bank: -0.14, pitch: 0.02,
    timer: 47, podsLeft: 2, score: 2900, fieldsHit: [true, true, false, false] },
  4: { gate: 12, back: 0, dx: 6, alt: 21, speed: 35, heading: 0, bank: 0.04, pitch: -0.1,
    timer: 19, podsLeft: 1, score: 3600, fieldsHit: [true, true, true, false], z: 8330 },
};
export function stageShot(name, s) {
  const shot = SHOTS[name] || SHOTS[1];
  const gt = GATES[Math.min(shot.gate, 11)];
  s.mode = 'playing';
  s.pos = { x: (shot.z ? 6 : gt.x + shot.dx), y: shot.alt, z: shot.z || gt.z - shot.back };
  s.heading = shot.heading; s.bank = shot.bank; s.pitch = shot.pitch;
  s.speed = shot.speed; s.gate = shot.gate; s.timer = shot.timer;
  s.podsLeft = shot.podsLeft; s.score = shot.score; s.fieldsHit = [...shot.fieldsHit];
  s.pods = []; s.message = ''; s.propAngle = 0.7; s.throttle = 0.62;
  return s;
}
