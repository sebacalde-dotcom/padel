// Deslizando un botón: una estela con punta de flecha que sale de donde le vas a pegar y muestra
// por dónde va a ir la pelota (game.aimPath()).
import * as THREE from 'three';

const FOLLOW = 0.05;     // cuánto demora (s) en acomodarse, para que no salte
const WIDTH = 0.009;     // ancho, en metros por cada metro de distancia a la cámara: de lejos se ve igual de gruesa
const HEAD = 0.24;       // qué parte del largo ocupa la punta
const COLOR = { good: new THREE.Color(0xd4ff3f), over: new THREE.Color(0xff2a14) };

export class PathView {
  constructor(scene) {
    this.now = null;
    this.time = 0;
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(),
      new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false }));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  // La cinta tiene dos puntos por cada punto del camino
  build(n) {
    const geo = this.mesh.geometry, index = [];
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 8), 4));
    for (let i = 0; i < n - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    geo.setIndex(index);
  }

  // path: { points: [[x, y, z]...], over } o null
  update(path, camera, dt) {
    this.mesh.visible = Boolean(path);
    if (!path) { this.now = null; return; }
    this.time += dt;
    const { points } = path, n = points.length;
    if (!this.mesh.geometry.index) this.build(n);
    const k = this.now ? 1 - Math.exp(-dt / FOLLOW) : 1;
    this.now ??= points.map(p => [...p]);
    this.now.forEach((p, i) => p.forEach((v, axis) => { p[axis] += (points[i][axis] - v) * k; }));

    const { position, color } = this.mesh.geometry.attributes, tint = path.over ? COLOR.over : COLOR.good;
    for (let i = 0; i < n; i++) {
      const f = i / (n - 1), tip = (f - 1 + HEAD) / HEAD;   // tip: 0 donde empieza la punta, 1 en el final
      const here = here0.fromArray(this.now[i]);
      dir.fromArray(this.now[Math.min(n - 1, i + 1)]).sub(prev.fromArray(this.now[Math.max(0, i - 1)]));
      look.copy(camera.position).sub(here);
      const far = look.length();
      side.crossVectors(dir, look).normalize().multiplyScalar(far * WIDTH * (tip >= 0 ? 2.3 * (1 - tip) : 0.5 + 0.5 * f));
      position.setXYZ(i * 2, here.x + side.x, here.y + side.y, here.z + side.z);
      position.setXYZ(i * 2 + 1, here.x - side.x, here.y - side.y, here.z - side.z);
      // Unos pulsos corren hacia la punta, así se entiende para dónde va
      const pulse = 0.5 + 0.5 * Math.cos((f * 3 - this.time * 2.2) * Math.PI * 2);
      const alpha = tip >= 0 ? 1 : Math.min(1, f * 8) * (0.7 + 0.3 * pulse);
      color.setXYZW(i * 2, tint.r, tint.g, tint.b, alpha);
      color.setXYZW(i * 2 + 1, tint.r, tint.g, tint.b, alpha);
    }
    position.needsUpdate = color.needsUpdate = true;
  }
}

const here0 = new THREE.Vector3(), prev = new THREE.Vector3(), dir = new THREE.Vector3(), look = new THREE.Vector3(), side = new THREE.Vector3();
