// Retoque de Fer y Paloma después de empaquetar.mjs. Usar una sola vez por exportación.
// node tools/blender/retocar.mjs fer <fer-empacado.bin> modelos/fer.bin
// Repetir para el liviano. No requiere las fotos. Las medidas están en mm.
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';
import assert from 'node:assert/strict';

// Conservamos los datos cuantizados de PPM2, incluidos los del puño.
function read(path) {
  const b = readFileSync(path);
  assert.equal(b.toString('ascii', 0, 4), 'PPM2');
  const start = 8 + b.readUInt32LE(4);
  const h = JSON.parse(b.toString('utf8', 8, start));
  assert(!h.retocado && !h.ferRetocado && h.huesos[4] === 'cabeza' && (id === 'fer' ? h.morfos?.includes('cara') && h.pasoMorfo === 0.00002 : !h.morfos?.length));
  const d = gunzipSync(b.subarray(start)), n = h.vertices, N = h.indices;
  let at = 0;
  function col(bytes, count = n) {
    const offset = at;
    at += bytes * count;
    let last = 0;
    return Array.from({ length: count }, (_, i) => {
      let x = 0;
      for (let j = 0; j < bytes; j++) x |= d[offset + i + j * count] << (8 * j);
      return last += (x >>> 1) ^ -(x & 1);
    });
  }
  const cols = Array.from({ length: 19 }, (_, k) => col(k >= 3 && k < 6 ? 1 : 2));
  let top = 0;
  const idx = Array.from({ length: N }, (_, i) => {
    const delta = d[at+i] | d[at+i+N] << 8 | d[at+i+2*N] << 16;
    return delta ? top - delta : top++;
  });
  assert.equal(top, n);
  at += 3*N;
  const morph = col(3, h.morfados ?? 0);
  const extra = Array.from({ length: (h.morfos?.length ?? 0) * 6 }, () => col(2, h.morfados));
  assert.equal(at, d.length);
  return { h, cols, idx, morph, extra, pos: (k,i) => cols[k][i]*h.span/h.pasos + h.min[k] };
}

function write(path, { h, cols, idx, morph, extra }) {
  const parts = [];
  function col(values, bytes) {
    const a = Buffer.alloc(values.length * bytes);
    let last = 0;
    values.forEach((v,i) => {
      const diff = v - last, x = (diff << 1) ^ (diff >> 31);
      last = v;
      assert(x < 2 ** (8 * bytes));
      for (let b = 0; b < bytes; b++) a[i + b * values.length] = x >> (8*b);
    });
    parts.push(a);
  }
  cols.forEach((c,k) => col(c, k >= 3 && k < 6 ? 1 : 2));
  let top = 0;
  const N = idx.length, a = Buffer.alloc(3*N);
  idx.forEach((v,i) => {
    const delta = top - v;
    assert(delta >= 0 && v >= 0);
    if (!delta) top++;
    for (let b = 0; b < 3; b++) a[i + b*N] = delta >> (8*b);
  });
  assert.equal(top, cols[0].length);
  parts.push(a);
  col(morph, 3);
  extra.forEach(c => col(c, 2));
  h.retocado = id;
  const head = Buffer.from(JSON.stringify(h)), start = Buffer.alloc(8);
  start.write('PPM2');
  start.writeUInt32LE(head.length, 4);
  writeFileSync(path, Buffer.concat([start, head, gzipSync(Buffer.concat(parts), {level:9})]));
}

const smooth = (a,b,x) => {
  const t = Math.max(0, Math.min(1, (x-a)/(b-a)));
  return t*t*(3-2*t);
};
const gauss = (x,s) => Math.exp(-((x/s)**2));
const [id, input, output] = process.argv.slice(2);
assert(['fer','paloma'].includes(id) && input && output && input !== output);
const o = read(input);
const { h, cols:c, extra:e, morph:m } = o;
const mm = h.span*1000/h.pasos;
if (id === 'fer') fer();
else paloma();
write(output, o);

