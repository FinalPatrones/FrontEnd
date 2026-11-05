function etiquetasRango(rango: Rango, cantidad: number): string[] {
  const hoy = new Date();
  const formato = new Intl.DateTimeFormat('es-ES', {
    day: '2-digit',
    month: 'short',
  });
  return Array.from({ length: cantidad }, (_, i) => {
    const fecha = new Date(hoy);
    const diasAtras = rango === '1M' ? cantidad - 1 - i : (cantidad - 1 - i) * 7;
    fecha.setDate(hoy.getDate() - diasAtras);
    return formato.format(fecha);
  });
}

function generarVelas(
  ticker: string,
  rango: Rango,
  precioActual: number,
  cierreAnterior: number | null, // Permitimos null si viene así desde la interfaz
): Vela[] {
  const config = CONFIG_RANGOS[rango];
  const azar = generadorSemilla(`${ticker}:${rango}`);
  const cantidad = config.cantidad;
  
  // Solución al error de cierreAnterior posiblemente null (Línea 719)
  const cierreAnteriorSeguro = cierreAnterior ?? precioActual;
  const inicio = rango === '1D' ? cierreAnteriorSeguro : precioActual * config.inicio;
  
  const etiquetas = etiquetasRango(rango, cantidad);
  const volumenBase = 52_300_000 / cantidad;
  const velas: Vela[] = [];
  let cierrePrevio = inicio;

  for (let i = 0; i < cantidad; i++) {
    const progreso = (i + 1) / cantidad;
    const objetivo = inicio + (precioActual - inicio) * progreso;
    const ruido =
      (azar() - 0.5) * 2 * config.volatilidad * precioActual * Math.sin(Math.PI * progreso);
    const cierre = i === cantidad - 1 ? precioActual : Math.max(0.01, objetivo + ruido);
    const apertura = i === 0 ? inicio : cierrePrevio;
    const mecha = precioActual * config.volatilidad * (0.3 + azar() * 0.9);
    const maximo = Math.max(apertura, cierre) + mecha;
    const minimo = Math.max(0.01, Math.min(apertura, cierre) - mecha);
    const volumen = Math.round(volumenBase * (0.45 + azar() * 1.3));

    velas.push({
      etiqueta: etiquetas[i] ?? '',
      apertura,
      maximo,
      minimo,
      cierre,
      volumen,
    });
    cierrePrevio = cierre;
  }

  return velas;
}

function construirGrafica(velas: Vela[]): Grafica {
  const izquierda = 64;
  const derecha = 884;
  const arriba = 24;
  const altoPrecio = 240;
  const volumenTop = 304;
  const altoVolumen = 52;

  const maximo = Math.max(...velas.map((v) => v.maximo));
  const minimo = Math.min(...velas.map((v) => v.minimo));
  const rango = Math.max(maximo - minimo, 0.01);
  const maxVolumen = Math.max(...velas.map((v) => v.volumen), 1);
  const paso = (derecha - izquierda) / velas.length;
  const ancho = Math.max(2, paso * 0.56);

  const yPrecio = (valor: number) => arriba + ((maximo - valor) / rango) * altoPrecio;
  const lineas = Array.from({ length: 5 }, (_, i) => {
    const valor = maximo - (rango * i) / 4;
    return { y: yPrecio(valor), valor };
  });

  const velasGrafica = velas.map((v, i) => {
    const x = izquierda + (i + 0.5) * paso;
    const yApertura = yPrecio(v.apertura);
    const yCierre = yPrecio(v.cierre);
    const alto = Math.max(1, Math.abs(yCierre - yApertura));
    const altoVol = Math.max(1, (v.volumen / maxVolumen) * altoVolumen);

    return {
      indice: i,
      x,
      ancho,
      mechaAlta: yPrecio(v.maximo),
      mechaBaja: yPrecio(v.minimo),
      cuerpoY: Math.min(yApertura, yCierre),
      cuerpoAlto: alto,
      volumenY: volumenTop + altoVolumen - altoVol,
      volumenAlto: altoVol,
      sube: v.cierre >= v.apertura,
    };
  });

  const indices = [0, Math.floor((velas.length - 1) / 2), velas.length - 1];
  const etiquetas = indices.map((i) => ({
    x: izquierda + (i + 0.5) * paso,
    texto: velas[i].etiqueta,
  }));

  return {
    velas: velasGrafica,
    lineas,
    etiquetas,
    maximo,
    minimo,
    apertura: velas[0].apertura,
  };
}