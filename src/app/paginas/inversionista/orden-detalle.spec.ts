import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TiempoReal } from '../../core/tiempo-real';
import { Orden } from '../../core/trading';
import { OrdenDetalle } from './orden-detalle';

function orden(extra: Partial<Orden>): Orden {
  return {
    id: 'o-1',
    ticker: 'AAPL',
    mercadoCodigo: 'NASDAQ',
    lado: 'COMPRA',
    tipo: 'MARKET',
    vigencia: 'DIA',
    cantidad: 2,
    precioLimite: null,
    precioStop: null,
    estado: 'PENDIENTE',
    motivo: null,
    montoEstimado: 400,
    comisionEstimada: 4,
    cantidadEjecutada: 0,
    precioPromedio: null,
    encolada: true,
    liberarEn: '2026-11-09T14:30:00Z',
    expiraEn: '2026-11-11T05:00:00Z',
    creadaEn: '2026-11-08T03:00:00Z',
    actualizadaEn: '2026-11-08T03:00:00Z',
    ...extra,
  };
}

describe('UI-INV-09 · orden en cola con saldo apartado y vencimiento', () => {
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    backend = TestBed.inject(HttpTestingController);
  });

  async function mostrar(o: Orden) {
    const fixture = TestBed.createComponent(OrdenDetalle);
    fixture.componentRef.setInput('id', o.id);
    await fixture.whenStable();
    backend.expectOne('/api/ordenes/o-1').flush(o);
    backend.expectOne('/api/ordenes/o-1/estados').flush({ ordenId: o.id, estados: [] });
    await fixture.whenStable();
    fixture.destroy();
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  it('explica que el saldo está apartado y cuándo vence', async () => {
    const texto = await mostrar(orden({}));
    expect(texto).toContain('ya tiene apartado su saldo');
    expect(texto).toMatch(/vence el .*2026/);
  });

  it('sin cola no muestra el aviso', async () => {
    const texto = await mostrar(orden({ encolada: false, expiraEn: null, estado: 'ENVIADA' }));
    expect(texto).not.toContain('ya tiene apartado');
  });

  it('cambia de estado en pantalla al llegar orden.estado por el socket, sin recargar', async () => {
    const fixture = TestBed.createComponent(OrdenDetalle);
    fixture.componentRef.setInput('id', 'o-1');
    await fixture.whenStable();
    backend.expectOne('/api/ordenes/o-1').flush(orden({ encolada: false, estado: 'ENVIADA' }));
    backend.expectOne('/api/ordenes/o-1/estados').flush({ ordenId: 'o-1', estados: [] });
    await fixture.whenStable();

    const tiempoReal = TestBed.inject(TiempoReal);
    // Una orden de otro no la recarga.
    tiempoReal.mensajes.next({
      tipo: 'orden.estado',
      datos: { ordenId: 'o-2', estadoNuevo: 'EJECUTADA' },
    });
    backend.expectNone('/api/ordenes/o-1');
    tiempoReal.mensajes.next({
      tipo: 'orden.estado',
      datos: { ordenId: 'o-1', estadoNuevo: 'EJECUTADA' },
    });
    backend
      .expectOne('/api/ordenes/o-1')
      .flush(orden({ encolada: false, estado: 'EJECUTADA', cantidadEjecutada: 2 }));
    backend.expectOne('/api/ordenes/o-1/estados').flush({ ordenId: 'o-1', estados: [] });
    await fixture.whenStable();
    expect(fixture.componentInstance['orden']()?.estado).toBe('EJECUTADA');
    fixture.destroy();
  });
});
