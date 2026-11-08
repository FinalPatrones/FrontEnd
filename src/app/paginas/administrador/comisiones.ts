import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { catchError, of } from 'rxjs';
import { Revelar } from '../../compartido/efectos';
import { CatalogoMercados } from '../../core/catalogo-mercados';
import {
  CambioComision,
  ComisionesApi,
  ParametrosComision,
  detalleError,
} from '../../core/trading';

/** Mercado comodín de ms06: su porcentaje aplica a todo mercado sin uno propio. */
const POR_DEFECTO = '*';
/** Monto de ejemplo para mostrar en dinero lo que significa cada porcentaje. */
const EJEMPLO_USD = 1000;
const MAX_COMISION = 10;

/** Una fila de la lista de mercados: su porcentaje propio o el que hereda de '*'. */
interface FilaMercado {
  codigo: string;
  nombre: string;
  porcentaje: number | null;
  vigenteDesde: string | null;
}

/**
 * UI-ADM-04 · Parámetros de comisión (S4-03 · HU-36). Dos tarjetas independientes:
 * 1) comisión por operación: se elige el mercado de la lista (con su valor actual) y
 *    se cambia el porcentaje, con un ejemplo en dólares; "Todos los mercados" es el
 *    comodín '*' de ms06;
 * 2) reparto con el comisionista: un deslizador que siempre suma 100 %.
 * Cada tarjeta guarda solo lo suyo (ms06 deja igual lo que llega en null). Los
 * cambios rigen desde ahora; lo ya cobrado conserva su porcentaje.
 */
