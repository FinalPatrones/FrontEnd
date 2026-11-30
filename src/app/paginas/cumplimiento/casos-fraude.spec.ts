import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { Anomalia } from '../../core/anomalias';
import { CasoFraude, PaginaCasos } from '../../core/casos-fraude';
import { elegirPorNombre } from '../../pruebas/formularios';
import { CasoFraudePagina } from './caso-fraude';
import { CasosFraudePagina } from './casos-fraude';
import { AlertasCumplimiento } from './alertas-cumplimiento';

const USUARIO = '55555555-5555-4555-8555-555555555555';
const ACTOR = '33333333-3333-4333-8333-333333333333';

function caso(extra: Partial<CasoFraude> = {}): CasoFraude {
  return {
    id: 'caso-1',
    numero: 7,
    usuarioId: USUARIO,
    numeroDocumento: '1012345678',
    origen: 'AUTOMATICO',
    resumen: 'Apertura automática (2 anomalías en 7 días).',
    estado: 'ABIERTO',
    fraudulento: false,
    abiertoPor: null,
    abiertoEn: '2026-11-25T20:00:00Z',
    actualizadoEn: '2026-11-25T20:05:00Z',
    cerradoEn: null,
    totalAnomalias: 2,
    restriccion: null,
    transiciones: ['EN_INVESTIGACION', 'CONFIRMADO', 'DESCARTADO'],
    ...extra,
  };
}

const anomalia = {
  id: 'an-1',
  usuarioId: USUARIO,
  regla: 'ORDEN_MONTO_ELEVADO',
  nombreRegla: 'Orden de monto elevado',
  detectadaEn: '2026-11-25T20:00:00Z',
  explicacion: 'Creó una orden por 30,000.00 USD; el umbral es 25,000.00 USD.',
  estado: 'NUEVA',
} as Anomalia;

function detalle(extra: Partial<CasoFraude> = {}): CasoFraude {
  return caso({
    anomalias: [anomalia],
    historial: [
      {
        id: 'h-1',
        tipo: 'APERTURA',
        actorId: null,
        actorRoles: [],
        sistema: true,
        estadoAnterior: null,
        estadoNuevo: 'ABIERTO',
        detalle: 'Apertura automática',
        anomaliaId: null,
        eventoId: 'e-1',
        creadaEn: '2026-11-25T20:00:00Z',
      },
    ],
    puedeGestionar: true,
    ...extra,
  });
}

function pagina(casos: CasoFraude[], extra: Partial<PaginaCasos> = {}): PaginaCasos {
  return {
    casos,
    total: casos.length,
    pagina: 1,
    paginas: 1,
    porEstado: { ABIERTO: 1, EN_INVESTIGACION: 0, CONFIRMADO: 3, DESCARTADO: 0 },
    puedeGestionar: true,
    ...extra,
  };
}

