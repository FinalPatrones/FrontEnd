import { Rol, Usuario } from './modelos';

/** Claims del access token que emite ms01 (contratos de ms01). */
export interface ClaimsMs01 {
  sub: string;
  exp: number;
  iat?: number;
  nombre?: string;
  roles?: string[];
  estado?: string;
  /** Proyección de la suscripción de ms11 (SuscripcionActivada/Cancelada). */
  premium?: boolean;
}

/** Roles de ms01 → roles del frontend (divisiones del inventario de pantallas). */
const ROLES: Record<string, Rol> = {
  ADMINISTRADOR: 'administrador',
  OFICIAL_CUMPLIMIENTO: 'oficial',
  JUNTA_DIRECTIVA: 'junta',
  COMISIONISTA: 'comisionista',
  INVERSIONISTA: 'inversionista',
};

/**
 * Si un usuario tiene varios roles, entra por el de mayor alcance; el resto aparece como
 * secciones del menú lateral. Entre inversionista y comisionista se entra como
 * inversionista: desde su inicio hay un acceso directo a la interfaz de comisionista.
 */
const PRIORIDAD: Rol[] = ['administrador', 'oficial', 'junta', 'inversionista', 'comisionista'];

/** Roles conocidos del token en el orden de PRIORIDAD. */
export function rolesConocidos(roles: string[] = []): Rol[] {
  const propios = new Set(roles.map((r) => ROLES[r]).filter(Boolean));
  return PRIORIDAD.filter((r) => propios.has(r));
}

/**
 * Lee la carga útil del JWT sin validar la firma: la validación real la hacen
 * inf01 (auth_request) y cada servicio. Aquí solo se usa para mostrar el nombre,
 * elegir la división y saber cuándo vence.
 */
export function leerClaims(token: string): ClaimsMs01 {
  const partes = token.split('.');
  if (partes.length !== 3) {
    throw new Error('Token mal formado');
  }
  const base64 = partes[1].replace(/-/g, '+').replace(/_/g, '/');
  const relleno = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const bytes = Uint8Array.from(atob(relleno), (c) => c.charCodeAt(0));
  const claims = JSON.parse(new TextDecoder().decode(bytes)) as ClaimsMs01;
  if (!claims.sub || typeof claims.exp !== 'number') {
    throw new Error('Token sin sub o exp');
  }
  return claims;
}

export function rolPrincipal(roles: string[] = []): Rol | null {
  return rolesConocidos(roles)[0] ?? null;
}

export function usuarioDesdeClaims(claims: ClaimsMs01): Usuario {
  const rol = rolPrincipal(claims.roles);
  if (!rol) {
    throw new Error('El token no trae un rol conocido');
  }
  return {
    id: claims.sub,
    nombre: claims.nombre?.trim() || 'Usuario',
    rol,
    roles: rolesConocidos(claims.roles),
    estado: claims.estado,
    premium: claims.premium === true,
  };
}
