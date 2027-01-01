// Retoque de la imagen final: resplandor de lo que brilla (bloom) y ajuste de color, como en el cine (color grading).
// La escena se dibuja primero en una imagen intermedia; lo más brillante se difumina en tamaños cada vez más chicos y se le suma encima.
import * as THREE from 'three';

const LEVELS = 5;            // cuántas veces se achica: más niveles, resplandor más ancho
const LOOK = { threshold: 1.7, glow: 0.55, saturation: 1.14, contrast: 0.22, vignette: 0.28 };

const VERTEX = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const pass = (uniforms, fragmentShader, extra = {}) => new THREE.ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, ...extra });

export class Glow {
  constructor(renderer) {
    this.renderer = renderer;
    const target = (samples = 0) => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples, depthBuffer: samples > 0 });
    this.full = target(4);
    this.small = Array.from({ length: LEVELS }, () => target());
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    // Al achicar se promedian 4 puntos; la primera vez, además, queda sólo lo brillante
    this.shrink = pass({ map: { value: null }, texel: { value: new THREE.Vector2() }, threshold: { value: 0 } }, `
      varying vec2 vUv; uniform sampler2D map; uniform vec2 texel; uniform float threshold;
      vec3 take(vec2 d) {
        vec3 c = min(texture2D(map, vUv + d * texel).rgb, vec3(12.0));
        float top = max(c.r, max(c.g, c.b));
        return threshold > 0.0 ? c * smoothstep(threshold, threshold * 2.0, top) : c;
      }
      void main() { gl_FragColor = vec4((take(vec2(-1, -1)) + take(vec2(1, -1)) + take(vec2(-1, 1)) + take(vec2(1, 1))) * 0.25, 1.0); }`);
    // Al agrandar se suaviza y se suma al nivel de arriba
    this.grow = pass({ map: { value: null }, texel: { value: new THREE.Vector2() } }, `
      varying vec2 vUv; uniform sampler2D map; uniform vec2 texel;
      void main() {
        // Cuatro muestras bilineales suavizan el halo al ampliar la imagen.
        vec2 d = texel * 0.6;
        vec3 c = texture2D(map, vUv + d).rgb + texture2D(map, vUv - d).rgb
               + texture2D(map, vUv + vec2(d.x, -d.y)).rgb
               + texture2D(map, vUv + vec2(-d.x, d.y)).rgb;
        gl_FragColor = vec4(c * 0.25, 1.0);
      }`, { blending: THREE.AdditiveBlending, transparent: true });
    this.final = pass({ map: { value: this.full.texture }, bloom: { value: this.small[0].texture }, ...Object.fromEntries(Object.entries(LOOK).map(([k, value]) => [k, { value }])) }, `
      varying vec2 vUv; uniform sampler2D map, bloom; uniform float glow, saturation, contrast, vignette;
      void main() {
        gl_FragColor = vec4(texture2D(map, vUv).rgb + texture2D(bloom, vUv).rgb * glow, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        vec3 c = clamp(gl_FragColor.rgb, 0.0, 1.0);
        c = mix(c, c * c * (3.0 - 2.0 * c), contrast);
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = mix(vec3(l), c, saturation);
        c += mix(vec3(-0.008, 0.0, 0.022), vec3(0.014, 0.005, -0.012), smoothstep(0.1, 0.75, l));   // sombras frías, luces cálidas
        vec2 d = vUv - 0.5;
        c *= 1.0 - vignette * smoothstep(0.2, 0.75, dot(d, d) * 1.6);
        c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;   // evita franjas en el cielo
        gl_FragColor = vec4(c, 1.0);
      }`, { toneMapped: true });
  }

  setSize(width, height) {   // en píxeles reales
    this.full.setSize(width, height);
    this.small.forEach((t, i) => t.setSize(Math.max(2, width >> (i + 1)), Math.max(2, height >> (i + 1))));
  }

  draw(material, to) {
    this.quad.material = material;
    this.renderer.setRenderTarget(to);
    this.renderer.render(this.quad, this.flat);
  }

  render(scene, camera) {
    const { renderer, full, small, shrink, grow } = this;
    renderer.setRenderTarget(full);
    renderer.render(scene, camera);
    small.forEach((to, i) => {
      const from = i ? small[i - 1] : full;
      shrink.uniforms.map.value = from.texture;
      shrink.uniforms.texel.value.set(0.5 / from.width, 0.5 / from.height);
      shrink.uniforms.threshold.value = i ? 0 : LOOK.threshold;
      this.draw(shrink, to);
    });
    renderer.autoClear = false;   // lo que sigue se suma, no reemplaza
    for (let i = LEVELS - 1; i > 0; i--) {
      grow.uniforms.map.value = small[i].texture;
      grow.uniforms.texel.value.set(1 / small[i].width, 1 / small[i].height);
      this.draw(grow, small[i - 1]);
    }
    renderer.autoClear = true;
    this.draw(this.final, null);
  }

  dispose() {
    [this.full, ...this.small].forEach(t => t.dispose());
    [this.shrink, this.grow, this.final, this.quad.geometry].forEach(o => o.dispose());
  }
}
