import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { NotificacionesApi, PaginaNotificaciones } from '../../core/notificaciones';
import { Notificaciones } from './notificaciones';

function pagina(extra: Partial<PaginaNotificaciones> = {}): PaginaNotificaciones {
  return {
    items: [
      {
        id: 'e1:u',
        codigo: 'ORDEN_EJECUTADA',
        titulo: 'Orden ejecutada: AAPL',
        texto: 'Acciones UD: Su orden de compra de 10 AAPL se ejecutó a US$ 228,41.',
        enlace: '/app/ordenes/o-1',
        entregas: [
          { canal: 'correo', estado: 'enviado', intentos: 1, en: '2026-11-09T14:31:03Z' },
          {
            canal: 'telegram',
            estado: 'omitido',
            detalle: 'sin_vinculo',
            intentos: 0,
            en: '2026-11-09T14:31:03Z',
          },
        ],
        leida: false,
        creadaEn: '2026-11-09T14:31:02Z',
      },
      {
        id: 'e2:u',
        codigo: 'ORDEN_ESTADO',
        titulo: 'Orden de AAPL: enviada',
        texto: 'Acciones UD: Su orden de compra de AAPL se envió al bróker.',
        entregas: [],
        leida: true,
        creadaEn: '2026-11-09T14:30:00Z',
      },
    ],
    total: 2,
    noLeidas: 1,
    pagina: 1,
    tamano: 20,
    ...extra,
  };
}

describe('UI-INV-20 · centro de notificaciones', () => {
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  async function crear(respuesta = pagina()) {
    const fixture = TestBed.createComponent(Notificaciones);
    const req = backend.expectOne((r) => r.url === '/api/notificaciones');
    expect(req.request.params.get('pagina')).toBe('1');
    expect(req.request.params.get('soloNoLeidas')).toBe('false');
    req.flush(respuesta);
    await fixture.whenStable();
    return fixture;
  }

  const texto = (f: { nativeElement: HTMLElement }) => f.nativeElement.textContent ?? '';

  it('lista los avisos con su entrega por canal y sin el prefijo de SMS', async () => {
    const f = await crear();
    const t = texto(f);
    expect(t).toContain('Orden ejecutada: AAPL');
    expect(t).toContain('Su orden de compra de 10 AAPL');
    expect(t).not.toContain('Acciones UD: Su orden');
    expect(t).toContain('Correo · enviado');
    expect(t).toContain('Telegram · no enviado');
    expect(t).toContain('Solo en este centro');
    expect(t).toContain('2 notificaciones · 1 sin leer');
    expect(TestBed.inject(NotificacionesApi).noLeidas()).toBe(1);
  });

  it('marca una como leída y baja el contador', async () => {
    const f = await crear();
    const boton = [...(f.nativeElement as HTMLElement).querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Marcar como leída',
    )!;
    boton.click();
    backend.expectOne('/api/notificaciones/e1%3Au/leida').flush(null);
    await f.whenStable();
    expect(TestBed.inject(NotificacionesApi).noLeidas()).toBe(0);
    expect(texto(f)).not.toContain('Marcar como leída');
  });

  it('marca todas, filtra no leídas y abre el enlace', async () => {
    const f = await crear();
    const el = f.nativeElement as HTMLElement;
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

    // Toda la tarjeta lleva al detalle de la acción (el enlace viejo de la orden se redirige).
    (el.querySelector('li.aviso-item') as HTMLElement).click();
    backend.expectOne('/api/notificaciones/e1%3Au/leida').flush(null);
    expect(navegar).toHaveBeenCalledWith('/app/acciones/AAPL');
    // La segunda (ya leída, sin enlace) va a la acción por su título.
    (el.querySelectorAll('li.aviso-item')[1] as HTMLElement).click();
    expect(navegar).toHaveBeenLastCalledWith('/app/acciones/AAPL');

    [...el.querySelectorAll('button')]
      .find((b) => b.textContent?.includes('Marcar todas'))!
      .click();
    backend.expectOne('/api/notificaciones/leidas').flush({ marcadas: 0 });
    backend.expectOne((r) => r.url === '/api/notificaciones').flush(pagina({ noLeidas: 0 }));
    await f.whenStable();

    const filtro = el.querySelector('input[type=checkbox]') as HTMLInputElement;
    filtro.checked = true;
    filtro.dispatchEvent(new Event('change'));
    const req = backend.expectOne((r) => r.url === '/api/notificaciones');
    expect(req.request.params.get('soloNoLeidas')).toBe('true');
    req.flush(pagina({ items: [], total: 0, noLeidas: 0 }));
    await f.whenStable();
    expect(texto(f)).toContain('No tiene notificaciones sin leer.');
  });

  it('pagina de 20 en 20', async () => {
    const f = await crear(pagina({ total: 45 }));
    const el = f.nativeElement as HTMLElement;
    expect(texto(f)).toContain('1 / 3');
    [...el.querySelectorAll('.paginacion button')][1].dispatchEvent(new Event('click'));
    const req = backend.expectOne((r) => r.url === '/api/notificaciones');
    expect(req.request.params.get('pagina')).toBe('2');
    req.flush(pagina({ total: 45, pagina: 2 }));
    await f.whenStable();
    expect(texto(f)).toContain('2 / 3');
  });

  it('avisa si ms08 falla', async () => {
    const fixture = TestBed.createComponent(Notificaciones);
    backend
      .expectOne((r) => r.url === '/api/notificaciones')
      .flush({}, { status: 503, statusText: 'x' });
    await fixture.whenStable();
    expect(texto(fixture)).toContain('No se pudieron cargar las notificaciones.');
  });
});
