// WebGL renderer: heightfield terrain, water, trees, villages, gates,
// seed fields, clouds and a low-poly crop-duster, all procedural.
// Matte gates and a bright sky keep the scene — not the HUD — the hero.
import { GATES, GATE_R, FIELDS, STRIP } from './config.js';
import { terrainH, terrainColor, hash, clamp, smooth } from './world.js';

const VS = `
attribute vec3 p; attribute vec3 n; attribute vec3 c;
uniform mat4 mvp; uniform mat4 model;
varying vec3 vc; varying vec3 vn; varying float vz;
void main(){ vec4 w = model * vec4(p,1.0); gl_Position = mvp * vec4(p,1.0);
  vc = c; vn = mat3(model) * n; vz = -gl_Position.z; }`;
const FS = `
precision mediump float;
varying vec3 vc; varying vec3 vn; varying float vz;
uniform vec3 fog; uniform float fogNear; uniform float fogFar; uniform float alpha;
void main(){ vec3 L = normalize(vec3(-0.45,0.8,0.35));
  float d = max(dot(normalize(vn), L), 0.0);
  vec3 col = vc * (0.74 + 0.5 * d);
  float f = clamp((vz - fogNear) / (fogFar - fogNear), 0.0, 1.0);
  gl_FragColor = vec4(mix(col, fog, f * 0.82), alpha); }`;
const SKY_VS = `attribute vec2 p; varying vec2 v; void main(){ v=p; gl_Position=vec4(p,0.999,1.0); }`;
const SKY_FS = `precision mediump float; varying vec2 v;
void main(){ float t = clamp(v.y*0.5+0.5, 0.0, 1.0);
  vec3 col = mix(vec3(0.98,0.90,0.76), vec3(0.45,0.72,0.94), pow(t,0.75));
  vec2 sun = v - vec2(0.62,0.55);
  col += vec3(1.0,0.88,0.6) * exp(-dot(sun,sun)*30.0) * 0.38;
  gl_FragColor = vec4(col,1.0); }`;

function mat4() { return new Float32Array(16); }
function perspective(fov, asp, near, far) {
  const f = 1 / Math.tan(fov / 2), m = mat4();
  m[0] = f / asp; m[5] = f; m[10] = (far + near) / (near - far); m[11] = -1;
  m[14] = 2 * far * near / (near - far); return m;
}
function lookAt(e, c, up) {
  let zx = e[0] - c[0], zy = e[1] - c[1], zz = e[2] - c[2];
  let l = Math.hypot(zx, zy, zz); zx /= l; zy /= l; zz /= l;
  let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
  l = Math.hypot(xx, xy, xz) || 1; xx /= l; xy /= l; xz /= l;
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
  const m = mat4();
  m[0] = xx; m[1] = yx; m[2] = zx; m[4] = xy; m[5] = yy; m[6] = zy; m[8] = xz; m[9] = yz; m[10] = zz;
  m[12] = -(xx * e[0] + xy * e[1] + xz * e[2]);
  m[13] = -(yx * e[0] + yy * e[1] + yz * e[2]);
  m[14] = -(zx * e[0] + zy * e[1] + zz * e[2]); m[15] = 1; return m;
}
function mul(a, b) {
  const m = mat4();
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
    m[c * 4 + r] = s;
  } return m;
}
function modelMat(x, y, z, yaw, pitch, roll, s = 1) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const cr = Math.cos(roll), sr = Math.sin(roll);
  // R = Ry(yaw) * Rx(pitch) * Rz(roll), forward = +Z rotated
  const m = mat4();
  m[0] = (cy * cr + sy * sp * sr) * s; m[1] = (cp * sr) * s; m[2] = (-sy * cr + cy * sp * sr) * s;
  m[4] = (-cy * sr + sy * sp * cr) * s; m[5] = (cp * cr) * s; m[6] = (sy * sr + cy * sp * cr) * s;
  m[8] = (sy * cp) * s; m[9] = (-sp) * s; m[10] = (cy * cp) * s;
  m[12] = x; m[13] = y; m[14] = z; m[15] = 1; return m;
}
const IDENT = modelMat(0, 0, 0, 0, 0, 0);

