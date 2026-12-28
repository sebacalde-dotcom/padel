// El círculo del golpe en marcha: dónde va a picar y cuánto se puede desviar (game.preview()).
// Blanco y naranja, para que no se confunda con la marca de pique. Se ve a través de la red y del vidrio
// porque ellos no tapan la profundidad; los jugadores y la pelota quedan por delante.
import * as THREE from 'three';

const SEGMENTS = 48;
const FOLLOW = 0.06;   // cuánto demora (s) en acomodarse, para que no salte
// El relleno según la fuerza: sin cargar, naranja; en la zona buena, lima; pasado, rojo
const FILL = { none: 0xffa31a, good: 0xb4f000, over: 0xff2a14 };

// Un anillo ovalado de ancho parejo: sus puntos se calculan de nuevo cuando cambia el tamaño
function ring(color, opacity, inner, outer) {
  const geo = new THREE.BufferGeometry(), index = [];
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((SEGMENTS + 1) * 6), 3));
  for (let i = 0; i < SEGMENTS; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  geo.setIndex(index);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, opacity, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false }));
  mesh.frustumCulled = false;
  // inner y outer: metros que se agregan al radio (null: hasta el centro)
  mesh.userData.resize = (rx, rz) => {
    const p = geo.attributes.position;
    for (let i = 0; i <= SEGMENTS; i++) {
      const a = (i / SEGMENTS) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      p.setXYZ(i * 2, inner === null ? 0 : c * (rx + inner), 0, inner === null ? 0 : s * (rz + inner));
      p.setXYZ(i * 2 + 1, c * (rx + outer), 0, s * (rz + outer));
    }
    p.needsUpdate = true;
  };
  return mesh;
}

export class AimView {
  constructor(scene) {
    this.group = new THREE.Group();
    this.parts = [
      ring(FILL.none, 0.75, null, 0),      // relleno: hasta dónde se puede desviar
      ring(0xffffff, 1, 0, 0.14),          // borde blanco
      ring(0x1a0f00, 0.85, 0.14, 0.2),     // y uno oscuro, para que resalte sobre las líneas
    ];
    this.center = new THREE.Mesh(new THREE.CircleGeometry(0.12, 16), new THREE.MeshBasicMaterial({ color: 0xffffff, depthWrite: false, transparent: true, toneMapped: false, fog: false }));
    this.center.rotation.x = -Math.PI / 2;
    this.group.add(...this.parts, this.center);
    this.group.visible = false;
    this.now = null;
    scene.add(this.group);
  }

  // preview: { x, z, rx, rz, heat } o null si no hay golpe en marcha
  update(preview, dt) {
    this.group.visible = Boolean(preview);
    if (!preview) { this.now = null; return; }
    const { heat = 'none', ...spot } = preview;
    this.parts[0].material.color.setHex(FILL[heat]);
    const k = this.now ? 1 - Math.exp(-dt / FOLLOW) : 1;
    this.now ??= { ...spot };
    for (const key in spot) this.now[key] += (spot[key] - this.now[key]) * k;
    this.group.position.set(this.now.x, 0.012, this.now.z);
    for (const part of this.parts) part.userData.resize(this.now.rx, this.now.rz);
  }
}
