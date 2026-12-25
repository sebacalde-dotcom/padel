// Lee un archivo BVH (grabación de movimientos) y calcula dónde está cada articulación en cada cuadro.
import fs from 'node:fs';

const D = Math.PI / 180;
export const mul = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
export const inv = q => [-q[0], -q[1], -q[2], q[3]];
export const turn = (q, v) => { const r = mul(mul(q, [...v, 0]), inv(q)); return [r[0], r[1], r[2]]; };
const axis = { X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] };
const about = (k, a) => { const s = Math.sin(a / 2); return [...axis[k].map(v => v * s), Math.cos(a / 2)]; };

export function readBvh(file) {
  const tok = fs.readFileSync(file, 'utf8').split(/\s+/).filter(Boolean);
  const joints = [], stack = [];
  let i = 0, last = null;
  for (; tok[i] !== 'MOTION'; i++) {
    if (tok[i] === 'ROOT' || tok[i] === 'JOINT' || tok[i] === 'End') {
      last = { name: tok[i] === 'End' ? stack.at(-1).name + 'End' : tok[i + 1], parent: stack.at(-1) ?? null, channels: [] };
      joints.push(last); i++;
    } else if (tok[i] === '{') stack.push(last);
    else if (tok[i] === '}') stack.pop();
    else if (tok[i] === 'OFFSET') last.offset = [1, 2, 3].map(k => +tok[i + k]);
    else if (tok[i] === 'CHANNELS') last.channels = tok.slice(i + 2, i + 2 + +tok[i + 1]);
  }
  const count = +tok[i + 2], dt = +tok[i + 5], frames = [];
  i += 6;
  for (let f = 0; f < count; f++) {
    const at = {};
    for (const j of joints) {
      let p = [...j.offset], q = [0, 0, 0, 1];
      for (const c of j.channels) {
        const v = +tok[i++];
        if (c.endsWith('position')) p['XYZ'.indexOf(c[0])] = v; else q = mul(q, about(c[0], v * D));
      }
      if (j.parent) { const o = at[j.parent.name]; p = turn(o.q, p).map((v, k) => v + o.p[k]); q = mul(o.q, q); }
      at[j.name] = { p, q };
    }
    frames.push(at);
  }
  return { frames, dt };
}
