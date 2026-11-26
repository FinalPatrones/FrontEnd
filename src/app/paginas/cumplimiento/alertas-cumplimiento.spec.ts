import { elegirPorNombre } from '../../pruebas/formularios';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Anomalia, PaginaAnomalias } from '../../core/anomalias';
import { AlertasCumplimiento } from './alertas-cumplimiento';

const USUARIO = '55555555-5555-4555-8555-555555555555';

function anomalia(extra: Partial<Anomalia> = {}): Anomalia {
  return {
    id: 'an-1',
    usuarioId: USUARIO,
    numeroDocumento: '1012345678',
    regla: 'RAFAGA_ORDENES',
    nombreRegla: 'Ráfaga de órdenes',
    detectadaEn: '2026-11-14T01:00:00Z',
    ventanaDesde: '2026-11-14T00:50:00Z',
    ventanaHasta: '2026-11-14T01:00:00Z',
    explicacion: 'Creó 12 órdenes en 10 minutos; el umbral es 10.',
    metricas: { ordenes: 12, umbral: 10 },
    parametros: {},
    eventoOrigen: 'e-1',
    eventoAnomalia: 'e-2',
    estado: 'NUEVA',
    notas: null,
    revisadaPor: null,
    revisadaEn: null,
    restriccion: {
      id: 'r-1',
      usuarioId: USUARIO,
      origen: 'AUTOMATICA',
      motivo: 'Automática',
      horas: 4,
      restringidaPor: null,
      restringidaEn: '2026-11-14T01:00:00Z',
      venceEn: '2026-11-14T05:00:00Z',
      vencida: false,
      vigente: true,
      eventoRestriccion: 'e-3',
      levantadaEn: null,
      levantadaPor: null,
      motivoLevantamiento: null,
      eventoLevantamiento: null,
    },
    ...extra,
  };
}

function pagina(alertas: Anomalia[], extra: Partial<PaginaAnomalias> = {}): PaginaAnomalias {
  return { alertas, total: alertas.length, pagina: 1, paginas: 1, nuevas: 1, ...extra };
}

