// Los personajes: modelados por código, con un cuerpo continuo y esqueleto.
// Cada parte (piel, remera, short, barba...) es un volumen hecho de formas que se funden entre sí;
// de ahí se saca una malla suave que se dobla con los huesos, sin uniones a la vista.
// El cuerpo es el mismo para todos; la cabeza sale de los rasgos de cada uno (look, en src/roster.js).
// Las animaciones están en players.js.
// Medidas en metros. El personaje mira hacia +z: su derecha es -x.
import * as THREE from 'three';

// ---------- Formas (distancia a la superficie: negativa adentro) ----------
const { hypot, max, min, abs, sin, cos, sqrt } = Math;
const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };

const ell = (x, y, z, cx, cy, cz, rx, ry, rz) => {
  const px = x - cx, py = y - cy, pz = z - cz;
  const k0 = hypot(px / rx, py / ry, pz / rz), k1 = hypot(px / (rx * rx), py / (ry * ry), pz / (rz * rz));
  return k1 < 1e-9 ? -min(rx, ry, rz) : k0 * (k0 - 1) / k1;
};
// Cápsula que se afina de r1 a r2
const cone = (x, y, z, ax, ay, az, bx, by, bz, r1, r2) => {
  const dx = bx - ax, dy = by - ay, dz = bz - az, px = x - ax, py = y - ay, pz = z - az;
  const t = clamp01((px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz));
  return hypot(px - dx * t, py - dy * t, pz - dz * t) - (r1 + (r2 - r1) * t);
};
const ring = (x, y, z, cx, cy, cz, R, r) => hypot(hypot(x - cx, z - cz) - R, y - cy) - r;   // acostado
const box = (x, y, z, cx, cy, cz, hx, hy, hz, r) => {
  const qx = abs(x - cx) - hx + r, qy = abs(y - cy) - hy + r, qz = abs(z - cz) - hz + r;
  return hypot(max(qx, 0), max(qy, 0), max(qz, 0)) + min(max(qx, qy, qz), 0) - r;
};
const join = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k / 4; };   // une fundiendo
const cut = (a, b, k) => -join(-a, b, k);                                                               // saca b de a
const both = (a, b, k) => -join(-a, -b, k);                                                             // sólo lo que comparten

// ---------- Esqueleto ----------
export const HIPS_Y = 0.95, HIP = [0.098, -0.05], THIGH = 0.43, SHIN = 0.4;
const SPINE = 0.04;
export const UPPER = 0.285, FORE = 0.255;
const SHOULDER = [0.2, 1.445], NECK = 1.545;
const ARM_ANGLE = 0.75;   // al modelar, los brazos van abiertos para que la manga no se pegue al torso
export const MODEL_HEIGHT = 1.875;   // del piso a la coronilla, sin escalar
const HEAD = [0, 1.695, 0.012], HS = 1.25;   // centro y escala de la cabeza

// De la pose de modelado al brazo colgando derecho (s: -1 derecho, 1 izquierdo)
const toArm = (x, y, z, s) => {
  const px = x * s - SHOULDER[0], py = y - SHOULDER[1], c = cos(ARM_ANGLE), n = sin(ARM_ANGLE);
  return [px * c + py * n, py * c - px * n, z];
};
const fromArm = (x, y, z, s) => {
  const c = cos(ARM_ANGLE), n = sin(ARM_ANGLE);
  return [(x * c - y * n + SHOULDER[0]) * s, x * n + y * c + SHOULDER[1], z];
};

