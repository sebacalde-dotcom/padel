// Recorta un golpe de una grabación BVH y lo guarda en un archivo chico, listo para cualquier jugador:
//   node tools/animaciones/recortar.mjs <grabacion.bvh> <segundo del impacto> <salida.json>
// Sólo guarda giros y proporciones (la medida es el largo de la pierna), así sirve para todas las alturas.
import fs from 'node:fs';
import { readBvh, mul, inv, turn } from './bvh.mjs';

const [file, at, out] = process.argv.slice(2);
const BEFORE = 0.9, AFTER = 0.8, RATE = 50;   // segundos antes y después del impacto, y cuadros por segundo
const { frames, dt } = readBvh(file), hit = Math.round(at / dt), step = Math.round(1 / RATE / dt);
const sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const add = (a, b, k) => a.map((v, i) => v + b[i] * k);

// Giro que lleva el eje y a `y` y el z lo más cerca posible de `z`
function aim(y, z) {
  const Y = unit(y), Z = unit(add(z, Y, -dot(z, Y))), X = cross(Y, Z), t = X[0] + Y[1] + Z[2];
  let q;
  if (t > 0) { const s = 2 * Math.sqrt(t + 1); q = [(Y[2] - Z[1]) / s, (Z[0] - X[2]) / s, (X[1] - Y[0]) / s, s / 4]; }
  else if (X[0] > Y[1] && X[0] > Z[2]) { const s = 2 * Math.sqrt(1 + X[0] - Y[1] - Z[2]); q = [s / 4, (Y[0] + X[1]) / s, (Z[0] + X[2]) / s, (Y[2] - Z[1]) / s]; }
  else if (Y[1] > Z[2]) { const s = 2 * Math.sqrt(1 + Y[1] - X[0] - Z[2]); q = [(Y[0] + X[1]) / s, s / 4, (Z[1] + Y[2]) / s, (Z[0] - X[2]) / s]; }
  else { const s = 2 * Math.sqrt(1 + Z[2] - X[0] - Y[1]); q = [(Z[0] + X[2]) / s, (Z[1] + Y[2]) / s, s / 4, (X[1] - Y[0]) / s]; }
  return q;
}

const first = hit - Math.round(BEFORE / dt), last = hit + Math.round(AFTER / dt);
const range = frames.slice(first, last + 1);
if (first < 0 || last >= frames.length) throw new Error('El golpe está muy cerca del borde de la grabación');
const LEG = dist(range[0].RightHip.p, range[0].RightKnee.p) + dist(range[0].RightKnee.p, range[0].RightAnkle.p);
function dist(a, b) { return Math.hypot(...sub(a, b)); }
const ground = Math.min(...range.flatMap(f => [f.RightAnkle.p[1], f.LeftAnkle.p[1]]));   // altura del tobillo con el pie apoyado
const origin = frames[hit].Hips.p, round = a => a.map(v => +v.toFixed(4));

const poses = [];
for (let i = first; i <= last; i += step) {
  const f = frames[i], chest = inv(f.Chest.q), hipMid = f.RightHip.p.map((v, k) => (v + f.LeftHip.p[k]) / 2);
  const place = p => round([(p[0] - origin[0]) / LEG, (p[1] - ground) / LEG, (p[2] - origin[2]) / LEG]);
  const arm = side => {
    const S = f[side + 'Shoulder'].p, E = f[side + 'Elbow'].p, W = f[side + 'Wrist'].p;
    const upper = sub(S, E), fore = sub(W, E), bend = Math.PI - Math.acos(dot(unit(upper), unit(fore)));
    const world = aim(upper, fore);
    return { world, bend, q: round(mul(chest, world)) };
  };
  const r = arm('Right'), l = arm('Left');
  // La pala: sigue al antebrazo y al canto de la mano, con la cara hacia donde mira la palma
  const fore = unit(sub(f.RightWrist.p, f.RightElbow.p)), hand = f.RightWrist.q;
  const racket = unit(add(fore, turn(hand, [1, 0, 0]), 0.9)), palm = turn(hand, [0, 0, -1]);
  const elbow = mul(r.world, [Math.sin(-r.bend / 2), 0, 0, Math.cos(r.bend / 2)]);
  poses.push({
    hips: place(hipMid), hipsQ: round(f.Hips.q), spine: round(mul(inv(f.Hips.q), f.Chest.q)), neck: round(mul(chest, f.Head.q)),
    rSh: r.q, rEl: +r.bend.toFixed(4), hand: round(mul(inv(elbow), aim(racket.map(v => -v), palm))), lSh: l.q, lEl: +l.bend.toFixed(4),
    feet: ['Right', 'Left'].map(s => ({ at: place(f[s + 'Ankle'].p), knee: round(unit(sub(f[s + 'Knee'].p, f[s + 'Hip'].p.map((v, k) => (v + f[s + 'Ankle'].p[k]) / 2)))), q: round(f[s + 'Ankle'].q) })),
  });
}
fs.writeFileSync(out, JSON.stringify({
  origen: 'Tennis-MoCap (github.com/jdpulgarin/Tennis-MoCap), de Pulgarin-Giraldo y otros. Recortado y adaptado.', licencia: 'CC BY-SA 3.0',
  antes: BEFORE, cuadros: RATE, poses,
}));
console.log(`${poses.length} poses, ${(fs.statSync(out).size / 1024).toFixed(0)} KB`);