function fer() {
  const mid = h.morfos.indexOf('cara')*6;
  const where = new Map(m.map((v,i) => [v,i]));
  const line = x => 1599.25 + Math.min(13.7, x*x*.011);

  // La rugosidad del material de Blender identifica ojos, pelo, cejas y piel.
  for (let i = 0; i < h.vertices; i++) {
    const [X,y,z] = [0,1,2].map(k => o.pos(k,i)*1000), x = Math.abs(X), mat = c[10][i];
    if (y < 1510 || x > 115 || z < 0) continue;
    const tint = (rgb,w) => rgb.forEach((v,k) => c[k+6][i] = Math.round(c[k+6][i]*(1-w)+w*v));
    // Para los párpados y los labios compensamos el movimiento en el festejo.
    const move = (k,delta,keep = false) => {
      const q = Math.round(delta/mm);
      c[k][i] += q;
      if (keep && where.has(i)) e[mid+k][where.get(i)] -= Math.round(q*mm/(h.pasoMorfo*1000));
    };
    const noise = (Math.sin(Math.round(x*5)*19+Math.round(y*4)*83+Math.round(z*5)*7)*4321.3)%1;
    if (mat===56&&x<61&&z>125&&y>1663) {
        const p = y-1687.65,q = z-151.25,angle = .153;
        move(1,p*(Math.cos(angle)-1)-q*Math.sin(angle));
        move(2,q*(Math.cos(angle)-1)+p*Math.sin(angle));
        continue;
    }
    if (mat===153&&z>122) {tint([148,143,139],.32+.22*noise); continue}
    if (mat===216&&y>1692&&y<1727&&z>129&&x<76&&c[6][i]>c[7][i]) {
        move(1,1-5*smooth(40,70,x),true);
        tint([95,70,59],.67+.12*noise); continue
    }
    if (mat!==122||c[11][i]!==4)continue;
    if (y>1740&&z>115) {tint([69,63,61],.85*smooth(1740,1754,y)); continue}
    const front = smooth(90,145,z);
    const cheek = gauss(x-56,29)*gauss(y-1642,34)*front;
    move(2,cheek*2.4);
    move(0,Math.sign(X)*3.4*gauss(y-1592,54)*smooth(30,76,x)*smooth(111,86,x));
    tint([195,119,101],cheek*.27);
    const arch = gauss(x-39,13)*gauss(y-1688,4)*smooth(1684,1687,y)*smooth(156,168,z);
    move(1,1.55*arch,true);
    const lid = gauss(y-1676,4)*gauss(x-40,18)*front;
    tint([123,73,54],.33*lid);
    const brow = gauss(y-1705+4*smooth(42,70,x),6)*gauss(x-39,23)*front;
    tint([87,63,55],.52*brow);
    const temple = smooth(78,94,x)*smooth(1652,1692,y)*smooth(1744,1725,y)*smooth(122,79,z);
    const jaw = smooth(1606+Math.max(0,x-38)*.85,1563+Math.max(0,x-38)*.85,y)*smooth(1518,1540,y)*smooth(23,68,z);
    const stubble = Math.max(temple,jaw);
    tint([130,120,114],stubble*(.41+.27*noise));
    const d = y-line(x), area = smooth(125,157,z);
    if (x<52&&y>1540&&y<1637&&area) {
      move(1,-7.5*gauss(x-36,16)*gauss(d,15)*area,true);
      tint([169,86,80],.55*area*smooth(42,29,x)*smooth(11,6,Math.abs(d)));
      const moustache = gauss(d-14,6.5)*smooth(38,22,x)*smooth(198,185,z)*area;
      tint([73,51,45],moustache*(.65+.25*noise));
    }
  }

  // El gesto queda leve y el pu?o mantiene todo su recorrido.
  for (const col of e.slice(mid,mid+6)) col.forEach((v,i) => col[i] = Math.round(v*.12));
}

function paloma() {
  for (let i = 0; i < h.vertices; i++) {
    if (c[11][i] !== 4) continue;
    const X = o.pos(0,i)*1000, x = Math.abs(X), y = o.pos(1,i)*1000, z = o.pos(2,i)*1000;
    const mat = c[10][i];
    const move = (k,d) => c[k][i] += Math.round(d/mm);
    const tint = (rgb,w) => rgb.forEach((v,k) => c[k+6][i] = Math.round(c[k+6][i]*(1-w)+w*v));
    if ([191,204,229].includes(mat)) {
      // El mechón cae hacia un lado y se acorta sobre las entradas.
      const fringe = smooth(119,168,z)*smooth(1799,1742,y);
      move(1,fringe*(9+10*smooth(10,55,x)-5*gauss(X-17,14)+.38*Math.max(0,1750-y)));
      move(0,fringe*12);
      move(2,-fringe*4);
      const grey = smooth(54,91,x)*smooth(1787,1700,y);
      const luz = smooth(78,98,c[6][i]);
      tint([116+38*luz,91+37*luz,60+32*luz],.82);
      tint([157,147,131],grey*(mat===191 ? .41 : .76));
    }
    if (mat === 216) tint([123,95,65],.55);
    if (mat !== 122) continue;
    const front = smooth(86,147,z);
    // Pómulos y mentón. El cambio se desvanece antes de llegar al cuello.
    move(0,Math.sign(X)*front*smooth(22,62,x)*(4*gauss(y-1643,34)-4*gauss(y-1572,36)));
    move(2,front*(3*gauss(x-56,23)*gauss(y-1640,27)+4*gauss(x,36)*gauss(y-1548,20)));
    const eye = gauss(x-37,16)*smooth(151,166,z);
    move(1,eye*(1.4*gauss(y-1674,5)-2.6*gauss(y-1688,6)));
    tint([125,76,58],.29*eye*gauss(y-1671,6));
    tint([184,99,82],.26*front*gauss(x-57,26)*gauss(y-1641,22));
    tint([129,111,101],.32*front*smooth(1610+Math.max(0,x-38),1555+Math.max(0,x-38),y));
  }
}
