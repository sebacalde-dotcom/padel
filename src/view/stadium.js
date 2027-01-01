// El estadio alrededor de la cancha: cielo, piso, tribunas con público, carteles y luces.
// Es sólo decorado. No hay tribuna detrás de tu fondo porque la cámara nunca mira para ahí.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LAMP, glows, nightSky } from './night.js';

const C = {
  apron: '#1b4384', apronDark: '#15366c', cream: 0xe9eef6, brick: 0x1f3f74, brickDark: 0x1a3461,
  step: 0x8f9bb0, seat: 0x2a62b0, steel: 0x3a3f55, wood: 0xb9774a,
};
const SIDE_X = 13, END_Z = 22;          // dónde empiezan las tribunas
const SIDE_ROWS = 11, END_ROWS = 13;
const WALL_H = 1.5;                     // muro de los carteles
const ROW = { rise: 0.45, depth: 0.82 };

const rnd = (() => { let a = 7; return () => (a = (a * 16807) % 2147483647) / 2147483647; })();   // siempre el mismo público
const canvas = (w, h, draw) => {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};
const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

// ambience: 'dia', 'atardecer' o 'noche' · light: versión liviana, para el celular
export function buildStadium(scene, ambience, light) {
  const night = ambience === 'noche';
  const group = new THREE.Group();
  const crowd = new Crowd();
  group.add(night ? nightSky() : sky(SKIES[ambience]), ground());
  // Tribunas: dos laterales y la del fondo rival
  const length = END_Z + 15;
  for (const s of [-1, 1]) {
    const side = stand(length, SIDE_ROWS, crowd, s, night);
    side.position.set(s * SIDE_X, 0, (END_Z - 15) / 2);
    side.rotation.y = s * Math.PI / 2;
    group.add(side);
  }
  const end = stand(SIDE_X * 2, END_ROWS, crowd, 0, night);
  end.position.set(0, 0, END_Z);
  group.add(end);
  group.updateMatrixWorld(true);
  group.add(crowd.build(), corners(ambience), furniture(), bigSign(night));
  if (night) group.add(glows(light));
  scene.add(group);
  const dispose = () => {
    scene.remove(group);
    group.traverse(o => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); if (o.isInstancedMesh) o.dispose(); });
  };
  return { group, update: (dt) => crowd.update(dt), cheer: (k) => crowd.cheer(k), dispose };
}

// ---------- Cielo y piso ----------
// Colores del cielo (de arriba al horizonte), nubes (verde y azul mínimos, y cuánto se notan) y siluetas lejanas
const SKIES = {
  dia: { sky: [[0, '#1c63bd'], [0.6, '#4a97e0'], [0.85, '#9ccbf0'], [0.97, '#d9ecf8']], cloud: [240, 245, 0.3], far: ['#8fa9c4', '#5f7f88'] },
  atardecer: { sky: [[0, '#274a94'], [0.45, '#6f7fc0'], [0.65, '#d79aa8'], [0.82, '#ffb27c'], [0.96, '#ff8f55']], cloud: [170, 130, 0.2], far: ['#b9727a', '#84506a'] },
};
function sky({ sky, cloud: [green, blue, seen], far }) {
  const tex = canvas(1024, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h * 0.56);
    sky.forEach(([at, color]) => gr.addColorStop(at, color));
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    // Nubes alargadas
    for (let i = 0; i < 26; i++) {
      const x = rnd() * w, y = h * (0.3 + rnd() * 0.17), r = 30 + rnd() * 90;
      g.fillStyle = `rgba(255,${Math.min(255, green + (rnd() * 40 | 0))},${Math.min(255, blue + (rnd() * 40 | 0))},${seen + rnd() * 0.16})`;
      for (const dx of [-w, 0, w]) { g.beginPath(); g.ellipse(x + dx, y, r, 4 + r * 0.07, 0, 0, Math.PI * 2); g.fill(); }
    }
    // Edificios y árboles lejanos
    for (const [color, top, step] of [[far[0], 34, 26], [far[1], 22, 18]]) {
      g.fillStyle = color;
      for (let x = 0; x < w; x += step) g.fillRect(x, h * 0.53 - rnd() * top - 6, step + 1, h);
    }
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(95, 32, 16), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, toneMapped: false }));
  dome.position.y = -4;
  return dome;
}

