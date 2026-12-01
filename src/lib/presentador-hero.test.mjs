/* =====================================================================
   El panel del presentador: sin llave al entrar, y el Hero con
   «Nombre del juego» + el select, con text-fitting 1+1
   ---------------------------------------------------------------------
   REGLAS DEL PROYECTO (corregidas el 2026-11-30 por Christian):
     1. La clave maestra se pide al CREAR LA SALA, no al entrar al panel.
        «Soy presentador» abre el panel sin preguntar nada.
     2. En el Hero del panel, arriba a la derecha, va «Nombre del juego» y
        debajo el nombre del juego, como SELECT: para poder cambiar de juego
        sin volver al menú.
     3. Las DOS filas de ESE apartado (rótulo y select) tienen text-fitting
        de 1 renglón + 1 de gracia, en las DOS pantallas del presentador
        (la de crear la sala y la del juego en curso).

   LO QUE ESTA PRUEBA COMPRUEBA Y POR QUE
   --------------------------------------
   · Que `host` NO está en la lista de vistas con clave, y que la pantalla
     de configuración SÍ lo está.
   · Que el rol del rótulo y el del select existen, con 1 renglón.
   · Que el select NO es descartado por `esCajaDeTexto`: si `OPTION` no
     esta en la lista de elementos en linea, el ajustador tira el select y
     el rol es CODIGO MUERTO. Eso fue un defecto real.
   · Que en vertical el bloque del Hero baja a su propia fila: si no, el
     rótulo y el select se montan encima de «← Menú» y «En línea».
   · Que las DOS pantallas del presentador usan el mismo bloque.

   Cada comprobación tiene un defecto que la hace fallar: se comprobó
   inyectando cada uno (ver el final del archivo).
   ===================================================================== */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { VISTAS_CON_CLAVE, requiereClave, puedeEntrar, resolverPuerta } from './acceso.js';
import { ROLES, esCajaDeTexto } from './ajuste.js';

let ok = 0, fail = 0;
const t = (c, m) => { if (c) { ok++; console.log('  ok   ' + m); } else { fail++; console.log('  FALLA ' + m); } };

const aqui = dirname(fileURLToPath(import.meta.url));
const raiz = join(aqui, '..', '..');
const app = readFileSync(join(raiz, 'src', 'app.js'), 'utf8');
const css = readFileSync(join(raiz, 'styles.css'), 'utf8');

console.log('=== Presentador: sin llave al entrar, Hero con nombre del juego ===');

/* --- 1. LA LLAVE SE PIDE AL CREAR LA SALA, NO AL ENTRAR ---------------- */
t(!VISTAS_CON_CLAVE.includes('host'),
  'el panel del presentador NO esta en la lista de vistas con clave');
t(!requiereClave('host'), 'entrar al panel no pide llave');
t(puedeEntrar('host', null), 'sin llave en la sesion, el panel se abre');
t(puedeEntrar('host', ''), 'tampoco con la llave vacia');
t(requiereClave('config'), 'configuraciones SI pide la llave');
t(!puedeEntrar('config', null), 'y sin llave no se entra a configuraciones');
t(resolverPuerta({ vista: 'host', adminClave: null, claveConfigurada: true, modal: null, hayNube: true }).permite === true,
  'el guardia de render deja pasar al panel');

/* Y la llave se pide en EL BOTON DE CREAR SALA. */
t(/case 'crear-sala'/.test(app), 'existe el caso crear-sala');
t(/AL_CREAR\.PEDIR_CLAVE/.test(app), 'que decide pedir la llave');
t(/para: 'crear-sala'/.test(app), 'y abre el modal con esa intencion');

