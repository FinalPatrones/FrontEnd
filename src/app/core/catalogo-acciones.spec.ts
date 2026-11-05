import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { CatalogoAcciones, sectorMs02 } from './catalogo-acciones';
import { Accion } from './modelos';

const accion = (
  ticker: string,
  sector: string,
  codigoMercado: string,
  habilitada = true,
): Accion => ({
  ticker,
  empresa: `${ticker} Inc.`,
  sector,
  codigoMercado,
  habilitada,
});

describe('sectorMs02', () => {
  it('traduce FINANZAS (ms01) a FINANCIERO (ms02) y deja los demás', () => {
    expect(sectorMs02('FINANZAS')).toBe('FINANCIERO');
    expect(sectorMs02('salud')).toBe('SALUD');
    expect(sectorMs02('TECNOLOGIA')).toBe('TECNOLOGIA');
  });
});

describe('CatalogoAcciones', () => {
  let catalogo: CatalogoAcciones;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    catalogo = TestBed.inject(CatalogoAcciones);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  const pagina = (codigo: string, n: number) =>
    backend.expectOne(
      (r) => r.url === `/api/mercados/${codigo}/acciones` && r.params.get('page') === String(n),
    );

  it('junta las acciones habilitadas de todos los mercados y todas sus páginas', () => {
    let resultado: readonly Accion[] = [];
    catalogo.todas().subscribe((a) => (resultado = a));

    backend.expectOne('/api/mercados').flush([{ codigo: 'NYSE' }, { codigo: 'NASDAQ' }]);
    pagina('NYSE', 1).flush({
      count: 3,
      next: 'http://ms02:8080/mercados/NYSE/acciones?page=2',
      results: [accion('JPM', 'FINANCIERO', 'NYSE'), accion('XOM', 'ENERGIA', 'NYSE', false)],
    });
    pagina('NASDAQ', 1).flush({
      count: 1,
      next: null,
      results: [accion('AAPL', 'TECNOLOGIA', 'NASDAQ')],
    });
    pagina('NYSE', 2).flush({ count: 3, next: null, results: [accion('KO', 'CONSUMO', 'NYSE')] });

    expect(resultado.map((a) => a.ticker)).toEqual(['JPM', 'KO', 'AAPL']);
  });

  it('pide el catálogo una sola vez por sesión', () => {
    const recibidos: (readonly Accion[])[] = [];
    catalogo.todas().subscribe((a) => recibidos.push(a));
    backend.expectOne('/api/mercados').flush([{ codigo: 'NASDAQ' }]);
    pagina('NASDAQ', 1).flush({
      count: 1,
      next: null,
      results: [accion('AAPL', 'TECNOLOGIA', 'NASDAQ')],
    });

    catalogo.todas().subscribe((a) => recibidos.push(a));
    expect(backend.match('/api/mercados')).toHaveLength(0);
    expect(recibidos).toHaveLength(2);
    expect(recibidos[1]).toBe(recibidos[0]);
    expect(recibidos[1].map((a) => a.ticker)).toEqual(['AAPL']);
  });

  it('si falla, el siguiente intento lo vuelve a pedir', () => {
    let fallo = false;
    catalogo.todas().subscribe({ error: () => (fallo = true) });
    backend.expectOne('/api/mercados').flush(null, { status: 502, statusText: 'Bad Gateway' });
    expect(fallo).toBe(true);

    let resultado: readonly Accion[] | undefined;
    catalogo.todas().subscribe((a) => (resultado = a));
    backend.expectOne('/api/mercados').flush([]);
    expect(resultado).toEqual([]);
  });
});
