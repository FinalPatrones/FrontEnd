import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, Subject, filter, map, tap } from 'rxjs';
import { Sesion } from './sesion';
import { TiempoReal } from './tiempo-real';

/** Estado de un canal en un aviso de ms08. */
export interface EntregaNotificacion {
  canal: 'sms' | 'whatsapp' | 'correo' | 'telegram';
  estado: 'enviado' | 'simulado' | 'fallido' | 'omitido';
  detalle?: string;
  intentos: number;
  en: string;
}

/** Aviso del centro de notificaciones (GET /api/notificaciones, ms08). */
export interface Notificacion {
  id: string;
  codigo: string;
  titulo: string;
  texto: string;
  enlace?: string;
  entregas: EntregaNotificacion[];
  leida: boolean;
  creadaEn: string;
}

export interface PaginaNotificaciones {
  items: Notificacion[];
  total: number;
  noLeidas: number;
  pagina: number;
  tamano: number;
}

/** Ruta por tipo cuando el aviso no trae enlace (o trae uno viejo de ms08). */
const RUTA_POR_CODIGO: Record<string, string> = {
  BIENVENIDA: '/app/perfil',
  SALDO_ACTUALIZADO: '/app/fondos',
  MERCADO_APERTURA: '/app/mercados',
  MERCADO_CIERRE: '/app/mercados',
  HORARIO_MERCADO: '/app/mercados',
  RESTRICCION: '/cuenta-restringida',
  RESTRICCION_LEVANTADA: '/app/operar',
};

/** Avisos de ms08 que acompañan un cambio de estado de la cuenta en ms01 (AUD-226). */
const CAMBIAN_ESTADO = new Set(['RESTRICCION', 'RESTRICCION_LEVANTADA']);

/**
 * A dónde lleva un aviso: la acción (órdenes y alertas, con su gráfico), fondos
 * (depósitos y retiros), mercados o el perfil (bienvenida). Los avisos de órdenes
 * guardados antes llevaban a /app/ordenes/{id}: se redirigen a la acción, cuyo
 * ticker va en el título ("Orden ejecutada: AAPL").
 */
export function destinoAviso(n: Pick<Notificacion, 'codigo' | 'titulo' | 'enlace'>): string {
  if (n.enlace && !n.enlace.startsWith('/app/ordenes/')) {
    return n.enlace;
  }
  if (n.codigo.startsWith('ORDEN_') || n.codigo === 'ALERTA_PRECIO') {
    const ticker = /\b[A-Z]{1,5}\b/.exec(n.titulo)?.[0];
    if (ticker) {
      return `/app/acciones/${ticker}`;
    }
  }
  return n.enlace ?? RUTA_POR_CODIGO[n.codigo] ?? '/app/notificaciones';
}

const RECIENTES = 6;

/**
 * Centro de notificaciones de ms08 (UI-INV-20). Recibe los avisos nuevos por el
 * socket de ms13 (sin sondeo): actualiza el contador, la lista corta del panel de
 * la barra superior y emite `nuevas` para el toast.
 */
@Injectable({ providedIn: 'root' })
export class NotificacionesApi {
  private readonly http = inject(HttpClient);
  /** Avisos sin leer (ms08 al cargar, más los que llegan por el socket). */
  readonly noLeidas = signal(0);
  /** Últimos avisos para el panel de la barra superior. */
  readonly recientes = signal<Notificacion[]>([]);
  /** Avisos que llegan en vivo (toast). */
  readonly nuevas = new Subject<Notificacion>();

  private readonly sesion = inject(Sesion);

  constructor() {
    inject(TiempoReal)
      .mensajes.pipe(
        filter((m) => m.tipo === 'notificacion'),
        map((m) => m.datos as Notificacion),
        takeUntilDestroyed(),
      )
      .subscribe((n) => {
        this.noLeidas.update((c) => c + 1);
        this.recientes.update((r) => [n, ...r.filter((x) => x.id !== n.id)].slice(0, RECIENTES));
        this.nuevas.next(n);
        if (CAMBIAN_ESTADO.has(n.codigo)) {
          // El token lleva el estado: se renueva ya para mostrar (o quitar) el aviso
          // de cuenta restringida sin esperar a que venza.
          void this.sesion.renovarAhora();
        }
      });
  }

  /** Lista corta del panel. */
  cargarRecientes(): Observable<PaginaNotificaciones> {
    return this.listar(1, RECIENTES).pipe(tap((p) => this.recientes.set(p.items)));
  }

  listar(pagina = 1, tamano = 20, soloNoLeidas = false): Observable<PaginaNotificaciones> {
    return this.http
      .get<PaginaNotificaciones>('/api/notificaciones', {
        params: { pagina, tamano, soloNoLeidas },
      })
      .pipe(tap((p) => this.noLeidas.set(p.noLeidas)));
  }

  /** Solo el conteo (una página de un aviso). */
  contar(): Observable<PaginaNotificaciones> {
    return this.listar(1, 1, true);
  }

  marcarLeida(id: string): Observable<void> {
    return this.http.post<void>(`/api/notificaciones/${encodeURIComponent(id)}/leida`, null).pipe(
      tap(() => {
        this.noLeidas.update((n) => Math.max(0, n - 1));
        this.recientes.update((r) => r.map((x) => (x.id === id ? { ...x, leida: true } : x)));
      }),
    );
  }

  marcarTodas(): Observable<{ marcadas: number }> {
    return this.http.post<{ marcadas: number }>('/api/notificaciones/leidas', null).pipe(
      tap(() => {
        this.noLeidas.set(0);
        this.recientes.update((r) => r.map((x) => ({ ...x, leida: true })));
      }),
    );
  }
}
