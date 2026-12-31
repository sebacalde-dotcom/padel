// Lo que se ve sólo de noche: cielo con estrellas, columnas de luz, halos y haces en el aire. Las luces están en lights.js.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Dónde están los reflectores del estadio (los dibuja corners() en stadium.js)
const TOWERS = [[14, 12, 23.2], [-14, 12, 23.2], [23, 12, -4], [-23, 12, -4]];

const canvas = (w, h, draw) => {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
};

// Columnas de luz pegadas a la cancha, como en los clubes: [x, z, alto]
const MASTS = [[5.75, 10.5, 5.4], [-5.75, 10.5, 5.4], [5.75, 3, 6.4], [-5.75, 3, 6.4]];
export const LAMP = new THREE.Color(3.4, 3.7, 4.2);   // brillan más que el blanco: de ahí sale el resplandor

function masts() {
  const group = new THREE.Group(), steel = [], lamps = [];
  for (const [x, z, h] of MASTS) {
    const s = Math.sign(x);
    steel.push(new THREE.BoxGeometry(0.1, h, 0.1).translate(x, h / 2, z));
    const tilt = g => g.rotateZ(s * 0.5).translate(x - s * 0.32, h, z);   // el panel mira hacia adentro
    steel.push(tilt(new THREE.BoxGeometry(0.75, 0.09, 0.62)));
    lamps.push(tilt(new THREE.BoxGeometry(0.66, 0.05, 0.52).translate(0, -0.06, 0)));
  }
  group.add(new THREE.Mesh(mergeGeometries(steel), new THREE.MeshStandardMaterial({ color: 0x14171d, roughness: 0.5, metalness: 0.6 })));
  group.add(new THREE.Mesh(mergeGeometries(lamps), new THREE.MeshBasicMaterial({ color: LAMP, toneMapped: false, fog: false })));
  return group;
}

export function nightSky() {
  const tex = canvas(2048, 1024, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h * 0.56);
    gr.addColorStop(0, '#040817'); gr.addColorStop(0.55, '#0a1637'); gr.addColorStop(0.85, '#1b2b5c'); gr.addColorStop(1, '#3d4478');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      const y = Math.random() ** 1.3 * h * 0.47, r = Math.random() < 0.06 ? 1.5 : 0.8;
      g.fillStyle = `rgba(${Math.random() < 0.3 ? '255,235,210' : '215,228,255'},${(0.25 + Math.random() * 0.65) * (1 - y / h)})`;
      g.beginPath(); g.arc(Math.random() * w, y, r, 0, Math.PI * 2); g.fill();
    }
    // Edificios lejanos con ventanas prendidas
    for (const [color, top, step, lit] of [['#141d42', 84, 58, 0.16], ['#0b122c', 54, 42, 0.26]]) {
      for (let x = 0; x < w; x += step) {
        const y = h * 0.53 - Math.random() * top - 12;
        g.fillStyle = color; g.fillRect(x, y, step + 1, h);
        for (let wx = x + 5; wx < x + step - 6; wx += 8) for (let wy = y + 6; wy < h * 0.55; wy += 9) {
          if (Math.random() > lit) continue;
          g.fillStyle = Math.random() < 0.75 ? 'rgba(255,208,136,0.75)' : 'rgba(190,216,255,0.65)';
          g.fillRect(wx, wy, 3, 4);
        }
      }
    }
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(95, 32, 16), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, toneMapped: false }));
  dome.position.y = -4;
  return dome;
}

// Halo alrededor de cada reflector y, en la compu, el haz de luz que baja hacia la cancha
export function glows(light) {
  const group = masts();
  const map = canvas(128, 128, g => {
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(235,243,255,0.45)'); gr.addColorStop(0.18, 'rgba(190,212,255,0.32)'); gr.addColorStop(0.5, 'rgba(130,165,255,0.08)'); gr.addColorStop(1, 'rgba(110,150,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  });
  const halo = new THREE.SpriteMaterial({ map, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
  for (const [x, y, z, size] of [...TOWERS.map(t => [...t, 6.5]), ...MASTS.map(([x, z, h]) => [x - Math.sign(x) * 0.32, h - 0.05, z, 1.7])]) {
    const s = new THREE.Sprite(halo);
    s.position.set(x, y, z);
    s.scale.setScalar(size);
    group.add(s);
  }
  if (light) return group;

  // El haz es un cono que se borra hacia abajo y hacia los bordes
  const beam = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: `varying float down; varying vec3 n, eye;
      void main() {
        down = 1.0 - uv.y;
        vec4 p = modelViewMatrix * vec4(position, 1.0);
        n = normalMatrix * normal; eye = -p.xyz;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `varying float down; varying vec3 n, eye;
      void main() {
        float edge = pow(abs(dot(normalize(n), normalize(eye))), 2.5);
        gl_FragColor = vec4(vec3(0.55, 0.7, 1.0) * edge * pow(1.0 - down, 2.0) * 0.16, 1.0);
      }`,
  });
  const LONG = 20, down = new THREE.Vector3(0, -1, 0);
  for (const [x, y, z] of TOWERS) {
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 5.5, LONG, 40, 1, true).translate(0, -LONG / 2, 0), beam);
    cone.position.set(x, y, z);
    cone.quaternion.setFromUnitVectors(down, new THREE.Vector3(-x, -y, -z * 0.4).normalize());
    group.add(cone);
  }
  return group;
}
