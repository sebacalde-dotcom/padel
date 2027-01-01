// Golpes grabados de un tenista (movimientos/*.json, licencia en movimientos/LICENCIA.md).
// Acá se cargan, se elige cuál va y con cuánto peso, y se saca la pose de cada cuadro. players.js la pone en el cuerpo.
// Todo se reusa de un cuadro a otro (cuatro jugadores a 60 cuadros por segundo en el celular): no se crean objetos al animar.
import * as THREE from 'three';
import { liftShoulder, armUp } from './character.js';

export const SWEET = 0.355;   // de la mano al centro de la pala
const NAMES = ['derecha', 'reves', 'volea-derecha', 'volea-reves', 'remate'];
const SHORTEN = 0.28;         // en la preparación, cuánto se acerca el gesto al del impacto (pádel: armado corto)
const BEND_MAX = 2.6;         // lo más que se dobla el codo
// En el impacto la cara de la pala mira a la red: estos son los grados que apunta hacia arriba (negativo: hacia abajo)
const FACE = { derecha: 10, reves: 10, 'volea-derecha': 10, 'volea-reves': 10, remate: -15 };
const PALM_RANGE = 1.92;      // lo más que gira el antebrazo desde la posición natural (PI/2) sin verse retorcido
const WRIST_MAX = 0.5;        // lo más que se dobla la muñeca de más para acomodar la cara (rad)

const { clamp, lerp, smoothstep: smooth } = THREE.MathUtils;
const V = a => new THREE.Vector3(...a), Q = a => new THREE.Quaternion(...a);
const clips = new Map();

// Nunca falla: el golpe que no se pudo leer sigue con las poses de moves.js
export async function loadClips({ base = '' } = {}) {
  await Promise.all(NAMES.filter(name => !clips.has(name)).map(async name => {
    try {
      const res = await fetch(`${base}movimientos/${name}.json`, { signal: AbortSignal.timeout(20000) });
      if (!res.ok) throw new Error(`respuesta ${res.status}`);
      clips.set(name, convert(await res.json(), FACE[name]));
    } catch (e) {
      console.warn(`No se pudo cargar el movimiento ${name}: se usa la pose de siempre.`, e.message);
    }
  }));
}

// Pasa las poses a vectores y cuaterniones. La mano se separa en el giro sobre sí misma (palm, que se reparte
// por el antebrazo) y lo que dobla la muñeca (wrist).
function convert({ antes, cuadros, poses }, face) {
  const list = poses.map(p => {
    const hand = Q(p.hand), twist = new THREE.Quaternion(0, hand.y, 0, hand.w).normalize();
    return {
      hips: V(p.hips), hipsQ: Q(p.hipsQ), spine: Q(p.spine), neck: Q(p.neck), rSh: Q(p.rSh), lSh: Q(p.lSh), rEl: p.rEl, lEl: p.lEl,
      wrist: hand.clone().multiply(twist.clone().invert()), palm: 2 * Math.atan2(twist.y, twist.w),
      feet: p.feet.map(f => {
        const q = Q(f.q);
        return { at: V(f.at), knee: V(f.knee), q, flat: new THREE.Quaternion(0, q.y, 0, q.w).normalize() };   // flat: sólo hacia dónde apunta
      }),
    };
  });
  // El giro de la palma se hace continuo desde el impacto, para que no salte una vuelta entera entre dos cuadros
  const hit = Math.round(antes * cuadros), near = (a, to) => a + Math.round((to - a) / (2 * Math.PI)) * 2 * Math.PI;
  const bent = aimFace(list, hit, THREE.MathUtils.degToRad(face));
  list[hit].palm = near(list[hit].palm, Math.PI / 2);
  for (let i = hit + 1; i < list.length; i++) list[i].palm = near(list[i].palm, list[i - 1].palm);
  for (let i = hit - 1; i >= 0; i--) list[i].palm = near(list[i].palm, list[i + 1].palm);
  for (const p of list) p.hand = p.wrist.clone().multiply(new THREE.Quaternion().setFromAxisAngle(UP, p.palm));   // para el muñeco, que no reparte el giro
  return { antes, cuadros, poses: list, hit, bent };
}

