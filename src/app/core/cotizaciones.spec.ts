import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { DestroyRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  CotizacionMs03,
  Cotizaciones,
  INTERVALO_COTIZACIONES_MS,
  MAX_TICKERS_POR_LOTE,
  aCotizacion,
} from './cotizaciones';

/** Respuesta de ejemplo de ms03 (contratos.md), con datos ficticios. */
function ms03(
  ticker: string,
  precio = '227.48',
  extra: Partial<CotizacionMs03> = {},
): CotizacionMs03 {
  return {
    ticker,
    ultimoPrecio: precio,
    precioEn: '2026-10-30T19:59:59Z',
    bid: '227.45',
    ask: '227.52',
    spread: '0.07',
    volumen: 1843210,
    cierreAnterior: '225.10',
    variacion: '2.38',
    variacionPct: '1.06',
    capitalizacion: null,
    fuente: 'alpaca-iex',
    obtenidoEn: '2026-11-02T15:00:00Z',
    desactualizado: false,
    ...extra,
  };
}

/** DestroyRef manual para simular que la pantalla se cierra. */
function pantalla(): { ref: DestroyRef; cerrar: () => void } {
  const accion: (() => void)[] = [];
  const ref = {
    onDestroy: (f: () => void) => {
      accion.push(f);
      return () => undefined;
    },
    destroyed: false,
  } as DestroyRef;
  return { ref, cerrar: () => accion.forEach((f) => f()) };
}

describe('aCotizacion', () => {
  it('traduce los montos de texto a números y las horas a fechas', () => {
    const c = aCotizacion(ms03('AAPL'), 'Apple Inc.');
    expect(c).toEqual({
      ticker: 'AAPL',
      empresa: 'Apple Inc.',
      precio: 227.48,
      cierreAnterior: 225.1,
      variacionPct: 1.06,
      bid: 227.45,
      ask: 227.52,
      spread: 0.07,
      volumen: 1843210,
      actualizado: new Date('2026-10-30T19:59:59Z'),
      obtenido: new Date('2026-11-02T15:00:00Z'),
      fuente: 'alpaca-iex',
      desactualizada: false,
    });
  });

  it('conserva los nulos de ms03 (sin ofertas o sin cierre anterior)', () => {
    const c = aCotizacion(
      ms03('MSFT', '431.15', {
        bid: null,
        ask: null,
        spread: null,
        cierreAnterior: null,
        variacionPct: null,
      }),
    );
    expect([c.bid, c.ask, c.spread, c.cierreAnterior, c.variacionPct]).toEqual([
      null,
      null,
      null,
      null,
      null,
    ]);
    expect(c.empresa).toBe('');
  });
});

