// Los jugadores en la cancha y cómo se mueven. Las poses están en moves.js y el modelo sale de Blender (model.js)
// o, si el jugador no tiene uno, se arma por código (character.js).
// Derecha, revés, voleas y remate usan además lo grabado de un tenista (clips.js), mezclado desde la guardia.
// Los pies se apoyan de verdad en el piso y la pala va a buscar la pelota: de ahí salen rodillas y codos.
import * as THREE from 'three';
import { marcha, carrera } from '../../movimientos/pasos.js';
import { defenseStep, shotSupport } from './defensa.js';

// Un ciclo compartido por los seis modelos. Interpolamos en el mismo búfer
// sin crear objetos por cuadro. Los ángulos se guardan en milirradianes.
function sampleStep(out, phase, blend) {
  const frame = (phase % 1) * 32, i = Math.floor(frame), j = (i+1)%32, t = frame-i;
  for (let k=0; k<out.length; k++) {
    const a = lerp(marcha[i][k], marcha[j][k], t);
    const b = lerp(carrera[i][k], carrera[j][k], t);
    out[k] = lerp(a,b,blend) * .001;
  }
}
import { makeCharacter, liftShoulder, armUp } from './character.js';
import { makeFromModel, hasModel } from './model.js';
import { trackClip, clipPose, impactPoint, sweetInForearm, elbowFor, armRange, solveLeg, faceFix, SWEET } from './clips.js';
import { READY, JOINTS, BACKSWING, clamp01, smooth, mix, swingPose, reaction, fiveReaction, festejo, footstep } from './moves.js';
import { aimArm, bodyOf, headPoint, placeHand, twistHand, onSide, behind } from './hands.js';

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
  const player = { ...v, phase: Math.random(), hipsRest: v.hips.position.clone(), supports: [null, null] };
  bodyOf(player);   // se mide ahora, antes de que empiece a moverse
  return player;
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

const MAX_STEP = 0.42;                          // lo más que se corre la cadera para llegar a la pelota (m)
const vec = new THREE.Vector3(), quat = new THREE.Quaternion(), quat2 = new THREE.Quaternion(), euler = new THREE.Euler(), shift = new THREE.Vector3(), dir = new THREE.Vector3(), bent = new THREE.Quaternion();
const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const ball3 = new THREE.Vector3(), sweet = new THREE.Vector3(), foot = new THREE.Vector3(), pole2 = new THREE.Vector3(), shoulderAt = new THREE.Vector3();
const thighQ = new THREE.Quaternion(), shinQ = new THREE.Quaternion(), bodyInv = new THREE.Quaternion(), footQ = new THREE.Quaternion(), xAxis = new THREE.Vector3(1, 0, 0);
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

// Con lo grabado se conserva el gesto: el codo se dobla lo justo para que la pala quede a la distancia de la pelota
// y el hombro gira lo mínimo para apuntarle. Como eso mueve la cara de la pala, después se la vuelve a orientar
// girando la palma (y, si no alcanza, doblando la muñeca); la pala está un poco corrida del eje, así que se rehace el brazo.
const target = new THREE.Vector3(), racketAt = new THREE.Vector3(), elbowQ = new THREE.Quaternion(), turnQ = new THREE.Quaternion(), still = new THREE.Quaternion();
const shBase = new THREE.Quaternion(), elBase = new THREE.Quaternion(), handBase = new THREE.Quaternion(), handWorld = new THREE.Quaternion(), bendTo = new THREE.Quaternion(), bendNow = new THREE.Quaternion();
function meetRecorded(v, at, meet, name, team, dt) {
  const { rSh, rEl, rHand, spine } = v.joints, { UPPER, SHOULDER } = v.dims, met = v.met, palm = v.palm;
  spine.worldToLocal(target.set(at.x, at.y, at.z));
  const rise = smooth(-0.1, 0.95, dir.copy(target).sub(rSh.position).normalize().y);
  liftShoulder(rSh, -1, lerp(armUp(rSh), rise, meet), SHOULDER);
  target.sub(rSh.position);
  const distance = target.length();
  target.normalize();
  shBase.copy(rSh.quaternion); elBase.copy(rEl.quaternion); handBase.copy(rHand.quaternion);
  const fresh = met.turn === null || !dt;
  let turn = fresh ? 0 : met.turn;
  if (fresh) bendNow.identity();
  else bendNow.copy(met.bend);
  // Las dos primeras pasadas son con la corrección entera, para saber cuánto hay que girar al final (si se midiera
  // con el brazo a medio camino, el giro iría y vendría); la tercera la aplica con el peso de este momento
  for (let pass = 0; ; pass++) {
    const k = pass < 2 ? 1 : meet;
    rSh.quaternion.copy(shBase); rEl.quaternion.copy(elBase);
    rHand.quaternion.copy(handBase).multiply(handWorld.copy(still).slerp(bendNow, k));
    if (v.grip) v.palm = palm + turn * k;
    else rHand.quaternion.multiply(handWorld.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, turn * k));
    sweetInForearm(v, rHand.quaternion, v.palm, sweet);
    const bend = elbowFor(UPPER, sweet, distance, -2 * Math.atan2(elBase.x, elBase.w));
    rEl.quaternion.slerp(elbowQ.setFromAxisAngle(xAxis, -bend), k);
    racketAt.copy(sweet).applyQuaternion(rEl.quaternion);
    racketAt.y -= UPPER;
    turnQ.setFromUnitVectors(racketAt.applyQuaternion(rSh.quaternion).normalize(), target);
    rSh.quaternion.premultiply(elbowQ.copy(still).slerp(turnQ, k));
    if (pass === 2) break;
    spine.getWorldQuaternion(handWorld).multiply(rSh.quaternion).multiply(rEl.quaternion).multiply(handBase);
    const wanted = faceFix(name, handWorld, team, Boolean(v.grip), palm, fresh && !pass ? null : turn, bendTo);
    // De a poco respecto del cuadro anterior, para que no pegue tirones
    if (fresh) { turn = wanted; bendNow.copy(bendTo); }
    else {
      turn = met.turn + clamp(wanted - met.turn, -10 * dt, 10 * dt);
      bendNow.copy(met.bend).rotateTowards(bendTo, 6 * dt);
    }
  }
  met.turn = turn; met.bend.copy(bendNow);
}

