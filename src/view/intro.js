// La cinemática de entrada: un remate pica al lado de la línea, visto a ras del piso,
// y la cámara se levanta hasta mostrar la cancha. Usa la misma escena del partido, con más detalle donde pica.
import * as THREE from 'three';
import { SERVICE_Z } from '../physics.js';

const R = 0.036;                                      // radio de la pelota
const SPOT = new THREE.Vector3(0.17, 0, -SERVICE_Z + 0.17);   // dónde pica: en la esquina de la T de saque
const IN = new THREE.Vector3(-1.1, -6, -19.5), OUT = new THREE.Vector3(-0.5, 5.2, -10.5);   // velocidad antes y después del pique
const G = 9.8, TOUCH = 0.03;                          // gravedad y cuánto dura aplastada (s)
const HIT = 1.1, RISE = 1.4, TITLE = 2.0, END = 3.8;   // momentos de la cinemática, en segundos
const LINE = 0.025;                                   // media línea
const { smoothstep, lerp } = THREE.MathUtils;

const PACE = 0.55;   // la pelota va siempre a la misma velocidad, algo menos que la real para que se llegue a ver
const onLine = (x, z) => Math.abs(z + SERVICE_Z) < LINE || (Math.abs(x) < LINE && z > -SERVICE_Z - 0.2);

export class Intro {
  // light: menos detalle, para el celular
  constructor(scene, light) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.02, 200);
    this.time = 0;
    this.done = false;
    this.landed = false;   // true en el cuadro del pique, para el sonido
    // Tiempo de la pelota: 0 es el pique
    this.tau = -HIT * PACE;
    this.group.add(this.patch = patch(light), this.blades = blades(light), this.ball = ball(light), this.shadow = blob(0.5, '0,8,30'), this.puff = blob(0.6, '205,222,250'));
    this.grains = grains(light ? 90 : 200);
    this.group.add(this.grains.mesh);
    scene.add(this.group);
  }

  resize(aspect) { this.camera.aspect = aspect; }

  // end: la cámara del partido, a donde termina llegando
  update(dt, end) {
    this.time += dt;
    const before = this.tau, t = this.time;
    this.tau += PACE * dt;
    this.landed = before < 0 && this.tau >= 0;
    this.moveBall();
    this.moveGrains();
    this.moveCamera(end);
    this.done = t >= END;
  }

  moveBall() {
    const { tau } = this, v = tau < 0 ? IN : OUT, b = this.ball;
    const squash = Math.max(0, 1 - Math.abs(tau - 0.002) / TOUCH) ** 1.5, tall = 1 - 0.3 * squash;
    b.position.set(SPOT.x + v.x * tau, Math.max(R * tall, R + v.y * tau - G / 2 * tau * tau), SPOT.z + v.z * tau);
    b.scale.set(1 + 0.14 * squash, tall, 1 + 0.14 * squash);
    b.children[0].rotation.set(-tau * 45, 0.6, tau * 14);
    b.visible = tau < 0.75;
    const h = b.position.y;
    this.shadow.position.set(b.position.x - h * 0.5, 0.0072, b.position.z + h * 0.4);
    this.shadow.scale.setScalar(0.115 + h * 0.6);
    this.shadow.material.opacity = 0.85 * Math.max(0, 1 - h / 1.4);
  }

  moveGrains() {
    const { mesh, list } = this.grains, tau = Math.max(0, this.tau), m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
    mesh.visible = this.tau > 0;
    this.puff.visible = mesh.visible;
    if (!mesh.visible) return;
    list.forEach((g, i) => {
      const drag = (1 - Math.exp(-g.k * tau)) / g.k, y = g.v.y * drag - G / 2 * tau * tau;
      p.set(SPOT.x + g.x + g.v.x * drag, Math.max(0.002, y), SPOT.z + g.z + g.v.z * drag);
      m.compose(p, q.setFromAxisAngle(g.axis, tau * g.spin), s.setScalar(g.size));
      mesh.setMatrixAt(i, m);
    });
    mesh.instanceMatrix.needsUpdate = true;
    this.puff.position.set(SPOT.x, 0.006, SPOT.z - tau * 0.6);
    this.puff.scale.setScalar(0.08 + 2.6 * (1 - Math.exp(-tau * 14)) * 0.3);
    this.puff.material.opacity = 0.55 * Math.exp(-tau * 16);
  }

  moveCamera(end) {
    const t = this.time, cam = this.camera, near = smoothstep(t, 0.1, HIT + 0.1), up = smoothstep(t, RISE, TITLE + 0.9);
    const from = new THREE.Vector3(lerp(0.95, 0.36, near), lerp(0.34, 0.085, near), lerp(-1.4, -0.47, near)).add(SPOT);
    const shake = Math.exp(-Math.max(0, t - HIT) * 5) * (t > HIT ? 0.0035 : 0);
    from.x += shake * Math.sin(t * 95); from.y += shake * Math.sin(t * 121 + 1);
    // Mira venir a la pelota, después el pique, y levanta la vista cuando sale
    const look = new THREE.Vector3(SPOT.x * 0.9, 0.035, SPOT.z + 0.05);
    if (t < HIT) look.lerp(this.ball.position, 0.5 * (1 - smoothstep(t, 0.4, HIT)));
    else look.y += 0.11 * smoothstep(t, HIT + 0.15, RISE + 0.3);
    cam.position.copy(from);
    cam.lookAt(look);
    cam.position.lerp(end.position, up);
    cam.position.y += Math.sin(up * Math.PI) * 0.7;   // sube con una curva, no en línea recta
    cam.quaternion.slerp(end.quaternion, up);
    // El detalle del piso se va borrando a medida que la cámara sube
    this.blades.scale.y = 1 - smoothstep(up, 0.15, 0.55);
    this.blades.visible = up < 0.55;
    this.patch.material.opacity = 1 - smoothstep(up, 0.35, 0.8);
    const narrow = Math.max(1, 1.5 / cam.aspect) ** 0.6;
    cam.fov = lerp(lerp(44, 33, near) * narrow, end.fov, up);
    cam.updateProjectionMatrix();
  }

  // En qué momento aparece el título
  get title() { return this.time >= TITLE; }

  dispose() {
    this.group.removeFromParent();
    this.group.traverse(o => { o.geometry?.dispose(); if (o.material) { o.material.map?.dispose(); o.material.bumpMap?.dispose(); o.material.dispose(); } });
  }
}