// ---------- Cuerpo ----------
const skull = (x, y, z) => {
  const ax = abs(x);
  let d = ell(x, y, z, 0, 0.03, -0.012, 0.086, 0.094, 0.102);
  d = join(d, ell(x, y, z, 0, -0.03, 0.024, 0.07, 0.092, 0.078), 0.04);
  d = join(d, ell(ax, y, z, 0.03, -0.075, 0.034, 0.038, 0.034, 0.05), 0.04);      // mandíbula
  d = join(d, ell(x, y, z, 0, -0.102, 0.074, 0.028, 0.02, 0.022), 0.035);         // mentón
  d = join(d, ell(ax, y, z, 0.046, -0.022, 0.062, 0.024, 0.022, 0.024), 0.03);    // pómulos
  return d;
};
const EYE = [0.034, 0.0125, 0.08];
function headShape(x, y, z) {
  const ax = abs(x);
  let d = skull(x, y, z);
  d = join(d, cone(ax, y, z, 0.012, 0.036, 0.092, 0.05, 0.036, 0.076, 0.011, 0.01), 0.022);   // cejas
  d = cut(d, ell(ax, y, z, 0.034, 0.014, 0.108, 0.021, 0.014, 0.022), 0.014);                 // órbitas
  d = join(d, cone(x, y, z, 0, 0.022, 0.098, 0, -0.022, 0.119, 0.0085, 0.0135), 0.014);       // nariz
  d = join(d, ell(ax, y, z, 0.0125, -0.027, 0.107, 0.0095, 0.008, 0.011), 0.008);
  d = join(d, cone(ax, y, z, 0, -0.05, 0.103, 0.022, -0.052, 0.094, 0.0055, 0.003), 0.008);   // labios
  d = join(d, cone(ax, y, z, 0, -0.064, 0.1, 0.019, -0.062, 0.093, 0.0065, 0.003), 0.008);
  d = cut(d, cone(ax, y, z, 0, -0.057, 0.112, 0.027, -0.053, 0.098, 0.0028, 0.0018), 0.004);
  // Párpado de arriba: media bolita que asoma sobre el ojo
  d = join(d, both(ell(ax, y, z, ...EYE, 0.0235, 0.0235, 0.0235), 0.019 + 0.12 * (ax - EYE[0]) - y, 0.003), 0.004);
  const ear = cut(ell(ax, y, z, 0.09, 0.0, -0.012, 0.013, 0.031, 0.02), ell(ax, y, z, 0.103, 0.002, -0.006, 0.009, 0.019, 0.011), 0.006);
  return join(d, ear, 0.01);
}
const inHead = f => (x, y, z) => f((x - HEAD[0]) / HS, (y - HEAD[1]) / HS, (z - HEAD[2]) / HS) * HS;
const neck = (x, y, z) => cone(x, y, z, 0, 1.43, -0.02, 0, 1.62, 0.0, 0.066, 0.06);

const armShape = (x, y, z) => {
  let d = cone(x, y, z, 0, 0, 0, 0, -UPPER, 0, 0.052, 0.04);
  d = join(d, ell(x, y, z, 0, -0.15, 0.014, 0.04, 0.085, 0.042), 0.03);                 // bíceps
  d = join(d, cone(x, y, z, 0, -UPPER, 0, 0, -UPPER - FORE, 0, 0.04, 0.027), 0.03);
  d = join(d, ell(x, y, z, -0.003, -UPPER - 0.075, 0.004, 0.047, 0.085, 0.043), 0.03);  // antebrazo
  const w = -UPPER - FORE;
  // Mano cerrada sobre el mango: palma, cuatro dedos y pulgar
  d = join(d, ell(x, y, z, 0.012, w - 0.05, -0.004, 0.026, 0.05, 0.034), 0.025);
  let f = 1;
  for (let i = 0; i < 4; i++) f = min(f, ring(x, y, z, -0.004, w - 0.03 - i * 0.0215, 0.006, 0.027 - i * 0.0008, 0.0115));
  d = join(d, f, 0.008);
  d = join(d, cone(x, y, z, -0.004, w - 0.03, 0.006, -0.004, w - 0.094, 0.006, 0.02, 0.02), 0.012);
  return join(d, cone(x, y, z, 0.016, w - 0.012, 0.026, -0.02, w - 0.036, 0.038, 0.013, 0.011), 0.01);
};
const legShape = (x, y, z) => {   // x: hacia afuera, medido desde la cadera; y: hacia abajo
  let d = cone(x, y, z, 0, 0, 0, 0, -THIGH, 0, 0.084, 0.052);
  d = join(d, ell(x, y, z, 0.006, -0.2, 0.016, 0.07, 0.17, 0.066), 0.04);               // cuádriceps
  d = join(d, ell(x, y, z, 0, -THIGH + 0.004, 0.018, 0.043, 0.046, 0.04), 0.025);       // rodilla
  d = join(d, cone(x, y, z, 0, -THIGH, 0, 0, -THIGH - SHIN, -0.006, 0.05, 0.033), 0.03);
  return join(d, ell(x, y, z, 0.004, -THIGH - 0.12, -0.022, 0.05, 0.105, 0.05), 0.03);  // gemelo
};
const HIP_Y = HIPS_Y + HIP[1];
const inLeg = f => (x, y, z) => f(abs(x) - HIP[0], y - HIP_Y, z);

