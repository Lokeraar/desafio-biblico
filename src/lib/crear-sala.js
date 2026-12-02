/* =====================================================================
   Desafío Bíblico — crear sala
   ---------------------------------------------------------------------
   ¿SE PUEDE CREAR LA SALA, O FALTA ALGO ANTES?

   REGLA DEL PROYECTO: hay que solicitar la clave maestra para poder crear la
   sala; si se introduce incorrectamente, la sala no se crea.

   La decisión no toca nada: recibe lo que hay en el estado y dice QUÉ TOCA
   hacer. Así se puede probar sin navegador y sin servidor, que es el mismo
   camino que ya siguen `liberar.js` y `conexion.js`.

   Quien la usa (`app.js`) se queda con el efecto: pintar el aviso, abrir el
   modal o crear la sala de verdad.
   ===================================================================== */

/** Lo que puede pasar al pulsar «Crear sala». */
export const AL_CREAR = {
  SIN_TEMA: 'sin-tema',        // falta elegir tema: se avisa y no se pide clave
  PEDIR_CLAVE: 'pedir-clave',  // hay tema y la acción está protegida
  CREAR: 'crear'               // hay tema y no se necesita clave
};

/**
 * Qué hay que hacer al pulsar «Crear sala».
 *
 * EL ORDEN IMPORTA, y es lo que esta función fija:
 *   1. Sin tema no se pide la clave. Pedir una llave para después decir «te
 *      falta el tema» hace escribir la clave para nada, y encima gasta un
 *      intento del candado si se teclea mal.
 *   2. Con tema y clave configurada (o todavía desconocida), se pide la clave.
 *   3. Sin clave configurada o en modo local, se crea directamente.
 *
 * Una clave de otra acción no autoriza una creación nueva. El modal ejecuta
 * directamente la acción que acaba de validar, sin volver a esta decisión.
 *
 * @param {object} estado
 * @param {string|null} estado.temaElegido id del tema, o null si no hay
 * @param {boolean} [estado.requiereClave] false solo si se sabe que no hace falta
 * @returns {string} uno de `AL_CREAR`
 */
export function decidirCrearSala({ temaElegido = null, requiereClave = true } = {}) {
  if (!temaElegido) return AL_CREAR.SIN_TEMA;
  if (requiereClave) return AL_CREAR.PEDIR_CLAVE;
  return AL_CREAR.CREAR;
}
