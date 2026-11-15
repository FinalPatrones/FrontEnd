import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

/** Fondo de Acciones UD (ms06, /api/admin/comisiones/fondo): administrador y junta directiva. */

export interface TotalesFondo {
  movimientos: number;
  accionesUd: number;
  comisiones: number;
  comisionistas: number;
  volumen: number;
  conComisionista: number;
}

export interface ResumenFondo {
  saldo: number;
  movimientosTotales: number;
  periodo: TotalesFondo;
  porMes: { mes: string; movimientos: number; accionesUd: number; comisiones: number }[];
  consistente: boolean;
  problemas: string[];
}

export interface MovimientoFondo {
  id: string;
  secuencia: number;
  tipo: string;
  monto: number;
  saldo: number;
  base: number;
  porcentaje: number;
  comisionTotal: number;
  parteComisionista: number;
  movimientoId: string;
  ordenId: string | null;
  usuarioId: string;
  comisionistaId: string | null;
  tipoMovimiento: string;
  ticker: string | null;
  ocurridoEn: string;
}

export interface PaginaFondo {
  contenido: MovimientoFondo[];
  pagina: number;
  tamano: number;
  total: number;
}

export interface FiltroFondo {
  desde?: string;
  hasta?: string;
  comisionista?: string;
}

function parametros(filtro: FiltroFondo): Record<string, string> {
  return Object.fromEntries(Object.entries(filtro).filter(([, v]) => !!v)) as Record<
    string,
    string
  >;
}

@Injectable({ providedIn: 'root' })
export class FondoApi {
  private readonly http = inject(HttpClient);

  resumen(filtro: FiltroFondo = {}): Observable<ResumenFondo> {
    return this.http.get<ResumenFondo>('/api/admin/comisiones/fondo', {
      params: parametros(filtro),
    });
  }

  movimientos(filtro: FiltroFondo, pagina = 0, tamano = 25): Observable<PaginaFondo> {
    return this.http.get<PaginaFondo>('/api/admin/comisiones/fondo/movimientos', {
      params: { ...parametros(filtro), pagina, tamano },
    });
  }

  /** CSV con el JWT (un enlace directo no lo enviaría). */
  csv(filtro: FiltroFondo): Observable<Blob> {
    return this.http.get('/api/admin/comisiones/fondo/movimientos.csv', {
      params: parametros(filtro),
      responseType: 'blob',
    });
  }
}
