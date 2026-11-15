import {
  COLOR_AVATAR_SIN_ID,
  FotoNoValida,
  LADO_FOTO,
  PALETA_AVATAR_V1,
  TAMANO_MAXIMO_FOTO,
  TAMANO_MAXIMO_ORIGINAL,
  colorAvatar,
  recortarEnCirculo,
  sha256,
} from './avatar';

const hex = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');

describe('avatar', () => {
  it('sha256 coincide con los vectores conocidos (un bloque y varios)', () => {
    const texto = new TextEncoder();
    expect(hex(sha256(texto.encode('abc')))).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
    expect(hex(sha256(texto.encode('a'.repeat(1000))))).toBe(
      '41edece42d63e8d9bf515a9ba6932e1c20cbc9f5a5d134645adb5db1b9737ea3',
    );
  });

  it('da el mismo color que ms01 y el backfill en SQL (calculado con hashlib)', () => {
    expect(colorAvatar('6f1c2b7e-0d4a-4c1e-9a3b-2f5e8d7c6b5a')).toBe('#6E6E00');
    expect(colorAvatar('00000000-0000-4000-8000-000000000000')).toBe('#4A64AE');
    expect(colorAvatar('C0FFEE00-1234-4ABC-8DEF-0123456789AB')).toBe('#6E6E00');
  });

  it('sin id usa el color de reserva y siempre devuelve uno de la paleta', () => {
    expect(colorAvatar(undefined)).toBe(COLOR_AVATAR_SIN_ID);
    expect(colorAvatar('  ')).toBe(COLOR_AVATAR_SIN_ID);
    expect(PALETA_AVATAR_V1).toContain(colorAvatar(crypto.randomUUID()));
  });
});

describe('recortarEnCirculo', () => {
  afterEach(() => vi.unstubAllGlobals());

  const archivo = (tipo: string, tamano = 10) => new Blob([new Uint8Array(tamano)], { type: tipo });

  it('rechaza formatos que no son PNG, JPG ni WebP, y archivos enormes, sin decodificarlos', async () => {
    const decodificar = vi.fn();
    vi.stubGlobal('createImageBitmap', decodificar);
    await expect(recortarEnCirculo(archivo('image/gif'))).rejects.toEqual(
      new FotoNoValida('formato'),
    );
    await expect(recortarEnCirculo(archivo('image/svg+xml'))).rejects.toMatchObject({
      motivo: 'formato',
    });
    await expect(
      recortarEnCirculo(archivo('image/jpeg', TAMANO_MAXIMO_ORIGINAL + 1)),
    ).rejects.toMatchObject({ motivo: 'grande' });
    expect(decodificar).not.toHaveBeenCalled();
  });

  it('si el navegador no puede leer la imagen, es ilegible', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn().mockRejectedValue(new Error('x')));
    await expect(recortarEnCirculo(archivo('image/png'))).rejects.toMatchObject({
      motivo: 'ilegible',
    });
  });

  it('toma el cuadrado central, lo recorta en círculo de 256 y sale como PNG', async () => {
    const cerrar = vi.fn();
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn().mockResolvedValue({ width: 400, height: 300, close: cerrar }),
    );
    const pincel = {
      beginPath: vi.fn(),
      arc: vi.fn(),
      closePath: vi.fn(),
      clip: vi.fn(),
      drawImage: vi.fn(),
      imageSmoothingEnabled: false,
      imageSmoothingQuality: 'low',
    };
    const getContext = vi
      .spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockReturnValue(pincel as unknown as CanvasRenderingContext2D);
    const png = new Blob([new Uint8Array(1000)], { type: 'image/png' });
    const toBlob = vi
      .spyOn(HTMLCanvasElement.prototype, 'toBlob')
      .mockImplementation((listo, tipo) => listo(tipo === 'image/png' ? png : null));

    const salida = await recortarEnCirculo(archivo('image/jpeg'));

    expect(salida).toBe(png);
    expect(pincel.arc).toHaveBeenCalledWith(128, 128, 128, 0, Math.PI * 2);
    expect(pincel.clip).toHaveBeenCalled();
    expect(pincel.drawImage).toHaveBeenCalledWith(
      expect.anything(),
      50,
      0,
      300,
      300,
      0,
      0,
      LADO_FOTO,
      LADO_FOTO,
    );
    expect(cerrar).toHaveBeenCalled();
    getContext.mockRestore();
    toBlob.mockRestore();
  });

  it('si el PNG resultante supera el límite de ms01, es grande; sin canvas, ilegible', async () => {
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn().mockResolvedValue({ width: 10, height: 10, close: vi.fn() }),
    );
    const pincel = {
      beginPath: vi.fn(),
      arc: vi.fn(),
      closePath: vi.fn(),
      clip: vi.fn(),
      drawImage: vi.fn(),
    };
    const getContext = vi
      .spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockReturnValue(pincel as unknown as CanvasRenderingContext2D);
    const toBlob = vi
      .spyOn(HTMLCanvasElement.prototype, 'toBlob')
      .mockImplementation((listo) => listo(new Blob([new Uint8Array(TAMANO_MAXIMO_FOTO + 1)])));
    await expect(recortarEnCirculo(archivo('image/webp'))).rejects.toMatchObject({
      motivo: 'grande',
    });

    toBlob.mockImplementation((listo) => listo(null));
    await expect(recortarEnCirculo(archivo('image/webp'))).rejects.toMatchObject({
      motivo: 'ilegible',
    });

    getContext.mockReturnValue(null);
    await expect(recortarEnCirculo(archivo('image/webp'))).rejects.toMatchObject({
      motivo: 'ilegible',
    });
    getContext.mockRestore();
    toBlob.mockRestore();
  });
});
