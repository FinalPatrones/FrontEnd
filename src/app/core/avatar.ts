// Avatar de perfil (AUD-232, HU-13 CA4–CA6). Protocolo en
// ProyectoFinal/docs/apuntes/2026-11-14-foto-perfil-avatar.md.

/** Lo que ms01 agrega a `/usuarios/me` (y a los listados) cuando el avatar esté en db21. */
export interface AvatarUsuario {
  tipo: 'PREDETERMINADO' | 'FOTO';
  /** `#RRGGBB` de la paleta v1. */
  color: string;
  /** `/api/usuarios/{id}/avatar?v=…`; requiere el JWT, por eso se pide con HttpClient. */
  url: string;
}

/**
 * Paleta v1: 16 colores (OKLCH L = 0,52, C = 0,12, tonos cada 22,5°), todos con
 * contraste ≥ 4,9:1 con el ícono blanco. Debe ser idéntica a la de ms01.
 */
export const PALETA_AVATAR_V1: readonly string[] = [
  '#A3484B',
  '#A04E2B',
  '#975800',
  '#866300',
  '#6E6E00',
  '#4D7726',
  '#187C49',
  '#007E68',
  '#007C84',
  '#00769A',
  '#196EA9',
  '#4A64AE',
  '#695BA9',
  '#80529A',
  '#924B84',
  '#9E4869',
];

/** Color sin id (acceso de demostración): el primero de la paleta. */
export const COLOR_AVATAR_SIN_ID = PALETA_AVATAR_V1[0];

/**
 * Color propio del usuario: `PALETA[primerByte(SHA-256(uuid en minúsculas)) mod 16]`.
 * Es el mismo cálculo de ms01 y del backfill en SQL, así el color coincide aunque ms01
 * todavía no lo envíe.
 */
export function colorAvatar(id: string | undefined | null): string {
  const limpio = id?.trim().toLowerCase();
  if (!limpio) {
    return COLOR_AVATAR_SIN_ID;
  }
  return PALETA_AVATAR_V1[sha256(new TextEncoder().encode(limpio))[0] % PALETA_AVATAR_V1.length];
}

const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

const rotr = (x: number, n: number): number => (x >>> n) | (x << (32 - n));

/**
 * SHA-256 síncrono. No se usa `crypto.subtle` porque solo existe en contextos seguros
 * (la app también se abre por la IP con HTTP) y es asíncrono.
 */
export function sha256(datos: Uint8Array): Uint8Array {
  const bits = datos.length * 8;
  const largo = (((datos.length + 9 + 63) >> 6) << 6) >>> 0;
  const bloque = new Uint8Array(largo);
  bloque.set(datos);
  bloque[datos.length] = 0x80;
  const vista = new DataView(bloque.buffer);
  vista.setUint32(largo - 8, Math.floor(bits / 0x100000000));
  vista.setUint32(largo - 4, bits >>> 0);

  const h = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const w = new Uint32Array(64);
  for (let i = 0; i < largo; i += 64) {
    for (let t = 0; t < 16; t++) {
      w[t] = vista.getUint32(i + t * 4);
    }
    for (let t = 16; t < 64; t++) {
      const s0 = rotr(w[t - 15], 7) ^ rotr(w[t - 15], 18) ^ (w[t - 15] >>> 3);
      const s1 = rotr(w[t - 2], 17) ^ rotr(w[t - 2], 19) ^ (w[t - 2] >>> 10);
      w[t] = (w[t - 16] + s0 + w[t - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, k] = h;
    for (let t = 0; t < 64; t++) {
      const t1 =
        (k + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[t] + w[t]) >>> 0;
      const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      k = g;
      g = f;
      f = e;
      e = (d + t1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) >>> 0;
    }
    h[0] += a;
    h[1] += b;
    h[2] += c;
    h[3] += d;
    h[4] += e;
    h[5] += f;
    h[6] += g;
    h[7] += k;
  }
  const salida = new Uint8Array(32);
  const vistaSalida = new DataView(salida.buffer);
  h.forEach((valor, i) => vistaSalida.setUint32(i * 4, valor));
  return salida;
}

/** Lado del PNG que espera ms01. */
export const LADO_FOTO = 256;
/** Límite de ms01 para el PNG ya recortado. */
export const TAMANO_MAXIMO_FOTO = 256 * 1024;
/** Límite del archivo que elige el usuario (antes de recortar), para no decodificar fotos enormes. */
export const TAMANO_MAXIMO_ORIGINAL = 15 * 1024 * 1024;
/** Formatos que se aceptan en "Cambiar foto"; todos salen como PNG. */
export const TIPOS_FOTO: readonly string[] = ['image/png', 'image/jpeg', 'image/webp'];

/** Motivo por el que una foto no se pudo preparar (clave de i18n `avatar.err.*`). */
export type ErrorFoto = 'formato' | 'grande' | 'ilegible';

export class FotoNoValida extends Error {
  constructor(readonly motivo: ErrorFoto) {
    super(motivo);
  }
}

/**
 * Prepara la foto en el navegador (AUD-232): toma el cuadrado central, lo escala a 256 × 256
 * y deja solo el círculo, con lo de afuera transparente. Respeta la transparencia de PNG y
 * WebP y la orientación EXIF de las fotos de celular. Sale como PNG; ms01 lo valida y lo
 * vuelve a codificar. Así el trabajo pesado no lo hace ms01, que valida tokens en cada petición.
 */
export async function recortarEnCirculo(archivo: Blob): Promise<Blob> {
  if (!TIPOS_FOTO.includes(archivo.type)) {
    throw new FotoNoValida('formato');
  }
  if (archivo.size > TAMANO_MAXIMO_ORIGINAL) {
    throw new FotoNoValida('grande');
  }
  let imagen: ImageBitmap;
  try {
    imagen = await createImageBitmap(archivo, { imageOrientation: 'from-image' });
  } catch {
    throw new FotoNoValida('ilegible');
  }
  const lado = Math.min(imagen.width, imagen.height);
  const lienzo = document.createElement('canvas');
  lienzo.width = LADO_FOTO;
  lienzo.height = LADO_FOTO;
  const pincel = lienzo.getContext('2d');
  if (!pincel || lado === 0) {
    imagen.close();
    throw new FotoNoValida('ilegible');
  }
  pincel.imageSmoothingEnabled = true;
  pincel.imageSmoothingQuality = 'high';
  pincel.beginPath();
  pincel.arc(LADO_FOTO / 2, LADO_FOTO / 2, LADO_FOTO / 2, 0, Math.PI * 2);
  pincel.closePath();
  pincel.clip();
  pincel.drawImage(
    imagen,
    (imagen.width - lado) / 2,
    (imagen.height - lado) / 2,
    lado,
    lado,
    0,
    0,
    LADO_FOTO,
    LADO_FOTO,
  );
  imagen.close();
  const png = await new Promise<Blob | null>((listo) => lienzo.toBlob(listo, 'image/png'));
  if (!png) {
    throw new FotoNoValida('ilegible');
  }
  if (png.size > TAMANO_MAXIMO_FOTO) {
    throw new FotoNoValida('grande');
  }
  return png;
}
