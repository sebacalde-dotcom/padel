// Los jugadores en la cancha y cómo se mueven. Las poses están en moves.js y el modelo sale de Blender (model.js)
// o, si el jugador no tiene uno, se arma por código (character.js).
// Los pies se apoyan de verdad en el piso y la pala va a buscar la pelota: de ahí salen rodillas y codos.
import * as THREE from 'three';
import { makeCharacter, liftShoulder, armUp } from './character.js';
import { makeFromModel, hasModel } from './model.js';
import { READY, JOINTS, BACKSWING, clamp01, smooth, mix, swingPose, reaction, footstep } from './moves.js';

// look: rasgos del jugador (src/roster.js).
// gear: lo que lleva en la cancha { shorts: color del equipo, ring: el anillo del que manejás }.
// height: estatura en metros
export function makePlayer(look, gear = {}, height = 1.875) {
  const v = hasModel(look.model) ? makeFromModel(look, gear) : makeCharacter(look, gear);
  v.root.scale.setScalar(height / v.modelHeight);
  if (gear.ring) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.46, 0.56, 48), new THREE.MeshBasicMaterial({ color: 0xd4ff3f, transparent: true, opacity: 0.9, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.012;
    v.root.add(ring);
  }
  return { ...v, phase: Math.random(), hipsRest: v.hips.position.clone() };
}

export function disposePlayer(v) {
  v.root.removeFromParent();
  v.root.traverse(o => {
    if (!o.geometry?.userData.shared) o.geometry?.dispose();
    o.skeleton?.dispose();
    for (const m of [].concat(o.material ?? [])) { m.map?.dispose(); m.dispose(); }
  });
}

// Parado derecho con los brazos al costado, para el retrato de la tarjeta
export function posePortrait(v) {
  const j = v.joints;
  j.spine.rotation.set(0.04, 0, 0);
  j.rSh.rotation.set(0.05, 0, -0.14); j.rEl.rotation.set(-0.25, 0, 0); j.rHand.rotation.set(0, 0, 0);
  j.lSh.rotation.set(0.05, 0, 0.14); j.lEl.rotation.set(-0.25, 0, 0);
  for (const k of ['rHip', 'lHip', 'rKnee', 'lKnee']) j[k].rotation.set(0, 0, 0);
  v.hips.position.y = v.dims.HIPS_Y + 0.02;
  v.settle(v);
}

const SWEET = 0.355;                            // de la mano al centro de la pala
const vec = new THREE.Vector3(), quat = new THREE.Quaternion(), quat2 = new THREE.Quaternion(), euler = new THREE.Euler(), shift = new THREE.Vector3();
const clamp = THREE.MathUtils.clamp;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

// Dobla la pierna (dos tramos, a y b) para que el tobillo llegue a `to`, medido desde la cadera.
// Devuelve los giros x, z de la cadera y el de la rodilla.
function bendLeg(to, a, b) {
  const d = clamp(to.length(), Math.abs(a - b) + 0.02, (a + b) * 0.995);
  const mid = Math.acos(clamp((d * d - a * a - b * b) / (2 * a * b), -1, 1));
  const down = a + b * Math.cos(mid), back = -b * Math.sin(mid), k = d / Math.max(1e-6, to.length());
  const z = Math.asin(clamp(to.x * k / down, -1, 1));
  const x = wrap(Math.atan2(to.z, to.y) - Math.atan2(back, -down * Math.cos(z)));
  return { x, z, mid };
}

// Lleva la punta del brazo a `to`, medido desde el hombro, con el codo hacia abajo y afuera.
// weight: 0 deja la pose como está, 1 llega justo. a: del hombro al codo; b: del codo a la punta (mano o centro de la pala)
const up = new THREE.Vector3(), dir = new THREE.Vector3(), pole = new THREE.Vector3(), side = new THREE.Vector3(), basis = new THREE.Matrix4(), bent = new THREE.Quaternion();
function aimArm(shoulder, elbow, to, a, b, s, weight) {
  const d = clamp(to.length(), Math.abs(a - b) + 0.02, (a + b) * 0.995);
  const bend = Math.acos(clamp((d * d - a * a - b * b) / (2 * a * b), -1, 1));
  const lift = Math.acos(clamp((d * d + a * a - b * b) / (2 * a * d), -1, 1));
  dir.copy(to).normalize();
  pole.set(s * 0.45, -1, -0.5);
  pole.addScaledVector(dir, -pole.dot(dir)).normalize();
  up.copy(dir).multiplyScalar(-Math.cos(lift)).addScaledVector(pole, -Math.sin(lift));          // eje del brazo, de codo a hombro
  dir.addScaledVector(up, -dir.dot(up)).normalize();                                             // hacia dónde dobla el antebrazo
  side.crossVectors(up, dir);
  shoulder.quaternion.slerp(bent.setFromRotationMatrix(basis.makeBasis(side, up, dir)), weight);
  elbow.quaternion.slerp(bent.setFromEuler(euler.set(-bend, 0, 0)), weight);
}

