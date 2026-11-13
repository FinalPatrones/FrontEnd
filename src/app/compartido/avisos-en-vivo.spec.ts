import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Subject } from 'rxjs';
import { Notificacion, NotificacionesApi, destinoAviso } from '../core/notificaciones';
import { Sesion } from '../core/sesion';
import { MensajeTiempoReal, TiempoReal } from '../core/tiempo-real';
import { PanelAvisos } from './panel-avisos';
import { DURACION_TOAST_MS, ToastsAvisos } from './toasts-avisos';

function aviso(extra: Partial<Notificacion> = {}): Notificacion {
  return {
    id: 'e1:u',
    codigo: 'ORDEN_EJECUTADA',
    titulo: 'Orden ejecutada: AAPL',
    texto: 'Acciones UD: Su orden de compra de 10 AAPL se ejecutó.',
    enlace: '/app/acciones/AAPL',
    entregas: [],
    leida: false,
    creadaEn: '2026-11-09T14:31:02Z',
    ...extra,
  };
}

describe('destino de cada aviso', () => {
  it.each([
    [aviso(), '/app/acciones/AAPL'],
    [aviso({ enlace: '/app/ordenes/o-1' }), '/app/acciones/AAPL'],
    [
      aviso({ codigo: 'ORDEN_ESTADO', titulo: 'Orden de MSFT: enviada', enlace: undefined }),
      '/app/acciones/MSFT',
    ],
    [
      aviso({
        codigo: 'ALERTA_PRECIO',
        titulo: 'Alerta de precio: TSLA ≥ US$ 250,00',
        enlace: undefined,
      }),
      '/app/acciones/TSLA',
    ],
    [
      aviso({
        codigo: 'BIENVENIDA',
        titulo: 'Bienvenido a Acciones UD',
        enlace: '/app/perfil/preferencias',
      }),
      '/app/perfil/preferencias',
    ],
    [
      aviso({ codigo: 'BIENVENIDA', titulo: 'Bienvenido a Acciones UD', enlace: undefined }),
      '/app/perfil',
    ],
    [
      aviso({ codigo: 'SALDO_ACTUALIZADO', titulo: 'Depósito de US$ 150,00', enlace: undefined }),
      '/app/fondos',
    ],
    [
      aviso({ codigo: 'HORARIO_MERCADO', titulo: 'Cambio de horario en NYSE', enlace: undefined }),
      '/app/mercados',
    ],
    [
      aviso({ codigo: 'ORDEN_ESTADO', titulo: 'sin ticker', enlace: undefined }),
      '/app/notificaciones',
    ],
    [
      aviso({
        codigo: 'RESTRICCION',
        titulo: 'Sus operaciones fueron restringidas',
        enlace: undefined,
      }),
      '/cuenta-restringida',
    ],
    [
      aviso({
        codigo: 'RESTRICCION_LEVANTADA',
        titulo: 'Ya puede volver a operar',
        enlace: undefined,
      }),
      '/app/operar',
    ],
  ])('%#', (n, ruta) => {
    expect(destinoAviso(n)).toBe(ruta);
  });
});

