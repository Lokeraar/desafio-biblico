# Clave maestra por acceso

## Alcance

La clave maestra se vuelve a pedir cada vez que se inicia un acceso o acción que ya está protegida. Una validación anterior no autoriza una entrada nueva ni otra acción independiente. Abrir el formulario de presentador sin sala conserva su acceso sin clave; crear sala exige la clave cada vez si está configurada. Al recuperar una partida como presentador, sea al volver a entrar o al recargar, se valida antes de restablecer el control. La validación no se repite por cada render ni por cada botón ordinario durante una partida activa. Mantener el comportamiento previsto si no hay clave configurada y no alterar el acceso de participantes o TV. Cancelar o fallar no debe cerrar la sala ni habilitar sus controles.

## T1 — Acotar la autorización y proteger la recuperación

- [x] Agregar pruebas de regresión que fallen con la autorización anterior y la recuperación automática sin validación.
- [x] Adaptar los puntos existentes de validación y recuperación sin cambios de backend.
- [x] Ejecutar pruebas enfocadas y la suite JS; verificar con una sala simulada que cancelar no cambia una sala activa.

Evidencia local: 80 comprobaciones enfocadas y 1348 de JavaScript en verde. La revisión independiente detectó cuatro recorridos adicionales; sus regresiones se incorporaron antes de fijar el candidato.
