// Cámaras del partido: van detrás de tu jugador (o alta, tipo tele) y se eligen con un botón o con C.
// Cuando la pelota te pasa y va a pegar en tu pared, giran de costado para que veas el rebote.
import * as THREE from 'three';
import { predict } from '../physics.js';

const rad = THREE.MathUtils.degToRad;
const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;

// Los números de cada cámara (metros y grados):
//   fov: ángulo de la lente (menos = más zoom) · back y height: cuánto atrás de tu jugador y qué tan alta
//   pitch: cuánto mira hacia abajo · followX y followZ: cuánto te sigue (de 0 a 1) · ease: demora en seguirte (s)
//   lift: cuánto puede abrirse para arriba en un globo · away: cuánto se aleja además en un globo · turn: giro hacia tu pared (0: no gira)
//   wall...: lo mismo, mientras muestra el rebote en tu pared
export const CAMERAS = {
  principal: { name: 'Principal', fov: 34, back: 8, height: 4, pitch: 14, followX: 0.8, followZ: 1, ease: 0.35, lift: 18, away: 0, turn: 40,
    wallFov: 46, wallBack: 6.8, wallHeight: 3.6, wallPitch: 11 },
  cerca: { name: 'Cerca', fov: 52, back: 4.3, height: 2.6, pitch: 10, followX: 1, followZ: 1, ease: 0.22, lift: 24, away: 3, turn: 40,
    wallFov: 52, wallBack: 5.4, wallHeight: 3.1, wallPitch: 11 },
  tv: { name: 'TV', fov: 30, back: 24, height: 11, pitch: 24, followX: 0.2, followZ: 0, ease: 0.8, lift: 16, away: 0, turn: 0,
    wallFov: 30, wallBack: 24, wallHeight: 11, wallPitch: 24 },
};
// En el celular (apaisado, con los botones a la derecha) siguen menos de costado y abren un poco más,
// así tu compañero no queda detrás de los botones
const PHONE = {
  principal: { followX: 0.4, fov: 38, wallFov: 51 },
  cerca: { followX: 0.4, fov: 58, wallFov: 58 },
};
// En 1 contra 1 no hay compañero que cuidar y corrés todo el ancho: te sigue más y abre menos, así el rival se ve más grande
const PHONE_SINGLES = {
  principal: { followX: 0.65, fov: 36, wallFov: 48 },
  cerca: { followX: 0.8, fov: 55, wallFov: 55 },
};
const KEYS = Object.keys(CAMERAS.principal).filter(k => k !== 'name');
const PUSH_IN = { zoom: 0.12, aim: 0.3 };  // al festejar tu equipo un game: cuánto se acerca y cuánto apunta hacia vos
const SWITCH = 0.5;                       // lo que tarda en pasar de una cámara a otra (s)
const ANTICIPATE = 0.6;                   // empieza a girar estos segundos antes del rebote
const GO = 0.3, BACK = 0.5;               // qué tan lento gira al ir y al volver (s)

const base = new THREE.Vector3(), top = new THREE.Vector3(), side = new THREE.Vector3(), ahead3 = new THREE.Vector3(), toMe = new THREE.Vector3();

// Va de a poco hacia `to`, sin arrancar ni frenar de golpe
class Smooth {
  constructor(value) { this.value = value; this.v = 0; }

  to(target, time, dt) {
    const w = 2 / time, x = w * dt, k = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
    const d = this.value - target, tmp = (this.v + w * d) * dt;
    this.v = (this.v - w * tmp) * k;
    this.value = target + (d + tmp) * k;
    return this.value;
  }
}

