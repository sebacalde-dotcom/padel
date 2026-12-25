// Achica un personaje exportado de Blender para que cargue rápido por internet.
// Uso: node tools/blender/empaquetar.mjs <salida de exportar.py> modelos/<id>.bin
// Lo que se guarda (lo lee src/view/model.js): "PPM2", el largo del encabezado, el encabezado (JSON) y los datos
// comprimidos con gzip. Cada dato va como diferencia con el anterior y separado en capas de bytes: así comprime mucho mejor.
// Si el personaje trae formas de festejo (festejo.py), al final van los vértices que cambian y cuánto.
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const [from, to] = process.argv.slice(2);
const raw = readFileSync(from), size = raw.readUInt32LE(4), info = JSON.parse(raw.toString('utf8', 8, 8 + size)), n = info.vertices;
let at = 8 + size;
const take = (Type, count) => { const a = new Type(raw.buffer.slice(raw.byteOffset + at, raw.byteOffset + at + count * Type.BYTES_PER_ELEMENT)); at += a.byteLength; return a; };
const pos = take(Float32Array, n * 3), tint = take(Uint16Array, n * 4), nor = take(Int8Array, n * 4), bones = take(Uint8Array, n * 4), weights = take(Uint8Array, n * 4), index = take(Uint32Array, info.indices);

const M = info.morfados ?? 0, morfados = M ? take(Uint32Array, M) : null;
const morfos = (info.morfos ?? []).map(() => ({ pos: take(Float32Array, M * 3), nor: take(Int8Array, M * 4) }));
const planes = [];
const zigzag = v => (v << 1) ^ (v >> 31);
// count columnas de n números, cada uno en `bytes` capas
function column(get, bytes) {
  const out = Array.from({ length: bytes }, () => new Uint8Array(n));
  for (let i = 0, last = 0; i < n; i++) {
    const v = get(i), d = zigzag(v - last); last = v;
    for (let b = 0; b < bytes; b++) out[b][i] = (d >>> (8 * b)) & 255;
  }
  planes.push(...out);
}
const min = [0, 1, 2].map(k => { let m = Infinity; for (let i = k; i < pos.length; i += 3) m = Math.min(m, pos[i]); return m; });
let span = 0;
for (let i = 0; i < pos.length; i++) span = Math.max(span, pos[i] - min[i % 3]);
const STEPS = 16383;   // casi una décima de milímetro
for (let k = 0; k < 3; k++) column(i => Math.round((pos[i * 3 + k] - min[k]) / span * STEPS), 2);
for (let k = 0; k < 3; k++) column(i => Math.round(nor[i * 4 + k] / 4), 1);
for (let k = 0; k < 3; k++) column(i => Math.round(Math.sqrt(tint[i * 4 + k] / 65535) * 255), 2);
column(i => tint[i * 4 + 3] >> 8, 2);
column(i => tint[i * 4 + 3] & 255, 2);
for (let k = 0; k < 4; k++) column(i => bones[i * 4 + k], 2);
for (let k = 0; k < 4; k++) column(i => weights[i * 4 + k], 2);
// Índices: cuánto falta para el vértice más nuevo que ya apareció
const parts = [0, 1, 2].map(() => new Uint8Array(index.length));
for (let i = 0, top = 0; i < index.length; i++) {
  const d = top - index[i];
  if (d < 0) throw new Error('los vértices no están en orden de uso');
  if (d === 0) top++;
  for (let b = 0; b < 3; b++) parts[b][i] = (d >>> (8 * b)) & 255;
}
// Festejo: números de vértice (en orden) y, por forma, el corrimiento y cuánto cambia la normal (ya redondeada como arriba)
const extra = [];
function small(get, bytes) {
  const out = Array.from({ length: bytes }, () => new Uint8Array(M));
  for (let i = 0, last = 0; i < M; i++) {
    const v = get(i), d = zigzag(v - last); last = v;
    for (let b = 0; b < bytes; b++) out[b][i] = (d >>> (8 * b)) & 255;
  }
  extra.push(...out);
}
const PASO = 0.00002;   // dos centésimas de milímetro
if (M) {
  small(i => morfados[i], 3);
  for (const m of morfos) {
    for (let k = 0; k < 3; k++) small(i => Math.round(m.pos[i * 3 + k] / PASO), 2);
    for (let k = 0; k < 3; k++) small(i => Math.round(m.nor[i * 4 + k] / 4) - Math.round(nor[morfados[i] * 4 + k] / 4), 2);
  }
  info.pasoMorfo = PASO;
}
const data = gzipSync(Buffer.concat([...planes, ...parts, ...extra].map(p => Buffer.from(p.buffer))), { level: 9 });
Object.assign(info, { version: 2, min: min.map(v => +v.toFixed(5)), span: +span.toFixed(5), pasos: STEPS });
const head = Buffer.from(JSON.stringify(info)), start = Buffer.alloc(8);
start.write('PPM2'); start.writeUInt32LE(head.length, 4);
writeFileSync(to, Buffer.concat([start, head, data]));
console.log(`${to}: ${n} vértices, ${info.indices / 3} triángulos, ${(raw.length / 1e6).toFixed(1)} → ${((8 + head.length + data.length) / 1e6).toFixed(2)} MB`);
