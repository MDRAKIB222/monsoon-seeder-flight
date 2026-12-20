// Flight model + course rules. Arcade but honest: bank turns, pitch trades
// speed for altitude, throttle sets cruise, stall below 34 kt.
import { GATES, GATE_R, FIELDS, STRIP, START, TIMER_START, legAt } from './config.js';
import { terrainH, clamp } from './world.js';

export function createState() {
  return {
    mode: 'title', // title | playing | paused | done
    pos: { ...START }, heading: 0, pitch: 0, bank: 0, speed: START.speed,
    throttle: 0.62, gate: 0, timer: TIMER_START, podsLeft: 4, pods: [],
    fieldsHit: [false, false, false, false], score: 0, elapsed: 0,
    propAngle: 0, message: '', messageT: 0, crashes: 0, grade: '', wind: 0,
    checkpoint: null, spray: false,
  };
}
export function resetRun(s) {
  Object.assign(s, createState(), { mode: 'playing' });
  s.checkpoint = snapshot(s);
}
function snapshot(s) {
  return { pos: { ...s.pos }, heading: s.heading, speed: s.speed, gate: s.gate,
    timer: s.timer, podsLeft: s.podsLeft, score: s.score, fieldsHit: [...s.fieldsHit] };
}
function respawn(s) {
  const c = s.checkpoint;
  s.pos = { ...c.pos }; s.heading = c.heading; s.speed = Math.max(c.speed, 48);
  s.gate = c.gate; s.timer = Math.max(c.timer, 25); s.podsLeft = c.podsLeft;
  s.score = c.score; s.fieldsHit = [...c.fieldsHit]; s.pods = [];
  s.pitch = 0; s.bank = 0; s.crashes++;
  say(s, 'Checkpoint — fly again');
}
function say(s, text) { s.message = text; s.messageT = 2.4; }

export function dropPod(s) {
  if (s.mode !== 'playing' || s.podsLeft <= 0) return;
  s.podsLeft--;
  s.pods.push({ x: s.pos.x, y: s.pos.y - 4, z: s.pos.z, vx: Math.sin(s.heading) * s.speed * 0.55,
    vz: Math.cos(s.heading) * s.speed * 0.55, vy: 0, spin: 0 });
  say(s, 'Seed pod away');
}

export function step(s, input, dt) {
  if (s.mode !== 'playing') return;
  s.elapsed += dt;
  s.timer -= dt;
  if (s.messageT > 0) s.messageT -= dt;
  s.wind = legAt(s.pos.z) === 2 ? -4 : legAt(s.pos.z) === 3 ? 6 : 0;

  // Steering: arrows/A,D bank; mouse offset adds gentle bank. Up/Down pitch.
  const steer = clamp(input.steer + input.mouseX * 0.7, -1, 1);
  const targetBank = steer * 0.85;
  s.bank += (targetBank - s.bank) * Math.min(1, dt * 3.2);
  s.heading += Math.sin(s.bank) * dt * 0.55 * (52 / Math.max(s.speed, 30));
  const targetPitch = clamp(input.climb * 0.42 - input.mouseY * 0.3, -0.5, 0.5);
  s.pitch += (targetPitch - s.pitch) * Math.min(1, dt * 2.6);
  if (input.throttle) s.throttle = clamp(s.throttle + input.throttle * dt * 0.55, 0.12, 1);
  const cruise = 30 + s.throttle * 62;
  s.speed += (cruise - s.speed) * dt * 0.5 - Math.sin(s.pitch) * dt * 26;
  s.speed = clamp(s.speed, 22, 112);
  if (s.speed < 34) { s.pitch -= dt * 0.7; if (s.messageT <= 0) say(s, 'STALL — nose down, add throttle'); }

  const fx = Math.sin(s.heading), fz = Math.cos(s.heading);
  s.pos.x += (fx * s.speed + s.wind * 0.35) * dt;
  s.pos.z += fz * s.speed * dt;
  s.pos.y += Math.sin(s.pitch) * s.speed * dt;
  s.pos.y = clamp(s.pos.y, 4, 520);
  s.pos.x = clamp(s.pos.x, -780, 780);
  s.propAngle += dt * (14 + s.throttle * 40);
  s.spray = input.spray;

  // Gates in order.
  const gt = GATES[s.gate];
  if (gt && Math.abs(s.pos.z - gt.z) < 14) {
    const d = Math.hypot(s.pos.x - gt.x, s.pos.y - gt.y);
    if (d < GATE_R) {
      s.gate++; s.timer += 8; s.score += 250;
      say(s, s.gate >= 12 ? 'All gates — land on the strip' : `Gate ${s.gate}/12  +8s`);
      s.checkpoint = snapshot(s);
    }
  }
  // Seed pods fall with drag; a field hit blooms for 600.
  for (const pod of s.pods) {
    pod.vy -= 55 * dt; pod.spin += dt * 3;
    pod.x += pod.vx * dt; pod.z += pod.vz * dt; pod.y += pod.vy * dt;
    const gy = Math.max(terrainH(pod.x, pod.z), 2.4);
    if (pod.y <= gy + 1) {
      pod.dead = true;
      FIELDS.forEach((f, i) => {
        if (!s.fieldsHit[i] && Math.hypot(pod.x - f.x, pod.z - f.z) < f.r) {
          s.fieldsHit[i] = true; s.score += 600; say(s, 'Field seeded  +600');
        }
      });
    }
  }
  s.pods = s.pods.filter(p => !p.dead);

  // Ground contact: landing on the strip after gate 12, else a crash.
  const groundY = Math.max(terrainH(s.pos.x, s.pos.z), 2.4);
  const onStrip = Math.abs(s.pos.x - STRIP.x) < STRIP.halfW && s.pos.z > STRIP.z0 && s.pos.z < STRIP.z1;
  if (s.pos.y <= groundY + 3.4) {
    if (s.gate >= 12 && onStrip && s.speed < 88) {
      const fields = s.fieldsHit.filter(Boolean).length;
      s.score += 1000 + Math.max(0, Math.round(s.timer)) * 10 + fields * 150;
      s.grade = s.score >= 5200 ? 'S' : s.score >= 4300 ? 'A' : s.score >= 3400 ? 'B' : 'C';
      s.mode = 'done'; say(s, 'Touchdown');
    } else if (s.gate >= 12 && onStrip) {
      say(s, 'Too fast — go around'); s.pos.y = groundY + 26; s.speed = 62;
    } else respawn(s);
  }
  if (s.timer <= 0) { s.timer = 30; say(s, 'Out of time — checkpoint'); respawn(s); }
  if (s.pos.z > 9050) respawn(s);
}
export function hudNumbers(s) {
  return {
    altFt: Math.round(s.pos.y * 10), speedKt: Math.round(s.speed * 1.85),
    headingDeg: Math.round(((s.heading * 180 / Math.PI) % 360 + 360) % 360),
  };
}
