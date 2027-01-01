import assert from 'node:assert/strict';
import { footstep } from '../src/view/moves.js';
import { marcha, carrera } from '../movimientos/pasos.js';
import { defenseStep, shotSupport } from '../src/view/defensa.js';

for (const fps of [30,60,120]) {
  const v = { phase: 0 };
  let maxBrake = 0;
  for (let i=-fps; i<=fps; i++) {
    const t = i/fps, speed = Math.max(0,Math.min(4,(-t-.07)*10));
    const support = shotSupport(v,speed,t,1/fps,i===-fps);
    const brake = defenseStep(v,0,speed,1/fps,i===-fps,1-support);
    if (t<-.5) assert.equal(support,0);
    if (t<0) maxBrake = Math.max(maxBrake,brake.weight);
    if (i===0) assert.equal(support,1);
  }
  assert(maxBrake>.5);
  assert.equal(shotSupport(v,4,.45,1/fps,true),0);
}

for (const fps of [30,60,120]) {
  const v = { phase: 0 }, dt = 1/fps;
  let stops = 0, previous = 1;
  for (let i=0; i<fps*3; i++) {
    v.phase += 2*dt;
    const vz = Math.max(0, Math.min(4, 4-8*(i*dt-1)));
    const d = defenseStep(v,0,vz,dt,i===0,1);
    if (d.stop < previous) stops++;
    previous = d.stop;
    assert(d.pose.every(Number.isFinite));
    assert(d.weight>=0 && d.weight<=1);
  }
  assert.equal(stops,1);
  assert.equal(v.defense.weight,0);
  for (let i=0; i<32; i++) {
    const phase = i/32;
    const a = defenseStep({phase},-3,0,dt,true,1);
    const b = defenseStep({phase},3,0,dt,true,1);
    assert.equal(a.pose[5],-b.pose[9]);
    assert.equal(a.pose[6],b.pose[10]);
    assert.equal(defenseStep({phase},0,-2,dt,true,1).weight,1);
    assert.equal(defenseStep({phase},0,-2,dt,true,0).weight,0);
  }
}

for (const clip of [marcha, carrera]) {
  assert.equal(clip.length, 32);
  clip.forEach((frame, i) => {
    assert.equal(frame.length, 7);
    assert(frame.every(Number.isFinite));
    assert(frame[1] > 0 && frame[1] < 2600);
    assert(frame[6] > 0 && frame[6] <= 1000);
    const next = clip[(i+1)%clip.length];
    assert(Math.abs(frame[1] - next[1]) < 500, 'Salto en la flexión de rodilla');
  });
}

for (const duty of [.365, .41, .49, .55, .62]) {
  const eps = 1e-6;
  for (const phase of [0, duty]) {
    const before = footstep(phase - eps, duty);
    const after = footstep(phase + eps, duty);
    // El pie conserva su velocidad al apoyar y al despegar.
    assert(Math.abs((after[0] - before[0]) / (2 * eps) + 2 / duty) < .001);
    assert(before[1] < 1e-8 && after[1] < 1e-8);
  }
  for (let i = 0; i < 1000; i++) {
    const phase = i / 1000;
    const [go, up, roll] = footstep(phase, duty);
    assert(Math.abs(go) < 1.2 && up >= 0 && up <= 1 && Math.abs(roll) <= 1);
    if (phase < duty) {
      assert.equal(up, 0);
      assert.equal(roll, 0);
      assert(Math.abs(go + 2 * phase / duty - 1) < 1e-9);
    }
  }
}
console.log('Apoyo, despegue y recorrido de los pies OK');