export class GameCamera {
  constructor(mode = 'principal', phone = false) {
    this.mode = mode;
    this.setPhone(phone);
    this.now = { ...this.table[mode] };   // los números en uso: al cambiar de cámara van de a poco a los de la nueva
    this.from = this.now;
    this.blend = 1;
    this.widen = 1;                    // cuánto abre de más en pantallas angostas
    this.fov = this.now.fov;           // el ángulo de este cuadro, sin contar la pantalla
    this.up = 0;                       // lo que abrió de más para seguir un globo (grados)
    this.three = new THREE.PerspectiveCamera(this.fov, 1, 0.1, 200);
    this.wall = false;                 // ¿está mostrando tu pared?
    this.turnTo = 0;
    this.amount = new Smooth(0);       // 0: cámara del punto · 1: cámara de la pared
    this.turn = new Smooth(0);
    this.x = new Smooth(2);            // dónde sigue a tu jugador
    this.z = new Smooth(-7);
    this.lift = new Smooth(0);
    this.push = new Smooth(0);         // 0 a 1: acercamiento del festejo
    this.stick = null;                 // dirección y giro con que empezaste a empujar el joystick
    // Quien pidió menos movimiento en su dispositivo no tiene el giro ni la transición entre cámaras
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  // Los números de cada cámara: en el celular son otros
  setPhone(phone) {
    this.phone = phone;
    const table = extra => Object.fromEntries(Object.entries(CAMERAS).map(([id, c]) => [id, { ...c, ...(phone && extra[id]) }]));
    this.table = table(PHONE);
    this.singlesTable = table(PHONE_SINGLES);
    if (!this.now) return;
    this.now = { ...this.table[this.mode] };
    this.from = this.now;
    this.blend = 1;
  }

  setMode(mode) {
    this.mode = mode;
    this.from = { ...this.now };
    this.blend = this.calm ? 1 : 0;
    this.wall = false;
    this.stick = null;
  }

  // shift: cuánto se corre la imagen hacia la izquierda, como parte del ancho (para dejarles lugar a los botones)
  resize(aspect, shift = 0) {
    this.three.setViewOffset(aspect, 1, shift * aspect, 0, aspect, 1);   // también pone el aspect
    // En pantallas angostas abre más; en los celulares no tan anchos, un poco más (ahí los botones ocupan más)
    this.widen = Math.max(1, 1.8 / aspect, this.phone ? Math.min(1.22, 2.18 / aspect) : 1) ** 0.75;
    this.zoom();
  }

  zoom() {
    this.three.fov = Math.min(75, this.fov * this.widen) * (1 - PUSH_IN.zoom * this.push.value) + this.up;
    this.three.updateProjectionMatrix();
  }

  // focus: dónde está dibujado tu jugador (en el choque los 5 no coincide con el partido)
  update(game, dt, focus) {
    this.blend = Math.min(1, this.blend + dt / SWITCH);
    const target = (game.singles ? this.singlesTable : this.table)[this.mode], mix = THREE.MathUtils.smoothstep(this.blend, 0, 1), cfg = this.now;
    for (const key of KEYS) cfg[key] = this.blend < 1 ? lerp(this.from[key], target[key], mix) : target[key];

    const me = game.human ?? game.players[0], { ball } = game, at = focus ?? me;
    const cheer = !this.calm && this.mode !== 'tv' && game.last?.winner === 0
      && (game.state === 'match' || (game.state === 'point' && Boolean(game.last.info?.game)));
    const push = this.push.to(cheer ? 1 : 0, cheer ? 0.75 : 0.4, dt);
    const incoming = game.state === 'rally' && game.ref.live && game.ref.hitter === 1;
    if (!incoming || !target.turn) {
      this.wall = false;
    } else if (!this.wall && ball.z < me.z) {
      // Sólo gira si la pelota ya te pasó y es tuya: las del compañero no mueven la cámara
      const hit = predict(ball, ANTICIPATE).find(p => p.wall && p.z < -5);
      if (hit && (game.singles || hit.x * me.half > -0.5)) {   // en 1 contra 1 toda la cancha es tuya
        this.wall = true;
        this.turnTo = -(Math.sign(me.x) || me.half);   // se corre hacia el centro de la cancha
      }
    }

    const time = this.wall ? GO : BACK;
    const k = this.amount.to(this.wall ? 1 : 0, time, dt);
    const turn = this.turn.to(this.wall && !this.calm ? this.turnTo * rad(target.turn) : 0, time, dt);
    const x = this.x.to(at.x, cfg.ease, dt) * cfg.followX, z = this.z.to(at.z, cfg.ease, dt) * cfg.followZ;
    const back = lerp(cfg.back, cfg.wallBack, k), height = lerp(cfg.height, cfg.wallHeight, k);
    const down = rad(lerp(cfg.pitch, cfg.wallPitch, k));
    this.fov = lerp(cfg.fov, cfg.wallFov, k);

    const pos = this.three.position, fx = -Math.sin(turn), fz = Math.cos(turn);   // hacia dónde mira
    pos.set(x - fx * back, height, z - fz * back);

    // Si la pelota va alta, abre el ángulo hacia arriba para no perderla: el borde de abajo no se mueve,
    // así tu jugador no se cae de la pantalla
    const ahead = (ball.x - pos.x) * fx + (ball.z - pos.z) * fz;
    const top = rad(Math.min(75, this.fov * this.widen)) / 2 - down - rad(3);
    const over = ball.active && ahead > 1 ? Math.atan2(ball.y - pos.y, ahead) - top : 0;
    const lift = this.lift.to(clamp(over, 0, rad(cfg.lift)), 0.25, dt);
    this.up = THREE.MathUtils.radToDeg(lift);
    this.zoom();
    const away = cfg.away * lift / rad(cfg.lift);   // las cámaras cercanas, además, toman distancia
    pos.x -= fx * away;
    pos.z -= fz * away;
    const pitch = down - lift / 2;
    ahead3.set(fx * Math.cos(pitch), -Math.sin(pitch), fz * Math.cos(pitch));
    if (push > 0.001) ahead3.lerp(toMe.set(at.x, 1.1, at.z).sub(pos).normalize(), PUSH_IN.aim * push).normalize();
    this.three.lookAt(ahead3.add(pos));
  }

  // Rectángulo en una pantalla de w × h de algo parado en (x, y, z), de alto `tall` y medio ancho `half` (en metros).
  // Devuelve null si quedó detrás de la cámara.
  screenBox(x, y, z, tall, half, w, h) {
    const cam = this.three;
    base.set(x, y, z).project(cam);
    top.set(x, y + tall, z).project(cam);
    side.setFromMatrixColumn(cam.matrixWorld, 0).multiplyScalar(half);
    side.set(side.x + x, side.y + y, side.z + z).project(cam);
    if (base.z > 1 || top.z > 1) return null;
    const r = Math.abs(side.x - base.x) * w / 2;
    return {
      x0: (Math.min(base.x, top.x) + 1) * w / 2 - r, x1: (Math.max(base.x, top.x) + 1) * w / 2 + r,
      y0: (1 - Math.max(base.y, top.y)) * h / 2, y1: (1 - Math.min(base.y, top.y)) * h / 2,
    };
  }

  // Pasa el joystick de "como se ve en pantalla" a los ejes de la cancha.
  // Mientras lo mantenés apretado para el mismo lado seguís corriendo derecho, aunque la cámara gire.
  // La puntería (side y aim) es siempre mirando a la red.
  toCourt({ x, y, ...controls }) {
    if (Math.hypot(x, y) < 0.2) {
      this.stick = null;
    } else {
      const angle = Math.atan2(y, x);
      const moved = this.stick && Math.abs(Math.atan2(Math.sin(angle - this.stick.angle), Math.cos(angle - this.stick.angle)));
      if (!this.stick || moved > 0.6) this.stick = { angle, turn: this.turn.value };
    }
    const turn = this.stick?.turn ?? this.turn.value;
    const c = Math.cos(turn), s = Math.sin(turn);
    return { ...controls, x: x * c + y * s, y: y * c - x * s, side: x };
  }
}
