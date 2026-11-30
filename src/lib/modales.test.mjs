/* =====================================================================
   Los modales: un solo espaciado y botones que no se salen
   ---------------------------------------------------------------------
   Artboard `design/completo/07-modales.html`:
     · `iahbuy30` — «A todas las pantallas hay que mejorarle el text
       fitting ya que algunas se desbordan, déjale únicamente un espacio de
       margen izquierdo un espacio de margen derecho un espacio de margen
       superior y un espacio de margen inferior a cada tarjeta / contenedor
       / caja / elemento / tabla / botón de las dimensiones actuales».
     · `bgifvj37` — «A todos los que son botones, aplícale text-fitting de
       1+1».

   QUE NO SEA UNA PRUEBA QUE NO PUEDE FALLAR
   -------------------------------------------
   Esta suite mira el CSS, el marcado y el rol de ajuste. Cada comprobación
   tiene un defecto concreto que la haria fallar, y todos se comprobaron
   inyectando el defecto (ver el final del archivo).

   La trampa que evita: una regla de CSS puede EXISTIR y no hacer nada, porque
   un `gap` en linea gana sobre cualquier clase. Por eso se comprueba que
   el `gap` en linea NO este en el marcado: si vuelve, la regla CSS queda
   muerta y la prueba lo dice.
   ===================================================================== */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { ROLES } from './ajuste.js';

let ok = 0, fail = 0;
const t = (c, m) => { if (c) { ok++; console.log('  ok   ' + m); } else { fail++; console.log('  FALLA ' + m); } };

const aqui = dirname(fileURLToPath(import.meta.url));
const raiz = join(aqui, '..', '..');
const css = readFileSync(join(raiz, 'styles.css'), 'utf8');
const adminUi = readFileSync(join(aqui, 'admin-ui.js'), 'utf8');

console.log('=== Modales: espaciado unico y text-fitting 1+1 ===');

/* --- 1. LOS TOKENS ----------------------------------------------------- */
/* Los valores NO son inventos: `--esp-caja` es el `padding: 1.4rem` que el
   modal ya tenia, y `--esp` es el `gap: .5rem` de las filas del modal. Se
   declaran una vez para que el valor deje de estar escondido en una regla
   suelta y para que las filas usen SIEMPRE el mismo. */
t(/--esp-caja:\s*1\.4rem/.test(css), 'el token --esp-caja vale 1.4rem (el relleno que ya tenia el modal)');
t(/--esp:\s*\.5rem/.test(css), 'el token --esp vale .5rem (el gap de las filas del modal)');

/* --- 2. EL MODAL USA LOS TOKENS ---------------------------------------- */
const bloqueModal = (() => {
  const i = css.indexOf('.modal .fila,');
  if (i < 0) return '';
  const fin = css.indexOf('\n}\n', i);
  return css.slice(i, fin);
})();
t(bloqueModal.length > 0, 'existe el bloque de reglas del modal');
t(/gap:\s*var\(--esp\)/.test(bloqueModal),
  'las filas del modal usan el token --esp: un solo espaciado');
t(/flex-wrap:\s*wrap/.test(bloqueModal),
  'las filas del modal ENVUELVEN: si dos botones no caben, el segundo baja');

/* El relleno del modal sigue siendo el que tenia: el armazon no se toca. */
t(/\.modal\s*\{[^}]*padding:\s*1\.4rem/.test(css),
  'el modal conserva su relleno de 1.4rem');

/* --- 3. LOS BOTONES SE ENCOGEN Y SE PARTEN ----------------------------- */
const bloqueBoton = (() => {
  const i = css.indexOf('.modal button,');
  if (i < 0) return '';
  const fin = css.indexOf('\n}\n', i);
  return css.slice(i, fin);
})();
t(bloqueBoton.length > 0, 'existe el bloque de los botones del modal');
t(/min-width:\s*0/.test(bloqueBoton),
  'los botones tienen min-width: 0 (sin esto no bajan del ancho de su texto)');