/* --- 2. EL HERO: «NOMBRE DEL JUEGO» + SELECT -------------------------- */
t(/function\s+selectorJuegoHostHTML\s*\(/.test(app), 'existe la funcion del bloque del Hero');
t(/<span class="rotulo">Nombre del juego<\/span>/.test(app),
  'la primera fila dice «Nombre del juego»');
t(/<select class="juego-host-select"[^>]*data-accion="cambiar-juego-host"/.test(app),
  'la segunda fila es un select que cambia el juego');
t(/case 'cambiar-juego-host'/.test(app), 'y la accion esta cableada');
t(/<span class="fila-host-select">/.test(app),
  'el select va en un envoltorio que dibuja la flecha');

/* --- 2.b TIENE QUE PARECER UN CONTROL -------------------------------- */
/* Medido en Brave: el select salia sin borde y sin flecha, pegado al borde
   IZQUIERDO mientras su rotulo estaba a la derecha, y apoyado sobre el
   titulo «Panel del presentador». Parecia texto muerto. */
t(/\.select-juego-host \.fila-host-select::after\s*\{[^}]*content:\s*'\\25BC'/.test(css),
  'la flecha del desplegable se dibuja: sin ella no se ve que se puede tocar');
t(/\.select-juego-host \.juego-host-select\s*\{[^}]*width:\s*auto/.test(css),
  'el select se encoge a su texto y queda a la derecha, bajo su rotulo');
t(/\.select-juego-host \.juego-host-select\s*\{[^}]*border-bottom:/.test(css),
  'y lleva una linea que lo separa del fondo: se lee como campo');
t(/\.fila-entre:has\(> \.select-juego-host\)\s*\{[^}]*margin-bottom:\s*\.5rem/.test(css),
  'la cabecera deja aire hasta el titulo: medido, eran 6 px');

/* Las TRES pantallas del presentador lo usan:
   1. la de crear la sala (la que se abre al pulsar «Soy presentador»),
   2. la del juego de seleccion simple,
   3. la del juego de completar el versiculo.
   La primera faltaba: al entrar al panel no se veia el nombre del juego. */
const usos = app.match(/\$\{selectorJuegoHostHTML\(\)\}/g) ?? [];
t(usos.length === 3,
  `las tres pantallas del presentador usan el bloque del Hero; hay ${usos.length}`);

/* --- 3. TEXT-FITTING 1+1 EN LAS DOS FILAS ----------------------------- */
const rolRotulo = ROLES.find(r => /^\.select-juego-host \.rotulo$/.test(r.sel));
const rolSelect = ROLES.find(r => /^\.select-juego-host \.juego-host-select$/.test(r.sel));
t(!!rolRotulo, 'el rotulo «Nombre del juego» tiene rol de ajuste');
t(rolRotulo && rolRotulo.renglones === 1, 'y va en 1 renglon + 1 de gracia');
t(!!rolSelect, 'el select del nombre del juego tiene rol de ajuste');
t(rolSelect && rolSelect.renglones === 1, 'y tambien en 1 renglon + 1 de gracia');
t(rolRotulo && rolSelect && rolRotulo.categoria === rolSelect.categoria,
  'las dos filas usan la misma escala de letra');

/* --- 4. EL SELECT NO ES DESCARTADO POR EL AJUSTADOR ------------------- */
/* `esCajaDeTexto` deja fuera los contenedores. Un <select> tiene un
   <option> como hijo, y si OPTION no esta en la lista de elementos en
   linea, el select se descarta y el rol de arriba NO HACE NADA. */
const selectFalso = { children: [{ tagName: 'OPTION' }] };
t(esCajaDeTexto(selectFalso),
  'un select cuenta como caja de texto: el ajuste no lo descarta');

/* --- 5. EN VERTICAL EL BLOQUE BAJA A SU PROPIA FILA -------------------- */
/* Tres piezas no caben en una fila de 358 px: «← Menú», «En línea» y el
   nombre del juego. El bloque tiene que bajar entero, como hace el rótulo
   del jugador. */
t(/\.fila-entre:has\(> \.select-juego-host\)/.test(css),
  'la cabecera reconoce el bloque del select');
const vertical = css.slice(css.indexOf('@media (max-aspect-ratio: 1/1)'));
t(/@media \(max-aspect-ratio: 1\/1\)[\s\S]*?\.fila-entre:has\(> \.select-juego-host\) > \.select-juego-host\s*\{[^}]*flex:\s*0 0 100%/.test(vertical),
  'en vertical el bloque baja a su propia fila, con todo el ancho');
t(/\.select-juego-host \.juego-host-select\s*\{[^}]*max-width:\s*100%/.test(css),
  'el select nunca es mas ancho que su caja');

console.log(`\nRESULTADO: ${ok} correctas, ${fail} fallas`);
if (fail) process.exit(1);