// Geometry accumulator: position + normal + colour triangles.
class Geo {
  constructor() { this.v = []; }
  tri(a, b, c, col) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    for (const p of [a, b, c]) this.v.push(p[0], p[1], p[2], nx, ny, nz, col[0], col[1], col[2]);
  }
  quad(a, b, c, d, col) { this.tri(a, b, c, col); this.tri(a, c, d, col); }
  box(x, y, z, w, h, d, col, yaw = 0) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const P = (dx, dy, dz) => [x + dx * c + dz * s, y + dy, z - dx * s + dz * c];
    const x0 = -w / 2, x1 = w / 2, z0 = -d / 2, z1 = d / 2;
    this.quad(P(x0, 0, z1), P(x1, 0, z1), P(x1, h, z1), P(x0, h, z1), col);
    this.quad(P(x1, 0, z0), P(x0, 0, z0), P(x0, h, z0), P(x1, h, z0), col);
    this.quad(P(x1, 0, z1), P(x1, 0, z0), P(x1, h, z0), P(x1, h, z1), col);
    this.quad(P(x0, 0, z0), P(x0, 0, z1), P(x0, h, z1), P(x0, h, z0), col);
    this.quad(P(x0, h, z1), P(x1, h, z1), P(x1, h, z0), P(x0, h, z0), col);
  }
  cone(x, y, z, r, h, col, seg = 7) {
    for (let i = 0; i < seg; i++) {
      const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2;
      this.tri([x + Math.cos(a0) * r, y, z + Math.sin(a0) * r],
        [x + Math.cos(a1) * r, y, z + Math.sin(a1) * r], [x, y + h, z], col);
    }
  }
  disc(x, y, z, r, col, seg = 24) {
    for (let i = 0; i < seg; i++) {
      const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2;
      this.tri([x, y, z], [x + Math.cos(a1) * r, y, z + Math.sin(a1) * r],
        [x + Math.cos(a0) * r, y, z + Math.sin(a0) * r], col);
    }
  }
}
const rgb = (r, g, b) => [r / 255, g / 255, b / 255];

