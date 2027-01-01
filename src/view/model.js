// Personajes modelados en Blender (tools/blender): se leen de modelos/<id>.bin y se mueven con las mismas
// animaciones que los demás. Si el archivo no está o no carga, el jugador usa el modelo de character.js.
//
// Hay dos versiones de cada uno: la detallada para la compu y <id>-liviano.bin para el celular.
// El archivo lo arma tools/blender/empaquetar.mjs: un encabezado con las medidas y los datos comprimidos con gzip.
// Puede traer además las formas del festejo (cara y puño, ver tools/blender/festejo.py): se prenden con setFestejo.
import * as THREE from 'three';
import { racket } from './character.js';

const SPINE = 0.04, HIP_DROP = 0.05;   // de la cadera a la espalda y a las piernas, igual que en character.js
const models = new Map();

// Baja los modelos de esos jugadores. Nunca falla: el que no se pudo leer queda afuera y usa el sencillo.
export async function loadModels(players, { light = false, base = '' } = {}) {
  await Promise.all(players.map(p => p.look.model).filter(id => id && models.get(id)?.light !== light).map(async id => {
    try {
      const res = await fetch(`${base}modelos/${id}${light ? '-liviano' : ''}.bin`, { signal: AbortSignal.timeout(40000) });
      if (!res.ok) throw new Error(`respuesta ${res.status}`);
      const model=await read(await res.arrayBuffer());
      models.set(id, {...model,light});
    } catch (e) {
      console.warn(`No se pudo cargar el modelo de ${id}: se usa el sencillo.`, e.message);
    }
  }));
}
export const hasModel = id => models.has(id);

async function read(buffer) {
  const text = (from, n) => new TextDecoder().decode(new Uint8Array(buffer, from, n));
  if (text(0, 4) !== 'PPM2') throw new Error('formato desconocido');
  const size = new DataView(buffer).getUint32(4, true), info = JSON.parse(text(8, size)), n = info.vertices;
  const zip = new Blob([new Uint8Array(buffer, 8 + size)]).stream().pipeThrough(new DecompressionStream('gzip'));
  const data = new Uint8Array(await new Response(zip).arrayBuffer());
  const M = info.morfados ?? 0, names = info.morfos ?? [];
  if (data.length !== n * 35 + info.indices * 3 + M * (3 + names.length * 12)) throw new Error('archivo incompleto');

  // Cada columna viene como diferencias con el valor anterior, en capas de bytes (ver empaquetar.mjs)
  let at = 0;
  const column = (bytes, put) => {
    for (let i = 0, v = 0; i < n; i++) {
      const d = data[at + i] | (bytes > 1 ? data[at + n + i] << 8 : 0);
      put(i, v += (d >>> 1) ^ -(d & 1));
    }
    at += n * bytes;
  };
  const pos = new Float32Array(n * 3), nor = new Int8Array(n * 4), tint = new Uint16Array(n * 4), bones = new Uint8Array(n * 4), weights = new Uint8Array(n * 4);
  const step = info.span / info.pasos;
  for (let k = 0; k < 3; k++) column(2, (i, v) => { pos[i * 3 + k] = info.min[k] + v * step; });
  for (let k = 0; k < 3; k++) column(1, (i, v) => { nor[i * 4 + k] = Math.max(-127, Math.min(127, v * 4)); });
  for (let k = 0; k < 3; k++) column(2, (i, v) => { tint[i * 4 + k] = Math.round((v / 255) ** 2 * 65535); });
  column(2, (i, v) => { tint[i * 4 + 3] = v << 8; });
  column(2, (i, v) => { tint[i * 4 + 3] |= v; });
  for (let k = 0; k < 4; k++) column(2, (i, v) => { bones[i * 4 + k] = v; });
  for (let k = 0; k < 4; k++) column(2, (i, v) => { weights[i * 4 + k] = v; });
  const m = info.indices, index = new Uint32Array(m);
  for (let i = 0, top = 0; i < m; i++) {
    const d = data[at + i] | data[at + m + i] << 8 | data[at + 2 * m + i] << 16;
    index[i] = top - d;
    if (!d) top++;
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('tint', new THREE.BufferAttribute(tint, 4, true));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(bones, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4, true));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.userData.shared = true;   // la usan todas las copias del jugador: no se borra con una
  if (!M) return { info, geometry: g };
  at += 3 * m;
  return { info, ...splitFace(g, readMorphs(data.subarray(at), M, names.length, info.pasoMorfo)) };
}

