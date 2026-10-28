// Prueba de punta a punta en navegador (Playwright, Chromium headless) contra el
// gateway: registro → login → código MFA (incorrecto y correcto) → inicio del
// inversionista → recarga sin sesión. Lee el código del buzón de ms08 simulado.
// `make e2e` (requiere inf01 en BASE_URL y ms08 simulado en MS08_URL).
import { chromium } from 'playwright';
const BASE = process.env.BASE_URL ?? 'http://localhost:8099';
const MS08 = process.env.MS08_URL ?? 'http://localhost:8108';
const SALIDA = process.env.SALIDA ?? '/salida';
const tel = '+573004445566';
const correo = `e2e+${Date.now()}@ejemplo.com`;
const navegador = await chromium.launch();
const pagina = await navegador.newPage({ viewport: { width: 1280, height: 860 } });
const paso = async (nombre) => { await pagina.screenshot({ path: `${SALIDA}/${nombre}.png`, fullPage: true }); console.log('OK', nombre, pagina.url()); };

await pagina.goto(`${BASE}/registro`);
await pagina.fill('[name=nombre]', 'Laura'); await pagina.fill('[name=apellido]', 'Culma');
await pagina.fill('[name=correo]', correo); await pagina.fill('[name=telefono]', tel);
await pagina.fill('[name=contrasena]', 'Secreta12345'); await pagina.fill('[name=confirmacion]', 'Secreta12345');
await pagina.check('[name=terminos]');
await paso('1-registro');
await pagina.click('button[type=submit]');
await pagina.waitForURL(/\/login\?registrado=1/);
await paso('2-login-tras-registro');

await pagina.fill('[name=correo]', correo); await pagina.fill('[name=contrasena]', 'Secreta12345');
await pagina.click('form button[type=submit]');
await pagina.waitForURL(/\/login\/mfa/);
await pagina.waitForSelector('text=Te enviamos un código');
await paso('3-mfa');

// Código intermedio incorrecto, luego el real del buzón de ms08 simulado.
const r = await fetch(`${MS08}/interno/envios/simulados?destino=${encodeURIComponent(tel)}`);
const codigo = /\b(\d{6})\b/.exec((await r.json())[0].texto)[1];
const malo = String((Number(codigo) + 1) % 1e6).padStart(6, '0');
await pagina.fill('[name=codigo]', malo); await pagina.click('form button[type=submit]');
await pagina.waitForSelector('text=Código incorrecto');
await paso('4-mfa-codigo-incorrecto');
await pagina.fill('[name=codigo]', codigo); await pagina.click('form button[type=submit]');
await pagina.waitForURL(/\/app\/inicio/);
await pagina.waitForSelector('text=Hola, Laura');
await paso('5-inicio-inversionista');

// Recargar cierra la sesión (token solo en memoria).
await pagina.goto(`${BASE}/app/portafolio`);
await pagina.waitForURL(/\/login\?destino=/);
await paso('6-recarga-pide-login');
const guardado = await pagina.evaluate(() => JSON.stringify({ ...sessionStorage, ...localStorage }));
if (guardado !== '{}') throw new Error(`Quedó algo en el almacenamiento del navegador: ${guardado}`);
console.log('OK sin token en el almacenamiento del navegador');
await navegador.close();
