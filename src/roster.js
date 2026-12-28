// Los jugadores: amigos convertidos en personajes low-poly.
// Sólo se guardan rasgos y características; las fotos no se usan en el juego.
// No importa Three.js: los colores son números hexadecimales.
//
// Características, de 1 a 5:
//   velocidad: cuánto corre, qué rápido reacciona al golpe rival y hasta dónde llega
//   potencia:  qué tan fuerte salen los golpes y el remate (más difíciles de devolver)
//   habilidad: qué tan bien resuelve cada pelota, sobre todo las difíciles (puntería, pifias, toque,
//              lectura de los rebotes y, si juega la compu, la elección del golpe)
// A propósito NO suman todos lo mismo: Paloma y Gato son los más fuertes, Jochi los sigue y
// Tincho, Pájaro y Fer quedan parejos. La dificultad del partido sale de quién juega en cada pareja.
// style: cómo juega cuando lo maneja la compu (ver STYLES, más abajo).

// height: altura real en metros (si falta, se usa DEFAULT_HEIGHT).
// festejo: el que hace al ganar un game o el partido. Las opciones están en src/view/moves.js, más 'choque'
//   (choque los 5 con el compañero, ver src/view/choque.js; en 1 contra 1 hace 'musculo').
export const DEFAULT_HEIGHT = 1.72;

export const ROSTER = [
  {
    id: 'pajaro', name: 'Pájaro', height: 1.78, festejo: 'cielo', accent: 0x2f7d57,
    stats: { velocidad: 4, potencia: 3, habilidad: 3 }, style: 'defensor',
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
    stats: { velocidad: 5, potencia: 3, habilidad: 4 }, style: 'defensor',
    look: {
      model: 'jochi',   // hecho en Blender; lo que sigue es para la versión liviana, salvo remera, vivos y pala
      skin: 0xb57d5c, shirt: 0xff5b35, racket: 0x39d0ff,
      hair: { style: 'pelado' },
      cap: { crown: 0x17181c, brim: 0x17181c, under: 0x6fd0f0, patch: 0xc9ccd0, logo: 0x5f646b },
    },
  },
  {
    id: 'paloma', name: 'Paloma', height: 1.66, festejo: 'choque', accent: 0x7a8b45,
    stats: { velocidad: 4, potencia: 4, habilidad: 5 }, style: 'mago',
    look: {
      model: 'paloma',
      skin: 0xcf9674, shirt: 0x3f7ccb, trim: 0x2f62a8, heather: 1, racket: 0xff8a2a,
      hair: { style: 'corto', color: 0x654a30 },
    },
  },
  {
    id: 'fer', name: 'Fer', height: 1.72, festejo: 'punio', accent: 0x3f63c9,
    stats: { velocidad: 3, potencia: 4, habilidad: 3 }, style: 'defensor',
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
    stats: { velocidad: 3, potencia: 3, habilidad: 4 }, style: 'equilibrado',
    look: {
      model: 'tincho',
      skin: 0xd49e7e, shirt: 0x3b3d44, trim: 0x2b2d32, shorts: 0x15161a, racket: 0xff3d7f, eyes: 0x7f9aaa,
      hair: { style: 'corto', color: 0x8f887e },
      beard: { style: 'corta', color: 0x6a5c50 },
    },
  },
  {
    id: 'gato', name: 'Gato', height: 1.75, festejo: 'avion', accent: 0x3f9a8f,
    stats: { velocidad: 3, potencia: 5, habilidad: 5 }, style: 'atacante',
    look: {
      model: 'gato',
      skin: 0xcb9270, shirt: 0x86a5c4, trim: 0x7492b1, heather: 0.7, shorts: 0x45424a, racket: 0x7cff6b,
      hair: { style: 'corto', color: 0x35251b },
      beard: { style: 'corta', color: 0x4d2e1e },
    },
  },
];

export const STAT_LABELS = [['velocidad', 'VEL'], ['potencia', 'POT'], ['habilidad', 'HAB']];