// Las formas del festejo: qué vértices cambian y, para cada forma, cuánto se corren ellos y sus normales
function readMorphs(data, M, count, step) {
  let at = 0;
  const column = (bytes, put) => {
    for (let i = 0, v = 0; i < M; i++) {
      let d = 0;
      for (let b = 0; b < bytes; b++) d |= data[at + b * M + i] << (8 * b);
      put(i, v += (d >>> 1) ^ -(d & 1));
    }
    at += M * bytes;
  };
  const vertex = new Uint32Array(M);
  column(3, (i, v) => { vertex[i] = v; });
  const shapes = Array.from({ length: count }, () => {
    const pos = new Float32Array(M * 3), nor = new Float32Array(M * 3);
    for (let k = 0; k < 3; k++) column(2, (i, v) => { pos[i * 3 + k] = v * step; });
    for (let k = 0; k < 3; k++) column(2, (i, v) => { nor[i * 3 + k] = v * 4 / 127; });
    return { pos, nor };
  });
  return { vertex, shapes };
}

// Separa los triángulos que cambian en el festejo en una malla chica, la única con formas. El resto queda como en
// cualquier personaje: así la tarjeta de video no paga de más por todo el cuerpo.
function splitFace(g, { vertex, shapes }) {
  const where = new Int32Array(g.attributes.position.count).fill(-1);
  vertex.forEach((v, i) => { where[v] = i; });
  const index = g.index.array, body = [], face = [], used = new Map();
  for (let i = 0; i < index.length; i += 3) {
    const tri = [index[i], index[i + 1], index[i + 2]];
    if (!tri.some(v => where[v] >= 0)) body.push(...tri);
    else for (const v of tri) {
      if (!used.has(v)) used.set(v, used.size);
      face.push(used.get(v));
    }
  }
  const part = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(g.attributes)) {
    const array = new a.array.constructor(used.size * a.itemSize);
    for (const [v, j] of used) array.set(a.array.subarray(v * a.itemSize, (v + 1) * a.itemSize), j * a.itemSize);
    part.setAttribute(name, new THREE.BufferAttribute(array, a.itemSize, a.normalized));
  }
  part.setIndex(new THREE.BufferAttribute(new Uint32Array(face), 1));
  for (const [name, key] of [['position', 'pos'], ['normal', 'nor']]) {
    part.morphAttributes[name] = shapes.map(shape => {
      const array = new Float32Array(used.size * 3);
      for (const [v, j] of used) if (where[v] >= 0) array.set(shape[key].subarray(where[v] * 3, where[v] * 3 + 3), j * 3);
      return new THREE.BufferAttribute(array, 3);
    });
  }
  part.morphTargetsRelative = true;
  part.userData.shared = true;
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(body), 1));
  return { geometry: g, face: part };
}

// Un solo material para todo: el color y el brillo vienen en cada punto.
// La remera (1), sus vivos (2) y el short (3) toman el color que se elige al crear al jugador; la red de la gorra (4) se dibuja acá.
// heather: tela jaspeada, con hilos claros y oscuros (0 lisa, 1 bien marcada).
function material(kit, heather) {
  const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide });
  m.onBeforeCompile = sh => {
    sh.uniforms.kit = { value: kit };
    sh.uniforms.heather = { value: heather };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 tint;
        uniform vec3 kit[3];
        varying vec3 vTint;
        varying vec2 vKind;
        varying vec3 vRest;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float code = floor(tint.w * 65535.0 + 0.5), kind = floor(code / 256.0);
        vKind = vec2(kind, (code - kind * 256.0) / 255.0);
        vTint = kind == 1.0 ? kit[0] : kind == 2.0 ? kit[1] : kind == 3.0 ? kit[2] : tint.rgb;
        vRest = position;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vTint;
        varying vec2 vKind;
        varying vec3 vRest;
        uniform float heather;
        float hash(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float noise(vec3 p) {
          vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          vec4 a = vec4(hash(i), hash(i + vec3(1, 0, 0)), hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)));
          vec4 b = vec4(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)));
          vec4 m = mix(a, b, f.z);
          return mix(mix(m.x, m.y, f.x), mix(m.z, m.w, f.x), f.y);
        }`)
      .replace('#include <color_fragment>', `diffuseColor.rgb = vTint;
        if (heather > 0.0 && vKind.x > 0.5 && vKind.x < 1.5) {
          vec3 q = vRest * vec3(90.0, 480.0, 90.0);
          float thread = smoothstep(0.3, 0.7, noise(q + 40.0)) - 0.5, near = 1.0 - smoothstep(0.5, 1.8, fwidth(q.y));   // de lejos se ve lisa
          diffuseColor.rgb *= 1.0 + 0.5 * heather * thread * near;
        }
        if (vKind.x > 3.5) {
          vec2 grid = vec2(atan(vRest.x, 0.04 - vRest.z) * 34.0, vRest.y * 260.0);
          float hole = 1.0 - smoothstep(0.26, 0.38, length(fract(grid) - 0.5)), far = smoothstep(0.35, 0.9, max(fwidth(grid.y), fwidth(vRest.x) * 260.0));
          diffuseColor.rgb = mix(vec3(0.012), vec3(0.16, 0.075, 0.045), mix(hole, 0.3, far));
        }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vKind.y;');
  };
  m.customProgramCacheKey = () => 'modelo';
  return m;
}

