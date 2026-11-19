import { By } from '@angular/platform-browser';
import { SelectorFecha } from '../../compartido/formulario';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { EstadoTuberia, AlarmaTecnica } from '../../core/tuberia';
import { AlarmasTecnicas, ayer } from './alarmas';

function estado(extra: Partial<EstadoTuberia> = {}): EstadoTuberia {
  return {
    ejecucion_id: 'ejec_1',
    fecha: '2026-11-13',
    estado: 'completada',
    iniciada_en: '2026-11-14T01:00:00Z',
    finalizada_en: '2026-11-14T01:00:02Z',
    lineas_procesadas: 120,
    documentos_indexados: 95,
    errores: 25,
    continuaciones: 4,
    servicios: {
      ms13: { lineas: 25, ok: 0, descartadas: 25, niveles: {} },
      ms09: {
        lineas: 95,
        ok: 91,
        continuaciones: 4,
        descartadas: 0,
        niveles: { INFO: 80, ERROR: 12, FATAL: 1 },
      },
    },
    niveles: { INFO: 80, ERROR: 12, FATAL: 1 },
    alarmas: [],
    historial: [
      {
        ejecucion_id: 'ejec_1',
        fecha: '2026-11-13',
        estado: 'completada',
        iniciada_en: '2026-11-14T01:00:00Z',
        finalizada_en: '2026-11-14T01:00:02Z',
        lineas_procesadas: 120,
        documentos_indexados: 95,
        errores: 25,
        alarmas: 2,
      },
    ],
    alarmas_recientes: [
      {
        tipo: 'ERRORES_ALTOS',
        severidad: 'CRITICA',
        servicio: 'ms09',
        fecha: '2026-11-13',
        valor: 13,
        umbral: 10,
        mensaje: 'ms09 registró 13 líneas ERROR/FATAL el 2026-11-13 (umbral 10).',
        detectada_en: '2026-11-14T01:00:02Z',
      },
      {
        tipo: 'LINEAS_ILEGIBLES',
        severidad: 'MEDIA',
        servicio: 'ms13',
        fecha: '2026-11-13',
        valor: 100,
        umbral: 50,
        mensaje: 'El 100 % de las líneas de ms13 no se pudo leer.',
        detectada_en: '2026-11-14T01:00:02Z',
      },
    ],
    umbrales: { errores: 10, descartadas: 50, minimo_lineas: 20 },
    ...extra,
  };
}

