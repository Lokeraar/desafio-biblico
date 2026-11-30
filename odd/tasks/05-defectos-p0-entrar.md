# 05 — Defectos P0 de entrada y unión a sala

Origen: ODD 03 — los 100 defectos de la revisión manual (2026-11-21).
Orden de ataque: P0 primero, en orden numérico.

## ADVERTENCIA (corregida el 2026-11-30)

Estos P0 **no tienen descripción de Christian**: ver la advertencia de
procedencia en `03-defectos-revision.md`. Lo que se corrigió aquí fue
**endurecimiento defensivo** (que un error de red no deje la pantalla
congelada), no la reproducción de un defecto confirmado.

- #1 y #39: `try/catch` alrededor de `app.cliente.unirse()`. Correcto y
  necesario en cualquier caso, pero **no verificado** contra el síntoma que
  Christian@vio, porque nunca dio los pasos para reproducirlo.
- #60: `try/catch` alrededor de `refrescar()` dentro de `unirse()`. Lo mismo:
  el sondeo ahora arranca aunque la primera lectura de estado falle.
- #13: el texto «Ups, no puedo cargar ahora» **no existe en el código**
  (0 apariciones). Sin ese texto no hay nada que corregir aquí.
- #18 y #23: ya estaban cubiertos por `traducirError()`.

**Pendiente real:** reproducir en dispositivo. El modo local (`src/lib/local.js`)
no pasa por la nube, así que estos caminos solo se ven con Supabase.

## Contexto verificado en código

| Archivo | Qué hace | Línea |
|---------|----------|-------|
| `src/app.js` | Maneja `data-accion="unirse"`, valida nombre, crea cliente nube, llama `app.cliente.unirse()` | `3513-3560` |
| `src/lib/cloud.js` | `rpc('player_join', ...)` con código normalizado y nombre; inicia sondeo del jugador | `539-558` |
| `src/lib/conexion.js` | `traducirError()` mapea códigos de error a mensajes de usuario | `91-155` |
| `src/lib/local.js` | `unirse: (nombre) => solicitar('unirse', ...)` (modo local) | `207` |

## Defectos P0

### #1 — Entrar como participante da error
**Síntoma:** al pulsar "Entrar" en el formulario de `#/join`, ocurre un error.
**Código relacionado:** `app.js:3513-3560` (case 'unirse').
**Hipótesis:** falta de try/catch alrededor de `app.cliente.unirse(codigo, nombre)` — si la red falla, la excepción no se captura.

### #39 — No se puede unir a partida: solo el globito gris
**Síntoma:** el indicador de carga gira para siempre sin resolver.
**Código relacionado:** `app.js:3546` (llamada sin try/catch), `cloud.js:539-558` (unirse sin manejo de excepción de red).
**Hipótesis:** misma que #1 — error de red no capturado deja el flujo colgado.

### #13 — Invitado no carga: «Ups, no puedo cargar ahora»
**Síntoma:** mensaje genérico de fallo al cargar.
**Estado:** por investigar.

### #18 — Invitado no encuentra sala (`sala_inexistente`)
**Síntoma:** el código de sala no existe.
**Estado:** `traducirError('sala_inexistente')` ya devuelve "Esa sala no existe." en `conexion.js:152`.

### #23 — Invitado: «no hay conexión» al entrar
**Síntoma:** error de red al entrar.
**Estado:** `traducirError('red')` ya devuelve "No hay conexión. Tu lugar sigue guardado." en `conexion.js:122`.

### #60 — Celular: se queda en «entrando a partida»
**Síntoma:** el flujo de entrada no termina de completar.
**Código relacionado:** `app.js:3553-3560` (navegación a `play` después de unirse).
**Hipótesis:** si `ir('play')` no se procesa o `render()` no se ejecuta tras unirse.

## Plan de acción

1. **try/catch en `app.js:3546`** — envolver `app.cliente.unirse()` para capturar errores de red y mostrar aviso en vez de colgarse.
2. **try/catch en `cloud.js:539-558`** — envolver `rpc('player_join', ...)` para no propagar excepciones no controladas.
3. Verificar que `ir('play')` + `render()` completen correctamente tras unirse.
4. Correr `bash scripts/probar.sh --js` tras cada cambio.
5. Commit y push por cada defecto corregido.

## Artboards del Canvas pendientes (sent, queued / in progress)

| Artboard | Estado Canvas |
|----------|---------------|
| 02-entrar.html | sent, queued |
| 03-sala-espera.html | in progress |
| 04-ronda.html | sent, queued |
| 05-presentador.html | sent, queued |
| 07-modales.html | in progress |
| 08-configuraciones.html | sent, queued |

Estos se revisan DESPUÉS de los P0, en el orden del ODD 03 (P0 → P1 → P2).