@Component({
  selector: 'aud-comisiones-admin',
  imports: [DatePipe, DecimalPipe, FormsModule, Revelar, TranslocoPipe],
  template: `
    <div class="encabezado" audRevelar>
      <h1>{{ 'comisionesAdmin.titulo' | transloco }}</h1>
      <p class="texto-suave">{{ 'comisionesAdmin.subtitulo' | transloco }}</p>
    </div>

    @if (error()) {
      <div class="aviso aviso--error" role="alert">{{ error() | transloco }}</div>
    }
    @if (mensaje()) {
      <div class="aviso aviso--exito" role="status">{{ mensaje() | transloco }}</div>
    }

    @if (parametros(); as p) {
      <div class="rejilla">
        <!-- 1. Comisión por operación -->
        <section class="tarjeta panel" audRevelar>
          <h2>{{ 'comisionesAdmin.comisionTitulo' | transloco }}</h2>
          <p class="texto-suave">{{ 'comisionesAdmin.comisionAyuda' | transloco }}</p>

          <div
            class="mercados"
            role="radiogroup"
            [attr.aria-label]="'comisionesAdmin.mercado' | transloco"
          >
            @for (f of filas(); track f.codigo) {
              <button
                type="button"
                role="radio"
                class="mercado"
                [class.mercado--activo]="f.codigo === mercado()"
                [attr.aria-checked]="f.codigo === mercado()"
                (click)="elegirMercado(f.codigo)"
              >
                <span class="mercado__nombre">
                  {{ f.codigo === '*' ? ('comisionesAdmin.todos' | transloco) : f.codigo }}
                  <small class="texto-suave">{{
                    f.codigo === '*' ? ('comisionesAdmin.todosAyuda' | transloco) : f.nombre
                  }}</small>
                </span>
                <span class="mercado__valor">
                  @if (f.porcentaje !== null) {
                    <strong>{{ f.porcentaje | number: '1.2-2' }} %</strong>
                    <small class="texto-suave">{{
                      'comisionesAdmin.desde'
                        | transloco: { fecha: (f.vigenteDesde | date: 'mediumDate') }
                    }}</small>
                  } @else {
                    <strong class="texto-suave">{{ porDefecto() | number: '1.2-2' }} %</strong>
                    <small class="texto-suave">{{ 'comisionesAdmin.heredado' | transloco }}</small>
                  }
                </span>
              </button>
            }
          </div>

          <label class="campo">
            <span class="etiqueta">{{
              'comisionesAdmin.nuevoPorcentaje' | transloco: { mercado: nombreMercado() }
            }}</span>
            <span class="con-sufijo">
              <input
                id="porcentaje"
                type="number"
                min="0"
                [max]="maxComision"
                step="0.01"
                inputmode="decimal"
                [class.invalido]="porcentajeFueraDeRango()"
                [ngModel]="porcentaje()"
                (ngModelChange)="porcentaje.set($event)"
              />
              <span class="sufijo">%</span>
            </span>
            <small class="texto-suave">{{ 'comisionesAdmin.rangoComision' | transloco }}</small>
          </label>

          @if (porcentajeValido()) {
            <p class="ejemplo">
              {{
                'comisionesAdmin.ejemploComision'
                  | transloco
                    : {
                        monto: ejemploUsd | number: '1.0-0',
                        comision: comisionEjemplo() | number: '1.2-2',
                      }
              }}
            </p>
          }

          <button
            class="boton boton--primario"
            type="button"
            [disabled]="guardando() || !porcentajeValido() || !porcentajeCambio()"
            (click)="guardarComision()"
          >
            {{ 'comisionesAdmin.guardarComision' | transloco: { mercado: nombreMercado() } }}
          </button>
        </section>

        <!-- 2. Reparto con el comisionista -->
        <section class="tarjeta panel" audRevelar>
          <h2>{{ 'comisionesAdmin.repartoTitulo' | transloco }}</h2>
          <p class="texto-suave">{{ 'comisionesAdmin.repartoAyuda' | transloco }}</p>

          <div class="reparto">
            <div class="reparto__cifras">
              <span>
                <small class="etiqueta">Acciones UD</small>
                <strong class="reparto__ud">{{ pctUd() }} %</strong>
              </span>
              <span class="derecha">
                <small class="etiqueta">{{ 'comisionesAdmin.comisionista' | transloco }}</small>
                <strong class="reparto__com">{{ 100 - pctUd() }} %</strong>
              </span>
            </div>
            <div class="reparto__barra" aria-hidden="true">
              <span class="reparto__parte reparto__parte--ud" [style.width.%]="pctUd()"></span>
              <span
                class="reparto__parte reparto__parte--com"
                [style.width.%]="100 - pctUd()"
              ></span>
            </div>
            <input
              id="ud"
              class="reparto__deslizador"
              type="range"
              min="0"
              max="100"
              step="5"
              [attr.aria-label]="'comisionesAdmin.udCampo' | transloco"
              [attr.aria-valuetext]="pctUd() + ' %'"
              [ngModel]="pctUd()"
              (ngModelChange)="pctUd.set(+$event)"
            />
          </div>

          <p class="ejemplo">
            {{
              'comisionesAdmin.ejemploReparto'
                | transloco
                  : {
                      comision: comisionBaseReparto() | number: '1.2-2',
                      ud: (comisionBaseReparto() * pctUd()) / 100 | number: '1.2-2',
                      comisionista:
                        (comisionBaseReparto() * (100 - pctUd())) / 100 | number: '1.2-2',
                    }
            }}
          </p>

          <button
            class="boton boton--primario"
            type="button"
            [disabled]="guardando() || pctUd() === p.pctAccionesUd"
            (click)="guardarReparto()"
          >
            {{ 'comisionesAdmin.guardarReparto' | transloco }}
          </button>
        </section>
      </div>
    } @else if (!error()) {
      <p class="texto-suave" aria-live="polite">{{ 'comisionesAdmin.cargando' | transloco }}</p>
    }
  `,
  styles: `
    .encabezado {
      margin-bottom: 16px;
    }
    .aviso {
      margin-bottom: 16px;
    }
    .rejilla {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
      gap: 16px;
      align-items: start;
    }
    .panel {
      display: grid;
      gap: 14px;
      padding: 20px;
    }
    .panel h2 {
      margin: 0;
      font-size: 1.1rem;
    }
    .panel > p {
      margin: -8px 0 0;
    }
    .mercados {
      display: grid;
      gap: 8px;
    }
    .mercado {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      width: 100%;
      padding: 10px 14px;
      border-radius: 12px;
      border: 1px solid var(--border-default);
      background: rgb(8 21 18 / 45%);
      color: var(--texto);
      font: inherit;
      text-align: left;
      cursor: pointer;
      transition:
        border-color 160ms ease,
        box-shadow 160ms ease,
        background 160ms ease;
    }
    .mercado:hover {
      border-color: rgb(16 185 129 / 55%);
    }
    .mercado--activo {
      border-color: var(--border-active);
      background: rgb(16 185 129 / 10%);
      box-shadow: 0 0 0 3px var(--glow-green);
    }
    .mercado:focus-visible {
      outline: none;
      box-shadow: 0 0 0 3px var(--glow-green);
    }
    .mercado__nombre,
    .mercado__valor {
      display: grid;
      gap: 2px;
    }
    .mercado__nombre {
      font-weight: 600;
    }
    .mercado__nombre small {
      font-weight: 400;
    }
    .mercado__valor {
      text-align: right;
      font-variant-numeric: tabular-nums;
    }
    .campo {
      display: grid;
      gap: 6px;
    }
    .con-sufijo {
      position: relative;
      display: block;
    }
    .con-sufijo input {
      width: 100%;
      min-height: 40px;
      padding: 8px 36px 8px 12px;
      border-radius: 10px;
      border: 1px solid var(--border-default);
      background: rgb(8 21 18 / 55%);
      color: var(--texto);
      font: inherit;
      font-variant-numeric: tabular-nums;
    }
    .con-sufijo input:focus-visible {
      outline: none;
      border-color: var(--border-active);
      box-shadow: 0 0 0 3px var(--glow-green);
    }
    .con-sufijo input.invalido {
      border-color: var(--negativo);
    }
    .sufijo {
      position: absolute;
      right: 12px;
      top: 50%;
      transform: translateY(-50%);
      color: var(--texto-suave);
      pointer-events: none;
    }
    .ejemplo {
      margin: 0;
      padding: 10px 12px;
      border-radius: 10px;
      background: var(--info-fondo);
      font-size: 0.875rem;
    }
    .reparto {
      display: grid;
      gap: 10px;
    }
    .reparto__cifras {
      display: flex;
      justify-content: space-between;
    }
    .reparto__cifras span {
      display: grid;
      gap: 2px;
    }
    .reparto__cifras strong {
      font-size: 1.5rem;
      font-variant-numeric: tabular-nums;
    }
    .derecha {
      text-align: right;
    }
    .reparto__ud {
      color: var(--color-mint);
    }
    .reparto__com {
      color: var(--color-sky);
    }
    .reparto__barra {
      display: flex;
      height: 10px;
      border-radius: 999px;
      overflow: hidden;
      background: var(--border-default);
    }
    .reparto__parte {
      transition: width 160ms ease;
    }
    .reparto__parte--ud {
      background: linear-gradient(90deg, var(--primario), var(--color-mint));
    }
    .reparto__parte--com {
      background: linear-gradient(90deg, var(--color-ice), var(--color-sky));
    }
    .reparto__deslizador {
      width: 100%;
      accent-color: var(--primario);
      cursor: pointer;
    }
    .boton {
      justify-self: start;
    }
  `,
})
export class ComisionesAdmin {
  private readonly api = inject(ComisionesApi);
  private readonly catalogo = inject(CatalogoMercados);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly ejemploUsd = EJEMPLO_USD;
  protected readonly maxComision = MAX_COMISION;

