import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Restriccion } from '../../core/cumplimiento';
import { ActividadUsuario, METRICAS } from '../../core/reportes-auditoria';
import { Sesion } from '../../core/sesion';
import { asentar, teclear } from '../../pruebas/asesoria';
import { boton, texto } from '../../pruebas/formularios';
import { tokenDePrueba } from '../../pruebas/tokens';
import { FichaUsuario } from './ficha-usuario';

const USUARIO = '11111111-1111-4111-8111-111111111111';
const ACTIVIDAD = `/api/auditoria/usuarios/${USUARIO}/actividad`;

const restriccion: Restriccion = {
  id: 'r1',
  usuarioId: USUARIO,
  origen: 'MANUAL',
  motivo: 'Volumen atípico',
  horas: 4,
  restringidaPor: null,
  restringidaEn: '2026-11-27T15:00:00Z',
  venceEn: '2026-11-27T19:00:00Z',
  vencida: true,
  vigente: true,
  eventoRestriccion: 'e1',
  levantadaEn: null,
  levantadaPor: null,
  motivoLevantamiento: null,
  eventoLevantamiento: null,
};

function actividad(extra: Partial<ActividadUsuario> = {}): ActividadUsuario {
  const cero = Object.fromEntries(METRICAS.map((m) => [m, '0.00'])) as Record<
    (typeof METRICAS)[number],
    string
  >;
  return {
    usuarioId: USUARIO,
    numeroDocumento: '1012345678',
    periodo: { desde: '2026-10-29T00:00:00Z', hasta: '2026-11-28T00:00:00Z', dias: 30 },
    usuario: { ...cero, ordenes: 4, montoEjecutado: '30000.00', tickers: 2 },
    promedioPlataforma: { ...cero, ordenes: '1.67', montoEjecutado: '10333.33' },
    factores: {
      ...(Object.fromEntries(METRICAS.map((m) => [m, null])) as Record<
        (typeof METRICAS)[number],
        null
      >),
      ordenes: 2.4,
      montoEjecutado: 2.9,
      tickers: 1.2,
    },
    usuariosActivos: 3,
    serie: [
      {
        dia: '2026-11-26',
        ordenes: 1,
        ejecuciones: 1,
        montoEjecutado: '100.00',
        promedioOrdenesPlataforma: '0.50',
      },
      {
        dia: '2026-11-27',
        ordenes: 2,
        ejecuciones: 0,
        montoEjecutado: '0.00',
        promedioOrdenesPlataforma: '1.00',
      },
    ],
    tickers: [{ ticker: 'AAPL', operaciones: 6 }],
    ordenes: [
      {
        ordenId: 'aaaaaaaa-0000-4000-8000-000000000001',
        ticker: 'AAPL',
        estado: 'EN_REVISION',
        ultimoEvento: 'OrdenEstadoCambiado',
        actualizadaEn: '2026-11-27T15:00:00Z',
        eventos: 2,
        abierta: true,
      },
      {
        ordenId: 'bbbbbbbb-0000-4000-8000-000000000002',
        ticker: null,
        estado: null,
        ultimoEvento: 'OrdenCreada',
        actualizadaEn: '2026-11-27T14:00:00Z',
        eventos: 1,
        abierta: true,
      },
    ],
    ordenesAbiertas: 2,
    trazaParcial: false,
    anomalias: {
      total: 1,
      porEstado: { CONFIRMADA: 1 },
      recientes: [
        {
          id: 'a1',
          regla: 'ORDEN_MONTO_ELEVADO',
          nombreRegla: 'Orden de monto elevado',
          estado: 'CONFIRMADA',
          detectadaEn: '2026-11-27T15:00:00Z',
          explicacion: 'Orden por 10,000.00 USD',
        },
      ],
    },
    restriccion: null,
    casoFraude: null,
    ...extra,
  };
}

/** Clic en el botón cuyo texto es exactamente ese ("Levantar" ≠ "Levantar restricción"). */
async function exacto<T>(f: ComponentFixture<T>, etiqueta: string): Promise<void> {
  const b = [...(f.nativeElement as HTMLElement).querySelectorAll('button')].find(
    (x) => x.textContent?.trim() === etiqueta,
  ) as HTMLButtonElement;
  b.click();
  await f.whenStable();
}

