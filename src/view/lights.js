// Las luces y la bruma de cada ambiente: día, atardecer y noche.
import { options } from '../extras.js';
import * as THREE from 'three';

// light: versión liviana, para el celular. Devuelve el grupo de luces, para poder sacarlo al cambiar de ambiente
export function buildLights(scene, ambience, light) {
  const group = new THREE.Group();
  ({ dia: day, atardecer: sunset, noche: night })[ambience](scene, group, light);
  scene.add(group);
  return group;
}

function shadows(lamp) {
  lamp.castShadow = true;
  const size = options.quality === 'high' ? 2048 : 1024;
  lamp.shadow.mapSize.set(size,size);
  lamp.shadow.bias = -0.0005;
  lamp.shadow.normalBias = 0.02;
}

function sun(group, color, power, x, y, z) {
  const s = new THREE.DirectionalLight(color, power);
  s.position.set(x, y, z);
  shadows(s);
  Object.assign(s.shadow.camera, { left: -12, right: 12, top: 11, bottom: -11, near: 1, far: 40 });
  s.shadow.camera.updateProjectionMatrix();
  group.add(s);
}

function day(scene, group) {
  scene.fog = new THREE.Fog(0xcfe2f4, 45, 170);
  scene.environmentIntensity = 0.35;
  group.add(new THREE.HemisphereLight(0xcfe4ff, 0x5f7cab, 1.2));
  sun(group, 0xfff6e6, 3, 6, 17, -7);   // sol alto: sombras cortas
}

function sunset(scene, group) {
  scene.fog = new THREE.Fog(0xe0c0b4, 45, 150);   // bruma, detrás de la cancha
  scene.environmentIntensity = 0.3;
  group.add(new THREE.HemisphereLight(0xd8cdf0, 0x55689a, 1.05));
  sun(group, 0xffc283, 3.2, 12, 11, -9);   // sol bajo: sombras largas
}

// Dos reflectores que alumbran sólo la cancha: las tribunas quedan en penumbra. En el celular, uno solo hace sombra
function night(scene, group, light) {
  scene.fog = new THREE.Fog(0x0b1530, 30, 130);
  scene.environmentIntensity = 0.22;
  group.add(new THREE.HemisphereLight(0x8fa8e0, 0x2c3a68, 0.55));
  const spot = (color, power, x, y, z, shadow) => {
    const s = new THREE.SpotLight(color, power, 0, 0.56, 0.75, 0);   // sin pérdida por distancia: más fácil de equilibrar
    s.position.set(x, y, z);
    if (shadow) shadows(s);
    s.shadow.camera.near = 4;
    s.shadow.camera.far = 40;
    group.add(s, s.target);
  };
  spot(0xfff1dc, 2.9, 7, 18, -8, true);     // el principal, del lado de la cámara
  spot(0xcfe0ff, 1.6, -8, 17, 9, !light && options.quality !== 'auto');   // luz de recorte, sin duplicar sombras en automático
}