  protected readonly parametros = signal<ParametrosComision | null>(null);
  private readonly mercadosCatalogo = signal<{ codigo: string; nombre: string }[]>([]);
  protected readonly mercado = signal(POR_DEFECTO);
  protected readonly porcentaje = signal<number | null>(null);
  protected readonly pctUd = signal(0);
  protected readonly guardando = signal(false);
  protected readonly mensaje = signal('');
  protected readonly error = signal('');

  /** '*' primero y luego cada mercado del catálogo de ms02 (o con porcentaje en ms06). */
  protected readonly filas = computed<FilaMercado[]>(() => {
    const p = this.parametros();
    const propios = new Map((p?.comisiones ?? []).map((c) => [c.mercadoCodigo, c]));
    const nombres = new Map(this.mercadosCatalogo().map((m) => [m.codigo, m.nombre]));
    const codigos = [
      POR_DEFECTO,
      ...new Set([...nombres.keys(), ...propios.keys()].filter((c) => c !== POR_DEFECTO)),
    ];
    return codigos.map((codigo) => {
      const c = propios.get(codigo);
      return {
        codigo,
        nombre: nombres.get(codigo) ?? '',
        porcentaje: c?.porcentaje ?? null,
        vigenteDesde: c?.vigenteDesde ?? null,
      };
    });
  });

