// Cancha reglamentaria en 3D: césped azul con líneas, red y cerramiento de vidrio y malla.
// Las medidas son las mismas que usa la física (src/physics.js).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { shiny, reflectFromPlace } from './reflections.js';
import { HALF_W, HALF_L, SERVICE_Z, FENCE, netHeight } from '../physics.js';

export function buildCourt(scene, renderer) {
  const enclosure = walls(), middle = net(), ground = floor(renderer);
  scene.add(ground, middle.group, enclosure.group);
  return { ground, netHit: middle.hit, moveNet: middle.move, nearWall: enclosure.nearWall, hitNear: enclosure.hitNear, setNight: enclosure.setNight };
}

// El relieve del césped: un cuadrado de hebras que se repite por toda la cancha sin que se noten los bordes.
// Se dibuja acá, sin bajar ninguna imagen.
const TURF = {
  size: 1.7,       // cuánto mide el cuadrado (m)
  px: 512,         // y en píxeles
  blades: 30000,   // hebras
  relief: 2,     // cuánto cambia la luz entre una hebra y otra
  shade: 0.6,     // cuánto se oscurece el fondo entre las hebras
};

function turf() {
  const { px, blades, relief } = TURF, high = new Float32Array(px * px);
  const at = (x, y) => ((y + px) % px) * px + ((x + px) % px);   // lo que se sale por un lado entra por el otro
  for (let i = 0; i < blades; i++) {
    const x = Math.random() * px, y = Math.random() * px, long = 5 + Math.random() * 8, top = 0.35 + Math.random() * 0.65;
    const turn = Math.PI / 2 + (Math.random() - 0.5) * 2.2;   // casi todas peinadas a lo largo de la cancha
    for (let d = 0; d < long; d++) {
      const k = at(Math.floor(x + Math.cos(turn) * d), Math.floor(y + Math.sin(turn) * d));
      high[k] = Math.max(high[k], top * (0.4 + 0.6 * d / long));   // la hebra sube hacia la punta
    }
  }
  const data = new Uint8Array(px * px * 4);
  let sum = 0;
  for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) {
    const nx = (high[at(x - 1, y)] - high[at(x + 1, y)]) * relief, ny = (high[at(x, y - 1)] - high[at(x, y + 1)]) * relief;
    const n = Math.hypot(nx, ny, 1), k = at(x, y);
    data.set([(nx / n * 0.5 + 0.5) * 255, (ny / n * 0.5 + 0.5) * 255, (0.5 / n + 0.5) * 255, high[k] * 255], k * 4);
    sum += high[k];
  }
  const tex = new THREE.DataTexture(data, px, px);   // color: hacia dónde mira cada punto; transparencia: su altura
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(HALF_W * 2 / TURF.size, HALF_L * 2 / TURF.size);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;   // de lejos se alisa solo, sin titilar
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return { tex, middle: sum / (px * px) };
}

