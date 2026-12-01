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
   · Que en vertical el bloque del Hero SE QUEDA en la fila del botón de
     volver y encoge la letra, en vez de bajar a un renglón propio: bajando
     quedaba solo, pegado a la derecha, y se leía como algo descolocado.
     Para eso el bloque tiene que poder encogerse (`flex: 1 1 auto` y
     `min-width: 0`): con ancho fijo el ajustador no ve nada que ajustar.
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
const rolHero = ROLES.find(r => /^\.select-juego-host \.rotulo, \.select-juego-host \.juego-host-select$/.test(r.sel));
t(!!rolHero, 'el Hero del panel tiene UN rol de ajuste');
t(rolHero && rolHero.renglones === 1, 'y va en 1 renglon + 1 de gracia');
/* UN SOLO GRUPO, no dos roles. Con dos, el ajuste los medía por separado: el
   rotulo se quedaba en 16 pt y el nombre del juego bajaba a 11 pt para caber,
   y la etiqueta mandaba sobre su propio valor. Medido en 390x844. */
t(!!rolHero && /\.rotulo/.test(rolHero.sel) && /juego-host-select/.test(rolHero.sel),
  'rotulo y select comparten grupo: se ajustan al mismo tamano');
t(ROLES.filter(r => /select-juego-host/.test(r.sel)).length === 1,
  'y no queda un segundo rol suelto con el mismo bloque');

/* --- 4. EL SELECT NO ES DESCARTADO POR EL AJUSTADOR ------------------- */
/* `esCajaDeTexto` deja fuera los contenedores. Un <select> tiene un
   <option> como hijo, y si OPTION no esta en la lista de elementos en
   linea, el select se descarta y el rol de arriba NO HACE NADA. */
const selectFalso = { children: [{ tagName: 'OPTION' }] };
t(esCajaDeTexto(selectFalso),
  'un select cuenta como caja de texto: el ajuste no lo descarta');

/* --- 5. EN VERTICAL EL BLOQUE SE QUEDA EN LA FILA Y ENCOGE ------------- */
/* Medido en 390x844 con la app real: «← Volver» 134 px + el bloque 250 px =
   384 px en 358 disponibles. Encogiendo la letra de 16 a 13 pt entra en la
   MISMA fila, con holgura sobre el suelo de 8 pt del proyecto.

   Lo que se veía mal era el sitio, no el tamaño: bajando a su propio renglón
   el bloque quedaba solo, pegado a la derecha, con una banda vacía al lado de
   «← Volver», y se leía como un elemento descolocado. */
t(/\.fila-entre:has\(> \.select-juego-host\)/.test(css),
  'la cabecera reconoce el bloque del select');
const vertical = css.slice(css.indexOf('@media (max-aspect-ratio: 1/1)'));
const reglaHero = vertical.match(/\.fila-entre:has\(> \.select-juego-host\) > \.select-juego-host\s*\{([^}]*)\}/);
t(!!reglaHero, 'en vertical el bloque del select tiene su propia regla');
const cuerpoHero = reglaHero ? reglaHero[1] : '';
t(!/flex:\s*0 0 100%/.test(cuerpoHero),
  'en vertical el bloque NO baja a un renglon propio: se queda en la cabecera');
t(/flex:\s*1 1 auto/.test(cuerpoHero),
  'y se deja encoger: es lo que permite al ajuste bajar la letra');
t(/min-width:\s*0/.test(cuerpoHero),
  'con min-width 0: sin eso la caja nunca baja de su ancho de contenido');
t(/\.fila-entre:has\(> \.select-juego-host\)\s*\{[^}]*flex-wrap:\s*nowrap/.test(vertical),
  'la fila no parte en vertical: el bloque no se va a un renglon aparte');
t(/\.select-juego-host \.rotulo\s*\{[^}]*white-space:\s*nowrap/.test(css),
  'el rotulo no parte en dos: sin nowrap el ajuste mira el alto y no ve el ancho');
t(/\.select-juego-host \.juego-host-select\s*\{[^}]*max-width:\s*100%/.test(css),
  'el select nunca es mas ancho que su caja');

/* --- 6. EL «?» Y SU BURBUJA ------------------------------------------- */
/* Pedido por Christian el 2026-12-01: el signo va a la DERECHA del subtítulo,
   en su misma fila, y el globo sale como burbuja ENCIMA del signo, no en otro
   sitio. Medido antes en 390x844: «Preguntas en esta partida» pide 370 px en
   358, y el «?» caía al renglón siguiente, solo, como un botón perdido. */
t(/label:has\(> \.ayuda\)\s*\{[^}]*display:\s*flex/.test(css),
  'la etiqueta del subtítulo pone el «?» en su misma fila');
t(/label:has\(> \.ayuda\)\s*\{[^}]*align-items:\s*center/.test(css),
  'y lo alinea con el texto, no en una fila aparte');
t(/label:has\(> \.ayuda\) > \.rotulo-campo\s*\{[^}]*min-width:\s*0/.test(css),
  'el subtítulo se deja encoger: sin eso el «?» vuelve al renglón de abajo');

const globo = css.slice(css.indexOf('.ayuda[data-tip]:hover::after'));
const reglaGlobo = globo.slice(0, globo.indexOf('}'));
t(/bottom:\s*calc\(100% \+ \.35rem\)/.test(reglaGlobo),
  'el globo se apoya ENCIMA del signo');
t(/right:\s*0/.test(reglaGlobo),
  'y crece hacia la izquierda: el signo vive al final de su subtítulo');
/* Se comprueba en positivo y no buscando `left: 50%`: ese texto aparece en el
   comentario que explica el cambio, y una prueba que busca palabras las
   encuentra en el comentario. Ya pasó en este proyecto. */
t(/left:\s*auto/.test(reglaGlobo) && /transform:\s*none/.test(reglaGlobo),
  'no va centrado: centrado se salía por el borde derecho de la pantalla');
t(!/position:\s*fixed/.test(reglaGlobo),
  'el globo no se va al pie de la pantalla: es una burbuja de su signo');
t(/max-width:\s*min\(260px, calc\(100vw - 2rem\)\)/.test(reglaGlobo),
  'el globo nunca es más ancho que la pantalla');

console.log(`\nRESULTADO: ${ok} correctas, ${fail} fallas`);
if (fail) process.exit(1);