// ---------- Ropa ----------
const torso = (x, y, z) => {
  const ax = abs(x);
  let d = ell(x, y, z, 0, 1.3, -0.004, 0.172, 0.2, 0.112);
  d = join(d, ell(x, y, z, 0, 1.0, 0.0, 0.158, 0.42, 0.116), 0.08);
  d = join(d, ell(ax, y, z, 0.07, 1.335, 0.05, 0.085, 0.075, 0.05), 0.09);                   // pecho
  d = join(d, ell(ax, y, z, 0.085, 1.36, -0.07, 0.08, 0.1, 0.045), 0.05);                      // omóplatos
  return join(d, cone(ax, y, z, 0.04, 1.5, -0.016, 0.185, 1.445, -0.004, 0.044, 0.052), 0.06);  // hombros
};
const folds = (x, y, z) => 0.0045 * sin(y * 38 + x * 24 + 2 * sin(z * 17 + x * 9)) * smooth(1.3, 1.0, y);
function hipsShape(x, y, z) {
  const d = ell(x, y, z, 0, 0.93, -0.006, 0.168, 0.13, 0.126);
  return join(d, ell(abs(x), y, z, 0.075, 0.9, -0.06, 0.085, 0.1, 0.075), 0.04);
}
function shirtShape(x, y, z) {
  const s = x < 0 ? -1 : 1, [ax, ay, az] = toArm(x, y, z, s);
  let sleeve = cone(ax, ay, az, 0, 0, 0, 0.008, -0.22, 0, 0.058, 0.07);
  sleeve = both(sleeve, -(ay + 0.19), 0.022);
  let d = join(torso(x, y, z) - 0.008 + folds(x, y, z) - 0.02 * smooth(1.05, 0.86, y), sleeve, 0.045);
  d = join(d, hipsShape(x, y, z) - 0.02, 0.03);   // cae por encima del short
  d = both(d, 0.85 - y, 0.018);
  return cut(d, cone(x, y, z, 0, 1.545, -0.02, 0, 1.7, 0.0, 0.074, 0.09), 0.012);
}
const collarShape = (x, y, z) => {
  const yy = y - 1.5 + (z + 0.018) * 0.42;
  return hypot(hypot(x, z + 0.018) - 0.074, yy * 0.7) - 0.0105;
};
function shortsShape(x, y, z) {
  const ax = abs(x);
  let d = hipsShape(x, y, z);
  const leg = cone(ax, y, z, HIP[0], 0.88, 0, 0.114, 0.55, 0.004, 0.09, 0.1) + 0.003 * sin(y * 32 + z * 40 + ax * 25);
  d = join(d, leg, 0.035);
  return both(both(d, 0.585 - y, 0.008), y - 0.93, 0.02);
}
const sockShape = inLeg((x, y, z) => both(both(legShape(x, y, z) - 0.006, y + 0.655, 0.008), -(y + 0.85), 0.01));

// Zapatilla: x hacia afuera y z hacia adelante, medidos desde el tobillo; y desde el piso
const FOOT = [HIP[0], 0.0];
const inFoot = f => (x, y, z) => f(abs(x) - FOOT[0], y, z - FOOT[1]);
const footPlan = (x, z, grow) => {   // silueta de la suela vista desde arriba
  const heel = hypot(x, z + 0.045) - 0.04, toe = ell(x, 0, z, 0.008, 0, 0.13, 0.05, 1, 0.075);
  return join(join(heel, toe, 0.05), cone(x, 0, z, 0, 0, -0.04, 0.004, 0, 0.12, 0.038, 0.044), 0.03) - grow;
};
const shoeShape = inFoot((x, y, z) => {
  let d = ell(x, y, z, 0.006, 0.045, 0.125, 0.05, 0.042, 0.08);
  d = join(d, cone(x, y, z, 0, 0.055, -0.04, 0.003, 0.052, 0.09, 0.044, 0.044), 0.04);
  d = join(d, cone(x, y, z, 0, 0.06, -0.018, 0, 0.115, -0.014, 0.046, 0.046), 0.035);
  d = cut(d, cone(x, y, z, 0, 0.125, -0.012, 0, 0.2, -0.02, 0.036, 0.05), 0.008);
  return both(d, 0.024 - y, 0.006);
});
const soleShape = inFoot((x, y, z) => both(footPlan(x, z, 0.006), abs(y - 0.017 - 0.012 * smooth(0.1, 0.22, z)) - 0.016, 0.01));
const stripeShape = inFoot((x, y, z) => {
  const t = z * 0.8 + (y - 0.05) * 0.9;
  return both(shoeShape(abs(x) + FOOT[0], y, z) - 0.0035, min(abs(t - 0.015), abs(t - 0.05)) - 0.0085, 0.003);
});

