import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { ComisionesComisionista, SolicitudRevision } from '../../core/asesoria';
import { Sesion } from '../../core/sesion';
import { ID_CLIENTE, ID_COMISIONISTA, asentar, asociacion, teclear } from '../../pruebas/asesoria';
import { boton, texto } from '../../pruebas/formularios';
import { tokenDePrueba } from '../../pruebas/tokens';
import { NotificacionesAdmin } from '../administrador/notificaciones-admin';
import { MiComisionista } from '../inversionista/mi-comisionista';
import { Operar } from '../inversionista/operar';
import { PerfilInversionPagina, erroresPerfil } from '../inversionista/perfil-inversion';
import {
  COLUMNAS_CSV,
  ComisionesComisionistaPagina,
  comisionesCsv,
  inicioDeMes,
} from './comisiones';
import { FichaCliente } from './ficha-cliente';
import { RevisionComisionista, horasRestantes, repartoEstimado } from './revision';

function solicitud(extra: Partial<SolicitudRevision> = {}): SolicitudRevision {
  return {
    id: 's1',
    asociacionId: 'a1',
    inversionistaId: ID_CLIENTE,
    comisionistaId: ID_COMISIONISTA,
    ticker: 'AAPL',
    mercadoCodigo: 'NASDAQ',
    lado: 'COMPRA',
    tipo: 'LIMIT',
    cantidad: 5,
    precioLimite: '190.50',
    precioStop: null,
    totalEstimado: '1000.00',
    nota: 'Antes de resultados',
    estado: 'PENDIENTE',
    creadaEn: '2026-11-25T13:00:00Z',
    venceEn: new Date(Date.now() + 5 * 3_600_000).toISOString(),
    respondidaEn: null,
    motivoRechazo: null,
    ordenId: null,
    clienteNombre: 'Carlos Cliente',
    ...extra,
  };
}

function comisiones(): ComisionesComisionista {
  const resumen = { ordenes: 2, cobradas: 1, comisionTotal: '5.00', parteComisionista: '2.00' };
  return {
    desde: '2026-11-01',
    hasta: null,
    truncado: false,
    total: { ...resumen, porLiquidar: '2.00', liquidado: '0.00' },
    porCliente: [{ ...resumen, clienteId: ID_CLIENTE, clienteNombre: 'Carlos, "el" Cliente' }],
    porMes: [{ ...resumen, periodo: '2026-11' }],
    ordenes: [
      {
        ordenId: 'o1',
        clienteId: ID_CLIENTE,
        clienteNombre: 'Carlos, "el" Cliente',
        ticker: 'MSFT',
        lado: 'COMPRA',
        cantidad: 2,
        origen: 'REVISION',
        firmadaEn: '2026-11-20T15:00:00Z',
        comision: {
          base: '250.00',
          porcentaje: '2.00',
          total: '5.00',
          parteAccionesUd: '3.00',
          parteComisionista: '2.00',
        },
        liquidacion: 'POR_LIQUIDAR',
      },
      {
        ordenId: 'o2',
        clienteId: ID_CLIENTE,
        clienteNombre: null,
        ticker: 'AAPL',
        lado: 'VENTA',
        cantidad: 1,
        origen: 'MANDATO',
        firmadaEn: '2026-11-21T15:00:00Z',
        comision: null,
        liquidacion: 'SIN_COBRO',
      },
    ],
  };
}

