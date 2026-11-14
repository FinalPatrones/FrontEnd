import { TranslocoPipe } from '@jsverse/transloco';
import { Numero } from './formato';
import { Component, computed, inject, input, signal } from '@angular/core';
import { fechaEje, fechaLarga } from '../core/historico';
import { Idioma } from '../core/idioma';
import { BarraHistorica, Historico } from '../core/modelos';
import { Dinero } from './dinero';

// Geometría del lienzo (unidades del viewBox; el SVG escala al ancho disponible).
const ANCHO = 900;
const ALTO = 360;
const IZQ = 60;
const DER = 104;
const PRECIO_ARRIBA = 28;
const PRECIO_ABAJO = 248;
const VOLUMEN_ARRIBA = 266;
const VOLUMEN_ABAJO = 318;
const EJE_X = 342;
/** Separación mínima entre los rótulos de la columna derecha. */
const SEPARACION_ROTULOS = 18;

let siguienteId = 0;

/** Tipo de gráfico: línea de cierres con su promedio, o velas japonesas (OHLC). */
export type TipoGrafico = 'linea' | 'velas';

/** Preferencia del usuario en este navegador (solo comodidad: si falla, vale `linea`). */
export const CLAVE_TIPO_GRAFICO = 'aud.grafico.tipo';

function tipoGuardado(): TipoGrafico {
  try {
    return localStorage.getItem(CLAVE_TIPO_GRAFICO) === 'velas' ? 'velas' : 'linea';
  } catch {
    return 'linea';
  }
}

interface Punto {
  x: number;
  y: number;
}

/**
 * CMP-08 · Gráfico histórico de precios con promedio, mínimo y máximo (UI-INV-03).
 * Se ve como línea de cierres (con su área) o como velas japonesas con la apertura, el
 * máximo, el mínimo y el cierre de cada barra de ms03; el usuario elige y se recuerda.
 * Una sola serie, así que no lleva leyenda: el título de la página la nombra y las
 * referencias van rotuladas sobre el gráfico. La línea es verde si el periodo sube y roja
 * si baja. Debajo va el volumen en su propia franja (no comparte eje con el precio).
 * Cruz con tooltip al pasar el cursor o con las flechas del teclado, y una tabla con los
 * mismos datos para quien no ve el gráfico.
 */
