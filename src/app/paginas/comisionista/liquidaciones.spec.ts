import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import {
  ClienteComision,
  DetalleLiquidacionPropia,
  LiquidacionPropia,
  PendientePropio,
} from '../../core/liquidaciones';
import { Sesion } from '../../core/sesion';
import { ID_CLIENTE, ID_COMISIONISTA, asentar } from '../../pruebas/asesoria';
import { boton, texto } from '../../pruebas/formularios';
import { tokenDePrueba } from '../../pruebas/tokens';
import { MisLiquidaciones } from './liquidaciones';

const RUTA = '/api/comisionistas/me/liquidaciones';
const ANTIGUO = '77777777-7777-4777-8777-777777777777';

const clientes: ClienteComision[] = [
  {
    clienteId: ID_CLIENTE,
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
  {
    clienteId: ANTIGUO,
    total: 4,
    comisiones: 1,
    ordenes: [
      {
        ordenId: null,
        ticker: null,
        tipoMovimiento: 'VENTA',
        ultimaEjecucion: '2026-11-11T15:00:00Z',
        ejecuciones: 1,
        base: 500,
        porcentaje: 2,
        comision: 10,
        parteComisionista: 4,
      },
    ],
  },
];

function pendiente(extra: Partial<PendientePropio> = {}): PendientePropio {
  return {
    hasta: '2026-11-28',
    total: 20,
    comisiones: 3,
    primeraComision: '2026-11-11T15:00:00Z',
    ultimaComision: '2026-11-12T15:00:00Z',
    clientes,
    ...extra,
  };
}

const pago: LiquidacionPropia = {
  id: 'liq-1',
  periodoDesde: '2026-10-01',
  periodoHasta: '2026-10-31',
  total: 30,
  comisiones: 3,
  fechaPago: '2026-11-01',
  referencia: 'TRF-OCT',
  notas: 'Pago de octubre',
  liquidadaEn: '2026-11-01T15:00:00Z',
};

const detalle: DetalleLiquidacionPropia = { liquidacion: pago, clientes: [clientes[0]] };

describe('Mis liquidaciones del comisionista (UI-COM-07, ms06)', () => {
  let backend: HttpTestingController;
  const es = (url: string) => (r: { url: string }) => r.url === url;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    backend = TestBed.inject(HttpTestingController);
    TestBed.inject(Sesion).iniciarConToken(
      tokenDePrueba({ sub: ID_COMISIONISTA, roles: ['COMISIONISTA'] }),
    );
  });

  afterEach(() => backend.verify());

  function clientesVigentes(): void {
    backend.expectOne(es('/api/asesoria/clientes')).flush({
      clientes: [
        { inversionistaId: ID_CLIENTE, clienteNombre: 'Carlos Cliente' },
        { inversionistaId: 'otro', clienteNombre: null },
      ],
    });
  }

  async function crear(
    p: PendientePropio = pendiente(),
    total = 1,
  ): Promise<ComponentFixture<MisLiquidaciones>> {
    const f = TestBed.createComponent(MisLiquidaciones);
    f.detectChanges();
    clientesVigentes();
    backend.expectOne(es(`${RUTA}/pendiente`)).flush(p);
    const h = backend.expectOne(es(RUTA));
    expect(h.request.params.get('pagina')).toBe('0');
    expect(h.request.params.get('tamano')).toBe('10');
    h.flush({ contenido: total ? [pago] : [], pagina: 0, tamano: 10, total });
    await asentar(f);
    return f;
  }

  it('muestra lo pendiente por cliente y orden, y los pagos recibidos', async () => {
    const f = await crear();
    const t = texto(f);
    expect(t).toContain('Pendiente de pago');
    expect(t).toContain('Comisiones cobradas hasta el 2026-11-28');
    expect(t).toContain('Carlos Cliente');
    expect(t).toContain('77777777…');
    expect(t).toContain('2 ejecuciones');
    expect(t).toContain('TRF-OCT');
    expect(t).toContain('Pago de octubre');
    expect(t).toContain('2026-10-01 – 2026-10-31');
    expect(t).toContain('Último: 2026-11-01');
    expect(t).not.toContain('Registrada por');

    await boton(f, 'Ver comisiones');
    backend.expectOne(es(`${RUTA}/liq-1`)).flush(detalle);
    await asentar(f);
    expect(texto(f)).toContain('Pago registrado el');
    await boton(f, 'Ocultar');
    await asentar(f);
    expect(texto(f)).not.toContain('Pago registrado el');
  });

  it('sin pendientes ni pagos lo dice, y pagina el historial', async () => {
    const f = await crear(
      pendiente({
        total: 0,
        comisiones: 0,
        primeraComision: null,
        ultimaComision: null,
        clientes: [],
      }),
      0,
    );
    expect(texto(f)).toContain('No tiene comisiones pendientes de pago.');
    expect(texto(f)).toContain('Aún no ha recibido ningún pago de comisiones.');

    const g = TestBed.createComponent(MisLiquidaciones);
    g.detectChanges();
    backend.expectOne(es('/api/asesoria/clientes')).flush(null, { status: 503, statusText: 'NA' });
    backend.expectOne(es(`${RUTA}/pendiente`)).flush(pendiente());
    backend.expectOne(es(RUTA)).flush({ contenido: [pago], pagina: 0, tamano: 10, total: 25 });
    await asentar(g);
    expect(texto(g)).toContain(`${ID_CLIENTE.slice(0, 8)}…`);
    await boton(g, 'Siguiente');
    const s = backend.expectOne(es(RUTA));
    expect(s.request.params.get('pagina')).toBe('1');
    s.flush({ contenido: [], pagina: 1, tamano: 10, total: 25 });
    await asentar(g);
    await boton(g, 'Anterior');
    backend.expectOne(es(RUTA)).flush({ contenido: [pago], pagina: 0, tamano: 10, total: 25 });
    await asentar(g);
  });

  it('avisa si ms06 no responde', async () => {
    const f = TestBed.createComponent(MisLiquidaciones);
    f.detectChanges();
    clientesVigentes();
    backend.expectOne(es(`${RUTA}/pendiente`)).flush(null, { status: 503, statusText: 'NA' });
    backend.expectOne(es(RUTA)).flush({ contenido: [pago], pagina: 0, tamano: 10, total: 1 });
    await asentar(f);
    expect(texto(f)).toContain('No fue posible consultar las liquidaciones');
    await boton(f, 'Ver comisiones');
    backend.expectOne(es(`${RUTA}/liq-1`)).flush(null, { status: 404, statusText: 'NF' });
    await asentar(f);

    const g = TestBed.createComponent(MisLiquidaciones);
    g.detectChanges();
    clientesVigentes();
    backend.expectOne(es(`${RUTA}/pendiente`)).flush(pendiente());
    backend.expectOne(es(RUTA)).flush(null, { status: 503, statusText: 'NA' });
    await asentar(g);
    expect(texto(g)).toContain('No fue posible consultar las liquidaciones');
  });
});
