import { HttpErrorResponse, HttpHeaders, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { registroDePrueba } from '../pruebas/registro';
import { tokenDePrueba } from '../pruebas/tokens';
import {
  Autenticacion,
  contrasenaValida,
  duracionEspera,
  errorDeAutenticacion,
} from './autenticacion';
import { Sesion } from './sesion';

describe('Autenticacion', () => {
  let servicio: Autenticacion;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    servicio = TestBed.inject(Autenticacion);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('registra con el contrato de ms01 y deja la verificación pendiente', () => {
    const datos = registroDePrueba();
    let resultado: unknown;
    servicio.registrar(datos).subscribe((v) => (resultado = v));
    const peticion = backend.expectOne('/api/auth/registro');
    expect(peticion.request.method).toBe('POST');
    expect(peticion.request.body).toEqual(datos);
    peticion.flush(
      {
        id: 'x',
        estado: 'PENDIENTE_VERIFICACION',
        verificacion: { canal: 'whatsapp', destino: '+57******4567', expiraEn: 300, enviado: true },
      },
      { status: 201, statusText: 'Created' },
    );

    const pendiente = servicio.verificacion();
    expect(resultado).toEqual(pendiente);
    expect(pendiente).toMatchObject({
      correo: 'ana@x.co',
      canal: 'whatsapp',
      destino: '+57******4567',
      enviado: true,
    });
    expect(pendiente!.venceEn).toBeGreaterThan(Date.now());
    // Solo lo necesario para verificar: ni contraseña ni datos del bróker.
    expect(JSON.stringify(pendiente)).not.toContain('Secreta12345');
    expect(JSON.stringify(pendiente)).not.toContain('1012345678');
  });

  it('si ms08 no pudo enviar el código lo informa', () => {
    servicio.registrar(registroDePrueba()).subscribe();
    backend.expectOne('/api/auth/registro').flush({
      verificacion: { canal: 'whatsapp', destino: '+57******4567', expiraEn: 300, enviado: false },
    });
    expect(servicio.verificacion()!.enviado).toBe(false);
  });

  it('verifica el registro con el correo pendiente y limpia la verificación', () => {
    servicio.prepararVerificacion(' Ana@X.co ');
    let listo = false;
    servicio.verificarRegistro('123456').subscribe(() => (listo = true));
    const peticion = backend.expectOne('/api/auth/registro/verificar');
    expect(peticion.request.body).toEqual({ correo: 'ana@x.co', codigo: '123456' });
    peticion.flush({ estado: 'ACTIVO' });
    expect(listo).toBe(true);
    expect(servicio.verificacion()).toBeNull();
  });

  it('reenvía el código y reinicia el reloj', () => {
    servicio.prepararVerificacion('ana@x.co');
    servicio.reenviarCodigoRegistro().subscribe();
    const peticion = backend.expectOne('/api/auth/registro/reenviar');
    expect(peticion.request.body).toEqual({ correo: 'ana@x.co' });
    peticion.flush(null, { status: 202, statusText: 'Accepted' });
    expect(servicio.verificacion()).toMatchObject({ enviado: true });
    expect(servicio.verificacion()!.venceEn).toBeGreaterThan(Date.now());
  });

  it('sin verificación en curso no llama al backend', () => {
    expect(() => servicio.verificarRegistro('123456')).toThrow();
    expect(() => servicio.reenviarCodigoRegistro()).toThrow();
  });

  it('el paso 1 guarda el desafío sin la contraseña', () => {
    servicio.iniciarSesion(' Ana@X.co ', 'Secreta12345').subscribe();
    const peticion = backend.expectOne('/api/auth/login');
    expect(peticion.request.body).toEqual({ correo: 'ana@x.co', contrasena: 'Secreta12345' });
    peticion.flush(
      { canal: 'whatsapp', destino: '+57******4567', expiraEn: 300 },
      { status: 202, statusText: 'Accepted' },
    );

    const desafio = servicio.desafio();
    expect(desafio).toMatchObject({
      correo: 'ana@x.co',
      canal: 'whatsapp',
      destino: '+57******4567',
    });
    expect(JSON.stringify(desafio)).not.toContain('Secreta12345');
    expect(desafio!.venceEn).toBeGreaterThan(Date.now());
  });

  it('el paso 2 envía correo y código, inicia la sesión y descarta el desafío', () => {
    servicio.iniciarSesion('ana@x.co', 'Secreta12345').subscribe();
    backend
      .expectOne('/api/auth/login')
      .flush({ canal: 'sms', destino: '+57******4567', expiraEn: 300 });

    let rol: string | undefined;
    servicio.verificarCodigo('123456').subscribe((u) => (rol = u.rol));
    const peticion = backend.expectOne('/api/auth/mfa/verificar');
    expect(peticion.request.body).toEqual({ correo: 'ana@x.co', codigo: '123456' });
    peticion.flush({ accessToken: tokenDePrueba(), tokenType: 'Bearer', expiraEn: 900 });

    expect(rol).toBe('inversionista');
    expect(TestBed.inject(Sesion).activa()).toBe(true);
    expect(servicio.desafio()).toBeNull();
  });

  it('un usuario sin 2FA recibe la sesión en el paso 1', () => {
    let resultado: string | undefined;
    servicio.iniciarSesion('prueba@x.co', 'Secreta12345').subscribe((r) => (resultado = r.tipo));
    const peticion = backend.expectOne('/api/auth/login');
    expect(peticion.request.withCredentials).toBe(true);
    peticion.flush({ accessToken: tokenDePrueba(), tokenType: 'Bearer', expiraEn: 900 });

    expect(resultado).toBe('sesion');
    expect(TestBed.inject(Sesion).activa()).toBe(true);
    expect(servicio.desafio()).toBeNull();
  });

  it('no verifica sin un paso 1', () => {
    expect(() => servicio.verificarCodigo('123456')).toThrow();
  });

  it('cerrar sesión llama al logout con la cookie y limpia la sesión', () => {
    TestBed.inject(Sesion).iniciarConToken(tokenDePrueba());
    let listo = false;
    servicio.cerrarSesion().subscribe(() => (listo = true));
    const peticion = backend.expectOne('/api/auth/logout');
    expect(peticion.request.method).toBe('POST');
    expect(peticion.request.withCredentials).toBe(true);
    peticion.flush(null, { status: 204, statusText: 'No Content' });
    expect(listo).toBe(true);
    expect(TestBed.inject(Sesion).activa()).toBe(false);
  });

  it('cierra la sesión local aunque ms01 no responda', () => {
    TestBed.inject(Sesion).iniciarConToken(tokenDePrueba());
    let listo = false;
    servicio.cerrarSesion().subscribe(() => (listo = true));
    backend.expectOne('/api/auth/logout').flush(null, { status: 502, statusText: 'Bad Gateway' });
    expect(listo).toBe(true);
    expect(TestBed.inject(Sesion).activa()).toBe(false);
  });

  it('sin token (demostración) no llama al backend', () => {
    TestBed.inject(Sesion).iniciar({ nombre: 'Demo', rol: 'junta', premium: false });
    servicio.cerrarSesion().subscribe();
    backend.expectNone('/api/auth/logout');
    expect(TestBed.inject(Sesion).activa()).toBe(false);
  });

  it('avisa a las demás pestañas al cerrar y escucha sus cierres', () => {
    const otra = TestBed.inject(Sesion);
    otra.iniciarConToken(tokenDePrueba());
    const accion = vi.fn();
    servicio.alCerrarEnOtraPestana(accion);
    // Simula el mensaje de otra pestaña en el mismo canal.
    const canal = (servicio as unknown as { canal: BroadcastChannel | null }).canal;
    if (canal) {
      canal.onmessage?.(new MessageEvent('message', { data: 'cerrada' }));
      expect(otra.activa()).toBe(false);
      expect(accion).toHaveBeenCalledOnce();
    }
    servicio.avisarCierre();
    expect(otra.activa()).toBe(false);
  });

  it('reenvía el código MFA del login en curso y reinicia el reloj', () => {
    servicio.iniciarSesion('ana@x.co', 'x').subscribe();
    backend
      .expectOne('/api/auth/login')
      .flush({ canal: 'correo', destino: 'an***@x.co', expiraEn: 300 });
    const antes = servicio.desafio()!.venceEn;
    vi.spyOn(Date, 'now').mockReturnValue(antes);
    servicio.reenviarCodigoMfa().subscribe();
    const peticion = backend.expectOne('/api/auth/mfa/reenviar');
    expect(peticion.request.body).toEqual({ correo: 'ana@x.co' });
    peticion.flush(null, { status: 202, statusText: 'Accepted' });
    expect(servicio.desafio()!.venceEn).toBe(antes + 300_000);
    vi.restoreAllMocks();
  });

  it('no reenvía el MFA sin un login en curso', () => {
    expect(() => servicio.reenviarCodigoMfa()).toThrow();
  });

  it('pide y usa el código de recuperación de contraseña', () => {
    servicio.recuperarContrasena(' Ana@X.co ').subscribe();
    const pedir = backend.expectOne('/api/auth/contrasena/recuperar');
    expect(pedir.request.body).toEqual({ correo: 'ana@x.co' });
    pedir.flush(null, { status: 202, statusText: 'Accepted' });

    let listo = false;
    servicio
      .restablecerContrasena('ana@x.co', '123456', 'Nueva123456')
      .subscribe(() => (listo = true));
    const restablecer = backend.expectOne('/api/auth/contrasena/restablecer');
    expect(restablecer.request.body).toEqual({
      correo: 'ana@x.co',
      codigo: '123456',
      contrasenaNueva: 'Nueva123456',
    });
    restablecer.flush(null, { status: 204, statusText: 'No Content' });
    expect(listo).toBe(true);
  });
});

describe('reglas de contraseña y espera', () => {
  it('acepta solo lo que acepta ms01', () => {
    expect(contrasenaValida('Secreta1234')).toBe(true);
    expect(contrasenaValida('corta1')).toBe(false);
    expect(contrasenaValida('solamenteletras')).toBe(false);
    expect(contrasenaValida('1234567890')).toBe(false);
  });

  it('muestra la espera en segundos o minutos', () => {
    expect(duracionEspera(45)).toBe('45 s');
    expect(duracionEspera(61)).toBe('2 min');
    expect(duracionEspera(900)).toBe('15 min');
  });
});

describe('errorDeAutenticacion', () => {
  const error = (status: number, cuerpo: unknown = null) =>
    new HttpErrorResponse({ status, error: cuerpo });

  it('usa el detail de ms01 y sus errores por campo', () => {
    const r = errorDeAutenticacion(
      error(400, { detail: 'Datos inválidos', errores: { correo: 'mal' } }),
    );
    expect(r).toMatchObject({ estado: 400, mensaje: 'Datos inválidos', campos: { correo: 'mal' } });
  });

  it('lee los intentos restantes del MFA', () => {
    expect(
      errorDeAutenticacion(error(401, { detail: 'Código incorrecto', intentosRestantes: 2 }))
        .intentosRestantes,
    ).toBe(2);
  });

  it('da mensajes propios para red caída, límite de Nginx y ms08 caído', () => {
    expect(errorDeAutenticacion(error(0)).mensaje).toContain('conexión');
    expect(errorDeAutenticacion(error(429, '<html>')).mensaje).toContain('Demasiados intentos');
    expect(errorDeAutenticacion(error(503)).mensaje).toContain('código');
  });

  it('tolera errores que no son HTTP', () => {
    expect(errorDeAutenticacion(new Error('x')).estado).toBe(-1);
  });

  it('toma la espera de un 429 del cuerpo o de Retry-After', () => {
    expect(errorDeAutenticacion(error(429, { reintentarEn: 42 })).reintentarEn).toBe(42);
    const conCabecera = new HttpErrorResponse({
      status: 429,
      headers: new HttpHeaders({ 'Retry-After': '30' }),
    });
    expect(errorDeAutenticacion(conCabecera).reintentarEn).toBe(30);
    expect(errorDeAutenticacion(error(429)).reintentarEn).toBeUndefined();
  });
});
