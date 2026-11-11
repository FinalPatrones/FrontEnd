# Registro de auditoría (UI-OFC-02) con datos de ms09

10-nov-2026 · S5-03 (registro inmutable de eventos de negocio)

## Qué cambió

- `/cumplimiento/busqueda` deja de estar "en construcción": muestra el registro de auditoría de ms09, del evento más reciente al más antiguo (50 por página, "Cargar más antiguos").
- Cada fila: secuencia, fecha, tipo de evento, servicio de origen, usuario, orden y hash corto. "Ver" abre el detalle: id del evento, hora de registro, hash anterior, hash y los datos del evento.
- "Verificar cadena" pide a ms09 que recorra toda la cadena. Si está íntegra lo dice; si no, muestra el registro donde se rompió, el motivo en lenguaje claro y marca esa fila en rojo.
- Servicio nuevo `core/auditoria.ts` (`AuditoriaApi`).

## Endpoints

| Método | Ruta | Uso |
|---|---|---|
| GET | `/api/auditoria/eventos?limite=50&antes=<secuencia>` | Página de registros; `siguiente` es el `antes` de la página siguiente. |
| GET | `/api/auditoria/cadena/verificacion` | `integra`, `revisados`, `ruptura { secuencia, eventId, motivo }`. |

Solo el rol `OFICIAL_CUMPLIMIENTO`. El 403 y el 503 (db06 caída) se explican en la pantalla.

## Pendiente (S6-06)

Filtros por usuario, fechas, tipo y activo, y la traza de una orden (UI-OFC-04).