// Cada tenista tenía los marcadores de la mano puestos distinto, así que el giro grabado no es fiable: se corrige
// igual en todo el clip (no agrega ningún movimiento) lo necesario para que en el impacto la cara mire como tiene que mirar.
function aimFace(list, hit, tilt) {
  const a = list[hit], target = new THREE.Vector3(0, Math.sin(tilt), Math.cos(tilt)), local = new THREE.Vector3();
  const chain = a.hipsQ.clone().multiply(a.spine).multiply(a.rSh).multiply(new THREE.Quaternion().setFromAxisAngle(X, -a.rEl));
  const toHand = () => local.copy(target).applyQuaternion(chain.clone().multiply(a.wrist).invert());
  // Si el mango apunta hacia la red, girando no alcanza: primero se dobla un poco la muñeca
  const bend = wristBend(toHand(), 0.14, WRIST_MAX, new THREE.Quaternion());
  for (const p of list) p.wrist.multiply(bend);
  toHand();
  let turn = halfTurn(Math.atan2(local.x, local.z) - a.palm);   // cualquiera de las dos caras: la que pida menos giro
  if (Math.abs(wrap(a.palm + turn - Math.PI / 2)) > PALM_RANGE) turn += Math.PI;
  for (const p of list) p.palm += turn;
  return 2 * Math.acos(Math.min(1, Math.abs(bend.w)));   // lo que se dobló la muñeca: en vivo sólo queda lo que falte hasta el tope
}

// ---------- La cara de la pala ----------
const UP = THREE.Object3D.DEFAULT_UP, X = new THREE.Vector3(1, 0, 0), axis = new THREE.Vector3();
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const halfTurn = a => a - Math.round(a / Math.PI) * Math.PI;   // el giro más corto, contando que las dos caras sirven
// Cuánto doblar la muñeca para que el mango (eje y de la mano) no apunte hacia `to` (dirección medida desde la mano).
// slack: cuánto se le perdona (rad)
function wristBend(to, slack, max, out) {
  const along = clamp(to.y, -1, 1), excess = Math.min(max, Math.abs(Math.asin(along)) - slack);
  if (excess <= 0) return out.identity();
  axis.set(-to.z, 0, to.x).normalize();   // to × y
  return out.setFromAxisAngle(axis, excess * Math.sign(along));
}

// Ajuste en vivo, después de llevar el brazo a la pelota. hand: giro de la mano en el mundo; palm: hacia dónde mira la palma
// (hasPalm: el modelo de Blender la gira aparte de la mano; en el muñeco ya viene adentro de `hand`);
// prev: el giro que se venía agregando (para no saltar de una cara a la otra). Devuelve cuánto agregar al giro
// de la palma y deja en `bend` lo que hay que doblar la muñeca.
const toLocal = new THREE.Quaternion(), goal = new THREE.Vector3();
export function faceFix(name, hand, team, hasPalm, palm, prev, bend) {
  const tilt = THREE.MathUtils.degToRad(FACE[name]);
  goal.set(0, Math.sin(tilt), Math.cos(tilt) * (team === 1 ? -1 : 1)).applyQuaternion(toLocal.copy(hand).invert());
  wristBend(goal, 0.12, WRIST_MAX - (clips.get(name)?.bent ?? 0), bend);
  goal.applyQuaternion(toLocal.copy(bend).invert());
  const aim = Math.atan2(goal.x, goal.z) - (hasPalm ? palm : 0);
  let turn = prev === null ? halfTurn(aim) : prev + halfTurn(aim - prev);
  if (Math.abs(turn) > 2) turn -= Math.sign(turn) * Math.PI;   // ya conviene la otra cara
  const sure = smooth(Math.hypot(goal.x, goal.z), 0.2, 0.6);   // con el mango casi apuntando al objetivo, girar no sirve
  const natural = wrap(palm - Math.PI / 2);
  return clamp(turn * sure, Math.min(0, -PALM_RANGE - natural), Math.max(0, PALM_RANGE - natural));
}

