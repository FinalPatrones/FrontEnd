import { registerLocaleData } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import localeEsCo from '@angular/common/locales/es-CO';
import { LOCALE_ID } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Accion } from '../../core/modelos';
import { ES } from '../../i18n/es';
import { InicioInversionista } from './inicio';

registerLocaleData(localeEsCo);

const accion = (ticker: string, empresa: string, sector: string): Accion => ({
  ticker,
  empresa,
  sector,
  codigoMercado: 'NYSE',
  habilitada: true,
});

const CATALOGO = [
  accion('AAPL', 'Apple Inc.', 'TECNOLOGIA'),
  accion('JNJ', 'Johnson & Johnson', 'SALUD'),
  accion('JPM', 'JPMorgan Chase & Co.', 'FINANCIERO'),
];

const cotizacion = (ticker: string, precio: string) => ({
  ticker,
  ultimoPrecio: precio,
  precioEn: '2026-10-30T19:59:59Z',
  bid: null,
  ask: null,
  spread: null,
  volumen: 1000,
  cierreAnterior: precio,
  variacion: '0.00',
  variacionPct: '0.00',
  capitalizacion: null,
  fuente: 'alpaca-iex',
  obtenidoEn: '2026-11-02T15:00:00Z',
  desactualizado: false,
});

describe('InicioInversionista (UI-INV-01)', () => {
  let fixture: ComponentFixture<InicioInversionista>;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: LOCALE_ID, useValue: 'es-CO' },
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(InicioInversionista);
  });

  /** Resumen del portafolio (ms06) y de la watchlist (ms07) que pide el inicio. */
  const PORTAFOLIO = {
    posiciones: [
      {
        ticker: 'AAPL',
        mercadoCodigo: 'NASDAQ',
        cantidad: 3,
        cantidadReservada: 0,
        costoPromedio: 180,
        costo: 540,
        precioActual: 198,
        valorActual: 594,
        pyg: 54,
        pygPct: 10,
        precioDesactualizado: false,
      },
    ],
    valorActual: 594,
    costo: 540,
    pygNoRealizada: 54,
    pygPct: 10,
    saldo: { disponible: 1000, reservado: 0, total: 1000, moneda: 'USD', actualizadoEn: '' },
    patrimonio: 1594,
  };

  function resumen(watchlist: object | 403 = { acciones: [], maximo: 50 }) {
    backend.match('/api/portafolio').forEach((r) => r.flush(PORTAFOLIO));
    backend
      .match('/api/watchlist')
      .forEach((r) =>
        watchlist === 403
          ? r.flush({ error: 'premium_requerido' }, { status: 403, statusText: 'Forbidden' })
          : r.flush(watchlist),
      );
  }

  afterEach(() => {
    resumen();
    fixture.destroy();
    backend.match(() => true).forEach((r) => r.cancelled || r.flush([]));
    backend.verify();
  });

  it('muestra el resumen del portafolio y la watchlist vacía con su acceso', async () => {
    resumen();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(texto()).toContain('Mi portafolio');
    expect(texto()).toContain('AAPL');
    expect(texto()).toContain('10,00 %');
    expect(texto()).toContain(ES.inicio.miWatchlist);
    expect(texto()).toContain('No tiene acciones fijadas en su watchlist');
  });

  it('sin Premium, la watchlist del inicio invita a conocerlo', async () => {
    resumen(403);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(texto()).toContain('Con Premium puede seguir sus acciones favoritas');
  });

  const texto = () => fixture.nativeElement.textContent as string;

  function catalogo(acciones: Accion[]) {
    backend.expectOne('/api/mercados').flush([{ codigo: 'NYSE' }]);
    backend
      .expectOne((r) => r.url === '/api/mercados/NYSE/acciones')
      .flush({ count: acciones.length, next: null, results: acciones });
  }

  it('muestra los sectores de interés con el catálogo de ms02 y los precios de ms03', async () => {
    backend.expectOne('/api/usuarios/me/intereses').flush({
      interesesMercado: [],
      interesesSector: ['SALUD', 'FINANZAS'],
    });
    catalogo(CATALOGO);
    backend
      .expectOne((r) => r.url === '/api/cotizaciones' && r.params.get('tickers') === 'JNJ,JPM')
      .flush({
        cotizaciones: [cotizacion('JNJ', '155.20'), cotizacion('JPM', '208.55')],
        noEncontrados: [],
        noDisponibles: [],
      });
    await fixture.whenStable();

    expect(texto()).toContain('Sus sectores de interés');
    expect(texto()).toContain('Salud');
    // FINANZAS (ms01) se busca como FINANCIERO en ms02.
    expect(texto()).toContain('Finanzas');
    expect(texto()).not.toContain('Tecnología');
    expect(texto()).toContain('Johnson & Johnson');
    expect(texto()).toContain('USD 155,20');
    expect(texto()).toContain('Precios de IEX');
  });

  it('sin intereses muestra los sectores destacados y ofrece elegirlos', async () => {
    backend
      .expectOne('/api/usuarios/me/intereses')
      .flush({ interesesMercado: [], interesesSector: [] });
    catalogo(CATALOGO);
    backend
      .expectOne((r) => r.url === '/api/cotizaciones' && r.params.get('tickers') === 'AAPL,JPM')
      .flush({ cotizaciones: [], noEncontrados: ['AAPL'], noDisponibles: [] });
    await fixture.whenStable();

    expect(texto()).toContain('Sectores destacados');
    expect(texto()).toContain(ES.inicio.eligeTuyos);
    expect(texto()).toContain('Sin cotización en el proveedor');
    expect(texto()).toContain('Cargando precio…');
  });

  it('si ms02 no responde usa acciones de ejemplo y lo avisa', async () => {
    backend
      .expectOne('/api/usuarios/me/intereses')
      .flush(null, { status: 500, statusText: 'Error' });
    backend.expectOne('/api/mercados').flush(null, { status: 502, statusText: 'Bad Gateway' });
    backend
      .expectOne((r) => r.url === '/api/cotizaciones')
      .flush(
        { error: 'proveedor_no_disponible', mensaje: '…', noDisponibles: [] },
        { status: 503, statusText: 'Service Unavailable' },
      );
    await fixture.whenStable();

    expect(texto()).toContain(ES.inicio.catalogoCaido);
    expect(texto()).toContain('AAPL');
    expect(texto()).toContain('El proveedor de datos de mercado no responde');
  });
});
