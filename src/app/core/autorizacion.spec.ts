import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { tokenDePrueba } from '../pruebas/tokens';
import { autorizacion } from './autorizacion';
import { Sesion } from './sesion';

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
    http.get('https://otro.com/api/x').subscribe();
    expect(backend.expectOne('/api/auth/login').request.headers.has('Authorization')).toBe(false);
    for (const ruta of ['/api/auth/registro/verificar', '/api/auth/registro/reenviar']) {
      expect(backend.expectOne(ruta).request.headers.has('Authorization')).toBe(false);
    }
    expect(backend.expectOne('https://otro.com/api/x').request.headers.has('Authorization')).toBe(
      false,
    );
  });

  it('sin sesión no agrega nada', () => {
    http.get('/api/ordenes').subscribe();
    expect(backend.expectOne('/api/ordenes').request.headers.has('Authorization')).toBe(false);
  });
});
