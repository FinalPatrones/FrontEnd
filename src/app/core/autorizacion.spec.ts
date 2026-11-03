import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { tokenDePrueba } from '../pruebas/tokens';
import { autorizacion } from './autorizacion';
import { Sesion } from './sesion';

const RUTAS_SIN_TOKEN = [
  '/api/auth/mfa/reenviar',
  '/api/auth/token/refrescar',
  '/api/auth/contrasena/recuperar',
  '/api/auth/contrasena/restablecer',
];

describe('autorizacion', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  const token = tokenDePrueba();

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([autorizacion])), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('agrega el token a las rutas protegidas de /api', () => {
    TestBed.inject(Sesion).iniciarConToken(token);
    http.get('/api/ordenes?estado=ABIERTA').subscribe();
    expect(
      backend.expectOne('/api/ordenes?estado=ABIERTA').request.headers.get('Authorization'),
    ).toBe(`Bearer ${token}`);
  });

  it('no lo agrega a las rutas previas al token ni fuera de /api', () => {
    TestBed.inject(Sesion).iniciarConToken(token);
    http.post('/api/auth/login', {}).subscribe();
    http.post('/api/auth/registro/verificar', {}).subscribe();
    http.post('/api/auth/registro/reenviar', {}).subscribe();
    for (const ruta of RUTAS_SIN_TOKEN) {
      http.post(ruta, {}).subscribe();
    }
    http.get('https://otro.com/api/x').subscribe();
    expect(backend.expectOne('/api/auth/login').request.headers.has('Authorization')).toBe(false);
    for (const ruta of [
      '/api/auth/registro/verificar',
      '/api/auth/registro/reenviar',
      ...RUTAS_SIN_TOKEN,
    ]) {
      expect(backend.expectOne(ruta).request.headers.has('Authorization')).toBe(false);
    }
    expect(backend.expectOne('https://otro.com/api/x').request.headers.has('Authorization')).toBe(
      false,
    );
  });

  it('el logout sí lleva el token (ms01 revoca su jti)', () => {
    TestBed.inject(Sesion).iniciarConToken(token);
    http.post('/api/auth/logout', null).subscribe();
    expect(backend.expectOne('/api/auth/logout').request.headers.get('Authorization')).toBe(
      `Bearer ${token}`,
    );
  });

  it('sin sesión no agrega nada', () => {
    http.get('/api/ordenes').subscribe();
    expect(backend.expectOne('/api/ordenes').request.headers.has('Authorization')).toBe(false);
  });
});