function ground() {
  const W = SIDE_X * 2, L = END_Z * 2 + 14;
  const tex = canvas(2048, Math.round(2048 * L / W), (g, w, h) => {
    const m = w / W;
    g.fillStyle = C.apron; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) {
      g.fillStyle = rnd() < 0.5 ? 'rgba(200,225,255,0.04)' : 'rgba(0,10,40,0.07)';
      g.fillRect(rnd() * w, rnd() * h, 3, 3);
    }
    // Franja más oscura que rodea la cancha
    g.strokeStyle = C.apronDark; g.lineWidth = 0.9 * m;
    g.strokeRect(w / 2 - 6.6 * m, h / 2 - 11.6 * m, 13.2 * m, 23.2 * m);
    // Publicidad pintada en el piso: detrás del fondo y a los costados. [x, z, ancho] en metros
    for (const [x, z, wide] of [[0, 14.6, 11], [-9, 6.5, 6.4], [9, 6.5, 6.4], [-9, -5.5, 6.4], [9, -5.5, 6.4]]) {
      const k = wide * m / LOGO_W;
      g.save(); g.globalAlpha = x ? 0.7 : 0.3;
      g.translate(w / 2 + x * m - LOGO_W * k / 2, h / 2 - z * m); g.scale(k, k * 1.5);   // estirado: en perspectiva se ve normal
      seventeen(g, '#ffffff'); g.restore();
    }
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, L), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 }));
  // La cámara mira hacia +z, con -x a la derecha: se gira para que el texto se lea derecho
  floor.rotation.set(-Math.PI / 2, 0, Math.PI);
  floor.position.y = -0.02;
  floor.receiveShadow = true;
  const around = new THREE.Mesh(new THREE.CircleGeometry(95, 40), new THREE.MeshStandardMaterial({ color: 0x3a4d70, roughness: 1 }));
  around.rotation.x = -Math.PI / 2;
  around.position.y = -0.06;
  const group = new THREE.Group();
  group.add(floor, around);
  return group;
}