// Con lo grabado, si el brazo igual no alcanza la pelota (o le queda muy encima), se corre un poco más la cadera
// y, si todavía falta (muy bajas o muy lejanas), se inclina el torso. La corrección entra y sale de a poco.
const nudged = new THREE.Vector3(), from = new THREE.Vector3(), leanTo = new THREE.Quaternion();
function reachBall(v, at, meet, local, p, scale, jump, dt) {
  const { hips, joints: J, met } = v, { HIPS_Y, UPPER } = v.dims;
  if (!meet && !met.hips.lengthSq() && met.lean.w === 1) return;
  nudged.copy(hips.position);
  leanTo.identity();
  if (meet > 0) {
    const [bx, bz] = local(at.x - p.x, at.z - p.z);
    ball3.set(bx, at.y / scale, bz);
    // Con la mano como va a quedar (la corrección de la cara de la pala cambia un poco hasta dónde llega)
    const turned = met.turn ?? 0;
    handBase.copy(J.rHand.quaternion);
    if (met.turn !== null) handBase.multiply(met.bend);
    if (!v.grip) handBase.multiply(handWorld.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, turned));
    const [min, max] = armRange(UPPER, sweetInForearm(v, handBase, v.palm + turned, sweet)), cap = MAX_STEP / scale;
    for (let i = 0; i < 4; i++) {
      shoulderAt.copy(J.rSh.position).applyQuaternion(J.spine.quaternion).add(J.spine.position).applyQuaternion(hips.quaternion).add(nudged);
      foot.copy(ball3).sub(shoulderAt);
      const d = foot.length(), extra = d > max * 0.995 ? d - max * 0.995 : d < min * 1.05 ? d - min * 1.05 : 0;
      if (!extra) break;
      foot.multiplyScalar(extra * meet / d);
      let x = nudged.x + foot.x - v.hipsRest.x, z = nudged.z + foot.z - v.hipsRest.z;
      const out = Math.hypot(x, z) / cap;
      if (out > 1) { x /= out; z /= out; }
      nudged.set(v.hipsRest.x + x, clamp(nudged.y + foot.y, Math.min(nudged.y, HIPS_Y - 0.44), Math.max(nudged.y, HIPS_Y + 0.08 + jump)), v.hipsRest.z + z);
    }
    from.copy(J.rSh.position).applyQuaternion(J.spine.quaternion);
    foot.copy(ball3).sub(nudged).applyQuaternion(bodyInv.copy(hips.quaternion).invert()).sub(J.spine.position);
    const short = foot.distanceTo(from) - max * 0.98;
    if (short > 0) {
      footQ.setFromUnitVectors(from.normalize(), foot.normalize());
      const angle = 2 * Math.acos(Math.min(1, footQ.w));
      if (angle > 1e-4) leanTo.slerp(footQ, Math.min(angle, 0.55, short * 3) * meet / angle);
    }
  }
  nudged.sub(hips.position).sub(met.hips);
  if (dt) nudged.clampLength(0, 4 * dt);
  met.hips.add(nudged);
  if (dt) met.lean.rotateTowards(leanTo, 6 * dt);
  else met.lean.copy(leanTo);
  if (met.hips.lengthSq() < 1e-8) met.hips.set(0, 0, 0);
  if (met.lean.w > 0.999999) met.lean.identity();
  hips.position.add(met.hips);
  J.spine.quaternion.premultiply(met.lean);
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
  // five: lo pone choque.js mientras chocan los 5
  const five = over ? v.five : null, won = over && game.last.winner === p.team;
  const lost = over && !won && since > 0.25;
  // Cada punto perdido pasa al gesto que sigue: así no se repite, y los dos de la pareja (que arrancan corridos) no coinciden
  if (lost && !v.sad) v.lament = (v.lament ?? p.id - 1) + 1;
  v.sad = lost;
  let react = null;
  if (five) react = five.after === null ? fiveReaction(five.arm, five.hop) : festejo(five.then, five.after);
  else if (over && since > 0.25 && !struck) {
    react = reaction({
      won, big: Boolean(game.last.info?.game) || game.state === 'match',
      own: v.festejo, seed: won ? p.id + (game.last.info?.game ? 0 : game.pointNo) : v.lament, t: since - 0.25,
    });
  }
  const walking = five?.after === null;

  // ---- Hacia dónde mira ----
  // Corriendo gira el cuerpo hacia donde va, y con el torso sigue mirando la pelota
  const speed = Math.hypot(p.vx, p.vz), run = clamp01(speed / 4);
  const off = speed > 0.3 ? wrap(Math.atan2(p.vx, p.vz) - p.yaw) : 0;
  // Al retroceder de frente no gira de un lado al otro al cruzar los 180°.
  let turn = off * 0.7 * (1 - smooth(1.95, Math.PI, Math.abs(off))) * smooth(1.6, 3.4, speed) * (1 - busy * 0.75);
  turn *= 1 - .93 * smooth(.82, 1.45, Math.abs(off));
  if (walking) turn = 0;   // camina y choca mirando para donde va
  else if (react) turn = wrap((game.last.info?.game || game.state === 'match' ? Math.PI : Math.atan2(-p.x, 0.6)) - p.yaw) * (p.team === 0 ? 1 : 0.4);   // festeja para la cámara
  v.turn = (v.turn ?? 0) + wrap(turn - (v.turn ?? 0)) * ease(react ? 6 : 10);
  v.yaw = snap ? p.yaw : v.yaw + wrap(p.yaw - v.yaw) * ease(12);
  // Lo grabado: cuál va, con cuánto peso (cw) y en qué segundo. Con él el cuerpo mira a la red, como el tenista.
  const clip = trackClip(v, act, p, dt, snap, Boolean(react)), cw = clip.w, recorded = clip.name && !react ? clip.name : null;
  const pose = cw > 0 ? clipPose(clip) : null;
  const support = shotSupport(v, speed, act?.t ?? (clip.past ? clip.t : -1), dt, snap);
  const lower = serving ? 1 : Math.max(busy,cw) * support;
  const hipMix = cw * support;
  let yaw = v.yaw + v.turn;
  if (cw > 0) {
    // Cuánto falta girar, sin que pegue un salto de vuelta entera si la pelota le pasa por detrás
    let off = wrap((p.team === 1 ? Math.PI : 0) - yaw);
    if (v.face !== null && v.face !== undefined) off = v.face + wrap(off - v.face);
    v.face = off;
    yaw += off * cw;
  } else v.face = null;
  v.root.position.set(p.x, 0, p.z);
  v.root.rotation.y = yaw;
  const local = (x, z) => [(x * Math.cos(yaw) - z * Math.sin(yaw)) / scale, (x * Math.sin(yaw) + z * Math.cos(yaw)) / scale];
  const [vx, vz] = local(p.vx, p.vz);
  const lateral = Math.abs(vx) / (Math.hypot(vx, vz) || 1);
  // Ciclos completos por segundo. De costado, pasos más cortos y bajos.
  const shuffle = lateral * run;
  const stride = react ? 0 : smooth(.2, 1.35, speed) * (1 - lower);
  const gait = smooth(1.45, 2.7, vz);
  const defense = defenseStep(v, vx, vz, dt, snap, react ? 0 : 1-lower);
  const { pose: track, weight: dw } = defense;
  const capture = stride * smooth(.35, 1.15, vz) * (1 - smooth(.2, .8, lateral)) * (1-dw);
  const cadence = lerp(.7, 1.08 + .25 * speed + .24 * shuffle, smooth(.1, .9, speed));
  const defensivePace = clamp(speed / (scale * lerp(1.26,2.05,defense.back)), .72, 2.35);
  const pace = react?.step ? 2.4 : lerp(lerp(cadence, defensivePace, dw), clamp(vz / lerp(1.52, 2.04, gait), .78, 2.35), capture);
  const drive = smooth(0, 2.5, vz) * (1 - lateral);
  const sprint = smooth(1.45, 3.8, speed) * drive;
  const duty = .62 - .21 * run + .08 * shuffle - .045 * sprint;
  v.phase += dt * pace;
  const steps = v.steps ??= [new Float32Array(7), new Float32Array(7)];
  if (capture) {
    sampleStep(steps[0], v.phase, gait);
    sampleStep(steps[1], v.phase + .5, gait);
  }
  const beat = (v.phase - duty * .5) * Math.PI * 2;

  // ---- Pose del torso y los brazos ----
  let goal = mix(READY, READY, 0);
  const advance = -Math.sin(beat) * clamp(vz / 1.2, -1, 1);
  const arms = -Math.sin(beat + .6) * run * (1 - .65 * lateral) * clamp(vz / 1.2, -1, 1);
  // La diferencia con la velocidad reciente da el impulso de salida y el freno.
  // En coordenadas de cancha, girar en el lugar no simula una aceleración.
  const inertia = ease(8);
  v.driftX = lerp(v.driftX ?? p.vx, p.vx, inertia);
  v.driftZ = lerp(v.driftZ ?? p.vz, p.vz, inertia);
  const [pushX, pushZ] = local(p.vx - v.driftX, p.vz - v.driftZ);
  const free = react || act ? 0 : 1;
  if (!react) goal.spine[2] -= clamp(vx * 0.025 + free * pushX * .045, -.17, .17) * (1 - busy);
  goal.spine[0] += .08 * run + free * clamp(pushZ * .045, -.12, .12);
  // Los hombros compensan el giro de la pelvis. Al correr se suelta la guardia.
  goal.spine[1] -= stride * arms * .14;
  goal.rSh[0] += stride * sprint * .32;
  goal.lSh[0] += stride * sprint * .44;
  goal.rSh[0] += arms * 0.35; goal.lSh[0] -= arms * 0.75; goal.lEl[0] -= 0.25 * run;
  goal.rSh[0] += capture * (steps[0][5] * .68 - arms * .35);
  goal.lSh[0] += capture * (steps[1][5] + arms * .75);
  goal.spine[1] += capture * (steps[0][4] + stride * arms * .14);
  goal.spine[0] = lerp(goal.spine[0], .21 + track[3]*.55, dw);
  goal.spine[1] = lerp(goal.spine[1], track[2], dw);
  goal.spine[2] = lerp(goal.spine[2], track[4]*.7, dw);
  if (react) goal = mix(goal, react.pose, 1);
  if (walking) { goal.lSh[0] -= arms * 0.6; goal.rSh[0] += arms * 0.3; }
  if (act && !recorded) goal = mix(goal, swingPose(act.kind, act.side, act.t, act.kind === 'golpe' && Math.abs(p.z) < 5), busy);
  if (!react) goal.spine[1] -= clamp(v.turn, -1.1, 1.1) * 0.6;
  // Si se sabe dónde está la pelota, el brazo va de la preparación a la pelota y de ahí a la terminación
  if (act?.at && !recorded) {
    const stage = swingPose(act.kind, act.side, act.t < 0 ? -1 : 1, act.kind === 'golpe' && Math.abs(p.z) < 5);
    for (const j of ['rSh', 'rEl', 'rHand']) goal[j] = goal[j].map((_, i) => READY[j][i] + (stage[j][i] - READY[j][i]) * busy);
  }
  // Preparación entre puntos sin alterar las poses de contacto ni los festejos.
  if (!act && !over && !five && speed < .3 && game?.state === 'serve') {
    const t = game.timer * (2.4 + p.id * .18) + p.id;
    goal.spine[0] += .023 * Math.sin(t);
    goal.rHand[2] += .24 * Math.sin(t * 1.7);
    goal.lEl[0] += .07 * Math.sin(t);
  }
  v.pose ??= goal;
  const quick = ease(act && !recorded && act.t > -BACKSWING && act.t < 0.25 ? 38 : react ? 14 : 13);
  for (const j of JOINTS) for (let i = 0; i < 3; i++) v.pose[j][i] += (goal[j][i] - v.pose[j][i]) * quick;

  // ---- Cadera ----
  // Se agacha para las bajas, se estira hacia las lejanas y salta para los remates altos
  let crouch = 0.075 + 0.03 * run, jump = 0, lungeX = 0, lungeZ = 0;
  const near = act?.at ? smooth(-0.3, -0.02, act.t) * (1 - smooth(0.12, 0.45, act.t)) : 0;
  let reachY = 0;   // con lo grabado: cuánto baja o sube la cadera para llegar
  if (act?.at) {
    const [bx, bz] = local(act.at.x - p.x, act.at.z - p.z), h = act.at.y / scale;
    if (recorded) {   // la cadera se corre lo que falta desde donde el tenista le pegó
      const hit = impactPoint(v, recorded), dx = bx - hit.x, dz = bz - hit.z;
      const k = Math.min(1, MAX_STEP / scale / (Math.hypot(dx, dz) || 1)) * near;
      lungeX = dx * k; lungeZ = dz * k;
      const dy = h - hit.y;
      reachY = (dy < 0 ? Math.max(-0.33, dy * 0.5) : Math.min(0.06, dy * 0.2)) * near;
    } else {
      const far = Math.hypot(bx, bz), go = clamp(far - 0.62, 0, 0.42) * near;
      lungeX = bx / (far || 1) * go; lungeZ = bz / (far || 1) * go;
      crouch = Math.min(0.27, crouch + clamp((0.95 - h) * 0.3, 0, 0.2) * near + go * 0.2);
    }
    const top = clamp(h - 2.05, 0, 0.85), air = 1 - (act.t / (0.18 + 0.22 * top)) ** 2;
    if (air > 0 && h > 2.05) jump = top * air;
  }
  if (react) { crouch = react.crouch ?? 0.04; jump = react.jump ?? 0; }
  // Saltito de espera, justo cuando le pega el rival
  const clock = game?.state === 'rally' && game.ref.hitter !== p.team ? game.hitClock : 1;
  if (clock < 0.3) jump += 0.055 * Math.sin(Math.PI * clock / 0.3) * (1 - busy) * (1 - run);
  const breath = react ? 0 : .008 * Math.sin(v.phase * Math.PI * 2);
  // La cadera baja cuando recibe el peso y sube entre apoyos.
  // Caminando la pelvis pasa por arriba de la pierna de apoyo. Corriendo
  // la rodilla amortigua el peso y la pelvis alcanza su mínimo en ese punto.
  const load = Math.cos(beat);
  const bounce = lerp(.013, -.033, smooth(1.3, 3, speed)) * (1 - .48 * lateral);
  const bob = lerp(breath * (1 - run), bounce * (2 * load * load - 1), stride);
  const transfer = -stride * (.035 - .015 * run) * load;
  const twist = lerp(lerp(stride * (.085 + .055 * run) * advance, steps[0][3], capture), track[1]*.72, dw);
  const tilt = -stride * .052 * load;
  crouch -= stride * (.047 - .027 * run) * (1 - lateral);
  v.crouch = snap ? crouch : v.crouch + (crouch - v.crouch) * ease(16);
  v.lx = snap ? lungeX : (v.lx ?? 0) + (lungeX - (v.lx ?? 0)) * ease(22);
  v.lz = snap ? lungeZ : (v.lz ?? 0) + (lungeZ - (v.lz ?? 0)) * ease(22);
  v.dy = snap ? reachY : (v.dy ?? 0) + (reachY - (v.dy ?? 0)) * ease(22);
  const { hips, joints: J } = v, sp = v.pose.spine;
  hips.position.set(v.hipsRest.x + transfer + (react?.sway ?? 0), HIPS_Y - v.crouch + bob, v.hipsRest.z - 0.05);
  if (capture) {
    const support = Math.max(steps[0][6],steps[1][6]);
    const height = ANKLE - HIP[1] + (THIGH + SHIN) * Math.max(.935 - .035*gait, support);
    hips.position.y = lerp(hips.position.y, height, capture);
  }
  // La toma defensiva tiene un salto lateral. Absorbemos parte de esa
  // altura con las rodillas para que el cambio de lado sea más rasante.
  const airborne = Math.max(0, Math.min(track[6],track[10])-.012);
  hips.position.y = lerp(hips.position.y, ANKLE - HIP[1] + (THIGH+SHIN)*clamp(track[0]+.24*airborne,.755,.94), dw);
  hips.rotation.set(0, sp[1] * .35 + twist, tilt + (react?.sway ?? 0) * .8);
  J.spine.rotation.set(sp[0], sp[1] * .65 - twist, sp[2] - tilt * .65 - clamp(v.lx, -.3, .3) * .5);
  for (const j of ['neck', 'rSh', 'rEl', 'rHand', 'lSh', 'lEl']) J[j].rotation.set(...v.pose[j]);
  if (pose) {
    const leg = THIGH + SHIN, stay = 1 - run;   // corriendo, el cuerpo del tenista no se va de su lugar
    hips.position.x = lerp(hips.position.x, pose.hips.x * leg * stay, hipMix);
    hips.position.y = lerp(hips.position.y, pose.hips.y * leg + ANKLE - HIP[1], hipMix);
    hips.position.z = lerp(hips.position.z, pose.hips.z * leg * stay, hipMix);
    hips.quaternion.slerp(pose.hipsQ, hipMix);
    J.spine.quaternion.slerp(pose.spine, cw);
    // La espalda absorbe parte del giro que la pelvis todavía no puede hacer.
    if (hipMix < cw) {
      bodyInv.copy(hips.quaternion).invert().multiply(pose.hipsQ).multiply(pose.spine);
      J.spine.quaternion.slerp(bodyInv, (cw-hipMix)*.7);
    }
    J.neck.quaternion.slerp(pose.neck, cw);
    J.rSh.quaternion.slerp(pose.rSh, cw);
    J.lSh.quaternion.slerp(pose.lSh, cw);
    J.rEl.quaternion.slerp(shinQ.setFromAxisAngle(xAxis, -pose.rEl), cw);
    J.lEl.quaternion.slerp(shinQ.setFromAxisAngle(xAxis, -pose.lEl), cw);
    J.rHand.quaternion.slerp(v.grip ? pose.wrist : pose.hand, cw);
  }
  hips.position.x += v.lx;
  hips.position.y += v.dy + jump;
  hips.position.z += v.lz;
  liftShoulder(J.rSh, -1, armUp(J.rSh), SHOULDER); liftShoulder(J.lSh, 1, armUp(J.lSh), SHOULDER);

  // Hacia dónde mira la palma: adelante en la derecha, atrás en el revés y el remate, adentro en espera
  const palm = !act || react || recorded ? react?.palm ?? Math.PI / 2 : act.side === 'reves' || act.kind === 'remate' ? Math.PI : 0;
  v.basePalm = snap ? palm : v.basePalm + (palm - v.basePalm) * ease(14);
  v.palm = pose ? lerp(v.basePalm, pose.palm, cw) : v.basePalm;

  // En el impacto, la pala está donde está la pelota
  const volley = act?.kind === 'golpe' && Math.abs(p.z) < 5;
  const release = volley || act?.kind === 'dejada' ? 0.13 : 0.16;
  let meet = act?.at && busy ? (act.t < 0 ? clamp01(1 + act.t / BACKSWING) ** 2 : 1 - smooth(0, release, act.t)) : 0;
  let at = act?.at, keepGesture = recorded;   // el golpe grabado al que corresponde la corrección
  // La pala atraviesa el punto de impacto y sale hacia la red. La pelota ya
  // salió: no la perseguimos ni modificamos la posición que guardó el juego.
  if (struck && meet && act.t > 0) {
    const reach = act.kind === 'dejada' ? 0.045 : volley ? 0.085 : 0.15;
    const travel = reach * (1 - 0.6 * Math.max(0, swing.heavy ?? 0)) * (1 - (1 - act.t / release) ** 3);   // si venía fuerte, la pala cede
    const lift = act.kind === 'remate' ? -0.7 : act.kind === 'globo' ? 0.85 : 0.22;
    // En el fondo el brazo termina cruzando el cuerpo. La volea es corta.
    const across = act.kind === 'golpe' && !volley ? (act.side === 'reves' ? -.55 : .55) : 0;
    const advance = p.team === 1 ? -travel : travel;
    at = { x: struck.x + across * advance * smooth(0, .1, act.t), y: struck.y + travel * lift, z: struck.z + advance };
  }
  // Si venía con lo grabado y el aviso del golpe desaparece de repente, la corrección se suelta de a poco
  v.met ??= { k: 0, at: { x: 0, y: 0, z: 0 }, recorded: null, hips: new THREE.Vector3(), lean: new THREE.Quaternion(), turn: null, bend: new THREE.Quaternion() };
  const met = v.met;
  if (snap) { met.k = 0; met.hips.set(0, 0, 0); met.lean.identity(); }
  const impact = Boolean(struck) && act.t < 0.02;   // en el cuadro del impacto la pala tiene que estar sí o sí
  if ((recorded || cw > 0) && !impact && !snap) meet = Math.min(meet, met.k + dt * 12);   // si el aviso llega tarde, sin tirón
  if (at && (recorded || cw > 0) && meet > 0 && (struck || meet >= met.k - dt * 10)) {
    met.k = meet; met.recorded = keepGesture; met.at.x = at.x; met.at.y = at.y; met.at.z = at.z;
  } else if (met.k > 0) {
    met.k = Math.max(0, met.k - dt * 10);
    if (met.k > meet) { meet = met.k; at = met.at; keepGesture = met.recorded; }
  }
  reachBall(v, at, (keepGesture || cw > 0) ? meet : 0, local, p, scale, jump, snap || impact ? 0 : dt);

  // ---- Piernas ----
  const moving = Math.max(smooth(.15, .95, speed), react?.step ?? 0);
  const length = moving * duty / pace / 2;
  const clearance = .045 + run * (.05 + .105 * drive - .03 * lateral);
  const stance = act ? lower * (1 - run * 0.8) : 0;
  const forward = act?.side === 'reves' ? -1 : 1;   // de derecha va adelante el pie izquierdo; de revés, el derecho
  const planted = hipMix * (1 - smooth(.4, 2.8, speed));
  // El pie que adelanta se desprende y vuelve a apoyar antes del impacto.
  // En el remate la altura ya la resuelve el salto.
  const lastStep = act?.at && act.kind !== 'remate' && !react
    ? smooth(-.31,-.19,act.t) * (1-smooth(-.19,-.055,act.t)) * v.approach : 0;
  quat.copy(hips.quaternion).invert();
  for (const s of [-1, 1]) {
    const phase = v.phase + (s < 0 ? 0 : .5);
    const [go, up, roll] = footstep(phase, duty);
    const swingTime = (phase - Math.floor(phase) - duty) / (1 - duty);
    // Al despegar, la punta es lo último que deja el piso. Evitamos
    // estirar ambas rodillas a la vez durante la fase aérea.
    const toeOff = stride * drive * smooth(.68 * duty, duty, phase % 1)
      * (1 - smooth(0, .32, swingTime));
    const wide = 0.21 - 0.09 * run * (1 - lateral) + 0.05 * stance;
    // En el paso lateral el pie de atrás se acerca al otro sin cruzarlo.
    // El de adelante no se abre más allá de una zancada cómoda.
    const sideStep = clamp(s * vx * length * go, .09 - wide, .4 - .22 * shuffle);
    const lead = 0.1 + 1.15 * smooth(0, 0.08, v.lx * s);
    vec.set(
      s * (wide + sideStep) + v.lx * lead,
      ANKLE + clearance * up * moving + jump * .92 + .048 * toeOff,
      clamp(vz * length * go, -0.5, 0.5) + s * forward * 0.17 * stance + v.lz * (s * forward > 0 ? 1.2 : 0.1) - 0.02,
    );
    const n = s < 0 ? 0 : 1, k = s < 0 ? 'r' : 'l', rec = pose?.feet[n];
    if (rec && planted > 0) {   // el pie va hacia donde lo puso el tenista, corrido lo mismo que la cadera
      const size = THIGH + SHIN;
      const step = smooth(0.12, 0.36, s * v.lx) * near;
      const rise = Math.max(0, rec.at.y) * size * 0.5 * (1 - step);
      foot.set(
        rec.at.x * size + v.lx * (0.45 + 0.55 * smooth(-0.08, 0.08, v.lx * s)),
        ANKLE + rise + jump * 0.92,
        rec.at.z * size + v.lz * (0.45 + 0.55 * smooth(-0.15, 0.15, rec.at.z * Math.sign(v.lz))),
      );
      // En una pelota abierta da un paso hacia afuera en vez de inclinarse
      // con los dos pies juntos. El otro pie acompaña el giro de la cadera.
      foot.x = lerp(foot.x, s * Math.max(s * foot.x, s * hips.position.x + 0.23), step);
      foot.z = lerp(foot.z, hips.position.z + 0.08, step);
      vec.lerp(foot, planted);
    }
    const base = 5+4*n, size = THIGH+SHIN;
    if (dw) {
      vec.x = lerp(vec.x, s*clamp(s*track[base],.11,.47)*size, dw);
      vec.y = lerp(vec.y, ANKLE+Math.max(0,track[base+1]-.012-.72*airborne)*size, dw);
      vec.z = lerp(vec.z, hips.position.z+track[base+2]*size, dw);
    }
    if (lastStep && s===forward && !jump) {
      vec.y = Math.max(vec.y, ANKLE + .055 * lastStep);
    }
    // Mientras apoya, conservamos la huella en la cancha. Al frenar o
    // cambiar de dirección soltamos el apoyo antes de estirar la pierna.
    if (snap || vec.y > ANKLE+.012 || jump > 0 || react || speed < 0.3 || planted > 0.5) v.supports[n] = null;
    else {
      const mark = v.supports[n] ??= vec.clone().multiplyScalar(scale).applyQuaternion(v.root.quaternion).add(v.root.position);
      const [x, z] = local(mark.x - p.x, mark.z - p.z);
      const drift = Math.hypot(x - vec.x, z - vec.z);
      const lock = (1 - smooth(0.04, 0.18, drift)) * (1 - lower) * moving;
      vec.x = lerp(vec.x, x, lock);
      vec.z = lerp(vec.z, z, lock);
      if (drift > 0.18) v.supports[n] = null;
    }
    // Si no alcanza a apoyar, acercá el tobillo a la vertical de su cadera.
    if (jump < 0.04 && !react && vec.y < ANKLE + 0.06) {
      foot.set(s * HIP[0], HIP[1], 0).applyQuaternion(hips.quaternion).add(hips.position);
      const radius = Math.sqrt(Math.max(0.12 ** 2, ((THIGH + SHIN) * 0.995) ** 2 - (foot.y - vec.y) ** 2));
      const span = Math.hypot(vec.x - foot.x, vec.z - foot.z);
      if (span > radius) {
        const k = (1 - radius / span) * (1 - smooth(ANKLE, ANKLE + 0.06, vec.y)) * (1 - smooth(0, 0.04, jump));
        vec.x = lerp(vec.x, foot.x, k);
        vec.z = lerp(vec.z, foot.z, k);
      }
    }
    vec.sub(hips.position).applyQuaternion(quat);
    vec.x -= HIP[0] * s; vec.y -= HIP[1];
    // En vuelo guiamos el muslo y la rodilla. El talón se recoge detrás
    // antes de que la tibia se despliegue. En apoyo sigue mandando la huella.
    if (swingTime > 0 && stride && drive && !jump && capture < 1) {
      const bend = swingTime * (1 - swingTime);
      const weight = stride * drive * smooth(0, .16, bend) * (1-dw);
      const thigh = lerp(.12, -.57 - .42 * sprint, smooth(.06, .78, swingTime));
      const knee = .28 + (.8 + .79 * sprint) * Math.sin(Math.PI * (swingTime + .55 * bend));
      vec.z = lerp(vec.z, -THIGH * Math.sin(thigh) - SHIN * Math.sin(thigh + knee), weight);
      const height = -THIGH * Math.cos(thigh) - SHIN * Math.cos(thigh + knee);
      vec.y = lerp(vec.y, Math.max(vec.y, height), weight);
    }
    const step = steps[n];
    const mocap = capture * (1 - smooth(0, .05, jump));
    if (mocap) {
      const thigh = step[0], shin = thigh + step[1];
      const forward = -THIGH * Math.sin(thigh) - SHIN * Math.sin(shin);
      const floor = ANKLE - hips.position.y - HIP[1] + .14 * Math.max(0, step[2]);
      const down = -THIGH * Math.cos(thigh) - SHIN * Math.cos(shin);
      vec.y = lerp(vec.y, Math.max(down, floor), mocap);
      vec.z = lerp(vec.z, forward, mocap);
    }
    const leg = bendLeg(vec, THIGH, SHIN);
    J[k + 'Hip'].rotation.set(leg.x, 0, leg.z);
    J[k + 'Knee'].rotation.set(leg.mid, 0, 0);
    if (rec) {   // con lo grabado el muslo puede girar sobre sí mismo, para que la rodilla apunte como la del tenista
      pole2.set(0, 0, 1).applyQuaternion(hips.quaternion).lerp(rec.knee, planted);
      foot.copy(vec).applyQuaternion(hips.quaternion);
      solveLeg(foot, pole2, THIGH, SHIN, thighQ, shinQ);
      J[k + 'Hip'].quaternion.slerp(bodyInv.copy(hips.quaternion).invert().multiply(thighQ), hipMix);
      J[k + 'Knee'].quaternion.slerp(shinQ, hipMix);
    }
    // El pie queda paralelo al piso; en el aire apunta un poco hacia abajo
    quat2.copy(hips.quaternion).multiply(J[k + 'Hip'].quaternion).multiply(J[k + 'Knee'].quaternion).invert();
    const pitch = .28 * toeOff + roll * moving * (.16 + .67 * drive) + .45 * smooth(.02, .15, jump);
    const recordedPitch = clamp(track[base+3]*.65,-.24,Math.max(0,track[base+1]-.72*airborne)*4);
    footQ.setFromEuler(euler.set(lerp(lerp(pitch, step[2] * .8, mocap), recordedPitch, dw), s * (.25 * (1 - run) + .13 * shuffle), 0));
    if (rec && planted > 0) {   // apoyado apunta como el del tenista pero sin inclinarse; levantado, igual que el suyo
      bodyInv.slerpQuaternions(rec.flat, rec.q, smooth(0.05, 0.25, rec.at.y));
      footQ.slerp(bodyInv, planted);
    }
    v[k + 'Foot'].quaternion.copy(quat2).multiply(footQ);
  }

  // ---- Cabeza ----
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

  if (!meet) met.turn = null;
  if (meet > 0 && keepGesture) meetRecorded(v, at, meet, keepGesture, p.team, snap ? 0 : dt);
  else if (meet > 0) {
    J.spine.worldToLocal(vec.set(at.x, at.y, at.z));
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
  // Ajuste breve de la gorra entre puntos. Soltar la pala sólo con la mano libre.
  const adjust = v.cap && !act && !react && game?.state==='serve' && speed<.3 && !game.serveAim
    ? smooth(.3,.62,game.timer)*(1-smooth(.84,1.18,game.timer)) : 0;
  const hold = adjust ? 1-adjust : react ? 0 : serving ? 1 : recorded || (!act && clip.w > 0) ? 1 - clip.w : act ? Math.max(1 - busy, act.side === 'reves' && act.kind === 'golpe' ? 1 - smooth(-0.2, -0.08, act.t) : 0) : 1;
  v.hold = snap ? hold : v.hold + (hold - v.hold) * ease(14);
  const w = v.hold * (1 - 0.8 * run * (serving ? 0 : 1));
  if (w > 0.02) {
    J.rSh.updateMatrixWorld(true);
    if (serving) vec.set(ball.x, ball.y - 0.05, ball.z); else J.rHand.localToWorld(vec.set(0, -0.2, 0));
    J.spine.worldToLocal(vec).sub(J.lSh.position);
    aimArm(J.lSh, J.lEl, vec, UPPER, FORE + 0.06, 1, w);
  }
  // Las manos de los gestos (cabeza, cintura, pecho) y el choque los 5
  const handTurn = poseHands(v, adjust ? {l:{at:'cabeza',k:adjust}} : react, five);
  const wrist = five?.after === null ? WRIST * five.raise : 0.3 * (react?.l?.at === 'cabeza' ? react.l.k : 0);
  for (const sh of [J.lSh, J.rSh]) { sh.position.z += react?.hunch ?? 0; sh.position.y -= react?.drop ?? 0; }
  // La cara y el puño cerrado del festejo contra el pecho (sólo los tiene el modelo de Fer; ver model.js)
  const fist = react?.l?.at === 'pecho' ? react.l.k : 0;
  v.fist = snap ? fist : (v.fist ?? 0) + (fist - (v.fist ?? 0)) * ease(14);
  v.setFestejo?.(v.fist, v.fist);
  v.settle(v);
  twistHand(v, 'l', handTurn, wrist);
}

