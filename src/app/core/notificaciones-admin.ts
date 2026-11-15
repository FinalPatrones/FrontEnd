import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

/** A quién llega una plantilla (ms08). */
export type Destinatarios = 'PREFERENCIAS' | 'CORREO' | 'INTERESADOS' | 'EQUIPO';

export interface AvisoEjemplo {
  codigo: string;
  titulo: string;
  texto: string;
  asunto: string;
  html: string;
  enlace?: string;
}

/** GET /api/admin/plantillas (ms08): plantillas en el código con un ejemplo ficticio. */
export interface Plantilla {
  codigo: string;
  nombre: string;
  descripcion: string;
  eventos: string[];
  destinatarios: Destinatarios;
  ejemplo: AvisoEjemplo;
}

export interface EntregaAdmin {
  canal: string;
  estado: 'enviado' | 'simulado' | 'fallido' | 'omitido';
  proveedorId?: string;
  detalle?: string;
  intentos: number;
  en: string;
}

export interface AvisoFallido {
  id: string;
  eventId: string;
  destinatario: string;
  codigo: string;
  titulo: string;
  texto: string;
  entregas: EntregaAdmin[];
  creadaEn: string;
}

export interface PaginaFallidos {
  items: AvisoFallido[];
  total: number;
  pagina: number;
  tamano: number;
}

/** Administración de notificaciones (UI-ADM-06) contra ms08. */
@Injectable({ providedIn: 'root' })
export class NotificacionesAdminApi {
  private readonly http = inject(HttpClient);

  plantillas(): Observable<Plantilla[]> {
    return this.http.get<Plantilla[]>('/api/admin/plantillas');
  }

  fallidos(pagina = 1, tamano = 20): Observable<PaginaFallidos> {
    return this.http.get<PaginaFallidos>('/api/admin/envios/fallidos', {
      params: { pagina, tamano },
    });
  }

  reintentar(id: string): Observable<AvisoFallido> {
    return this.http.post<AvisoFallido>(
      `/api/admin/envios/${encodeURIComponent(id)}/reintentar`,
      null,
    );
  }
}
