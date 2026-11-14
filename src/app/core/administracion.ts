import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Opcion } from './catalogos-registro';

export type RolInterno =
  'COMISIONISTA' | 'ADMINISTRADOR' | 'OFICIAL_CUMPLIMIENTO' | 'JUNTA_DIRECTIVA';
export type EstadoAsignable = 'ACTIVO' | 'INACTIVO' | 'OPERACIONES_RESTRINGIDAS';

/** Certificación del comisionista (HU-09 CA3); `vigenteHasta` en AAAA-MM-DD, futura. */
export interface Certificacion {
  numero: string;
  entidad: string;
  vigenteHasta: string;
}

/** Usuario de /api/admin/usuarios (ms01); sin contraseña ni datos del bróker. */
export interface UsuarioAdmin {
  id: string;
  correo: string;
  nombre: string;
  apellido: string;
  telefono: string;
  roles: string[];
  estado: string;
  creadoEn: string;
  estadoCambiadoEn?: string;
  certificacion?: Certificacion;
  /** Usuario de prueba: entra y mueve fondos sin el código de la verificación en dos pasos. */
  mfaExento?: boolean;
}

export interface PaginaUsuarios {
  contenido: UsuarioAdmin[];
  pagina: number;
  tamano: number;
  total: number;
}

export interface FiltroUsuarios {
  rol?: string;
  estado?: string;
  texto?: string;
  pagina?: number;
  tamano?: number;
}

export interface NuevoUsuarioInterno {
  nombre: string;
  apellido: string;
  correo: string;
  /** E.164, p. ej. +573001234567. */
  telefono: string;
  roles: RolInterno[];
  certificacion?: Certificacion;
}

export const ROLES_INTERNOS: Opcion<RolInterno>[] = [
  { codigo: 'COMISIONISTA', nombre: 'cat.rol.COMISIONISTA' },
  { codigo: 'OFICIAL_CUMPLIMIENTO', nombre: 'cat.rol.OFICIAL_CUMPLIMIENTO' },
  { codigo: 'JUNTA_DIRECTIVA', nombre: 'cat.rol.JUNTA_DIRECTIVA' },
  { codigo: 'ADMINISTRADOR', nombre: 'cat.rol.ADMINISTRADOR' },
];

export const ESTADOS_ASIGNABLES: Opcion<EstadoAsignable>[] = [
  { codigo: 'ACTIVO', nombre: 'cat.estadoUsuario.ACTIVO' },
  { codigo: 'OPERACIONES_RESTRINGIDAS', nombre: 'cat.estadoUsuario.OPERACIONES_RESTRINGIDAS' },
  { codigo: 'INACTIVO', nombre: 'cat.estadoUsuario.INACTIVO' },
];

/**
 * Administración de usuarios (UI-ADM-02, HU-09, CU-26) contra /api/admin/usuarios
 * de ms01. Solo para el rol ADMINISTRADOR: ms01 responde 403 a cualquier otro y lo
 * deja en su log de auditoría.
 */
@Injectable({ providedIn: 'root' })
export class Administracion {
  private readonly http = inject(HttpClient);

  listar(filtro: FiltroUsuarios = {}): Observable<PaginaUsuarios> {
    let params = new HttpParams();
    for (const [clave, valor] of Object.entries(filtro)) {
      if (valor !== undefined && valor !== null && valor !== '') {
        params = params.set(clave, String(valor));
      }
    }
    return this.http.get<PaginaUsuarios>('/api/admin/usuarios', { params });
  }

  detalle(id: string): Observable<UsuarioAdmin> {
    return this.http.get<UsuarioAdmin>(`/api/admin/usuarios/${encodeURIComponent(id)}`);
  }

  /** 201 ACTIVO sin contraseña: la persona la define con "¿Olvidó su contraseña?". */
  crear(datos: NuevoUsuarioInterno): Observable<UsuarioAdmin> {
    return this.http.post<UsuarioAdmin>('/api/admin/usuarios', datos);
  }

  /** Reemplaza el conjunto completo de roles; revoca los tokens del usuario. */
  cambiarRoles(
    id: string,
    roles: string[],
    certificacion?: Certificacion,
  ): Observable<UsuarioAdmin> {
    return this.http.patch<UsuarioAdmin>(`/api/admin/usuarios/${encodeURIComponent(id)}/roles`, {
      roles,
      ...(certificacion ? { certificacion } : {}),
    });
  }

  /**
   * Usuarios de prueba: `exigido=false` apaga la verificación en dos pasos (el login no pide
   * código, los depósitos y retiros tampoco, y una cuenta que no confirmó el código del
   * registro queda activa); `true` la vuelve a exigir y cierra sus sesiones.
   */
  cambiarMfa(id: string, exigido: boolean): Observable<UsuarioAdmin> {
    return this.http.patch<UsuarioAdmin>(`/api/admin/usuarios/${encodeURIComponent(id)}/mfa`, {
      exigido,
    });
  }

  /** Publica `UsuarioEstadoCambiado` con el administrador como actor. */
  cambiarEstado(id: string, estado: EstadoAsignable, motivo: string): Observable<UsuarioAdmin> {
    return this.http.patch<UsuarioAdmin>(`/api/admin/usuarios/${encodeURIComponent(id)}/estado`, {
      estado,
      motivo,
    });
  }
}
