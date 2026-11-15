import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ResumenFondo } from '../../core/fondo';
import { Sesion } from '../../core/sesion';
import { asentar, teclear } from '../../pruebas/asesoria';
import { boton, texto } from '../../pruebas/formularios';
import { tokenDePrueba } from '../../pruebas/tokens';
import { FondoAccionesUd } from './fondo';

const COMISIONISTA = '11111111-1111-4111-8111-111111111111';

function resumen(extra: Partial<ResumenFondo> = {}): ResumenFondo {
  return {
    saldo: 12.5,
    movimientosTotales: 2,
    periodo: {
      movimientos: 2,
      accionesUd: 12.5,
      comisiones: 20,
      comisionistas: 7.5,
      volumen: 1000,
      conComisionista: 1,
    },
    porMes: [
      { mes: '2026-10', movimientos: 1, accionesUd: 10, comisiones: 10 },
      { mes: '2026-11', movimientos: 1, accionesUd: 2.5, comisiones: 10 },
    ],
    consistente: true,
    problemas: [],
    ...extra,
  };
}

const movimiento = {
  id: 'f2',
  secuencia: 2,
  tipo: 'COMISION',
  monto: 2.5,
  saldo: 12.5,
  base: 500,
  porcentaje: 2,
  comisionTotal: 10,
  parteComisionista: 7.5,
  movimientoId: 'm2',
  ordenId: 'orden-2',
  usuarioId: 'u1',
  comisionistaId: COMISIONISTA,
  tipoMovimiento: 'COMPRA',
  ticker: 'AAPL',
  ocurridoEn: '2026-11-15T14:00:00Z',
};

describe('Fondo de Acciones UD (ms06)', () => {
  let backend: HttpTestingController;
  const ruta = (url: string) => (r: { url: string }) => r.url === url;

  function iniciar(rol: string) {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    backend = TestBed.inject(HttpTestingController);
    TestBed.inject(Sesion).iniciarConToken(tokenDePrueba({ sub: 'yo', roles: [rol] }));
  }

  afterEach(() => backend.verify());

  async function crear(r = resumen()): Promise<ComponentFixture<FondoAccionesUd>> {
    const f = TestBed.createComponent(FondoAccionesUd);
    f.detectChanges();
    backend.expectOne(ruta('/api/admin/comisiones/fondo')).flush(r);
    backend
      .expectOne(ruta('/api/admin/comisiones/fondo/movimientos'))
      .flush({ contenido: [movimiento], pagina: 0, tamano: 25, total: 30 });
    await asentar(f);
    return f;
  }

  it('el administrador ve saldo, totales, meses y el libro, con enlace a los parámetros', async () => {
    iniciar('ADMINISTRADOR');
    const f = await crear();
    const t = texto(f);
    expect(t).toContain('Libro consistente');
    expect(t).toContain('1 de 2 con comisionista');
    expect(t).toContain('2026-10');
    expect(t).toContain('orden-2');
    expect(t).toContain(`↳ ${COMISIONISTA}`);
    expect(t).toContain('Parámetros de comisión');
    const columnas = [...(f.nativeElement as HTMLElement).querySelectorAll('.columna')].map(
      (c) => (c as HTMLElement).style.height,
    );
    expect(columnas).toEqual(['100%', '25%']);
  });

  it('la junta ve el fondo sin el enlace de configuración y con diferencias', async () => {
    iniciar('JUNTA_DIRECTIVA');
    const f = await crear(resumen({ consistente: false, problemas: ['Saldo no cuadra'] }));
    expect(texto(f)).not.toContain('Parámetros de comisión');
    expect(texto(f)).toContain('Libro con diferencias');
    expect(texto(f)).toContain('Saldo no cuadra');
  });

  it('filtra por comisionista, pagina y descarga el CSV', async () => {
    iniciar('ADMINISTRADOR');
    const f = await crear();
    await teclear(f, 'fondo-comisionista', COMISIONISTA);
    await boton(f, 'Consultar');
    const r = backend.expectOne(ruta('/api/admin/comisiones/fondo'));
    expect(r.request.params.has('comisionista')).toBe(false);
    r.flush(resumen());
    const m = backend.expectOne(ruta('/api/admin/comisiones/fondo/movimientos'));
    expect(m.request.params.get('comisionista')).toBe(COMISIONISTA);
    m.flush({ contenido: [movimiento], pagina: 0, tamano: 25, total: 30 });
    await asentar(f);

    await boton(f, 'Siguiente');
    const p = backend.expectOne(ruta('/api/admin/comisiones/fondo/movimientos'));
    expect(p.request.params.get('pagina')).toBe('1');
    p.flush({ contenido: [], pagina: 1, tamano: 25, total: 30 });
    await asentar(f);
    expect(texto(f)).toContain('Sin movimientos en el periodo.');

    const crearUrl = vi.fn(() => 'blob:x');
    const revocar = vi.fn();
    Object.assign(URL, { createObjectURL: crearUrl, revokeObjectURL: revocar });
    const clic = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    await boton(f, 'Descargar CSV');
    const csv = backend.expectOne(ruta('/api/admin/comisiones/fondo/movimientos.csv'));
    expect(csv.request.responseType).toBe('blob');
    csv.flush(new Blob(['secuencia\n']));
    expect(clic).toHaveBeenCalled();
    expect(revocar).toHaveBeenCalledWith('blob:x');
    clic.mockRestore();
  });

  it('avisa si ms06 no responde', async () => {
    iniciar('ADMINISTRADOR');
    const f = TestBed.createComponent(FondoAccionesUd);
    f.detectChanges();
    backend
      .expectOne(ruta('/api/admin/comisiones/fondo'))
      .flush(null, { status: 503, statusText: 'NA' });
    backend
      .expectOne(ruta('/api/admin/comisiones/fondo/movimientos'))
      .flush(null, { status: 503, statusText: 'NA' });
    await asentar(f);
    expect(texto(f)).toContain('No se pudo consultar el fondo');
    await boton(f, 'Descargar CSV');
    backend
      .expectOne(ruta('/api/admin/comisiones/fondo/movimientos.csv'))
      .flush(new Blob(), { status: 503, statusText: 'NA' });
  });
});
