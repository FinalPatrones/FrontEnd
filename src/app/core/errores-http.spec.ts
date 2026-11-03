import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { tokenDePrueba } from '../pruebas/tokens';
import { erroresHttp } from './errores-http';
import { Sesion } from './sesion';

describe('erroresHttp', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let router: Router;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([erroresHttp])),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
  });

  afterEach(() => backend.verify());

  it('un 401 con sesión refresca una vez y repite la petición con el token nuevo', async () => {
    TestBed.inject(Sesion).iniciarConToken(tokenDePrueba());
    const nuevo = tokenDePrueba({ roles: ['INVERSIONISTA'], premium: true });
    let respuesta: unknown;
    http.get('/api/ordenes').subscribe((r) => (respuesta = r));
    backend.expectOne('/api/ordenes').flush(null, { status: 401, statusText: 'Unauthorized' });

    await Promise.resolve();
    backend
      .expectOne('/api/auth/token/refrescar')
      .flush({ accessToken: nuevo, tokenType: 'Bearer', expiraEn: 900 });
    await Promise.resolve();
    const repetida = backend.expectOne('/api/ordenes');
    expect(repetida.request.headers.get('Authorization')).toBe(`Bearer ${nuevo}`);
    repetida.flush([{ id: 1 }]);

    expect(respuesta).toEqual([{ id: 1 }]);
    expect(TestBed.inject(Sesion).usuario()?.premium).toBe(true);
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('si el refresco falla, cierra la sesión y lleva a UI-SIS-03', async () => {
    TestBed.inject(Sesion).iniciarConToken(tokenDePrueba());
    let estado = 0;
    http.get('/api/ordenes').subscribe({ error: (e) => (estado = e.status) });
    backend.expectOne('/api/ordenes').flush(null, { status: 401, statusText: 'Unauthorized' });
    await Promise.resolve();
    backend
      .expectOne('/api/auth/token/refrescar')
      .flush(null, { status: 401, statusText: 'Unauthorized' });
    await Promise.resolve();

    expect(estado).toBe(401);
    expect(TestBed.inject(Sesion).activa()).toBe(false);
    expect(router.navigate).toHaveBeenCalledWith(['/sesion-expirada'], {
      queryParams: { destino: '/' },
    });
  });

  it('un 401 de /api/auth/ no se reintenta (es una respuesta del flujo)', () => {
    TestBed.inject(Sesion).iniciarConToken(tokenDePrueba());
    let estado = 0;
    http.post('/api/auth/logout', null).subscribe({ error: (e) => (estado = e.status) });
    backend.expectOne('/api/auth/logout').flush(null, { status: 401, statusText: 'Unauthorized' });
    backend.expectNone('/api/auth/token/refrescar');
    expect(estado).toBe(401);
    expect(TestBed.inject(Sesion).activa()).toBe(true);
  });

  it('el acceso de demostración (sin token) sale directo a UI-SIS-03', () => {
    TestBed.inject(Sesion).iniciar({ nombre: 'Demo', rol: 'junta', premium: false });
    http.get('/api/x').subscribe({ error: () => undefined });
    backend.expectOne('/api/x').flush(null, { status: 401, statusText: 'Unauthorized' });
    backend.expectNone('/api/auth/token/refrescar');
    expect(TestBed.inject(Sesion).activa()).toBe(false);
    expect(router.navigate).toHaveBeenCalled();
  });

  it('un 401 sin sesión (login fallido) no redirige', () => {
    let estado = 0;
    http.post('/api/auth/login', {}).subscribe({ error: (e) => (estado = e.status) });
    backend.expectOne('/api/auth/login').flush(null, { status: 401, statusText: 'Unauthorized' });

    expect(estado).toBe(401);
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('otros errores pasan a la pantalla sin cerrar la sesión', () => {
    TestBed.inject(Sesion).iniciarConToken(tokenDePrueba());
    http.get('/api/ordenes').subscribe({ error: () => undefined });
    backend.expectOne('/api/ordenes').flush(null, { status: 503, statusText: 'Unavailable' });

    expect(TestBed.inject(Sesion).activa()).toBe(true);
  });
});
