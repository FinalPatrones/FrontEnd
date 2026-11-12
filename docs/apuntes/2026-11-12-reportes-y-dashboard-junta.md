# Reporte del inversionista y dashboard de la junta (AUD-210) — 12 nov 2026

## Qué se hizo

- **`/app/reportes` (UI-INV-21, antes en construcción).**
  - El inversionista elige el periodo (por defecto, los últimos 90 días) y ve: P&G realizada, compras, ventas, comisiones, depósitos y retiros, número de transacciones, el resumen de activos y las últimas 10 transacciones.
  - Muestra **"Datos actualizados hasta"** con `datosHasta` de ms10 (HU-54 CA2).
  - El botón "Descargar CSV" pide el mismo endpoint con `formato=csv` como Blob y lo guarda con el nombre de `Content-Disposition`.
- **`/junta/dashboard` (UI-JUN-01, antes en construcción).**
  - Tarjetas del último trimestre: registrados y nuevos, activos y volumen con variación ▲/▼, transacciones, ingresos (comisiones y suscripciones) y usuarios premium frente a básicos.
  - Seis gráficos de barras horizontales: volumen, activos e ingresos por trimestre; volumen por mercado y por sector, y usuarios interesados por sector (último trimestre).
  - Si hay datos sembrados, aparece la insignia "Incluye datos de demostración".
- **`core/reportes.ts`:** tipos del contrato de ms10 y `ReportesApi`.

## Decisiones

- **Gráficos en CSS** (barras proporcionales al valor mayor, con un mínimo visible del 2 %) en lugar de una librería: el proyecto no tiene ninguna, el bundle no crece y cada barra muestra su cifra al lado. Se leen sin experiencia técnica.
- **Permisos en dos capas:**
  - la división `junta` ya tiene `requiereRol('junta')`;
  - si ms10 responde 403, la pantalla muestra "Solo la junta directiva…".
- **Decimales:** llegan como string (contratos §1.3) y se convierten con `numero()` solo para mostrarlos.

## Verificación

- `npm run typecheck` y `npm run lint` (ESLint y Prettier): sin errores.
- `npx ng test --watch=false --coverage` en `node:24-slim`: **354 pruebas** (8 nuevas) y sentencias al **90 %**. `paginas/inversionista/reportes.ts` queda al 90,8 % y `paginas/junta/dashboard.ts` al 98,8 %.
- `npx ng build`: correcto.
- `make calidad DOCKER=1` no corre las pruebas (ver backlog), así que se corrieron con `npx`.
