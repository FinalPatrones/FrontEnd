// Tipos compartidos del dominio, con los nombres del inventario de pantallas
// (docs/frontend/inventario-pantallas.md) y de los requerimientos oficiales.

export type Rol = 'inversionista' | 'comisionista' | 'administrador' | 'oficial' | 'junta';

export interface Usuario {
  /** Id de ms01 (claim sub). Vacío en el acceso de demostración. */
  id?: string;
  nombre: string;
  rol: Rol;
  /** ACTIVO u OPERACIONES_RESTRINGIDAS (claim estado). */
  estado?: string;
  /** Premium es un estado del inversionista, no un rol. */
  premium: boolean;
}

/** Los 11 estados de la orden (requerimientos oficiales, CMP-05). */
export type EstadoOrden =
  | 'PENDIENTE'
  | 'FIRMADA_COMISIONISTA'
  | 'ENVIADA'
  | 'EN_EJECUCION'
  | 'EJECUTADA'
  | 'CANCELADA'
  | 'RECHAZADA'
  | 'EXPIRADA'
  | 'EN_REVISION'
  | 'FALLIDA'
  | 'DETENIDA';

export interface Cotizacion {
  ticker: string;
  empresa: string;
  precio: number;
  /** Precio de cierre anterior, base de la variación del día. */
  cierreAnterior: number;
  bid: number;
  ask: number;
  volumen: number;
  actualizado: Date;
  /** El proveedor (ms03) no responde: se muestra el último dato con su hora. */
  desactualizada: boolean;
}

export type EstadoMercado = 'abierto' | 'cerrado';

export interface Mercado {
  codigo: string;
  nombre: string;
  zonaHoraria: string;
  apertura: string;
  cierre: string;
  estado: EstadoMercado;
}

/**
 * Acción habilitada en un mercado (catálogo estático de ms02, HU-16 CA2). El
 * precio, el volumen y la capitalización NO vienen aquí: los sirve ms03 y la
 * pantalla los combina por ticker.
 */
export interface AccionMercado {
  ticker: string;
  empresa: string;
  /** Código del sector tal como lo entrega ms02, p. ej. TECNOLOGIA. */
  sector: string;
  /** Nombre legible del sector para la interfaz, p. ej. "Tecnología". */
  sectorNombre: string;
}