// ---------- Rasgos de la cabeza ----------
// thick: cuánto sobresale la barba (tupida o corta)
const beardShape = thick => (x, y, z) => {
  const ax = abs(x), full = thick > 0.008;
  const top = -0.034 + 0.075 * smooth(0.045, 0.085, ax) * smooth(0.07, 0.0, z);   // sube hacia la oreja
  const grain = thick * 0.15 * sin(x * 210 + 2 * sin(y * 90)) * sin(y * 150 + z * 130);
  let d = skull(x, y, z) - thick - (full ? 0.007 * smooth(-0.05, -0.11, y) : 0) + grain;
  d = both(d, y - top, 0.012);
  d = both(d, -(z + 0.022), 0.02);
  d = join(d, cone(ax, y, z, 0.004, -0.04, full ? 0.111 : 0.107, 0.034, -0.05, full ? 0.093 : 0.088, thick * 0.75, thick * 0.6) + grain, 0.008);   // bigote
  return cut(d, ell(x, y - 7 * x * x, z, 0, -0.0595, 0.112, 0.029, 0.0085, 0.03), 0.006);
};
// El pelo sigue el cráneo: baja en la nuca y las patillas, y sube en la frente (más, si tiene entradas)
const hairShape = (thick, entradas) => (x, y, z) => {
  const ax = abs(x), front = smooth(0.0, 0.05, z);
  const line = -0.045 + 0.025 * smooth(-0.07, 0.0, z) + (0.09 + (entradas ? 0.024 * smooth(0.012, 0.04, ax) : 0)) * front;
  const grain = thick * 0.16 * sin(x * 150 + 2 * sin(z * 60)) * sin(z * 120 + y * 60);
  return both(skull(x, y, z) - thick - thick * 0.6 * smooth(0.05, 0.12, y) + grain, line - y, 0.01);
};
const browShape = (x, y, z) => cone(abs(x), y, z, 0.015, 0.042, 0.103, 0.054, 0.043, 0.084, 0.0078, 0.0055);
// Sonrisa: labios finos que suben en las puntas
const mouthShape = (x, y, z) => cone(abs(x), y - 9 * x * x, z, 0, -0.0605, 0.1045, 0.03, -0.0605, 0.0945, 0.0052, 0.004);
const crown = (x, y, z) => ell(x, y, z, 0, 0.03, -0.008, 0.099, 0.108, 0.115);
const capEdge = (y, z) => 0.034 + 0.1 * z - y;
const capShape = (x, y, z) => {
  const seam = 0.0012 * smooth(0.0035, 0.0, abs(x));
  return min(both(crown(x, y, z) - 0.003 + seam, capEdge(y, z), 0.006), ell(x, y, z, 0, 0.14, -0.01, 0.011, 0.006, 0.011));
};
const brimShape = (x, y, z) => {
  const yy = 0.05 - 2.3 * x * x - 0.2 * (z - 0.09);
  const plan = max(ell(x, 0, z, 0, 0, 0.075, 0.09, 1, 0.105), 0.04 - z);
  return both(plan, abs(y - yy) - 0.005, 0.004);
};
const patchShape = (x, y, z) => both(crown(x, y, z) - 0.007, max(abs(x) - 0.03, abs(y - 0.092) - 0.021, 0.03 - z), 0.004);
// thin: anteojos de receta, sólo el marco
const glassesShape = thin => (x, y, z) => {
  const ax = abs(x), front = 0.117 - 5.4 * x * x;
  const outline = box(ax, y, 0, 0.037, 0.014 - 0.05 * (ax - 0.037), 0, 0.034, 0.0205, 1, 0.012);
  const lens = max(thin ? abs(outline + 0.003) - 0.003 : outline, abs(z - front) - 0.004);
  const bridge = max(abs(y - 0.024) - 0.005, abs(z - front) - 0.004, ax - 0.02);
  const temple = cone(ax, y, z, 0.07, 0.022, 0.088, 0.098, 0.016, -0.015, 0.0048, 0.004);
  return min(lens, bridge, temple);
};

