import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { CumplimientoApi, Restriccion, errorDeCumplimiento } from './cumplimiento';

describe('CumplimientoApi (ms09, S5-16)', () => {
  let api: CumplimientoApi;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(CumplimientoApi);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('restringe y levanta con las rutas del contrato', () => {
    api.restringir('u 1', 'Volumen atípico', 6).subscribe();
    const restringir = backend.expectOne({
      method: 'POST',
      url: '/api/cumplimiento/usuarios/u%201/restringir',
    });
    expect(restringir.request.body).toEqual({ motivo: 'Volumen atípico', horas: 6 });
    restringir.flush({});

    api.levantar('u1', 'Investigación cerrada').subscribe();
    const levantar = backend.expectOne({
      method: 'POST',
      url: '/api/cumplimiento/usuarios/u1/levantar-restriccion',
    });
    expect(levantar.request.body).toEqual({ motivo: 'Investigación cerrada' });
    levantar.flush({});

    api.levantar('u1', '').subscribe();
    const sinMotivo = backend.expectOne('/api/cumplimiento/usuarios/u1/levantar-restriccion');
    expect(sinMotivo.request.body).toEqual({});
    sinMotivo.flush({});
  });

  it('la consulta devuelve null si ms09 no tiene restricción (404) y propaga otros errores', () => {
    const vistas: (Restriccion | null)[] = [];
    const errores: unknown[] = [];
    api.restriccion('u1').subscribe((r) => vistas.push(r));
    backend
      .expectOne({ method: 'GET', url: '/api/cumplimiento/usuarios/u1/restriccion' })
      .flush({ error: 'SIN_RESTRICCION' }, { status: 404, statusText: 'Not Found' });
    expect(vistas).toEqual([null]);

    api.restriccion('u1').subscribe({ error: (e) => errores.push(e) });
    backend
      .expectOne('/api/cumplimiento/usuarios/u1/restriccion')
      .flush({}, { status: 503, statusText: 'Unavailable' });
    expect(errores).toHaveLength(1);
  });

  it('traduce los errores propios de ms09', () => {
    const http = (status: number, error: unknown = {}) => new HttpErrorResponse({ status, error });
    expect(errorDeCumplimiento(http(409, { error: 'YA_RESTRINGIDO' }))).toBe(
      'usuarios.errYaRestringido',
    );
    expect(errorDeCumplimiento(http(403))).toBe('usuarios.errSinPermisoRestriccion');
    expect(errorDeCumplimiento(http(503))).toBe('usuarios.errCumplimiento');
    expect(errorDeCumplimiento(http(0))).toBe('usuarios.errCumplimiento');
    expect(errorDeCumplimiento(http(400, { error: 'DATOS_INVALIDOS' }))).toBeNull();
    expect(errorDeCumplimiento(new Error('x'))).toBeNull();
  });
});