@Component({
  selector: 'aud-grafico-historico',
  imports: [TranslocoPipe, Dinero, Numero],
  template: `
    @let g = geometria();
    <div class="tipos" role="radiogroup" [attr.aria-label]="'grafico.tipo' | transloco">
      @for (t of tipos; track t) {
        <button
          type="button"
          role="radio"
          class="tipo"
          [class.tipo--activo]="tipo() === t"
          [attr.aria-checked]="tipo() === t"
          [attr.data-tipo]="t"
          (click)="elegir(t)"
        >
          {{ 'grafico.tipos.' + t | transloco }}
        </button>
      }
    </div>
    <div class="lienzo" [class.baja]="!g.sube" [class.lienzo--velas]="tipo() === 'velas'">
      <svg
        [attr.viewBox]="'0 0 ' + ancho + ' ' + alto"
        role="img"
        [attr.aria-label]="'grafico.resumen' | transloco: resumen()"
        tabindex="0"
        (keydown)="teclado($event)"
        (blur)="indice.set(null)"
      >
        <defs>
          <linearGradient [attr.id]="idDegradado" x1="0" y1="0" x2="0" y2="1">
            <stop class="degradado-inicio" offset="0" />
            <stop class="degradado-fin" offset="1" />
          </linearGradient>
        </defs>

        @for (t of g.marcasY; track t.valor) {
          <line
            class="rejilla"
            [attr.x1]="izq"
            [attr.x2]="ancho - der"
            [attr.y1]="t.y"
            [attr.y2]="t.y"
          />
          <text
            class="eje"
            [attr.x]="izq - 10"
            [attr.y]="t.y"
            text-anchor="end"
            dominant-baseline="middle"
          >
            {{ t.valor | numero: g.formatoY }}
          </text>
        }
        @for (t of g.marcasX; track t.i) {
          <text class="eje" [attr.x]="t.x" [attr.y]="ejeX" [attr.text-anchor]="t.ancla">
            {{ t.texto }}
          </text>
        }

        <text
          class="eje eje--titulo"
          [attr.x]="izq - 10"
          [attr.y]="volumenArriba + 10"
          text-anchor="end"
        >
          {{ 'grafico.vol' | transloco }}
        </text>
        @for (v of g.volumen; track $index) {
          <rect
            class="volumen"
            [class.volumen--sube]="tipo() === 'velas' && g.velas[$index].sube"
            [class.volumen--baja]="tipo() === 'velas' && !g.velas[$index].sube"
            [class.volumen--activo]="indice() === $index"
            [attr.x]="v.x"
            [attr.y]="v.y"
            [attr.width]="v.ancho"
            [attr.height]="v.alto"
            rx="1"
          />
        }

        @if (tipo() === 'velas') {
          <g class="velas">
            @for (v of g.velas; track $index) {
              <g
                class="vela"
                [class.vela--sube]="v.sube"
                [class.vela--baja]="!v.sube"
                [class.vela--activa]="indice() === $index"
              >
                <line
                  class="mecha"
                  [attr.x1]="v.x"
                  [attr.x2]="v.x"
                  [attr.y1]="v.yMaximo"
                  [attr.y2]="v.yMinimo"
                />
                <rect
                  class="cuerpo"
                  [attr.x]="v.x - v.ancho / 2"
                  [attr.y]="v.yCuerpo"
                  [attr.width]="v.ancho"
                  [attr.height]="v.altoCuerpo"
                />
              </g>
            }
          </g>
        } @else {
          <!-- Se recrea con cada histórico para que la línea vuelva a trazarse. -->
          @for (h of [historico()]; track h) {
            <path class="area" [attr.d]="g.area" [attr.fill]="'url(#' + idDegradado + ')'" />
            <path class="linea" [attr.d]="g.linea" pathLength="1" />
          }
        }

        <line
          class="promedio"
          [attr.x1]="izq"
          [attr.x2]="ancho - der"
          [attr.y1]="g.yPromedio"
          [attr.y2]="g.yPromedio"
        />
        <g
          class="rotulo-lateral"
          [attr.transform]="'translate(' + (ancho - der + 10) + ',' + g.yRotuloPromedio + ')'"
        >
          <text class="rotulo-titulo" y="-7">{{ 'grafico.promedio' | transloco }}</text>
          <text class="rotulo" y="8">{{ historico().promedio | numero: '1.2-2' }}</text>
        </g>

        <circle class="punto" [attr.cx]="g.maximo.x" [attr.cy]="g.maximo.y" r="4" />
        <text
          class="rotulo"
          [attr.x]="g.maximo.x"
          [attr.y]="g.maximo.y - 10"
          [attr.text-anchor]="g.anclaMax"
        >
          {{ 'grafico.max' | transloco }} {{ historico().maximo | numero: '1.2-2' }}
        </text>
        <circle class="punto" [attr.cx]="g.minimo.x" [attr.cy]="g.minimo.y" r="4" />
        <text
          class="rotulo"
          [attr.x]="g.minimo.x"
          [attr.y]="g.minimo.y + 20"
          [attr.text-anchor]="g.anclaMin"
        >
          {{ 'grafico.min' | transloco }} {{ historico().minimo | numero: '1.2-2' }}
        </text>

        <circle class="halo" [attr.cx]="g.final.x" [attr.cy]="g.final.y" r="9" />
        <circle class="punto punto--serie" [attr.cx]="g.final.x" [attr.cy]="g.final.y" r="4" />
        <g [attr.transform]="'translate(' + (ancho - der + 6) + ',' + g.yRotuloFinal + ')'">
          <rect class="pastilla-final" x="0" y="-11" width="76" height="22" rx="11" />
          <text
            class="rotulo rotulo--final"
            x="38"
            y="0"
            text-anchor="middle"
            dominant-baseline="central"
          >
            {{ g.ultimo | numero: '1.2-2' }}
          </text>
        </g>

        @if (seleccion(); as s) {
          <line
            class="cruz"
            [attr.x1]="s.x"
            [attr.x2]="s.x"
            [attr.y1]="precioArriba"
            [attr.y2]="volumenAbajo"
          />
          <line
            class="cruz cruz--horizontal"
            [attr.x1]="izq"
            [attr.x2]="ancho - der"
            [attr.y1]="s.y"
            [attr.y2]="s.y"
          />
          <circle class="punto punto--serie" [attr.cx]="s.x" [attr.cy]="s.y" r="5" />
        }

        <rect
          class="captura"
          [attr.x]="izq"
          [attr.y]="precioArriba"
          [attr.width]="ancho - izq - der"
          [attr.height]="volumenAbajo - precioArriba"
          (pointermove)="mover($event)"
          (pointerleave)="indice.set(null)"
        />
      </svg>

      @if (seleccion(); as s) {
        <div
          class="tooltip"
          [class.tooltip--izquierda]="s.x > ancho / 2"
          [style.left.%]="(s.x / ancho) * 100"
          role="status"
        >
          <span class="texto-suave">{{ s.fecha }}</span>
          <strong>{{ s.barra.cierre | dinero }}</strong>
          @if (tipo() === 'velas') {
            <span
              class="cambio"
              [class.cambio--sube]="s.barra.cierre >= s.barra.apertura"
              [class.cambio--baja]="s.barra.cierre < s.barra.apertura"
            >
              {{ 'grafico.cambioVela' | transloco: { valor: cambioVela(s.barra) } }}
            </span>
          }
          <dl>
            <dt>{{ 'grafico.apertura' | transloco }}</dt>
            <dd>{{ s.barra.apertura | numero: '1.2-2' }}</dd>
            <dt>{{ 'grafico.maximo' | transloco }}</dt>
            <dd>{{ s.barra.maximo | numero: '1.2-2' }}</dd>
            <dt>{{ 'grafico.minimo' | transloco }}</dt>
            <dd>{{ s.barra.minimo | numero: '1.2-2' }}</dd>
            <dt>{{ 'grafico.volumen' | transloco }}</dt>
            <dd>{{ s.barra.volumen | numero }}</dd>
          </dl>
        </div>
      }
    </div>

    <details class="tabla">
      <summary>{{ 'grafico.verTabla' | transloco }}</summary>
      <div class="tabla-contenedor">
        <table>
          <thead>
            <tr>
              <th scope="col">{{ 'grafico.fecha' | transloco }}</th>
              <th scope="col">{{ 'grafico.apertura' | transloco }}</th>
              <th scope="col">{{ 'grafico.minimo' | transloco }}</th>
              <th scope="col">{{ 'grafico.maximo' | transloco }}</th>
              <th scope="col">{{ 'grafico.cierre' | transloco }}</th>
              <th scope="col">{{ 'grafico.volumen' | transloco }}</th>
            </tr>
          </thead>
          <tbody>
            @for (b of historico().barras; track b.hora.getTime()) {
              <tr>
                <td>{{ fecha(b) }}</td>
                <td>{{ b.apertura | numero: '1.2-2' }}</td>
                <td>{{ b.minimo | numero: '1.2-2' }}</td>
                <td>{{ b.maximo | numero: '1.2-2' }}</td>
                <td>{{ b.cierre | numero: '1.2-2' }}</td>
                <td>{{ b.volumen | numero }}</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </details>
  `,
  styles: `
    :host {
      display: block;
    }
    .tipos {
      display: inline-flex;
      gap: 2px;
      margin-bottom: 8px;
      padding: 3px;
      border: 1px solid var(--border-default);
      border-radius: 999px;
    }
    .tipo {
      padding: 4px 12px;
      border: 0;
      border-radius: 999px;
      background: transparent;
      color: var(--texto-suave);
      font: inherit;
      font-size: 0.8rem;
      cursor: pointer;
    }
    .tipo:focus-visible {
      outline: 2px solid var(--border-active);
      outline-offset: 2px;
    }
    .tipo--activo {
      background: var(--color-primary);
      color: var(--primario-texto);
      font-weight: 600;
    }
    .vela--sube {
      --vela: var(--positivo);
    }
    .vela--baja {
      --vela: var(--negativo);
    }
    .mecha {
      stroke: var(--vela);
      stroke-width: 1;
    }
    .cuerpo {
      fill: var(--vela);
      stroke: var(--vela);
      stroke-width: 1;
      animation: aparecer 500ms ease-out both;
    }
    .vela--activa .cuerpo,
    .vela--activa .mecha {
      stroke-width: 2;
    }
    .volumen--sube {
      fill: var(--positivo);
    }
    .volumen--baja {
      fill: var(--negativo);
    }
    .cambio {
      font-variant-numeric: tabular-nums;
    }
    .cambio--sube {
      color: var(--positivo);
    }
    .cambio--baja {
      color: var(--negativo);
    }
    .lienzo {
      --serie: var(--color-primary);
      position: relative;
    }
    .lienzo.baja {
      --serie: var(--negativo);
    }
    svg {
      display: block;
      width: 100%;
      height: auto;
      overflow: visible;
      border-radius: 8px;
    }
    svg:focus-visible {
      outline: 2px solid var(--border-active);
      outline-offset: 4px;
    }
    .degradado-inicio {
      stop-color: var(--serie);
      stop-opacity: 0.32;
    }
    .degradado-fin {
      stop-color: var(--serie);
      stop-opacity: 0;
    }
    .rejilla {
      stroke: rgb(125 155 147 / 14%);
      stroke-width: 1;
    }
    .eje {
      fill: var(--texto-suave);
      font-size: 11px;
      font-variant-numeric: tabular-nums;
    }
    .eje--titulo {
      font-weight: 600;
    }
    .area {
      animation: aparecer 600ms ease-out both;
    }
    .linea {
      fill: none;
      stroke: var(--serie);
      stroke-width: 2;
      stroke-linejoin: round;
      stroke-linecap: round;
      stroke-dasharray: 1;
      animation: trazar 900ms cubic-bezier(0.3, 0.7, 0.2, 1) both;
    }
    .volumen {
      fill: var(--texto-suave);
      opacity: 0.3;
    }
    .volumen--activo {
      fill: var(--serie);
      opacity: 0.9;
    }
    .promedio {
      stroke: var(--texto-suave);
      stroke-width: 1;
      stroke-dasharray: 5 5;
    }
    .rotulo {
      fill: var(--texto);
      font-size: 12px;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }
    .rotulo-titulo {
      fill: var(--texto-suave);
      font-size: 10px;
      font-weight: 600;
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }
    .punto {
      fill: var(--texto);
      stroke: var(--superficie);
      stroke-width: 2;
    }
    .punto--serie {
      fill: var(--serie);
    }
    .halo {
      fill: var(--serie);
      opacity: 0.25;
      transform-box: fill-box;
      transform-origin: center;
      animation: latir 2.4s ease-in-out infinite;
    }
    .pastilla-final {
      fill: var(--serie);
    }
    .rotulo--final {
      fill: var(--primario-texto);
    }
    .cruz {
      stroke: var(--texto-suave);
      stroke-width: 1;
    }
    .cruz--horizontal {
      stroke-dasharray: 2 3;
    }
    .captura {
      fill: transparent;
      cursor: crosshair;
    }
    .tooltip {
      position: absolute;
      top: 8px;
      transform: translateX(14px);
      display: grid;
      gap: 4px;
      min-width: 168px;
      padding: 10px 12px;
      border: 1px solid var(--border-default);
      border-radius: 12px;
      background: rgb(17 29 25 / 94%);
      box-shadow: 0 10px 28px rgb(0 0 0 / 45%);
      backdrop-filter: blur(6px);
      font-size: 0.8rem;
      white-space: nowrap;
      pointer-events: none;
    }
    .tooltip--izquierda {
      transform: translateX(calc(-100% - 14px));
    }
    .tooltip strong {
      font-size: 1.05rem;
    }
    .tooltip dl {
      display: grid;
      grid-template-columns: auto auto;
      gap: 2px 14px;
      margin: 4px 0 0;
    }
    .tooltip dt {
      color: var(--texto-suave);
    }
    .tooltip dd {
      margin: 0;
      text-align: right;
      font-variant-numeric: tabular-nums;
    }
    .tabla {
      margin-top: 4px;
      font-size: 0.85rem;
    }
    .tabla summary {
      cursor: pointer;
      color: var(--texto-suave);
    }
    .tabla-contenedor {
      max-height: 280px;
      margin-top: 8px;
      overflow: auto;
    }
    .tabla table {
      width: 100%;
      border-collapse: collapse;
      font-variant-numeric: tabular-nums;
    }
    .tabla th,
    .tabla td {
      padding: 4px 8px;
      text-align: right;
      border-bottom: 1px solid var(--borde);
    }
    .tabla th:first-child,
    .tabla td:first-child {
      text-align: left;
    }
    @keyframes trazar {
      from {
        stroke-dashoffset: 1;
      }
      to {
        stroke-dashoffset: 0;
      }
    }
    @keyframes aparecer {
      from {
        opacity: 0;
      }
    }
    @keyframes latir {
      50% {
        transform: scale(1.6);
        opacity: 0;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .linea,
      .area,
      .cuerpo,
      .halo {
        animation: none;
      }
    }
  `,
})
export class GraficoHistorico {
  readonly historico = input.required<Historico>();
  private readonly idioma = inject(Idioma);

