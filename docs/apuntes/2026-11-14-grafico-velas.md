# Gráfico de velas japonesas — 14 nov 2026

## Contexto

`GET /historico/{ticker}` de ms03 ya devuelve barras OHLCV: 5 minutos en 1D (solo la última sesión), 1 hora en 1S y diarias en 1M, 3M y 1A. El gráfico del detalle (CMP-08) solo dibujaba la línea de cierres; la apertura, el máximo y el mínimo se veían únicamente en la tabla.

## Decisión

- **Selector "Línea y promedio / Velas"** encima del gráfico. Es un `radiogroup` accesible con teclado.
  - En línea, el gráfico queda como estaba.
  - En velas:
    - cada barra es un cuerpo de la apertura al cierre (al menos 1 unidad de alto) y una mecha del mínimo al máximo;
    - es verde (`--positivo`) si cierra arriba de la apertura y roja (`--negativo`) si cierra abajo;
    - el volumen toma el color de su vela;
    - el promedio, el mínimo, el máximo, el último precio, la cruz y la tabla siguen igual;
    - el tooltip agrega la variación de la vela frente a su apertura.
- **Escala Y en velas:** incluye el máximo y el mínimo de cada barra, para que ninguna mecha se salga del área.
- **SVG propio, sin librería:** se mantienen el tema, la accesibilidad y las pruebas del componente. `lightweight-charts` duplicaría el gráfico.
- **Preferencia** en `localStorage` (`aud.grafico.tipo`), dentro de `try/catch`. Si el navegador lo bloquea, arranca en línea y la elección vale mientras la pantalla siga abierta.
- **Sin cambios en el backend** ni más llamadas a Alpaca.

## Verificación

En `node:24-slim`:

- `tsc` y ESLint + Prettier, sin errores;
- **441 pruebas**: 3 nuevas de velas, más la geometría de una vela bajista y de una sin variación;
- 91,8 % de líneas;
- `ng build`.