// ---------- De volumen a malla (surface nets) ----------
function toMesh(f, [x0, y0, z0], [x1, y1, z1], h) {
  const nx = Math.ceil((x1 - x0) / h) + 1, ny = Math.ceil((y1 - y0) / h) + 1, nz = Math.ceil((z1 - z0) / h) + 1;
  const v = new Float32Array(nx * ny * nz), at = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) v[at(i, j, k)] = f(x0 + i * h, y0 + j * h, z0 + k * h);
  const id = new Int32Array(nx * ny * nz).fill(-1), pos = [], idx = [];
  const EDGES = [];
  for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) if (!(a & b)) EDGES.push([a, a | b]);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const c = [];
    let neg = 0;
    for (let n = 0; n < 8; n++) { const q = v[at(i + (n & 1), j + (n >> 1 & 1), k + (n >> 2))]; c.push(q); if (q < 0) neg++; }
    if (neg === 0 || neg === 8) continue;
    let sx = 0, sy = 0, sz = 0, m = 0;
    for (const [a, b] of EDGES) {
      if ((c[a] < 0) === (c[b] < 0)) continue;
      const t = c[a] / (c[a] - c[b]);
      sx += (a & 1) + t * ((b & 1) - (a & 1)); sy += (a >> 1 & 1) + t * ((b >> 1 & 1) - (a >> 1 & 1)); sz += (a >> 2) + t * ((b >> 2) - (a >> 2)); m++;
    }
    id[at(i, j, k)] = pos.length / 3;
    pos.push(x0 + (i + sx / m) * h, y0 + (j + sy / m) * h, z0 + (k + sz / m) * h);
  }
  const quad = (a, b, c, d, flip) => { if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = v[at(i, j, k)] < 0;
    if (s !== v[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !s);
    if (s !== v[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !s);
    if (s !== v[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !s);
  }
  // Las normales salen del volumen, así la superficie se ve suave con pocos triángulos
  const nor = [], e = h * 0.5;
  for (let i = 0; i < pos.length; i += 3) {
    const [x, y, z] = [pos[i], pos[i + 1], pos[i + 2]];
    const gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e);
    const l = hypot(gx, gy, gz) || 1, d = max(-h / 2, min(h / 2, f(x, y, z)));
    nor.push(gx / l, gy / l, gz / l);
    pos[i] -= gx / l * d; pos[i + 1] -= gy / l * d; pos[i + 2] -= gz / l * d;
  }
  return { pos, nor, idx };
}

// ---------- Huesos ----------
function skeleton() {
  const bone = (parent, x, y, z) => { const b = new THREE.Bone(); b.position.set(x, y, z); parent?.add(b); return b; };
  const hips = bone(null, 0, HIPS_Y, 0), spine = bone(hips, 0, SPINE, 0), sy = HIPS_Y + SPINE;
  const head = bone(spine, 0, NECK - sy, 0);
  const arm = s => {
    const sh = bone(spine, SHOULDER[0] * s, SHOULDER[1] - sy, 0);
    sh.rotation.z = ARM_ANGLE * s;   // pose de modelado; en 0 el brazo cuelga
    const el = bone(sh, 0, -UPPER, 0);
    return { sh, el, hand: bone(el, 0, -FORE, 0) };
  };
  const leg = s => {
    const hip = bone(hips, HIP[0] * s, HIP[1], 0), knee = bone(hip, 0, -THIGH, 0);
    return { hip, knee, foot: bone(knee, 0, -SHIN, 0) };
  };
  const r = arm(-1), l = arm(1), rl = leg(-1), ll = leg(1);
  const bones = [hips, spine, head, r.sh, r.el, r.hand, l.sh, l.el, l.hand, rl.hip, rl.knee, rl.foot, ll.hip, ll.knee, ll.foot];
  return { hips, head, bones, r, l, rl, ll };
}
// Zona de influencia de cada hueso: [ax, ay, az, bx, by, bz, radio], en el mismo orden que `bones`
const ZONES = (() => {
  const z = [[0, 0.86, 0, 0, 0.98, 0, 0.14], [0, 1.08, 0, 0, 1.4, 0, 0.15], [0, 1.6, 0, 0, 1.75, 0, 0.12]];
  for (const s of [-1, 1]) {
    const p = y => fromArm(0, y, 0, s);
    z.push([...p(-0.03), ...p(-UPPER), 0.055], [...p(-UPPER), ...p(-UPPER - FORE), 0.045], [...p(-UPPER - FORE - 0.02), ...p(-UPPER - FORE - 0.1), 0.04]);
  }
  for (const s of [-1, 1]) {
    const x = HIP[0] * s;
    z.push([x, 0.84, 0, x, HIP_Y - THIGH, 0, 0.085], [x, HIP_Y - THIGH, 0, x, 0.1, 0, 0.05], [x, 0.05, 0, x, 0.03, 0.12, 0.05]);
  }
  return z;
})();
const LEG_SIDE = [0, 0, 0, 0, 0, 0, 0, 0, 0, -1, -1, -1, 1, 1, 1];

function skinTo(mesh, only) {
  const ids = [], ws = [];
  for (let i = 0; i < mesh.pos.length; i += 3) {
    const x = mesh.pos[i], y = mesh.pos[i + 1], z = mesh.pos[i + 2];
    let list = [];
    ZONES.forEach((c, b) => {
      if (only && !only.includes(b)) return;
      if (LEG_SIDE[b] && LEG_SIDE[b] * x < 0) return;   // una pierna no arrastra a la otra
      const d = max(0.02, cone(x, y, z, ...c, c[6]) + 0.02);
      list.push([b, d ** -3.5]);
    });
    list = list.sort((a, b) => b[1] - a[1]).slice(0, 4);
    while (list.length < 4) list.push([0, 0]);
    const sum = list.reduce((a, b) => a + b[1], 0);
    for (const [b, w] of list) { ids.push(b); ws.push(w / sum); }
  }
  return { ids, ws };
}

function racket(color) {
  const g = new THREE.Group();
  const face = new THREE.MeshStandardMaterial({ color, roughness: 0.35 }), dark = new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.5 });
  const shape = new THREE.Shape(); shape.absellipse(0, 0, 0.128, 0.138, 0, Math.PI * 2);
  for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) {
    const x = i * 0.026 + (j % 2 ? 0.013 : 0), y = j * 0.024;
    if (hypot(x, y) > 0.098) continue;
    const h = new THREE.Path();   // agujeros de 7 lados: de lejos se ven redondos y pesan poco
    for (let k = 0; k < 7; k++) h[k ? 'lineTo' : 'moveTo'](x + 0.0064 * cos(-k * 0.8976), y + 0.0064 * sin(-k * 0.8976));
    h.closePath();
    shape.holes.push(h);
  }
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.026, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.007, bevelSegments: 1, curveSegments: 18 });
  geo.translate(0, 0, -0.013);
  const add = (ge, m, x, y, rz = 0) => { const o = new THREE.Mesh(ge, m); o.position.set(x, y, 0); o.rotation.z = rz; o.castShadow = true; g.add(o); };
  add(geo, [face, dark], 0, -0.355);
  for (const s of [-1, 1]) add(new THREE.CapsuleGeometry(0.013, 0.1, 4, 10), dark, s * 0.034, -0.195, s * 0.5);
  add(new THREE.CylinderGeometry(0.0175, 0.018, 0.17, 14), dark, 0, -0.07);
  return g;
}