  protected readonly ancho = ANCHO;
  protected readonly alto = ALTO;
  protected readonly izq = IZQ;
  protected readonly der = DER;
  protected readonly precioArriba = PRECIO_ARRIBA;
  protected readonly volumenArriba = VOLUMEN_ARRIBA;
  protected readonly volumenAbajo = VOLUMEN_ABAJO;
  protected readonly ejeX = EJE_X;
  protected readonly idDegradado = `aud-degradado-${siguienteId++}`;

  /** Barra bajo el cursor o elegida con el teclado. */
  protected readonly indice = signal<number | null>(null);

  protected readonly tipos: TipoGrafico[] = ['linea', 'velas'];
  /** Línea con promedio o velas japonesas; se recuerda en este navegador. */
  readonly tipo = signal<TipoGrafico>(tipoGuardado());

  protected readonly geometria = computed(() =>
    geometria(this.historico(), this.idioma.locale(), this.tipo()),
  );

  protected readonly seleccion = computed(() => {
    const i = this.indice();
    const h = this.historico();
    const barra = i === null ? undefined : h.barras[i];
    if (i === null || !barra) {
      return null;
    }
    return {
      ...this.geometria().puntos[i],
      barra,
      fecha: fechaLarga(barra.hora, h.rango, this.idioma.locale()),
    };
  });

