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
// festejo: el que hace al ganar un game o el partido. Las opciones están en src/view/moves.js, más 'choque'
//   (choque los 5 con el compañero, ver src/view/choque.js; en 1 contra 1 hace 'musculo').
export const DEFAULT_HEIGHT = 1.72;

export const ROSTER = [
  {
    id: 'pajaro', name: 'Pájaro', height: 1.78, festejo: 'cielo', accent: 0x2f7d57,
    stats: { velocidad: 3, potencia: 3, precision: 4 },
    look: {
      model: 'pajaro',
      skin: 0xcd9776, shirt: 0x541a2c, trim: 0x3a101d, shorts: 0x15161a, racket: 0xd4ff3f,
      hair: { style: 'entradas', color: 0x2a211c },
      beard: { style: 'corta', color: 0x77706a },
      glasses: 'marco',
    },
  },
  {
    id: 'jochi', name: 'Jochi', height: 1.65, festejo: 'baile', accent: 0x2aa7d8,
    stats: { velocidad: 4, potencia: 4, precision: 2 },
    look: {
      model: 'jochi',   // hecho en Blender; lo que sigue es para la versión liviana, salvo remera, vivos y pala
      skin: 0xb57d5c, shirt: 0xff5b35, racket: 0x39d0ff,
      hair: { style: 'pelado' },
      cap: { crown: 0x17181c, brim: 0x17181c, under: 0x6fd0f0, patch: 0xc9ccd0, logo: 0x5f646b },
    },
  },
  {
    id: 'paloma', name: 'Paloma', height: 1.66, festejo: 'choque', accent: 0x7a8b45,
    stats: { velocidad: 2, potencia: 4, precision: 4 },
    look: {
      model: 'paloma',
      skin: 0xcf9674, shirt: 0x3f7ccb, trim: 0x2f62a8, heather: 1, racket: 0xff8a2a,
      hair: { style: 'corto', color: 0x654a30 },
    },
  },
  {
    id: 'fer', name: 'Fer', height: 1.72, festejo: 'punio', accent: 0x3f63c9,
    stats: { velocidad: 4, potencia: 3, precision: 3 },
    look: {
      model: 'fer',
      skin: 0xc08863, shirt: 0xa3a6ab, trim: 0x6d7076, racket: 0xf5c542,
      hair: { style: 'rapado', color: 0x4d4642 },
      beard: { style: 'corta', color: 0x4d4642 },
      cap: { crown: 0x1b1c20, brim: 0x1b1c20, under: 0x1b1c20 },
    },
  },
  {
    id: 'tincho', name: 'Tincho', height: 1.70, festejo: 'brazos', accent: 0x8a5cc9,
    stats: { velocidad: 3, potencia: 4, precision: 3 },
    look: {
      model: 'tincho',
      skin: 0xd49e7e, shirt: 0x3b3d44, trim: 0x2b2d32, shorts: 0x15161a, racket: 0xff3d7f, eyes: 0x7f9aaa,
      hair: { style: 'corto', color: 0x8f887e },
      beard: { style: 'corta', color: 0x6a5c50 },
    },
  },
  {
    id: 'gato', name: 'Gato', height: 1.75, festejo: 'avion', accent: 0x3f9a8f,
    stats: { velocidad: 5, potencia: 2, precision: 3 },
    look: {
      model: 'gato',
      skin: 0xcb9270, shirt: 0x86a5c4, trim: 0x7492b1, heather: 0.7, shorts: 0x45424a, racket: 0x7cff6b,
      hair: { style: 'corto', color: 0x35251b },
      beard: { style: 'corta', color: 0x4d2e1e },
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

// Cada uno juega con su propia ropa (look.shirt); del equipo es sólo el short, salvo que tenga uno propio (look.shorts)
export const TEAM_KITS = [
  { shorts: 0x161c2b },
  { shorts: 0x0f1c3f },
];

export const byId = id => ROSTER.find(p => p.id === id);

// Tu jugador más los sorteados entre los demás: [vos, compañero, rival, rival], o [vos, rival] con size 2
export function drawLineup(myId, rand = Math.random, size = 4) {
  const others = ROSTER.filter(p => p.id !== myId);
  for (let i = others.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [others[i], others[j]] = [others[j], others[i]];
  }
  return [byId(myId), ...others.slice(0, size - 1)];
}