describe('avisos en vivo (toast y panel de la barra)', () => {
  let backend: HttpTestingController;
  let socket: Subject<MensajeTiempoReal>;
  let navegar: ReturnType<typeof vi.fn<(url: unknown) => Promise<boolean>>>;

  beforeEach(() => {
    socket = new Subject();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: TiempoReal, useValue: { mensajes: socket } },
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    navegar = vi.fn<(url: unknown) => Promise<boolean>>().mockResolvedValue(true);
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockImplementation(navegar);
  });

  afterEach(() => {
    backend.verify();
    vi.useRealTimers();
  });

  it('un aviso del socket muestra el toast, sube el contador y lleva a la acción', () => {
    vi.useFakeTimers();
    const f = TestBed.createComponent(ToastsAvisos);
    const api = TestBed.inject(NotificacionesApi);
    socket.next({ tipo: 'notificacion', datos: aviso() });
    socket.next({ tipo: 'tick', datos: {} });
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Orden ejecutada: AAPL');
    expect(el.textContent).not.toContain('Acciones UD: Su orden');
    expect(api.noLeidas()).toBe(1);
    expect(api.recientes()).toHaveLength(1);

    (el.querySelector('.toast') as HTMLElement).click();
    backend.expectOne('/api/notificaciones/e1%3Au/leida').flush(null);
    expect(navegar).toHaveBeenCalledWith('/app/acciones/AAPL');
    expect(api.noLeidas()).toBe(0);
    f.detectChanges();
    expect(el.querySelector('.toast')).toBeNull();

    // Se va solo a los segundos y se puede cerrar con la ✕.
    socket.next({
      tipo: 'notificacion',
      datos: aviso({ id: 'e2:u', titulo: 'Depósito', codigo: 'SALDO_ACTUALIZADO' }),
    });
    socket.next({ tipo: 'notificacion', datos: aviso({ id: 'e3:u' }) });
    f.detectChanges();
    expect(el.querySelectorAll('.toast')).toHaveLength(2);
    (el.querySelector('.cerrar') as HTMLElement).click();
    f.detectChanges();
    expect(el.querySelectorAll('.toast')).toHaveLength(1);
    vi.advanceTimersByTime(DURACION_TOAST_MS);
    f.detectChanges();
    expect(el.querySelector('.toast')).toBeNull();
    f.destroy();
  });

  it('un aviso de restricción o de levantamiento renueva el token para mostrar el estado nuevo', () => {
    const renovar = vi.spyOn(TestBed.inject(Sesion), 'renovarAhora').mockResolvedValue(true);
    TestBed.inject(NotificacionesApi);
    socket.next({ tipo: 'notificacion', datos: aviso() });
    expect(renovar).not.toHaveBeenCalled();
    socket.next({
      tipo: 'notificacion',
      datos: aviso({ id: 'r1:u', codigo: 'RESTRICCION', enlace: '/cuenta-restringida' }),
    });
    socket.next({
      tipo: 'notificacion',
      datos: aviso({ id: 'r2:u', codigo: 'RESTRICCION_LEVANTADA', enlace: undefined }),
    });
    expect(renovar).toHaveBeenCalledTimes(2);
  });

  it('el panel lista los últimos, marca todo como leído al abrirse y redirige', async () => {
    const f = TestBed.createComponent(PanelAvisos);
    const api = TestBed.inject(NotificacionesApi);
    api.noLeidas.set(2);
    await f.whenStable();
    const el = f.nativeElement as HTMLElement;
    expect(el.querySelector('.contador')?.textContent).toContain('2');

    (el.querySelector('button') as HTMLElement).click();
    const lista = backend.expectOne(
      (r) => r.url === '/api/notificaciones' && r.params.get('tamano') === '6',
    );
    lista.flush({
      items: [
        aviso(),
        aviso({
          id: 'e2:u',
          codigo: 'BIENVENIDA',
          titulo: 'Bienvenido a Acciones UD',
          enlace: '/app/perfil',
          leida: true,
        }),
      ],
      total: 2,
      noLeidas: 1,
      pagina: 1,
      tamano: 6,
    });
    backend.expectOne('/api/notificaciones/leidas').flush({ marcadas: 1 });
    await f.whenStable();
    expect(api.noLeidas()).toBe(0);
    expect(el.querySelector('.contador')).toBeNull();
    expect(el.querySelectorAll('.aviso')).toHaveLength(2);
    expect(el.querySelector('.aviso.nueva')?.textContent).toContain('Orden ejecutada');
    expect(el.textContent).toContain('Ver todas las notificaciones');

    (el.querySelectorAll('.aviso')[1] as HTMLElement).click();
    expect(navegar).toHaveBeenCalledWith('/app/perfil');
    await f.whenStable();
    expect(el.querySelector('.panel')).toBeNull();
  });

  it('el panel se cierra con Escape, con un clic afuera o con el mismo botón', async () => {
    const f = TestBed.createComponent(PanelAvisos);
    const el = f.nativeElement as HTMLElement;
    const abrir = async () => {
      (el.querySelector('button') as HTMLElement).click();
      backend
        .expectOne((r) => r.url === '/api/notificaciones')
        .flush({ items: [], total: 0, noLeidas: 0, pagina: 1, tamano: 6 });
      await f.whenStable();
    };
    await abrir();
    expect(el.textContent).toContain('Aún no tiene notificaciones.');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await f.whenStable();
    expect(el.querySelector('.panel')).toBeNull();

    await abrir();
    document.body.click();
    await f.whenStable();
    expect(el.querySelector('.panel')).toBeNull();

    await abrir();
    (el.querySelector('button') as HTMLElement).click();
    await f.whenStable();
    expect(el.querySelector('.panel')).toBeNull();
  });

  it('si ms08 falla al abrir el panel, no se queda cargando', async () => {
    const f = TestBed.createComponent(PanelAvisos);
    const el = f.nativeElement as HTMLElement;
    (el.querySelector('button') as HTMLElement).click();
    backend
      .expectOne((r) => r.url === '/api/notificaciones')
      .flush({}, { status: 503, statusText: 'x' });
    await f.whenStable();
    expect(el.textContent).not.toContain('Cargando');
  });
});