describe('UI-ADM-07 · tubería de logs y alarmas técnicas (S6-22, AUD-211)', () => {
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  const raiz = (f: ComponentFixture<AlarmasTecnicas>) => f.nativeElement as HTMLElement;

  async function cargar(f: ComponentFixture<AlarmasTecnicas>, cuerpo: object, codigo = 200) {
    backend
      .expectOne('/api/admin/tuberia/estado')
      .flush(cuerpo, { status: codigo, statusText: 'x' });
    await f.whenStable();
    f.detectChanges();
  }

  async function crear(cuerpo: object = estado(), codigo = 200) {
    const f = TestBed.createComponent(AlarmasTecnicas);
    f.detectChanges();
    await cargar(f, cuerpo, codigo);
    return f;
  }

  it('muestra la última ejecución, las alarmas, el detalle por servicio y el historial', async () => {
    const f = await crear();
    const t = raiz(f).textContent!;
    expect(t).toContain('2026-11-13');
    expect(t).toContain('Completada');
    expect(t).toContain('120');
    expect(t).toContain('Crítica');
    expect(t).toContain('Errores altos');
    expect(t).toContain('ms09 registró 13 líneas');
    expect(t).toContain('Líneas ilegibles');
    expect(t).toContain('Umbrales: 10 líneas ERROR/FATAL');
    const filas = [...raiz(f).querySelectorAll('tbody')[0].querySelectorAll('tr')];
    expect(filas.map((r) => r.cells[0].textContent!.trim())).toEqual(['ms09', 'ms13']);
    expect(filas[1].classList.contains('alerta')).toBe(true);
    // Continuación: ms09 trae 4; ms13 (ms14 anterior al 14-nov) no trae el campo y muestra 0.
    expect(filas.map((r) => r.cells[3].textContent!.trim())).toEqual(['4', '0']);
    expect(t).toContain('Continuaciones');
    expect(t).toContain('pertenece al registro anterior');
    expect(raiz(f).querySelectorAll('tbody')[1].querySelectorAll('tr').length).toBe(1);
  });

  it('procesa un día y recarga el estado', async () => {
    const f = await crear(estado({ alarmas_recientes: [], servicios: {} }));
    expect(raiz(f).textContent).toContain('Sin alarmas técnicas');
    expect(raiz(f).textContent).toContain('No hubo archivos');
    // CMP-26: el día se elige con el selector de fecha propio.
    f.debugElement.query(By.directive(SelectorFecha)).componentInstance.valor.set('2026-11-12');
    f.detectChanges();
    (raiz(f).querySelector('form.reproceso') as HTMLFormElement).dispatchEvent(new Event('submit'));
    const post = backend.expectOne((r) => r.url === '/api/admin/tuberia/ejecutar');
    expect(post.request.method).toBe('POST');
    expect(post.request.params.get('fecha')).toBe('2026-11-12');
    post.flush({ ejecucion_id: 'e', fecha: '2026-11-12', estado: 'completada', alarmas: 1 });
    await cargar(f, estado({ fecha: '2026-11-12' }));
    expect(raiz(f).textContent).toContain('Se procesó el 2026-11-12: 1 alarma(s).');
  });

  it('avisa si falla el proceso y muestra la ejecución fallida', async () => {
    const f = await crear();
    (raiz(f).querySelector('form.reproceso') as HTMLFormElement).dispatchEvent(new Event('submit'));
    backend
      .expectOne((r) => r.url === '/api/admin/tuberia/ejecutar')
      .flush({ codigo: 'error_tuberia' }, { status: 500, statusText: 'x' });
    await cargar(f, estado({ estado: 'fallida', mensaje_error: 'disco lleno' }));
    expect(raiz(f).textContent).toContain('No se pudo procesar');
    expect(raiz(f).textContent).toContain('disco lleno');
    expect(raiz(f).textContent).toContain('Fallida');
  });

  it('sin ejecuciones todavía', async () => {
    const f = await crear({ codigo: 'sin_ejecucion' }, 404);
    expect(raiz(f).textContent).toContain('todavía no se ha ejecutado');
  });

  it('sin permiso y error general', async () => {
    expect(raiz(await crear({}, 403)).textContent).toContain('Solo el administrador');
    expect(raiz(await crear({}, 500)).textContent).toContain('No se pudo consultar');
  });

  it('S6-10b: indexación en db06, envío a ms08, ráfaga y ejecución automática', async () => {
    const rafaga: AlarmaTecnica = {
      tipo: 'RAFAGA_ERRORES',
      severidad: 'ALTA',
      servicio: 'ms09',
      fecha: '2026-11-13',
      valor: 12,
      umbral: 10,
      ventana_segundos: 300,
      desde: '2026-11-13T00:20:10Z',
      hasta: '2026-11-13T00:20:21Z',
      mensaje: 'ms09 registró 12 errores entre las 00:20:10 y las 00:20:21 UTC del 2026-11-13.',
      detectada_en: '2026-11-14T01:00:02Z',
      evento_id: '282becd8-6100-5a96-95cb-ba368222efa7',
      publicable: true,
      publicada: true,
    };
    const f = await crear(
      estado({
        origen: 'programada',
        indexacion: {
          activa: true,
          nuevos: 44,
          repetidos: 3,
          fallidos: 0,
          indices: ['logs-2026.11.13'],
        },
        publicacion: { activa: true, encoladas: 2, publicadas: 1, pendientes: 1 },
        salida: { pendientes: 1, publicadas: 7 },
        programacion: { cada_segundos: 900, ultima_programada: '2026-11-14T01:00:02Z' },
        umbrales: {
          errores: 10,
          descartadas: 50,
          minimo_lineas: 20,
          rafaga: 10,
          ventana_rafaga: 300,
        },
        alarmas_recientes: [
          rafaga,
          { ...rafaga, tipo: 'ERRORES_ALTOS', evento_id: 'b', publicada: false },
          {
            ...rafaga,
            tipo: 'LINEAS_ILEGIBLES',
            evento_id: 'c',
            publicable: false,
            publicada: false,
          },
        ],
        historial: [
          {
            ejecucion_id: 'p',
            fecha: '2026-11-13',
            estado: 'completada',
            origen: 'programada',
            iniciada_en: '2026-11-14T01:00:00Z',
            finalizada_en: '2026-11-14T01:00:02Z',
            lineas_procesadas: 120,
            documentos_indexados: 95,
            errores: 25,
            indexados: 44,
            alarmas: 3,
          },
        ],
      }),
    );
    const t = raiz(f).textContent!;
    expect(t).toContain('Automática');
    const indexacion = raiz(f).querySelector('[data-cifra=indexacion]')!.textContent!;
    expect(indexacion).toContain('Nuevos en db06');
    expect(indexacion).toContain('44');
    expect(indexacion).toContain('3 ya estaban · logs-2026.11.13');
    const envio = raiz(f).querySelector('[data-cifra=publicacion]')!;
    expect(envio.textContent).toContain('7');
    expect(envio.textContent).toContain('1 pendiente(s) de envío');
    expect(envio.querySelector('.pendiente')).not.toBeNull();
    expect(t).toContain('Ráfaga de errores');
    expect(t).toContain('Ráfaga: 10 errores en 300 s.');
    const estados = [...raiz(f).querySelectorAll('[data-envio]')].map((e) =>
      e.getAttribute('data-envio'),
    );
    expect(estados).toEqual(['enviada', 'pendiente', 'soloPanel']);
    expect(t).toContain('Enviada a ms08');
    expect(t).toContain('Pendiente de envío');
    expect(t).toContain('Solo panel');
    const nota = raiz(f).querySelector('[data-nota=programacion]')!.textContent!;
    expect(nota).toContain('cada 15 min');
    expect(nota).toContain('Última ejecución automática');
    const historial = raiz(f).querySelectorAll('tbody')[1].querySelector('tr')!.textContent!;
    expect(historial).toContain('Automática');
    expect(historial).toContain('44');
  });

  it('S6-10b: sin db06 ni inf02, con errores de envío y la automática apagada', async () => {
    const f = await crear(
      estado({
        indexacion: {
          activa: false,
          nuevos: 0,
          repetidos: 0,
          fallidos: 0,
          indices: [],
          error: 'db06 respondió 503',
        },
        publicacion: {
          activa: false,
          encoladas: 0,
          publicadas: 0,
          pendientes: 2,
          error: 'inf02 no responde',
        },
        programacion: { cada_segundos: 0, ultima_programada: null },
      }),
    );
    const t = raiz(f).textContent!;
    expect(t).toContain('db06 no está configurado');
    expect(t).toContain('inf02 no está configurado');
    expect(t).toContain('No se pudo indexar en db06: db06 respondió 503');
    expect(t).toContain('No se pudo enviar a inf02: inf02 no responde');
    expect(t).toContain('La ejecución automática está apagada');
    // Alarmas de un ms14 anterior: sin estado de envío; historial sin origen = manual.
    expect(raiz(f).querySelector('[data-envio]')).toBeNull();
    expect(raiz(f).querySelectorAll('tbody')[1].textContent).toContain('Manual');
  });

  it('S6-10b: el aviso de la ejecución dice lo indexado y lo enviado', async () => {
    const f = await crear();
    (raiz(f).querySelector('form.reproceso') as HTMLFormElement).dispatchEvent(new Event('submit'));
    backend
      .expectOne((r) => r.url === '/api/admin/tuberia/ejecutar')
      .flush({
        ejecucion_id: 'e',
        fecha: '2026-11-13',
        estado: 'completada',
        alarmas: 3,
        indexados: 44,
        publicadas: 2,
      });
    await cargar(f, estado());
    expect(raiz(f).textContent).toContain(
      'Se procesó el 2026-11-13: 44 documento(s) nuevos en db06 y 2 alarma(s) enviada(s) a ms08 (3 detectada(s)).',
    );
  });

  it('propone el día anterior', () => {
    expect(ayer(new Date(2026, 0, 1, 10))).toBe('2025-12-31');
    expect(ayer(new Date(2026, 10, 14, 23))).toBe('2026-11-13');
  });
});
