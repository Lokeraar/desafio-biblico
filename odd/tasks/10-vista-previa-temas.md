# Vista previa y confirmación de temas compartidos

Reemplaza la interacción de guardado por acción descrita en 09 solo para el selector visual. No reabre el alcance de credenciales de otros controles que ya tenían validación específica (p. ej. cierre de salas o cambio de clave). Trabajar sobre el diff existente no publicado; sin producción ni push.

## T1 — Previsualización y navegación
- Al tocar un tema dentro de una visita ya validada a Configuración, aplicarlo inmediatamente en esa pantalla y marcarlo como vista previa. Sin escritura, sin otro modal de clave. Reutilizar la clave de esta visita exclusivamente al confirmar el tema. Distinguir confirmado de borrador; volver a tocar el confirmado quita el pendiente. No almacenar borradores fuera de la página.
- Al pulsar Menú o volver mediante el historial nativo (desde el teléfono o el navegador), si hay cambios, mostrar «Confirmar cambios» y «Descartar cambios». Mantener Configuración visible hasta decidir. Confirmar escribe una sola vez, conserva la edición si falla con error visible y continúa al destino solo si se confirma; descartar vuelve al último tema confirmado y continúa sin escribir. No interferir con historial o navegación sin borrador ni reutilizar la clave al volver. Menú es el único botón de navegación de Configuración; no hay botones Atrás ni Recargar. Al recargar desde el navegador o cerrar la página, se usa el aviso nativo cuando el navegador lo permite; continuar descarta el borrador. Retirar aviso al quedar sin cambios; no interceptar con prompt falso.
- Tests RED/GREEN de lo anterior, incluido cambio de hash desde el historial, error y guardados duplicados. Preservar solicitudes de clave para entrar y recuperación del presentador.

## T2 — Propagación sin recargar partidas
- El tema confirmado se aplica en cualquier ruta y se actualiza en dispositivos con la aplicación abierta, incluidas partidas activas de presentador, jugador y TV sin reiniciar, reconectar ni recrear controles. Preferir consulta ligera, periódica y deduplicada, sobre modo y revisión de portada; solo descargar bytes de portada cuando el modo automático los necesita y la portada cambió. Al perder red conservar el último confirmado; al volver sincronizar. No pisar una vista previa local con cambios ajenos; al descartar mostrar el último confirmado conocido. Mantener API previa y comportamiento con backend anterior. Sin dependencias ni producción.
- Pruebas de contrato SQL (si cambia), pruebas JS y comprobación visual con el selector en acción y dos clientes simulados. Mostrar antes/después con medidas, no pedir verificación manual.

### Evidencia local
- Suite JavaScript: 1429 comprobaciones en verde. SQL aislado: la prueba falló sin la consulta ligera y pasó con ella (209 avisos).
- Brave con servidor simulado: 10 comprobaciones y 5 capturas en `.shots/tema-previa/index.html`. Probados Atrás y Adelante, Menú y Recargar de la app. En TV, la misma ronda cambió de fondo sin reemplazar el reloj, la opción ni la conexión. Presentador y participante se cubrieron con pruebas JavaScript simuladas. El aviso nativo no se comprobó visualmente.
- Sin cambios en producción ni publicación.
- 2026-12-02: una captura de Brave aportada por Christian mostró el aviso nativo. Se retiran los botones Atrás y Recargar de Configuración; sus comprobaciones anteriores quedan como evidencia histórica.

### Comprobación de navegador
1. Entrar a Configuración con una clave de prueba. Tocar dos paletas: cambia el fondo de inmediato, no se abre otro diálogo de clave y no se envía escritura.
2. Con un borrador, pulsar Atrás del navegador: Configuración queda visible hasta decidir. Tras descartar, comprobar el destino real y que Adelante permite volver a Configuración, ahora pidiendo clave. Repetir con Menú. Comprobar que es el único botón de navegación en Configuración, antes y durante la vista previa. Con un borrador, recargar desde el navegador: cancelar conserva la vista previa; si se permite la recarga, el borrador se descarta sin guardar.
3. Con otra pantalla en una partida, confirmar un tema distinto. Comprobar que cambian los colores sin recrear el control de juego ni reiniciar la ronda, y que descartar en un intento posterior no envía ningún cambio a esa pantalla.