// ---------- Piezas ----------
// Arma una pieza: malla, pesos de los huesos y color (un nombre de la paleta, un número o una función del punto).
// hidden: volumen que tapa la pieza; los triángulos que quedan adentro no se dibujan.
function part(f, lo, hi, h, color, bones, { map, hidden } = {}) {
  const m = toMesh(f, lo, hi, h);
  if (hidden) {
    const inside = [];
    for (let i = 0; i < m.pos.length; i += 3) inside.push(hidden(m.pos[i], m.pos[i + 1], m.pos[i + 2]) < -0.004);
    const idx = [];
    for (let i = 0; i < m.idx.length; i += 3) if (!(inside[m.idx[i]] && inside[m.idx[i + 1]] && inside[m.idx[i + 2]])) idx.push(m.idx[i], m.idx[i + 1], m.idx[i + 2]);
    m.idx = idx;
  }
  if (map) {   // piezas modeladas con el brazo colgando
    const o = map(0, 0, 0);
    for (let i = 0; i < m.pos.length; i += 3) {
      const p = map(m.pos[i], m.pos[i + 1], m.pos[i + 2]), n = map(m.nor[i], m.nor[i + 1], m.nor[i + 2]);
      for (let a = 0; a < 3; a++) { m.pos[i + a] = p[a]; m.nor[i + a] = n[a] - o[a]; }
    }
    if (map.mirror) for (let i = 0; i < m.idx.length; i += 3) [m.idx[i], m.idx[i + 1]] = [m.idx[i + 1], m.idx[i]];
  }
  return { ...m, ...skinTo(m, bones), color };
}

