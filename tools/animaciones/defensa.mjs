// node tools/animaciones/defensa.mjs 78_29.bvh 76_11.bvh 16_08.bvh
import { readBvh } from './bvh.mjs';
import { writeFileSync } from 'node:fs';

// Ejes horizontales de cada toma. En el juego el jugador mira hacia +z.
function extract(file, start, end, cos, sin, loop) {
  const { frames } = readBvh(file);
  const sub = (a,b) => a.map((v,i) => v-b[i]);
  const distance = (a,b) => Math.hypot(...sub(a,b));
  const rows = [];
  for (let i=start; i<=end; i++) {
    const at = name => {
      const [x,y,z] = frames[i][name].p;
      return [cos*x-sin*z,y,sin*x+cos*z];
    };
    const r = at('RightUpLeg'), l = at('LeftUpLeg'), knee = at('RightLeg');
    const leg = distance(r,knee)+distance(knee,at('RightFoot'));
    const mid = r.map((v,k) => (v+l[k])/2);
    const yaw = (a,b) => Math.atan2(a[2]-b[2], b[0]-a[0]);
    const spine = sub(at('Neck'),mid);
    const foot = side => {
      const a = at(side+'Foot'), toe = sub(at(side+'ToeBase'),a);
      return [(a[0]-mid[0])/leg,a[1]/leg,(a[2]-mid[2])/leg,
        Math.atan2(-toe[1], Math.hypot(toe[0],toe[2]))];
    };
    rows.push([mid[1]/leg,yaw(r,l),yaw(at('RightArm'),at('LeftArm')),
      Math.atan2(spine[2],spine[1]),-Math.atan2(spine[0],spine[1]),...foot('Right'),...foot('Left')]);
  }
  // Corregir el nivel de cada tobillo y quitar la pendiente de la captura.
  const ground = [6,10].map(k => Math.min(...rows.map(row => row[k])));
  const flat = [6,10].map((k,n) => rows.find(row => row[k]===ground[n])[k+2]);
  for (const row of rows) {
    row[0] -= (ground[0]+ground[1])/2;
    for (let n=0;n<2;n++) {
      row[6+4*n] -= ground[n];
      row[8+4*n] -= flat[n];
    }
  }
  return Array.from({length:loop ? 32 : 33}, (_,i) => {
    const row = rows[Math.round(i*(end-start)/32)];
    return row.map((x,k) => {
      const correction = loop ? (rows.at(-1)[k]-rows[0][k])*(i/32-.5) : 0;
      return Math.round(1000*(x-correction));
    });
  });
}
const clips = {
  lateral: extract(process.argv[2],90,149,-1,0,true),
  retroceso: extract(process.argv[3],121,271,0,-1,true),
  freno: extract(process.argv[4],78,158,1,0,false),
};
writeFileSync('movimientos/defensa.js','// CMU. Generado por tools/animaciones/defensa.mjs. Ver LICENCIA.md.\n'
  + Object.entries(clips).map(([name,rows]) => 'export const '+name+' = '+JSON.stringify(rows)+';').join('\n')+'\n');
