import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { EstadoTuberia } from '../../core/tuberia';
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
    const fecha = raiz(f).querySelector('input[name=fecha]') as HTMLInputElement;
    fecha.value = '2026-11-12';
    fecha.dispatchEvent(new Event('input'));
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

  it('propone el día anterior', () => {
    expect(ayer(new Date(2026, 0, 1, 10))).toBe('2025-12-31');
    expect(ayer(new Date(2026, 10, 14, 23))).toBe('2026-11-13');
  });
});
