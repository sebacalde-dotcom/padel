// Llevar las manos a un punto: el brazo se dobla solo (cinemática inversa) y la palma queda mirando para donde se pide.
// Para apoyarlas en el cuerpo se mide la malla de cada jugador, así sirve con cualquier altura, peinado o gorra.
import * as THREE from 'three';
import { liftShoulder, armUp } from './character.js';

const clamp = THREE.MathUtils.clamp;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const up = new THREE.Vector3(), dir = new THREE.Vector3(), pole = new THREE.Vector3(), side = new THREE.Vector3(), basis = new THREE.Matrix4(), bent = new THREE.Quaternion(), euler = new THREE.Euler();
const ELBOW = [0.45, -1, -0.5];   // hacia dónde sale el codo si no se pide otra cosa: abajo y afuera

// Lleva la punta del brazo a `to`, medido desde el hombro. to: del hombro al destino, en los ejes de la espalda.
// weight: 0 deja la pose como está, 1 llega justo. a: del hombro al codo; b: del codo a la punta (mano o centro de la pala)
// elbowTo: hacia dónde sale el codo [afuera, arriba, adelante]
export function aimArm(shoulder, elbow, to, a, b, s, weight, elbowTo = ELBOW) {
  const d = clamp(to.length(), Math.abs(a - b) + 0.02, (a + b) * 0.995);
  const bend = Math.acos(clamp((d * d - a * a - b * b) / (2 * a * b), -1, 1));
  const lift = Math.acos(clamp((d * d + a * a - b * b) / (2 * a * d), -1, 1));
  dir.copy(to).normalize();
  pole.set(s * elbowTo[0], elbowTo[1], elbowTo[2]);
  pole.addScaledVector(dir, -pole.dot(dir)).normalize();
  up.copy(dir).multiplyScalar(-Math.cos(lift)).addScaledVector(pole, -Math.sin(lift));          // eje del brazo, de codo a hombro
  dir.addScaledVector(up, -dir.dot(up)).normalize();                                             // hacia dónde dobla el antebrazo
  side.crossVectors(up, dir);
  shoulder.quaternion.slerp(bent.setFromRotationMatrix(basis.makeBasis(side, up, dir)), weight);
  elbow.quaternion.slerp(bent.setFromEuler(euler.set(-bend, 0, 0)), weight);
}

