# Reparto real de la comisión y selectores propios en todas las pantallas

19-nov-2026 · rama `feat/frontend/asesoria/reparto-real-y-selectores`

Pendientes del backlog de la revisión del 18-nov.

## Reparto real de la comisión

`GET /asesoria/ordenes` (ms12) trae `comision` con lo que cobró ms06 por cada orden firmada (FinalPatrones/ms12-Asesoria#7, FinalPatrones/ms06-PortafolioFondos#8). `repartoOrden` usa esa base, ese total y la parte del comisionista; solo estima con 2 % y 40/60 (con "≈") cuando la orden aún no se ha liquidado o el ms12 desplegado no trae el campo.

## Selectores

- `aud-selector` tiene `buscable`: la lista abre con un campo que filtra sin tildes ni mayúsculas; flechas, Enter y Escape funcionan desde él. Se usa en las listas de países.
- Pipe `opciones` (`compartido/formulario/opciones.ts`): convierte los catálogos `{ codigo, nombre }` o listas de textos en opciones traducidas, con la opción vacía ("Todos") si se pide; sigue el cambio de idioma.
- Se reemplazaron los 20 `<select>` nativos que quedaban: registro (tipo de documento, tres países, país de residencia, nivel), datos del bróker (cinco), preferencias (dos), perfil (nivel), acceso de demostración, alertas y búsqueda de cumplimiento (cuatro) y el filtro de sector de Mercados. El formulario de alertas usa `aud-selector-accion` (con precio en vivo).
- ESLint: `label-has-associated-control` reconoce los controles propios (`controlComponents`), porque un `<label>` que envuelve `aud-selector` nombra a su botón interno.
- Pruebas: `elegir()` de `pruebas/formularios.ts` maneja `aud-selector[name]`, y `elegirPorNombre` / `valorSelector` lo eligen o leen por su `name`.

## Verificación

typecheck, ESLint y Prettier sin errores; en Node 24, 73 archivos y 520 pruebas OK, cobertura 91,32 % de líneas; `ng build` sin advertencias.