function buildStatic() {
  const g = new Geo();
  // Terrain grid.
  const X0 = -1050, X1 = 1050, Z0 = -350, Z1 = 9050, DX = 42, DZ = 62;
  const nx = Math.round((X1 - X0) / DX), nz = Math.round((Z1 - Z0) / DZ);
  const H = [];
  for (let j = 0; j <= nz; j++) { H.push([]); for (let i = 0; i <= nx; i++) H[j].push(terrainH(X0 + i * DX, Z0 + j * DZ)); }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = X0 + i * DX, z = Z0 + j * DZ;
    const h00 = H[j][i], h10 = H[j][i + 1], h01 = H[j + 1][i], h11 = H[j + 1][i + 1];
    const slope = Math.max(Math.abs(h10 - h00) / DX, Math.abs(h01 - h00) / DZ);
    const col = terrainColor(x + DX / 2, z + DZ / 2, (h00 + h11) / 2, slope);
    g.quad([x, h00, z], [x + DX, h10, z], [x + DX, h11, z + DZ], [x, h01, z + DZ], col);
  }
  // Water: haor channels, alpine lake and the sea share one plane at y=2.2,
  // coloured in broad bands so it reads as water, not a mirror.
  for (let j = 0; j < 60; j++) for (let i = 0; i < 24; i++) {
    const x = -1050 + i * 87.5, z = -350 + j * 157;
    const t = hash(i, j * 3);
    const col = t > 0.72 ? rgb(130, 220, 226) : rgb(52, 172, 198);
    g.quad([x, 2.2, z], [x + 87.5, 2.2, z], [x + 87.5, 2.2, z + 157], [x, 2.2, z + 157], col);
  }
  // Trees where the ground suits them.
  for (let i = 0; i < 2600; i++) {
    const x = (hash(i, 11) - 0.5) * 1900, z = hash(i, 23) * 8900 - 200;
    const h = terrainH(x, z);
    if (h < 6 || h > 300) continue;
    if (Math.abs(x) < 60 && z > 8250) continue; // keep the strip clear
    const pine = z > 4400 && z < 6600;
    const s = 0.8 + hash(i, 37) * 0.9;
    g.box(x, h, z, 1.2 * s, 5 * s, 1.2 * s, rgb(96, 66, 40));
    g.cone(x, h + 4 * s, z, (pine ? 4.2 : 5.6) * s, (pine ? 15 : 11) * s,
      pine ? rgb(38, 110, 72) : rgb(62, 152, 76));
  }
  // Villages: white walls, red/tin roofs, near the course.
  const villages = [[-210, 900], [240, 1750], [-260, 3100], [280, 3950], [-300, 5900], [260, 7300], [-240, 8050]];
  for (const [vx, vz] of villages) for (let i = 0; i < 16; i++) {
    const x = vx + (hash(i, vx) - 0.5) * 190, z = vz + (hash(i, vz) - 0.5) * 190;
    const h = Math.max(terrainH(x, z), 3), w = 13 + hash(i, 5) * 10, d = 11 + hash(i, 6) * 8, hh = 7 + hash(i, 7) * 5;
    g.box(x, h, z, w, hh, d, rgb(246, 242, 232), hash(i, 8) * 0.8);
    g.cone(x, h + hh, z, Math.max(w, d) * 0.72, 5.5, i % 3 ? rgb(178, 64, 48) : rgb(120, 132, 140), 4);
  }
  // Boats on the haor.
  for (let i = 0; i < 14; i++) {
    const x = (hash(i, 41) - 0.5) * 700, z = 200 + hash(i, 43) * 1800;
    if (terrainH(x, z) > 5) continue;
    g.box(x, 2.4, z, 5, 2.2, 17, rgb(140, 84, 44), hash(i, 47) * 3);
    g.box(x, 4.4, z, 4, 3, 6, rgb(250, 246, 236), hash(i, 47) * 3);
  }
  // Seed fields: pale discs with a bright rim target.
  for (const f of FIELDS) {
    const y = Math.max(terrainH(f.x, f.z), 3) + 1.2;
    g.disc(f.x, y, f.z, f.r * 0.82, rgb(196, 224, 140));
    g.disc(f.x, y + 0.4, f.z, f.r * 0.45, rgb(250, 204, 84));
    g.disc(f.x, y + 0.8, f.z, f.r * 0.16, rgb(220, 84, 52));
  }
  // Runway: dark strip, white threshold + centreline, edge lights.
  const ry = 10.6;
  g.quad([STRIP.x - STRIP.halfW, ry, STRIP.z0], [STRIP.x + STRIP.halfW, ry, STRIP.z0],
    [STRIP.x + STRIP.halfW, ry, STRIP.z1], [STRIP.x - STRIP.halfW, ry, STRIP.z1], rgb(52, 58, 64));
  for (let z = STRIP.z0 + 30; z < STRIP.z1 - 20; z += 55)
    g.quad([STRIP.x - 1.6, ry + 0.3, z], [STRIP.x + 1.6, ry + 0.3, z],
      [STRIP.x + 1.6, ry + 0.3, z + 26], [STRIP.x - 1.6, ry + 0.3, z + 26], rgb(250, 250, 246));
  for (let i = 0; i < 6; i++) {
    const x = STRIP.x - 20 + i * 8;
    g.quad([x, ry + 0.3, STRIP.z0 + 8], [x + 4, ry + 0.3, STRIP.z0 + 8],
      [x + 4, ry + 0.3, STRIP.z0 + 44], [x, ry + 0.3, STRIP.z0 + 44], rgb(250, 250, 246));
  }
  for (let z = STRIP.z0; z <= STRIP.z1; z += 50) for (const sx of [-1, 1])
    g.box(STRIP.x + sx * (STRIP.halfW + 3), ry, z, 1.6, 2.2, 1.6, rgb(255, 196, 64));
  // Lighthouse on the coast.
  const lx = -330, lz = 7950, lh = Math.max(terrainH(lx, lz), 4);
  for (let i = 0; i < 5; i++)
    g.cone(lx, lh + i * 13, lz, 11 - i * 1.1, 13.5, i % 2 ? rgb(250, 248, 242) : rgb(206, 62, 48), 10);
  g.box(lx, lh + 65, lz, 9, 7, 9, rgb(255, 220, 110));
  // Alpine backdrop peaks with snow caps, framing the lake corridor.
  for (let row = 0; row < 7; row++) for (const side of [-1, 1]) {
    const x = side * (470 + (row % 3) * 130), z = 4650 + row * 330;
    const r = 230 + (row % 2) * 60, h = 470 + (row % 3) * 90;
    g.cone(x, 0, z, r, h, rgb(96, 118, 132), 8);
    g.cone(x, h * 0.6, z, r * 0.44, h * 0.4, rgb(250, 252, 253), 8);
    g.cone(x - side * 190, 0, z + 170, r * 0.62, h * 0.58, rgb(70, 116, 92), 8);
  }
  // Distant ridges for haor/tea/coast horizons.
  for (let i = 0; i < 30; i++) {
    const side = i % 2 ? 1 : -1;
    const z = hash(i, 103) * 8800;
    if (z > 4400 && z < 6700) continue;
    const x = side * (820 + hash(i, 107) * 220), r = 260 + hash(i, 109) * 180;
    g.cone(x, 0, z, r, 150 + hash(i, 113) * 130, rgb(92, 146, 110), 8);
  }
  // Clouds: flattened white ellipsoids (two cones base to base).
  for (let i = 0; i < 46; i++) {
    const x = (hash(i, 61) - 0.5) * 2400, z = hash(i, 67) * 9200 - 300;
    const y = 430 + hash(i, 71) * 200, r = 45 + hash(i, 73) * 65;
    g.cone(x, y, z, r, r * 0.34, [1.45,1.45,1.42], 9);
    g.cone(x + r * 0.5, y + 6, z + 10, r * 0.62, r * 0.3, [1.38,1.4,1.42], 9);
  }
  return g;
}