// ---------- Qué clip va y cuánto pesa ----------
// act: lo que está haciendo (players.js). Devuelve el estado del jugador:
//   name: el clip del golpe actual (null si no hay grabado para eso), w: cuánto pesa lo grabado, t: segundo del clip
export function trackClip(v, act, p, dt, snap, blocked) {
  const s = v.clip ??= { name: null, w: 0, t: 0, volley: false, past: false, shares: Object.fromEntries(NAMES.map(n => [n, 0])) };
  let name = null;
  if (act && !v.noClips && (act.kind === 'golpe' || act.kind === 'remate')) {
    // Volea o golpe de fondo se decide al empezar, así no cambia de idea al cruzar la línea
    if (s.w === 0 || !s.name) s.volley = Math.abs(p.z) < 5;
    name = act.kind === 'remate' ? 'remate' : `${s.volley ? 'volea-' : ''}${act.side}`;
    if (!clips.has(name)) name = null;
  }
  s.name = name;
  const fresh = snap || s.w === 0;
  let goal = 0;
  if (name && !blocked) {
    goal = smooth(act.t, -0.6, -0.35) * (1 - smooth(act.t, 0.4, 0.75));
    // El reloj del clip sigue al del juego; si la predicción pega un salto, lo alcanza de a poco
      if (fresh || (p.swing?.at && !s.past)) s.t = act.t;
    else { s.t += dt; s.t += clamp((act.t - s.t) * (1 - Math.exp(-dt * 25)), -4 * dt, 4 * dt); }
    s.past = act.t >= 0;
  } else if (s.w > 0) {
    s.t += dt;
    if (!act && s.past && !blocked) goal = 1 - smooth(s.t, 0.4, 0.75);   // el gesto ya terminó en el juego: sigue la salida
  }
  s.w = snap ? goal : s.w + clamp(goal - s.w, -dt * 4.5, dt * 5.5);
  if (s.w < 1e-4) s.w = 0;
  if (name) for (const n of NAMES) {
    const to = n === name ? 1 : 0;
    s.shares[n] = fresh ? to : s.shares[n] + (to - s.shares[n]) * (1 - Math.exp(-dt * 12));
    if (s.shares[n] < 0.002) s.shares[n] = 0;
  }
  return s;
}

// ---------- La pose ----------
const emptyPose = () => ({
  hips: new THREE.Vector3(), hipsQ: new THREE.Quaternion(), spine: new THREE.Quaternion(), neck: new THREE.Quaternion(), rSh: new THREE.Quaternion(), lSh: new THREE.Quaternion(),
  rEl: 0, lEl: 0, hand: new THREE.Quaternion(), wrist: new THREE.Quaternion(), palm: 0,
  feet: [0, 1].map(() => ({ at: new THREE.Vector3(), knee: new THREE.Vector3(), q: new THREE.Quaternion(), flat: new THREE.Quaternion() })),
});
const QUATS = ['hipsQ', 'spine', 'neck', 'rSh', 'lSh', 'hand', 'wrist'];

// out = mezcla de a y b
function mixPose(a, b, k, out) {
  out.hips.lerpVectors(a.hips, b.hips, k);
  for (const q of QUATS) out[q].slerpQuaternions(a[q], b[q], k);
  out.rEl = lerp(a.rEl, b.rEl, k); out.lEl = lerp(a.lEl, b.lEl, k); out.palm = lerp(a.palm, b.palm, k);
  for (let i = 0; i < 2; i++) {
    const A = a.feet[i], B = b.feet[i], o = out.feet[i];
    o.at.lerpVectors(A.at, B.at, k); o.knee.lerpVectors(A.knee, B.knee, k);
    o.q.slerpQuaternions(A.q, B.q, k); o.flat.slerpQuaternions(A.flat, B.flat, k);
  }
  return out;
}

const current = emptyPose(), other = emptyPose(), one = emptyPose();
// La pose de un clip en el segundo t (0 es el impacto), con la preparación acortada
function sample(clip, t, out) {
  const last = clip.poses.length - 1, f = clamp((t + clip.antes) * clip.cuadros, 0, last), i = Math.min(Math.floor(f), last - 1);
  mixPose(clip.poses[i], clip.poses[i + 1], f - i, out);
  const short = t < 0 ? SHORTEN * smooth(-t, 0, 0.25) : 0;
  if (short > 0) mixPose(out, clip.poses[clip.hit], short, out);
  return out;
}

// La pose de este cuadro, mezclando los clips si justo está cambiando de golpe. null si no hay ninguno.
export function clipPose(state) {
  let total = 0;
  for (const name of NAMES) {
    const share = state.shares[name], clip = clips.get(name);
    if (!share || !clip) continue;
    if (!total) sample(clip, state.t, current);
    else mixPose(current, sample(clip, state.t, other), share / (total + share), current);
    total += share;
  }
  return total ? current : null;
}

