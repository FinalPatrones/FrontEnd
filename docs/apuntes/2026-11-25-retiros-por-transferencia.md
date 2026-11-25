# 25-nov · Retiros por transferencia y tabla de movimientos

Rama `feat/frontend/fondos/retiros-por-transferencia`. Va con ms06 (`feat/ms06/fondos/retiros-por-transferencia`) y ms05. Se despliega al final.

## Qué cambió

- **Retirar** muestra "Disponible para retirar: USD X" y, si el custodio retiene parte del saldo (Alpaca retiene los depósitos ACH unos días), cuánto, que ya sirve para invertir y la fecha de liberación prevista.
- Textos de la pantalla de fondos (seguridad del retiro, retención del custodio y límites) en registro formal, en español e inglés. No deja pedir el código por más de lo retirable; si no se sabe (ms06 no responde), deja intentar y ms06 valida.
- El retiro sale completo por transferencia: "Retiro registrado: USD X llegarán a su cuenta bancaria". Se quitan el desglose tarjeta/transferencia y `REEMBOLSO_RECHAZADO`.
- Errores nuevos: `FONDOS_EN_LIQUIDACION` (muestra el detalle de ms06 con el monto retirable) y `CUSTODIO_NO_DISPONIBLE`.
- **Movimientos:** al abrir un depósito o un retiro se ve el estado de su transferencia (en un retiro: "En proceso", "En camino a su banco", "Completado: enviado a su banco" o "Rechazado… devuelto a su saldo").
- **Tabla desordenada:** la fila usaba la clase `fila`, que en `styles.scss` es una rejilla de dos columnas para formularios; las celdas se apilaban. Ahora es `fila-mov`.

## Verificación

566 → 567 pruebas, cobertura del 89,5 % de líneas; typecheck, ESLint, Prettier y build de producción.
