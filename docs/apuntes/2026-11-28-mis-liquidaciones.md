# 2026-11-28 · UI-COM-07 Mis liquidaciones (HU-66)

## Qué se hizo
- Pantalla `/asesor/liquidaciones` (`paginas/comisionista/liquidaciones.ts`), en el menú del comisionista como «Mis liquidaciones»:
  - KPI de lo pendiente de pago (hasta hoy, UTC), comisiones pendientes con su rango de fechas y pagos recibidos con el último.
  - Lo pendiente por cliente y por orden (valor operado, comisión cobrada y su parte).
  - Historial paginado (10 por página) de pagos: fecha, periodo, referencia, notas y total; «Ver comisiones» abre las comisiones que cubrió el pago.
- `MisLiquidacionesApi` en `core/liquidaciones.ts` contra `/api/comisionistas/me/liquidaciones` (ms06).
- Mis comisiones (UI-COM-06): estados `PARCIAL` («Pagada en parte») y `LIQUIDADA` («Pagada»), nota nueva y enlace a Mis liquidaciones. Tipo `EstadoLiquidacion` y `parteLiquidada`/`liquidacionId` opcionales en la comisión de ms12.
- Traducciones en español e inglés (`misLiquidaciones.*`, `menus.misLiquidaciones`, `titulos.misLiquidaciones`).

## Decisiones
- **Nombres de los clientes** con `GET /api/asesoria/clientes` (ms12, solo los vigentes). Un cliente que ya no está asociado se muestra con su id corto: el comisionista no puede consultar ms01.
- **Solo lectura.** El pago lo registra el administrador (UI-ADM-05); el comisionista recibe el correo de ms08 que enlaza aquí.
- `menus.liquidaciones` ya existía para el administrador; el del comisionista es `menus.misLiquidaciones`.

## Verificación
En `node:24-slim`: `npm run typecheck`, `npm run lint` (ESLint y Prettier), `npm run test:cov` (627 pruebas; `liquidaciones.ts` del comisionista con 100 % de líneas) y `ng build`.
