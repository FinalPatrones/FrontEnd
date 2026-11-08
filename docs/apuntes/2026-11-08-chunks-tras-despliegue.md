# Chunks que no existen tras un despliegue (404)

8-nov-2026 · rama `fix/frontend/despliegue/chunks-tras-despliegue`

## Síntoma

Después de entrar con el MFA, la app no pasaba a la pantalla siguiente y se quedaba cargando. En la consola: `GET https://accionesud.online/chunk-BZWnCbtk.js` → 404.

## Causa

- El despliegue del PR #26 (23:33) reemplazó el contenedor del frontend. La imagen nueva solo trae los chunks de su build (`main-QC5BTTF5.js` y los suyos); los del build anterior desaparecen.
- La pestaña estaba abierta desde antes, con el `main-*.js` viejo en memoria. Al navegar a una ruta *lazy* pidió `chunk-BZWnCbtk.js`, del build anterior, y el `import()` falló.
- El `index.html` nunca se cachea (`Cache-Control: no-cache`); los `.js` con hash sí (`immutable`), y eso está bien. El problema es solo de las pestañas ya abiertas.
- La recarga de respaldo del PR #26 venía en el código nuevo, así que no podía rescatar una pestaña que corría el viejo.

## Corrección

- `core/recarga-chunks.ts` con `withNavigationErrorHandler` en el router. Cuando una navegación falla porque no se pudo importar un chunk, hace una carga completa de la URL de destino. Reconoce los mensajes de Chrome, Firefox y Safari.
  - Llega el `index.html` nuevo y la sesión vuelve con la cookie `ud_refresh`.
  - Aplica a todas las pantallas, no solo al MFA.
- **Sin bucles:** si la misma URL ya se recargó hace menos de 10 s (marca en `sessionStorage`), no se insiste.
- Otros errores de navegación no recargan.

Las pestañas abiertas antes de este despliegue todavía corren el código viejo: para ellas, recargar a mano una vez.

## Verificación

- `recarga-chunks.spec.ts`:
  - mensajes de chunk de cada navegador frente a otros errores;
  - protección contra bucles;
  - el router con una ruta cuyo `loadComponent` falla: recarga la URL de destino;
  - otro error no recarga;
  - sin ventana no hace nada;
  - `sessionStorage` bloqueado recarga igual.
- tsc, ESLint, Prettier, 314 pruebas (89,6 % de líneas) y `ng build`.
- En producción se comprobó que el `index.html` servido es el nuevo y que `chunk-BZWnCbtk.js` responde 404.

## Pendiente

Conservar en la imagen los chunks del build anterior: evitaría hasta la recarga, pero exige guardar los artefactos entre despliegues.
