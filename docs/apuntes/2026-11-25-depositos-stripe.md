# 2026-11-25 · Depósitos y retiros con Stripe

Rama: `feat/frontend/fondos/depositos-stripe`. Depende de ms11 (`/interno/pagos`) y ms06 (`/api/fondos/depositos/checkout`, `/api/fondos/depositos/{id}`, `/api/fondos/retiros/reembolsable`).

## Pantallas

| Ruta | Qué hace |
|---|---|
| `/app/fondos` y `/app/fondos/depositar` | Monto y "Pagar con tarjeta (Stripe)": ms06 valida y devuelve la URL de Checkout y se redirige con `Navegador`. Ya no se pide código para depositar. |
| `/app/fondos/retirar` | Código de un solo uso, como antes. Muestra el desglose antes de confirmar ("USD X a su tarjeta y USD Y por transferencia") y el resultado real de ms06 después. |
| `/app/fondos/deposito/exito?deposito=` | Consulta el depósito cada 2 s (hasta 30 veces): acreditado; pago fallido o vencido (con el motivo y "no se hizo ningún cobro"); devuelto (p. ej. ya había un depósito ese día); o "se está confirmando, no vuelva a pagar". |
| `/app/fondos/deposito/cancelado?deposito=` | "No se pudo procesar el pago": si Stripe registró un rechazo (`card_declined`, `insufficient_funds`, `incorrect_cvc`…), lo muestra traducido. |

## Errores

`mensajeErrorFondos` traduce los códigos de ms06:
- `LIMITE_OPERACIONES`.
- `LIMITE_DIARIO`, con el detalle de ms06 que dice cuánto queda en el día.
- `PAGOS_NO_DISPONIBLES`, y también los 502 y 503.
- `REEMBOLSO_RECHAZADO`.
- `FONDOS_INSUFICIENTES`.
- 403: cuenta no activa.
- 400: monto mínimo de Stripe, USD 0,50.

Los motivos de Stripe se traducen con `motivoPago`; uno desconocido usa el texto genérico.

## Pruebas

- `deposito-resultado.spec.ts` (8 casos).
- `portafolio-fondos.spec.ts`: depósito por Stripe, siete errores, retiro con desglose, cuenta sin 2FA, reembolso rechazado, cambio de pestaña y reversos.
- `trading.spec.ts` y `entrada-directa.spec.ts` actualizados.
- Totales: 566 pruebas, 89,5 % de líneas; typecheck, ESLint, Prettier y build.