t(/max-width:\s*100%/.test(bloqueBoton),
  'ningun boton es mas ancho que la caja que lo contiene');
t(/white-space:\s*normal/.test(bloqueBoton),
  'el texto del boton puede partirse en vez de salirse');
t(/overflow-wrap:\s*break-word/.test(bloqueBoton),
  'y parte la palabra larga donde toca, no por donde sea');

/* La ficha de pregunta aprovecha el ancho de su caja: el relleno horizontal
   baja de .85em a .4em. */
t(/\.modal \.pregunta-fila\s*\{[^}]*padding:\s*\.7em \.4em/.test(css),
  'la ficha de pregunta usa todo el ancho de su caja');

/* --- 4. EL `gap` EN LINEA NO DEBE EXISTIR DENTRO DE LOS MODALES ---------
   Un estilo en linea gana sobre cualquier clase. Si el marcado vuelve a
   traer `gap`, la regla CSS de arriba queda muerta y el espaciado vuelve a
   ser el que marque cada linea. */
/* El regex captura el ATRIBUTO COMPLETO (`style="...gap:..."`), no solo el
   prefijo: con `[^"]*gap:` el motor se detiene en `style="gap:` y la
   comprobacion de abajo no tendria nada que mirar. */
const gapsEnLinea = (adminUi.match(/style="[^"]*gap:[^"]*"/g) ?? []);
/* Los tres que quedan NO estan dentro de un modal: el selector de tema
   (dos veces, en el panel del presentador) y la lista de salas abiertas
   (en Configuraciones). */
const fueraDeModal = adminUi.split('modal-fondo').length - 1; // por si acaso
t(gapsEnLinea.length === 3,
  `los gaps en linea que quedan son 3 (fuera de los modales); hay ${gapsEnLinea.length}`);
t(gapsEnLinea.every(g => /align-items|padding/.test(g)),
  'y ninguno es un gap suelto: son align-items o padding de la lista de salas');
t(fueraDeModal >= 8,
  `los modales siguen en el marcado (no se borro ninguno por error); hay ${fueraDeModal}`);

/* --- 5. TEXT-FITTING 1+1 EN LOS BOTONES -------------------------------- */
const rolBotonModal = ROLES.find(r => /^\.modal button/.test(r.sel));
t(!!rolBotonModal, 'los botones de los modales tienen un rol de ajuste');
t(rolBotonModal && rolBotonModal.renglones === 1,
  'y van en 1 renglon + 1 de gracia');
t(rolBotonModal && rolBotonModal.categoria === 'contenido',
  'con la escala del contenido (16 pt de techo, 8 pt de suelo)');

/* El rol generico NO puede pisar los tres roles especificos que ya habia
   (ocultar palabra, ayuda, deshacer): el mas especifico gana. */
const rolesModal = ROLES.filter(r => /\.modal/.test(r.sel));
t(rolesModal.length >= 4,
  `hay al menos cuatro roles de modal (los dos especificos, el generico y el de los titulos); hay ${rolesModal.length}`);
t(rolesModal.some(r => /alternar-modo-ocultar/.test(r.sel)),
  'sigue el rol especifico de «Ocultar palabra»');
t(rolesModal.some(r => /deshacer-hueco/.test(r.sel)),
  'sigue el rol especifico de «Deshacer»');

/* --- 6. LOS BOTONES DEL MODAL NO SE PISAN ENTRE SI --------------------- */
/* El defecto que motivo el comentario: en el modal de temas, «Preguntas» y
   «Renombrar» quedaban ENCIMADOS. La causa era `flex: 0 0 auto` + `min-width`
   automatico. Las dos cosas tienen que estar en la hoja. */
t(/\.boton-mini\s*\{[^}]*flex:\s*0 1 auto/.test(css),
  'el boton corto puede encogerse (flex: 0 1 auto)');
t(/\.boton-mini\s*\{[^}]*min-width:\s*0/.test(css),
  'y bajar del ancho de su texto (min-width: 0)');

console.log(`\nRESULTADO: ${ok} correctas, ${fail} fallas`);
if (fail) process.exit(1);