describe('Ficha del usuario investigado (UI-OFC-03, ms09)', () => {
  let backend: HttpTestingController;
  const es = (url: string) => (r: { url: string }) => r.url === url;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    backend = TestBed.inject(HttpTestingController);
    TestBed.inject(Sesion).iniciarConToken(
      tokenDePrueba({ sub: 'oficial', roles: ['OFICIAL_CUMPLIMIENTO'] }),
    );
  });

  afterEach(() => backend.verify());

  async function crear(a = actividad()): Promise<ComponentFixture<FichaUsuario>> {
    const f = TestBed.createComponent(FichaUsuario);
    f.componentRef.setInput('id', USUARIO);
    f.detectChanges();
    const r = backend.expectOne(es(ACTIVIDAD));
    expect(r.request.params.get('dias')).toBe('30');
    r.flush(a);
    await asentar(f);
    return f;
  }

  it('compara con el promedio, resalta lo atípico y lista órdenes y anomalías', async () => {
    const f = await crear();
    const t = texto(f);
    expect(t).toContain('1012345678');
    expect(t).toContain('Activo');
    expect(t).toContain('(3 usuarios)');
    expect(t).toContain('2.9×');
    expect(t).toContain('2 sin terminar');
    expect(t).toContain('OrdenCreada');
    expect(t).toContain('Orden de monto elevado');
    expect(t).toContain('AAPL · 6');
    const resaltadas = [
      ...(f.nativeElement as HTMLElement).querySelectorAll('tr.resaltada[data-metrica]'),
    ].map((tr) => tr.getAttribute('data-metrica'));
    expect(resaltadas).toEqual(['ordenes', 'montoEjecutado']);
    const columnas = [...(f.nativeElement as HTMLElement).querySelectorAll('.columna')].map(
      (c) => (c as HTMLElement).style.height,
    );
    expect(columnas).toEqual(['50%', '100%']);

    await boton(f, 'Últimos 7 días');
    const r = backend.expectOne(es(ACTIVIDAD));
    expect(r.request.params.get('dias')).toBe('7');
    r.flush(
      actividad({
        trazaParcial: true,
        ordenes: null,
        ordenesAbiertas: null,
        anomalias: { total: 0, porEstado: {}, recientes: [] },
      }),
    );
    await asentar(f);
    expect(texto(f)).toContain('El registro de auditoría no respondió');
    expect(texto(f)).toContain('No se detectaron anomalías');
  });

  it('restringe manualmente con motivo y horas', async () => {
    const f = await crear();
    await boton(f, 'Restringir manualmente');
    await asentar(f);
    const confirmar = () =>
      [...(f.nativeElement as HTMLElement).querySelectorAll('button')].find(
        (b) => b.textContent?.trim() === 'Restringir',
      ) as HTMLButtonElement;
    expect(confirmar().disabled).toBe(true);
    await teclear(f, 'ficha-motivo', 'Volumen fuera de lo normal');
    await teclear(f, 'ficha-horas', '30');
    expect(confirmar().disabled).toBe(true);
    await teclear(f, 'ficha-horas', '6');
    expect(confirmar().disabled).toBe(false);
    confirmar().click();
    const r = backend.expectOne(es(`/api/cumplimiento/usuarios/${USUARIO}/restringir`));
    expect(r.request.body).toEqual({ motivo: 'Volumen fuera de lo normal', horas: 6 });
    r.flush(restriccion);
    backend.expectOne(es(ACTIVIDAD)).flush(actividad({ restriccion }));
    await asentar(f);
    expect(texto(f)).toContain('Usuario restringido');
    expect(texto(f)).toContain('Operaciones restringidas');
    expect(texto(f)).toContain('vencida');
  });

  it('levanta la restricción (justificación opcional) y muestra el error de ms09', async () => {
    const f = await crear(
      actividad({
        restriccion,
        casoFraude: {
          id: 'c1',
          numero: 7,
          estado: 'ABIERTO',
          activo: true,
          abiertoEn: '2026-11-27T15:00:00Z',
        },
      }),
    );
    expect(texto(f)).toContain('Caso 7 · ABIERTO');
    expect(texto(f)).not.toContain('Abrir investigación');
    await boton(f, 'Levantar restricción');
    await asentar(f);
    await exacto(f, 'Levantar');
    const r = backend.expectOne(es(`/api/cumplimiento/usuarios/${USUARIO}/levantar-restriccion`));
    expect(r.request.body).toEqual({});
    r.flush({ error: 'SIN_PERMISO' }, { status: 403, statusText: 'F' });
    await asentar(f);
    expect(texto(f)).not.toContain('Restricción levantada');

    await teclear(f, 'ficha-motivo', 'Revisado');
    await exacto(f, 'Levantar');
    backend
      .expectOne(es(`/api/cumplimiento/usuarios/${USUARIO}/levantar-restriccion`))
      .flush({ usuarioId: USUARIO, eventId: 'e', levantadaEn: '', restriccion: null });
    backend.expectOne(es(ACTIVIDAD)).flush(actividad());
    await asentar(f);
    expect(texto(f)).toContain('Restricción levantada');
  });

  it('abre una investigación y avisa si ms09 no responde', async () => {
    const f = await crear();
    await boton(f, 'Abrir investigación');
    await asentar(f);
    await teclear(f, 'ficha-motivo', 'Órdenes muy grandes');
    await boton(f, 'Cancelar');
    await asentar(f);
    await boton(f, 'Abrir investigación');
    await asentar(f);
    await teclear(f, 'ficha-motivo', 'Órdenes muy grandes');
    await boton(f, 'Abrir caso');
    const r = backend.expectOne(es('/api/cumplimiento/casos-fraude'));
    expect(r.request.body.usuarioId).toBe(USUARIO);
    r.flush(null, { status: 409, statusText: 'E' });
    await asentar(f);
    expect(texto(f)).toContain('No fue posible completar la acción');

    await boton(f, 'Últimos 90 días');
    backend.expectOne(es(ACTIVIDAD)).flush(null, { status: 503, statusText: 'NA' });
    await asentar(f);
    expect(texto(f)).toContain('No fue posible consultar la actividad del usuario.');
  });
});
