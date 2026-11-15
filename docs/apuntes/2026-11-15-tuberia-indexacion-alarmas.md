# Panel de alarmas con indexación y envío a ms08 — 15 nov 2026

## Contexto

Con AUD-207 (S6-10b), ms14:

- indexa los logs en db06;
- publica `AlarmaTecnica` hacia ms08 con un outbox;
- detecta ráfagas de errores;
- procesa solo el día en curso cada 15 min.

`GET /api/admin/tuberia/estado` trae ahora `origen`, `indexacion`, `publicacion`, `salida` y `programacion`, y en cada alarma `evento_id`, `publicable` y `publicada`.

## Qué muestra *Administración → Alarmas*

- **Tarjeta "Nuevos en db06":** documentos nuevos de la ejecución, cuántos ya estaban (reproceso sin duplicar) y los índices. Si db06 no está configurado lo dice.
- **Tarjeta "Alarmas enviadas a ms08":** total publicado y pendientes de envío, resaltados si hay alguno.
- **Por alarma:**
  - "Enviada a ms08" (verde), "Pendiente de envío" (ámbar) o "Solo panel" (líneas ilegibles);
  - tipo nuevo "Ráfaga de errores", y su umbral en la nota de umbrales.
- **Origen** de la última ejecución y de cada fila del historial (Manual o Automática), con una columna nueva "En db06".
- **Nota de ejecución automática:** cada cuántos minutos corre y cuándo fue la última, o que está apagada.
- **Errores** de indexación o de envío, explicando que se reintenta sin duplicar.
- **Aviso al procesar un día:** dice cuántos documentos se indexaron y cuántas alarmas se enviaron.

Con un ms14 anterior (sin esos campos) la pantalla se ve como antes.

## Verificación

En `node:24-slim`:

- `tsc` y ESLint + Prettier, sin errores;
- **474 pruebas** (3 nuevas del panel), con 90,9 % de líneas;
- `ng build`.