const sides = (x, a, b, z0, z1) => [[-x, a, z0], [x, b, z1]];
const HEAD_BOX = [[-0.16, 1.5, -0.17], [0.16, 1.92, 0.2]];
const LEGS = [9, 10, 11, 12, 13, 14];

let bodyParts = null;   // el cuerpo se calcula una sola vez y lo comparten todos
function body() {
  if (bodyParts) return bodyParts;
  const arms = [-1, 1].map(s => {
    const map = (x, y, z) => fromArm(x, y, z, s);
    map.mirror = s < 0;
    return part((x, y, z) => both(armShape(x, y, z), y + 0.13, 0.008), [-0.08, -0.68, -0.08], [0.08, -0.1, 0.08], 0.0145, 'skin', s < 0 ? [3, 4, 5] : [6, 7, 8], { map });
  });
  bodyParts = [
    ...arms,
    part(inLeg((x, y, z) => both(both(legShape(x, y, z), -(y + 0.72), 0.01), y + 0.22, 0.01)), ...sides(0.22, 0.12, 0.74, -0.12, 0.12), 0.0225, 'skin', LEGS),
    part(shirtShape, ...sides(0.44, 0.8, 1.56, -0.21, 0.2), 0.0245, 'shirt', [0, 1, 3, 6]),
    part(collarShape, ...sides(0.11, 1.42, 1.6, -0.13, 0.1), 0.0125, 'trim', [1], { hidden: shirtShape }),
    part(shortsShape, ...sides(0.25, 0.55, 1.05, -0.17, 0.17), 0.026, 'shorts', [0, 9, 12]),
    part(sockShape, ...sides(0.17, 0.02, 0.28, -0.1, 0.08), 0.021, 0xf6f7fa, [10, 11, 13, 14]),
    part(shoeShape, ...sides(0.18, 0.0, 0.18, -0.12, 0.24), 0.0165, 0xf2f4f8, [11, 14]),
    part(soleShape, ...sides(0.18, -0.02, 0.07, -0.12, 0.24), 0.0155, 0x20242e, [11, 14]),
    part(stripeShape, ...sides(0.18, 0.01, 0.16, -0.12, 0.2), 0.011, 'shirt', [11, 14], { hidden: shoeShape }),
  ];
  return bodyParts;
}

// Ojo: globo, iris y pupila, como casquetes de esfera que miran al frente
function eye(s, iris) {
  const layers = [[1, Math.PI / 2, 0xf7f4f0], [1.02, 0.6, iris], [1.035, 0.3, 0x120e0c]];
  return layers.map(([k, angle, color]) => {
    const g = new THREE.SphereGeometry(0.0205 * k * HS, 18, 6, 0, Math.PI * 2, 0, angle).rotateX(Math.PI / 2);
    g.translate(HEAD[0] + s * EYE[0] * HS, HEAD[1] + EYE[1] * HS, HEAD[2] + EYE[2] * HS);
    const m = { pos: [...g.attributes.position.array], nor: [...g.attributes.normal.array], idx: [...g.index.array] };
    return { ...m, ...skinTo(m, [2]), color };
  });
}

const heads = new WeakMap();   // la cabeza de cada uno también se calcula una sola vez
function headOf(look) {
  if (heads.has(look)) return heads.get(look);
  const face = inHead(headShape), list = [];
  const { hair, beard, cap, glasses } = look;
  const flip = f => (cap?.backwards ? (x, y, z) => f(x, y, -z - 0.016) : f);
  const capAll = cap && inHead(flip(capShape));
  const add = (f, h, color, extra) => list.push(part(inHead(f), ...HEAD_BOX, h, color, [2], { hidden: face, ...extra }));

  list.push(part((x, y, z) => join(face(x, y, z), neck(x, y, z), 0.03), [-0.15, 1.42, -0.16], [0.15, 1.87, 0.19], 0.0108, 'skin', [1, 2], { hidden: capAll }));
  if (glasses !== 'sol') list.push(...eye(-1, look.eyes ?? 0x5a3d28), ...eye(1, look.eyes ?? 0x5a3d28));
  const dark = c => new THREE.Color(c).multiplyScalar(0.8).getHex();
  add(mouthShape, 0.0075, new THREE.Color(look.skin).multiply(new THREE.Color(0xe3b3ab)).getHex());
  add(browShape, 0.0085, dark(hair?.color ?? beard?.color ?? 0x2a211c));
  if (beard) add(beardShape(beard.style === 'tupida' ? 0.011 : 0.0055), 0.0135, beard.color);
  if (hair?.color !== undefined) {
    add(hairShape(hair.style === 'rapado' ? 0.005 : 0.012, hair.style === 'entradas'), 0.0145, hair.color, capAll && { hidden: (x, y, z) => min(face(x, y, z), capAll(x, y, z)) });
  }
  if (cap) {
    add(flip(capShape), 0.0145, cap.crown);
    add(flip(brimShape), 0.0082, cap.brim, { hidden: capAll });
    if (cap.patch) add(flip(patchShape), 0.0095, cap.patch, { hidden: capAll });
  }
  const shiny = glasses ? [part(inHead(glassesShape(glasses !== 'sol')), ...HEAD_BOX, glasses === 'sol' ? 0.0068 : 0.006, 0x0b0c10, [2], { hidden: face })] : [];
  const result = { list, shiny };
  heads.set(look, result);
  return result;
}

