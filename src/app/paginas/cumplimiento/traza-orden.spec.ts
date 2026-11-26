import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TrazaOrden } from '../../core/auditoria';
import { TrazaOrdenPagina } from './traza-orden';

const ORDEN = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

function traza(extra: Partial<TrazaOrden> = {}): TrazaOrden {
  return {
    orden: {
      ordenId: ORDEN,
      ticker: 'AAPL',
      lado: 'COMPRA',
      cantidad: '5',
      mercadoCodigo: 'NASDAQ',
      vigencia: null,
    },
    estadoActual: 'EJECUTADA',
    finalizada: true,
    hitos: { creacion: true, validacion: true, envio: false, ejecucion: true },
    desde: '2026-11-10T15:00:00Z',
    hasta: '2026-11-10T15:32:00Z',
    etapas: [
      {
        etapa: 'CREACION',
        tipo: 'OrdenCreada',
        ocurridoEn: '2026-11-10T15:00:00Z',
        secuencia: 8,
        eventId: 'e-8',
        productor: 'ms04',
        estado: 'PENDIENTE',
        detalle: {},
        mercado: { encolada: true, montoEstimado: '1150.00' },
      },
      {
        etapa: 'EJECUCION',
        tipo: 'OrdenEstadoCambiado',
        ocurridoEn: '2026-11-10T15:32:00Z',
        secuencia: 30,
        eventId: 'e-30',
        productor: 'ms04',
        estado: 'EJECUTADA',
        detalle: { estadoAnterior: 'ENVIADA', estadoNuevo: 'EJECUTADA', actor: 'MS05' },
        mercado: {},
      },
    ],
    condicionesMercado: [
      {
        tipo: 'MercadoAbierto',
        ocurridoEn: '2026-11-10T15:30:00Z',
        secuencia: 20,
        detalle: { mercadoCodigo: 'NASDAQ' },
      },
    ],
    eventos: [],
    datosCompletos: true,
    ...extra,
  };
}

describe('UI-OFC-04 · trazabilidad de una orden (S6-06, AUD-172)', () => {
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  async function crear(respuesta: object, estado = 200) {
    const f: ComponentFixture<TrazaOrdenPagina> = TestBed.createComponent(TrazaOrdenPagina);
    f.componentRef.setInput('ordenId', ORDEN);
    f.detectChanges();
    backend
      .expectOne(`/api/auditoria/ordenes/${ORDEN}/traza`)
      .flush(respuesta, { status: estado, statusText: 'x' });
    await f.whenStable();
    f.detectChanges();
    return f.nativeElement as HTMLElement;
  }

  it('muestra la cédula del usuario de la orden cuando ms09 la resolvió (S7-06)', async () => {
    const t = traza();
    t.orden.cedula = { numeroDocumento: '1012345678', tipoDocumento: 'CC' };
    const raiz = await crear(t);
    expect(raiz.textContent).toContain('1012345678');
    expect(raiz.textContent).toContain('CC');
  });

  it('muestra la orden, sus hitos, las etapas y las condiciones de mercado', async () => {
    const raiz = await crear(traza());
    const t = raiz.textContent!;
    expect(t).toContain('AAPL');
    expect(t).toContain('NASDAQ');
    expect(t).toContain('Ejecutada');
    expect(raiz.querySelectorAll('.hitos li.cumplido').length).toBe(3);
    expect(t).toContain('Creación');
    expect(t).toContain('Encolada (mercado cerrado): ✓');
    expect(t).toContain('Monto estimado: 1150.00');
    expect(t).toContain('ENVIADA →');
    expect(t).toContain('actor: MS05');
    expect(t).toContain('MercadoAbierto');
    expect(raiz.querySelector('.aviso--info')).toBeNull();
  });

  it('avisa los datos enmascarados y un estado desconocido o sin condiciones', async () => {
    const raiz = await crear(
      traza({ datosCompletos: false, estadoActual: 'RARO', condicionesMercado: [] }),
    );
    expect(raiz.textContent).toContain('solo se muestra la cédula');
    expect(raiz.textContent).toContain('RARO');
    expect(raiz.textContent).toContain('No hubo aperturas');
  });

  it('explica cuando la orden no tiene eventos o no hay permiso', async () => {
    expect((await crear({ error: 'ORDEN_SIN_EVENTOS' }, 404)).textContent).toContain(
      'No hay eventos registrados',
    );
  });

  it('sin permiso', async () => {
    expect((await crear({}, 403)).textContent).toContain('Solo el oficial');
  });

  it('db06 caída', async () => {
    expect((await crear({}, 503)).textContent).toContain('no está disponible');
  });

  it('otro error', async () => {
    expect((await crear({}, 500)).textContent).toContain('No se pudo reconstruir');
  });
});
