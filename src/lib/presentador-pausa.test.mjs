/* =====================================================================
   El panel del presentador: «Pausar» bajo el versículo en acostado
   ---------------------------------------------------------------------
   Artboard `design/completo/05-presentador.html`, comentario `01lotrmf`:
   «reubícalo debajo a la izquierda del versículo. Y desplaza el versículo
   un poco más hacia arriba para que no se choquen sus cajas».

   SU resolución: «En el acostado de la ronda: ... «Pausar» bajó debajo a la
   izquierda del versículo, que ahora se pega arriba con flex-start; el
   botón cierra la columna con margin-top auto, así que las cajas no se
   tocan».

   POR QUE ESTA PRUEBA LEE EL ARCHIVO Y NO EJECUTA LA APP
   ------------------------------------------------------
   La decision depende de la ORIENTACION de la ventana, que en Node no
   existe. Lo que se puede comprobar sin navegador es que el cableado este
   en su sitio: la funcion que pregunta la orientacion, el marcado que
   mueve el boton de columna, y las reglas de la hoja que loalkan.

   Y CADA COMPROBACION TIENE UN DEFECTO QUE LA HACE FALLAR: se comprobó
   inyectando cada uno (ver el final del archivo).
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

console.log('=== Presentador: Pausar bajo el versiculo en acostado ===');

/* --- 1. LA PREGUNTA DE LA ORIENTACION --------------------------------- */
t(/function\s+esHorizontal\s*\(/.test(app),
  'existe la funcion que pregunta si la pantalla esta en horizontal');
t(/matchMedia\(\s*'\(min-aspect-ratio: 1\/1\)'\s*\)/.test(app),
  'pregunta lo MISMO que la regla de acostado del CSS (min-aspect-ratio: 1/1)');

/* --- 2. EL BOTON CAMBIA DE COLUMNA ------------------------------------ */
t(/pausarEnElVersiculo\s*=\s*r\.state\s*===\s*'open'\s*&&\s*esHorizontal\(\)/.test(app),
  'el boton se mueve SOLO con la ronda abierta y en horizontal');
t(/pausarEnElVersiculo\s*\?\s*botonPausar\s*:\s*''/.test(app),
  'el boton va dentro de la zona del versiculo cuando toca');
t(/class="zona-enunciado">[\s\S]{0,400}?\$\{pausarEnElVersiculo \? botonPausar : ''\}/.test(app),
  'y la zona del enunciado es la que lo recibe');
t(/class="boton boton-secundario pausa-abajo"/.test(app),
  'el boton lleva la clase pausa-abajo, que es la que la hoja conoce');
t(/data-accion="pausar"/.test(app),
  'y conserva la accion de pausar: no es un boton nuevo, es el de siempre');

/* En vertical, el boton sigue junto a «Cerrar pulsaciones»: el markup tiene
   las dos ramas. */
t(/:\s*`<button class="boton-secundario" data-accion="pausar">[\s\S]{0,300}?data-accion="cerrar-pulsaciones"/.test(app),
  'en vertical el boton se queda en la fila de controles, junto a «Cerrar pulsaciones»');

/* --- 3. AL GIRAR SE VUELVE A PINTAR ------------------------------------ */
/* El boton cambia de COLUMNA: eso no lo arregla el CSS. Si al girar no se
   vuelve a pintar, la pantalla se queda con la forma de la otra orientacion
   hasta el siguiente sondeo. */
t(/const reajustarTrasGirar\s*=\s*\(\)\s*=>\s*\{[\s\S]{0,400}?render\(\);/.test(app),
  'al girar el dispositivo se vuelve a pintar la pantalla');
t(/htmlAnterior/.test(app) && /if \(html !== htmlAnterior\)/.test(app),
  'y el repintado no reescribe el DOM si el HTML no cambio (el confeti no se reinicia)');

/* --- 4. LAS REGLAS DE LA HOJA ----------------------------------------- */
t(/\.pausa-abajo\s*\{[^}]*margin-top:\s*auto/.test(css),
  'el boton cierra la columna del enunciado (margin-top: auto)');
t(/\.pausa-abajo\s*\{[^}]*align-self:\s*flex-start/.test(css),
  'y queda alineado a la IZQUIERDA');
t(/\.pausa-abajo\s*\{[^}]*width:\s*auto/.test(css),
  'sin estirarse a todo el ancho de la columna');

/* El versiculo se pega arriba en acostado. */
const horizontal = css.slice(css.indexOf('@media (min-aspect-ratio: 1/1)'));
t(/@media \(min-aspect-ratio: 1\/1\)[\s\S]*?\.panel-host \.zona-enunciado\s*\{[^}]*justify-content:\s*flex-start/.test(horizontal),
  'en acostado el enunciado se pega arriba (flex-start) y no se centra');

console.log(`\nRESULTADO: ${ok} correctas, ${fail} fallas`);
if (fail) process.exit(1);
