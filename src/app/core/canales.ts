/**
 * Canal por el que ms01 envía el código (MS01_MFA_CANAL): `correo` va a la
 * dirección del usuario; `sms` y `whatsapp`, a su teléfono.
 */
export type CanalCodigo = 'sms' | 'whatsapp' | 'correo';

/** Lo que ms01 usa si no se configura otro canal. */
export const CANAL_POR_DEFECTO: CanalCodigo = 'correo';

export const NOMBRE_CANAL: Record<CanalCodigo, string> = {
  sms: 'SMS',
  whatsapp: 'WhatsApp',
  correo: 'correo',
};

/** "al +57******4567", pero "a an***@ejemplo.com". */
export function preposicionDestino(canal: CanalCodigo | undefined): string {
  return canal === 'correo' ? 'a' : 'al';
}
