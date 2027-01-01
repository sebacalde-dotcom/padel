import { lateral, retroceso, freno } from '../../movimientos/defensa.js';
import { smooth } from './moves.js';

// El brazo puede armar mientras los pies todavía corren. Conservamos un
// recuerdo breve de la velocidad para que la frenada llegue al último apoyo.
export function shotSupport(v, speed, time, dt, snap) {
  const moving = smooth(.35, 2.65, speed);
  v.approach = snap ? moving : Math.max(moving, (v.approach ?? 0) * Math.exp(-dt*5));
  const load = smooth(-.32, -.055, time);
  const recover = smooth(.09, .37, time);
  const target = 1 - v.approach * (1 - load * (1-recover));
  // La predicción del instante de impacto puede variar al picar la pelota.
  const previous = v.support ?? target;
  v.support = snap ? target : previous + Math.max(-7*dt, Math.min(9*dt,target-previous));
  return v.support;
}

// Altura y giro de pelvis, giro e inclinaciones de torso y dos tobillos (x,y,z,giro).
function add(out, clip, phase, weight, mirror) {
  if (!weight) return;
  const frame = phase*32, i = Math.floor(frame);
  const a = clip[i], b = clip[i+1] ?? clip[0], t = frame-i;
  for (let k=0; k<13; k++) {
    const j = !mirror || k<5 ? k : k<9 ? k+4 : k-4;
    const flip = mirror && (k===1 || k===2 || k===4 || k===5 || k===9);
    out[k] += (a[j]+(b[j]-a[j])*t) * weight * (flip ? -.001 : .001);
  }
}

export function defenseStep(v, vx, vz, dt, snap, available) {
  const d = v.defense ??= { pose: new Float32Array(13), right:0, left:0, back:0, stop:1, armed:false };
  const speed = Math.hypot(vx,vz), side = smooth(.48,.91,Math.abs(vx)/(speed || 1));
  const active = smooth(.22,1.25,speed);
  const ease = snap ? 1 : 1-Math.exp(-18*dt);
  d.right += ((vx<0 ? side*active : 0)-d.right)*ease;
  d.left += ((vx>0 ? side*active : 0)-d.left)*ease;
  d.back += ((vz<0 ? (1-side)*active : 0)-d.back)*ease;
  // Una frenada por carrera. No confundir girar en el lugar con perder velocidad.
  if (snap || !available) { d.stop=1; d.armed=false; d.peak=0; }
  if (available && d.stop===1 && vz>2.5 && side<.15) {
    d.armed=true;
    d.peak=Math.max(d.peak ?? 0,speed);
  }
  if (d.armed && speed<d.peak-.45 && vz>=0 && side<.3) {
    d.stop=0;
    // La toma frena con el derecho adelante. Reflejarla si viene el izquierdo.
    d.mirror = v.phase%1 > .23 && v.phase%1 < .73;
    d.armed=false;
  }
  if (side>.4 || vz<0 || speed<.2) d.armed=false;
  if (!d.armed) d.peak=0;
  d.stop=Math.min(1,d.stop+dt/.57);
  const brake = smooth(0,.2,d.stop)*(1-smooth(.57,1,d.stop))*(1-smooth(2.3,4,speed));
  const total = d.left+d.right+d.back;
  d.weight = available * (brake+(1-brake)*total);
  if (d.weight<.001) { d.weight=0; return d; }
  const scale = available/d.weight, phase = v.phase%1;
  d.pose.fill(0);
  add(d.pose,lateral,phase,d.right*(1-brake)*scale,false);
  add(d.pose,lateral,phase,d.left*(1-brake)*scale,true);
  add(d.pose,retroceso,phase,d.back*(1-brake)*scale,false);
  add(d.pose,freno,d.stop,brake*scale,d.mirror);
  return d;
}
