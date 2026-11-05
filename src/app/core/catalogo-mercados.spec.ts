import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { CatalogoMercados, nombreSector } from './catalogo-mercados';

describe('CatalogoMercados', () => {
  let servicio: CatalogoMercados;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    servicio = TestBed.inject(CatalogoMercados);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('lista los mercados y recorta el horario a HH:MM', () => {
    let mercados;
    servicio.mercados().subscribe((m) => (mercados = m));
    const peticion = backend.expectOne('/api/mercados');
    expect(peticion.request.method).toBe('GET');
    peticion.flush([
      {
        codigo: 'NYSE',
        nombre: 'New York Stock Exchange',
        zonaHoraria: 'America/New_York',
        moneda: 'USD',
        estado: 'cerrado',
        apertura: '09:30:00',
        cierre: '16:00:00',
        proximaApertura: '2026-11-03T14:30:00Z',
        proximoCierre: null,
      },
    ]);
    expect(mercados).toEqual([
      {
        codigo: 'NYSE',
        nombre: 'New York Stock Exchange',
        zonaHoraria: 'America/New_York',
        apertura: '09:30',
        cierre: '16:00',
        estado: 'cerrado',
      },
    ]);
  });

  it('recorre las páginas de acciones y traduce el sector', () => {
    let acciones;
    servicio.acciones('NASDAQ').subscribe((a) => (acciones = a));

    backend.expectOne('/api/mercados/NASDAQ/acciones').flush({
      count: 2,
      next: 'http://localhost:8099/api/mercados/NASDAQ/acciones?page=2',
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

    // La segunda página se pide como ruta relativa /api/...
    backend.expectOne('/api/mercados/NASDAQ/acciones?page=2').flush({
      count: 2,
      next: null,
      previous: 'http://localhost:8099/api/mercados/NASDAQ/acciones',
      results: [
        {
          ticker: 'AMGN',
          empresa: 'Amgen Inc.',
          sector: 'SALUD',
          codigoMercado: 'NASDAQ',
          moneda: 'USD',
          estado: 'habilitada',
          habilitada: true,
          actualizado: '2026-11-02T18:00:00Z',
        },
      ],
    });

    expect(acciones).toEqual([
      {
        ticker: 'AAPL',
        empresa: 'Apple Inc.',
        sector: 'TECNOLOGIA',
        sectorNombre: 'sectorMs02.TECNOLOGIA',
      },
      { ticker: 'AMGN', empresa: 'Amgen Inc.', sector: 'SALUD', sectorNombre: 'sectorMs02.SALUD' },
    ]);
  });

  it('arma el calendario: feriados cerrados y horarios especiales con su rango', () => {
    let eventos;
    servicio.calendario('NYSE').subscribe((e) => (eventos = e));
    backend.expectOne('/api/mercados/NYSE/calendario').flush({
      codigo: 'NYSE',
      zonaHoraria: 'America/New_York',
      feriados: [
        {
          id: '1',
          codigoMercado: 'NYSE',
          fecha: '2026-11-26',
          nombre: 'Día de Acción de Gracias',
          tipo: 'feriado',
          cerrado: true,
          apertura: null,
          cierre: null,
          actualizado: '2026-01-15T00:00:00Z',
        },
      ],
      horariosEspeciales: [
        {
          id: '2',
          codigoMercado: 'NYSE',
          fecha: '2026-11-27',
          nombre: 'Cierre temprano',
          tipo: 'horario_especial',
          cerrado: false,
          apertura: '09:30:00',
          cierre: '13:00:00',
          actualizado: '2026-01-15T00:00:00Z',
        },
      ],
      actualizado: '2026-11-02T00:00:00Z',
    });
    expect(eventos).toEqual([
      { fecha: '2026-11-26', evento: 'Día de Acción de Gracias', horario: 'comun.cerrado' },
      { fecha: '2026-11-27', evento: 'Cierre temprano', horario: '09:30 – 13:00 ET' },
    ]);
  });
});

describe('nombreSector', () => {
  it('traduce los códigos conocidos y deja pasar los desconocidos', () => {
    expect(nombreSector('FINANCIERO')).toBe('sectorMs02.FINANCIERO');
    expect(nombreSector('ENERGIA')).toBe('sectorMs02.ENERGIA');
    expect(nombreSector('OTRO')).toBe('OTRO');
  });
});
