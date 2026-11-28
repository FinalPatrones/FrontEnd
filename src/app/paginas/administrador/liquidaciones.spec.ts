import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CierrePeriodo, DetalleLiquidacion, Liquidacion } from '../../core/liquidaciones';
import { Sesion } from '../../core/sesion';
import { asentar, teclear } from '../../pruebas/asesoria';
import { boton, texto } from '../../pruebas/formularios';
import { tokenDePrueba } from '../../pruebas/tokens';
import { Liquidaciones, hoyUtc } from './liquidaciones';

const COMISIONISTA = '11111111-1111-4111-8111-111111111111';
const CLIENTE = '22222222-2222-4222-8222-222222222222';
const ADMIN = '33333333-3333-4333-8333-333333333333';
const RUTA = '/api/admin/comisiones/liquidaciones';

function cierre(extra: Partial<CierrePeriodo> = {}): CierrePeriodo {
  return {
    hasta: '2026-11-27',
    total: 16,
    comisiones: 2,
    comisionistas: [
      {
        comisionistaId: COMISIONISTA,
        total: 16,
        comisiones: 2,
        primeraComision: '2026-11-10T15:00:00Z',
        ultimaComision: '2026-11-12T15:00:00Z',
        clientes: [
          {
            clienteId: CLIENTE,
            total: 16,
            comisiones: 2,
            ordenes: [
              {
                ordenId: 'orden-1',
                ticker: 'AAPL',
                tipoMovimiento: 'COMPRA',
                ultimaEjecucion: '2026-11-12T15:00:00Z',
                ejecuciones: 2,
                base: 2000,
                porcentaje: 2,
                comision: 40,
                parteComisionista: 16,
              },
            ],
          },
        ],
      },
    ],
    ...extra,
  };
}

const liquidacion: Liquidacion = {
  id: 'liq-1',
  comisionistaId: COMISIONISTA,
  periodoDesde: '2026-10-01',
  periodoHasta: '2026-10-31',
  total: 30,
  comisiones: 3,
  fechaPago: '2026-11-01',
  referencia: 'TRF-OCT',
  notas: 'Pago de octubre',
  registradaPor: ADMIN,
  liquidadaEn: '2026-11-01T15:00:00Z',
};

const detalle: DetalleLiquidacion = { liquidacion, clientes: cierre().comisionistas[0].clientes };

