import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { CotizacionesApi } from './cotizaciones-api';

describe('CotizacionesApi', () => {
  let servicio: CotizacionesApi;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    servicio = TestBed.inject(CotizacionesApi);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('pide el lote en mayúsculas y mapea los montos de texto a número', () => {
    let mapa;
    servicio.precios(['aapl', ' msft ']).subscribe((m) => (mapa = m));
    const peticion = backend.expectOne('/api/cotizaciones?tickers=AAPL%2CMSFT');
    expect(peticion.request.method).toBe('GET');
    peticion.flush({
      cotizaciones: [
        {
          ticker: 'AAPL',
          ultimoPrecio: '227.48',
          bid: '227.45',
          ask: '227.52',
          volumen: 1843210,
          cierreAnterior: '225.10',
          variacion: '2.38',
          variacionPct: '1.06',
          capitalizacion: null,
          fuente: 'alpaca-iex',
          obtenidoEn: '2026-11-02T15:00:00Z',
          desactualizado: false,
        },
      ],
      noEncontrados: [],
      noDisponibles: [],
    });

    expect(mapa!.get('AAPL')).toEqual({
      ticker: 'AAPL',
      precio: 227.48,
      variacion: 2.38,
      variacionPct: 1.06,
      volumen: 1843210,
      // ms03 no entrega capitalización en este sprint.
      capitalizacion: null,
      desactualizado: false,
    });
  });

  it('deja en null los montos ausentes (fuera de horario)', () => {
    let mapa;
    servicio.precios(['ZZZZ']).subscribe((m) => (mapa = m));
    backend.expectOne('/api/cotizaciones?tickers=ZZZZ').flush({
      cotizaciones: [
        {
          ticker: 'ZZZZ',
          ultimoPrecio: null,
          bid: null,
          ask: null,
          volumen: null,
          cierreAnterior: null,
          variacion: null,
          variacionPct: null,
          capitalizacion: null,
          fuente: 'alpaca-iex',
          obtenidoEn: '2026-11-02T15:00:00Z',
          desactualizado: true,
        },
      ],
      noEncontrados: [],
      noDisponibles: [],
    });
    expect(mapa!.get('ZZZZ')).toMatchObject({
      precio: null,
      variacion: null,
      volumen: null,
      desactualizado: true,
    });
  });

  it('no llama al backend con una lista vacía', () => {
    let mapa;
    servicio.precios([]).subscribe((m) => (mapa = m));
    backend.expectNone('/api/cotizaciones');
    expect(mapa!.size).toBe(0);
  });
});
