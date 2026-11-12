# Restringir y levantar la restricción de un inversionista — 12 nov 2026

S5-16 · ms09 → ms01 · RF-20, RF-33 · acta de la reunión 3 (5-nov): *"el intervalo de restricción podrá ser de 2 a 24 horas, y será el administrador quien la levante"*.

## Qué se hizo

- **Servicio `CumplimientoApi`** (`core/cumplimiento.ts`) contra `/api/cumplimiento/usuarios/{id}` de ms09: consultar la restricción vigente (un 404 se toma como "sin restricción"), restringir `{motivo, horas}` y levantar `{motivo?}`.
- **Administración → Usuarios (UI-ADM-02):**
  - un inversionista **activo** tiene la acción **Restringir**, con duración de 2 a 24 horas y motivo de 5 a 300 caracteres;
  - un inversionista **restringido** tiene la acción **Levantar restricción**. Muestra desde cuándo está restringido, la duración, si ya venció, el motivo y el origen. El motivo para levantarla es opcional.
  - El estado "Operaciones restringidas" tiene una insignia ámbar propia.
  - ms01 aplica el cambio por un evento, así que el listado se vuelve a pedir enseguida y otra vez a los 2 s (`ESPERA_ESTADO_MS`).
- **Errores de ms09:** 409 `YA_RESTRINGIDO`, 403 (sin rol) y 5xx o sin conexión tienen su propio mensaje.

## Lo que ve el inversionista (sin cambios en su pantalla)

Cuando ms01 cambia el estado, publica `UsuarioEstadoCambiado`. ms13 cierra el WebSocket con el código 4403 y el frontend renueva el token. El token nuevo trae `estado=OPERACIONES_RESTRINGIDAS` y aparece el aviso de cuenta restringida (UI-SIS-05). Si el inversionista intenta crear una orden, ms04 responde 403. Al levantar la restricción pasa lo mismo, pero hacia `ACTIVO`.

## Verificación

- `tsc` (app y spec) y `ng build`: sin errores. ESLint y Prettier: sin errores en los archivos tocados.
- `npx ng test --watch=false`: 356 pruebas en verde, 10 nuevas (servicio y pantalla: validación de horas y motivo, recarga diferida, 409, restricción vencida, restricción no registrada en ms09 y errores).
