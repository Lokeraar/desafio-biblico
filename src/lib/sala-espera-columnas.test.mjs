/* =====================================================================
   Sala de espera: en acostado, dos columnas (datos y orbe)
   ---------------------------------------------------------------------
   Artboard `design/completo/03-sala-espera.html`, comentario `7cg72uhv`:
   «Muévelo a una segunda columna, en la primera estaría lo demás, en la
   segunda solo el thinking-orb en grande».

   SU resolución: «Acostado: a la izquierda el nombre y los datos, a la
   derecha solo el orbe, en grande».

   LO QUE SE COMPRUEBA
   -------------------
   Que el texto y el orbe son DOS BLOQUES HERMANOS (para que la columna
   pueda separarlos) y que la hoja los pone en fila SOLO en acostado, con
   una linea fina de division.

   Y QUE ES SOLO CSS: el boton de girar no necesita repintar, porque aqui
   no se mueve nada de sitio: cambia la direccion de la columna.
   ===================================================================== */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

let ok = 0, fail = 0;
const t = (c, m) => { if (c) { ok++; console.log('  ok   ' + m); } else { fail++; console.log('  FALLA ' + m); } };

const aqui = dirname(fileURLToPath(import.meta.url));
const raiz = join(aqui, '..', '..');
const app = readFileSync(join(raiz, 'src', 'app.js'), 'utf8');
const css = readFileSync(join(raiz, 'styles.css'), 'utf8');

console.log('=== Sala de espera: dos columnas en acostado ===');

/* --- 1. LOS DOS BLOQUES SON HERMANOS ---------------------------------- */
t(/class="crecer columna centro sala-espera-jugador"/.test(app),
  'la pantalla de espera tiene su propia clase');
t(/class="sala-espera-datos"/.test(app),
  'los datos van en un bloque propio');
/* Que sean HERMANOS se comprueba con un conteo de anidamiento de `<div>`,
   no con una expresion regular: un `[\s\S]*?` entre las dos clases tambien
   se cumple cuando el orbe esta DENTRO del bloque de los datos, que es
   justamente el defecto que hay que detectar. Aqui se busca donde se
   CIERRA el bloque de los datos: si el orbe esta dentro, ese cierre
   nunca llega (el contador nunca vuelve a cero antes del orbe). */
const iDatos = app.indexOf('class="sala-espera-datos">');
const iOrbe = app.indexOf('class="orbe-espera"');
let cierraDatos = -1;
if (iDatos >= 0 && iOrbe > iDatos) {
  let prof = 1;
  const reDiv = /<\/?div\b/g;
  reDiv.lastIndex = iDatos;
  let m;
  while ((m = reDiv.exec(app)) !== null && m.index < iOrbe) {
    if (m[0].startsWith('</')) {
      prof--;
      if (prof === 0) { cierraDatos = m.index; break; }
    } else {
      prof++;
    }
  }
}
t(cierraDatos > -1,
  'el orbe es HERMANO de los datos, no esta dentro de ellos');
t(/Ya estás dentro/.test(app) && /Esperando al presentador/.test(app),
  'los dos textos reales siguen en su sitio');

/* --- 2. LA HOJA LOS PONE EN FILA SOLO EN ACOSTADO ---------------------- */
t(/\.sala-espera-jugador\s*\{[^}]*flex-direction:\s*column/.test(css),
  'en vertical la pantalla es una columna, como estaba');
t(/\.sala-espera-datos\s*\{[^}]*flex:\s*1 1 auto/.test(css),
  'los datos ocupan el espacio que sobra');

/* La regla de acostado: dos columnas con la division fina.
   OJO: hay VARIOS bloques `@media (min-aspect-ratio: 1/1)` en la hoja (ocho),
   asi que buscar solo el primero daria el bloque equivocado. Se buscan
   TODOS y se toma el que menciona esta pantalla. */
const bloques = css.split('@media (min-aspect-ratio: 1/1)');
const horizontal = bloques.find(b => /\.sala-espera-jugador\s*\{\s*\n?\s*flex-direction:\s*row/.test(b)) ?? '';
t(horizontal.length > 0, 'existe una regla de acostado para la sala de espera');
t(/\.sala-espera-jugador\s*\{[^}]*flex-direction:\s*row/.test(horizontal),
  'en acostado la pantalla es una FILA de dos columnas');
t(/\.sala-espera-jugador \.orbe-espera\s*\{[^}]*flex:\s*0 0 34%/.test(horizontal),
  'el orbe toma su propia columna, con el ancho que pide el artboard');
t(/\.sala-espera-jugador \.orbe-espera\s*\{[^}]*border-left:\s*1px solid/.test(horizontal),
  'la division entre las dos columnas es una LINEA FINA, no una tarjeta');

/* La columna de los datos se alinea a la izquierda (en vertical es
   centrada): el artboard los muestra a la izquierda. */
t(/\.sala-espera-datos\s*\{[^}]*align-items:\s*center/.test(css),
  'en vertical los datos siguen centrados');
t(/\.sala-espera-datos\s*\{[^}]*align-items:\s*flex-start/.test(horizontal),
  'en acostado los datos se alinean a la izquierda');

/* --- 3. NO HACE FALTA REPINTAR AL GIRAR ------------------------------- */
/* Aqui no se mueve nada de sitio: cambia la direccion de la columna. Por
   eso no hace falta un `render()` al girar, y el orbe sigue siendo el
   mismo nodo (no se reinicia la animacion). */
t(!/reajustarTrasGirar[\s\S]{0,400}?render\(\);[\s\S]{0,200}?espera/.test(app),
  'girar no necesita un repintado extra por la sala de espera');
t(/class="orbe-espera" data-orbe=/.test(app),
  'el orbe se dibuja una sola vez, con su estado en el marcado');

console.log(`\nRESULTADO: ${ok} correctas, ${fail} fallas`);
if (fail) process.exit(1);