// ---------- Medidas de cada cuerpo (se calculan una vez por jugador) ----------
// head: puntos de la cabeza (con pelo o gorra), medidos desde el hueso del cuello.
// waist y chest: medio ancho de la cintura y frente del pecho, medidos desde la espalda.
// side: hasta dónde llega el costado del cuerpo a cada altura (para apoyar las manos en la cintura).
// l y r: cada mano: su hueso, el centro de la palma (contact), para dónde mira (angle: giro en y del antebrazo)
// y algunos de sus puntos (points), para saber cuánto sobresale.
export function bodyOf(v) {
  if (v.body) return v.body;
  const J = v.joints, hips = v.hips, isModel = J.lEl.children.length === 3;
  const hand = el => (isModel ? el.children[2].children[0] : el.children[0]);
  const hands = { l: hand(J.lEl), r: hand(J.rEl) };
  const head = [], torso = [], palm = { l: [], r: [] }, p = new THREE.Vector3();
  v.root.traverse(o => {
    if (!o.isSkinnedMesh) return;
    const { position, skinIndex, skinWeight } = o.geometry.attributes, { bones, boneInverses } = o.skeleton;
    const local = bone => p.fromBufferAttribute(position, i).applyMatrix4(o.bindMatrix).applyMatrix4(boneInverses[bones.indexOf(bone)]).clone();
    let i;
    for (i = 0; i < position.count; i++) {
      let top = 0;
      for (let k = 1; k < 4; k++) if (skinWeight.getComponent(i, k) > skinWeight.getComponent(i, top)) top = k;
      const bone = bones[skinIndex.getComponent(i, top)];
      if (bone === J.neck) head.push(local(J.neck));
      else if (bone === J.spine || bone === hips || (bone.parent === hips && bone.position.x === 0)) torso.push(local(J.spine));
      else if (bone === hands.l) palm.l.push(local(bone));
      else if (bone === hands.r) palm.r.push(local(bone));
    }
  });
  const reach = (list, at, get, or) => list.filter(at).reduce((best, q) => Math.max(best, get(q)), -Infinity) || or;
  const finite = (x, or) => (Number.isFinite(x) ? x : or);
  const waistY = 0.03, chestY = v.dims.SHOULDER[1] - 0.14;
  const measure = key => {
    const bone = hands[key], s = key === 'l' ? 1 : -1;
    // En los modelos de Blender la palma mira hacia +z del hueso; en el muñeco de código, hacia adentro
    const normal = isModel ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(-s, 0, 0);
    const across = new THREE.Vector3(0, 1, 0).cross(normal);
    const middle = palm[key].filter(q => q.y < -0.04 && q.y > -0.11 && Math.abs(q.dot(across)) < 0.022);
    const thick = finite(reach(middle, () => true, q => q.dot(normal), 0.015), 0.015);
    const contact = normal.clone().multiplyScalar(thick).add(new THREE.Vector3(0, -0.07, 0));
    return { bone, contact, across, points: palm[key].filter((_, i) => i % 8 === 0), angle: isModel ? bone.parent.rotation.y + bone.rotation.y : -s * Math.PI / 2, base: isModel ? bone.rotation.y : 0, model: isModel, turns: isModel ? J[key + 'El'].children.slice(0, 2) : [] };
  };
  const side = new Map();
  for (const q of torso) {
    const at = cell(q.y, q.z, Math.sign(q.x));
    side.set(at, Math.max(side.get(at) ?? 0, Math.abs(q.x)));
  }
  v.body = {
    head, side,
    waist: finite(reach(torso, q => Math.abs(q.y - waistY) < 0.03, q => Math.abs(q.x), 0.15), 0.15), waistY,
    chest: finite(reach(torso, q => Math.abs(q.y - chestY) < 0.04 && Math.abs(q.x - 0.07) < 0.04, q => q.z, 0.12), 0.12), chestY,
    l: measure('l'), r: measure('r'),
  };
  return v.body;
}

const CELL = 0.02;
const cell = (y, z, s) => `${Math.round(y / CELL)},${Math.round(z / CELL)},${s}`;
// Lo más que sobresale el costado s (1 izquierdo, -1 derecho) a esa altura y profundidad, o 0 si ahí no hay cuerpo
function sideAt(side, y, z, s) {
  let far = 0;
  for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++) far = Math.max(far, side.get(cell(y + i * CELL, z + k * CELL, s)) ?? 0);
  return far;
}

// Para placeHand: corre la mano de costado hasta que su punto más metido apenas toque el cuerpo
const touch = new THREE.Vector3();
export const onSide = s => (v, h, want) => {
  const { side } = bodyOf(v), spine = v.joints.spine;
  let gap = Infinity;
  for (const q of h.points) {
    spine.worldToLocal(h.bone.localToWorld(touch.copy(q)));
    const far = sideAt(side, touch.y, touch.z, s);
    if (far) gap = Math.min(gap, s * touch.x - far);
  }
  if (gap === Infinity) return;
  spine.worldToLocal(h.bone.localToWorld(touch.copy(h.contact)));
  const x = touch.x - s * (gap + 0.004);   // se hunde 4 mm en la tela
  spine.worldToLocal(want);
  want.x = x;
  spine.localToWorld(want);
};

// Para placeHand: deja toda la mano de este lado del plano que pasa por el destino, mirando hacia `normal`.
// Se pasan 7 mm, porque los puntos que más sobresalen de cada una no quedan enfrentados.
export const behind = normal => (v, h, want) => {
  h.bone.localToWorld(touch.copy(h.contact));
  const from = touch.dot(normal);
  let out = 0;
  for (const q of h.points) out = Math.max(out, h.bone.localToWorld(touch.copy(q)).dot(normal) - from);
  want.addScaledVector(normal, -out + 0.007);
};