describe('UI-OFC-01 · alertas de cumplimiento (S6-07, AUD-173)', () => {
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  const raiz = (f: ComponentFixture<AlertasCumplimiento>) => f.nativeElement as HTMLElement;
  const boton = (f: ComponentFixture<AlertasCumplimiento>, texto: string) =>
    [...raiz(f).querySelectorAll('button')].find((b) => b.textContent!.trim() === texto)!;

  async function listar(
    f: ComponentFixture<AlertasCumplimiento>,
    respuesta: object,
    verificar: (p: URLSearchParams) => void = () => undefined,
    estado = 200,
  ) {
    const peticion = backend.expectOne((r) => r.url === '/api/cumplimiento/alertas');
    verificar(new URLSearchParams(peticion.request.params.toString()));
    peticion.flush(respuesta, { status: estado, statusText: 'x' });
    await f.whenStable();
    f.detectChanges();
  }

  async function crear(respuesta: object = pagina([anomalia()])) {
    const f = TestBed.createComponent(AlertasCumplimiento);
    f.detectChanges();
    await listar(f, respuesta, (p) => expect(p.get('pagina')).toBe('1'));
    return f;
  }

  it('muestra las métricas con nombre, montos en USD y veces el promedio', async () => {
    const f = await crear(
      pagina([
        anomalia({
          metricas: { montoVentana: '29400.5', veces: 6.25, desconocida: 'x', vacia: null },
        }),
      ]),
    );
    boton(f, 'Revisar').click();
    f.detectChanges();
    await f.whenStable();
    const metricas = [...raiz(f).querySelectorAll('.metrica-alerta')].map((m) =>
      [...m.children].map((c) => c.textContent!.trim()).join(' '),
    );
    expect(metricas).toEqual([
      'desconocida x',
      'Monto en la ventana 29.400,50 USD',
      'vacia —',
      'Veces el promedio 6,3×',
    ]);
  });

  it('lista las anomalías con su explicación, la cédula y la restricción automática', async () => {
    const f = await crear();
    const t = raiz(f).textContent!;
    expect(t).toContain('Ráfaga de órdenes');
    expect(t).toContain('Creó 12 órdenes en 10 minutos');
    expect(t).toContain('restringieron sus operaciones por 4 h');
    expect(t).toContain('1 sin revisar');
    expect(t).toContain('Nueva');
    // S7-06: se muestra la cédula del usuario.
    expect(t).toContain('1012345678');
  });

  it('filtra (incluida la cédula) y pagina', async () => {
    const f = await crear(pagina([anomalia()], { paginas: 3, total: 50 }));
    elegirPorNombre(f, 'estado', 'CONFIRMADA');
    const usuario = raiz(f).querySelector('input[name=usuario]') as HTMLInputElement;
    usuario.value = USUARIO;
    usuario.dispatchEvent(new Event('input'));
    const cedula = raiz(f).querySelector('input[name=cedula]') as HTMLInputElement;
    cedula.value = '1012345678';
    cedula.dispatchEvent(new Event('input'));
    (raiz(f).querySelector('form.filtros') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await listar(f, pagina([anomalia()], { paginas: 3, total: 50 }), (p) => {
      expect(p.get('estado')).toBe('CONFIRMADA');
      expect(p.get('usuario')).toBe(USUARIO);
      expect(p.get('cedula')).toBe('1012345678');
      expect(p.has('regla')).toBe(false);
    });
    expect(raiz(f).textContent).toContain('Página 1 de 3');
    boton(f, '→').click();
    await listar(f, pagina([anomalia()], { paginas: 3, pagina: 2 }), (p) =>
      expect(p.get('pagina')).toBe('2'),
    );
    boton(f, '←').click();
    await listar(f, pagina([]), (p) => expect(p.get('pagina')).toBe('1'));
    expect(raiz(f).textContent).toContain('No hay anomalías');
  });

  it('el oficial la investiga y guarda estado y notas', async () => {
    const f = await crear();
    boton(f, 'Revisar').click();
    f.detectChanges();
    await f.whenStable();
    expect(raiz(f).textContent).toContain('Ventana analizada');
    expect(raiz(f).textContent).toContain('Órdenes');
    expect(raiz(f).textContent).toContain('Datos del análisis');
    const enlace = [...raiz(f).querySelectorAll('a')].find((a) =>
      a.textContent!.includes('Ver sus eventos'),
    )!;
    expect(enlace.getAttribute('href')).toBe(`/cumplimiento/busqueda?usuario=${USUARIO}`);
    const notas = raiz(f).querySelector('textarea') as HTMLTextAreaElement;
    notas.value = 'Revisar con riesgo';
    notas.dispatchEvent(new Event('input'));
    elegirPorNombre(f, 'estado-revision', 'CONFIRMADA');
    f.detectChanges();
    (raiz(f).querySelector('form.investigacion') as HTMLFormElement).dispatchEvent(
      new Event('submit'),
    );
    const patch = backend.expectOne('/api/cumplimiento/alertas/an-1');
    expect(patch.request.method).toBe('PATCH');
    expect(patch.request.body).toEqual({ estado: 'CONFIRMADA', notas: 'Revisar con riesgo' });
    patch.flush(anomalia({ estado: 'CONFIRMADA', notas: 'Revisar con riesgo' }));
    await f.whenStable();
    f.detectChanges();
    expect(raiz(f).textContent).toContain('Confirmada');
    expect(raiz(f).textContent).not.toContain('1 sin revisar');
    expect(raiz(f).querySelector('form.investigacion')).toBeNull();
  });

  it('explica cuando el administrador intenta investigar o los datos son inválidos', async () => {
    const f = await crear(pagina([anomalia({ estado: 'EN_INVESTIGACION', notas: 'x' })]));
    boton(f, 'Revisar').click();
    f.detectChanges();
    await f.whenStable();
    expect((raiz(f).querySelector('textarea') as HTMLTextAreaElement).value).toBe('x');
    const enviar = () =>
      (raiz(f).querySelector('form.investigacion') as HTMLFormElement).dispatchEvent(
        new Event('submit'),
      );
    enviar();
    backend.expectOne('/api/cumplimiento/alertas/an-1').flush({}, { status: 403, statusText: 'x' });
    await f.whenStable();
    f.detectChanges();
    expect(raiz(f).textContent).toContain('Solo el oficial de cumplimiento puede investigar');
    enviar();
    backend
      .expectOne('/api/cumplimiento/alertas/an-1')
      .flush({ campos: { notas: 'largo' } }, { status: 400, statusText: 'x' });
    await f.whenStable();
    f.detectChanges();
    expect(raiz(f).textContent).toContain('Revise el estado y las notas');
    enviar();
    backend.expectOne('/api/cumplimiento/alertas/an-1').flush({}, { status: 500, statusText: 'x' });
    await f.whenStable();
    f.detectChanges();
    expect(raiz(f).textContent).toContain('No se pudieron cargar');
    boton(f, 'Cerrar').click();
    f.detectChanges();
    expect(raiz(f).querySelector('form.investigacion')).toBeNull();
  });

  it('restricción ya levantada', async () => {
    const levantada = anomalia();
    levantada.restriccion = { ...levantada.restriccion!, vigente: false };
    const f = await crear(pagina([levantada]));
    expect(raiz(f).textContent).toContain('ya levantada');
  });

  it('errores al cargar', async () => {
    const f = TestBed.createComponent(AlertasCumplimiento);
    f.detectChanges();
    await listar(f, {}, undefined, 403);
    expect(raiz(f).textContent).toContain('Solo el oficial de cumplimiento o el administrador');
  });

  it('filtros inválidos', async () => {
    const f = TestBed.createComponent(AlertasCumplimiento);
    f.detectChanges();
    await listar(f, {}, undefined, 400);
    expect(raiz(f).textContent).toContain('Revise los filtros');
  });

  it('error general', async () => {
    const f = TestBed.createComponent(AlertasCumplimiento);
    f.detectChanges();
    await listar(f, {}, undefined, 500);
    expect(raiz(f).textContent).toContain('No se pudieron cargar las alertas');
  });
});