// ---------- La pala ----------
const spin = new THREE.Quaternion();
// Centro de la pala medido desde el codo, con el antebrazo colgando derecho
export function sweetInForearm(v, hand, palm, out) {
  if (v.grip) out.set(v.grip.position.x, -SWEET, v.grip.position.z).applyQuaternion(spin.setFromAxisAngle(UP, palm));
  else out.set(0, -SWEET, 0);
  out.applyQuaternion(hand);
  out.y -= v.dims.FORE;
  return out;
}

// Cuánto hay que doblar el codo para que la pala quede a `d` del hombro (c: de sweetInForearm). De las dos
// soluciones, la más parecida a la que ya tenía.
export function elbowFor(upper, c, d, now) {
  const r = Math.hypot(c.y, c.z), phase = Math.atan2(c.z, c.y);
  const open = Math.acos(clamp((upper * upper + c.lengthSq() - d * d) / (2 * upper * r), -1, 1));
  let best = 0, miss = Infinity;
  for (const s of [-1, 1]) {
    const raw = phase + s * open, bend = clamp(Math.atan2(Math.sin(raw), Math.cos(raw)), 0, BEND_MAX);
    const err = Math.abs(raw - bend) % (2 * Math.PI) * 10 + Math.abs(bend - now);
    if (err < miss) { miss = err; best = bend; }
  }
  return best;
}
// Lo más lejos y lo más cerca del hombro que puede llegar la pala
export function armRange(upper, c) {
  const at = bend => Math.sqrt(Math.max(0, upper * upper + c.lengthSq() - 2 * upper * (c.y * Math.cos(bend) + c.z * Math.sin(bend))));
  const straight = Math.atan2(c.z, c.y), far = clamp(straight > 0 ? straight - Math.PI : straight + Math.PI, 0, BEND_MAX);
  return [at(BEND_MAX), at(far)];
}

const arm = new THREE.Object3D(), bend = new THREE.Quaternion(), c = new THREE.Vector3();
// Dónde queda la pala de este jugador en el impacto de un clip, medido desde sus pies. Se calcula una sola vez.
export function impactPoint(v, name) {
  v.impacts ??= {};
  if (v.impacts[name]) return v.impacts[name];
  const clip = clips.get(name), a = clip.poses[clip.hit], { THIGH, SHIN, HIP, ANKLE, UPPER, SHOULDER } = v.dims;
  sweetInForearm(v, v.grip ? a.wrist : a.hand, a.palm, c);
  const out = c.applyQuaternion(bend.setFromAxisAngle(X, -a.rEl)).clone();
  out.y -= UPPER;
  arm.quaternion.copy(a.rSh);
  liftShoulder(arm, -1, armUp(arm), SHOULDER);
  out.applyQuaternion(a.rSh).add(arm.position).applyQuaternion(a.spine).add(v.joints.spine.position).applyQuaternion(a.hipsQ).addScaledVector(a.hips, THIGH + SHIN);
  out.y += ANKLE - HIP[1];
  return (v.impacts[name] = out);
}

// ---------- Piernas ----------
const dir = new THREE.Vector3(), knee = new THREE.Vector3(), up = new THREE.Vector3(), front = new THREE.Vector3(), side = new THREE.Vector3(), basis = new THREE.Matrix4();
// Giros del muslo (respecto del cuerpo entero) y de la rodilla para que el tobillo llegue a `to`,
// medido desde la cadera, con la rodilla hacia `pole`
export function solveLeg(to, pole, THIGH, SHIN, thigh, shin) {
  const d = clamp(to.length(), 0.1, (THIGH + SHIN) * 0.998), inner = Math.acos(clamp((THIGH ** 2 + d * d - SHIN ** 2) / (2 * THIGH * d), -1, 1));
  dir.copy(to).normalize();
  knee.copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize();
  up.copy(dir).multiplyScalar(-Math.cos(inner)).addScaledVector(knee, -Math.sin(inner));
  front.copy(knee).addScaledVector(up, -knee.dot(up)).normalize();
  side.crossVectors(up, front);
  thigh.setFromRotationMatrix(basis.makeBasis(side, up, front));
  shin.setFromAxisAngle(X, Math.PI - Math.acos(clamp((THIGH ** 2 + SHIN ** 2 - d * d) / (2 * THIGH * SHIN), -1, 1)));
}
