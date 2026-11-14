import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { LOCALE_ID } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Orden } from '../../core/trading';
import { OrdenesRevision } from './ordenes-revision';

function orden(extra: Partial<Orden> = {}): Orden {
  return {
    id: 'o-1',
    ticker: 'MSFT',
    mercadoCodigo: 'NASDAQ',
    lado: 'COMPRA',
    tipo: 'MARKET',
    vigencia: 'DIA',
    cantidad: 10,
    precioLimite: null,
    precioStop: null,
    estado: 'EN_REVISION',
    motivo: 'El mercado NASDAQ cambió su horario del 2026-11-27 (cerrado): Acción de Gracias.',
    montoEstimado: 2080.8,
    comisionEstimada: 40,
    cantidadEjecutada: 0,
    precioPromedio: null,
    encolada: true,
    liberarEn: '2026-11-30T14:30:00Z',
    expiraEn: '2026-12-01T05:00:00Z',
    creadaEn: '2026-11-26T22:00:00Z',
    actualizadaEn: '2026-11-26T22:10:00Z',
    ...extra,
  };
}

function pagina(contenido: Orden[]) {
  return { content: contenido, page: 0, size: 50, totalElements: contenido.length, totalPages: 1 };
}

describe('Órdenes en revisión (UI-INV-11, AUD-171)', () => {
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
  });

  afterEach(() => backend.verify());

  const texto = (f: ComponentFixture<OrdenesRevision>) =>
    (f.nativeElement as HTMLElement).textContent ?? '';
  const boton = (f: ComponentFixture<OrdenesRevision>, contenido: string) =>
    [...(f.nativeElement as HTMLElement).querySelectorAll('button')].find((b) =>
      b.textContent?.includes(contenido),
    ) as HTMLButtonElement;

  async function crear(ordenes: Orden[]) {
    const f = TestBed.createComponent(OrdenesRevision);
    f.detectChanges();
    const r = backend.expectOne((r) => r.url === '/api/ordenes');
    expect(r.request.params.get('estado')).toBe('EN_REVISION');
    r.flush(pagina(ordenes));
    await f.whenStable();
    f.detectChanges();
    return f;
  }

  it('lista las órdenes en revisión con el motivo del cambio de horario', async () => {
    const f = await crear([orden()]);
    const t = texto(f);
    expect(t).toContain('MSFT');
    expect(t).toContain('Compra');
    expect(t).toContain('NASDAQ');
    expect(t).toContain('2026-11-27 (cerrado)');
    expect(t).toContain('En Revisión');
    expect(boton(f, 'Reconfirmar')).toBeTruthy();
  });

  it('reconfirma una orden y la saca de la bandeja', async () => {
    const f = await crear([orden(), orden({ id: 'o-2', ticker: 'AAPL' })]);
    boton(f, 'Reconfirmar').click();
    backend
      .expectOne({ method: 'POST', url: '/api/ordenes/o-1/reconfirmar' })
      .flush(orden({ estado: 'PENDIENTE' }));
    await f.whenStable();
    f.detectChanges();
    expect(texto(f)).toContain('MSFT: reconfirmada');
    expect((f.nativeElement as HTMLElement).querySelector('[data-orden="o-1"]')).toBeNull();
    expect((f.nativeElement as HTMLElement).querySelector('[data-orden="o-2"]')).not.toBeNull();
  });

  it('cancela una orden y avisa que se devolvió lo apartado', async () => {
    const f = await crear([orden()]);
    boton(f, 'Cancelar orden').click();
    backend
      .expectOne({ method: 'POST', url: '/api/ordenes/o-1/cancelar' })
      .flush(orden({ estado: 'CANCELADA' }));
    await f.whenStable();
    f.detectChanges();
    expect(texto(f)).toContain('Se devolvió lo apartado');
    expect(texto(f)).toContain('No tienes órdenes en revisión');
  });

  it('muestra el detalle del error de ms04 y conserva la orden', async () => {
    const f = await crear([orden()]);
    boton(f, 'Reconfirmar').click();
    backend.expectOne('/api/ordenes/o-1/reconfirmar').flush(
      {
        detail: 'La orden está PENDIENTE; solo se reconfirma una orden EN_REVISION',
        codigo: 'NO_EN_REVISION',
      },
      { status: 409, statusText: 'Conflict' },
    );
    await f.whenStable();
    f.detectChanges();
    expect(texto(f)).toContain('solo se reconfirma una orden EN_REVISION');
    expect((f.nativeElement as HTMLElement).querySelector('[data-orden="o-1"]')).not.toBeNull();
  });

  it('error sin detalle: mensaje genérico', async () => {
    const f = await crear([orden()]);
    boton(f, 'Cancelar orden').click();
    backend.expectOne('/api/ordenes/o-1/cancelar').flush(null, { status: 503, statusText: 'x' });
    await f.whenStable();
    f.detectChanges();
    expect(texto(f)).toContain('No se pudo completar la operación');
  });

  it('bandeja vacía y reintento si la carga falla', async () => {
    const f = TestBed.createComponent(OrdenesRevision);
    f.detectChanges();
    backend.expectOne((r) => r.url === '/api/ordenes').flush({}, { status: 500, statusText: 'x' });
    await f.whenStable();
    f.detectChanges();
    expect(texto(f)).toContain('No se pudieron cargar');
    boton(f, 'Reintentar').click();
    backend.expectOne((r) => r.url === '/api/ordenes').flush(pagina([]));
    await f.whenStable();
    f.detectChanges();
    expect(texto(f)).toContain('No tienes órdenes en revisión');
  });
});
