// Lo que reflejan los vidrios, los postes y las palas: el estadio de verdad, con la luz de ese partido.
// Se le saca una "foto" en todas las direcciones desde el medio de la cancha, una sola vez por ambiente.
import * as THREE from 'three';

const EYE = [0, 1.6, 0];   // desde dónde se saca la foto (m)

// Marca un material para que refleje el estadio. strength: cuánto se nota
export function shiny(material, strength) {
  material.userData.shine = strength;
  return material;
}

// La foto sola sirve para cosas chicas. En un vidrio grande, cada punto tiene que ver el reflejo desde su lugar:
// se busca dónde choca el rayo con una caja del tamaño del estadio (el piso es exacto, por eso se ven bien las líneas).
const BOX = { low: [-15, 0, -24], high: [15, 22, 24] };
const glsl = a => `vec3(${a.map(n => n.toFixed(2)).join(', ')})`;
export function reflectFromPlace(shader) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vPlace;')
    .replace('#include <project_vertex>', '#include <project_vertex>\nvPlace = (modelMatrix * vec4(transformed, 1.0)).xyz;');
  const line = 'reflectVec = inverseTransformDirection( reflectVec, viewMatrix );';
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vPlace;')
    .replace('#include <envmap_physical_pars_fragment>', THREE.ShaderChunk.envmap_physical_pars_fragment.replace(line, `${line}
      vec3 far = max((${glsl(BOX.high)} - vPlace) / reflectVec, (${glsl(BOX.low)} - vPlace) / reflectVec);
      reflectVec = normalize(vPlace + reflectVec * min(far.x, min(far.y, far.z)) - ${glsl(EYE)});`));
}

export class Reflections {
  constructor(renderer, scene) {
    this.renderer = renderer;
    this.scene = scene;
    this.photo = null;
  }

  // keep: lo que sale en la foto (las luces salen siempre). El resto de la escena se esconde un instante
  capture(keep, size) {
    const { renderer, scene } = this;
    const hidden = scene.children.filter(o => o.visible && !keep.includes(o));
    const target = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType });
    const eye = new THREE.CubeCamera(0.1, 250, target);
    eye.position.set(...EYE);
    const shadows = renderer.shadowMap.autoUpdate;
    try {
      hidden.forEach(o => { o.visible = false; });
      renderer.shadowMap.autoUpdate = false;   // las sombras se calculan una vez, no una por cada lado
      renderer.shadowMap.needsUpdate = true;
      eye.update(renderer, scene);
    } finally {
      hidden.forEach(o => { o.visible = true; });
      renderer.shadowMap.autoUpdate = shadows;
      renderer.shadowMap.needsUpdate = true;
    }
    const maker = new THREE.PMREMGenerator(renderer);
    const photo = maker.fromCubemap(target.texture);
    maker.dispose();
    target.dispose();
    this.photo?.dispose();
    this.photo = photo;
  }

  // Les pone la foto a los materiales marcados. Repetirlo cuando cambian los jugadores (traen palas nuevas)
  apply() {
    this.scene.traverse(o => {
      for (const m of [].concat(o.material ?? [])) {
        if (!m.userData.shine) continue;
        if (!m.envMap) m.needsUpdate = true;
        m.envMap = this.photo.texture;
        m.envMapIntensity = m.userData.shine;
      }
    });
  }
}