function floor(renderer) {
  const PX = 102.4;   // píxeles por metro
  const W = HALF_W * 2, L = HALF_L * 2;
  const cv = document.createElement('canvas');
  cv.width = W * PX; cv.height = L * PX;
  const g = cv.getContext('2d');
  g.fillStyle = '#1d5cc2';
  g.fillRect(0, 0, cv.width, cv.height);
  for (let s = 0; s < 5; s += 2) { g.fillStyle = 'rgba(255,255,255,0.028)'; g.fillRect(s * 2 * PX, 0, 2 * PX, cv.height); }
  for (let i = 0; i < 90000; i++) {
    g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,18,60,0.12)';
    g.fillRect(Math.random() * cv.width, Math.random() * cv.height, 1.6, 1.6);
  }
  // Líneas de 5 cm: las de saque y la central, que sobresale 20 cm
  // Desgaste horneado en la textura existente, sin materiales adicionales.
  for (const x of [.25,.75]) for (const z of [.12,.35,.65,.88]) {
    const cx = x*cv.width, cy = z*cv.height;
    const wear = g.createRadialGradient(cx,cy,0,cx,cy,225);
    wear.addColorStop(0,'rgba(178,211,231,.095)');
    wear.addColorStop(1,'rgba(178,211,231,0)');
    g.fillStyle = wear; g.fillRect(cx-225,cy-225,450,450);
  }
  g.fillStyle = '#f2f5fa';
  const lw = 0.05 * PX, y = z => (z + HALF_L) * PX;
  for (const z of [-SERVICE_Z, SERVICE_Z]) g.fillRect(0, y(z) - lw / 2, cv.width, lw);
  g.fillRect(cv.width / 2 - lw / 2, y(-SERVICE_Z - 0.2), lw, y(SERVICE_Z + 0.2) - y(-SERVICE_Z - 0.2));

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const grass = turf();
  grass.tex.anisotropy = tex.anisotropy;
  const material = new THREE.MeshStandardMaterial({ map: tex, normalMap: grass.tex, roughness: 0.93 });
  material.onBeforeCompile = sh => {   // entre las hebras entra menos luz; en promedio, el color queda igual
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      diffuseColor.rgb *= 1.0 + ${TURF.shade.toFixed(2)} * (texture2D(normalMap, vNormalMapUv).a - ${grass.middle.toFixed(3)});`);
  };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(W, L), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.receiveShadow = true;
  return mesh;
}

// Cómo se mueve la red cuando la toca la pelota
const NET = {
  deep: 0.32,     // cuánto se hunde con el golpe más fuerte (m)
  drop: 0.2,      // y cuánto baja la faja: de frente es lo que más se ve (m)
  wide: 0.85,     // qué tan lejos del golpe se nota, a lo ancho (m)
  tall: 0.45,     // y a lo alto (m)
  swings: 2.6,    // idas y vueltas por segundo
  calm: 4.2,      // qué tan rápido se queda quieta
  time: 1.4,      // cuándo deja de calcularse (s)
};

function net() {
  const group = new THREE.Group();
  const W = HALF_W * 2;
  const cv = document.createElement('canvas'); cv.width = cv.height = 32;
  const g = cv.getContext('2d');
  g.strokeStyle = 'rgba(14,16,22,1)'; g.lineWidth = 4; g.strokeRect(0, 0, 32, 32);
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(W / 0.045, 0.9 / 0.045);
  tex.anisotropy = 8;

  // Plano de 10 m cuyo borde superior sigue la altura reglamentaria (0,88 m al centro, 0,92 m en los postes)
  const bent = (bottom, height, rows) => {
    const geo = new THREE.PlaneGeometry(W, 1, 40, rows), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const top = netHeight(p.getX(i));
      const low = bottom ?? top - height;
      p.setY(i, low + (top - low) * (p.getY(i) + 0.5));
    }
    return geo;
  };
  const mesh = new THREE.Mesh(bent(0.03, 0, 8), new THREE.MeshStandardMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: false, roughness: 1 }));
  group.add(mesh);
  const band = new THREE.Mesh(bent(null, 0.075, 1), new THREE.MeshStandardMaterial({ color: 0xf6f6f6, side: THREE.DoubleSide, roughness: 0.6 }));
  band.position.z = 0.004;
  band.castShadow = true;
  group.add(band);

  const steel = shiny(new THREE.MeshStandardMaterial({ color: 0x15181f, roughness: 0.3, metalness: 0.6 }), 2);
  for (const s of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.0, 0.08), steel);
    post.position.set(s * (HALF_W + 0.1), 0.5, 0);
    post.castShadow = true;
    group.add(post);
  }

  // El golpe hunde la red hacia donde iba la pelota y después tiembla hasta quedar quieta
  let blow = null;
  const parts = [mesh, band].map(({ geometry }) => ({ p: geometry.attributes.position, rest: geometry.attributes.position.array.slice() }));
  const hit = (x, y, dir, force) => { blow = { x, y, dir, force, t: 0 }; };
  const move = dt => {
    if (!blow || !dt) return;
    blow.t += dt;
    const over = blow.t > NET.time;
    const wave = over ? 0 : blow.force * Math.exp(-NET.calm * blow.t) * Math.sin(2 * Math.PI * NET.swings * blow.t);
    for (const { p, rest } of parts) {
      for (let i = 0; i < p.count; i++) {
        const x = rest[i * 3], y = rest[i * 3 + 1];
        const across = Math.exp(-(((x - blow.x) / NET.wide) ** 2)), near = across * Math.exp(-(((y - blow.y) / NET.tall) ** 2));
        const held = Math.min(1, (HALF_W - Math.abs(x)) / 0.6) * Math.min(1, y / 0.25);   // atada a los postes y al piso
        p.setZ(i, blow.dir * NET.deep * wave * near * held);
        p.setY(i, y - NET.drop * wave * across * held * y);
      }
      p.needsUpdate = true;
    }
    if (over) blow = null;
  };
  return { group, hit, move };
}

// Fondos: 3 m de vidrio + 1 m de malla. Laterales: vidrio de 3 m y de 2 m, y alambrado de 2,5 m en el centro.
// Lo cercano a la cámara (tu fondo y tus laterales hasta 6 m de la red) va casi invisible para que no tape
// a tu jugador: brilla un momento cuando le pega la pelota (hitNear) y se ve cuando la cámara gira para mostrar el rebote (nearWall, de 0 a 1).
function walls() {
  const group = new THREE.Group();
  const T = 0.012;

  const streaks = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = 'rgb(66,66,66)'; g.fillRect(0, 0, 256, 256);
    g.translate(128, 128); g.rotate(-0.55); g.translate(-128, -128);
    const band = (x, w, a) => {
      const gr = g.createLinearGradient(x, 0, x + w, 0);
      gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, `rgba(255,255,255,${a})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(x, -300, w, 900);
    };
    // Reflejos suaves para que se distinga la pelota contra el fondo.
    band(30, 92, 0.32); band(118, 10, 0.23); band(168, 56, 0.18);
    g.resetTransform();
    const sky = g.createLinearGradient(0, 0, 0, 256);
    sky.addColorStop(0, 'rgba(220,240,255,0.28)');
    sky.addColorStop(0.55, 'rgba(220,240,255,0)');
    g.fillStyle = sky;
    g.fillRect(0, 0, 256, 256);
    return new THREE.CanvasTexture(c);
  })();
  const glassMat = opacity => new THREE.MeshPhysicalMaterial({
    color: 0xe3faff, alphaMap: streaks, transparent: true, opacity, roughness: 0.04, metalness: 0,
    clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.2, side: THREE.DoubleSide, depthWrite: false,
  });
  const glassFar = shiny(glassMat(0.5), 2.2);
  // El vidrio es casi transparente, pero lo que refleja no: se suma aparte, para que no se pierda con la transparencia
  glassFar.onBeforeCompile = sh => {
    reflectFromPlace(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 shine = clamp(outgoingLight - totalDiffuse, 0.0, 1.0);
      float seen = min(1.0, diffuseColor.a + max(shine.r, max(shine.g, shine.b)));
      outgoingLight = (totalDiffuse * diffuseColor.a + shine) / max(seen, 0.001);
      diffuseColor.a = seen;
      #include <opaque_fragment>`);
  };
  // El cercano es un tinte liso: sin reflejos ni vetas, y más barato de dibujar
  const glassNear = new THREE.MeshBasicMaterial({ color: 0xbff7ec, transparent: true, opacity: 0, depthWrite: false });
  const edgeFar = new THREE.LineBasicMaterial({ color: 0xbff7ec, transparent: true, opacity: 1 });
  const edgeNear = new THREE.LineBasicMaterial({ color: 0xa6f0e2, transparent: true, opacity: 0.35 });

  const meshTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d');
    g.strokeStyle = 'rgba(10,12,16,1)'; g.lineWidth = 9; g.strokeRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
    return t;
  })();
  const meshFar = new THREE.MeshStandardMaterial({ map: meshTex, transparent: true, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false, roughness: 0.6, metalness: 0.4 });
  const meshNear = meshFar.clone(); meshNear.opacity = 0.22;
  // Cuando la cámara queda pegada a la malla, sus cuadraditos se verían gigantes: de cerca se desvanece
  meshNear.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      diffuseColor.a *= smoothstep(4.0, 9.0, length(vViewPosition));`);
  };
  const steel = shiny(new THREE.MeshStandardMaterial({ color: 0x14171d, roughness: 0.3, metalness: 0.7 }), 2);

  const steelNear = steel.clone();
  Object.assign(steelNear, { transparent: true, depthWrite: false });

  const place = (obj, x, y, z, ry) => { obj.position.set(x, y, z); obj.rotation.y = ry; group.add(obj); return obj; };
  const glass = (w, h, x, z, ry, near) => {
    const geo = new THREE.BoxGeometry(w - 0.016, h, T);
    place(new THREE.Mesh(geo, near ? glassNear : glassFar), x, h / 2, z, ry);
    place(new THREE.LineSegments(new THREE.EdgesGeometry(geo), near ? edgeNear : edgeFar), x, h / 2, z, ry);
  };
  const mesh = (w, h, x, y0, z, ry, near) => {
    const geo = new THREE.PlaneGeometry(w, h), uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 0.05, uv.getY(i) * h / 0.05);
    place(new THREE.Mesh(geo, near ? meshNear : meshFar), x, y0 + h / 2, z, ry);
    if (near) return;
    for (const yy of y0 > 0 ? [y0, y0 + h] : [y0 + h]) place(new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, 0.05), steel), x, yy, z, ry);
  };
  const post = (x, z, y0, y1, near) => {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.07, y1 - y0, 0.07), near ? steelNear : steel);
    p.castShadow = true;
    place(p, x, (y0 + y1) / 2, z, 0);
  };

  const RY = Math.PI / 2;
  for (const s of [-1, 1]) {
    const near = s < 0;
    for (let i = 0; i < 5; i++) glass(2, 3, -4 + i * 2, s * HALF_L, 0, near);
    mesh(10, 1, 0, 3, s * HALF_L, 0, near);
    if (!near) for (const x of [-3, -1, 1, 3]) post(x, s * (HALF_L + 0.05), 3, 4);
    for (const sx of [-1, 1]) {
      glass(2, 3, sx * HALF_W, s * 9, RY, near);
      glass(2, 2, sx * HALF_W, s * 7, RY, near);
      mesh(2, 1, sx * HALF_W, 3, s * 9, RY, near);
      mesh(2, FENCE - 2, sx * HALF_W, 2, s * 7, RY, near);
      post(sx * (HALF_W + 0.05), s * (HALF_L + 0.05), 0, 4, near);
      post(sx * (HALF_W + 0.05), s * 8, 0, 4, near);
      post(sx * (HALF_W + 0.05), s * 6, 0, FENCE, near);
    }
  }
  for (const sx of [-1, 1]) {
    mesh(12, FENCE, sx * HALF_W, 0, 0, RY, false);
    for (const z of [-4, -2, 0, 2, 4]) post(sx * (HALF_W + 0.05), z, 0, FENCE);
  }
  // Las piezas fijas comparten una llamada por material y tipo de sombra.
  // Los vidrios quedan separados para ordenar sus transparencias con la cámara.
  for (const material of [steel, steelNear, meshFar, meshNear, edgeFar, edgeNear]) {
    for (const shadow of [false, true]) {
      const parts = group.children.filter(o => o.material === material && o.castShadow === shadow);
      if (parts.length < 2) continue;
      const geometry = mergeGeometries(parts.map(o => {
        o.updateMatrix();
        return o.geometry.applyMatrix4(o.matrix);
      }));
      const batch = parts[0].isLineSegments
        ? new THREE.LineSegments(geometry, material)
        : new THREE.Mesh(geometry, material);
      batch.castShadow = shadow;
      group.remove(...parts);
      group.add(batch);
    }
  }
  let flash = 0;
  const nearWall = (k, dt = 0) => {
    flash = Math.max(0, flash - dt * 2.5);
    glassNear.opacity = 0.008 + 0.09 * k + 0.2 * flash;
    edgeNear.opacity = 0.06 + 0.6 * k + 0.5 * flash;
    meshNear.opacity = 0.04 + 0.06 * k;
    steelNear.opacity = 0.2 + 0.75 * k;
  };
  nearWall(0);
  const setNight = on => {
    glassFar.opacity = on ? 0.22 : 0.45;
    edgeFar.opacity = on ? 0.58 : 0.78;
  };
  return { group, nearWall, hitNear: () => { flash = 1; }, setNight };
}
