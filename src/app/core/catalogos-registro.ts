import { NivelExperiencia, OrigenFondos, TipoDocumento } from './autenticacion';

/**
 * Opción de un catálogo: el código que espera ms01 y lo que ve el usuario.
 * `nombre` es la clave de traducción (i18n → cat.<grupo>.<codigo>): se muestra con
 * `| transloco`.
 */
export interface Opcion<T extends string = string> {
  codigo: T;
  nombre: string;
}

export const TIPOS_DOCUMENTO: Opcion<TipoDocumento>[] = [
  { codigo: 'CC', nombre: 'cat.documento.CC' },
  { codigo: 'CE', nombre: 'cat.documento.CE' },
  { codigo: 'PASAPORTE', nombre: 'cat.documento.PASAPORTE' },
];

export const ORIGENES_FONDOS: Opcion<OrigenFondos>[] = [
  { codigo: 'EMPLEO', nombre: 'cat.origen.EMPLEO' },
  { codigo: 'AHORROS', nombre: 'cat.origen.AHORROS' },
  { codigo: 'INVERSIONES', nombre: 'cat.origen.INVERSIONES' },
  { codigo: 'HERENCIA', nombre: 'cat.origen.HERENCIA' },
  { codigo: 'NEGOCIO', nombre: 'cat.origen.NEGOCIO' },
  { codigo: 'FAMILIA', nombre: 'cat.origen.FAMILIA' },
];

export const NIVELES_EXPERIENCIA: Opcion<NivelExperiencia>[] = [
  { codigo: 'PRINCIPIANTE', nombre: 'cat.experiencia.PRINCIPIANTE' },
  { codigo: 'INTERMEDIO', nombre: 'cat.experiencia.INTERMEDIO' },
  { codigo: 'AVANZADO', nombre: 'cat.experiencia.AVANZADO' },
];

/**
 * Países en ISO 3166-1 alfa-3 (lo que valida ms01). Lista corta con la región del
 * cliente; ms01 acepta cualquier código ISO si se amplía.
 */
export const PAISES: Opcion[] = [
  { codigo: 'COL', nombre: 'cat.pais.COL' },
  { codigo: 'ARG', nombre: 'cat.pais.ARG' },
  { codigo: 'BRA', nombre: 'cat.pais.BRA' },
  { codigo: 'CAN', nombre: 'cat.pais.CAN' },
  { codigo: 'CHL', nombre: 'cat.pais.CHL' },
  { codigo: 'ECU', nombre: 'cat.pais.ECU' },
  { codigo: 'ESP', nombre: 'cat.pais.ESP' },
  { codigo: 'USA', nombre: 'cat.pais.USA' },
  { codigo: 'MEX', nombre: 'cat.pais.MEX' },
  { codigo: 'PAN', nombre: 'cat.pais.PAN' },
  { codigo: 'PER', nombre: 'cat.pais.PER' },
  { codigo: 'VEN', nombre: 'cat.pais.VEN' },
];

// TODO(ms02): catálogos de GET /api/mercados y sectores cuando ms02 los exponga.
export const MERCADOS: Opcion[] = [
  { codigo: 'NYSE', nombre: 'cat.mercado.NYSE' },
  { codigo: 'NASDAQ', nombre: 'cat.mercado.NASDAQ' },
];

export const SECTORES: Opcion[] = [
  { codigo: 'TECNOLOGIA', nombre: 'cat.sector.TECNOLOGIA' },
  { codigo: 'FINANZAS', nombre: 'cat.sector.FINANZAS' },
  { codigo: 'SALUD', nombre: 'cat.sector.SALUD' },
  { codigo: 'ENERGIA', nombre: 'cat.sector.ENERGIA' },
  { codigo: 'CONSUMO', nombre: 'cat.sector.CONSUMO' },
  { codigo: 'INDUSTRIA', nombre: 'cat.sector.INDUSTRIA' },
  { codigo: 'COMUNICACIONES', nombre: 'cat.sector.COMUNICACIONES' },
  { codigo: 'INMOBILIARIO', nombre: 'cat.sector.INMOBILIARIO' },
];

export type Declaracion =
  'personaControl' | 'afiliadoBolsaFinra' | 'politicamenteExpuesto' | 'familiarExpuesto';

/**
 * Las cuatro declaraciones que pide el bróker, en lenguaje claro. Pregunta y
 * ayuda son claves de traducción (i18n → cat.declaracion.<clave>).
 */
export const DECLARACIONES: { clave: Declaracion; pregunta: string; ayuda: string }[] = (
  ['personaControl', 'afiliadoBolsaFinra', 'politicamenteExpuesto', 'familiarExpuesto'] as const
).map((clave) => ({
  clave,
  pregunta: `cat.declaracion.${clave}.pregunta`,
  ayuda: `cat.declaracion.${clave}.ayuda`,
}));

/** Acuerdo de cliente del bróker (enlazado desde alpaca.markets/disclosures). */
export const URL_ACUERDO_CLIENTE =
  'https://files.alpaca.markets/disclosures/library/AcctAppMarginAndCustAgmt.pdf';

/** Política institucional pendiente de publicación y aprobación. */
export const URL_POLITICA_DATOS = '/politicas/tratamiento-datos-personales.html';
