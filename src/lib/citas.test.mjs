/* Prueba de las citas en el codigo.
 *
 * El 23/11/2026 se comprobo que el codigo atribuia al usuario frases textuales
 * entre comillas que el usuario NO habia escrito. Una de ellas llego hasta el
 * mensaje de un commit. El problema no es solo estetico: una cita textual
 * parece una instruccion que el usuario dio, y no lo fue.
 *
 * La regla que queda: las decisiones de diseño se escriben COMO DECISION, con
 * su motivo, y se apoya en el artboard o en el codigo cuando hace falta. No se
 * atribuyen palabras entre comillas a una persona.
 *
 * Se comprueba el arbol entero, no un archivo: el defecto estaba repartido en
 * once. */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('../..', import.meta.url));

let ok = 0, fail = 0;
const t = (c, m) => { if (c) { ok++; console.log('  ok   ' + m); } else { fail++; console.log('  FALLA ' + m); } };

/* Los archivos que se revisan: codigo y estilos. Los .test.mjs tambien
   entran: dos de las citas estaban en pruebas. */
function recorrer(dir, acc = []) {
  for (const nombre of readdirSync(dir)) {
    const ruta = join(dir, nombre);
    if (statSync(ruta).isDirectory()) {
      recorrer(ruta, acc);
    } else if (/\.(js|mjs|css)$/.test(nombre)) {
      acc.push(ruta);
    }
  }
  return acc;
}

const archivos = recorrer(join(raiz, 'src')).concat([join(raiz, 'styles.css')]);

/* Una cita textual es un «...» que sigue a la palabra "Christian". Se buscan
   las dos comillas latinas y la coma angular de cierre. */
const CITA = /Christian[^.\n]{0,80}«[^»]*»/;

const offenders = [];
for (const ruta of archivos) {
  const texto = readFileSync(ruta, 'utf8');
  texto.split('\n').forEach((linea, n) => {
    if (CITA.test(linea)) {
      offenders.push(`${relative(raiz, ruta)}:${n + 1}: ${linea.trim().slice(0, 90)}`);
    }
  });
}

t(offenders.length === 0,
  'ningun archivo atribuye palabras textuales entre comillas a Christian');
if (offenders.length) {
  for (const o of offenders) console.log('       ' + o);
}

/* Y la forma buena: la decision se escribe como decision. */
const ajuste = readFileSync(join(raiz, 'src/lib/ajuste.js'), 'utf8');
t(/DECISION/.test(ajuste),
  'las decisiones de diseno se escriben como DECISION, con su motivo');
t(!/Christian[^.\n]{0,80}«[^»]*»/.test(ajuste),
  'y no como cita textual');

console.log('\n===============================');
console.log(` ${ok} correctas, ${fail} fallas`);
console.log('===============================');
process.exit(fail ? 1 : 0);
