# Dashboard de la junta completo y exportaciones (escenario 9)

18-nov-2026 · rama `feat/frontend/junta/dashboard-completo`

## Qué faltaba frente al enunciado

Revisión del escenario 9 contra UI-JUN-01: solo había barras de usuarios activos (no la comparación con los registrados), ingresos sin separar por fuente, volumen por mercado y sector sin usuarios ni transacciones, intereses solo de sectores, tipos de usuario solo premium/básico, y UI-JUN-02 (exportaciones) en construcción.

## Qué se hizo

- **Registrados frente a activos** en los tres trimestres, con la misma escala.
- **Ingresos por trimestre y fuente**, apilados: usuarios sin comisionista, con comisionista y suscripciones; nota con lo pagado a comisionistas. Comisiones por mercado.
- **Tendencias por mercado y sector:** tablas con usuarios, transacciones, volumen y comisiones del último trimestre.
- **Tipos de usuario:** tarjeta "Con comisionista", barras por nivel de experiencia (PRINCIPIANTE, INTERMEDIO, AVANZADO, sin dato) y tabla de transacciones por mercado de cada grupo.
- **Intereses** de mercado y sector con cuántos usuarios nuevos del trimestre los eligieron.
- **Exportar CSV** desde el dashboard y **UI-JUN-02** (`/junta/reportes`): periodo (1–8 trimestres) y datos de demostración sí/no.
- Los campos nuevos son opcionales en el modelo: con un ms10 anterior el dashboard sigue mostrando lo de antes.
- De paso: tres textos del editor de avatar que seguían tuteando.

## Dependencias

- ms10 `feat/ms10/reportes/dashboard-junta-completo` (campos nuevos y `formato=csv`).
- ms01 `feat/ms01/perfil/nivel-en-preferencias` (nivel bursátil en E02). Sin él, los niveles salen como "sin dato".

## Verificación

typecheck, ESLint y Prettier sin errores; en Node 24, 73 archivos y 521 pruebas OK, cobertura 91,38 % de líneas (`dashboard.ts` 97,6 %, `exportaciones.ts` 100 %); `ng build` sin advertencias.
