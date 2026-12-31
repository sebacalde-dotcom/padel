// Qué ambiente corresponde ahora: día, atardecer o noche, según el sol de Buenos Aires.
// Se calcula con la fecha, sin internet, y no depende de la zona horaria del dispositivo.
const CITY = { lat: -34.6, lon: -58.38, utc: -3 };   // Argentina no cambia la hora en verano
const DAY = 24 * 60, RAD = Math.PI / 180;

export const AMBIENCES = ['dia', 'atardecer', 'noche'];

// En minutos desde la medianoche. El amanecer usa el mismo ambiente que el atardecer
const EDGE = { beforeRise: 20, afterRise: 50, beforeSet: 75, afterSet: 15 };

// La fecha corrida a la hora de Buenos Aires: se lee con los métodos UTC
const local = now => new Date(now.getTime() + CITY.utc * 3600e3);

// A qué hora sale y se pone el sol ese día, en minutos desde la medianoche (error de un par de minutos)
export function sunTimes(now) {
  const d = local(now), n = Math.floor((d - Date.UTC(d.getUTCFullYear(), 0, 1)) / 864e5) + 1;
  const tilt = 23.44 * RAD * Math.sin(2 * Math.PI * (284 + n) / 365);   // inclinación del sol según la época del año
  const b = 2 * Math.PI * (n - 81) / 364, drift = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b);
  const noon = DAY / 2 - 4 * (CITY.lon - CITY.utc * 15) - drift, lat = CITY.lat * RAD;
  const half = 4 / RAD * Math.acos((Math.sin(-0.833 * RAD) - Math.sin(lat) * Math.sin(tilt)) / (Math.cos(lat) * Math.cos(tilt)));
  return { rise: noon - half, set: noon + half };
}

// minutes: para probar otra hora del mismo día
export function ambienceAt(now = new Date(), minutes = null) {
  const d = local(now), m = minutes ?? d.getUTCHours() * 60 + d.getUTCMinutes(), { rise, set } = sunTimes(now);
  if (m < rise - EDGE.beforeRise || m >= set + EDGE.afterSet) return 'noche';
  return m < rise + EDGE.afterRise || m >= set - EDGE.beforeSet ? 'atardecer' : 'dia';
}

// '20:30' → 1230. Si está mal escrita, null
export function parseHour(text) {
  const [, h, m] = /^(\d{1,2}):(\d{2})$/.exec(text ?? '') ?? [];
  return h < 24 && m < 60 ? h * 60 + Number(m) : null;
}
