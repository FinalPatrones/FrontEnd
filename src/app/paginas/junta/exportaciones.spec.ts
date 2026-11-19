import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { Selector } from '../../compartido/formulario';
import { ExportacionesJunta } from './exportaciones';

describe('Exportaciones de la junta (UI-JUN-02)', () => {
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    backend = TestBed.inject(HttpTestingController);
    vi.spyOn(globalThis.URL, 'createObjectURL').mockReturnValue('blob:x');
    vi.spyOn(globalThis.URL, 'revokeObjectURL').mockImplementation(() => undefined);
  });

  afterEach(() => {
    backend.verify();
    vi.restoreAllMocks();
  });

  function descargar(f: ReturnType<typeof TestBed.createComponent<ExportacionesJunta>>) {
    const boton = [...(f.nativeElement as HTMLElement).querySelectorAll('button')].find((b) =>
      b.textContent!.includes('Descargar CSV'),
    )!;
    boton.click();
    f.detectChanges();
  }

  it('descarga el CSV con los trimestres elegidos y sin datos de demostración', async () => {
    const f = TestBed.createComponent(ExportacionesJunta);
    f.detectChanges();
    f.debugElement.query(By.directive(Selector)).componentInstance.valor.set(6);
    (
      f.nativeElement.querySelector('aud-interruptor button, aud-interruptor input') as HTMLElement
    ).click();
    f.detectChanges();
    descargar(f);
    const req = backend.expectOne((r) => r.url === '/api/reportes/junta/dashboard');
    expect(req.request.params.get('formato')).toBe('csv');
    expect(req.request.params.get('trimestres')).toBe('6');
    expect(req.request.params.get('sembrados')).toBe('false');
    req.flush(new Blob(['x']), {
      headers: {
        'Content-Disposition': 'attachment; filename="dashboard-junta-acciones-ud-2026-T4.csv"',
      },
    });
    await f.whenStable();
    f.detectChanges();
    expect(f.nativeElement.textContent).toContain(
      'Se descargó dashboard-junta-acciones-ud-2026-T4.csv',
    );
  });

  it('explica el 403 y los demás errores', async () => {
    const f = TestBed.createComponent(ExportacionesJunta);
    f.detectChanges();
    descargar(f);
    backend.expectOne(() => true).flush(null, { status: 403, statusText: 'x' });
    f.detectChanges();
    expect(f.nativeElement.textContent).toContain('Solo la junta directiva');
    descargar(f);
    backend.expectOne(() => true).flush(null, { status: 503, statusText: 'x' });
    f.detectChanges();
    expect(f.nativeElement.textContent).toContain('No fue posible generar la exportación');
  });
});
