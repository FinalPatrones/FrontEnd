import { registerLocaleData } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import localeEsCo from '@angular/common/locales/es-CO';
import { LOCALE_ID } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MercadosInversionista } from './mercados';

registerLocaleData(localeEsCo);

const MERCADOS = [
  {
    codigo: 'NYSE',
    nombre: 'New York Stock Exchange',
    zonaHoraria: 'America/New_York',
    moneda: 'USD',
    estado: 'abierto',
    apertura: '09:30:00',
    cierre: '16:00:00',
    proximaApertura: null,
    proximoCierre: '2026-11-02T21:00:00Z',
  },
  {
    codigo: 'NASDAQ',
    nombre: 'Nasdaq Stock Market',
    zonaHoraria: 'America/New_York',
    moneda: 'USD',
    estado: 'cerrado',
    apertura: '09:30:00',
    cierre: '16:00:00',
    proximaApertura: '2026-11-03T14:30:00Z',
    proximoCierre: null,
  },
];

const ACCIONES_NYSE = {
  count: 2,
  next: null,
  previous: null,
  results: [
    {
      ticker: 'JPM',
      empresa: 'JPMorgan Chase & Co.',
      sector: 'FINANCIERO',
      codigoMercado: 'NYSE',
      moneda: 'USD',
      estado: 'habilitada',
      habilitada: true,
      actualizado: '2026-11-02T18:00:00Z',
    },
    {
      ticker: 'XOM',
      empresa: 'Exxon Mobil Corporation',
      sector: 'ENERGIA',
      codigoMercado: 'NYSE',
      moneda: 'USD',
      estado: 'habilitada',
      habilitada: true,
      actualizado: '2026-11-02T18:00:00Z',
    },
  ],
};

const CALENDARIO_VACIO = {
  codigo: 'NYSE',
  zonaHoraria: 'America/New_York',
  feriados: [],
  horariosEspeciales: [],
  actualizado: '2026-11-02T00:00:00Z',
};

describe('MercadosInversionista', () => {
  let fixture: ComponentFixture<MercadosInversionista>;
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
    fixture = TestBed.createComponent(MercadosInversionista);
    backend = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });

  afterEach(() => backend.verify());

  function responderCargaInicial(precios = true) {
    backend.expectOne('/api/mercados').flush(MERCADOS);
    backend.expectOne('/api/mercados/NYSE/acciones').flush(ACCIONES_NYSE);
    backend.expectOne('/api/mercados/NYSE/calendario').flush(CALENDARIO_VACIO);
    const cot = backend.expectOne('/api/cotizaciones?tickers=JPM%2CXOM');
    cot.flush({
      cotizaciones: precios
        ? [
            {
              ticker: 'JPM',
              ultimoPrecio: '208.55',
              bid: '208.50',
              ask: '208.60',
              volumen: 8_100_000,
              cierreAnterior: '206.20',
              variacion: '2.35',
              variacionPct: '1.14',
              capitalizacion: null,
              fuente: 'alpaca-iex',
              obtenidoEn: '2026-11-02T15:00:00Z',
              desactualizado: false,
            },
          ]
        : [],
      noEncontrados: [],
      noDisponibles: [],
    });
  }

  it('lista las acciones de ms02 con el precio de ms03 y muestra el estado del mercado', async () => {
    responderCargaInicial();
    await fixture.whenStable();
    fixture.detectChanges();
    const texto = fixture.nativeElement.textContent as string;

    // Estado del mercado (ms02).
    expect(texto).toContain('Abierto');
    expect(texto).toContain('09:30 – 16:00 ET');
    // Catálogo (ms02): acciones y su sector traducido.
    expect(texto).toContain('JPM');
    expect(texto).toContain('JPMorgan Chase & Co.');
    expect(texto).toContain('Financiero');
    expect(texto).toContain('Energía');
    // Precio (ms03) combinado por ticker.
    expect(texto).toContain('$208.55');
    expect(texto).toContain('+1.14%');
    // Capitalización no disponible en ms03 este sprint.
    expect(texto).toContain('—');
  });

  it('muestra las acciones aunque ms03 no devuelva precios', async () => {
    responderCargaInicial(false);
    await fixture.whenStable();
    fixture.detectChanges();
    const texto = fixture.nativeElement.textContent as string;
    expect(texto).toContain('JPM');
    expect(texto).toContain('No disponibles');
  });

  it('al cambiar a NASDAQ pide sus acciones, calendario y precios', async () => {
    responderCargaInicial();
    await fixture.whenStable();
    fixture.detectChanges();

    const pestañas = fixture.nativeElement.querySelectorAll('.pestaña') as NodeListOf<HTMLElement>;
    const nasdaq = Array.from(pestañas).find((b) => b.textContent?.trim() === 'NASDAQ')!;
    nasdaq.click();
    fixture.detectChanges();

    backend.expectOne('/api/mercados/NASDAQ/acciones').flush({
      count: 1,
      next: null,
      previous: null,
      results: [
        {
          ticker: 'AAPL',
          empresa: 'Apple Inc.',
          sector: 'TECNOLOGIA',
          codigoMercado: 'NASDAQ',
          moneda: 'USD',
          estado: 'habilitada',
          habilitada: true,
          actualizado: '2026-11-02T18:00:00Z',
        },
      ],
    });
    backend.expectOne('/api/mercados/NASDAQ/calendario').flush(CALENDARIO_VACIO);
    backend.expectOne('/api/cotizaciones?tickers=AAPL').flush({
      cotizaciones: [],
      noEncontrados: [],
      noDisponibles: [],
    });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Apple Inc.');
  });

  it('muestra un error si ms02 no responde los mercados', async () => {
    backend
      .expectOne('/api/mercados')
      .flush({ detail: 'error' }, { status: 503, statusText: 'Service Unavailable' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No fue posible cargar los mercados');
  });

  it('en modo consulta (administrador) abre el mercado pedido y no ofrece "Operar"', async () => {
    fixture.componentRef.setInput('soloConsulta', true);
    fixture.componentRef.setInput('codigo', 'nasdaq');
    backend.expectOne('/api/mercados').flush(MERCADOS);
    backend.expectOne('/api/mercados/NASDAQ/acciones').flush({
      count: 0,
      next: null,
      previous: null,
      results: [],
    });
    backend.expectOne('/api/mercados/NASDAQ/calendario').flush(CALENDARIO_VACIO);
    await fixture.whenStable();
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.pestaña.activa')?.textContent?.trim()).toBe('NASDAQ');
    expect(el.textContent).toContain('Vista de consulta');
    expect(el.querySelector('a[href^="/app/operar"]')).toBeNull();
    expect(el.querySelector('td.vacio')?.getAttribute('colspan')).toBe('6');
  });
});
