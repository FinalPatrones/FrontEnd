import { NivelExperiencia, OrigenFondos, TipoDocumento } from './autenticacion';

/** Opción de un catálogo: el código que espera ms01 y lo que ve el usuario. */
export interface Opcion<T extends string = string> {
  codigo: T;
  nombre: string;
}

export const TIPOS_DOCUMENTO: Opcion<TipoDocumento>[] = [
  { codigo: 'CC', nombre: 'Cédula de ciudadanía' },
  { codigo: 'CE', nombre: 'Cédula de extranjería' },
  { codigo: 'PASAPORTE', nombre: 'Pasaporte' },
];

export const ORIGENES_FONDOS: Opcion<OrigenFondos>[] = [
  { codigo: 'EMPLEO', nombre: 'Salario o ingresos laborales' },
  { codigo: 'AHORROS', nombre: 'Ahorros' },
  { codigo: 'INVERSIONES', nombre: 'Rendimientos de otras inversiones' },
  { codigo: 'HERENCIA', nombre: 'Herencia' },
  { codigo: 'NEGOCIO', nombre: 'Ingresos de un negocio propio' },
  { codigo: 'FAMILIA', nombre: 'Aportes de familiares' },
];

export const NIVELES_EXPERIENCIA: Opcion<NivelExperiencia>[] = [
  { codigo: 'PRINCIPIANTE', nombre: 'Principiante: primeras operaciones en bolsa' },
  { codigo: 'INTERMEDIO', nombre: 'Intermedio: opero con cierta frecuencia' },
  { codigo: 'AVANZADO', nombre: 'Avanzado: opero a diario o con órdenes condicionales' },
];

/**
 * Países en ISO 3166-1 alfa-3 (lo que valida ms01). Lista corta con la región del
 * cliente; ms01 acepta cualquier código ISO si se amplía.
 */
export const PAISES: Opcion[] = [
  { codigo: 'COL', nombre: 'Colombia' },
  { codigo: 'ARG', nombre: 'Argentina' },
  { codigo: 'BRA', nombre: 'Brasil' },
  { codigo: 'CAN', nombre: 'Canadá' },
  { codigo: 'CHL', nombre: 'Chile' },
  { codigo: 'ECU', nombre: 'Ecuador' },
  { codigo: 'ESP', nombre: 'España' },
  { codigo: 'USA', nombre: 'Estados Unidos' },
  { codigo: 'MEX', nombre: 'México' },
  { codigo: 'PAN', nombre: 'Panamá' },
  { codigo: 'PER', nombre: 'Perú' },
  { codigo: 'VEN', nombre: 'Venezuela' },
];

// TODO(ms02): catálogos de GET /api/mercados y sectores cuando ms02 los exponga.
export const MERCADOS: Opcion[] = [
  { codigo: 'NYSE', nombre: 'NYSE' },
  { codigo: 'NASDAQ', nombre: 'NASDAQ' },
];

export const SECTORES: Opcion[] = [
  { codigo: 'TECNOLOGIA', nombre: 'Tecnología' },
  { codigo: 'FINANZAS', nombre: 'Finanzas' },
  { codigo: 'SALUD', nombre: 'Salud' },
  { codigo: 'ENERGIA', nombre: 'Energía' },
  { codigo: 'CONSUMO', nombre: 'Consumo' },
  { codigo: 'INDUSTRIA', nombre: 'Industria' },
  { codigo: 'COMUNICACIONES', nombre: 'Comunicaciones' },
  { codigo: 'INMOBILIARIO', nombre: 'Inmobiliario' },
];

export type Declaracion =
  'personaControl' | 'afiliadoBolsaFinra' | 'politicamenteExpuesto' | 'familiarExpuesto';

/** Las cuatro declaraciones que pide el bróker, en lenguaje claro. */
export const DECLARACIONES: { clave: Declaracion; pregunta: string; ayuda: string }[] = [
  {
    clave: 'personaControl',
    pregunta: '¿Eres directivo o accionista con más del 10 % de una empresa que cotiza en bolsa?',
    ayuda: 'Por ejemplo: miembro de la junta directiva o gerente de una empresa listada.',
  },
  {
    clave: 'afiliadoBolsaFinra',
    pregunta: '¿Trabajas en una bolsa de valores, en una comisionista o en FINRA?',
    ayuda: 'Incluye a quien trabaja en una firma regulada por FINRA en EE. UU.',
  },
  {
    clave: 'politicamenteExpuesto',
    pregunta: '¿Eres una persona políticamente expuesta?',
    ayuda:
      'Cargos públicos de alto nivel: funcionarios, políticos, jueces o militares de alto rango.',
  },
  {
    clave: 'familiarExpuesto',
    pregunta: '¿Algún familiar cercano es persona políticamente expuesta?',
    ayuda: 'Cónyuge, padres, hijos o hermanos.',
  },
];

/** Acuerdo de cliente del bróker (enlazado desde alpaca.markets/disclosures). */
export const URL_ACUERDO_CLIENTE =
  'https://files.alpaca.markets/disclosures/library/AcctAppMarginAndCustAgmt.pdf';