// ---------- Tribunas ----------
// Logo de seventeen dibujado con trazos, para que se vea nítido de cerca. Ocupa unos 1550 × 180 de ancho y alto.
const LOGO_W = 1680;
function seventeen(g, ink) {
  g.strokeStyle = ink; g.lineWidth = 27; g.lineCap = 'butt'; g.lineJoin = 'miter';
  const line = (...points) => { g.beginPath(); points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
  const e = x => {
    g.beginPath(); g.ellipse(x, 88, 57, 64, 0, 0.75, Math.PI * 2); g.stroke();
    line([x - 55, 92], [x + 70, 92]);
  };
  const n = x => {
    line([x, 12], [x, 165]);
    g.beginPath(); g.moveTo(x, 80); g.bezierCurveTo(x, 5, x + 105, 5, x + 105, 80); g.lineTo(x + 105, 165); g.stroke();
  };
  g.beginPath(); g.moveTo(165, 42);   // s
  g.bezierCurveTo(135, 18, 74, 18, 74, 54); g.bezierCurveTo(74, 100, 164, 74, 164, 121); g.bezierCurveTo(164, 160, 95, 160, 62, 132);
  g.stroke();
  e(260); e(552); e(973); e(1130); n(662); n(1245);
  g.fillStyle = ink;                  // v
  g.beginPath();
  for (const [x, y] of [[333, 12], [363, 12], [405, 122], [447, 12], [477, 12], [419, 165], [391, 165]]) g.lineTo(x, y);
  g.fill();
  g.beginPath(); g.moveTo(840, -18); g.lineTo(840, 118); g.bezierCurveTo(840, 155, 870, 158, 898, 145); g.stroke();   // t
  line([800, 26], [898, 26]);

  // Símbolo: un círculo cortado por una línea vertical, una horizontal y una diagonal
  const cx = 1505, cy = 40, R = 112, vx = cx - 0.33 * R, hy = cy - 0.525 * R;
  g.fillStyle = '#ffffff';            // borde blanco: separa el símbolo del fondo oscuro
  g.beginPath(); g.arc(cx, cy, R + 9, 0, Math.PI * 2); g.fill();
  g.save();
  g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.clip();
  g.fillStyle = '#5fcdf0'; g.fillRect(cx - R, cy - R, R * 2, R * 2);
  g.fillStyle = '#06a3e0'; g.fillRect(cx - R, cy - R, vx - cx + R, R * 2);
  g.fillStyle = '#073a53'; g.fillRect(cx - R, hy, vx - cx + R, R * 2);
  g.fillStyle = '#0b7ba6'; g.beginPath(); g.moveTo(vx, hy); g.lineTo(cx + 0.85 * R, hy); g.lineTo(vx, cy + 0.945 * R); g.fill();
  g.restore();
}

// Los tres carteles: seventeen sobre blanco, Padel Park y seventeen sobre oscuro
const SIGNS = 3;
let signTexture = null;
function signs() {
  signTexture ??= canvas(1024 * SIGNS, 256, (g, w, h) => {
    [['#ffffff', '#12404f'], ['#0d3a4a', '#ffffff'], ['#0d3a4a', '#ffffff']].forEach(([paper, ink], i) => {
      g.fillStyle = paper; g.fillRect(i * w / SIGNS, 0, w / SIGNS, h);
      g.save();
      g.translate(i * w / SIGNS + 22, 104); g.scale(0.58, 0.58);
      if (i !== 1) seventeen(g, ink);
      else {
        g.fillStyle = ink; g.font = 'italic 900 145px sans-serif';
        g.fillText('PADEL', 185, 52);
        g.fillStyle = '#d4ff3f'; g.fillText('PARK  //', 750, 52);
      }
      g.restore();
    });
  });
  return signTexture;
}

// Tribuna a lo largo de x, con el frente en z = 0 y las filas subiendo hacia +z
function stand(length, rows, crowd, seed, night) {
  const group = new THREE.Group();
  const add = (geos, color, extra) => {
    const m = new THREE.Mesh(mergeGeometries(geos), new THREE.MeshStandardMaterial({ color, roughness: 0.9, ...extra }));
    m.receiveShadow = true;
    group.add(m);
    return m;
  };
  const steps = [], seats = [], trims = [], stairs = [];
  const aisle = x => Math.abs(((x + length / 2) % 7.2) - 3.6) > 3.1;   // escaleras cada 7 m
  for (let r = 0; r < rows; r++) {
    const y = WALL_H + r * ROW.rise, z = 0.35 + r * ROW.depth;
    steps.push(box(length, y + 0.02, ROW.depth, 0, y / 2, z + ROW.depth / 2));
    for (let x = -length / 2 + 0.4; x < length / 2 - 0.3; x += 0.62) {
      if (aisle(x)) continue;
      seats.push(box(0.5, 0.42, 0.06, x, y + 0.58, z + 0.68));
      if (rnd() < 0.78 + 0.11 * Math.sin(x * 1.7 + y)) crowd.add(group, x, y + 0.37, z + 0.42);
      else seats.push(box(0.5, 0.06, 0.4, x, y + 0.34, z + 0.46));   // ocupado, el asiento no se ve
    }
    for (let x = -length / 2; x <= length / 2 + 0.01; x += 7.2) stairs.push(box(0.9, 0.04, ROW.depth * 0.5, Math.max(-length / 2 + 0.45, Math.min(length / 2 - 0.45, x)), y + 0.03, z + 0.2));
  }
  const top = WALL_H + rows * ROW.rise, back = 0.35 + rows * ROW.depth;
  add(steps, C.step);
  add(seats, C.seat);
  add(stairs, C.cream);
  add([box(length, top + 1.3, 0.4, 0, (top + 1.3) / 2, back + 0.2), box(length, WALL_H, 0.3, 0, WALL_H / 2, 0.2)], C.brick);
  const edge = box(length, 0.1, 0.44, 0, WALL_H + 0.05, 0.2);
  if (night) add([edge], 0x0a1a3a, { emissive: 0x3aa8ff, emissiveIntensity: 1.6 });   // de noche, una línea de luz sobre los carteles
  else trims.push(edge);
  trims.push(box(length, 0.16, 0.56, 0, top + 1.36, back + 0.2));
  add(trims, C.cream);
  // Baranda
  const rail = [box(length, 0.05, 0.05, 0, WALL_H + 0.6, 0.2)];
  for (let x = -length / 2 + 0.6; x < length / 2; x += 2.4) rail.push(box(0.05, 0.55, 0.05, x, WALL_H + 0.33, 0.2));
  add(rail, C.cream);

  // Carteles sobre el muro, mirando a la cancha
  const n = Math.round(length / 5.8), w = length / n, panels = [];
  for (let i = 0; i < n; i++) {
    const geo = new THREE.PlaneGeometry(w - 0.04, WALL_H - 0.12), uv = geo.attributes.uv, k = i % 2 ? 1 : seed ? 0 : 2;   // detrás de los rivales, sólo oscuros: ellos y la pelota resaltan
    for (let j = 0; j < 4; j++) uv.setX(j, (k + uv.getX(j)) / SIGNS);
    panels.push(geo.rotateY(Math.PI).translate(-length / 2 + (i + 0.5) * w, WALL_H / 2, 0.04));
  }
  add(panels, 0xffffff, { map: signs(), roughness: 0.7, ...(night && { emissive: 0xffffff, emissiveMap: signs(), emissiveIntensity: 0.42 }) });   // de noche, carteles con luz propia
  return group;
}

// Cartel grande, arriba de la tribuna del fondo
function bigSign(night) {
  const group = new THREE.Group(), z = END_Z + 0.35 + END_ROWS * ROW.depth, y = WALL_H + END_ROWS * ROW.rise + 3.2;
  const geo = new THREE.PlaneGeometry(13, 3.25), uv = geo.attributes.uv;
  for (let i = 0; i < 4; i++) uv.setX(i, (uv.getX(i) + (night ? 1 : 0)) / SIGNS);   // el de fondo blanco; de noche, el de Padel Park, que no encandila
  const face = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: signs(), color: 0xf2f2f2, toneMapped: false, fog: false }));
  face.rotation.y = Math.PI;
  face.position.set(0, y, z - 0.2);
  const frame = new THREE.Mesh(mergeGeometries([box(13.4, 3.65, 0.3, 0, y, z), box(0.3, 3, 0.3, -5, y - 2.4, z + 0.1), box(0.3, 3, 0.3, 5, y - 2.4, z + 0.1)]), new THREE.MeshStandardMaterial({ color: C.steel, roughness: 0.6 }));
  group.add(face, frame);
  return group;
}