  protected readonly porDefecto = computed(
    () => this.filas().find((f) => f.codigo === POR_DEFECTO)?.porcentaje ?? 0,
  );

  /** Porcentaje vigente del mercado elegido (propio o heredado de '*'). */
  private readonly porcentajeActual = computed(
    () => this.filas().find((f) => f.codigo === this.mercado())?.porcentaje ?? this.porDefecto(),
  );

  protected readonly nombreMercado = computed(() =>
    this.mercado() === POR_DEFECTO ? '*' : this.mercado(),
  );

  protected readonly porcentajeFueraDeRango = computed(() => {
    const v = this.porcentaje();
    return v !== null && (v < 0 || v > MAX_COMISION);
  });

  protected readonly porcentajeValido = computed(() => {
    const v = this.porcentaje();
    return typeof v === 'number' && !Number.isNaN(v) && !this.porcentajeFueraDeRango();
  });

  protected readonly porcentajeCambio = computed(() => {
    const fila = this.filas().find((f) => f.codigo === this.mercado());
    // Un mercado que hereda el por defecto se puede fijar aunque sea al mismo valor.
    return fila?.porcentaje === null || this.porcentaje() !== this.porcentajeActual();
  });

  protected readonly comisionEjemplo = computed(
    () => ((this.porcentaje() ?? 0) * EJEMPLO_USD) / 100,
  );

  /** Comisión del ejemplo del reparto: la del por defecto sobre el mismo monto. */
  protected readonly comisionBaseReparto = computed(() => (this.porDefecto() * EJEMPLO_USD) / 100);

  constructor() {
    this.api
      .parametros()
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: (p) => this.aplicar(p),
        error: (e: unknown) => this.error.set(detalleError(e) ?? 'comisionesAdmin.errorCarga'),
      });
    // El catálogo solo aporta nombres y mercados sin porcentaje propio; si falla, la
    // pantalla sigue con los mercados que ya conoce ms06.
    this.catalogo
      .mercados()
      .pipe(
        catchError(() => of([])),
        takeUntilDestroyed(),
      )
      .subscribe((lista) =>
        this.mercadosCatalogo.set(lista.map((m) => ({ codigo: m.codigo, nombre: m.nombre }))),
      );
  }

  protected elegirMercado(codigo: string): void {
    this.mercado.set(codigo);
    this.porcentaje.set(this.porcentajeActual());
    this.mensaje.set('');
  }

  /** PUT con solo el porcentaje del mercado elegido. */
  protected guardarComision(): void {
    this.guardar({
      mercadoCodigo: this.mercado(),
      porcentaje: this.porcentaje(),
      pctAccionesUd: null,
    });
  }

  /** PUT con solo el reparto; ms06 calcula la parte del comisionista (100 − UD). */
  protected guardarReparto(): void {
    this.guardar({ mercadoCodigo: null, porcentaje: null, pctAccionesUd: this.pctUd() });
  }

  private guardar(cambio: CambioComision): void {
    this.guardando.set(true);
    this.mensaje.set('');
    this.error.set('');
    this.api
      .cambiar(cambio)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (p) => {
          this.guardando.set(false);
          this.aplicar(p);
          this.mensaje.set('comisionesAdmin.guardado');
        },
        error: (e: unknown) => {
          this.guardando.set(false);
          this.error.set(detalleError(e) ?? 'comisionesAdmin.errorGuardar');
        },
      });
  }

  private aplicar(p: ParametrosComision): void {
    this.parametros.set(p);
    this.pctUd.set(Number(p.pctAccionesUd));
    this.porcentaje.set(this.porcentajeActual());
  }
}
