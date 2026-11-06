import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ComisionesAdmin } from '../administrador/comisiones';
import { Integraciones } from '../administrador/integraciones';
import { Pyg } from './pyg';

describe('PyG, comisiones e integraciones (UI-INV-15, UI-ADM-04, UI-ADM-08)', () => {
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('muestra la PyG realizada, no realizada y total del periodo', async () => {
    const fixture = TestBed.createComponent(Pyg);
    const peticion = backend.expectOne((r) => r.url === '/api/pyg');
    expect(peticion.request.params.get('desde')).toBeTruthy();
    peticion.flush({ desde: '', hasta: '', realizada: 70.4, noRealizada: -20 });
    await fixture.whenStable();
    const texto = (fixture.nativeElement as HTMLElement).textContent!;
    expect(texto).toContain('70,40');
    expect(texto).toContain('50,40');

    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>('.boton--primario')!
      .click();
    backend.expectOne((r) => r.url === '/api/pyg').flush(null, { status: 503, statusText: 'x' });
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('No se pudo consultar');
  });

  it('lista y cambia los parámetros de comisión', async () => {
    const fixture = TestBed.createComponent(ComisionesAdmin);
    backend.expectOne('/api/admin/comisiones/parametros').flush({
      comisiones: [{ mercadoCodigo: '*', porcentaje: 2, vigenteDesde: '2026-01-01T00:00:00Z' }],
      pctAccionesUd: 60,
      pctComisionista: 40,
    });
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Por defecto (*)');
    expect(el.textContent).toContain('60 % Acciones UD');

    const porcentaje = el.querySelector<HTMLInputElement>('#porcentaje')!;
    porcentaje.value = '1.5';
    porcentaje.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    el.querySelector<HTMLButtonElement>('.boton--primario')!.click();
    const put = backend.expectOne('/api/admin/comisiones/parametros');
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual({ mercadoCodigo: '*', porcentaje: 1.5, pctAccionesUd: null });
    put.flush({ comisiones: [], pctAccionesUd: 60, pctComisionista: 40 });
    await fixture.whenStable();
    expect(el.textContent).toContain('Parámetros actualizados');

    el.querySelector<HTMLButtonElement>('.boton--primario')!.click();
    backend
      .expectOne('/api/admin/comisiones/parametros')
      .flush(
        { detail: 'El porcentaje de comisión debe estar entre 0 y 10' },
        { status: 422, statusText: 'x' },
      );
    await fixture.whenStable();
    expect(el.textContent).toContain('entre 0 y 10');
  });

  it('muestra el estado de Alpaca sin credenciales', async () => {
    const fixture = TestBed.createComponent(Integraciones);
    backend.expectOne('/api/admin/broker/estado').flush({
      proveedor: 'Alpaca Broker API',
      entorno: 'sandbox',
      backend: 'alpaca',
      credencialesConfiguradas: true,
      conectado: true,
      latenciaMs: 180,
      detalle: 'ok',
      cuentas: { ACTIVA: 2 },
      ordenes: {},
      transferenciasPendientes: 1,
      consultadoEn: '',
    });
    backend
      .expectOne((r) => r.url === '/api/cotizaciones')
      .flush({
        cotizaciones: [
          { fuente: 'alpaca-iex', obtenidoEn: '2026-11-05T15:00:00Z', desactualizado: false },
        ],
      });
    await fixture.whenStable();
    const texto = (fixture.nativeElement as HTMLElement).textContent!;
    expect(texto).toContain('180 ms');
    expect(texto).toContain('Configuradas');
    expect(texto).toContain('ACTIVA: 2');
    expect(texto).toContain('alpaca-iex');
  });

  it('avisa si ms05 o ms03 no responden', async () => {
    const fixture = TestBed.createComponent(Integraciones);
    backend.expectOne('/api/admin/broker/estado').flush(null, { status: 503, statusText: 'x' });
    backend
      .expectOne((r) => r.url === '/api/cotizaciones')
      .flush(null, { status: 503, statusText: 'x' });
    await fixture.whenStable();
    const texto = (fixture.nativeElement as HTMLElement).textContent!;
    expect(texto).toContain('ms05 no respondió');
    expect(texto).toContain('Sin conexión');
  });
});
