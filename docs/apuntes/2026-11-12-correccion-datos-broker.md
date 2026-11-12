# Corrección de los datos que rechaza el custodio — 12 nov 2026

## Qué se hizo

- **Pantalla nueva `/app/perfil/datos-broker` (UI-INV-22b):**
  - muestra el estado de la cuenta en Alpaca y, si la rechazó, el motivo y los campos objetados, marcados en el formulario;
  - permite corregir nombre, identificación (el número de documento enmascarado; vacío = no cambia) y dirección;
  - al guardar, ms01 publica `DatosBrokerActualizados` y ms05 vuelve a pedir la cuenta.
- **Validación local:** las mismas reglas de ms01, más la del custodio: nombre, ciudad y departamento sin puntos ni símbolos ("Bogotá D.C." fue rechazado).
- **Perfil:** la tarjeta "Cuenta en el bróker" muestra el aviso del rechazo y enlaza a la corrección. El texto de la fase `rechazada` ya no dice "comuníquese con soporte".
- **Rechazo interno** (`interno: true`): se muestra "nuestro equipo lo está revisando" y no se pide corregir.
- **Cuenta ya abierta** (`corregible: false`): el formulario queda de solo lectura.

## Hallazgo

`make calidad DOCKER=1` no ejecuta typecheck, lint ni pruebas: `npm run …` dentro de `node:24-slim` sale con 0 sin hacer nada (solo `npx ng build` corre). Por eso una prueba que fallaba pasó por `make calidad`. Se verificó aparte:

- `npm run typecheck` y `npm run lint` en local;
- `npx ng test --watch=false --coverage` en Docker.

Queda en el backlog.

## Verificación

- `tsc` (app y spec), ESLint y Prettier: sin errores.
- `ng test`: **346 pruebas** (6 nuevas en `datos-broker.spec.ts`) y cobertura de sentencias del 89,8 %.
- `ng build`: correcto.
