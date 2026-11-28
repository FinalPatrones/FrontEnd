# Liquidaciones, reportes de auditoría y ficha del investigado (27-nov)

Las últimas tres rutas que mostraban la pantalla comodín ("Pantalla pendiente… `docs/frontend/inventario-pantallas.md` … `mockups.drawio`") ya tienen su pantalla:

| Pantalla | Ruta | Backend |
|---|---|---|
| UI-ADM-05 Liquidación de comisionistas | `/admin/liquidaciones` | ms06 `feat/ms06/comisiones/liquidacion-comisionistas` |
| UI-OFC-03 Ficha del usuario investigado | `/cumplimiento/usuarios/:id` | ms09 `feat/ms09/auditoria/actividad-usuario-y-reportes` (+ restricción y casos que ya existían) |
| UI-OFC-05 Reportes de auditoría | `/cumplimiento/reportes` | ms09, misma rama |

## Decisiones

- **Se retira `EnConstruccion`** (`paginas/en-construccion.ts`), junto con la función `pantalla()` de `app.routes.ts` y las claves `sistema.ruta|sprint|sinSprint|pendiente|diseno`. Ninguna ruta lo usaba ya, y mostrarle al usuario rutas de archivos del repositorio no tenía sentido.
- **Liquidaciones:** nombres de comisionistas y clientes por `GET /api/admin/usuarios/{id}` (ms01; el administrador tiene acceso), resueltos una vez por id; mientras llegan, el id corto. El pago manda `totalEsperado`: si ms06 responde `TOTAL_DESACTUALIZADO`, el cuadro lo explica y pide volver a consultar. Las fechas son días UTC, como en ms06.
- **Ficha:** solo la cédula como dato personal (S7-06). Las métricas que duplican el promedio o más se resaltan. Acciones: restringir (motivo y 2–24 h), levantar (justificación opcional) y abrir investigación (caso de fraude), con los endpoints de ms09 que ya existían. Desde alertas, el detalle de un caso y la búsqueda (columna Usuario) se llega a la ficha con "Ver ficha"; antes solo se entraba escribiendo la URL.
- **Reportes:** CSV y PDF se descargan con el JWT (Blob), igual que el CSV del fondo. "Usted" en el historial cuando el reporte lo generó la sesión actual.

## Verificación

- `npm run typecheck`, `npm run lint` (ESLint + Prettier) y `ng build` sin errores.
- `npm run test:cov`: 83 archivos y 623 pruebas OK (11 nuevas en `liquidaciones.spec.ts`, `ficha-usuario.spec.ts` y `reportes-auditoria.spec.ts`; `busqueda-filtros.spec.ts` ajustada al enlace nuevo de la columna Usuario). La cobertura cumple el umbral.
- Todo en `node:24-slim` (el Node local es más viejo que el que pide Angular CLI 22).

## Hallazgo del entorno

En este worktree, `make dependencias DOCKER=1` terminó con 0 sin crear `node_modules`, y `make typecheck`/`make lint` también salieron con 0 sin hacer nada. Al correr `npm ci` directamente en el contenedor sí instaló. Antes de confiar en un "verde" de `make … DOCKER=1`, conviene revisar que `node_modules` exista.
