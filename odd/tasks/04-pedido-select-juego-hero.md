# 04 — Select de juego en el Hero del panel del presentador

Origen: pedido de Christian el 2026-11-30, corrección de lo implementado en el commit anterior.

## T11 — Select de juego en el Hero (panel del presentador)

### Lo que pide Christian
- El botón «Soy presentador» NO debe pedir la contraseña maestra. La clave solo se pide al dar al botón «Crear sala`.
- En el Hero del panel (parte superior derecha), aparece el nombre del juego en dos filas:
  1. Primera fila: «Nombre del juego»
  2. Segunda fila: un `<select>` funcional con los juegos listos, para cambiar de juego sin volver al menú.
- Ambas filas con text-fitting 1+1 (una fila + una de gracia).

### Cambios realizados

**`src/app.js`:**
- `selectorJuegoHostHTML()` en el panel: `<div class="select-juego-host">` con el span «Nombre del juego» y un `<select data-accion="cambiar-juego-host">` con las opciones de `JUEGOS` filtradas por `.listo`.
- Case `cambiar-juego-host` en el switch de acciones: actualiza `app.juegoElegido`, limpia el tema y redibuja.
- El botón «Soy presentador» del menú entra directo al panel sin pedir clave (la clave se pide solo al crear sala, en `case 'crear-sala'` de `lib/crear-sala.js`).

**`styles.css`:**
- `.select-juego-host` con `flex-direction: column`, `align-items: flex-end`, `gap: .1em`, `margin-left: auto`, `text-align: right`.
- `.select-juego-host .rotulo` a `var(--t-xs)` y `.select-juego-host .juego-host-select` a `var(--t-sm)`.

**`src/lib/ajuste.js` (ROLES):**
- `.select-juego-host .rotulo`: `categoria: 'contenido', renglones: 1`
- `.select-juego-host .juego-host-select`: `categoria: 'contenido', renglones: 1`

### Verificación
- [x] `bash scripts/probar.sh --js`: 1201 correctas, 0 fallas
- [x] Commit `107869d`, push a `origin/main`
- [x] `bash scripts/al-publicar.sh`: verificado — `src/app.js` se sirve igual que en el repositorio

## Lo que NO está confirmado en producción (del Canvas `design/completo`)

Estado del handoff en `gentle_design list` (fecha 2026-11-30):

| Artboard | Estado Canvas | ¿En producción? |
|----------|---------------|-----------------|
| 01-menu.html | implemented | Sí |
| 06-ceremonia.html | implemented | Sí |
| 02-entrar.html | sent, queued | No |
| 03-sala-espera.html | in progress | No |
| 04-ronda.html | sent, queued | No |
| 05-presentador.html | sent, queued | Sí (parcial) |
| 07-modales.html | in progress | No |
| 08-configuraciones.html | sent, queued | No |

Pendiente: marcar handoffs como `implemented` y verificar visualmente con el Canvas corriendo.

## Fuera de alcance, por decisión previa
- «Respuesta abierta» (`listo: false` en `app.js`)
- Estados «parcial» y «éxito-vacío»
- Historial de partidas