// v: lo que devuelve makePlayer; p: el jugador en game.js; game: el partido (sin él, se queda en guardia)
export function animatePlayer(v, p, dt, game) {
  const snap = !v.pose || dt === 0, scale = v.root.scale.x;
  const { HIPS_Y, HIP, THIGH, SHIN, UPPER, FORE, SHOULDER, ANKLE } = v.dims;
  const ease = rate => (snap ? 1 : 1 - Math.exp(-dt * rate));

  // ---- Qué está haciendo ----
  // t: segundos respecto del impacto. Antes sale de la preparación; después, del golpe.
  const { swing, prep } = p, struck = swing?.at;
  const serving = game?.state === 'serve' && game.server === p;
  const act = struck ? { kind: swing.kind, side: swing.side, t: swing.t - 0.15, at: struck }
    : prep ? { kind: prep.kind, side: prep.side, t: -prep.t, at: prep }
      : serving ? { kind: 'saque', side: 'derecha', t: -1, at: null }
        : swing ? { kind: swing.kind, side: swing.side, t: swing.t - 0.15, at: null } : null;   // golpe al aire
  const busy = !act ? 0 : serving ? 1 : act.t < 0 ? smooth(-0.62, -0.3, act.t) : 1 - smooth(0.32, 0.6, act.t);
  const over = game && (game.state === 'point' || game.state === 'match') && game.last?.winner >= 0;
  const since = over ? (game.state === 'match' ? v.since = (v.since ?? 0) + dt : v.since = game.timer) : (v.since = 0);
  const react = over && since > 0.25 && !struck ? reaction({
    won: game.last.winner === p.team, big: Boolean(game.last.info?.game) || game.state === 'match',
    own: v.festejo, seed: p.id + (game.last.info?.game ? 0 : game.pointNo), t: since - 0.25,
  }) : null;

  // ---- Hacia dónde mira ----
  // Corriendo gira el cuerpo hacia donde va, y con el torso sigue mirando la pelota
  const speed = Math.hypot(p.vx, p.vz), run = clamp01(speed / 4);
  const off = speed > 0.3 ? wrap(Math.atan2(p.vx, p.vz) - p.yaw) : 0;
  let turn = off * smooth(1.6, 3.4, speed) * (Math.abs(off) > 2.3 ? 0.3 : 0.7) * (1 - busy * 0.75);
  if (react) turn = wrap((game.last.info?.game || game.state === 'match' ? Math.PI : Math.atan2(-p.x, 0.6)) - p.yaw) * (p.team === 0 ? 1 : 0.4);   // festeja para la cámara
  v.turn = (v.turn ?? 0) + wrap(turn - (v.turn ?? 0)) * ease(react ? 6 : 10);
  v.yaw = snap ? p.yaw : v.yaw + wrap(p.yaw - v.yaw) * ease(12);
  const yaw = v.yaw + v.turn;
  v.root.position.set(p.x, 0, p.z);
  v.root.rotation.y = yaw;
  const local = (x, z) => [(x * Math.cos(yaw) - z * Math.sin(yaw)) / scale, (x * Math.sin(yaw) + z * Math.cos(yaw)) / scale];

  // ---- Pose del torso y los brazos ----
  let goal = mix(READY, READY, 0);
  const arms = Math.sin(v.phase * Math.PI * 2) * run;
  goal.spine[0] += 0.08 * run;
  goal.rSh[0] += arms * 0.35; goal.lSh[0] -= arms * 0.75; goal.lEl[0] -= 0.25 * run;
  if (react) goal = mix(goal, react.pose, 1);
  if (act) goal = mix(goal, swingPose(act.kind, act.side, act.t, act.kind === 'golpe' && Math.abs(p.z) < 5), busy);
  if (!react) goal.spine[1] -= clamp(v.turn, -1.1, 1.1) * 0.6;
  // Si se sabe dónde está la pelota, el brazo va de la preparación a la pelota y de ahí a la terminación
  if (act?.at) {
    const stage = swingPose(act.kind, act.side, act.t < 0 ? -1 : 1, act.kind === 'golpe' && Math.abs(p.z) < 5);
    for (const j of ['rSh', 'rEl', 'rHand']) goal[j] = goal[j].map((_, i) => READY[j][i] + (stage[j][i] - READY[j][i]) * busy);
  }
  v.pose ??= goal;
  const quick = ease(act && act.t > -BACKSWING && act.t < 0.25 ? 38 : react ? 14 : 13);
  for (const j of JOINTS) for (let i = 0; i < 3; i++) v.pose[j][i] += (goal[j][i] - v.pose[j][i]) * quick;

  // ---- Cadera ----
  // Se agacha para las bajas, se estira hacia las lejanas y salta para los remates altos
  let crouch = 0.075 + 0.03 * run, jump = 0, lungeX = 0, lungeZ = 0;
  const near = act?.at ? smooth(-0.3, -0.02, act.t) * (1 - smooth(0.12, 0.45, act.t)) : 0;
  if (act?.at) {
    const [bx, bz] = local(act.at.x - p.x, act.at.z - p.z), h = act.at.y / scale;
    const far = Math.hypot(bx, bz), go = clamp(far - 0.62, 0, 0.42) * near;
    lungeX = bx / (far || 1) * go; lungeZ = bz / (far || 1) * go;
    crouch = Math.min(0.27, crouch + clamp((0.95 - h) * 0.3, 0, 0.2) * near + go * 0.2);
    const top = clamp(h - 2.05, 0, 0.85), air = 1 - (act.t / (0.18 + 0.22 * top)) ** 2;
    if (air > 0 && h > 2.05) jump = top * air;
  }
  if (react) { crouch = react.crouch ?? 0.04; jump = react.jump ?? 0; }
  // Saltito de espera, justo cuando le pega el rival
  const clock = game?.state === 'rally' && game.ref.hitter !== p.team ? game.hitClock : 1;
  if (clock < 0.3 && !busy) jump += 0.07 * Math.sin(Math.PI * clock / 0.3);
  const bob = run > 0.1 ? 0.025 * run * Math.cos(v.phase * Math.PI * 4) : react ? 0 : 0.008 * Math.sin(v.phase * Math.PI * 2);
  v.crouch = snap ? crouch : v.crouch + (crouch - v.crouch) * ease(16);
  v.lx = snap ? lungeX : (v.lx ?? 0) + (lungeX - (v.lx ?? 0)) * ease(22);
  v.lz = snap ? lungeZ : (v.lz ?? 0) + (lungeZ - (v.lz ?? 0)) * ease(22);
  const { hips, joints: J } = v, sp = v.pose.spine;
  hips.position.set(v.hipsRest.x + v.lx + (react?.sway ?? 0), HIPS_Y - v.crouch + jump + bob, v.hipsRest.z + v.lz - 0.05);
  hips.rotation.set(0, sp[1] * 0.35, (react?.sway ?? 0) * 0.8);
  J.spine.rotation.set(sp[0], sp[1] * 0.65, sp[2] - clamp(v.lx, -0.3, 0.3) * 0.5);

  // ---- Piernas ----
  const pace = react?.step ? 2.4 : speed > 0.25 ? 1.3 + 0.36 * speed : 0.7;   // zancadas por segundo
  v.phase += dt * pace;
  const duty = 0.62 - 0.2 * run, [vx, vz] = local(p.vx, p.vz);
  const length = speed > 0.25 ? duty / pace / 2 : 0, moving = Math.max(smooth(0.2, 1, speed), react?.step ?? 0);
  const stance = act ? busy * (1 - run * 0.8) : 0;
  const forward = act?.side === 'reves' ? -1 : 1;   // de derecha va adelante el pie izquierdo; de revés, el derecho
  quat.setFromEuler(hips.rotation).invert();
  for (const s of [-1, 1]) {
    const [go, up] = footstep(v.phase + (s < 0 ? 0 : 0.5), duty);
    const wide = 0.21 - 0.09 * run * Math.abs(Math.cos(v.turn - off)) + 0.05 * stance;
    const lead = s * Math.sign(v.lx * s + 1e-9) > 0 && v.lx * s > 0 ? 1.25 : 0.1;   // el pie del lado de la pelota da el paso
    vec.set(
      s * wide + clamp(vx * length * go, -0.4, 0.4) + v.lx * lead,
      ANKLE + (0.05 + 0.17 * run) * up * moving + jump * 0.92,
      clamp(vz * length * go, -0.5, 0.5) + s * forward * 0.17 * stance + v.lz * (s * forward > 0 ? 1.2 : 0.1) - 0.02,
    );
    vec.sub(hips.position).applyQuaternion(quat);
    vec.x -= HIP[0] * s; vec.y -= HIP[1];
    const leg = bendLeg(vec, THIGH, SHIN), k = s < 0 ? 'r' : 'l';
    J[k + 'Hip'].rotation.set(leg.x, 0, leg.z);
    J[k + 'Knee'].rotation.set(leg.mid, 0, 0);
    // El pie queda paralelo al piso; en el aire apunta un poco hacia abajo
    quat2.copy(hips.quaternion).multiply(J[k + 'Hip'].quaternion).multiply(J[k + 'Knee'].quaternion).invert();
    v[k + 'Foot'].quaternion.copy(quat2).multiply(quat2.setFromEuler(euler.set(0.5 * up * moving * run + (jump > 0.08 ? 0.45 : 0), s * 0.25 * (1 - run), 0)));
  }

  // ---- Cabeza y brazos ----
  for (const j of ['neck', 'rSh', 'rEl', 'rHand', 'lSh', 'lEl']) J[j].rotation.set(...v.pose[j]);
  liftShoulder(J.rSh, -1, armUp(J.rSh), SHOULDER); liftShoulder(J.lSh, 1, armUp(J.lSh), SHOULDER);
  v.root.updateMatrixWorld(true);
  const { ball } = game ?? {};
  if (ball && !react) {   // sigue la pelota con la mirada
    J.spine.worldToLocal(vec.set(ball.x, ball.y, ball.z)).sub(J.neck.position);
    const lookY = clamp(Math.atan2(vec.x, Math.max(0.05, vec.z)), -1, 1), lookX = clamp(-Math.atan2(vec.y - 0.1, Math.hypot(vec.x, vec.z)), -0.7, 0.45);
    v.look ??= [0, 0];
    v.look[0] += (lookX - v.look[0]) * ease(12); v.look[1] += (lookY - v.look[1]) * ease(12);
    J.neck.rotation.set(v.look[0], v.look[1], 0);
    v.pose.neck = [...v.look, 0];   // así pasa al festejo sin un tirón
  } else {
    v.look = v.pose.neck.slice(0, 2);
  }

  // Hacia dónde mira la palma: adelante en la derecha, atrás en el revés y el remate, adentro en espera
  const palm = !act || react ? Math.PI / 2 : act.side === 'reves' || act.kind === 'remate' ? Math.PI : 0;
  v.palm = snap ? palm : v.palm + (palm - v.palm) * ease(14);

  // En el impacto, la pala está donde está la pelota
  const meet = act?.at && busy ? (act.t < 0 ? clamp01(1 + act.t / BACKSWING) ** 2 : 1 - smooth(0.01, 0.2, act.t)) : 0;
  if (meet > 0) {
    J.spine.worldToLocal(vec.set(act.at.x, act.at.y, act.at.z));
    const rise = smooth(-0.1, 0.95, dir.copy(vec).sub(J.rSh.position).normalize().y);
    liftShoulder(J.rSh, -1, THREE.MathUtils.lerp(armUp(J.rSh), rise, meet), SHOULDER);
    vec.sub(J.rSh.position);
    if (v.grip) {   // el mango no pasa justo por la muñeca: se prueba el brazo y se corrige lo que se corre la pala
      quat.copy(J.rSh.quaternion); quat2.copy(J.rEl.quaternion);
      aimArm(J.rSh, J.rEl, vec, UPPER, FORE + SWEET, -1, 1);
      vec.sub(shift.set(v.grip.position.x, 0, v.grip.position.z).applyAxisAngle(THREE.Object3D.DEFAULT_UP, v.palm).applyQuaternion(J.rEl.quaternion).applyQuaternion(J.rSh.quaternion));
      J.rSh.quaternion.copy(quat); J.rEl.quaternion.copy(quat2);
    }
    aimArm(J.rSh, J.rEl, vec, UPPER, FORE + SWEET, -1, meet);
    J.rHand.quaternion.slerp(bent.identity(), meet);
  }
  // La mano izquierda: en espera y al armar el revés sostiene la pala; al sacar, la pelota
  const hold = react ? 0 : serving ? 1 : act ? Math.max(1 - busy, act.side === 'reves' && act.kind === 'golpe' ? 1 - smooth(-0.2, -0.08, act.t) : 0) : 1;
  v.hold = snap ? hold : v.hold + (hold - v.hold) * ease(14);
  const w = v.hold * (1 - 0.8 * run * (serving ? 0 : 1));
  if (w > 0.02) {
    J.rSh.updateMatrixWorld(true);
    if (serving) vec.set(ball.x, ball.y - 0.05, ball.z); else J.rHand.localToWorld(vec.set(0, -0.2, 0));
    J.spine.worldToLocal(vec).sub(J.lSh.position);
    aimArm(J.lSh, J.lEl, vec, UPPER, FORE + 0.06, 1, w);
  }
  v.settle(v);
}