describe('Pantallas del inventario que faltaban (UI-COM-03, UI-COM-06, UI-INV-24, UI-OFC-06)', () => {
  let backend: HttpTestingController;

  function entrarComo(rol: string, sub: string): void {
    TestBed.inject(Sesion).iniciarConToken(tokenDePrueba({ sub, roles: [rol] }));
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  /** Planes, órdenes y bitácora de ms12 (vacíos) y lo que no es de estas pruebas (503). */
  function responderDetalle(): void {
    backend
      .match((r) => /\/api\/asesoria\/(planes|ordenes|bitacora)$/.test(r.url))
      .forEach((r) => {
        const clave = r.request.url.split('/').pop()!;
        r.flush({ [clave]: [] });
      });
    backend
      .match((r) => r.url === '/api/mercados' || r.url.startsWith('/api/cotizaciones'))
      .forEach((r) => r.flush(null, { status: 503, statusText: 'x' }));
  }

  describe('funciones', () => {
    it('reparto estimado 2 % con 40/60 y horas que faltan', () => {
      const r = repartoEstimado('1000.00');
      expect(r.comision).toBeCloseTo(20);
      expect(r.comisionista).toBeCloseTo(8);
      expect(r.plataforma).toBeCloseTo(12);
      const ahora = Date.parse('2026-11-25T10:00:00Z');
      expect(horasRestantes('2026-11-25T12:30:00Z', ahora)).toBe(3);
      expect(horasRestantes('2026-11-25T09:00:00Z', ahora)).toBe(0);
    });

    it('CSV con encabezados y comillas donde hace falta', () => {
      const csv = comisionesCsv(comisiones(), [...COLUMNAS_CSV]).split('\n');
      expect(csv[0]).toBe(COLUMNAS_CSV.join(','));
      expect(csv[1]).toContain('"Carlos, ""el"" Cliente"');
      expect(csv[1]).toContain('REVISION');
      expect(csv[1].endsWith('5.00,2.00,POR_LIQUIDAR')).toBe(true);
      expect(csv[2]).toContain(ID_CLIENTE);
      expect(csv[2].endsWith(',,,SIN_COBRO')).toBe(true);
      expect(inicioDeMes(new Date(2026, 10, 25))).toBe('2026-11-01');
    });

    it('valida el perfil de inversión como ms12', () => {
      expect(
        erroresPerfil({ objetivos: ['Jubilación'], toleranciaPerdida: 10, notas: '' }),
      ).toEqual({});
      expect(
        Object.keys(
          erroresPerfil({ objetivos: [' '], toleranciaPerdida: 101, notas: 'x'.repeat(1001) }),
        ),
      ).toEqual(['objetivos', 'toleranciaPerdida', 'notas']);
      expect(
        erroresPerfil({ objetivos: ['x'.repeat(121)], toleranciaPerdida: 1.5, notas: '' }),
      ).toEqual({
        objetivos: 'perfilInversion.errObjetivoLargo',
        toleranciaPerdida: 'perfilInversion.errTolerancia',
      });
      // Ingresos (USD, hasta 2 decimales) y dependientes (entero de 0 a 30).
      const base = { objetivos: ['Crecer'], toleranciaPerdida: 10, notas: '' };
      expect(erroresPerfil({ ...base, ingresoMensualUsd: '3000.50', dependientes: '0' })).toEqual(
        {},
      );
      expect(erroresPerfil({ ...base, ingresoMensualUsd: '', dependientes: '31' })).toEqual({
        ingresoMensualUsd: 'perfilInversion.errIngreso',
        dependientes: 'perfilInversion.errDependientes',
      });
      expect(
        Object.keys(erroresPerfil({ ...base, ingresoMensualUsd: '1.234', dependientes: '1.5' })),
      ).toEqual(['ingresoMensualUsd', 'dependientes']);
    });
  });

  describe('UI-COM-03 · órdenes por revisar', () => {
    beforeEach(() => entrarComo('COMISIONISTA', ID_COMISIONISTA));

    async function abrir(lista: SolicitudRevision[] = [solicitud()]) {
      const f = TestBed.createComponent(RevisionComisionista);
      f.detectChanges();
      backend
        .expectOne(
          (r) => r.url === '/api/asesoria/solicitudes' && r.params.get('estado') === 'PENDIENTE',
        )
        .flush({ solicitudes: lista });
      await asentar(f);
      return f;
    }

    it('muestra la cola con el desglose 60/40, la nota y el plazo', async () => {
      const f = await abrir();
      const t = texto(f);
      expect(t).toContain('Carlos Cliente');
      expect(t).toContain('Compra de 5 AAPL');
      expect(t).toContain('Antes de resultados');
      expect(t).toContain('vence en 5 h');
      expect(t).toContain('Para usted (40 %)');
      expect(t).toMatch(/≈ USD 8[.,]00/);
    });

    it('firma la orden y recarga la cola', async () => {
      const f = await abrir();
      await boton(f, 'Firmar y enviar');
      const firma = backend.expectOne('/api/asesoria/solicitudes/s1/firmar');
      expect(firma.request.method).toBe('POST');
      firma.flush(solicitud({ estado: 'FIRMADA', ordenId: 'o9' }));
      backend.expectOne((r) => r.url === '/api/asesoria/solicitudes').flush({ solicitudes: [] });
      await asentar(f);
      expect(texto(f)).toContain('Firmó la orden de 5 AAPL');
      expect(texto(f)).toContain('No hay órdenes en este estado.');
    });

    it('el rechazo exige justificación y la envía', async () => {
      const f = await abrir();
      await boton(f, 'Rechazar');
      await asentar(f);
      await boton(f, 'Rechazar orden');
      await asentar(f);
      expect(texto(f)).toContain('Escriba al menos 3 caracteres.');
      await teclear(f, 'motivo-s1', 'Precio muy lejos del mercado');
      await boton(f, 'Rechazar orden');
      const rechazo = backend.expectOne('/api/asesoria/solicitudes/s1/rechazar');
      expect(rechazo.request.body).toEqual({ motivo: 'Precio muy lejos del mercado' });
      rechazo.flush(solicitud({ estado: 'RECHAZADA' }));
      backend.expectOne((r) => r.url === '/api/asesoria/solicitudes').flush({ solicitudes: [] });
      await asentar(f);
      expect(texto(f)).toContain('Rechazó la orden');
    });

    it('muestra el error de ms12 si ya no está pendiente', async () => {
      const f = await abrir();
      await boton(f, 'Firmar y enviar');
      backend
        .expectOne('/api/asesoria/solicitudes/s1/firmar')
        .flush(
          { error: 'REVISION_RESPONDIDA', mensaje: 'La orden ya no está pendiente de revisión' },
          { status: 409, statusText: 'Conflict' },
        );
      backend.expectOne((r) => r.url === '/api/asesoria/solicitudes').flush({ solicitudes: [] });
      await asentar(f);
      expect(texto(f)).toContain('La orden ya no está pendiente de revisión');
    });
  });

  describe('UI-COM-06 · mis comisiones', () => {
    beforeEach(() => entrarComo('COMISIONISTA', ID_COMISIONISTA));

    it('resume por cliente y mes, y descarga el CSV', async () => {
      const crear = vi.fn(() => 'blob:csv');
      Object.assign(URL, { createObjectURL: crear, revokeObjectURL: vi.fn() });
      const f = TestBed.createComponent(ComisionesComisionistaPagina);
      f.detectChanges();
      const r = backend.expectOne((q) => q.url === '/api/asesoria/comisiones');
      expect(r.request.params.get('desde')).toBe(inicioDeMes());
      expect(r.request.params.has('hasta')).toBe(false);
      r.flush(comisiones());
      await asentar(f);
      const t = texto(f);
      expect(t).toContain('Por liquidar');
      expect(t).toContain('1 / 2');
      expect(t).toContain('2026-11');
      expect(t).toContain('Revisada por el comisionista');
      expect(t).toContain('Sin cobro aún');
      await boton(f, 'Descargar CSV');
      expect(crear).toHaveBeenCalledOnce();
    });

    it('muestra el error de ms12', async () => {
      const f = TestBed.createComponent(ComisionesComisionistaPagina);
      f.detectChanges();
      backend
        .expectOne((q) => q.url === '/api/asesoria/comisiones')
        .flush(
          { error: 'DATOS_INVALIDOS', mensaje: 'desde es posterior a hasta' },
          { status: 400, statusText: 'Bad Request' },
        );
      await asentar(f);
      expect(texto(f)).toContain('desde es posterior a hasta');
    });
  });

  describe('UI-INV-24 · perfil de inversión', () => {
    beforeEach(() => entrarComo('INVERSIONISTA', ID_CLIENTE));

    it('carga la versión vigente, valida y guarda una nueva', async () => {
      const f = TestBed.createComponent(PerfilInversionPagina);
      f.detectChanges();
      // Versión anterior al modelo ponderado: el nivel lo eligió el cliente.
      const v1 = {
        version: 1,
        nivelRiesgo: 'CONSERVADOR' as const,
        horizonte: 'LARGO' as const,
        objetivos: ['Jubilación'],
        toleranciaPerdida: 5,
        notas: null,
        ingresoMensualUsd: null,
        dependientes: null,
        dependientesConfirmados: null,
        evaluacion: null,
        creadoEn: '2026-11-20T10:00:00Z',
      };
      backend
        .expectOne('/api/asesoria/perfil-inversion')
        .flush({ actual: v1, historial: [v1], salarioMinimoUsd: '560.10' });
      await asentar(f);
      expect(texto(f)).toContain('Historial de versiones');
      expect(texto(f)).toContain('v1');
      // Ya no se elige el nivel: se calcula con ingresos y dependientes.
      expect(
        (f.nativeElement as HTMLElement).querySelector('input[name="nivelRiesgo"]'),
      ).toBeNull();
      expect(texto(f)).toContain('Escriba sus ingresos y sus dependientes económicos');

      await teclear(f, 'tolerancia', '150');
      await boton(f, 'Guardar versión nueva');
      await asentar(f);
      expect(texto(f)).toContain('Un porcentaje entero de 0 a 100.');
      expect(texto(f)).toContain('Un monto en USD de 0 a 100.000.000');
      expect(texto(f)).toContain('Un número entero de 0 a 30.');

      // 3.000 USD ≈ 5,36 salarios mínimos (Medio) y 1 dependiente (Medio) → Medio.
      await teclear(f, 'tolerancia', '20');
      await teclear(f, 'ingreso', '3000');
      await teclear(f, 'dependientes', '1');
      const resultado = () =>
        (f.nativeElement as HTMLElement).querySelector('[data-resultado]')!.textContent!;
      expect(resultado()).toContain('Medio');
      expect(resultado()).toContain('5.36 salarios mínimos');
      expect(resultado()).toContain('Ingresos (60 %)');
      expect(resultado()).toContain('Dependientes económicos (40 %)');
      // Sin dependientes y más de 10 salarios mínimos → Alto.
      await teclear(f, 'ingreso', '7000');
      await teclear(f, 'dependientes', '0');
      expect(resultado()).toContain('Alto');
      expect(resultado()).toContain('puntaje 3.0 de 3');

      await boton(f, 'Agregar objetivo');
      await asentar(f);
      await teclear(f, 'objetivo-1', 'Comprar vivienda');
      await boton(f, 'Guardar versión nueva');
      const put = backend.expectOne('/api/asesoria/perfil-inversion');
      expect(put.request.method).toBe('PUT');
      expect(put.request.body).toEqual({
        ingresoMensualUsd: '7000',
        dependientes: 0,
        horizonte: 'LARGO',
        objetivos: ['Jubilación', 'Comprar vivienda'],
        toleranciaPerdida: 20,
        notas: null,
      });
      const v2 = {
        ...v1,
        ...put.request.body,
        ingresoMensualUsd: '7000.00',
        nivelRiesgo: 'AGRESIVO' as const,
        version: 2,
      };
      put.flush({ actual: v2, historial: [v2, v1], salarioMinimoUsd: '560.10' });
      await asentar(f);
      expect(texto(f)).toContain('Perfil guardado como una versión nueva.');
      expect(texto(f)).toContain('v2');
      expect(texto(f)).toContain('pendientes de confirmación por su comisionista');
      // Los datos quedan precargados para la siguiente versión.
      expect(
        (f.nativeElement as HTMLElement).querySelector<HTMLInputElement>('#ingreso')!.value,
      ).toBe('7000');
      expect(texto(f)).toContain('Puede actualizarlo cuando cambie');

      // El cliente los puede cambiar después: se guarda otra versión con el nivel recalculado.
      await teclear(f, 'ingreso', '1500');
      await teclear(f, 'dependientes', '3');
      expect(
        (f.nativeElement as HTMLElement).querySelector('[data-resultado]')!.textContent,
      ).toContain('Bajo');
      await boton(f, 'Guardar versión nueva');
      const otra = backend.expectOne('/api/asesoria/perfil-inversion');
      expect(otra.request.body).toMatchObject({ ingresoMensualUsd: '1500', dependientes: 3 });
      const v3 = { ...v2, ingresoMensualUsd: '1500.00', dependientes: 3, version: 3 };
      otra.flush({ actual: v3, historial: [v3, v2, v1], salarioMinimoUsd: '560.10' });
      await asentar(f);
      expect(texto(f)).toContain('v3');
    });

    it('sin perfil muestra el formulario vacío y los errores de ms12', async () => {
      const f = TestBed.createComponent(PerfilInversionPagina);
      f.detectChanges();
      backend
        .expectOne('/api/asesoria/perfil-inversion')
        .flush({ actual: null, historial: [], salarioMinimoUsd: '560.10' });
      await asentar(f);
      expect(texto(f)).toContain('Aún no ha registrado su perfil.');
      await teclear(f, 'ingreso', '1000');
      await teclear(f, 'dependientes', '4');
      await teclear(f, 'objetivo-0', 'Crecer');
      await boton(f, 'Guardar versión nueva');
      backend
        .expectOne('/api/asesoria/perfil-inversion')
        .flush(
          { error: 'DATOS_INVALIDOS', mensaje: 'x', errores: { notas: 'hasta 1000 caracteres' } },
          { status: 400, statusText: 'Bad Request' },
        );
      await asentar(f);
      expect(texto(f)).toContain('hasta 1000 caracteres');
    });
  });

  describe('el comisionista ve el perfil del cliente (ficha)', () => {
    beforeEach(() => entrarComo('COMISIONISTA', ID_COMISIONISTA));

    it('lo pide solo al abrir la pestaña', async () => {
      const f = TestBed.createComponent(FichaCliente);
      f.componentRef.setInput('id', ID_CLIENTE);
      f.detectChanges();
      backend.expectOne(`/api/asesoria/clientes/${ID_CLIENTE}`).flush(asociacion());
      responderDetalle();
      await asentar(f);
      await boton(f, 'Perfil de inversión');
      backend.expectOne(`/api/asesoria/clientes/${ID_CLIENTE}/perfil-inversion`).flush({
        actual: {
          version: 3,
          nivelRiesgo: 'MODERADO',
          horizonte: 'MEDIANO',
          objetivos: ['Educación de los hijos'],
          toleranciaPerdida: 15,
          notas: 'Prefiere tecnología',
          ingresoMensualUsd: null,
          dependientes: null,
          dependientesConfirmados: null,
          evaluacion: null,
          creadoEn: '2026-11-20T10:00:00Z',
        },
        historial: [{}, {}, {}],
        salarioMinimoUsd: '560.10',
      });
      await asentar(f);
      const t = texto(f);
      expect(t).toContain('Medio');
      expect(t).toContain('Nivel elegido por el cliente antes del cálculo');
      expect(t).toContain('Educación de los hijos');
      expect(t).toContain('3 versiones registradas');
      responderDetalle();
    });

    it('ve los factores del nivel de riesgo y confirma los dependientes', async () => {
      const f = TestBed.createComponent(FichaCliente);
      f.componentRef.setInput('id', ID_CLIENTE);
      f.detectChanges();
      backend.expectOne(`/api/asesoria/clientes/${ID_CLIENTE}`).flush(asociacion());
      responderDetalle();
      await asentar(f);
      await boton(f, 'Perfil de inversión');
      const actual = {
        version: 4,
        nivelRiesgo: 'MODERADO',
        horizonte: 'MEDIANO',
        objetivos: ['Crecer'],
        toleranciaPerdida: 10,
        notas: null,
        ingresoMensualUsd: '3000.00',
        dependientes: 4,
        dependientesConfirmados: null,
        evaluacion: {
          salarioMinimoUsd: '560.10',
          ingresoEnSalariosMinimos: '5.36',
          factores: {
            ingresos: { nivel: 'MEDIO', peso: 60 },
            dependientes: { nivel: 'BAJO', peso: 40 },
          },
          puntaje: '1.60',
          nivel: 'MEDIO',
        },
        creadoEn: '2026-12-02T10:00:00Z',
      };
      backend
        .expectOne(`/api/asesoria/clientes/${ID_CLIENTE}/perfil-inversion`)
        .flush({ actual, historial: [actual], salarioMinimoUsd: '560.10' });
      await asentar(f);
      const riesgo = () =>
        (f.nativeElement as HTMLElement).querySelector('[data-riesgo]')!.textContent!;
      expect(riesgo()).toContain('Ingresos (60 %)');
      expect(riesgo()).toContain('5.36 salarios mínimos');
      expect(riesgo()).toContain('Dependientes económicos (40 %)');
      expect(riesgo()).toContain('4 dependientes económicos');
      expect(riesgo()).toContain('puntaje 1.60 de 3');
      expect(riesgo()).toContain('El cliente indicó 4 dependientes económicos');

      await boton(f, 'Confirmar dependientes');
      const post = backend.expectOne(
        `/api/asesoria/clientes/${ID_CLIENTE}/perfil-inversion/confirmar-dependientes`,
      );
      expect(post.request.method).toBe('POST');
      const confirmado = {
        ...actual,
        dependientesConfirmados: { por: ID_COMISIONISTA, en: '2026-12-02T11:00:00Z' },
      };
      post.flush({ actual: confirmado, historial: [confirmado], salarioMinimoUsd: '560.10' });
      await asentar(f);
      expect(riesgo()).toContain('Dependientes confirmados el');
      expect(riesgo()).not.toContain('Confirmar dependientes');
      responderDetalle();
    });
  });

  describe('el inversionista sigue sus órdenes enviadas a revisión', () => {
    beforeEach(() => entrarComo('INVERSIONISTA', ID_CLIENTE));

    it('lista y cancela una pendiente', async () => {
      const f = TestBed.createComponent(MiComisionista);
      f.componentRef.setInput('inicio', 'revisiones');
      f.detectChanges();
      backend.expectOne('/api/asesoria/asociacion').flush(asociacion());
      await asentar(f);
      responderDetalle();
      backend
        .expectOne('/api/asesoria/solicitudes')
        .flush({ solicitudes: [solicitud({ clienteNombre: undefined })] });
      await asentar(f);
      expect(texto(f)).toContain('Compra de 5 AAPL');
      expect(texto(f)).toContain('Por revisar');
      await boton(f, 'Cancelar');
      backend
        .expectOne('/api/asesoria/solicitudes/s1/cancelar')
        .flush(solicitud({ estado: 'CANCELADA' }));
      await asentar(f);
      // ms12 respondió: se recargan la asociación, su detalle y la lista de revisiones.
      backend.match('/api/asesoria/asociacion').forEach((r) => r.flush(asociacion()));
      await asentar(f);
      responderDetalle();
      backend
        .match('/api/asesoria/solicitudes')
        .forEach((r) => r.flush({ solicitudes: [solicitud({ estado: 'CANCELADA' })] }));
      await asentar(f);
      responderDetalle();
      expect(texto(f)).toContain('Cancelada');
    });
  });

  describe('Operar · enviar a revisión del comisionista (HU-62)', () => {
    beforeEach(() => entrarComo('INVERSIONISTA', ID_CLIENTE));

    async function abrir(asociado: boolean) {
      const f = TestBed.createComponent(Operar);
      await f.whenStable();
      backend
        .match('/api/asesoria/asociacion')
        .forEach((r) =>
          asociado
            ? r.flush(asociacion())
            : r.flush({ error: 'SIN_ASOCIACION' }, { status: 404, statusText: 'x' }),
        );
      backend.match(() => true).forEach((r) => r.flush(null, { status: 503, statusText: 'x' }));
      await asentar(f);
      return f;
    }

    it('sin comisionista no aparece', async () => {
      const f = await abrir(false);
      expect(texto(f)).not.toContain('Enviar a revisión de mi comisionista');
    });

    it('con comisionista envía la orden con su nota a ms12', async () => {
      const navegar = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      const f = await abrir(true);
      await boton(f, 'Enviar a revisión de mi comisionista');
      await asentar(f);
      const nota = (f.nativeElement as HTMLElement).querySelector(
        '#nota-revision',
      ) as HTMLTextAreaElement;
      nota.value = 'Antes de resultados';
      nota.dispatchEvent(new Event('input'));
      await asentar(f);
      await boton(f, 'Enviar a revisión');
      const envio = backend.expectOne('/api/asesoria/solicitudes');
      expect(envio.request.method).toBe('POST');
      expect(envio.request.body).toMatchObject({
        ticker: 'AAPL',
        lado: 'COMPRA',
        tipo: 'MARKET',
        nota: 'Antes de resultados',
      });
      envio.flush(solicitud());
      await asentar(f);
      expect(navegar).toHaveBeenCalledWith(['/app/comisionista'], {
        queryParams: { inicio: 'revisiones' },
      });
      backend.match(() => true).forEach((r) => r.flush(null, { status: 503, statusText: 'x' }));
    });

    it('muestra el error de ms12', async () => {
      const f = await abrir(true);
      await boton(f, 'Enviar a revisión de mi comisionista');
      await asentar(f);
      await boton(f, 'Enviar a revisión');
      backend
        .expectOne('/api/asesoria/solicitudes')
        .flush(
          { error: 'FONDOS_INSUFICIENTES', mensaje: 'El cliente no tiene saldo suficientes' },
          { status: 409, statusText: 'Conflict' },
        );
      await asentar(f);
      expect(texto(f)).toContain('El cliente no tiene saldo suficientes');
      backend.match(() => true).forEach((r) => r.flush(null, { status: 503, statusText: 'x' }));
    });
  });

  describe('UI-OFC-06 · panel de notificaciones del oficial', () => {
    beforeEach(() => entrarComo('OFICIAL_CUMPLIMIENTO', 'oficial-1'));

    it('consulta los fallidos sin el botón de reintentar', async () => {
      const f = TestBed.createComponent(NotificacionesAdmin);
      f.componentRef.setInput('soloLectura', true);
      f.detectChanges();
      backend.expectOne('/api/admin/plantillas').flush([]);
      backend
        .expectOne((r) => r.url === '/api/admin/envios/fallidos')
        .flush({
          items: [
            {
              id: 'n1',
              eventId: 'e1',
              destinatario: 'u1',
              codigo: 'ORDEN_EJECUTADA',
              titulo: 'Orden ejecutada',
              texto: 'x',
              entregas: [
                { canal: 'correo', estado: 'fallido', intentos: 3, en: '2026-11-25T10:00:00Z' },
              ],
              creadaEn: '2026-11-25T10:00:00Z',
            },
          ],
          total: 1,
          pagina: 1,
          tamano: 20,
        });
      await asentar(f);
      const t = texto(f);
      expect(t).toContain('Panel de notificaciones');
      expect(t).toContain('Orden ejecutada');
      expect(t).not.toContain('Reintentar');
    });
  });
});
