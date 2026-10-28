import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { tokenDePrueba } from '../pruebas/tokens';
import { Autenticacion, errorDeAutenticacion } from './autenticacion';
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

  it('registra con el contrato de ms01', () => {
    const datos = {
      nombre: 'Ana',
      apellido: 'Pérez',
      correo: 'ana@x.co',
      telefono: '+573001234567',
      contrasena: 'Secreta12345',
    };
    servicio.registrar(datos).subscribe();
    const peticion = backend.expectOne('/api/auth/registro');
    expect(peticion.request.method).toBe('POST');
    expect(peticion.request.body).toEqual(datos);
    peticion.flush({ id: 'x' }, { status: 201, statusText: 'Created' });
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

  it('no verifica sin un paso 1', () => {
    expect(() => servicio.verificarCodigo('123456')).toThrow();
  });

  it('cerrar sesión limpia la sesión', () => {
    TestBed.inject(Sesion).iniciarConToken(tokenDePrueba());
    servicio.cerrarSesion();
    expect(TestBed.inject(Sesion).activa()).toBe(false);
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
});