describe('Cotizaciones', () => {
  let servicio: Cotizaciones;
  let backend: HttpTestingController;

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    servicio = TestBed.inject(Cotizaciones);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    backend.verify();
    vi.useRealTimers();
  });

  const lote = (tickers: string) =>
    backend.expectOne((r) => r.url === '/api/cotizaciones' && r.params.get('tickers') === tickers);

  it('pide los tickers seguidos en una sola llamada y expone cada cotización', () => {
    const { ref } = pantalla();
    expect(servicio.estado()).toBe('inactivo');
    servicio.seguir(['msft', 'AAPL', 'AAPL'], ref);
    expect(servicio.estado()).toBe('cargando');

    lote('AAPL,MSFT').flush({
      cotizaciones: [ms03('AAPL'), ms03('MSFT', '431.15')],
      noEncontrados: [],
      noDisponibles: [],
    });

    expect(servicio.de('aapl')()?.precio).toBe(227.48);
    expect(servicio.de('MSFT')()?.precio).toBe(431.15);
    expect(servicio.estado()).toBe('listo');
  });

  it('vuelve a pedir cada 15 s y deja de hacerlo al cerrar la pantalla', () => {
    const { ref, cerrar } = pantalla();
    servicio.seguir(['AAPL'], ref);
    lote('AAPL').flush({ cotizaciones: [ms03('AAPL')], noEncontrados: [], noDisponibles: [] });

    vi.advanceTimersByTime(INTERVALO_COTIZACIONES_MS);
    lote('AAPL').flush({
      cotizaciones: [ms03('AAPL', '228.00')],
      noEncontrados: [],
      noDisponibles: [],
    });
    expect(servicio.de('AAPL')()?.precio).toBe(228);

    cerrar();
    expect(servicio.estado()).toBe('inactivo');
    vi.advanceTimersByTime(INTERVALO_COTIZACIONES_MS * 3);
    backend.expectNone('/api/cotizaciones');
  });

  it('sigue consultando mientras otra pantalla siga el mismo ticker', () => {
    const a = pantalla();
    const b = pantalla();
    servicio.seguir(['AAPL'], a.ref);
    lote('AAPL').flush({ cotizaciones: [ms03('AAPL')], noEncontrados: [], noDisponibles: [] });
    servicio.seguir(['AAPL', 'NVDA'], b.ref);
    lote('AAPL,NVDA').flush({
      cotizaciones: [ms03('AAPL'), ms03('NVDA')],
      noEncontrados: [],
      noDisponibles: [],
    });

    b.cerrar();
    // AAPL sigue seguido por la primera pantalla: el servicio no se detiene.
    expect(servicio.estado()).toBe('listo');
    vi.advanceTimersByTime(INTERVALO_COTIZACIONES_MS);
    lote('AAPL').flush({
      cotizaciones: [ms03('AAPL', '229.10')],
      noEncontrados: [],
      noDisponibles: [],
    });
    expect(servicio.de('AAPL')()?.precio).toBe(229.1);

    a.cerrar();
    expect(servicio.estado()).toBe('inactivo');
  });

  it('con 503 conserva los últimos precios marcados como desactualizados (HU-20 CA3)', () => {
    const { ref } = pantalla();
    servicio.seguir(['AAPL'], ref);
    lote('AAPL').flush({ cotizaciones: [ms03('AAPL')], noEncontrados: [], noDisponibles: [] });

    vi.advanceTimersByTime(INTERVALO_COTIZACIONES_MS);
    lote('AAPL').flush(
      { error: 'proveedor_no_disponible', mensaje: '…', noDisponibles: ['AAPL'] },
      { status: 503, statusText: 'Service Unavailable' },
    );

    expect(servicio.estado()).toBe('proveedor-caido');
    expect(servicio.de('AAPL')()?.precio).toBe(227.48);
    expect(servicio.de('AAPL')()?.desactualizada).toBe(true);

    vi.advanceTimersByTime(INTERVALO_COTIZACIONES_MS);
    lote('AAPL').flush({ cotizaciones: [ms03('AAPL')], noEncontrados: [], noDisponibles: [] });
    expect(servicio.estado()).toBe('listo');
    expect(servicio.de('AAPL')()?.desactualizada).toBe(false);
  });

  it('distingue un error de red de un proveedor caído', () => {
    const { ref } = pantalla();
    servicio.seguir(['AAPL'], ref);
    lote('AAPL').error(new ProgressEvent('error'));
    expect(servicio.estado()).toBe('error');
    expect(servicio.de('AAPL')()).toBeUndefined();
  });

  it('expone los tickers que el proveedor no conoce', () => {
    const { ref } = pantalla();
    servicio.seguir(['AAPL', 'ZZZZ'], ref);
    lote('AAPL,ZZZZ').flush({
      cotizaciones: [ms03('AAPL')],
      noEncontrados: ['ZZZZ'],
      noDisponibles: [],
    });
    expect(servicio.noEncontrados()).toEqual(['ZZZZ']);
    expect(servicio.de('ZZZZ')()).toBeUndefined();
  });

  it(`parte en lotes de ${MAX_TICKERS_POR_LOTE} tickers`, () => {
    const { ref } = pantalla();
    const tickers = Array.from(
      { length: MAX_TICKERS_POR_LOTE + 5 },
      (_, i) => `T${String(i).padStart(3, '0')}`,
    );
    servicio.seguir(tickers, ref);
    const peticiones = backend.match((r) => r.url === '/api/cotizaciones');
    expect(peticiones.map((p) => p.request.params.get('tickers')!.split(',').length)).toEqual([
      MAX_TICKERS_POR_LOTE,
      5,
    ]);
    peticiones.forEach((p) => p.flush({ cotizaciones: [], noEncontrados: [], noDisponibles: [] }));
  });

  it('completa el nombre de la empresa con el catálogo, antes o después del precio', () => {
    const { ref } = pantalla();
    servicio.nombrar({ AAPL: 'Apple Inc.' });
    servicio.seguir(['AAPL', 'MSFT'], ref);
    lote('AAPL,MSFT').flush({
      cotizaciones: [ms03('AAPL'), ms03('MSFT')],
      noEncontrados: [],
      noDisponibles: [],
    });
    expect(servicio.de('AAPL')()?.empresa).toBe('Apple Inc.');
    expect(servicio.de('MSFT')()?.empresa).toBe('');

    servicio.nombrar({ MSFT: 'Microsoft Corporation' });
    expect(servicio.de('MSFT')()?.empresa).toBe('Microsoft Corporation');
  });

  it('no consulta con la pestaña oculta', () => {
    const oculto = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    const { ref } = pantalla();
    servicio.seguir(['AAPL'], ref);
    expect(backend.match((r) => r.url === '/api/cotizaciones')).toHaveLength(0);
    vi.advanceTimersByTime(INTERVALO_COTIZACIONES_MS);
    expect(backend.match((r) => r.url === '/api/cotizaciones')).toHaveLength(0);

    oculto.mockReturnValue(false);
    vi.advanceTimersByTime(INTERVALO_COTIZACIONES_MS);
    lote('AAPL').flush({ cotizaciones: [ms03('AAPL')], noEncontrados: [], noDisponibles: [] });
    expect(servicio.de('AAPL')()?.precio).toBe(227.48);
    oculto.mockRestore();
  });

  it('ignora una lista vacía', () => {
    servicio.seguir([' ', ''], pantalla().ref);
    expect(servicio.estado()).toBe('inactivo');
    backend.expectNone((r) => r.url === '/api/cotizaciones');
  });
});
