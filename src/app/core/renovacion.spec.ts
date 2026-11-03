import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { tokenDePrueba } from '../pruebas/tokens';
import { Renovacion, URL_REFRESCO } from './renovacion';
import { Sesion } from './sesion';

describe('Renovacion', () => {
  let renovacion: Renovacion;
  let backend: HttpTestingController;
  let sesion: Sesion;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    renovacion = TestBed.inject(Renovacion);
    backend = TestBed.inject(HttpTestingController);
    sesion = TestBed.inject(Sesion);
  });

  afterEach(() => backend.verify());

  const responder = async (token = tokenDePrueba()) => {
    await Promise.resolve();
    const peticion = backend.expectOne(URL_REFRESCO);
    peticion.flush({ accessToken: token, tokenType: 'Bearer', expiraEn: 900 });
    return peticion;
  };

  it('refresca con la cookie, sin Authorization, y deja la sesión con los claims nuevos', async () => {
    const token = tokenDePrueba({ premium: true, roles: ['INVERSIONISTA'] });
    const usuario = renovacion.intentar();
    const peticion = await responder(token);

    expect(peticion.request.method).toBe('POST');
    expect(peticion.request.withCredentials).toBe(true);
    expect(peticion.request.headers.has('Authorization')).toBe(false);
    expect(await usuario).toBe(true);
    expect(sesion.autorizacion()).toBe(`Bearer ${token}`);
    expect(sesion.usuario()?.premium).toBe(true);
  });

  it('comparte un solo refresco entre llamadas simultáneas (el refresh es rotativo)', async () => {
    const a = renovacion.intentar();
    const b = renovacion.intentar();
    await responder();
    expect(await a).toBe(true);
    expect(await b).toBe(true);
  });

  it('después de terminar, un refresco nuevo hace otra petición', async () => {
    const a = renovacion.intentar();
    await responder();
    await a;
    const b = renovacion.intentar();
    await responder();
    expect(await b).toBe(true);
  });

  it('sin cookie (401) resuelve false y no abre sesión', async () => {
    const intento = renovacion.restaurar();
    await Promise.resolve();
    backend.expectOne(URL_REFRESCO).flush(null, { status: 401, statusText: 'Unauthorized' });
    expect(await intento).toBe(false);
    expect(sesion.activa()).toBe(false);
  });

  it('restaurar no refresca si ya hay sesión', async () => {
    sesion.iniciarConToken(tokenDePrueba());
    expect(await renovacion.restaurar()).toBe(true);
    backend.expectNone(URL_REFRESCO);
  });

  it('serializa el refresco entre pestañas con Web Locks si existen', async () => {
    const request = vi.fn((_nombre: string, tarea: () => Promise<unknown>) => tarea());
    vi.stubGlobal('navigator', { ...navigator, locks: { request } });
    try {
      const intento = renovacion.intentar();
      await responder();
      expect(await intento).toBe(true);
      expect(request).toHaveBeenCalledWith('acciones-ud-refresco', expect.any(Function));
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