describe('casos de fraude (S7-08, AUD-312)', () => {
  let backend: HttpTestingController;

  function configurar(zona: string, id = 'caso-1') {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { data: { zona }, paramMap: new Map([['id', id]]) } },
        },
      ],
    });
    backend = TestBed.inject(HttpTestingController);
  }

  afterEach(() => backend.verify());

  const raiz = (f: ComponentFixture<unknown>) => f.nativeElement as HTMLElement;

  async function responder(
    f: ComponentFixture<unknown>,
    url: string,
    cuerpo: object,
    estado = 200,
  ) {
    const p = backend.expectOne((r) => r.url === url);
    p.flush(cuerpo, { status: estado, statusText: 'x' });
    await f.whenStable();
    f.detectChanges();
    return p;
  }

  describe('lista', () => {
    it('muestra los casos con el resumen por estado y enlaza al detalle de su zona', async () => {
      configurar('admin');
      const f = TestBed.createComponent(CasosFraudePagina);
      f.detectChanges();
      await responder(f, '/api/cumplimiento/casos-fraude', pagina([caso({ fraudulento: true })]));
      const t = raiz(f).textContent!;
      expect(t).toContain('Caso 7');
      expect(t).toContain('Usuario fraudulento');
      expect(t).toContain('Cédula 1012345678');
      expect(t).toContain('Anomalías (2)');
      expect(t).toContain('Apertura automática');
      const enlace = raiz(f).querySelector('a') as HTMLAnchorElement;
      expect(enlace.getAttribute('href')).toBe('/admin/casos-fraude/caso-1');
    });

    it('filtra por estado, cédula y fraudulentos; la junta ve el subtítulo de consulta', async () => {
      configurar('junta');
      const f = TestBed.createComponent(CasosFraudePagina);
      f.detectChanges();
      await responder(
        f,
        '/api/cumplimiento/casos-fraude',
        pagina([caso()], { puedeGestionar: false, paginas: 2 }),
      );
      expect(raiz(f).textContent).toContain('Los gestiona el área de cumplimiento');
      elegirPorNombre(f, 'estado', 'CONFIRMADO');
      // Ya no se filtra por UUID: solo por cédula.
      expect(raiz(f).querySelector('input[name=usuario]')).toBeNull();
      const cedula = raiz(f).querySelector('input[name=cedula]') as HTMLInputElement;
      cedula.value = '1012345678';
      cedula.dispatchEvent(new Event('input'));
      const casilla = raiz(f).querySelector('input[name=fraudulentos]') as HTMLInputElement;
      casilla.click();
      (raiz(f).querySelector('form.filtros') as HTMLFormElement).dispatchEvent(new Event('submit'));
      const p = backend.expectOne((r) => r.url === '/api/cumplimiento/casos-fraude');
      expect(p.request.params.get('estado')).toBe('CONFIRMADO');
      expect(p.request.params.has('usuario')).toBe(false);
      expect(p.request.params.get('cedula')).toBe('1012345678');
      expect(p.request.params.get('fraudulentos')).toBe('true');
      p.flush(pagina([], { paginas: 2 }));
      await f.whenStable();
      f.detectChanges();
      expect(raiz(f).textContent).toContain('No hay casos de fraude');
      // Tocar un conteo filtra por ese estado y lo quita al tocarlo de nuevo.
      (raiz(f).querySelector('button.conteo') as HTMLButtonElement).click();
      const q = backend.expectOne((r) => r.url === '/api/cumplimiento/casos-fraude');
      expect(q.request.params.get('estado')).toBe('ABIERTO');
      q.flush(pagina([caso()], { paginas: 2 }));
      await f.whenStable();
      f.detectChanges();
      [...raiz(f).querySelectorAll('button')].find((b) => b.textContent!.trim() === '→')!.click();
      const r = backend.expectOne((x) => x.url === '/api/cumplimiento/casos-fraude');
      expect(r.request.params.get('pagina')).toBe('2');
      r.flush(pagina([]));
    });

    it('explica el 403', async () => {
      configurar('cumplimiento');
      const f = TestBed.createComponent(CasosFraudePagina);
      f.detectChanges();
      await responder(f, '/api/cumplimiento/casos-fraude', {}, 403);
      expect(raiz(f).textContent).toContain('no puede consultar los casos');
    });
  });

  describe('detalle', () => {
    async function crear(cuerpo: object = detalle(), estado = 200) {
      configurar('cumplimiento');
      const f = TestBed.createComponent(CasoFraudePagina);
      f.detectChanges();
      await responder(f, '/api/cumplimiento/casos-fraude/caso-1', cuerpo, estado);
      return f;
    }

    it('muestra cédula, nombre, anomalías e historial', async () => {
      const f = await crear({ ...detalle(), nombre: 'Ana Pérez' });
      const t = raiz(f).textContent!;
      expect(t).toContain('1012345678');
      // El nombre va justo debajo de la cédula.
      const dts = [...raiz(f).querySelectorAll('dt')].map((d) => d.textContent!.trim());
      expect(dts.slice(0, 2)).toEqual(['Cédula', 'Nombre']);
      expect(raiz(f).querySelectorAll('dd')[1].textContent!.trim()).toBe('Ana Pérez');
      expect(t).toContain('Creó una orden por 30,000.00 USD');
      expect(t).toContain('Sistema');
      expect(t).toContain('Agregar una nota');
    });

    it('sin nombre en ms01 muestra "No registrado"', async () => {
      const f = await crear({ ...detalle(), nombre: null });
      expect(raiz(f).querySelectorAll('dd')[1].textContent!.trim()).toBe('No registrado');
    });

    it('confirma el fraude con nota y muestra la restricción sin vencimiento', async () => {
      const f = await crear();
      elegirPorNombre(f, 'destino', 'CONFIRMADO');
      f.detectChanges();
      expect(raiz(f).textContent).toContain('marca al usuario como fraudulento');
      const nota = raiz(f).querySelector('textarea') as HTMLTextAreaElement;
      nota.value = 'Lavado comprobado';
      nota.dispatchEvent(new Event('input'));
      (raiz(f).querySelector('section.acciones form') as HTMLFormElement).dispatchEvent(
        new Event('submit'),
      );
      const p = backend.expectOne('/api/cumplimiento/casos-fraude/caso-1/acciones');
      expect(p.request.body).toEqual({
        tipo: 'CAMBIO_ESTADO',
        estado: 'CONFIRMADO',
        nota: 'Lavado comprobado',
      });
      p.flush(
        detalle({
          estado: 'CONFIRMADO',
          fraudulento: true,
          transiciones: ['DESCARTADO'],
          restriccion: {
            id: 'r',
            usuarioId: USUARIO,
            origen: 'FRAUDE',
            motivo: 'Fraude',
            horas: null,
            restringidaPor: ACTOR,
            restringidaEn: '2026-11-25T20:10:00Z',
            venceEn: null,
            vencida: false,
            vigente: true,
            eventoRestriccion: 'e',
            levantadaEn: null,
            levantadaPor: null,
            motivoLevantamiento: null,
            eventoLevantamiento: null,
          },
          historial: [
            {
              id: 'h-2',
              tipo: 'CAMBIO_ESTADO',
              actorId: ACTOR,
              actorRoles: ['OFICIAL_CUMPLIMIENTO'],
              sistema: false,
              estadoAnterior: 'ABIERTO',
              estadoNuevo: 'CONFIRMADO',
              detalle: 'Lavado comprobado',
              anomaliaId: null,
              eventoId: 'e-2',
              creadaEn: '2026-11-25T20:10:00Z',
            },
          ],
        }),
      );
      await f.whenStable();
      f.detectChanges();
      const t = raiz(f).textContent!;
      expect(t).toContain('Usuario fraudulento');
      expect(t).toContain('restringidas sin vencimiento');
      expect(t).toContain('OFICIAL_CUMPLIMIENTO');
      expect(t).toContain('Abierto → Confirmado');
    });

    it('anota y explica los errores', async () => {
      const f = await crear();
      const enviar = () =>
        (raiz(f).querySelector('section.acciones form') as HTMLFormElement).dispatchEvent(
          new Event('submit'),
        );
      enviar();
      const p = backend.expectOne('/api/cumplimiento/casos-fraude/caso-1/acciones');
      expect(p.request.body).toEqual({ tipo: 'NOTA', nota: '' });
      p.flush({}, { status: 400, statusText: 'x' });
      await f.whenStable();
      f.detectChanges();
      expect(raiz(f).textContent).toContain('Revise la nota');
      for (const [estado, texto] of [
        [409, 'Recargue la página'],
        [403, 'solo consulta'],
        [500, 'No se pudo completar'],
      ] as const) {
        enviar();
        backend
          .expectOne('/api/cumplimiento/casos-fraude/caso-1/acciones')
          .flush({}, { status: estado, statusText: 'x' });
        await f.whenStable();
        f.detectChanges();
        expect(raiz(f).textContent).toContain(texto);
      }
    });

    it('la junta no ve el formulario y un caso inexistente se explica', async () => {
      const f = await crear(detalle({ puedeGestionar: false }));
      expect(raiz(f).querySelector('section.acciones')).toBeNull();
      TestBed.resetTestingModule();
      const g = await crear({}, 404);
      expect(raiz(g).textContent).toContain('no existe');
    });

    it('un 403 al cargar se explica', async () => {
      const f = await crear({}, 403);
      expect(raiz(f).textContent).toContain('no puede consultar');
    });
  });

  describe('abrir un caso desde una alerta', () => {
    it('lleva al caso nuevo o al activo si ya existía', async () => {
      configurar('cumplimiento');
      const router = TestBed.inject(Router);
      const navegar = vi.spyOn(router, 'navigate').mockResolvedValue(true);
      const f = TestBed.createComponent(AlertasCumplimiento);
      f.detectChanges();
      await responder(f, '/api/cumplimiento/alertas', {
        alertas: [{ ...anomalia, metricas: {}, parametros: {}, restriccion: null }],
        total: 1,
        pagina: 1,
        paginas: 1,
        nuevas: 1,
      });
      const boton = (texto: string) =>
        [...raiz(f).querySelectorAll('button')].find((b) => b.textContent!.trim() === texto)!;
      boton('Revisar').click();
      f.detectChanges();
      boton('Abrir caso de fraude').click();
      const p = backend.expectOne('/api/cumplimiento/casos-fraude');
      expect(p.request.body).toEqual({
        usuarioId: USUARIO,
        resumen: `Orden de monto elevado: ${anomalia.explicacion}`,
        anomalias: ['an-1'],
      });
      p.flush(caso({ id: 'nuevo' }));
      await f.whenStable();
      expect(navegar).toHaveBeenCalledWith(['/cumplimiento/casos-fraude', 'nuevo']);
      boton('Abrir caso de fraude').click();
      backend
        .expectOne('/api/cumplimiento/casos-fraude')
        .flush({ casoId: 'activo' }, { status: 409, statusText: 'x' });
      await f.whenStable();
      expect(navegar).toHaveBeenCalledWith(['/cumplimiento/casos-fraude', 'activo']);
      boton('Abrir caso de fraude').click();
      backend
        .expectOne('/api/cumplimiento/casos-fraude')
        .flush({}, { status: 500, statusText: 'x' });
      await f.whenStable();
      f.detectChanges();
      expect(raiz(f).textContent).toContain('No se pudo abrir el caso');
    });
  });
});
