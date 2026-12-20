// Terrain: one heightfield, four biomes blended along the course.
// Deterministic value-noise so screenshots and play always match.
import { STRIP } from './config.js';

function hash(ix, iz) {
  let n = (ix * 374761393 + iz * 668265263) | 0;
  n = (n ^ (n >> 13)) | 0; n = Math.imul(n, 1274126177);
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}
function noise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}
function fbm(x, z) {
  return noise(x, z) * 0.55 + noise(x * 2.1 + 7, z * 2.1 + 3) * 0.3 + noise(x * 4.3 + 13, z * 4.3 + 9) * 0.15;
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

// Biome heights. The flight corridor (|x| < 320) stays below gate altitude;
// relief grows toward the edges so every frame has real depth.
function haorH(x, z) {
  const chan = Math.pow(Math.abs(Math.sin(z * 0.004 + Math.sin(x * 0.002) * 2.2)), 3);
  return 3 + fbm(x * 0.004, z * 0.004) * 9 - chan * 7 + smooth(560, 1000, Math.abs(x)) * 34;
}
function teaH(x, z) {
  const ridge = fbm(x * 0.0016 + 31, z * 0.0016);
  let h = 20 + ridge * 92 + smooth(320, 900, Math.abs(x)) * 150;
  h = mix(h, Math.round(h / 14) * 14, 0.45); // terraces
  return h;
}
function alpineH(x, z) {
  const side = smooth(110, 620, Math.abs(x));
  const peak = Math.pow(fbm(x * 0.0013 + 77, z * 0.0013), 1.6);
  return 6 + side * (120 + peak * 460) + smooth(500, 1000, Math.abs(x)) * 160;
}
function coastH(x, z) {
  const sea = smooth(-80, -520, x); // sea to the left
  let h = mix(16 + fbm(x * 0.003 + 51, z * 0.003) * 46 + smooth(420, 950, x) * 150, -6, sea);
  // Flatten the strip and its approach.
  const flat = smooth(8280, 8420, z) * (1 - smooth(120, 260, Math.abs(x - STRIP.x)));
  return mix(h, 10, flat);
}
export function terrainH(x, z) {
  let h = haorH(x, z);
  h = mix(h, teaH(x, z), smooth(2050, 2450, z));
  h = mix(h, alpineH(x, z), smooth(4250, 4650, z));
  h = mix(h, coastH(x, z), smooth(6450, 6850, z));
  return h;
}

const C = (r, g, b) => [r / 255, g / 255, b / 255];
function mixC(a, b, t) { return [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]; }

// Vertex colour by biome, height, slope and field-cell patchwork.
export function terrainColor(x, z, h, slope) {
  const n = fbm(x * 0.01 + 3, z * 0.01);
  // Haor: green-gold field cells, wet mud near water.
  const cell = hash(Math.floor(x / 130), Math.floor(z / 130));
  let col = mixC(C(104, 188, 82), C(222, 208, 104), cell);
  col = mixC(col, C(64, 128, 66), n * 0.5);
  if (h < 4.5) col = mixC(C(112, 96, 62), col, clamp(h / 4.5, 0, 1));
  // Tea hills: deep layered greens, pale paths on terrace edges.
  let tea = mixC(C(56, 148, 74), C(140, 204, 96), clamp(h / 220, 0, 1));
  tea = mixC(tea, C(168, 196, 120), Math.pow(n, 3) * 0.7);
  col = mixC(col, tea, smooth(2050, 2450, z));
  // Alpine: pine dark low, rock mid, snow high.
  let alp = mixC(C(56, 122, 80), C(128, 136, 146), smooth(80, 230, h));
  alp = mixC(alp, C(248, 250, 253), smooth(210, 340, h));
  if (h < 14) alp = mixC(C(150, 164, 150), alp, clamp(h / 14, 0, 1)); // lake shore
  col = mixC(col, alp, smooth(4250, 4650, z));
  // Coast: sand at shore, grass inland, scrub on hills.
  let coast = mixC(C(122, 192, 96), C(76, 150, 80), clamp(h / 160, 0, 1));
  coast = mixC(C(232, 214, 160), coast, smooth(2, 14, h));
  col = mixC(col, coast, smooth(6450, 6850, z));
  // Steep faces read as rock everywhere.
  col = mixC(col, C(122, 110, 98), smooth(0.55, 1.1, slope) * 0.75);
  const shade = 0.92 + n * 0.16;
  return [col[0] * shade, col[1] * shade, col[2] * shade];
}
export { hash, fbm, clamp, smooth, mix };
