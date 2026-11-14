import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

/**
 * Administración de mercados de ms02 (/api/admin/mercados, AUD-170, escenario 7). Solo
 * rol ADMINISTRADOR. Cada cambio se aplica de inmediato y ms02 publica
 * HorarioMercadoCambiado: ms04 pasa a En Revisión las órdenes en cola y ms08 avisa a
 * los suscritos. Las horas van en hora local del mercado (HH:MM).
 */

export type DiaSemana =
  'LUNES' | 'MARTES' | 'MIERCOLES' | 'JUEVES' | 'VIERNES' | 'SABADO' | 'DOMINGO';

export const DIAS_SEMANA: readonly DiaSemana[] = [
  'LUNES',
  'MARTES',
  'MIERCOLES',
  'JUEVES',
  'VIERNES',
  'SABADO',
  'DOMINGO',
];

export interface FranjaDia {
  dia: DiaSemana;
  apertura: string;
  cierre: string;
}

export interface FeriadoAdmin {
  id: number;
  fecha: string;
  nombre: string;
  tipo: 'feriado' | 'horario_especial';
  cerrado: boolean;
  apertura: string | null;
  cierre: string | null;
}

export type TipoRestriccion = 'suspension' | 'limite_operacion' | 'horario_restringido' | 'otro';

export interface RestriccionAdmin {
  id: string;
  alcance: 'mercado' | 'accion';
  ticker: string | null;
  tipo: TipoRestriccion;
  descripcion: string;
  desde: string;
  hasta: string;
  activa: boolean;
}

export interface MercadoAdmin {
  codigo: string;
  nombre: string;
  zonaHoraria: string;
  horarios: FranjaDia[];
  feriados: FeriadoAdmin[];
  restricciones: RestriccionAdmin[];
  estado: {
    abierto: boolean;
    motivo: string;
    proximaApertura: string | null;
    proximoCierre: string | null;
  };
  eventoId?: string | null;
}

export interface NuevoFeriado {
  fecha: string;
  descripcion: string;
  cerrado: boolean;
  apertura?: string;
  cierre?: string;
}

export interface NuevaRestriccion {
  alcance: 'mercado' | 'accion';
  ticker?: string;
  tipo: TipoRestriccion;
  descripcion: string;
  desde: string;
  hasta: string;
}

/** Detalle de un error RFC 7807 de ms02: el `detail` o el primer error de campo. */
export function detalleErrorMs02(error: unknown): string | null {
  if (!(error instanceof HttpErrorResponse) || !error.error || typeof error.error !== 'object') {
    return null;
  }
  const cuerpo = error.error as { detail?: unknown; errores?: Record<string, unknown> };
  if (cuerpo.errores && typeof cuerpo.errores === 'object') {
    for (const [campo, valor] of Object.entries(cuerpo.errores)) {
      const primero = Array.isArray(valor) ? valor[0] : valor;
      if (typeof primero === 'string') {
        return `${campo}: ${primero}`;
      }
      if (primero && typeof primero === 'object') {
        return `${campo}: ${JSON.stringify(primero)}`;
      }
    }
  }
  return typeof cuerpo.detail === 'string' ? cuerpo.detail : null;
}

@Injectable({ providedIn: 'root' })
export class MercadosAdminApi {
  private readonly http = inject(HttpClient);

  private ruta(codigo: string, resto = ''): string {
    return `/api/admin/mercados/${encodeURIComponent(codigo)}${resto}`;
  }

  ver(codigo: string): Observable<MercadoAdmin> {
    return this.http.get<MercadoAdmin>(this.ruta(codigo));
  }

  /** Reemplaza el horario semanal: los días que no vienen no operan. */
  cambiarHorario(codigo: string, horarios: FranjaDia[], motivo: string): Observable<MercadoAdmin> {
    return this.http.put<MercadoAdmin>(this.ruta(codigo, '/horario'), { horarios, motivo });
  }

  registrarFeriado(codigo: string, feriado: NuevoFeriado): Observable<FeriadoAdmin> {
    return this.http.post<FeriadoAdmin>(this.ruta(codigo, '/feriados'), feriado);
  }

  quitarFeriado(codigo: string, fecha: string): Observable<void> {
    return this.http.delete<void>(this.ruta(codigo, `/feriados/${encodeURIComponent(fecha)}`));
  }

  crearRestriccion(codigo: string, r: NuevaRestriccion): Observable<RestriccionAdmin> {
    return this.http.post<RestriccionAdmin>(this.ruta(codigo, '/restricciones'), r);
  }

  retirarRestriccion(codigo: string, id: string): Observable<void> {
    return this.http.delete<void>(this.ruta(codigo, `/restricciones/${encodeURIComponent(id)}`));
  }
}