// Torres en las esquinas del fondo, con los reflectores
function corners(ambience) {
  const night = ambience === 'noche';
  const group = new THREE.Group(), bricks = [], creams = [], steel = [], lamps = [];
  for (const s of [-1, 1]) {
    const x = s * (SIDE_X + 4.9), z = END_Z + 5.5;
    bricks.push(box(9.8, 7.6, 11, x, 3.8, z));
    creams.push(box(10.1, 0.25, 11.3, x, 7.7, z));
    for (const [px, pz] of [[s * (SIDE_X + 1), END_Z + 1.2], [s * (SIDE_X + 10), -4]]) {
      steel.push(box(0.28, 11.8, 0.28, px, 5.9, pz), box(2.6, 1.5, 0.2, px, 12, pz));
      for (let i = 0; i < 8; i++) lamps.push(box(0.46, 0.5, 0.12, px - 0.9 + (i % 4) * 0.6, 11.65 + Math.floor(i / 4) * 0.68, pz - 0.14));
    }
  }
  const add = (geos, mat) => group.add(new THREE.Mesh(mergeGeometries(geos), mat));
  add(bricks, new THREE.MeshStandardMaterial({ color: C.brickDark, roughness: 0.95 }));
  add(creams, new THREE.MeshStandardMaterial({ color: C.cream, roughness: 0.9 }));
  add(steel, new THREE.MeshStandardMaterial({ color: C.steel, roughness: 0.6 }));
  add(lamps, new THREE.MeshBasicMaterial({ color: night ? LAMP : ambience === 'dia' ? 0xc4cdd8 : 0xfff3cf, toneMapped: false, fog: !night }));
  return group;
}

