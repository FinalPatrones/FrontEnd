// Prueba de punta a punta en navegador (Playwright, Chromium headless) contra el
// gateway: registro en 4 pasos → verificación del teléfono → login → código MFA (incorrecto y correcto) → inicio del
// inversionista → la recarga conserva la sesión (cookie de refresco). Lee el código del buzón de ms08 simulado.
// `make e2e` (requiere inf01 en BASE_URL y ms08 simulado en MS08_URL).
import { chromium } from 'playwright';
const BASE = process.env.BASE_URL ?? 'http://localhost:8099';
const MS08 = process.env.MS08_URL ?? 'http://localhost:8108';
const SALIDA = process.env.SALIDA ?? '/salida';
const tel = '+573004445566';
const correo = `e2e+${Date.now()}@ejemplo.com`;
const navegador = await chromium.launch();
const pagina = await navegador.newPage({ viewport: { width: 1280, height: 860 } });
const paso = async (nombre) => {
  await pagina.screenshot({ path: `${SALIDA}/${nombre}.png`, fullPage: true });
  console.log('OK', nombre, pagina.url());
};

// El código va al correo (MS01_MFA_CANAL=correo, por defecto) o al teléfono (sms/whatsapp).
const codigoDe = async () => {
  for (const destino of [correo, tel]) {
    const r = await fetch(
      `${MS08}/interno/envios/simulados?destino=${encodeURIComponent(destino)}`,
    );
    const envios = (await r.json()).sort(
      (a, b) => Date.parse(b.enviadoEn) - Date.parse(a.enviadoEn),
    );
    if (envios.length > 0) return /\b(\d{6})\b/.exec(envios[0].texto)[1];
  }
  throw new Error('No llegó ningún código');
};
const continuar = () => pagina.click('form button[type=submit]');

// UI-PUB-02 · registro en 4 pasos con datos ficticios.
await pagina.goto(`${BASE}/registro`);
await pagina.fill('[name=nombre]', 'Laura');
await pagina.fill('[name=apellido]', 'Culma');
await pagina.fill('[name=correo]', correo);
await pagina.fill('[name=telefono]', tel);
await pagina.fill('[name=contrasena]', 'Secreta12345');
await pagina.fill('[name=confirmacion]', 'Secreta12345');
await paso('1a-registro-cuenta');
await continuar();
await pagina.selectOption('[name=tipoDocumento]', 'CC');
await pagina.fill('[name=numeroDocumento]', String(1e9 + Math.floor(Math.random() * 9e9)));
await pagina.fill('[name=fechaNacimiento]', '1999-03-15');
await pagina.fill('[name=linea]', 'Carrera 7 # 40-62');
await pagina.fill('[name=ciudad]', 'Bogotá');
await pagina.fill('[name=departamento]', 'Cundinamarca');
await pagina.fill('[name=codigoPostal]', '110311');
await paso('1b-registro-identidad');
await continuar();
await pagina.check('[name=origen-AHORROS]');
for (const d of [
  'personaControl',
  'afiliadoBolsaFinra',
  'politicamenteExpuesto',
  'familiarExpuesto',
]) {
  await pagina.locator(`[name=declaracion-${d}]`).nth(1).check();
}
await pagina.check('[name=sector-TECNOLOGIA]');
await pagina.check('[name=mercado-NASDAQ]');
await paso('1c-registro-perfil');
await continuar();
await pagina.check('[name=aceptaAcuerdoCliente]');
await pagina.check('[name=autorizaTratamientoDatos]');
await paso('1d-registro-acuerdo');
await continuar();

// UI-PUB-03 · verificar el teléfono (antes, el login responde 403 y vuelve aquí).
await pagina.waitForURL(/\/registro\/verificar/);
await pagina.waitForSelector('text=Te enviamos un código');
await paso('2a-verificar-telefono');
await pagina.fill('[name=codigo]', await codigoDe());
await continuar();
await pagina.waitForURL(/\/login\?registrado=1/); // con destino=/registro/estado
await pagina.waitForSelector('text=Tu cuenta quedó verificada');
await paso('2b-login-tras-verificar');

await pagina.fill('[name=correo]', correo);
await pagina.fill('[name=contrasena]', 'Secreta12345');
await pagina.click('form button[type=submit]');
await pagina.waitForURL(/\/login\/mfa/);
await pagina.waitForSelector('text=Te enviamos un código');
await paso('3-mfa');

// Código intermedio incorrecto, luego el real del buzón de ms08 simulado.
const codigo = await codigoDe();
const malo = String((Number(codigo) + 1) % 1e6).padStart(6, '0');
await pagina.fill('[name=codigo]', malo);
await pagina.click('form button[type=submit]');
await pagina.waitForSelector('text=Código incorrecto');
await paso('4-mfa-codigo-incorrecto');
await pagina.fill('[name=codigo]', codigo);
await pagina.click('form button[type=submit]');
// Tras verificar, el login vuelve a UI-PUB-04 (estado de la cuenta en el custodio).
await pagina.waitForURL(/\/registro\/estado/);
await pagina.waitForSelector('text=Cuenta en el custodio');
await pagina.click('text=Ir al inicio');
await pagina.waitForURL(/\/app\/inicio/);
await pagina.waitForSelector('text=Hola, Laura');
await paso('5-inicio-inversionista');

// Recargar conserva la sesión con la cookie HttpOnly ud_refresh (el access token sigue solo en memoria).
await pagina.goto(`${BASE}/app/portafolio`);
await pagina.waitForURL(/\/app\/portafolio/);
await paso('6-recarga-conserva-sesion');
const guardado = await pagina.evaluate(() =>
  JSON.stringify({ ...sessionStorage, ...localStorage }),
);
if (guardado !== '{}')
  throw new Error(`Quedó algo en el almacenamiento del navegador: ${guardado}`);
console.log('OK sin token en el almacenamiento del navegador');
await navegador.close();