const vec = a => new THREE.Vector3(...a);
const toward = (y, z) => {   // giro con el eje y dado y el z lo más cerca posible del pedido
  const Y = y.clone().normalize(), Z = z.clone().addScaledVector(Y, -z.dot(Y)).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(Y, Z), Y, Z));
};
const none = new THREE.Quaternion(), swing = new THREE.Quaternion(), twist = new THREE.Quaternion(), dir = new THREE.Vector3();
const near = q => (q.w < 0 ? q.set(-q.x, -q.y, -q.z, -q.w) : q);

// Devuelve lo mismo que makeCharacter
export function makeFromModel(look, gear = {}) {
  const { info, geometry, face } = models.get(look.model);
  const bone = (parent, x, y, z) => { const b = new THREE.Bone(); b.position.set(x, y, z); parent?.add(b); return b; };
  const { L, R } = info.lados, hz = L.cadera[2];
  const len = (a, b) => vec(a).distanceTo(vec(b));
  const dims = {
    HIPS_Y: L.cadera[1] + HIP_DROP, HIP: [L.cadera[0], -HIP_DROP], THIGH: len(L.cadera, L.rodilla), SHIN: len(L.rodilla, L.tobillo), ANKLE: L.tobillo[1],
    UPPER: len(L.hombro, L.codo), FORE: len(L.codo, L.muneca),
  };
  const sy = dims.HIPS_Y + SPINE;
  dims.SHOULDER = [L.hombro[0], L.hombro[1] - sy, L.hombro[2] - hz];

  // ---- Esqueleto, en la pose en que se modeló ----
  const hips = bone(null, 0, dims.HIPS_Y, hz), waist = bone(hips, 0, SPINE, 0), spine = bone(hips, 0, SPINE, 0);
  const n = [0, info.cuello[1] - sy, info.cuello[2] - hz], neckHalf = bone(spine, ...n), neck = bone(spine, ...n);
  const byName = { cadera: hips, cintura: waist, torso: spine, cuello: neckHalf, cabeza: neck };
  const arm = (d, k, s) => {
    const [x, y, z] = dims.SHOULDER, u = vec(d.codo).sub(vec(d.hombro)).normalize(), f = vec(d.muneca).sub(vec(d.codo)).normalize();
    const collar = bone(spine, d.clavicula[0], d.clavicula[1] - sy, d.clavicula[2] - hz);
    const [cap1, cap2, sh] = [0, 1, 2].map(() => bone(spine, x * s, y, z));
    const rest = toward(u.clone().negate(), f);
    for (const b of [cap1, cap2, sh]) b.quaternion.copy(rest);
    const el = bone(sh, 0, -dims.UPPER, 0);
    el.rotation.x = -u.angleTo(f);
    const turn1 = bone(el, 0, 0, 0), turn2 = bone(el, 0, 0, 0), hand = bone(el, 0, -dims.FORE, 0), palm = bone(hand, 0, 0, 0);
    const p = vec(d.palma).applyQuaternion(rest.clone().multiply(el.quaternion).invert()), open = Math.atan2(p.x, p.z);   // hacia dónde mira la palma
    for (const b of [turn1, turn2, palm]) b.rotation.y = open;
    Object.assign(byName, { [`clavicula${k}`]: collar, [`hombro1${k}`]: cap1, [`hombro2${k}`]: cap2, [`brazo${k}`]: sh, [`antebrazo${k}`]: el, [`giro1${k}`]: turn1, [`giro2${k}`]: turn2, [`mano${k}`]: palm });
    return { collar, cap1, cap2, sh, el, turn1, turn2, hand, palm, open, rest, back: rest.clone().invert(), axis: u, out: sh.position.clone().sub(collar.position).normalize() };
  };
  const front = new THREE.Vector3(0, 0, 1);
  const leg = (d, k, s) => {
    const hip = bone(hips, dims.HIP[0] * s, dims.HIP[1], 0), knee = bone(hip, 0, -dims.THIGH, 0), foot = bone(knee, 0, -dims.SHIN, 0);
    const a = toward(vec(d.cadera).sub(vec(d.rodilla)), front), b = toward(vec(d.rodilla).sub(vec(d.tobillo)), front);
    hip.quaternion.copy(a); knee.quaternion.copy(a).invert().multiply(b); foot.quaternion.copy(b).invert();
    Object.assign(byName, { [`muslo${k}`]: hip, [`pierna${k}`]: knee, [`pie${k}`]: foot });
    return { hip, knee, foot };
  };
  const r = arm(R, 'R', -1), l = arm(L, 'L', 1), rl = leg(R, 'R', -1), ll = leg(L, 'L', 1);

  // ---- Malla ----
  const root = new THREE.Group();
  root.add(hips);
  root.updateMatrixWorld(true);
  const shirt = new THREE.Color(look.shirt), trim = look.trim !== undefined ? new THREE.Color(look.trim) : shirt.clone().multiplyScalar(0.45);
  const kit = [shirt, trim, new THREE.Color(look.shorts ?? gear.shorts ?? 0x1b2130)];
  const mesh = new THREE.SkinnedMesh(geometry, material(kit, look.heather ?? 0));
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  root.add(mesh);
  mesh.bind(new THREE.Skeleton(info.huesos.map(k => byName[k])));

  // La cara y la mano del festejo: otra malla sobre el mismo esqueleto, con su material (mismo aspecto, con formas)
  let setFestejo;
  if (face) {
    const part = new THREE.SkinnedMesh(face, material(kit, look.heather ?? 0));
    part.castShadow = part.receiveShadow = true;
    part.frustumCulled = false;
    root.add(part);
    part.bind(mesh.skeleton, mesh.bindMatrix);
    // cara y puno: de 0 (como siempre) a 1 (del todo)
    setFestejo = (cara, puno) => info.morfos.forEach((name, i) => { part.morphTargetInfluences[i] = name === 'cara' ? cara : puno; });
  }

  // La pala va en la palma: gira con ella
  const grip = racket(look.racket ?? 0xd4ff3f), hold = r.palm.worldToLocal(vec(info.agarre));
  grip.position.set(hold.x, 0, hold.z);
  r.palm.add(grip);

  const head = new THREE.Object3D();   // centro de la cabeza, para el cartelito
  head.position.y = 0.09;
  neck.add(head);

  // Reparte cada giro entre los huesos intermedios. Llamar después de mover el cuerpo.
  // v.palm: hacia dónde mira la palma derecha (0 adelante, PI/2 adentro, PI atrás), con el brazo colgando
  const settle = v => {
    waist.quaternion.slerpQuaternions(none, near(spine.quaternion), 0.5);
    neckHalf.quaternion.slerpQuaternions(none, near(neck.quaternion), 0.5);
    for (const a of [r, l]) {
      for (const cap of [a.cap1, a.cap2]) cap.position.copy(a.sh.position);
      a.collar.quaternion.setFromUnitVectors(a.out, dir.copy(a.sh.position).sub(a.collar.position).normalize());
      swing.setFromUnitVectors(a.axis, dir.set(0, -1, 0).applyQuaternion(a.sh.quaternion));
      twist.copy(swing).invert().multiply(a.sh.quaternion).multiply(a.back);
      near(twist);
      a.cap1.quaternion.slerpQuaternions(none, twist, 0.2).premultiply(swing).multiply(a.rest);
      a.cap2.quaternion.slerpQuaternions(none, twist, 0.6).premultiply(swing).multiply(a.rest);
      const open = a === r ? v.palm ?? Math.PI / 2 : a.open;
      a.turn1.rotation.y = a.open + (open - a.open) * 0.4;
      a.turn2.rotation.y = a.open + (open - a.open) * 0.8;
      a.palm.rotation.y = open;
    }
  };
  const joints = { spine, neck, rSh: r.sh, rEl: r.el, rHand: r.hand, lSh: l.sh, lEl: l.el, rHip: rl.hip, rKnee: rl.knee, lHip: ll.hip, lKnee: ll.knee };
  return { root, hips, head, joints, rFoot: rl.foot, lFoot: ll.foot, triangles: info.indices / 3, dims, modelHeight: info.alto, settle, grip, setFestejo };
}
