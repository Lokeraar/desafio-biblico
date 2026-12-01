/* =====================================================================
   Desafío Bíblico — acceso
   ---------------------------------------------------------------------
   QUÉ PANTALLAS NO SE ABREN SIN LA CLAVE MAESTRA.

   REGLA DEL PROYECTO (corregida el 2026-11-30): la clave maestra se pide al
   CREAR LA SALA, no al entrar al panel del presentador. Antes se pedia al
   entrar a «Soy presentador», y el presentador no podia ver el panel —ni el
   juego, ni los temas, ni quantas preguntas— hasta acertar la llave.

   La CONFIGURACION del proyecto si queda detrás de la clave: ahi se cambia
   la llave, se administran los temas y se manages la marca.

   La decision no toca nada: dice que vista necesita clave. Asi se puede probar
   sin navegador, igual que `liberar.js` y `crear-sala.js`.
   ===================================================================== */

/**
 * Vistas que NO se abren sin la clave maestra.
 *
 * - `config` la configuracion del proyecto: clave maestra, temas, marca.
 *
 * `host` NO está en la lista. La clave se pide al CREAR LA SALA, no al entrar
 * al panel: el presentador tiene que poder abrir el panel, ver de qué juego
 * se trata y cargar los temas (`topic_list` es publico, no pide clave) antes
 * de que se le pida la llave. La llave se pide en el boton «Crear sala», que
 * es donde de verdad se protege el trabajo.
 *
 * `menu`, `join` y `tv` quedan abiertas a proposito: el jugador entra con un
 * codigo y el televisor solo mira. Pedirles la clave a ellos seria cerrar la
 * puerta a quien viene a jugar.
 */
export const VISTAS_CON_CLAVE = ['config'];

/**
 * ¿Esta vista necesita la clave maestra antes de entrar?
 *
 * @param {string} vista  la ruta sin `#/`, por ejemplo `host`
 * @returns {boolean}
 */
export function requiereClave(vista) {
  return VISTAS_CON_CLAVE.includes(String(vista ?? '').trim().toLowerCase());
}

/**
 * ¿Se puede entrar a esta vista?
 *
 * `adminClave` es la clave ya verificada en esta sesion: una vez dentro, no se
 * vuelve a pedir en cada pantalla. Volver a pedirla seria pedir la misma llave
 * dos veces para la misma puerta.
 *
 * LA PRIMERA CLAVE ES LA EXCEPCION, y es obligatoria: se establece EN
 * configuraciones. Si esa pantalla se cerrara con una clave que todavia no
 * existe, una instalacion nueva quedaria sin ninguna puerta de entrada y sin
 * forma de crear la primera llave. Es el mismo candado sin salida que ya se
 * corrigio en la base (`20261118000001_clave_inicial.sql`): si no hay clave,
 * no hay nada que comprobar.
 *
 * @param {string} vista
 * @param {string|null} adminClave
 * @param {{ hayClaveConfigurada?: boolean }} [opciones]
 *        `hayClaveConfigurada` en `false` abre `config`: es la puerta para
 *        crear la primera clave.
 * @returns {boolean}
 */
export function puedeEntrar(vista, adminClave, { hayClaveConfigurada = true } = {}) {
  if (!requiereClave(vista)) return true;
  if (esVista(vista, 'config') && !hayClaveConfigurada) return true;
  return Boolean(adminClave);
}

/**
 * ¿Esta vista es `vista`, comparando como lo hace `requiereClave`?
 * Se saca aparte para que las dos funciones normalicen igual: si una aceptara
 * «  HOST  » y la otra no, la misma ruta pediria clave y no la dejaria pasar.
 *
 * @param {string} vista
 * @param {string} esperada
 * @returns {boolean}
 */
function esVista(vista, esperada) {
  return String(vista ?? '').trim().toLowerCase() === esperada;
}

/**
 * LA PUERTA, COMO CALCULO PURO.
 *
 * En `app.js` esta decision vive dentro de `render()`, que necesita navegador.
 * Sacarla aqui permite probar el COMPORTAMIENTO —que el error de clave
 * incorrecta no se borre, que no se reabra el modal, a donde se vuelve— sin
 * DOM y sin red. La revision lo pidio: una prueba que solo busca texto en el
 * fuente no distingue «esto esta escrito» de «esto hace lo correcto».
 *
 * @param {object} entrada
 * @param {string} entrada.vista            la vista pedida
 * @param {string|null} entrada.adminClave  la clave ya verificada, o null
 * @param {boolean|null} entrada.claveConfigurada  null = todavia no se sabe
 * @param {boolean} [entrada.hayNube]       sin Supabase no hay clave que valga
 * @param {object|null} entrada.modal       el modal abierto, si hay
 * @returns {{ permite: boolean, vista: string, modal: object|null,
 *             vistaPendiente: string|null, abreModal: boolean }}
 */
export function resolverPuerta({ vista, adminClave, claveConfigurada, modal, hayNube = true }) {
  /* Sin servidor no hay clave que comprobar: la clave vive alla. Cerrar el
     paso en el modo local dejaria el panel inaccesible para siempre. */
  const permite = !hayNube || puedeEntrar(vista, adminClave, {
    hayClaveConfigurada: claveConfigurada !== false
  });

  // El menu siempre se puede ver: es donde vive la puerta.
  if (permite || vista === 'menu') {
    return { permite: true, vista, modal: modal ?? null, vistaPendiente: null, abreModal: false };
  }

  /* Si ya hay un modal de clave abierto NO se reemplaza. Reemplazarlo borraba
     el error de «clave incorrecta» en cada vuelta de render, y quien fallaba
     la clave veia el modal como si no hubiera pasado nada. */
  const yaPideClave = Boolean(modal && modal.tipo === 'clave');
  return {
    permite: false,
    vista: 'menu',
    modal: yaPideClave ? modal : { tipo: 'clave', para: 'acceso' },
    vistaPendiente: vista,
    abreModal: !yaPideClave
  };
}
