// Desde la raíz: node tools/animaciones/locomocion.mjs 02_01.bvh 02_03.bvh
import { writeFileSync } from 'node:fs';
import { readBvh } from './bvh.mjs';

function cycle(file, first, duration) {
  const { frames } = readBvh(file);
  // Un ciclo desde el apoyo derecho. Promediamos con la otra pierna
  // medio ciclo después para que ambas tengan el mismo ritmo.
  function sample(i, side) {
    const f = frames[first + Math.round(i * duration / 32)];
    const hip = f[side+'UpLeg'].p, knee = f[side+'Leg'].p;
    const ankle = f[side+'Foot'].p, toe = f[side+'ToeBase'].p;
    const angle = (a,b) => Math.atan2(a[2]-b[2], a[1]-b[1]);
    const thigh = angle(hip,knee), shin = angle(knee,ankle);
    const yaw = name => {
      const a = f['Right'+name].p, b = f['Left'+name].p;
      return Math.atan2(a[2]-b[2], b[0]-a[0]) * (side === 'Right' ? 1 : -1);
    };
    return [thigh, shin-thigh, Math.atan2(ankle[1]-toe[1],toe[2]-ankle[2])-.29,
      yaw('UpLeg'), yaw('Arm'), angle(f[side+'Arm'].p, f[side+'ForeArm'].p),
      (hip[1]-ankle[1])/14.87];
  }
  const rows = Array.from({length:32}, (_,i) => {
    const other = sample((i+16)%32,'Left');
    return sample(i,'Right').map((x,k) => (x+other[k])/2);
  });
  // Eliminar la postura media del brazo para superponer el braceo a la guardia.
  const mean = rows.reduce((s,r) => s+r[5],0)/32;
  for (const row of rows) row[5] -= mean;
  return rows.map(row => row.map(x => Math.round(x*1000)));
}
const walk = cycle(process.argv[2],72,136), run = cycle(process.argv[3],6,96);
writeFileSync('movimientos/pasos.js', '// CMU 02_01 y 02_03. Generado con tools/animaciones/locomocion.mjs. Ver LICENCIA.md.\n'
  + 'export const marcha = '+JSON.stringify(walk)+';\nexport const carrera = '+JSON.stringify(run)+';\n');