// ---------- Piezas ----------
// Un pedazo de piso con mucha más definición, que se funde con el resto
function patch(light) {
  const SIZE = 2.6, px = light ? 900 : 1700, k = px / SIZE, c = document.createElement('canvas');
  c.width = c.height = px;
  const g = c.getContext('2d'), X = x => (x - SPOT.x + SIZE / 2) * k, Z = z => (z - SPOT.z + SIZE / 2) * k;
  g.fillStyle = '#1b55b6';
  g.fillRect(0, 0, px, px);
  g.fillStyle = '#eef2f8';
  g.fillRect(0, Z(-SERVICE_Z - LINE), px, LINE * 2 * k);
  g.fillRect(X(-LINE), Z(-SERVICE_Z - 0.2), LINE * 2 * k, px);
  for (let i = 0; i < px * (light ? 40 : 60); i++) {
    g.fillStyle = Math.random() < 0.5 ? 'rgba(200,225,255,0.10)' : 'rgba(0,14,60,0.20)';
    g.fillRect(Math.random() * px, Math.random() * px, 1 + Math.random() * 2, 1 + Math.random() * 5);
  }
  const fade = g.createRadialGradient(px / 2, px / 2, px * 0.3, px / 2, px / 2, px / 2);
  fade.addColorStop(0, '#000'); fade.addColorStop(1, 'rgba(0,0,0,0)');
  g.globalCompositeOperation = 'destination-in';
  g.fillStyle = fade;
  g.fillRect(0, 0, px, px);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE), new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 0.95 }));
  m.rotation.x = -Math.PI / 2;
  m.position.set(SPOT.x, 0.002, SPOT.z);
  m.receiveShadow = true;
  return m;
}

// Los pelitos del césped sintético, blancos donde pasa la línea
function blades(light) {
  const N = light ? 12000 : 22000, geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, -0.4, 0.55, 0.12, 0.4, 0.55, 0.12, 0, 1, 0.42], 3));
  geo.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4]);
  geo.computeVertexNormals();
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8 }), N);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), s = new THREE.Vector3(), color = new THREE.Color();
  for (let i = 0; i < N; i++) {
    const far = Math.random() ** 0.75, a = Math.random() * Math.PI * 2, x = SPOT.x + 0.12 + Math.cos(a) * far, z = SPOT.z - 0.05 + Math.sin(a) * far;
    const tall = (0.0042 + Math.random() * 0.0034) * (1 - 0.7 * smoothstep(far, 0.45, 1));   // más bajos lejos, para fundirse
    m.compose(p.set(x, 0.001, z), q.setFromAxisAngle(up, Math.random() * Math.PI * 2), s.set((light ? 0.003 : 0.0022) + Math.random() * 0.001, tall, tall));
    mesh.setMatrixAt(i, m);
    const shade = 0.75 + Math.random() * 0.45;
    mesh.setColorAt(i, onLine(x, z) ? color.setRGB(0.86, 0.9, 0.96).multiplyScalar(0.85 + shade * 0.15) : color.setHex(0x2467d4).multiplyScalar(shade));
  }
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}

