// Prueba el pique y el rebote en el vidrio según ángulo y efecto: node test/pique.mjs
import assert from 'node:assert/strict';
import { R, createBall, stepBall } from '../src/physics.js';

const hit = o => { const b = { ...createBall(), active: true, ...o }; stepBall(b, 1 / 240, [], () => 0.5); return b; };
const floor = (vy, vz, spin = 0) => hit({ x: 0, y: R, z: 4, vy, vz, spin });
const glass = (vx, vz, spin = 0) => hit({ x: 0, y: 1.2, z: 9.96, vx, vy: 1, vz, spin });

// Soltada desde 2,54 m tiene que volver a entre 1,35 y 1,45 m (reglamento)
{
  const b = { ...createBall(), y: 2.54 + R, z: 4, active: true };
  let top = 0, bounced = false;
  for (let t = 0; t < 2 && b.active; t += 1 / 240) {
    const e = stepBall(b, 1 / 240, []);
    if (e.some(x => x.type === 'floor')) { if (bounced) break; bounced = true; }
    if (bounced) top = Math.max(top, b.y - R);
  }
  assert.ok(top >= 1.35 && top <= 1.45, `rebota a ${top.toFixed(2)} m`);
}

// Césped: la rasante patina, la que cae de punta pierde más; la liftada sale más rápida que la cortada
assert.ok(floor(-3, 20).vz / 20 > floor(-10, 20).vz / 20 + 0.05);
assert.ok(floor(-5, 6, 0.6).vz > floor(-5, 6).vz && floor(-5, 6).vz > floor(-5, 6, -0.6).vz);

// Vidrio: la liftada trepa y la cortada cae; de costado casi no pierde velocidad
assert.ok(glass(0, 9, 0.6).vy > glass(0, 9).vy && glass(0, 9).vy > glass(0, 9, -0.6).vy);
assert.ok(glass(12, 3).vx > 10);

// Ningún choque inventa velocidad, ni da números rotos
for (const vy of [-14, -6, -1]) for (const v of [0, 0.5, 6, 25]) for (const spin of [-1, 0, 1]) {
  for (const b of [floor(vy, v, spin), glass(v, 8, spin)]) assert.ok([b.vx, b.vy, b.vz, b.spin].every(Number.isFinite) && Math.abs(b.spin) <= 1);
  assert.ok(Math.hypot(floor(vy, v, spin).vz, floor(vy, v, spin).vy) <= Math.hypot(v, vy) + 0.1 || spin > 0);
}
console.log('Pique y vidrio: bien');
