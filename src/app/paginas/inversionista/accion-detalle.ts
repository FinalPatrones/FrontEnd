import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

type Rango = '1D' | '1S' | '1M' | '6M' | '1A';

interface Vela {
  etiqueta: string;
  apertura: number;
  maximo: number;
  minimo: number;
  cierre: number;
  volumen: number;
}

interface Grafica {
  velas: any[];
  lineas: any[];
  etiquetas: any[];
  maximo: number;
  minimo: number;
  apertura: number;
}

const CONFIG_RANGOS: Record<Rango, { cantidad: number; inicio: number; volatilidad: number }> = {
  '1D': { cantidad: 78, inicio: 1, volatilidad: 0.008 },
  '1S': { cantidad: 35, inicio: 0.98, volatilidad: 0.012 },
  '1M': { cantidad: 30, inicio: 0.95, volatilidad: 0.018 },
  '6M': { cantidad: 26, inicio: 0.90, volatilidad: 0.025 },
  '1A': { cantidad: 52, inicio: 0.85, volatilidad: 0.035 },
};

function generadorSemilla(seedStr: string) {
  let hash = 0;
  for (let i = 0; i < seedStr.length; i++) {
    hash = (hash << 5) - hash + seedStr.charCodeAt(i);
    hash |= 0;
  }
  let x = Math.sin(Math.abs(hash)) * 10000;
  return function () {
    x = Math.sin(x++) * 10000;
    return x - Math.floor(x);
  };
}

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
  cierreAnterior: number | null,
): Vela[] {
  const config = CONFIG_RANGOS[rango];
  const azar = generadorSemilla(`${ticker}:${rango}`);
  const cantidad = config.cantidad;
  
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

@Component({
  selector: 'aud-accion-detalle',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <div class="contenedor-detalle">
      <!-- Contenido del detalle de la acción -->
    </div>
  `,
  styles: [`
    .contenedor-detalle { padding: 24px; }
  `]
})
export class AccionDetalleComponent {
  // Lógica principal de tu componente
}

// Exportamos un alias para que coincida exactamente con lo que app.routes.ts requiere (`AccionDetalle`)
export { AccionDetalleComponent as AccionDetalle };