// Pelota de pádel de cerca: fieltro y costura
function ball(light) {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#808080';
  g.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 26000; i++) {
    const v = Math.random() * 255 | 0, a = Math.random() * 6.3, x = Math.random() * 1024, y = Math.random() * 512, l = 3 + Math.random() * 7;
    g.strokeStyle = `rgba(${v},${v},${v},0.35)`;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
  const bump = new THREE.CanvasTexture(c);
  const felt = new THREE.MeshPhysicalMaterial({ color: 0xd2ea2c, roughness: 0.95, bumpMap: bump, bumpScale: 2.2, sheen: 1, sheenColor: 0xf4ffa0, sheenRoughness: 0.5 });
  const inner = new THREE.Group(), body = new THREE.Mesh(new THREE.SphereGeometry(R, 56, 40), felt);
  const curve = new THREE.CatmullRomCurve3(Array.from({ length: 80 }, (_, i) => {
    const t = i / 80 * Math.PI * 2, a = 0.75, b = 0.25;
    return new THREE.Vector3(a * Math.cos(t) + b * Math.cos(3 * t), a * Math.sin(t) - b * Math.sin(3 * t), 2 * Math.sqrt(a * b) * Math.sin(2 * t)).multiplyScalar(R * 0.992);
  }), true);
  const seam = new THREE.Mesh(new THREE.TubeGeometry(curve, 180, R * 0.045, 6, true), new THREE.MeshStandardMaterial({ color: 0xf3f5ea, roughness: 0.7 }));
  // Pelusa: miles de pelitos cortos, salvo sobre la costura
  const hair = new THREE.BufferGeometry(), path = curve.getPoints(160);
  hair.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0, 1, 0], 3));
  hair.computeVertexNormals();
  const fuzz = new THREE.InstancedMesh(hair, new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide, roughness: 1 }), light ? 3500 : 7000);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), n = new THREE.Vector3(), lean = new THREE.Vector3(), color = new THREE.Color();
  for (let i = 0; i < fuzz.count; i++) {
    do {
      n.randomDirection();
      lean.copy(n).multiplyScalar(R);
    } while (path.some(p => p.distanceToSquared(lean) < (R * 0.075) ** 2));
    lean.randomDirection().multiplyScalar(1.1).add(n).normalize();
    if (lean.dot(n) < 0.25) lean.addScaledVector(n, 0.6).normalize();
    const w = light ? 0.0005 : 0.00032;
    m.compose(n.clone().multiplyScalar(R * 0.995), q.setFromUnitVectors(up, lean), new THREE.Vector3(w, 0.0014 + Math.random() * 0.0016, w));
    fuzz.setMatrixAt(i, m);
    fuzz.setColorAt(i, color.setHex(0xd6ee3c).multiplyScalar(0.75 + Math.random() * 0.45));
  }
  inner.add(body, seam, fuzz);
  const out = new THREE.Group();
  out.add(inner);
  return out;
}

function blob(alpha, rgb) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, `rgba(${rgb},${alpha + 0.3})`); gr.addColorStop(0.45, `rgba(${rgb},${alpha * 0.6})`); gr.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  return m;
}

// Arena y pelitos que saltan con el pique
function grains(n) {
  const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ roughness: 0.9 }), n), color = new THREE.Color();
  const list = Array.from({ length: n }, (_, i) => {
    const a = Math.random() * Math.PI * 2, out = 0.5 + Math.random() * 2.6, r = R * (0.5 + Math.random() * 0.6);
    mesh.setColorAt(i, color.setHex([0xf2e6c9, 0xffffff, 0x3f86f0, 0xd8c79c][i % 4]));
    return {
      x: Math.cos(a) * r, z: Math.sin(a) * r, k: 3 + Math.random() * 5, size: 0.0006 + Math.random() ** 2 * 0.0014, spin: Math.random() * 60,
      v: new THREE.Vector3(Math.cos(a) * out, 0.6 + Math.random() * 3, Math.sin(a) * out - 1.1), axis: new THREE.Vector3().randomDirection(),
    };
  });
  mesh.frustumCulled = false;
  return { mesh, list };
}
