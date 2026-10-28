# 26-oct-2026 · Datos mínimos que debe pedir el registro

Rama: `feat/frontend/autenticacion/registro-login-mfa` (la del registro, en curso). S3-12 · UI-PUB-02 · HU-06 CA1, HU-08 · RF-01, RF-02 · CU-08.
Análisis completo y decisiones propuestas: `ProyectoFinal/docs/apuntes/2026-10-26-datos-minimos-registro-broker.md`.

## Hallazgo

`paginas/publico/registro.ts` pide nombre, apellido, correo, teléfono, contraseña y confirmación, más la casilla "Acepto los términos y el tratamiento de mis datos". La casilla se valida solo en el navegador y **no se envía**.

Con esos datos ms05 no puede abrir la cuenta en Alpaca, que además exige identificación, dirección, declaraciones y la firma del acuerdo de cliente.

## Qué le toca al frontend (cuando ms01 amplíe `POST /auth/registro`)

UI-PUB-02 pasa a ser un asistente por pasos:

1. **Datos personales:** los que ya existen.
2. **Identificación y dirección:**
   - tipo y número de documento;
   - fecha de nacimiento (validar mayor de 18 años);
   - países de ciudadanía, nacimiento y residencia fiscal (por defecto Colombia);
   - dirección, ciudad, departamento y código postal.
3. **Perfil financiero:**
   - origen de los fondos (selección múltiple);
   - las cuatro declaraciones sí/no, cada una con su explicación en lenguaje claro: persona de control de una empresa cotizada, afiliado a una bolsa o a FINRA, persona políticamente expuesta, familiar expuesto.
4. **Intereses y perfil:** sectores (los necesita el dashboard), perfil bursátil y riesgo.
5. **Términos:**
   - enlace al acuerdo de cliente de Alpaca y a la política de datos;
   - la aceptación **se envía** a ms01 (por ejemplo `aceptaAcuerdoCliente: true` y la versión del acuerdo);
   - la fecha y la IP las pone el servidor, no el navegador.

Otras reglas:
- Mostrar los errores por campo del `400` (RFC 9457) en el paso que corresponde.
- No guardar el documento ni la fecha de nacimiento en `localStorage` ni en `sessionStorage` entre pasos: solo en memoria.
- **Datos rechazados por el bróker** (UI-PUB-04, HU-08 CA3): enlace para corregir la identificación o la dirección.

## Pendiente

- [x] 27-oct · Contrato nuevo de ms01 cableado (rama `feat/frontend/autenticacion/registro-datos-broker-verificacion`, ver `2026-10-27-registro-datos-broker-verificacion.md`).
- [ ] Textos de las declaraciones y del acuerdo, revisados por requerimientos (Laura y Alejandro).
