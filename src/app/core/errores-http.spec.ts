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

  it('un 401 con sesión la cierra y lleva a UI-SIS-03', () => {
    TestBed.inject(Sesion).iniciarConToken(tokenDePrueba());
    http.get('/api/ordenes').subscribe({ error: () => undefined });
    backend.expectOne('/api/ordenes').flush(null, { status: 401, statusText: 'Unauthorized' });

    expect(TestBed.inject(Sesion).activa()).toBe(false);
    expect(router.navigate).toHaveBeenCalledWith(['/sesion-expirada'], {
      queryParams: { destino: '/' },
    });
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
