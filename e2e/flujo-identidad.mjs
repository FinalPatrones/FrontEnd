// Prueba de punta a punta en navegador (Playwright, Chromium headless) de todo lo de
// ms01 que no cubre flujo-autenticacion.mjs, contra el gateway (inf01) con ms01 y ms08
// simulado reales:
//   administrador: define su contraseña con la recuperación (UI-PUB-07) → login + MFA →
//   la sesión sobrevive a una recarga (cookie ud_refresh) → crea un oficial (UI-ADM-02) →
//   restringe a un inversionista → "Mi cuenta" → cerrar sesión (la recarga ya no entra).
//   inversionista: login → UI-PUB-04 → perfil (nivel e intereses) → preferencias
//   (notificaciones, operaciones, visualización) → al recargar trae el estado restringido
//   del token nuevo → cambia la contraseña (cierra sesión) → entra con la nueva.
// Lee los códigos del buzón de ms08 simulado. `make e2e`.
import { chromium } from 'playwright';

const BASE = process.env.BASE_URL ?? 'http://localhost:8099';
const MS08 = process.env.MS08_URL ?? 'http://localhost:8108';
const SALIDA = process.env.SALIDA ?? '/salida';
const ADMIN = process.env.ADMIN_CORREO ?? 'admin@ejemplo.com';
const sufijo = Date.now();
const inversionista = { correo: `e2e.inv+${sufijo}@ejemplo.com`, telefono: '+573004445577' };
const oficial = `e2e.ofc+${sufijo}@ejemplo.com`;

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const verificar = (condicion, mensaje) => {
  if (!condicion) throw new Error(mensaje);
  console.log('OK', mensaje);
};

/** Último código enviado a `destino` después de `desde` (ms). */
async function codigoDe(destino, desde) {
  for (let i = 0; i < 20; i++) {
    const r = await fetch(
      `${MS08}/interno/envios/simulados?destino=${encodeURIComponent(destino)}`,
    );
    const envios = (await r.json())
      .filter((e) => Date.parse(e.enviadoEn) >= desde - 1000)
      .sort((a, b) => Date.parse(b.enviadoEn) - Date.parse(a.enviadoEn));
    if (envios.length > 0) return /\b(\d{6})\b/.exec(envios[0].texto)[1];
    await esperar(300);
  }
  throw new Error(`No llegó ningún código a ${destino}`);
}

