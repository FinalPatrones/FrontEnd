import { Numero } from '../../compartido/formato';
import { Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { Dinero } from '../../compartido/dinero';
import { FocoLuz, Revelar } from '../../compartido/efectos';
import { Cotizaciones } from '../../core/cotizaciones';

type TipoCondicional = 'stop-loss' | 'take-profit';

interface NivelesGrafica {
  puntos: string;
  area: string;
  sube: boolean;
  lineas: { y: number; valor: number }[];
  stopY: number | null;
  takeY: number | null;
}

@Component({
  selector: 'aud-orden-condicional',
  imports: [TranslocoPipe, Numero, Dinero, FocoLuz, FormsModule, Revelar],
  template: `
    <div class="encabezado" audRevelar>
      <div>
        <h1>{{ 'condicional.titulo' | transloco }}</h1>
        <p class="texto-suave">{{ 'condicional.protege' | transloco: { ticker: activo() } }}</p>
      </div>
    </div>

    <div class="disposicion">
      <section class="tarjeta panel-formulario" audRevelar audFocoLuz>
        <div class="posicion-activo">
          <span class="simbolo">{{ activo() }}</span>
          <div class="posicion-datos">
            <strong
              >{{ activo() }} -
              {{ 'condicional.disponibles' | transloco: { n: disponibles } }}</strong
            >
            <span class="texto-suave">{{ 'condicional.precioActual' | transloco }}</span>
          </div>
          <div class="precio">{{ precioActual() | dinero }}</div>
        </div>

        <div class="campo">
          <span class="etiqueta">{{ 'condicional.tipo' | transloco }}</span>
          <div class="tipos" role="group" [attr.aria-label]="'condicional.tipoAria' | transloco">
            <button
              class="tipo"
              type="button"
              [class.activo]="tipo() === 'stop-loss'"
              [attr.aria-pressed]="tipo() === 'stop-loss'"
              (click)="cambiarTipo('stop-loss')"
            >
              Stop Loss
            </button>
            <button
              class="tipo"
              type="button"
              [class.activo]="tipo() === 'take-profit'"
              [attr.aria-pressed]="tipo() === 'take-profit'"
              (click)="cambiarTipo('take-profit')"
            >
              Take Profit
            </button>
          </div>
        </div>

        <div class="campo">
          <label for="precioActivacion">{{ 'condicional.precioActivacion' | transloco }}</label>
          <input
            id="precioActivacion"
            name="precioActivacion"
            type="number"
            min="0.01"
            step="0.01"
            [ngModel]="precioActivacion()"
            (ngModelChange)="precioActivacion.set(+$event)"
          />
          <span class="ayuda" [class.ayuda--error]="!rangoValido()">
            {{
              (tipo() === 'stop-loss' ? 'condicional.rangoDebajo' : 'condicional.rangoEncima')
                | transloco: { precio: precioActual() | numero: '1.2-2' }
            }}
          </span>
        </div>

        <div class="campo">
          <label for="cantidad">{{ 'condicional.cantidad' | transloco }}</label>
          <input
            id="cantidad"
            name="cantidad"
            type="number"
            min="1"
            step="1"
            [ngModel]="cantidad()"
            (ngModelChange)="cantidad.set(+$event)"
          />
        </div>

        <div class="desglose">
          <div>
            <span class="etiqueta">{{ 'condicional.subtotal' | transloco }}</span>
            <strong>{{ subtotal() | dinero }}</strong>
          </div>
          <div>
            <span class="etiqueta">{{ 'condicional.comision' | transloco }}</span>
            <strong>{{ comision() | dinero }}</strong>
          </div>
          <div class="neto">
            <span class="etiqueta">{{ 'condicional.neto' | transloco }}</span>
            <strong>{{ neto() | dinero }}</strong>
          </div>
        </div>

        <button
          class="boton boton--primario boton--ancho"
          type="button"
          [disabled]="!rangoValido() || cantidad() < 1"
          (click)="revisar()"
        >
          {{ 'condicional.revisar' | transloco }}
        </button>

        @if (mensajeRevision()) {
          <div class="aviso aviso--exito" role="status">{{ mensajeRevision() | transloco }}</div>
        }
      </section>

      <aside class="panel-lateral">
        <section class="tarjeta panel-niveles" audRevelar audFocoLuz>
          <h2>{{ 'condicional.niveles' | transloco }}</h2>
          <p class="texto-suave">
            {{ 'condicional.limites' | transloco: { ticker: activo() } }}
          </p>

          @if (niveles(); as n) {
            <svg
              class="grafico-niveles"
              viewBox="0 0 360 200"
              role="img"
              [attr.aria-label]="'condicional.nivelesAria' | transloco: { ticker: activo() }"
            >
              @for (linea of n.lineas; track linea.valor) {
                <line class="linea-guia" x1="0" x2="360" [attr.y1]="linea.y" [attr.y2]="linea.y" />
              }
              <polygon class="area-tendencia" [attr.points]="n.area" />
              <polyline
                class="linea-tendencia"
                [class.linea-tendencia--baja]="!n.sube"
                [attr.points]="n.puntos"
              />

              @if (n.stopY !== null) {
                <line class="linea-stop" x1="0" x2="360" [attr.y1]="n.stopY" [attr.y2]="n.stopY" />
                <text class="etiqueta-nivel" x="8" [attr.y]="n.stopY - 6">
                  Stop Loss - {{ precioActivacion() | dinero }}
                </text>
              }
              @if (n.takeY !== null) {
                <line class="linea-take" x1="0" x2="360" [attr.y1]="n.takeY" [attr.y2]="n.takeY" />
                <text class="etiqueta-nivel" x="8" [attr.y]="n.takeY - 6">
                  Take Profit - {{ precioActivacion() | dinero }}
                </text>
              } @else {
                <text class="etiqueta-nivel etiqueta-nivel--tenue" x="8" y="14">Take Profit —</text>
              }
            </svg>
          }

          <dl class="lista-niveles">
            <div>
              <dt>Stop Loss</dt>
              <dd>{{ stopLoss() | dinero }}</dd>
            </div>
            <div>
              <dt>Take Profit</dt>
              <dd>{{ takeProfit() | dinero }}</dd>
            </div>
            <div>
              <dt>{{ 'condicional.envio' | transloco }}</dt>
              <dd>{{ 'condicional.nativa' | transloco }}</dd>
            </div>
          </dl>
        </section>
      </aside>
    </div>
  `,
  styles: `
    .encabezado {
      margin-bottom: 16px;
    }
    .encabezado p {
      margin: 4px 0 0;
    }
    .disposicion {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 380px;
      gap: 16px;
      align-items: start;
    }
    .posicion-activo {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 14px;
      border: 1px solid var(--border-default);
      border-radius: 12px;
      background: rgb(8 21 18 / 32%);
    }
    .simbolo {
      display: grid;
      place-items: center;
      width: 46px;
      height: 46px;
      border-radius: 14px;
      background: linear-gradient(135deg, var(--primario), var(--secundario));
      color: var(--primario-texto);
      font-weight: 800;
    }
    .posicion-datos {
      display: grid;
      gap: 2px;
      flex: 1;
    }
    .posicion-datos span {
      font-size: 0.8rem;
    }
    .precio {
      font-size: 1.25rem;
      font-weight: 800;
    }
    .campo {
      display: grid;
      gap: 6px;
      margin-top: 16px;
    }
    .campo label,
    .campo .etiqueta {
      color: var(--texto-suave);
      font-size: 0.8rem;
      font-weight: 600;
    }
    .campo input {
      width: 100%;
      min-height: 40px;
      padding: 8px 12px;
      border: 1px solid var(--border-default);
      border-radius: 10px;
      background: rgb(8 21 18 / 55%);
      color: var(--texto);
      font: inherit;
      transition:
        border-color 160ms ease,
        box-shadow 160ms ease,
        background 160ms ease;
    }
    .campo input:focus-visible {
      outline: none;
      border-color: var(--border-active);
      background: rgb(8 21 18 / 75%);
      box-shadow: 0 0 0 3px var(--glow-green);
    }
    .ayuda {
      color: var(--texto-suave);
      font-size: 0.75rem;
    }
    .ayuda--error {
      color: var(--negativo);
    }
    .tipos {
      display: flex;
      gap: 8px;
    }
    .tipo {
      flex: 1;
      min-height: 40px;
      padding: 8px 14px;
      border: 1px solid var(--border-default);
      border-radius: 10px;
      background: rgb(8 21 18 / 45%);
      color: var(--texto-suave);
      font: inherit;
      font-weight: 600;
      cursor: pointer;
      transition:
        background 160ms ease,
        color 160ms ease,
        border-color 160ms ease;
    }
    .tipo:hover {
      color: var(--texto);
      border-color: var(--border-active);
    }
    .tipo.activo {
      border-color: var(--border-active);
      background: rgb(0 212 154 / 12%);
      color: var(--color-mint);
    }
    .desglose {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 10px;
      margin-top: 20px;
      padding: 14px;
      border: 1px solid var(--border-default);
      border-radius: 12px;
      background: rgb(8 21 18 / 32%);
    }
    .desglose div {
      display: grid;
      gap: 3px;
    }
    .desglose strong {
      font-size: 0.95rem;
    }
    .desglose .neto strong {
      color: var(--positivo);
    }
    .boton--ancho {
      width: 100%;
      margin-top: 16px;
    }
    .boton:disabled {
      opacity: 0.45;
      cursor: not-allowed;
      transform: none;
      box-shadow: none;
    }
    .panel-niveles p {
      margin: 4px 0 0;
      font-size: 0.85rem;
    }
    .grafico-niveles {
      display: block;
      width: 100%;
      height: auto;
      margin: 16px 0;
    }
    .linea-guia {
      stroke: rgb(125 155 147 / 18%);
      stroke-width: 1;
    }
    .area-tendencia {
      fill: var(--positivo-fondo);
    }
    .linea-tendencia {
      fill: none;
      stroke: var(--positivo);
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .linea-tendencia--baja {
      stroke: var(--negativo);
    }
    .linea-stop {
      stroke: var(--negativo);
      stroke-width: 1.5;
      stroke-dasharray: 5 4;
    }
    .linea-take {
      stroke: var(--positivo);
      stroke-width: 1.5;
      stroke-dasharray: 5 4;
    }
    .etiqueta-nivel {
      fill: var(--negativo);
      font-size: 10px;
      font-weight: 700;
    }
    .etiqueta-nivel--tenue {
      fill: var(--texto-suave);
      font-weight: 600;
    }
    .lista-niveles {
      display: grid;
      gap: 10px;
      margin: 0;
      padding-top: 14px;
      border-top: 1px solid var(--border-default);
    }
    .lista-niveles div {
      display: flex;
      justify-content: space-between;
      gap: 12px;
    }
    .lista-niveles dt {
      color: var(--texto-suave);
      font-size: 0.85rem;
    }
    .lista-niveles dd {
      margin: 0;
      font-weight: 700;
      text-align: right;
    }
    @media (max-width: 900px) {
      .disposicion {
        grid-template-columns: 1fr;
      }
    }
    @media (max-width: 640px) {
      .desglose {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class OrdenCondicional {
  // Con withComponentInputBinding, un parámetro ausente en la URL llega como undefined
  // (no toma el valor por defecto): entrar directo al menú no debe romper la pantalla.
  readonly ticker = input<string | undefined>('AAPL');

  private readonly cotizaciones = inject(Cotizaciones);
  private readonly transloco = inject(TranslocoService);

  protected readonly disponibles = 25;
  protected readonly tipo = signal<TipoCondicional>('stop-loss');
  protected readonly precioActivacion = signal(165);
  protected readonly cantidad = signal(25);
  protected readonly mensajeRevision = signal('');

  protected readonly activo = computed(() => (this.ticker() || 'AAPL').toUpperCase());
  protected readonly precioActual = computed(
    () => this.cotizaciones.de(this.activo())()?.precio ?? 175.42,
  );
  protected readonly rangoValido = computed(() => {
    const precio = this.precioActivacion();
    const actual = this.precioActual();
    return this.tipo() === 'stop-loss' ? precio < actual : precio > actual;
  });
  protected readonly subtotal = computed(() => this.cantidad() * this.precioActivacion());
  protected readonly comision = computed(() => this.subtotal() * 0.02);
  protected readonly neto = computed(() => this.subtotal() - this.comision());
  protected readonly stopLoss = computed(() =>
    this.tipo() === 'stop-loss' ? this.precioActivacion() : null,
  );
  protected readonly takeProfit = computed(() =>
    this.tipo() === 'take-profit' ? this.precioActivacion() : null,
  );
  protected readonly niveles = computed<NivelesGrafica | null>(() => {
    const precio = this.precioActual();
    const stop = this.stopLoss();
    const take = this.takeProfit();
    return construirNiveles(this.activo(), precio, stop, take);
  });

  protected cambiarTipo(tipo: TipoCondicional): void {
    this.tipo.set(tipo);
    const precio = this.precioActual();
    this.precioActivacion.set(
      Math.round((tipo === 'stop-loss' ? precio * 0.94 : precio * 1.06) * 100) / 100,
    );
    this.mensajeRevision.set('');
  }

  protected revisar(): void {
    this.mensajeRevision.set(
      this.transloco.translate('condicional.lista', {
        tipo: this.tipo() === 'stop-loss' ? 'Stop Loss' : 'Take Profit',
        cantidad: this.cantidad(),
        ticker: this.activo(),
        precio: this.precioActivacion().toFixed(2),
      }),
    );
  }
}

function generadorSemilla(semilla: string): () => number {
  let hash = 2166136261;
  for (let i = 0; i < semilla.length; i++) {
    hash = Math.imul(hash ^ semilla.charCodeAt(i), 16777619);
  }
  return () => {
    hash += 0x6d2b79f5;
    let t = hash;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function construirNiveles(
  ticker: string,
  precio: number,
  stop: number | null,
  take: number | null,
): NivelesGrafica {
  const azar = generadorSemilla(`${ticker}:condicional`);
  const cantidad = 36;
  const valores: number[] = [];
  let valor = precio * (0.985 + azar() * 0.01);

  for (let i = 0; i < cantidad; i++) {
    valor *= 1 + (azar() - 0.5) * 0.004;
    valores.push(valor);
  }

  const escala = precio / valores[valores.length - 1];
  const ajustados = valores.map((v) => v * escala);
  const referencias = [
    precio,
    ...ajustados,
    ...(stop !== null ? [stop] : []),
    ...(take !== null ? [take] : []),
  ];
  const minimoBruto = Math.min(...referencias);
  const maximoBruto = Math.max(...referencias);
  const relleno = Math.max((maximoBruto - minimoBruto) * 0.1, precio * 0.002);
  const minimo = minimoBruto - relleno;
  const maximo = maximoBruto + relleno;
  const rango = Math.max(maximo - minimo, 0.01);
  const ancho = 360;
  const alto = 200;
  const margenSuperior = 16;
  const margenInferior = 18;

  const y = (v: number) =>
    margenSuperior + ((maximo - v) / rango) * (alto - margenSuperior - margenInferior);

  const puntos = ajustados
    .map((v, i) => {
      const x = (i / (cantidad - 1)) * ancho;
      return `${x.toFixed(1)},${y(v).toFixed(1)}`;
    })
    .join(' ');

  const lineas = Array.from({ length: 4 }, (_, i) => {
    const valorLinea = maximo - (rango * i) / 3;
    return { y: y(valorLinea), valor: valorLinea };
  });

  return {
    puntos,
    area: `0,${alto} ${puntos} ${ancho},${alto}`,
    sube: precio >= ajustados[0],
    lineas,
    stopY: stop !== null ? y(stop) : null,
    takeY: take !== null ? y(take) : null,
  };
}
