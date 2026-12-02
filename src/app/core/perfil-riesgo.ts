import { NivelFactor, NivelRiesgo } from './asesoria';

/**
 * Perfilamiento de riesgo ponderado (02-dic), igual que `asesoria/servicios/riesgo.py` de
 * ms12. Aquí solo sirve para la vista previa mientras el cliente escribe: el nivel que
 * cuenta es el que calcula y guarda ms12.
 *
 * - Ingresos (60 %), en salarios mínimos de Colombia en USD: < 4 Bajo, 4 a 10 Medio, > 10 Alto.
 * - Dependientes (40 %): 3 o más Bajo, 1 o 2 Medio, ninguno Alto.
 * - Puntaje = 0,6 × ingresos + 0,4 × dependientes (Bajo 1, Medio 2, Alto 3), al nivel más cercano.
 */
export const PESO_INGRESOS = 60;
export const PESO_DEPENDIENTES = 40;
export const DEPENDIENTES_MAXIMO = 30;
export const INGRESO_MAXIMO_USD = 100_000_000;

const VALOR: Record<NivelFactor, number> = { BAJO: 1, MEDIO: 2, ALTO: 3 };
export const CODIGO_RIESGO: Record<NivelFactor, NivelRiesgo> = {
  BAJO: 'CONSERVADOR',
  MEDIO: 'MODERADO',
  ALTO: 'AGRESIVO',
};

export interface VistaPreviaRiesgo {
  salariosMinimos: number;
  ingresos: NivelFactor;
  dependientes: NivelFactor;
  puntaje: number;
  nivel: NivelFactor;
}

export function nivelIngresos(salariosMinimos: number): NivelFactor {
  if (salariosMinimos < 4) return 'BAJO';
  return salariosMinimos <= 10 ? 'MEDIO' : 'ALTO';
}

export function nivelDependientes(dependientes: number): NivelFactor {
  if (dependientes >= 3) return 'BAJO';
  return dependientes >= 1 ? 'MEDIO' : 'ALTO';
}

export function evaluarRiesgo(
  ingresoUsd: number,
  dependientes: number,
  salarioMinimoUsd: number,
): VistaPreviaRiesgo {
  const salariosMinimos = ingresoUsd / salarioMinimoUsd;
  const ingresos = nivelIngresos(salariosMinimos);
  const deps = nivelDependientes(dependientes);
  // En décimas para evitar errores de coma flotante (0,6 × 3 + 0,4 × 1 = 2,2 exacto).
  const puntaje = (6 * VALOR[ingresos] + 4 * VALOR[deps]) / 10;
  const nivel: NivelFactor = puntaje < 1.5 ? 'BAJO' : puntaje <= 2.5 ? 'MEDIO' : 'ALTO';
  return { salariosMinimos, ingresos, dependientes: deps, puntaje, nivel };
}

/** Ingreso válido: número de 0 a 100.000.000 con hasta 2 decimales (como valida ms12). */
export function ingresoValido(texto: string): boolean {
  const t = texto.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return false;
  return Number(t) <= INGRESO_MAXIMO_USD;
}

export function dependientesValidos(texto: string): boolean {
  const t = texto.trim();
  return /^\d+$/.test(t) && Number(t) <= DEPENDIENTES_MAXIMO;
}