// Punto de la superficie de la cabeza (en los ejes del cuello) yendo desde su centro en la dirección `to`
export function headPoint(v, to, out) {
  const { head } = bodyOf(v), c = v.head.position, q = new THREE.Vector3();
  let far = 0;
  for (const h of head) {
    const d = q.copy(h).sub(c).length();
    if (d > far && q.dot(to) > d * 0.97) far = d;
  }
  return out.copy(to).multiplyScalar(far || 0.11).add(c);
}

// Gira la mano (key: 'l' o 'r') para que la palma mire para `normal` (en el mundo). Devuelve el giro (rad).
const q1 = new THREE.Quaternion(), n1 = new THREE.Vector3();
function palmTurn(v, key, normal) {
  const { angle } = bodyOf(v)[key];
  n1.copy(normal).applyQuaternion(v.joints[key + 'El'].getWorldQuaternion(q1).invert());
  return clamp(wrap(Math.atan2(n1.x, n1.z) - angle), -2.4, 2.4);
}

// Aplica ese giro repartido a lo largo del antebrazo y dobla la muñeca hacia atrás (extend, rad).
// Va después de v.settle(), que si no lo pisa. Se llama en todos los cuadros, así la mano vuelve a su lugar.
export function twistHand(v, key, turn, extend = 0) {
  const h = bodyOf(v)[key];
  h.bone.rotation.x = h.bone.rotation.z = 0;
  if (h.model) {
    h.turns.forEach((b, i) => { b.rotation.y += turn * (i ? 0.8 : 0.4); });
    h.bone.rotation.y += turn;
  } else h.bone.rotation.y = turn;
  if (extend) h.bone.rotateOnAxis(h.across, extend);
}

// Pone el centro de la palma en `at` (mundo), mirando hacia `normal` (mundo; null: no la gira).
// elbowTo: ver aimArm. weight: 0 deja el brazo como estaba. extend: cuánto se dobla la muñeca hacia atrás (rad).
// adjust: corrige el destino según cómo va quedando la mano (onSide o behind).
// Devuelve el giro que hay que darle a la mano (ver twistHand).
const goal = new THREE.Vector3(), aim = new THREE.Vector3(), got = new THREE.Vector3(), want = new THREE.Vector3();
const sh0 = new THREE.Quaternion(), el0 = new THREE.Quaternion(), hand0 = new THREE.Quaternion();
export function placeHand(v, key, at, normal, elbowTo, weight, extend = 0, adjust = null) {
  if (weight <= 0.001) return 0;
  const J = v.joints, { UPPER, FORE, SHOULDER } = v.dims, s = key === 'l' ? 1 : -1;
  const shoulder = J[key + 'Sh'], elbow = J[key + 'El'], h = bodyOf(v)[key], { bone } = h;
  sh0.copy(shoulder.quaternion); el0.copy(elbow.quaternion);
  hand0.copy(bone.quaternion);
  let turn = 0;
  goal.copy(at);
  // Se prueba, se mide dónde quedó la palma y se corrige lo que faltó
  for (let i = 0; i < (adjust ? 9 : 6); i++) {
    J.spine.updateWorldMatrix(true, false);
    J.spine.worldToLocal(aim.copy(goal)).sub(shoulder.position);
    aimArm(shoulder, elbow, aim, UPPER, FORE + 0.07, s, 1, elbowTo);
    liftShoulder(shoulder, s, armUp(shoulder), SHOULDER);
    shoulder.updateWorldMatrix(true, true);
    turn = normal ? palmTurn(v, key, normal) : 0;
    if (normal) {
      bone.rotation.set(0, h.base + turn, 0);
      bone.rotateOnAxis(h.across, extend);
    }
    bone.updateWorldMatrix(false, false);
    want.copy(at);
    adjust?.(v, h, want);
    goal.add(got.copy(want).sub(bone.localToWorld(aim.copy(h.contact))));
  }
  bone.quaternion.copy(hand0);
  shoulder.quaternion.copy(sh0.slerp(shoulder.quaternion, weight));
  elbow.quaternion.copy(el0.slerp(elbow.quaternion, weight));
  return turn * weight;
}