describe('Liquidación de comisionistas (UI-ADM-05, ms06)', () => {
  let backend: HttpTestingController;
  const es = (url: string) => (r: { url: string }) => r.url === url;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    backend = TestBed.inject(HttpTestingController);
    TestBed.inject(Sesion).iniciarConToken(tokenDePrueba({ sub: ADMIN, roles: ['ADMINISTRADOR'] }));
  });

  afterEach(() => backend.verify());

  function nombres(): void {
    for (const r of backend.match((x) => x.url.startsWith('/api/admin/usuarios/'))) {
      const id = r.request.url.split('/').pop();
      if (id === COMISIONISTA) {
        r.flush({ id, nombre: 'Carla', apellido: 'Ruiz', correo: 'c@x.co' });
      } else if (id === CLIENTE) {
        r.flush({ id, nombre: '', apellido: '', correo: 'cliente@x.co' });
      } else {
        r.flush(null, { status: 404, statusText: 'NF' });
      }
    }
  }

  async function crear(c = cierre()): Promise<ComponentFixture<Liquidaciones>> {
    const f = TestBed.createComponent(Liquidaciones);
    f.detectChanges();
    const p = backend.expectOne(es(`${RUTA}/pendientes`));
    expect(p.request.params.get('hasta')).toBe(hoyUtc());
    p.flush(c);
    backend
      .expectOne(es(RUTA))
      .flush({ contenido: [liquidacion], pagina: 0, tamano: 10, total: 1 });
    nombres();
    await asentar(f);
    return f;
  }

  it('muestra lo pendiente por comisionista con el detalle por cliente y el historial', async () => {
    const f = await crear();
    const t = texto(f);
    expect(t).toContain('Carla Ruiz');
    expect(t).toContain('cliente@x.co');
    expect(t).toContain('2 ejecuciones');
    expect(t).toContain('orden-1');
    expect(t).toContain('TRF-OCT');
    expect(t).toContain('Pago de octubre');
    expect(t).toContain('Comisiones hasta el 2026-11-27');

    await boton(f, 'Ver comisiones');
    backend.expectOne(es(`${RUTA}/liq-1`)).flush(detalle);
    nombres();
    await asentar(f);
    expect(texto(f)).toContain('Registrada por 33333333');
    await boton(f, 'Ocultar');
    await asentar(f);
    expect(texto(f)).not.toContain('Registrada por');
  });

  it('registra el pago con el total que vio el administrador', async () => {
    const f = await crear();
    await boton(f, 'Registrar pago');
    await asentar(f);
    await teclear(f, 'liq-referencia', 'TR');
    expect(texto(f)).toContain('Escriba al menos 3 caracteres.');
    await teclear(f, 'liq-referencia', ' TRF-0042 ');
    await teclear(f, 'liq-notas', 'Noviembre');
    await boton(f, 'Confirmar pago');
    const r = backend.expectOne(es(RUTA));
    expect(r.request.method).toBe('POST');
    expect(r.request.body).toEqual({
      comisionistaId: COMISIONISTA,
      hasta: '2026-11-27',
      fechaPago: hoyUtc(),
      referencia: 'TRF-0042',
      notas: 'Noviembre',
      totalEsperado: 16,
    });
    r.flush({ ...detalle, liquidacion: { ...liquidacion, total: 16 } });
    backend.expectOne(es(`${RUTA}/pendientes`)).flush(cierre({ comisionistas: [], total: 0 }));
    backend.expectOne(es(RUTA)).flush({ contenido: [], pagina: 0, tamano: 10, total: 0 });
    await asentar(f);
    expect(texto(f)).toContain('Se registró el pago de USD 16.00 a Carla Ruiz.');
    expect(texto(f)).toContain('No hay comisiones pendientes');
    expect(texto(f)).toContain('Aún no se ha registrado ninguna liquidación.');
  });

  it('explica los rechazos de ms06 sin cerrar el cuadro', async () => {
    const f = await crear();
    await boton(f, 'Registrar pago');
    await teclear(f, 'liq-referencia', 'TRF-1');
    const casos: [string | undefined, number, string][] = [
      ['TOTAL_DESACTUALIZADO', 409, 'El total pendiente cambió'],
      ['REFERENCIA_REPETIDA', 409, 'con esa referencia'],
      ['SIN_COMISIONES_PENDIENTES', 409, 'ya no tiene comisiones pendientes'],
      ['DATOS_INVALIDOS', 422, 'Revise la fecha de pago'],
      [undefined, 503, 'No fue posible consultar las liquidaciones'],
    ];
    for (const [codigo, status, mensaje] of casos) {
      await boton(f, 'Confirmar pago');
      backend.expectOne(es(RUTA)).flush(codigo ? { codigo } : null, { status, statusText: 'X' });
      await asentar(f);
      expect(texto(f)).toContain(mensaje);
    }
  });

  it('pagina el historial, cambia la fecha de cierre y avisa si ms06 no responde', async () => {
    const f = TestBed.createComponent(Liquidaciones);
    f.detectChanges();
    backend.expectOne(es(`${RUTA}/pendientes`)).flush(null, { status: 503, statusText: 'NA' });
    backend
      .expectOne(es(RUTA))
      .flush({ contenido: [liquidacion], pagina: 0, tamano: 10, total: 25 });
    nombres();
    await asentar(f);
    expect(texto(f)).toContain('No fue posible consultar las liquidaciones');
    await boton(f, 'Ver comisiones');
    backend.expectOne(es(`${RUTA}/liq-1`)).flush(null, { status: 503, statusText: 'NA' });

    await boton(f, 'Siguiente');
    const s = backend.expectOne(es(RUTA));
    expect(s.request.params.get('pagina')).toBe('1');
    s.flush({ contenido: [], pagina: 1, tamano: 10, total: 25 });
    await asentar(f);
    await boton(f, 'Anterior');
    backend.expectOne(es(RUTA)).flush(null, { status: 503, statusText: 'NA' });

    await boton(f, 'Consultar');
    backend.expectOne(es(`${RUTA}/pendientes`)).flush(cierre());
    nombres();
    await asentar(f);
    expect(texto(f)).toContain('Carla Ruiz');
  });
});
