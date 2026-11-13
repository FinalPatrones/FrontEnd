# Aviso de restricción por correo en el frontend — 13 nov 2026

## Contexto

AUD-226: además de cambiar el estado en ms01, el usuario restringido debe **recibir un correo**. ms08 (`feat/ms08/cumplimiento/aviso-restriccion`) genera los avisos `RESTRICCION` y `RESTRICCION_LEVANTADA`, siempre por correo y en el centro de notificaciones.

## Qué cambia en el frontend

- **Centro de notificaciones y toast:** íconos `⚠` y `✓` para los dos avisos; `RESTRICCION` lleva a `/cuenta-restringida` y `RESTRICCION_LEVANTADA` a `/app/operar`.
- **Estado al instante:** al recibir cualquiera de los dos avisos por el socket, `NotificacionesApi` llama a `Sesion.renovarAhora()`. El estado viaja en el token; así el aviso rojo de "operaciones restringidas" aparece o se quita sin esperar a que venza el access token (ms01 también revoca los tokens y ms13 cierra el socket con 4403, que ya renovaba; esto lo cubre aunque el socket se haya reconectado antes).
- **Comisionistas:** el botón *Restringir* / *Levantar restricción* de *Administración → Usuarios* ya no es solo para inversionistas: también aparece para comisionistas (ellos también crean órdenes). ms01 y ms09 no filtran por rol.
- **Textos:** la ayuda del formulario de restricción, los mensajes de confirmación y la página `/cuenta-restringida` dicen que el usuario recibe un correo con el motivo y el plazo, y otro cuando se levanta.

## Verificación

En `node:24-slim` (Node local 22.22.2 es menor que el mínimo del CLI): `tsc` (app y specs), ESLint + Prettier, **368 pruebas** (51 archivos) con 90,6 % de líneas, y `ng build`. `make calidad DOCKER=1` sigue sin ejecutar typecheck, lint ni pruebas (pendiente ya anotado en el backlog); se corrieron con `npx` en el contenedor.
