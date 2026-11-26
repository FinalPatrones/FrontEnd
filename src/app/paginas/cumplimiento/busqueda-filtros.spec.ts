import { elegirPorNombre } from '../../pruebas/formularios';
import { By } from '@angular/platform-browser';
import { SelectorFecha } from '../../compartido/formulario';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { RegistroAuditoria } from '../../core/auditoria';
import { BusquedaAuditoria } from './busqueda';

function registro(secuencia: number, extra: Partial<RegistroAuditoria> = {}): RegistroAuditoria {
  return {
    secuencia,
    eventId: `e-${secuencia}`,
    tipo: 'OrdenCreada',
    productor: 'ms04',
    ocurridoEn: '2026-11-10T15:00:00Z',
    registradoEn: '2026-11-10T15:00:01Z',
    usuarioId: 'u-1',
    ordenId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    evento: { tipo: 'OrdenCreada' },
    hashAnterior: '0'.repeat(64),
    hash: '1'.repeat(64),
    ...extra,
  };
}

describe('UI-OFC-02 · filtros y enlace a la traza (S6-06, AUD-172)', () => {
  let backend: HttpTestingController;
  let consulta: { queryParamMap: ReturnType<typeof convertToParamMap> };

  beforeEach(() => {
    consulta = { queryParamMap: convertToParamMap({}) };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: consulta },
        },
      ],
    });
    backend = TestBed.inject(HttpTestingController);
  });

  function configurar(parametros: Record<string, string> = {}) {
    consulta.queryParamMap = convertToParamMap(parametros);
  }

  afterEach(() => backend?.verify());

  const raiz = (f: ComponentFixture<BusquedaAuditoria>) => f.nativeElement as HTMLElement;

  async function responder(
    f: ComponentFixture<BusquedaAuditoria>,
    cuerpo: object,
    verificar: (p: URLSearchParams) => void = () => undefined,
  ) {
    const peticion = backend.expectOne((r) => r.url === '/api/auditoria/eventos');
    verificar(new URLSearchParams(peticion.request.params.toString()));
    peticion.flush(cuerpo);
    await f.whenStable();
    f.detectChanges();
  }

  function escribir(f: ComponentFixture<BusquedaAuditoria>, selector: string, valor: string) {
    const el = raiz(f).querySelector(selector) as HTMLInputElement | HTMLSelectElement;
    el.value = valor;
    el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input'));
    f.detectChanges();
  }

  it('aplica los filtros y los conserva al cargar más', async () => {
    configurar();
    const f = TestBed.createComponent(BusquedaAuditoria);
    f.detectChanges();
    await responder(f, { eventos: [registro(9)], siguiente: null, datosCompletos: true });
    await f.whenStable();
    escribir(f, 'input[name=ticker]', 'aapl');
    escribir(f, 'input[name=tipo]', 'OrdenEjecutada');
    elegirPorNombre(f, 'estado', 'EJECUTADA');
    // CMP-26: "Desde" es el primer selector de fecha.
    f.debugElement
      .queryAll(By.directive(SelectorFecha))[0]
      .componentInstance.valor.set('2026-11-10');
    f.detectChanges();
    escribir(f, 'input[name=usuario]', '   ');
    (raiz(f).querySelector('form.filtros') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await responder(f, { eventos: [registro(8)], siguiente: 8 }, (p) => {
      expect(p.get('ticker')).toBe('aapl');
      expect(p.get('tipo')).toBe('OrdenEjecutada');
      expect(p.get('estado')).toBe('EJECUTADA');
      expect(p.get('desde')).toBe('2026-11-10');
      expect(p.has('usuario')).toBe(false);
    });
    const mas = [...raiz(f).querySelectorAll('button')].find((b) =>
      b.textContent!.includes('Cargar más'),
    )!;
    mas.click();
    await responder(f, { eventos: [registro(7)], siguiente: null }, (p) => {
      expect(p.get('antes')).toBe('8');
      expect(p.get('ticker')).toBe('aapl');
    });
    expect(raiz(f).querySelectorAll('tbody tr').length).toBe(2);
  });

  it('enlaza cada orden a su traza y avisa que solo se muestra la cédula (S7-06)', async () => {
    configurar();
    const f = TestBed.createComponent(BusquedaAuditoria);
    f.detectChanges();
    await responder(f, {
      eventos: [registro(2), registro(1, { ordenId: undefined, tipo: 'UsuarioRegistrado' })],
      siguiente: null,
      datosCompletos: false,
      datoPersonalVisible: 'cedula',
    });
    const enlace = raiz(f).querySelector('tbody a') as HTMLAnchorElement;
    expect(enlace.getAttribute('href')).toBe(
      '/cumplimiento/ordenes/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    );
    expect(raiz(f).querySelectorAll('tbody a').length).toBe(1);
    expect(raiz(f).textContent).toContain('solo se muestra la cédula');
    expect(raiz(f).textContent).toContain('***');
  });

  it('filtra por cédula en el cliente sobre los eventos cargados (S7-06)', async () => {
    configurar();
    const f = TestBed.createComponent(BusquedaAuditoria);
    f.detectChanges();
    await responder(f, {
      eventos: [
        registro(3, { cedula: { numeroDocumento: '1012345678', tipoDocumento: 'CC' } }),
        registro(2, { cedula: { numeroDocumento: '2029384756', tipoDocumento: 'CC' } }),
        registro(1), // sin cédula
      ],
      siguiente: null,
      datosCompletos: false,
      datoPersonalVisible: 'cedula',
    });
    // Sin filtro: se ven las 3 filas de datos.
    expect(raiz(f).querySelectorAll('tbody tr').length).toBe(3);
    // Al escribir una cédula, el filtro es client-side (no dispara otra petición).
    escribir(f, 'input[name=cedula]', '1012');
    expect(raiz(f).querySelectorAll('tbody tr').length).toBe(1);
    expect(raiz(f).querySelector('tbody tr')!.textContent).toContain('1012345678');
    // Una cédula que no está: estado vacío con el número buscado.
    escribir(f, 'input[name=cedula]', '9999');
    expect(raiz(f).querySelector('tbody tr')).toBeNull();
    expect(raiz(f).textContent).toContain('9999');
  });

  it('toma usuario y orden de la URL y limpia los filtros', async () => {
    configurar({ usuario: 'u-9', orden: 'o-9' });
    const f = TestBed.createComponent(BusquedaAuditoria);
    f.detectChanges();
    await responder(f, { eventos: [], siguiente: null }, (p) => {
      expect(p.get('usuario')).toBe('u-9');
      expect(p.get('orden')).toBe('o-9');
    });
    await f.whenStable();
    expect((raiz(f).querySelector('input[name=usuario]') as HTMLInputElement).value).toBe('u-9');
    const limpiar = [...raiz(f).querySelectorAll('button')].find(
      (b) => b.textContent!.trim() === 'Limpiar',
    )!;
    limpiar.click();
    await responder(f, { eventos: [], siguiente: null }, (p) => {
      expect(p.has('usuario')).toBe(false);
      expect(p.has('orden')).toBe(false);
    });
  });

  it('muestra qué filtros rechazó ms09', async () => {
    configurar();
    const f = TestBed.createComponent(BusquedaAuditoria);
    f.detectChanges();
    backend
      .expectOne((r) => r.url === '/api/auditoria/eventos')
      .flush(
        { error: 'PARAMETRO_INVALIDO', campos: { usuario: 'UUID', desde: 'fecha' } },
        { status: 400, statusText: 'Bad Request' },
      );
    await f.whenStable();
    f.detectChanges();
    const alerta = raiz(f).querySelector('[role=alert]')!.textContent!;
    expect(alerta).toContain('Revise los filtros');
    expect(alerta).toContain('Usuario');
    expect(alerta).toContain('Desde');
  });
});
