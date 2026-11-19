// Tipos compartidos del dominio, con los nombres del inventario de pantallas
// (docs/frontend/inventario-pantallas.md) y de los requerimientos oficiales.

export type Rol = 'inversionista' | 'comisionista' | 'administrador' | 'oficial' | 'junta';

export interface Usuario {
  /** Id de ms01 (claim sub). Vacío en el acceso de demostración. */
  id?: string;
  nombre: string;
  rol: Rol;
  /**
   * Todos los roles del usuario (claim roles). Cada rol suma su sección al menú lateral y
   * abre su división; `rol` es solo el de entrada. Si falta, se toma [rol].
   */
  roles?: Rol[];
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

/** Cotización de una acción (ms03, GET /api/cotizaciones; ver core/cotizaciones.ts). */
export interface Cotizacion {
  ticker: string;
  /** Nombre de la empresa (catálogo de ms02); vacío si todavía no se conoce. */
  empresa: string;
  /** Precio del último trade. */
  precio: number;
  /** Cierre de la sesión anterior, base de la variación del día; null si no hay. */
  cierreAnterior: number | null;
  /** Variación del día en porcentaje (1.06 = 1,06 %); null sin cierre anterior. */
  variacionPct: number | null;
  /** Mejores ofertas de compra y venta; null fuera de horario (IEX) o sin oferta. */
  bid: number | null;
  ask: number | null;
  spread: number | null;
  volumen: number;
  /** Hora del último trade (con el mercado cerrado, la del cierre). */
  actualizado: Date;
  /** Cuándo ms03 consultó al proveedor. */
  obtenido: Date;
  /** Proveedor y feed, p. ej. "alpaca-iex". */
  fuente: string;
  /** El proveedor (ms03) no responde: se muestra el último dato con su hora. */
  desactualizada: boolean;
}

/** Acción del catálogo de ms02 (GET /api/mercados/{codigo}/acciones). */
export interface Accion {
  ticker: string;
  empresa: string;
  /** Código del sector en ms02 (TECNOLOGIA, SALUD, FINANCIERO, ENERGIA, CONSUMO). */
  sector: string;
  codigoMercado: string;
  habilitada: boolean;
}

/** Rangos del histórico que ofrece ms03 (GET /api/historico/{ticker}?rango=). */
export type RangoHistorico = '1D' | '1S' | '1M' | '3M' | '1A';

/** Barra OHLCV del histórico. */
export interface BarraHistorica {
  hora: Date;
  apertura: number;
  maximo: number;
  minimo: number;
  cierre: number;
  volumen: number;
}

/** Histórico de una acción con las estadísticas que calcula ms03. */
export interface Historico {
  ticker: string;
  rango: RangoHistorico;
  intervalo: string;
  barras: BarraHistorica[];
  /** Media de los precios de cierre del rango. */
  promedio: number;
  /** Precio más bajo y más alto negociados en el rango, con su hora. */
  minimo: number;
  minimoEn: Date;
  maximo: number;
  maximoEn: Date;
  variacion: number;
  variacionPct: number;
  /** Desviación de los cierres, volatilidad por barra (%) y entropía normalizada (S5-09); null si no hay. */
  desviacion: number | null;
  volatilidadPct: number | null;
  entropia: number | null;
  fuente: string;
  actualizado: Date;
  desactualizado: boolean;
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

/** Roles del usuario: los del token o, si no vienen, el de entrada. */
export function rolesDe(usuario: Pick<Usuario, 'rol' | 'roles'>): Rol[] {
  return usuario.roles?.length ? usuario.roles : [usuario.rol];
}
