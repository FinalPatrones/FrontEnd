import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ReglaAnomalia } from '../../core/anomalias';
import { ReglasAnomalia } from './reglas-anomalia';

function regla(extra: Partial<ReglaAnomalia> = {}): ReglaAnomalia {
  return {
    codigo: 'RAFAGA_ORDENES',
    nombre: 'Ráfaga de órdenes',
    descripcion: 'Marca al usuario que crea demasiadas órdenes.',
    eventos: ['OrdenCreada'],
    activa: true,
    parametros: { ventana_minutos: 10, max_ordenes: 10, restringir: true, horas_restriccion: 4 },
    esquema: {
      ventana_minutos: { defecto: 10, minimo: 1, maximo: 1440, descripcion: 'Ventana.' },
      max_ordenes: { defecto: 10, minimo: 2, maximo: 1000, descripcion: 'Umbral.' },
      restringir: { defecto: true, minimo: null, maximo: null, descripcion: 'Restringir.' },
      horas_restriccion: { defecto: 4, minimo: 2, maximo: 24, descripcion: 'Horas.' },
    },
    actualizadaEn: null,
    actualizadaPor: null,
    ...extra,
  };
}

const VOLUMEN = regla({
  codigo: 'VOLUMEN_ATIPICO',
  nombre: 'Volumen atípico',
  parametros: { factor: 5, restringir: false },
  esquema: {
    factor: { defecto: 5, minimo: 1.5, maximo: 100, descripcion: 'Veces.' },
    restringir: { defecto: false, minimo: null, maximo: null, descripcion: 'Restringir.' },
  },
});

describe('UI-ADM-09 · reglas de anomalía (S6-07, AUD-173)', () => {
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  const raiz = (f: ComponentFixture<ReglasAnomalia>) => f.nativeElement as HTMLElement;

  async function crear(reglas: ReglaAnomalia[] = [regla(), VOLUMEN]) {
    const f = TestBed.createComponent(ReglasAnomalia);
    f.detectChanges();
    backend.expectOne('/api/admin/reglas-anomalia').flush({ reglas });
    await f.whenStable();
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    return f;
  }

  it('muestra cada regla con sus parámetros, límites y paso decimal para el factor', async () => {
    const f = await crear();
    const t = raiz(f).textContent!;
    expect(t).toContain('Ráfaga de órdenes');
    expect(t).toContain('Órdenes en la ventana');
    expect(t).toContain('(2–1000)');
    expect(t).toContain('Con los valores por defecto');
    expect((raiz(f).querySelector('#VOLUMEN_ATIPICO-factor') as HTMLInputElement).step).toBe('0.1');
    expect((raiz(f).querySelector('#RAFAGA_ORDENES-max_ordenes') as HTMLInputElement).step).toBe(
      '1',
    );
  });

  it('guarda los cambios y muestra la fecha de configuración', async () => {
    const f = await crear();
    const umbral = raiz(f).querySelector('#RAFAGA_ORDENES-max_ordenes') as HTMLInputElement;
    umbral.value = '25';
    umbral.dispatchEvent(new Event('input'));
    const activa = raiz(f).querySelector('#RAFAGA_ORDENES-activa') as HTMLInputElement;
    activa.checked = false;
    activa.dispatchEvent(new Event('change'));
    f.detectChanges();
    (raiz(f).querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    const put = backend.expectOne('/api/admin/reglas-anomalia/RAFAGA_ORDENES');
    expect(put.request.method).toBe('PUT');
    expect(put.request.body.activa).toBe(false);
    expect(put.request.body.parametros.max_ordenes).toBe(25);
    put.flush(
      regla({
        activa: false,
        parametros: { ...regla().parametros, max_ordenes: 25 },
        actualizadaEn: '2026-11-14T02:00:00Z',
      }),
    );
    await f.whenStable();
    f.detectChanges();
    expect(raiz(f).textContent).toContain('Guardada');
    expect(raiz(f).textContent).toContain('Inactiva');
    expect(raiz(f).textContent).toContain('Configurada el');
  });

  it('marca el parámetro que ms09 rechaza', async () => {
    const f = await crear([regla()]);
    (raiz(f).querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    backend
      .expectOne('/api/admin/reglas-anomalia/RAFAGA_ORDENES')
      .flush({ campos: { max_ordenes: 'entre 2 y 1000' } }, { status: 400, statusText: 'x' });
    await f.whenStable();
    f.detectChanges();
    expect(raiz(f).querySelector('.error')!.textContent).toContain('entre 2 y 1000');
  });

  it('sin permiso para guardar', async () => {
    const f = await crear([regla()]);
    (raiz(f).querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    backend
      .expectOne('/api/admin/reglas-anomalia/RAFAGA_ORDENES')
      .flush({}, { status: 403, statusText: 'x' });
    await f.whenStable();
    f.detectChanges();
    expect(raiz(f).textContent).toContain('Solo el administrador configura las reglas');
  });

  it('error al guardar', async () => {
    const f = await crear([regla()]);
    (raiz(f).querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    backend
      .expectOne('/api/admin/reglas-anomalia/RAFAGA_ORDENES')
      .flush({}, { status: 500, statusText: 'x' });
    await f.whenStable();
    f.detectChanges();
    expect(raiz(f).textContent).toContain('No se pudo guardar');
  });

  it('errores al cargar', async () => {
    for (const [estado, texto] of [
      [403, 'Solo el administrador'],
      [500, 'No se pudieron cargar'],
    ] as const) {
      const f = TestBed.createComponent(ReglasAnomalia);
      f.detectChanges();
      backend
        .expectOne('/api/admin/reglas-anomalia')
        .flush({}, { status: estado, statusText: 'x' });
      await f.whenStable();
      f.detectChanges();
      expect(raiz(f).textContent).toContain(texto);
    }
  });
});
