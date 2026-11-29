import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ComisionesComisionista } from '../../core/asesoria';
import { Sesion } from '../../core/sesion';
import { ID_CLIENTE, ID_COMISIONISTA, asentar } from '../../pruebas/asesoria';
import { texto } from '../../pruebas/formularios';
import { tokenDePrueba } from '../../pruebas/tokens';
import { ComisionesComisionistaPagina, comisionesCsv, inicioDeMes } from './comisiones';
import { tieneDatosComisiones } from './comisiones-pdf';

const URL = '/api/asesoria/comisiones';

function datos(extra: Partial<ComisionesComisionista> = {}): ComisionesComisionista {
  return {
    desde: '2026-11-01',
    hasta: null,
    truncado: false,
    total: {
      ordenes: 2,
      cobradas: 1,
      comisionTotal: '60.00',
      parteComisionista: '24.00',
      porLiquidar: '24.00',
      liquidado: '0.00',
    },
    porCliente: [
      {
        clienteId: ID_CLIENTE,
        clienteNombre: 'Carlos Cliente',
        ordenes: 2,
        cobradas: 1,
        comisionTotal: '60.00',
        parteComisionista: '24.00',
      },
    ],
    porMes: [
      {
        periodo: '2026-11',
        ordenes: 2,
        cobradas: 1,
        comisionTotal: '60.00',
        parteComisionista: '24.00',
      },
    ],
    ordenes: [
      {
        ordenId: 'o1',
        clienteId: ID_CLIENTE,
        clienteNombre: 'Carlos Cliente',
        ticker: 'AAPL',
        lado: 'COMPRA',
        cantidad: 10,
        origen: 'REVISION',
        firmadaEn: '2026-11-15T14:00:00Z',
        comision: {
          base: '3000.00',
          porcentaje: '2.00',
          total: '60.00',
          parteAccionesUd: '36.00',
          parteComisionista: '24.00',
        },
        liquidacion: 'POR_LIQUIDAR',
      },
    ],
    ...extra,
  };
}

const vacio: ComisionesComisionista = {
  desde: '2026-11-01',
  hasta: null,
  truncado: false,
  total: {
    ordenes: 0,
    cobradas: 0,
    comisionTotal: '0.00',
    parteComisionista: '0.00',
    porLiquidar: '0.00',
    liquidado: '0.00',
  },
  porCliente: [],
  porMes: [],
  ordenes: [],
};

describe('UI-COM-06 · reporte del comisionista (HU-56)', () => {
  let backend: HttpTestingController;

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

  async function crear(
    respuesta = datos(),
  ): Promise<ComponentFixture<ComisionesComisionistaPagina>> {
    const f = TestBed.createComponent(ComisionesComisionistaPagina);
    f.detectChanges();
    backend.expectOne((r) => r.url === URL).flush(respuesta);
    await asentar(f);
    return f;
  }

  function botonPdf(f: ComponentFixture<ComisionesComisionistaPagina>): HTMLButtonElement {
    return (f.nativeElement as HTMLElement).querySelector(
      '[data-prueba="descargar-pdf"]',
    ) as HTMLButtonElement;
  }

  it('muestra el resumen, los desgloses y el detalle por orden', async () => {
    const f = await crear();
    const t = texto(f);
    expect(t).toContain('Mis comisiones');
    expect(t).toContain('Carlos Cliente');
    expect(t).toContain('USD 24,00'); // parte del comisionista (locale es-CO: coma decimal)
    expect(t).toContain('2026-11'); // por mes
    expect(t).toContain('1 / 2'); // cobradas / órdenes
  });

  it('muestra lo pagado por el administrador y enlaza a Mis liquidaciones (HU-66)', async () => {
    const base = datos();
    const f = await crear({
      ...base,
      total: { ...base.total, porLiquidar: '0.00', liquidado: '24.00' },
      ordenes: base.ordenes.map((o) => ({
        ...o,
        comision: o.comision && { ...o.comision, parteLiquidada: '24.00', liquidacionId: 'liq-1' },
        liquidacion: 'LIQUIDADA' as const,
      })),
    });
    const t = texto(f);
    expect(t).toContain('Pagada');
    expect(t).toContain('Lo liquidado es lo que Acciones UD ya le pagó');
    const enlace = (f.nativeElement as HTMLElement).querySelector(
      'a[href="/asesor/liquidaciones"]',
    );
    expect(enlace?.textContent?.trim()).toBe('Ver mis liquidaciones');
  });

  it('habilita el botón de PDF cuando hay órdenes y lo deshabilita si no las hay', async () => {
    const f = await crear();
    expect(botonPdf(f).disabled).toBe(false);

    const vacioFx = await crear(vacio);
    expect(botonPdf(vacioFx).disabled).toBe(true);
    expect(texto(vacioFx)).toContain('No hay órdenes en el periodo.');
  });

  it('arma el CSV por orden con su encabezado (función existente, intacta)', () => {
    const csv = comisionesCsv(datos(), [
      'Fecha',
      'Cliente',
      'Orden',
      'Ticker',
      'Lado',
      'Cantidad',
      'Origen',
      'Base',
      'Comisión',
      'Para usted',
      'Estado',
    ]);
    const lineas = csv.split('\n');
    expect(lineas[0]).toBe(
      'Fecha,Cliente,Orden,Ticker,Lado,Cantidad,Origen,Base,Comisión,Para usted,Estado',
    );
    expect(lineas[1]).toContain('Carlos Cliente');
    expect(lineas[1]).toContain('AAPL');
    expect(lineas[1]).toContain('24.00');
    expect(lineas[1]).toContain('POR_LIQUIDAR');
  });

  it('solo considera con datos un reporte que tenga órdenes', () => {
    expect(tieneDatosComisiones(datos())).toBe(true);
    expect(tieneDatosComisiones(vacio)).toBe(false);
    // Aunque no vengan filas de detalle, el total de órdenes basta para informar.
    expect(tieneDatosComisiones({ ...vacio, total: { ...vacio.total, ordenes: 3 } })).toBe(true);
  });

  it('el periodo por defecto arranca el primer día del mes', () => {
    expect(inicioDeMes(new Date('2026-11-15T10:00:00'))).toBe('2026-11-01');
    expect(inicioDeMes(new Date('2026-03-02T00:00:00'))).toBe('2026-03-01');
  });
});