function torusGeo(r, tube, colA, colB) {
  const g = new Geo(), seg = 28, tseg = 9;
  const P = (a, b) => {
    const cx = Math.cos(a) * r, cy = Math.sin(a) * r;
    return [cx + Math.cos(a) * Math.cos(b) * tube, cy + Math.sin(a) * Math.cos(b) * tube, Math.sin(b) * tube];
  };
  for (let i = 0; i < seg; i++) for (let j = 0; j < tseg; j++) {
    const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2;
    const b0 = j / tseg * Math.PI * 2, b1 = (j + 1) / tseg * Math.PI * 2;
    g.quad(P(a0, b0), P(a1, b0), P(a1, b1), P(a0, b1), i % 2 ? colA : colB);
  }
  return g;
}

// Crop-duster: tapered fuselage, high wing, hopper, spray boom, tail.
// Forward is +Z, wingspan ~17 units — small in frame, readable silhouette.
function planeGeo() {
  const g = new Geo();
  const white = rgb(250, 250, 246), teal = rgb(14, 116, 144), orange = rgb(244, 124, 32), dark = rgb(30, 44, 56);
  // Fuselage: three tapered sections (nose z=7 to tail z=-8).
  const sec = [[7, 1.1, 0.2], [3.5, 1.9, 0.5], [-1, 2.0, 0.7], [-5, 1.2, 1.0], [-8.5, 0.45, 1.5]];
  for (let s = 0; s < sec.length - 1; s++) {
    const [z0, r0, y0] = sec[s], [z1, r1, y1] = sec[s + 1];
    for (let i = 0; i < 8; i++) {
      const a0 = i / 8 * Math.PI * 2, a1 = (i + 1) / 8 * Math.PI * 2;
      g.quad([Math.cos(a0) * r0, y0 + Math.sin(a0) * r0, z0], [Math.cos(a1) * r0, y0 + Math.sin(a1) * r0, z0],
        [Math.cos(a1) * r1, y1 + Math.sin(a1) * r1, z1], [Math.cos(a0) * r1, y1 + Math.sin(a0) * r1, z1],
        s === 0 ? orange : s === 3 ? teal : white);
    }
  }
  // Canopy + hopper.
  g.box(0, 1.9, 0.6, 2.2, 1.7, 3.4, rgb(24, 70, 96));
  g.box(0, 1.5, 4.2, 2.6, 1.5, 2.6, teal);
  // High wing with orange tips, slight dihedral via two panels.
  for (const sx of [-1, 1]) {
    g.quad([sx * 0.8, 2.5, 2.6], [sx * 8.6, 3.3, 2.2], [sx * 8.6, 3.3, -0.4], [sx * 0.8, 2.5, -0.6], white);
    g.quad([sx * 6.4, 3.06, 2.32], [sx * 8.6, 3.3, 2.2], [sx * 8.6, 3.3, -0.4], [sx * 6.4, 3.06, -0.48], orange);
    g.quad([sx * 0.8, 2.3, 2.6], [sx * 8.6, 3.1, 2.2], [sx * 8.6, 3.1, -0.4], [sx * 0.8, 2.3, -0.6], orange);
    // Wing strut + fixed gear leg and wheel.
    g.box(sx * 2.6, 0.2, 1.2, 0.35, 2.6, 0.35, dark);
    g.box(sx * 1.9, -2.6, 2.2, 0.4, 2.8, 0.4, dark);
    g.cone(sx * 1.9, -3.4, 2.2, 1.05, 0.7, dark, 9);
  }
  // Tailplane + fin.
  g.quad([-3.4, 1.9, -7.6], [3.4, 1.9, -7.6], [3.4, 1.9, -9.2], [-3.4, 1.9, -9.2], teal);
  g.quad([0, 1.7, -6.4], [0, 4.6, -8.8], [0, 1.9, -9.4], [0, 1.7, -9.4], orange);
  g.quad([0, 1.7, -9.4], [0, 4.6, -8.8], [0, 1.7, -6.4], [0, 1.7, -9.4], orange);
  // Spray boom behind the wing.
  g.box(0, 0.4, -2.2, 13.5, 0.32, 0.32, dark);
  for (let i = -5; i <= 5; i++) g.box(i * 1.25, -0.15, -2.2, 0.22, 0.8, 0.22, dark);
  return g;
}
function propGeo() {
  const g = new Geo();
  g.disc(0, 0, 0, 3.4, rgb(40, 48, 56), 24);
  return g;
}