const WRIST = 0.75;
const hung = new THREE.Quaternion(), side1 = onSide(-1);
// La pala cuelga al costado, hacia afuera y un poco hacia atrás. Dobla la muñeca, así que va antes de medir la mano.
function hangPaddle(v) {
  const { joints: J } = v;
  J.spine.getWorldQuaternion(chain);
  toward.set(-0.5, -1, -0.15).normalize().applyQuaternion(chain);
  J.rEl.updateWorldMatrix(true, false);
  toward.applyQuaternion(J.rEl.getWorldQuaternion(turned).invert());
  J.rHand.quaternion.setFromUnitVectors(normal.set(0, -1, 0), toward);
  J.rHand.updateWorldMatrix(false, true);
}
function hang(v, h, want) {
  hangPaddle(v);
  side1(v, h, want);
}
const handAt = new THREE.Vector3(), handTo = new THREE.Vector3(), normal = new THREE.Vector3(), toward = new THREE.Vector3(), turned = new THREE.Quaternion(), chain = new THREE.Quaternion();
// Devuelve cuánto hay que girar la mano izquierda. WRIST: la muñeca hacia atrás al chocar los 5, así pega la palma y no los dedos
function poseHands(v, react, five) {
  const { joints: J } = v, l = react?.l, r = react?.r;
  if (five?.raise > 0 && five.after === null) {
    v.root.updateMatrixWorld(true);
    return placeHand(v, 'l', five.at, five.normal, [0.45, -1, 0.7], five.raise, WRIST, behind(five.normal));
  }
  if (!l && !r && !react?.lFront) return 0;
  v.root.updateMatrixWorld(true);
  const body = bodyOf(v), spine = J.spine.getWorldQuaternion(chain);
  const fromSpine = (x, y, z) => J.spine.localToWorld(handAt.set(x, y, z));
  let turn = 0;
  if (l?.at === 'cabeza') {
    toward.set(0.8, 0.55, 0.12).normalize();
    J.neck.localToWorld(headPoint(v, toward, handTo).addScaledVector(toward, 0.012));
    normal.copy(toward).negate().applyQuaternion(J.neck.getWorldQuaternion(turned));
    turn = placeHand(v, 'l', handTo, normal, [1, 0.15, 0.35], l.k, 0.3);
  } else if (l?.at === 'pecho') {
    // Entra de golpe desde adelante y abajo, y queda temblando
    const out = 1 - l.pull;
    // Al medio y despegado del pecho: visto de frente no tiene que tapar el bretel de la musculosa
    handTo.copy(fromSpine(0.005 + 0.15 * out + 0.008 * l.shake, body.chestY + 0.1 - 0.2 * out + 0.012 * l.shake, body.chest + 0.11 + 0.12 * out));
    normal.set(-0.5, -0.1, -0.85).normalize().applyQuaternion(spine);
    turn = placeHand(v, 'l', handTo, normal, [0.65, -1, -0.1], l.k);
  } else if (l?.at === 'cintura') {
    handTo.copy(fromSpine(body.waist, body.waistY, 0.015));
    normal.set(-1, -0.15, 0).normalize().applyQuaternion(spine);
    turn = placeHand(v, 'l', handTo, normal, [1, -0.3, -0.45], l.k, 0, onSide(1));
  } else if (react.lFront) {
    turn = 1.5 * react.lFront;
  }
  if (r?.at === 'cintura') {
    handTo.copy(fromSpine(-body.waist, body.waistY + 0.015, -0.01));
    hung.copy(J.rHand.quaternion);
    placeHand(v, 'r', handTo, null, [1, -0.3, -0.45], r.k, 0, hang);
    hangPaddle(v);
    J.rHand.quaternion.copy(hung.slerp(J.rHand.quaternion, r.k));
  }
  return turn;
}