// Estilos de juego. Sólo cambian decisiones de la compu (no la fuerza): se ajustan acá, y para sumar
// uno alcanza con agregar una fila y ponerlo en el jugador. Los "prob" van de 0 a 1; las distancias
// son metros desde la red. BASE es el equilibrado: los demás pisan sólo lo que cambian.
const BASE = {
  remate: 0.85,       // prob de rematar una pelota alta cerca de la red
  zonaRemate: 6.5,    // hasta dónde se anima a rematar
  globoApurado: 0.45, // prob de globo si llega apurado al fondo
  globoRed: 0.4,      // prob de globo si los dos rivales están en la red
  globoFondo: 0.15,   // prob de globo pegando desde muy atrás
  dejada: 0.3,        // prob de dejada con los rivales en el fondo
  dejadaDesde: 5.5,   // desde dónde se anima a la dejada
  subirDesde: 5.5,    // si pega más cerca que esto, se queda en la red
  subirComodo: 0.2,   // prob de subir después de un golpe cómodo desde atrás
  subirTrasGlobo: 1,  // prob de subir después de tirar un globo
  subirAlSacar: 1,    // prob de subir después de sacar
  red: 3.8,           // dónde se para en la red
  fondo: 7.4,         // dónde se para atrás
  ancho: 1,           // cuánto arriesga a lo ancho
  profundo: 0,        // cuánto empuja la pelota hacia el fondo (0 a 1)
  angulo: 0,          // prob de ángulo corto y cerrado
  ritmo: 0,           // prob de cambiar el ritmo (muy suave o muy fuerte)
  contra: 0,          // con pelota cómoda, cuánto exprime la potencia que tiene de sobra
};
export const STYLES = {
  equilibrado: { ...BASE, label: 'Equilibrado' },
  // Sube seguido, remata casi todo y busca definir; queda expuesto al globo
  atacante: {
    ...BASE, label: 'Atacante', remate: 0.95, zonaRemate: 6.5, globoApurado: 0.3, globoRed: 0.25, globoFondo: 0.08,
    dejada: 0.15, subirDesde: 6, subirComodo: 0.55, red: 3.1, ancho: 1,
  },
  // Se queda atrás, tira globos y pelotas profundas, arriesga poco y espera el error
  defensor: {
    ...BASE, label: 'Defensor', remate: 0.6, globoApurado: 0.65, globoRed: 0.7, globoFondo: 0.24,
    dejada: 0.07, subirDesde: 5, subirComodo: 0.08, subirTrasGlobo: 1, subirAlSacar: 0.8,
    red: 4.1, fondo: 7.4, ancho: 1, profundo: 0.3, contra: 0.5,
  },
  // Dejadas, ángulos cerrados y cambios de ritmo
  mago: {
    ...BASE, label: 'Mago', remate: 0.75, globoRed: 0.45, dejada: 0.4, dejadaDesde: 6, angulo: 0.2, ritmo: 0.3,
  },
};

// El plan de una pareja: el promedio de los números de sus estilos, así los dos suben o se quedan juntos
export function teamStyle(styles) {
  const plan = { ...BASE };
  for (const k in BASE) plan[k] = styles.reduce((sum, s) => sum + s[k], 0) / styles.length;
  return plan;
}

// El jugador "del medio": de acá salen los números cuando no hay personaje
export const PROMEDIO = { velocidad: 3.67, potencia: 3.67, habilidad: 4 };

// Traduce las características (1 a 5) a los números que usa el juego
export function abilities(stats) {
  const { velocidad, potencia, habilidad } = { ...PROMEDIO, ...stats };
  const v = velocidad - PROMEDIO.velocidad, p = potencia - PROMEDIO.potencia, h = habilidad - PROMEDIO.habilidad;
  return {
    speed: 4.5 + 0.45 * v,          // m/s corriendo
    reaction: 0.29 - 0.008 * v,     // s hasta reaccionar al golpe rival
    reach: 0.93 + 0.01 * v,         // m de alcance con la pala
    power: 1.02 + 0.06 * p,         // multiplica la velocidad del golpe
    risk: 0.048 - 0.005 * h,         // prob de pifiar una pelota fácil
    strain: 1 - 0.12 * h,           // cuánto le suma a la pifia una pelota difícil
    weak: Math.max(0, 0.13 - 0.025 * h),   // prob de que una pelota difícil le salga corta y alta
    aim: 0.55 - 0.05 * h,           // desvío típico respecto de donde apunta (m)
    good: 0.75 + 0.04 * h,          // hasta qué potencia se puede cargar sin pasarse (sólo vos)
    width: Math.min(1, 0.96 + 0.02 * h),   // hasta dónde se anima a apuntar cerca de la línea
    clumsy: Math.max(0, 5 - habilidad),  // falta de toque: dejadas largas y globos cortos
    read: 1 - 0.1 * h,             // cuánto se equivoca al calcular dónde va la pelota (compu)
    choice: 2 ** (-0.15 * h),             // cuánto azar tiene al buscar el hueco (compu)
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