export function createRenderer(canvas) {
  const gl = canvas.getContext('webgl', { antialias: true });
  function prog(vs, fs) {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh);
      gl.attachShader(p, sh);
    }
    gl.linkProgram(p); return p;
  }
  const main = prog(VS, FS), sky = prog(SKY_VS, SKY_FS);
  const loc = {
    p: gl.getAttribLocation(main, 'p'), n: gl.getAttribLocation(main, 'n'),
    c: gl.getAttribLocation(main, 'c'), mvp: gl.getUniformLocation(main, 'mvp'),
    model: gl.getUniformLocation(main, 'model'), fog: gl.getUniformLocation(main, 'fog'),
    fogNear: gl.getUniformLocation(main, 'fogNear'), fogFar: gl.getUniformLocation(main, 'fogFar'),
    alpha: gl.getUniformLocation(main, 'alpha'),
  };
  function buffer(geo) {
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(geo.v), gl.STATIC_DRAW);
    return { b, count: geo.v.length / 9 };
  }
  const staticBuf = buffer(buildStatic());
  const gateBuf = buffer(torusGeo(GATE_R, 2.1, rgb(250, 176, 32), rgb(255, 244, 214)));
  const gateDoneBuf = buffer(torusGeo(GATE_R, 1.6, rgb(120, 200, 140), rgb(220, 245, 225)));
  const planeBuf = buffer(planeGeo());
  const propBuf = buffer(propGeo());
  const shadowGeo = new Geo(); shadowGeo.disc(0, 0, 0, 1, [0.02,0.05,0.04], 20);
  const shadowBuf = buffer(shadowGeo);
  const podGeo = new Geo(); podGeo.box(0, -1, 0, 2.4, 2.6, 2.4, rgb(250, 204, 84));
  podGeo.cone(0, 1.6, 0, 1.7, 2.2, rgb(220, 84, 52), 8);
  const podBuf = buffer(podGeo);
  const skyBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, skyBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

  function drawBuf(buf, vp, model, alpha = 1) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buf.b);
    gl.enableVertexAttribArray(loc.p); gl.enableVertexAttribArray(loc.n); gl.enableVertexAttribArray(loc.c);
    gl.vertexAttribPointer(loc.p, 3, gl.FLOAT, false, 36, 0);
    gl.vertexAttribPointer(loc.n, 3, gl.FLOAT, false, 36, 12);
    gl.vertexAttribPointer(loc.c, 3, gl.FLOAT, false, 36, 24);
    gl.uniformMatrix4fv(loc.mvp, false, mul(vp, model));
    gl.uniformMatrix4fv(loc.model, false, model);
    gl.uniform1f(loc.alpha, alpha);
    gl.drawArrays(gl.TRIANGLES, 0, buf.count);
  }

  function draw(state) {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
    gl.useProgram(sky);
    gl.bindBuffer(gl.ARRAY_BUFFER, skyBuf);
    const sp = gl.getAttribLocation(sky, 'p');
    gl.enableVertexAttribArray(sp); gl.vertexAttribPointer(sp, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.disableVertexAttribArray(sp);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
    gl.useProgram(main);
    gl.uniform3f(loc.fog, 0.78, 0.87, 0.93);
    gl.uniform1f(loc.fogNear, 900); gl.uniform1f(loc.fogFar, 3400);

    const p = state.pos;
    const fx = Math.sin(state.heading), fz = Math.cos(state.heading);
    const cam = [p.x - fx * 42, p.y + 16, p.z - fz * 42];
    const look = [p.x + fx * 90, p.y + 2, p.z + fz * 90];
    const vp = mul(perspective(1.08, w / h, 0.5, 5200), lookAt(cam, look, [0, 1, 0]));

    drawBuf(staticBuf, vp, IDENT);
    // Gates: done = green, next = amber/white, later = pale.
    GATES.forEach((gt, i) => {
      if (Math.abs(gt.z - p.z) > 2600) return;
      const m = modelMat(gt.x, gt.y, gt.z, 0, 0, 0, i === state.gate ? 1.06 : 1);
      drawBuf(i < state.gate ? gateDoneBuf : gateBuf, vp, m, i > state.gate ? 0.55 : 1);
    });
    // Altitude-true shadow: small + faint high, larger + darker low.
    const groundY = Math.max(terrainH(p.x, p.z), 2.4);
    const agl = clamp(p.y - groundY, 0, 420);
    const shScale = 5.5 + agl * 0.035, shAlpha = clamp(0.3 - agl * 0.0008, 0.04, 0.3);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    drawBuf(shadowBuf, vp, modelMat(p.x + agl * 0.35, groundY + 0.7, p.z - agl * 0.18, 0, 0, 0, shScale), shAlpha);
    gl.depthMask(true);
    // Seed pods in flight.
    for (const pod of state.pods) drawBuf(podBuf, vp, modelMat(pod.x, pod.y, pod.z, pod.spin, 0, 0));
    // Plane + translucent prop disc.
    const pm = modelMat(p.x, p.y, p.z, state.heading, -state.pitch, state.bank);
    drawBuf(planeBuf, vp, pm);
    const propM = mul(pm, modelMat(0, 0.25, 7.6, 0, 0, state.propAngle));
    drawBuf(propBuf, vp, propM, 0.34);
    gl.disable(gl.BLEND);
  }
  return { draw };
}
export { smooth };