// Silla del umpire, bancos y bolsos, al costado de la red
function furniture() {
  const group = new THREE.Group(), red = [], cream = [], dark = [];
  const X = 10.2;
  for (const dx of [-0.35, 0.35]) for (const dz of [-0.35, 0.35]) red.push(box(0.08, 1.9, 0.08, X + dx, 0.95, dz));
  for (let i = 0; i < 4; i++) red.push(box(0.05, 0.05, 0.7, X - 0.36, 0.35 + i * 0.42, 0));
  red.push(box(0.8, 0.08, 0.8, X, 1.9, 0), box(0.08, 0.8, 0.8, X + 0.38, 2.3, 0));
  for (const s of [-1, 1]) for (const z of [-3.2, 3.2]) {   // bancos
    const x = s * X;
    cream.push(box(0.55, 0.08, 2, x, 0.45, z), box(0.08, 0.5, 2, x + s * 0.28, 0.75, z));
    dark.push(box(0.5, 0.45, 0.08, x, 0.22, z - 0.85), box(0.5, 0.45, 0.08, x, 0.22, z + 0.85));
    red.push(new THREE.CapsuleGeometry(0.17, 0.5, 4, 10).rotateX(Math.PI / 2).translate(x - s * 0.1, 0.17, z + 1.7));
  }
  const add = (geos, color) => {
    const m = new THREE.Mesh(mergeGeometries(geos.map(g => g.toNonIndexed())), new THREE.MeshStandardMaterial({ color, roughness: 0.7 }));
    m.castShadow = true;
    group.add(m);
  };
  add(red, C.seat); add(cream, C.cream); add(dark, C.steel);
  group.scale.setScalar(0.85);   // a la medida de los jugadores
  return group;
}

// ---------- Público ----------
const SHIRTS = [0xf4efe6, 0xe2572f, 0x2f6fb5, 0xf2b63c, 0x3a9c7a, 0x6a4c93, 0xd94f70, 0x27364f, 0x8fc6e8, 0x284263];
const SKINS = [0xf0c6a4, 0xdca27c, 0xb97a55, 0x8a5638, 0xe6b48e];
const SHADE = new THREE.Color(0x18253a);   // apaga al público para que no compita con la pelota
const HAIRS = [0x2a1d17, 0x4c3325, 0x7a5230, 0x15120f, 0xb98a4e, 0x9a9490];

class Crowd {
  constructor() {
    this.people = [];
    this.uniforms = { uTime: { value: 0 }, uCheer: { value: 0 } };
  }

  add(parent, x, y, z) { this.people.push({ parent, x: x + (rnd() - 0.5) * 0.1, y, z }); }

  build() {
    const group = new THREE.Group(), n = this.people.length;
    // Cada persona son tres piezas repetidas (torso, cabeza y pelo): se dibujan todas juntas
    const torso = mergeGeometries([
      new THREE.CylinderGeometry(0.12, 0.17, 0.5, 5, 1).scale(1.15, 1, 0.8).translate(0, 0.25, 0),
      new THREE.BoxGeometry(0.34, 0.14, 0.36).translate(0, 0.07, -0.22),
    ]);
    const pieces = [
      [torso, SHIRTS],
      [new THREE.SphereGeometry(0.125, 6, 4).translate(0, 0.65, -0.01), SKINS],
      [new THREE.SphereGeometry(0.138, 6, 2, 0, Math.PI * 2, 0, Math.PI * 0.5).translate(0, 0.665, 0.015), HAIRS],
    ];
    const m = new THREE.Matrix4(), color = new THREE.Color();
    const places = this.people.map(p => {
      const size = 0.74 + rnd() * 0.28;
      return m.compose(new THREE.Vector3(p.x, p.y, p.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (rnd() - 0.5) * 0.7), new THREE.Vector3(size, size, size))
        .premultiply(p.parent.matrixWorld).clone();
    });
    for (const [geo, colors] of pieces) {
      const mat = new THREE.MeshLambertMaterial();
      mat.onBeforeCompile = shader => {   // saltan cuando hay festejo; cada uno a su ritmo
        Object.assign(shader.uniforms, this.uniforms);
        shader.vertexShader = `uniform float uTime, uCheer;\n${shader.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>
          float seed = fract(sin(dot(instanceMatrix[3].xyz, vec3(12.9, 78.2, 37.7))) * 43758.5);
          transformed.y += abs(sin(uTime * (6.0 + seed * 3.0) + seed * 6.3)) * 0.3 * uCheer * step(0.25, seed)
            + sin(uTime * 1.3 + seed * 6.3) * 0.008;`);
      };
      const mesh = new THREE.InstancedMesh(geo, mat, n);
      places.forEach((p, i) => { mesh.setMatrixAt(i, p); mesh.setColorAt(i, color.set(colors[Math.floor(rnd() * colors.length)]).lerp(SHADE, 0.54)); });
      mesh.frustumCulled = false;
      group.add(mesh);
    }
    return group;
  }

  cheer(k) { this.uniforms.uCheer.value = Math.max(this.uniforms.uCheer.value, k); }

  update(dt) {
    this.uniforms.uTime.value += dt;
    this.uniforms.uCheer.value *= Math.exp(-dt * 0.9);
  }
}