const camo = base => {
  const tones = [1, 0.62, 1.35, 0.45].map(k => new THREE.Color(base).multiplyScalar(k));
  return (x, y, z) => {
    const n = sin(x * 23 + 2 * sin(y * 17)) + sin(y * 21 + 2 * sin(z * 19 + x * 7));
    return tones[n > 0.9 ? 1 : n > 0.1 ? 0 : n > -0.9 ? 2 : 3];
  };
};

// Junta las piezas en una sola malla, con el color en cada vértice: el celular la dibuja de una vez
function merge(parts, palette) {
  const pos = [], nor = [], col = [], ids = [], ws = [], idx = [];
  for (const p of parts) {
    const start = pos.length / 3, c = palette[p.color] ?? p.color;
    const flat = typeof c === 'function' ? null : new THREE.Color(c);
    for (let i = 0; i < p.pos.length; i += 3) {
      pos.push(p.pos[i], p.pos[i + 1], p.pos[i + 2]);
      nor.push(p.nor[i], p.nor[i + 1], p.nor[i + 2]);
      const k = flat ?? c(p.pos[i], p.pos[i + 1], p.pos[i + 2]);
      col.push(k.r, k.g, k.b);
    }
    for (const v of p.ids) ids.push(v);
    for (const v of p.ws) ws.push(v);
    for (const v of p.idx) idx.push(v + start);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(ids, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(ws, 4));
  geo.setIndex(idx);
  return geo;
}

// look: rasgos (src/roster.js) · gear: colores del equipo { shirt, shorts }; sin equipo usa la remera propia
export function makeCharacter(look, gear = {}) {
  const sk = skeleton(), root = new THREE.Group();
  root.add(sk.hips);
  root.updateMatrixWorld(true);
  const skel = new THREE.Skeleton(sk.bones);
  const shirt = gear.shirt ?? look.shirt;
  const palette = {
    skin: look.skin, shorts: gear.shorts ?? 0x1b2130,
    shirt: gear.shirt === undefined && look.pattern ? camo(shirt) : shirt,
    trim: new THREE.Color(shirt).multiplyScalar(0.45).getHex(),
  };
  const { list, shiny } = headOf(look);
  let triangles = 0;
  const add = (parts, material) => {
    const geo = merge(parts, palette), o = new THREE.SkinnedMesh(geo, material);
    o.castShadow = o.receiveShadow = true;
    o.frustumCulled = false;
    root.add(o);
    o.bind(skel);
    triangles += geo.index.count / 3;
  };
  add([...body(), ...list], new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }));
  if (shiny.length) add(shiny, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 0.3 }));
  sk.r.hand.add(racket(look.racket ?? 0xd4ff3f));

  const head = new THREE.Object3D();   // centro de la cabeza, para el cartelito
  head.position.y = HEAD[1] - NECK;
  sk.head.add(head);
  const joints = {
    spine: sk.bones[1], neck: sk.head, rSh: sk.r.sh, rEl: sk.r.el, rHand: sk.r.hand, lSh: sk.l.sh, lEl: sk.l.el,
    rHip: sk.rl.hip, rKnee: sk.rl.knee, lHip: sk.ll.hip, lKnee: sk.ll.knee,
  };
  return { root, hips: sk.hips, head, joints, rFoot: sk.rl.foot, lFoot: sk.ll.foot, triangles };
}
