/**
 * Canal por el que ms01 envía el código (MS01_MFA_CANAL): `correo` va a la
 * dirección del usuario; `sms` y `whatsapp`, a su teléfono.
 */
export type CanalCodigo = 'sms' | 'whatsapp' | 'correo';

/** Lo que ms01 usa si no se configura otro canal. */
export const CANAL_POR_DEFECTO: CanalCodigo = 'correo';

/** Clave de traducción del nombre de cada canal. */
export const NOMBRE_CANAL: Record<CanalCodigo, string> = {
  sms: 'canal.sms',
  whatsapp: 'canal.whatsapp',
  correo: 'canal.correo',
};

/** Clave de la preposición: "al +57******4567", pero "a an***@ejemplo.com". */
export function preposicionDestino(canal: CanalCodigo | undefined): string {
  return canal === 'correo' ? 'canal.prep.correo' : 'canal.prep.telefono';
}
