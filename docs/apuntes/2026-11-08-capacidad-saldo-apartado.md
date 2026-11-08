# 2026-11-08 · Cuánto puede comprar y vender, y saldo apartado

Rama `feat/frontend/trading/capacidad-saldo-apartado` (desde `origin/main`). Acompaña a `feat/ms04/ordenes/reserva-al-encolar-vencimiento`.

## Contexto (reglas de negocio del 8-nov)

- Una orden en cola aparta el saldo (o las acciones) desde que se confirma: no se puede encolar más de lo que se tiene.
- Si no sale de la cola en 2 días hábiles, vence a medianoche y se devuelve lo apartado.
- El margen de las compras a mercado es 2 %: cubre el cambio de precio entre la compra y la ejecución.

## Qué se hizo

- `OrdenesApi.capacidad(ticker, tipo, precioLimite)` → `GET /api/ordenes/capacidad`. Modelo `Capacidad`; `Orden.expiraEn`.
- **Operar (UI-INV-06):** letrero bajo los campos con dos filas: "Puede comprar hasta N acciones de X" (monto, saldo disponible, comisión y margen, o "al precio límite" en LIMIT) y "Puede vender hasta M acciones" (sin las apartadas). Resalta la fila del sentido elegido; cada una tiene "Usar máximo", que pone la cantidad y el sentido. Debajo, lo apartado en órdenes (`reservado` de ms06) y la regla de vencimiento. Se consulta al cambiar acción, tipo o precio límite, con 300 ms de calma (`debounceTime` + `switchMap`). Si ms04 no responde, el letrero no aparece y la pantalla sigue como antes. "Acciones disponibles" usa `maximoVenta` cuando hay capacidad.
- **Detalle de orden (UI-INV-09):** si la orden está en cola, aviso de que ya tiene apartado su saldo y la fecha en que vence.
- Fondos y Portafolio ya mostraban el saldo reservado; no cambiaron.

## Verificación

En `node:24-slim`: `npm run typecheck`, `npm run lint` (ESLint + Prettier), `ng test --coverage` (39 archivos, 273 pruebas, 89,2 % de líneas) y `ng build`, sin errores. Pruebas nuevas: `operar-capacidad.spec.ts` (LIMIT con parámetros, MARKET con margen, "Usar máximo", lo apartado, falla de ms04) y `orden-detalle.spec.ts` (aviso de cola y vencimiento).