  protected readonly resumen = computed(() => {
    const h = this.historico();
    const n = (v: number) =>
      v.toLocaleString(this.idioma.locale(), {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
    // Parámetros de la descripción accesible (i18n → grafico.resumen).
    return {
      ticker: h.ticker,
      barras: h.barras.length,
      promedio: n(h.promedio),
      minimo: n(h.minimo),
      maximo: n(h.maximo),
    };
  });

  protected mover(evento: PointerEvent): void {
    const rect = (evento.currentTarget as SVGRectElement).ownerSVGElement?.getBoundingClientRect();
    if (!rect || rect.width === 0) {
      return;
    }
    const x = ((evento.clientX - rect.left) / rect.width) * ANCHO;
    this.indice.set(indiceMasCercano(this.geometria().puntos, x));
  }

  protected teclado(evento: KeyboardEvent): void {
    const ultimo = this.historico().barras.length - 1;
    const actual = this.indice() ?? ultimo;
    const siguiente: Record<string, number> = {
      ArrowLeft: Math.max(0, actual - 1),
      ArrowRight: Math.min(ultimo, actual + 1),
      Home: 0,
      End: ultimo,
    };
    if (evento.key in siguiente) {
      evento.preventDefault();
      this.indice.set(siguiente[evento.key]);
    } else if (evento.key === 'Escape') {
      this.indice.set(null);
    }
  }

  protected elegir(tipo: TipoGrafico): void {
    this.tipo.set(tipo);
    try {
      localStorage.setItem(CLAVE_TIPO_GRAFICO, tipo);
    } catch {
      // Sin almacenamiento: la elección vale solo mientras la pantalla siga abierta.
    }
  }

  /** Variación de la vela (cierre frente a apertura) con signo y en porcentaje. */
  protected cambioVela(barra: BarraHistorica): string {
    const cambio =
      barra.apertura === 0 ? 0 : ((barra.cierre - barra.apertura) / barra.apertura) * 100;
    const texto = Math.abs(cambio).toLocaleString(this.idioma.locale(), {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    return `${cambio >= 0 ? '+' : '−'}${texto} %`;
  }

  protected fecha(barra: BarraHistorica): string {
    return fechaLarga(barra.hora, this.historico().rango, this.idioma.locale());
  }
}

/**
 * Escalas, trazos, marcas de los ejes y posición de las referencias. En velas la escala
 * cubre además el máximo y el mínimo de cada barra, para que ninguna mecha se salga.
 */
export function geometria(h: Historico, locale = 'es-CO', tipo: TipoGrafico = 'linea') {
  const barras = h.barras;
  const n = barras.length;
  const anchoUtil = ANCHO - IZQ - DER;
  const altoUtil = PRECIO_ABAJO - PRECIO_ARRIBA;

  const extremos = tipo === 'velas' ? barras.flatMap((b) => [b.minimo, b.maximo]) : [];
  const bajo = Math.min(h.minimo, ...barras.map((b) => b.cierre), ...extremos);
  const alto = Math.max(h.maximo, ...barras.map((b) => b.cierre), ...extremos);
  const marcas = marcasLimpias(bajo, alto, 4);
  const y0 = Math.min(bajo, marcas[0]);
  const y1 = Math.max(alto, marcas[marcas.length - 1]);
  const escalaY = (v: number) => PRECIO_ABAJO - ((v - y0) / (y1 - y0 || 1)) * altoUtil;
  const paso = n <= 1 ? anchoUtil : anchoUtil / (n - 1);
  const escalaX = (i: number) => (n <= 1 ? IZQ + anchoUtil / 2 : IZQ + i * paso);

  const puntos: Punto[] = barras.map((b, i) => ({ x: escalaX(i), y: escalaY(b.cierre) }));
  const linea = puntos
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(' ');
  const area =
    n > 0
      ? `${linea} L${puntos[n - 1].x.toFixed(1)},${PRECIO_ABAJO} L${puntos[0].x.toFixed(1)},${PRECIO_ABAJO} Z`
      : '';

  const maxVolumen = Math.max(1, ...barras.map((b) => b.volumen));
  const anchoVolumen = Math.max(1, Math.min(14, paso * 0.6));
  const volumen = barras.map((b, i) => {
    const altoBarra = Math.max(1, (b.volumen / maxVolumen) * (VOLUMEN_ABAJO - VOLUMEN_ARRIBA));
    return {
      x: escalaX(i) - anchoVolumen / 2,
      y: VOLUMEN_ABAJO - altoBarra,
      ancho: anchoVolumen,
      alto: altoBarra,
    };
  });

  // Velas: cuerpo de la apertura al cierre (al menos 1 de alto) y mecha del mínimo al máximo.
  const anchoVela = Math.max(1, Math.min(14, paso * 0.7));
  const velas = barras.map((b, i) => {
    const yApertura = escalaY(b.apertura);
    const yCierre = escalaY(b.cierre);
    return {
      x: escalaX(i),
      ancho: anchoVela,
      yMaximo: escalaY(b.maximo),
      yMinimo: escalaY(b.minimo),
      yCuerpo: Math.min(yApertura, yCierre),
      altoCuerpo: Math.max(1, Math.abs(yApertura - yCierre)),
      sube: b.cierre >= b.apertura,
    };
  });

  const iMin = indicePorHora(barras, h.minimoEn);
  const iMax = indicePorHora(barras, h.maximoEn);
  const minimo = { x: escalaX(iMin), y: escalaY(h.minimo) };
  const maximo = { x: escalaX(iMax), y: escalaY(h.maximo) };
  const ancla = (x: number) => (x < IZQ + 50 ? 'start' : x > ANCHO - DER - 50 ? 'end' : 'middle');

  const pasoX = Math.max(1, Math.ceil((n - 1) / 5));
  const marcasX = [];
  for (let i = 0; i < n; i += pasoX) {
    const x = escalaX(i);
    marcasX.push({ i, x, ancla: ancla(x), texto: fechaEje(barras[i].hora, h.rango, locale) });
  }

  const final = n > 0 ? puntos[n - 1] : { x: IZQ, y: escalaY(h.promedio) };
  const yPromedio = escalaY(h.promedio);
  const [yRotuloFinal, yRotuloPromedio] = separar(final.y, yPromedio);

  const salto = marcas.length > 1 ? marcas[1] - marcas[0] : 1;
  return {
    puntos,
    linea,
    area,
    velas,
    volumen,
    marcasY: marcas.map((valor) => ({ valor, y: escalaY(valor) })),
    formatoY: salto < 1 ? '1.2-2' : '1.0-0',
    marcasX,
    yPromedio,
    yRotuloPromedio,
    yRotuloFinal,
    minimo,
    maximo,
    anclaMin: ancla(minimo.x),
    anclaMax: ancla(maximo.x),
    final,
    ultimo: n > 0 ? barras[n - 1].cierre : h.promedio,
    sube: h.variacion >= 0,
  };
}

/**
 * Aleja dos rótulos de la columna derecha (último precio y promedio) para que no se
 * monten; el del promedio ocupa dos líneas, así que necesita más espacio.
 */
export function separar(yFinal: number, yPromedio: number): [number, number] {
  const minimo = SEPARACION_ROTULOS * 1.6;
  const distancia = yPromedio - yFinal;
  if (Math.abs(distancia) >= minimo) {
    return [yFinal, yPromedio];
  }
  const sentido = distancia >= 0 ? 1 : -1;
  const medio = (yFinal + yPromedio) / 2;
  return [medio - (sentido * minimo) / 2, medio + (sentido * minimo) / 2];
}

/** Marcas del eje Y en números redondos (1, 2, 2,5 o 5 × 10^k). */
export function marcasLimpias(bajo: number, alto: number, cuantas: number): number[] {
  if (!(alto > bajo)) {
    const v = Math.round(bajo);
    return [v - 1, v, v + 1];
  }
  const bruto = (alto - bajo) / cuantas;
  const potencia = 10 ** Math.floor(Math.log10(bruto));
  const paso = [1, 2, 2.5, 5, 10].map((m) => m * potencia).find((p) => p >= bruto) ?? 10 * potencia;
  const marcas: number[] = [];
  for (let v = Math.floor(bajo / paso) * paso; v <= alto + paso * 0.001; v += paso) {
    marcas.push(Number(v.toFixed(6)));
  }
  if (marcas[marcas.length - 1] < alto) {
    marcas.push(Number((marcas[marcas.length - 1] + paso).toFixed(6)));
  }
  return marcas;
}

export function indiceMasCercano(puntos: Punto[], x: number): number {
  let mejor = 0;
  for (let i = 1; i < puntos.length; i++) {
    if (Math.abs(puntos[i].x - x) < Math.abs(puntos[mejor].x - x)) {
      mejor = i;
    }
  }
  return mejor;
}

function indicePorHora(barras: { hora: Date }[], hora: Date): number {
  const i = barras.findIndex((b) => b.hora.getTime() === hora.getTime());
  return i < 0 ? 0 : i;
}
