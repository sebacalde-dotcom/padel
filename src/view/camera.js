// Cámara del partido: va detrás de tu jugador, cerca y con ángulo abierto, y lo sigue.
// Cuando la pelota te pasa y va a pegar en tu pared, gira de costado para que veas el rebote.
import * as THREE from 'three';
import { predict } from '../physics.js';

const rad = THREE.MathUtils.degToRad;
const clamp = THREE.MathUtils.clamp;
const FOV = 50;
const PLAY = { back: 5.6, height: 2.9 };    // metros detrás del jugador y altura
const WALL = { back: 6.2, height: 3.3 };
const PITCH = rad(8);                    // cuánto mira hacia abajo
const LIFT = rad(12);                     // cuánto puede levantar la vista para seguir un globo
const MAX_TURN = rad(40);                 // giro cuando la pelota va a la pared
const ANTICIPATE = 0.6;                   // empieza a girar estos segundos antes del rebote
const GO = 0.3, BACK = 0.5;               // qué tan lento gira al ir y al volver (s)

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
  constructor() {
    this.three = new THREE.PerspectiveCamera(FOV, 1, 0.1, 200);
    this.wall = false;                 // ¿está mostrando tu pared?
    this.turnTo = 0;
    this.amount = new Smooth(0);       // 0: cámara del punto · 1: cámara de la pared
    this.turn = new Smooth(0);
    this.x = new Smooth(1.6);
    this.z = new Smooth(-7);
    this.lift = new Smooth(0);
    this.stick = null;                 // dirección y giro con que empezaste a empujar el joystick
    // Quien pidió menos movimiento en su dispositivo no tiene el giro
    this.maxTurn = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : MAX_TURN;
  }

  resize(aspect) {
    this.three.aspect = aspect;
    this.three.fov = Math.min(75, FOV * Math.max(1, 1.8 / aspect) ** 0.75);   // en pantallas angostas abre más
    this.three.updateProjectionMatrix();
  }

  update(game, dt) {
    const me = game.human ?? game.players[0], { ball } = game;
    const incoming = game.state === 'rally' && game.ref.live && game.ref.hitter === 1;
    if (!incoming) {
      this.wall = false;
    } else if (!this.wall && ball.z < me.z) {
      // Sólo gira si la pelota ya te pasó y va a tu mitad: las del compañero no mueven la cámara
      const hit = predict(ball, ANTICIPATE).find(p => p.wall && p.z < -5);
      if (hit && hit.x * me.half > -0.5) {
        this.wall = true;
        this.turnTo = -(Math.sign(me.x) || me.half) * this.maxTurn;   // se corre hacia el centro de la cancha
      }
    }

    const time = this.wall ? GO : BACK;
    const k = this.amount.to(this.wall ? 1 : 0, time, dt);
    const turn = this.turn.to(this.wall ? this.turnTo : 0, time, dt);
    const x = this.x.to(me.x * 0.8, 0.35, dt), z = this.z.to(me.z, 0.35, dt);
    const back = PLAY.back + (WALL.back - PLAY.back) * k;
    const height = PLAY.height + (WALL.height - PLAY.height) * k;

    const pos = this.three.position, fx = -Math.sin(turn), fz = Math.cos(turn);   // hacia dónde mira
    pos.set(x - fx * back, height, z - fz * back);

    // Si la pelota va alta y adelante, levanta la vista para no perderla
    const ahead = (ball.x - pos.x) * fx + (ball.z - pos.z) * fz;
    const top = rad(this.three.fov) / 2 - PITCH - rad(3);
    const over = ball.active && ahead > 1 ? Math.atan2(ball.y - pos.y, ahead) - top : 0;
    const pitch = PITCH - this.lift.to(clamp(over, 0, LIFT), 0.25, dt);
    this.three.lookAt(pos.x + fx * Math.cos(pitch), pos.y - Math.sin(pitch), pos.z + fz * Math.cos(pitch));
  }

  // Pasa el joystick de "como se ve en pantalla" a los ejes de la cancha.
  // Mientras lo mantenés apretado para el mismo lado seguís corriendo derecho, aunque la cámara gire.
  // La puntería (aim) es siempre izquierda o derecha mirando a la red.
  toCourt({ x, y, shot }) {
    if (Math.hypot(x, y) < 0.2) {
      this.stick = null;
    } else {
      const angle = Math.atan2(y, x);
      const moved = this.stick && Math.abs(Math.atan2(Math.sin(angle - this.stick.angle), Math.cos(angle - this.stick.angle)));
      if (!this.stick || moved > 0.6) this.stick = { angle, turn: this.turn.value };
    }
    const turn = this.stick?.turn ?? this.turn.value;
    const c = Math.cos(turn), s = Math.sin(turn);
    return { x: x * c + y * s, y: y * c - x * s, aim: x, shot };
  }
}
