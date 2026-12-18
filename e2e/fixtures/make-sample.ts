// Génère les fichiers d'essai : node --experimental-strip-types e2e/fixtures/make-sample.ts
import { writeFileSync } from 'node:fs';
import { buildXlsx } from '../../apps/web/src/features/students/xlsx.ts';
import { sampleStudents } from './sample-students.ts';

const rows = sampleStudents();
writeFileSync(
  new URL('./eleves-exemple.xlsx', import.meta.url),
  buildXlsx([{ name: 'Élèves', rows }]),
);
const csv = rows
  .map((r) => r.map((v) => (/[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)).join(';'))
  .join('\r\n');
writeFileSync(new URL('./eleves-exemple.csv', import.meta.url), `\uFEFF${csv}\r\n`);
console.log(`${rows.length - 1} lignes écrites`);
