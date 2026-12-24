// Los jugadores: amigos convertidos en personajes low-poly.
// Sólo se guardan rasgos y características; las fotos no se usan en el juego.
// No importa Three.js: los colores son números hexadecimales.
//
// Características, de 1 a 5:
//   velocidad: cuánto corre y qué rápido reacciona al golpe rival
//   potencia:  qué tan fuerte salen los golpes (más difíciles de devolver)
//   precision: qué tan seguido la pone donde apunta, y cuántas pifias hace
// Todos suman 10, así ningún amigo es "mejor" que otro: cambia el estilo, no el nivel.
// La dificultad del partido sale de quién juega en cada pareja.

// height: altura real en metros (si falta, se usa DEFAULT_HEIGHT).
// festejo: el que hace al ganar un game o el partido (las opciones están en src/view/moves.js).
export const DEFAULT_HEIGHT = 1.72;

export const ROSTER = [
  {
    id: 'pajaro', name: 'Pájaro', height: 1.78, festejo: 'cielo', accent: 0x2f7d57,
    stats: { velocidad: 3, potencia: 3, precision: 4 },
    look: {
      skin: 0xd6a082, shirt: 0x2e4a3a, racket: 0xd4ff3f,
      hair: { style: 'entradas', color: 0x3a302b },
      beard: { style: 'corta', color: 0x77706a },
      glasses: 'marco',
    },
  },
  {
    id: 'jochi', name: 'Jochi', height: 1.66, festejo: 'baile', accent: 0x2aa7d8,
    stats: { velocidad: 4, potencia: 4, precision: 2 },
    look: {
      skin: 0xb57d5c, shirt: 0x1d1e22, racket: 0x39d0ff,
      hair: { style: 'pelado' },
      cap: { crown: 0x17181c, brim: 0x17181c, under: 0x6fd0f0, patch: 0xc9ccd0, logo: 0x5f646b },
    },
  },
  {
    id: 'paloma', name: 'Paloma', height: 1.66, festejo: 'musculo', accent: 0x7a8b45,
    stats: { velocidad: 2, potencia: 4, precision: 4 },
    look: {
      skin: 0xe2b294, shirt: 0x5c6b3f, pattern: 'camuflado', racket: 0xff8a2a,
      hair: { style: 'corto', color: 0x8b8178 },
    },
  },
  {
    id: 'fer', name: 'Fer', height: 1.72, festejo: 'punio', accent: 0x3f63c9,
    stats: { velocidad: 4, potencia: 3, precision: 3 },
    look: {
      skin: 0xbf8866, shirt: 0x151518, racket: 0xf5c542,
      hair: { style: 'rapado', color: 0x1f1a17 },
      beard: { style: 'tupida', color: 0x221b18 },
      glasses: 'sol',
      cap: { crown: 0x221d1b, brim: 0x221d1b, under: 0x221d1b, patch: 0x3f83c9 },
    },
  },
  {
    id: 'tincho', name: 'Tincho', height: 1.70, festejo: 'brazos', accent: 0x8a5cc9,
    stats: { velocidad: 3, potencia: 4, precision: 3 },
    look: {
      skin: 0xd09d7e, shirt: 0x3c3d42, racket: 0xff3d7f, eyes: 0x6cc5e8,
      hair: { style: 'corto', color: 0x8f887e },
      beard: { style: 'corta', color: 0x6a5c50 },
    },
  },
  {
    id: 'gato', name: 'Gato', height: 1.75, festejo: 'avion', accent: 0x3f9a8f,
    stats: { velocidad: 5, potencia: 2, precision: 3 },
    look: {
      skin: 0xdfa384, shirt: 0x4d74a8, racket: 0x7cff6b,
      hair: { style: 'rapado', color: 0x9a5a36 },
      beard: { style: 'corta', color: 0x9a5a36 },
      cap: { crown: 0x56653b, brim: 0x4b5932, under: 0x3f4a2a, backwards: true },
    },
  },
];

export const STAT_LABELS = [['velocidad', 'VEL'], ['potencia', 'POT'], ['precision', 'PRE']];

// Traduce las características (1 a 5) a los números que usa el juego
export function abilities(stats) {
  const { velocidad = 3, potencia = 3, precision = 3 } = stats ?? {};
  return {
    speed: 4.25 + 0.4 * (velocidad - 3),       // m/s corriendo
    reaction: 0.3 - 0.035 * (velocidad - 3),   // s hasta reaccionar al golpe rival
    reach: 0.92 + 0.03 * (velocidad - 3),      // m de alcance con la pala
    power: 1 + 0.07 * (potencia - 3),          // multiplica la velocidad del golpe
    risk: 0.055 - 0.011 * (precision - 3),     // probabilidad de pifiar
    aim: 0.6 - 0.1 * (precision - 3),          // desvío típico respecto de donde apunta (m)
  };
}

// En la cancha cada equipo usa su color de remera; la remera propia se ve en la tarjeta
export const TEAM_KITS = [
  { shirt: 0xff5b35, shorts: 0x161c2b },
  { shirt: 0xf4f6fa, shorts: 0x0f1c3f },
];

export const byId = id => ROSTER.find(p => p.id === id);

// Tu jugador más tres sorteados entre los demás: [vos, compañero, rival, rival]
export function drawLineup(myId, rand = Math.random) {
  const others = ROSTER.filter(p => p.id !== myId);
  for (let i = others.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [others[i], others[j]] = [others[j], others[i]];
  }
  return [byId(myId), ...others.slice(0, 3)];
}
