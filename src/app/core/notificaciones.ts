import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';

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

/**
 * Centro de notificaciones de ms08 (UI-INV-20). Guarda el conteo de no leídas
 * para el contador de la barra superior.
 */
@Injectable({ providedIn: 'root' })
export class NotificacionesApi {
  private readonly http = inject(HttpClient);
  /** Avisos sin leer según la última respuesta de ms08. */
  readonly noLeidas = signal(0);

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
    return this.http
      .post<void>(`/api/notificaciones/${encodeURIComponent(id)}/leida`, null)
      .pipe(tap(() => this.noLeidas.update((n) => Math.max(0, n - 1))));
  }

  marcarTodas(): Observable<{ marcadas: number }> {
    return this.http
      .post<{ marcadas: number }>('/api/notificaciones/leidas', null)
      .pipe(tap(() => this.noLeidas.set(0)));
  }
}