async function api(ruta, cuerpo) {
  const r = await fetch(`${BASE}${ruta}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo),
  });
  if (!r.ok) throw new Error(`${ruta} → ${r.status} ${await r.text()}`);
}

/** Inversionista creado por la API (el registro por pantalla lo prueba flujo-autenticacion). */
async function crearInversionista() {
  const desde = Date.now();
  await api('/api/auth/registro', {
    nombre: 'Laura',
    apellido: 'Culma',
    correo: inversionista.correo,
    telefono: inversionista.telefono,
    contrasena: 'Secreta12345',
    identificacion: {
      tipoDocumento: 'CC',
      numeroDocumento: String(1e9 + Math.floor(Math.random() * 9e9)),
      fechaNacimiento: '1999-03-15',
      paisCiudadania: 'COL',
      paisNacimiento: 'COL',
      paisResidenciaFiscal: 'COL',
    },
    direccion: {
      linea: 'Carrera 7 # 40-62',
      ciudad: 'Bogotá',
      departamento: 'Cundinamarca',
      codigoPostal: '110311',
      pais: 'COL',
    },
    origenFondos: ['AHORROS'],
    declaraciones: {
      personaControl: false,
      afiliadoBolsaFinra: false,
      politicamenteExpuesto: false,
      familiarExpuesto: false,
    },
    perfil: {
      nivelExperiencia: 'PRINCIPIANTE',
      interesesMercado: ['NASDAQ'],
      interesesSector: ['TECNOLOGIA'],
    },
    aceptaAcuerdoCliente: true,
    autorizaTratamientoDatos: true,
  });
  await api('/api/auth/registro/verificar', {
    correo: inversionista.correo,
    codigo: await codigoDe(inversionista.correo, desde),
  });
}

const navegador = await chromium.launch();

async function nuevaPagina() {
  const contexto = await navegador.newContext({ viewport: { width: 1280, height: 860 } });
  const pagina = await contexto.newPage();
  pagina.on('pageerror', (e) => console.error('pageerror', e.message));
  return { contexto, pagina };
}

function capturas(pagina, prefijo) {
  return async (nombre) => {
    await pagina.screenshot({ path: `${SALIDA}/${prefijo}-${nombre}.png`, fullPage: true });
    console.log('OK', `${prefijo}-${nombre}`, pagina.url());
  };
}

/** RNF-08: en 390 px de ancho no hay scroll horizontal. */
async function enCelular(pagina, ruta, nombre, paso) {
  await pagina.setViewportSize({ width: 390, height: 844 });
  await pagina.goto(`${BASE}${ruta}`);
  await pagina.waitForLoadState('networkidle');
  const ancho = await pagina.evaluate(() => document.documentElement.scrollWidth);
  await paso(`${nombre}-390px`);
  await pagina.setViewportSize({ width: 1280, height: 860 });
  verificar(ancho <= 390, `${ruta} cabe en 390 px (scrollWidth ${ancho})`);
}

async function entrar(pagina, correo, contrasena, destino = '') {
  await pagina.goto(`${BASE}/login${destino ? `?destino=${encodeURIComponent(destino)}` : ''}`);
  await pagina.fill('[name=correo]', correo);
  await pagina.fill('[name=contrasena]', contrasena);
  const desde = Date.now();
  await pagina.click('form button[type=submit]');
  await pagina.waitForURL(/\/login\/mfa/);
  await pagina.fill('[name=codigo]', await codigoDe(correo, desde));
  await pagina.click('form button[type=submit]');
}

// ---------------------------------------------------------------- administrador
const { contexto: ctxAdmin, pagina: admin } = await nuevaPagina();
const pasoAdmin = capturas(admin, 'adm');

// UI-PUB-07: el primer administrador no tiene contraseña; la define con un código.
await admin.goto(`${BASE}/login`);
await admin.click('text=¿Olvidaste tu contraseña?');
await admin.waitForURL(/\/recuperar/);
await admin.fill('[name=correo]', ADMIN);
let desde = Date.now();
await admin.click('form button[type=submit]');
await admin.waitForSelector('text=Si el correo pertenece a una cuenta');
await pasoAdmin('1-recuperar-codigo');
await admin.fill('[name=codigo]', await codigoDe(ADMIN, desde));
await admin.fill('[name=contrasenaNueva]', 'AdminE2E12345');
await admin.fill('[name=confirmacion]', 'AdminE2E12345');
await admin.click('form button[type=submit]');
await admin.waitForSelector('text=Tu contraseña quedó restablecida');
await pasoAdmin('2-login-tras-restablecer');

await entrar(admin, ADMIN, 'AdminE2E12345');
await admin.waitForURL(/\/admin\/inicio/);

// La sesión sobrevive a la recarga gracias a la cookie HttpOnly.
await admin.goto(`${BASE}/admin/usuarios`);
await admin.waitForSelector('text=admin@ejemplo.com');
verificar(
  admin.url().endsWith('/admin/usuarios'),
  'la recarga conserva la sesión del administrador',
);
const cookies = await ctxAdmin.cookies();
const refresh = cookies.find((c) => c.name === 'ud_refresh');
verificar(
  refresh && refresh.httpOnly && refresh.path === '/api/auth' && refresh.sameSite === 'Strict',
  'cookie ud_refresh HttpOnly, SameSite=Strict, Path=/api/auth',
);
const guardado = await admin.evaluate(() => JSON.stringify({ ...sessionStorage, ...localStorage }));
verificar(guardado === '{}', 'nada en sessionStorage ni localStorage');
const legible = await admin.evaluate(() => document.cookie);
verificar(!legible.includes('ud_refresh'), 'el JavaScript no lee la cookie del refresh');
await pasoAdmin('3-usuarios');

// Alta de un oficial de cumplimiento.
await admin.fill('[name=nombre]', 'Camila');
await admin.fill('[name=apellido]', 'Díaz');
await admin.fill('[name=correo]', oficial);
await admin.fill('[name=telefono]', '+573001112233');
await admin.uncheck('[name=rol-COMISIONISTA]');
await admin.check('[name=rol-OFICIAL_CUMPLIMIENTO]');
await admin.click('aud-nuevo-usuario form button[type=submit]');
await admin.waitForSelector(`text=${oficial}`);
await pasoAdmin('4-oficial-creado');

// El inversionista existe y el administrador lo restringe (UsuarioEstadoCambiado).
await crearInversionista();
const { contexto: ctxInv, pagina: inv } = await nuevaPagina();
const pasoInv = capturas(inv, 'inv');
await entrar(inv, inversionista.correo, 'Secreta12345', '/registro/estado');
await inv.waitForURL(/\/registro\/estado/);
await inv.waitForSelector('text=Creando tu cuenta en el bróker');
await pasoInv('1-estado-custodio');

// UI-INV-22: nivel e intereses.
await inv.goto(`${BASE}/app/perfil`);
await inv.waitForSelector('text=Laura Culma');
await inv.selectOption('[name=nivel]', 'INTERMEDIO');
await inv.click('text=Guardar >> nth=0');
await inv.waitForSelector('text=Guardamos tu nivel');
await inv.check('[name=sector-SALUD]');
await inv.click('text=Guardar intereses');
await inv.waitForSelector('text=Guardamos tus intereses');
await pasoInv('2-perfil');

// UI-INV-23: las tres pestañas.
await inv.goto(`${BASE}/app/perfil/preferencias`);
await inv.check('[name=ORDEN_EJECUTADA-WHATSAPP]');
await inv.uncheck('[name=MERCADO_CIERRE-EMAIL]');
await inv.click('text=Guardar notificaciones');
await inv.waitForSelector('text=Guardamos tus notificaciones');
await pasoInv('3-notificaciones');
await inv.click('text=Operaciones');
await inv.selectOption('[name=tipoOrdenDefecto]', 'LIMITE');
await inv.check('[name=conLimite]');
await inv.fill('[name=limiteDiarioUsd]', '5000');
await inv.check('[name=dobleAutorizacion]');
await inv.fill('[name=umbralDobleAutUsd]', '1000.50');
await inv.click('form button[type=submit]');
await inv.waitForSelector('text=Guardamos tus preferencias de operación');
await inv.click('text=Visualización del portafolio');
await inv.check('label.casilla:has-text("Lista") input[name=tipoVista]');
await inv.check('[name=ocultarMenorPeso]');
await inv.fill('[name=umbralPesoPct]', '2.5');
await inv.click('form button[type=submit]');
await inv.waitForSelector('text=Guardamos cómo ver tu portafolio');
// Lo guardado vuelve de ms01 al recargar (y la sesión sigue).
await inv.goto(`${BASE}/app/perfil/preferencias?pestana=operaciones`);
await inv.waitForSelector('[name=limiteDiarioUsd]');
verificar(
  (await inv.inputValue('[name=limiteDiarioUsd]')) === '5000',
  'las preferencias de operación persisten',
);
await pasoInv('4-operaciones');
await enCelular(inv, '/app/perfil', '4b-perfil', pasoInv);
await enCelular(inv, '/app/perfil/preferencias', '4c-notificaciones', pasoInv);

// El administrador restringe al inversionista.
await enCelular(admin, '/admin/usuarios', '4b-usuarios', pasoAdmin);
await admin.fill('[name=texto]', inversionista.correo);
await admin.waitForSelector(`text=${inversionista.correo}`);
await admin.click('text=Desactivar');
await admin.selectOption('[name=estadoNuevo]', 'OPERACIONES_RESTRINGIDAS');
await admin.fill('[name=motivo]', 'Prueba e2e de restricción');
await admin.click('aside form button[type=submit]');
await admin.waitForSelector('text=quedó operaciones restringidas');
await pasoAdmin('5-restringido');

// Al recargar, el refresco trae el estado nuevo en el token.
await inv.goto(`${BASE}/app/perfil`);
await inv.waitForSelector('text=Tu cuenta tiene operaciones restringidas');
await pasoInv('5-restringida');

// UI-INV-25: cambiar la contraseña cierra la sesión.
await inv.goto(`${BASE}/app/perfil/seguridad`);
await inv.fill('[name=contrasenaActual]', 'Secreta12345');
await inv.fill('[name=contrasenaNueva]', 'Nueva123456789');
await inv.fill('[name=confirmacion]', 'Nueva123456789');
await inv.click('form button[type=submit]');
await inv.waitForSelector('text=Cambiaste tu contraseña');
await inv.goto(`${BASE}/app/inicio`);
await inv.waitForURL(/\/login\?destino=/);
verificar(true, 'tras cambiar la contraseña la recarga ya no entra');
await entrar(inv, inversionista.correo, 'Nueva123456789');
await inv.waitForURL(/\/app\/inicio/);
await pasoInv('6-entra-con-la-nueva');

// "Mi cuenta" del administrador y cerrar sesión.
await admin.goto(`${BASE}/admin/perfil`);
await admin.waitForSelector('text=Administrador');
await pasoAdmin('6-mi-cuenta');
await admin.click('text=Cerrar sesión >> nth=-1');
await admin.waitForSelector('text=Cerraste sesión');
await admin.goto(`${BASE}/admin/usuarios`);
await admin.waitForURL(/\/login\?destino=/);
verificar(true, 'tras cerrar sesión la recarga ya no entra');

await ctxAdmin.close();
await ctxInv.close();
await navegador.close();
