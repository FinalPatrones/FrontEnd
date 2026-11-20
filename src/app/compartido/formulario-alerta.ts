import {
  Component,
  DestroyRef,
  OnInit,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { SelectorAccion } from './formulario';
import { TranslocoPipe } from '@jsverse/transloco';
import { AlertasApi, DireccionAlerta, ReglaAlerta, errorAlertas } from '../core/alertas';
import { CatalogoAcciones } from '../core/catalogo-acciones';
import { Cotizaciones } from '../core/cotizaciones';
import { Dinero } from './dinero';
import { Numero } from './formato';

type Mensaje = { tipo: 'exito' | 'error'; clave: string; detalle?: string | null } | null;

interface Opcion {
  ticker: string;
  empresa: string;
}

const TICKER_VALIDO = /^[A-Z][A-Z.]{0,9}$/;
/** Si ms02 no responde, al menos las acciones más comunes. */
const RESPALDO: Opcion[] = [
  { ticker: 'AAPL', empresa: 'Apple Inc.' },
  { ticker: 'MSFT', empresa: 'Microsoft Corporation' },
  { ticker: 'NVDA', empresa: 'NVIDIA Corporation' },
  { ticker: 'GOOGL', empresa: 'Alphabet Inc.' },
  { ticker: 'AMZN', empresa: 'Amazon.com Inc.' },
  { ticker: 'TSLA', empresa: 'Tesla Inc.' },
];
/** Atajos (% desde el precio actual) y alcance del deslizador. */
export const ATAJOS_ALERTA = [-10, -5, -2, 2, 5, 10] as const;
const RANGO_DESLIZADOR = 20;

const redondear = (n: number) => Math.round(n * 100) / 100;

/**
 * CMP · Formulario de alerta de precio (ms07), en UI-INV-19 y en el detalle de la
 * acción junto a Comprar y Vender. Se elige la acción, se ve su precio y el umbral se
 * pone con atajos de ±%, un deslizador o a mano; la dirección (sube a / baja a) sale
 * sola de comparar el umbral con el precio actual.
 */
@Component({
  selector: 'aud-formulario-alerta',
  imports: [Dinero, FormsModule, Numero, RouterLink, SelectorAccion, TranslocoPipe],
  template: `
    @if (!fijo()) {
      <div class="campo">
        <label class="etiqueta" for="alerta-accion">{{ 'alertas.accion' | transloco }}</label>
        <aud-selector-accion
          id="alerta-accion"
          [opciones]="opciones()"
          [valor]="simbolo()"
          (valorChange)="elegir($event)"
          [placeholder]="'alertas.elegirAccion' | transloco"
          [sinResultados]="'watchlist.sinResultados' | transloco"
        />
      </div>
    }

    @if (simbolo()) {
      <div class="precio-hoy">
        <span class="etiqueta">{{ 'alertas.precioDe' | transloco: { ticker: simbolo() } }}</span>
        <strong class="precio">{{ precio() | dinero }}</strong>
      </div>

      <label class="campo">
        <span class="etiqueta">{{ 'alertas.llegueA' | transloco }}</span>
        <input
          name="umbral"
          type="number"
          min="0.01"
          step="0.01"
          inputmode="decimal"
          [placeholder]="precio() !== null ? (precio()! | numero: '1.2-2') : ''"
          [ngModel]="umbral()"
          (ngModelChange)="umbral.set($event === '' || $event === null ? null : +$event)"
        />
      </label>

      @if (precio() !== null) {
        <div class="atajos" role="group" [attr.aria-label]="'alertas.atajos' | transloco">
          @for (pct of atajos; track pct) {
            <button
              type="button"
              class="atajo"
              [class.atajo--baja]="pct < 0"
              [class.activo]="atajoActivo() === pct"
              (click)="aplicarAtajo(pct)"
            >
              {{ pct > 0 ? '+' : '' }}{{ pct }} %
            </button>
          }
        </div>
        <input
          class="deslizador"
          type="range"
          [min]="-rango"
          [max]="rango"
          step="0.5"
          [attr.aria-label]="'alertas.deslizador' | transloco"
          [value]="posicionDeslizador()"
          (input)="deslizar($any($event.target).value)"
        />
        <div class="escala texto-suave">
          <span>−{{ rango }} %</span><span>{{ 'alertas.actual' | transloco }}</span
          ><span>+{{ rango }} %</span>
        </div>
      } @else {
        <p class="ayuda">{{ 'alertas.sinPrecio' | transloco: { ticker: simbolo() } }}</p>
        <div class="direcciones" role="group" [attr.aria-label]="'alertas.cuando' | transloco">
          @for (d of direcciones; track d) {
            <button
              class="direccion"
              type="button"
              [class.activo]="direccion() === d"
              [attr.aria-pressed]="direccion() === d"
              (click)="direccionManual.set(d)"
            >
              {{ 'alertas.direccion.' + d | transloco }}
            </button>
          }
        </div>
      }

      @if (valida()) {
        <p class="resumen" [class.resumen--baja]="direccion() === 'BAJO'">
          @if (diferenciaPct() !== null) {
            {{
              (direccion() === 'SOBRE' ? 'alertas.resumenSube' : 'alertas.resumenBaja')
                | transloco
                  : {
                      ticker: simbolo(),
                      precio: (umbral() | dinero),
                      pct:
                        (diferenciaPct()! > 0 ? '+' : '') +
                        (diferenciaPct()! | numero: '1.1-1') +
                        ' %',
                    }
            }}
          } @else {
            {{
              'alertas.resumenSinPrecio'
                | transloco
                  : {
                      ticker: simbolo(),
                      verbo: ('alertas.verbo.' + direccion() | transloco),
                      precio: (umbral() | dinero),
                    }
            }}
          }
        </p>
        @if (yaSeCumple()) {
          <p class="ayuda ayuda--aviso">{{ 'alertas.yaSeCumple' | transloco }}</p>
        }
      }

      <label class="casilla-recurrente">
        <input
          type="checkbox"
          name="recurrente"
          [ngModel]="recurrente()"
          (ngModelChange)="recurrente.set($event)"
        />
        <span>
          {{ 'alertas.recurrente' | transloco }}
          <small class="texto-suave">{{
            'alertas.recurrenteAyuda' | transloco: { minutos: enfriamientoMinutos() }
          }}</small>
        </span>
      </label>

      <button
        class="boton boton--primario boton--ancho"
        type="button"
        [disabled]="!valida() || enviando()"
        (click)="crear()"
      >
        {{ (enviando() ? 'alertas.creando' : 'alertas.crear') | transloco }}
      </button>
    }

    @if (mensaje(); as m) {
      <div
        class="aviso"
        [class.aviso--exito]="m.tipo === 'exito'"
        [class.aviso--error]="m.tipo === 'error'"
        role="status"
      >
        {{ m.clave | transloco }}
        @if (m.detalle) {
          <span class="detalle">{{ m.detalle }}</span>
        }
        @if (m.tipo === 'exito' && fijo()) {
          <a class="detalle" routerLink="/app/alertas">{{ 'alertas.verMisAlertas' | transloco }}</a>
        }
      </div>
    }

    <p class="nota texto-suave">
      {{ 'alertas.canal' | transloco }}
      <a routerLink="/app/perfil/preferencias">{{ 'alertas.irPreferencias' | transloco }}</a>
    </p>
  `,
  styles: `
    :host {
      display: block;
    }
    .campo {
      display: grid;
      gap: 6px;
      margin-top: 14px;
    }
    .campo input,
    .campo select {
      width: 100%;
      min-height: 42px;
      padding: 8px 12px;
      border: 1px solid var(--border-default);
      border-radius: 10px;
      background: rgb(8 21 18 / 55%);
      color: var(--texto);
      font: inherit;
    }
    .campo input:focus-visible,
    .campo select:focus-visible {
      outline: none;
      border-color: var(--border-active);
      box-shadow: 0 0 0 3px var(--glow-green);
    }
    .etiqueta {
      color: var(--texto-suave);
      font-size: 0.8rem;
      font-weight: 600;
    }
    .precio-hoy {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 12px;
      margin-top: 14px;
      padding: 12px 14px;
      border: 1px solid var(--border-default);
      border-radius: 12px;
      background: rgb(8 21 18 / 32%);
    }
    .precio {
      font-size: 1.4rem;
      font-weight: 800;
    }
    .atajos {
      display: grid;
      grid-template-columns: repeat(6, minmax(0, 1fr));
      gap: 6px;
      margin-top: 10px;
    }
    .atajo {
      min-height: 34px;
      padding: 4px;
      border: 1px solid var(--border-default);
      border-radius: 8px;
      background: rgb(0 212 154 / 8%);
      color: var(--positivo);
      font: inherit;
      font-size: 0.8rem;
      font-weight: 700;
      cursor: pointer;
    }
    .atajo--baja {
      background: var(--negativo-fondo);
      color: var(--negativo);
    }
    .atajo.activo {
      border-color: currentcolor;
    }
    .deslizador {
      width: 100%;
      margin-top: 12px;
      accent-color: var(--primario);
    }
    .escala {
      display: flex;
      justify-content: space-between;
      font-size: 0.72rem;
    }
    .direcciones {
      display: flex;
      gap: 8px;
      margin-top: 8px;
    }
    .direccion {
      flex: 1;
      min-height: 40px;
      border: 1px solid var(--border-default);
      border-radius: 10px;
      background: rgb(8 21 18 / 45%);
      color: var(--texto-suave);
      font: inherit;
      font-weight: 600;
      cursor: pointer;
    }
    .direccion.activo {
      border-color: var(--border-active);
      background: rgb(0 212 154 / 12%);
      color: var(--color-mint);
    }
    .resumen {
      margin: 14px 0 0;
      padding: 10px 12px;
      border-left: 3px solid var(--positivo);
      border-radius: 4px;
      background: var(--positivo-fondo);
      font-weight: 600;
    }
    .resumen--baja {
      border-color: var(--negativo);
      background: var(--negativo-fondo);
    }
    .ayuda {
      margin: 8px 0 0;
      color: var(--texto-suave);
      font-size: 0.8rem;
    }
    .ayuda--aviso {
      color: var(--aviso);
    }
    .casilla-recurrente {
      display: flex;
      gap: 10px;
      align-items: flex-start;
      margin-top: 14px;
      cursor: pointer;
    }
    .casilla-recurrente small {
      display: block;
      margin-top: 2px;
    }
    .boton--ancho {
      width: 100%;
      margin-top: 16px;
    }
    .boton:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }
    .aviso {
      margin-top: 12px;
    }
    .detalle {
      display: block;
      margin-top: 4px;
      font-size: 0.8rem;
    }
    .nota {
      margin: 14px 0 0;
      font-size: 0.8rem;
    }
    @media (max-width: 420px) {
      .atajos {
        grid-template-columns: repeat(3, minmax(0, 1fr));
      }
    }
  `,
})
export class FormularioAlerta implements OnInit {
  /** Acción inicial (o la única, con `fijo`). */
  readonly ticker = input<string | undefined>(undefined);
  /** Sin selector: el detalle de la acción ya dice cuál es. */
  readonly fijo = input(false);
  readonly enfriamientoMinutos = input(15);
  readonly creada = output<ReglaAlerta>();
  readonly premiumRequerido = output<void>();

  private readonly api = inject(AlertasApi);
  private readonly catalogo = inject(CatalogoAcciones);
  private readonly cotizaciones = inject(Cotizaciones);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly atajos = ATAJOS_ALERTA;
  protected readonly rango = RANGO_DESLIZADOR;
  protected readonly direcciones: DireccionAlerta[] = ['SOBRE', 'BAJO'];

  private readonly catalogoAcciones = signal<Opcion[]>(RESPALDO);
  protected readonly simbolo = linkedSignal(() => (this.ticker() ?? '').trim().toUpperCase());
  protected readonly umbral = signal<number | null>(null);
  protected readonly direccionManual = signal<DireccionAlerta>('SOBRE');
  protected readonly recurrente = signal(false);
  protected readonly enviando = signal(false);
  protected readonly mensaje = signal<Mensaje>(null);

  /** El catálogo, con la acción elegida aunque no esté en él. */
  protected readonly opciones = computed(() => {
    const lista = this.catalogoAcciones();
    const t = this.simbolo();
    const base =
      t && !lista.some((o) => o.ticker === t) ? [{ ticker: t, empresa: t }, ...lista] : lista;
    // Con el precio en vivo si ya se conoce (ms03).
    return base.map((o) => ({ ...o, precio: this.cotizaciones.de(o.ticker)()?.precio ?? null }));
  });
  protected readonly precio = computed(() => {
    const t = this.simbolo();
    return TICKER_VALIDO.test(t) ? (this.cotizaciones.de(t)()?.precio ?? null) : null;
  });
  /** Con precio, la dirección sale sola: por encima = "suba a", por debajo = "baje a". */
  protected readonly direccion = computed<DireccionAlerta>(() => {
    const p = this.precio();
    const u = this.umbral();
    return p !== null && u !== null && u > 0 ? (u >= p ? 'SOBRE' : 'BAJO') : this.direccionManual();
  });
  protected readonly diferenciaPct = computed(() => {
    const p = this.precio();
    const u = this.umbral();
    return p !== null && p > 0 && u !== null && u > 0 ? (u / p - 1) * 100 : null;
  });
  protected readonly atajoActivo = computed(() => {
    const p = this.precio();
    const u = this.umbral();
    return p === null || u === null
      ? null
      : (this.atajos.find((pct) => redondear(p * (1 + pct / 100)) === u) ?? null);
  });
  protected readonly posicionDeslizador = computed(() =>
    Math.max(-this.rango, Math.min(this.rango, this.diferenciaPct() ?? 0)),
  );
  protected readonly valida = computed(() => {
    const u = this.umbral();
    return TICKER_VALIDO.test(this.simbolo()) && u !== null && Number.isFinite(u) && u > 0;
  });
  protected readonly yaSeCumple = computed(() => {
    const p = this.precio();
    const u = this.umbral();
    return p !== null && u !== null && u === p;
  });

  constructor() {
    // Pide el precio de la acción elegida (ms03, cada 15 s mientras la pantalla viva).
    effect(() => {
      const t = this.simbolo();
      if (TICKER_VALIDO.test(t)) {
        untracked(() => this.cotizaciones.seguir([t], this.destroyRef));
      }
    });
  }

  ngOnInit(): void {
    if (this.fijo()) {
      return;
    }
    this.catalogo.todas().subscribe({
      next: (acciones) => {
        if (acciones.length > 0) {
          this.catalogoAcciones.set(
            [...acciones]
              .map((a) => ({ ticker: a.ticker, empresa: a.empresa }))
              .sort((a, b) => a.ticker.localeCompare(b.ticker)),
          );
        }
      },
      error: () => undefined,
    });
  }

  protected elegir(ticker: string): void {
    this.simbolo.set((ticker ?? '').toUpperCase());
    this.umbral.set(null);
    this.mensaje.set(null);
  }

  protected aplicarAtajo(pct: number): void {
    const p = this.precio();
    if (p !== null) {
      this.umbral.set(redondear(p * (1 + pct / 100)));
    }
  }

  protected deslizar(valor: string): void {
    const p = this.precio();
    const pct = Number(valor);
    if (p !== null && Number.isFinite(pct)) {
      this.umbral.set(redondear(p * (1 + pct / 100)));
    }
  }

  protected crear(): void {
    const umbral = this.umbral();
    if (!this.valida() || umbral === null) {
      return;
    }
    this.enviando.set(true);
    this.mensaje.set(null);
    this.api
      .crear({
        ticker: this.simbolo(),
        direccion: this.direccion(),
        umbral: String(umbral),
        recurrente: this.recurrente(),
      })
      .subscribe({
        next: (regla) => {
          this.enviando.set(false);
          this.umbral.set(null);
          this.mensaje.set({ tipo: 'exito', clave: 'alertas.creada' });
          this.creada.emit(regla);
        },
        error: (e: unknown) => {
          this.enviando.set(false);
          const { codigo, mensaje } = errorAlertas(e);
          if (codigo === 'premium_requerido') {
            this.premiumRequerido.emit();
            return;
          }
          const conocidos = ['limite_reglas', 'ticker_no_encontrado', 'datos_invalidos'];
          this.mensaje.set({
            tipo: 'error',
            clave:
              codigo && conocidos.includes(codigo)
                ? `alertas.errores.${codigo}`
                : 'alertas.errores.otro',
            detalle: codigo === 'datos_invalidos' ? mensaje : null,
          });
        },
      });
  }
}
