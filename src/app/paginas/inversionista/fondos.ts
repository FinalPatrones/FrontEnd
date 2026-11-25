import { DatePipe } from '@angular/common';
import { Component, DestroyRef, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { HttpErrorResponse } from '@angular/common/http';
import { Dinero, formatoDinero } from '../../compartido/dinero';
import { FocoLuz, Revelar } from '../../compartido/efectos';
import { Idioma } from '../../core/idioma';
import { Navegador } from '../../core/suscripciones';
import { TiempoReal } from '../../core/tiempo-real';
import {
  CANAL_EXENTO,
  CODIGO_EXENTO,
  DesafioOtp,
  DetalleMovimiento,
  FondosApi,
  Movimiento,
  OperacionFondos,
  RetiroDisponible,
  Saldo,
  claveIdempotencia,
  codigoError,
  detalleError,
} from '../../core/trading';

/** Códigos de ms06 con un mensaje propio en fondos.err. */
const ERRORES_FONDOS: Record<string, string> = {
  LIMITE_OPERACIONES: 'fondos.err.limiteOperaciones',
  LIMITE_DIARIO: 'fondos.err.limiteDiario',
  PAGOS_NO_DISPONIBLES: 'fondos.err.pagosNoDisponibles',
  FONDOS_INSUFICIENTES: 'fondos.err.fondosInsuficientes',
  FONDOS_EN_LIQUIDACION: 'fondos.err.fondosEnLiquidacion',
  CUSTODIO_NO_DISPONIBLE: 'fondos.err.custodioNoDisponible',
};

/** Errores cuyo detalle de ms06 trae los montos (cuánto le queda hoy o cuánto puede retirar). */
const CON_DETALLE = ['LIMITE_DIARIO', 'FONDOS_EN_LIQUIDACION'];

/** Clave de traducción (o el detalle de ms06) de un error de depósito o retiro. */
export function mensajeErrorFondos(e: unknown): string {
  const codigo = codigoError(e);
  if (codigo && CON_DETALLE.includes(codigo)) {
    return detalleError(e) ?? ERRORES_FONDOS[codigo];
  }
  if (codigo && ERRORES_FONDOS[codigo]) {
    return ERRORES_FONDOS[codigo];
  }
  if (e instanceof HttpErrorResponse) {
    if (e.status === 403) return 'fondos.err.cuentaNoActiva';
    if (e.status === 400) return 'fondos.err.montoInvalido';
    if (e.status === 502 || e.status === 503) return 'fondos.err.pagosNoDisponibles';
  }
  return detalleError(e) ?? 'fondos.errorGenerico';
}

/**
 * UI-INV-13 y UI-INV-14 · Fondos (CU-22 · HU-33 · HU-35): saldo disponible, reservado y
 * total; depósito con tarjeta en Stripe Checkout (sin código: Stripe verifica al titular);
 * retiro con el código de un solo uso de ms01, por transferencia bancaria y solo de lo que el
 * bróker ya confirmó; y el libro de movimientos con su desglose y el estado de la transferencia.
 */
@Component({
  selector: 'aud-fondos',
  imports: [DatePipe, Dinero, FocoLuz, FormsModule, Revelar, RouterLink, TranslocoPipe],
  template: `
    <div class="encabezado" audRevelar>
      <div>
        <h1>{{ 'fondos.titulo' | transloco }}</h1>
        <p class="texto-suave">{{ 'fondos.subtitulo' | transloco }}</p>
      </div>
      <a class="boton" routerLink="/app/portafolio">{{ 'fondos.verPortafolio' | transloco }}</a>
    </div>

    <div class="metricas" audRevelar>
      <article class="tarjeta metrica" audFocoLuz>
        <span class="etiqueta">{{ 'fondos.disponible' | transloco }}</span>
        <strong>{{ saldo()?.disponible | dinero }}</strong>
      </article>
      <article class="tarjeta metrica" audFocoLuz>
        <span class="etiqueta">{{ 'fondos.reservado' | transloco }}</span>
        <strong>{{ saldo()?.reservado | dinero }}</strong>
      </article>
      <article class="tarjeta metrica" audFocoLuz>
        <span class="etiqueta">{{ 'fondos.total' | transloco }}</span>
        <strong>{{ saldo()?.total | dinero }}</strong>
      </article>
    </div>

    <section class="tarjeta formulario" audRevelar>
      <div class="selector" role="tablist">
        <button
          type="button"
          role="tab"
          class="sentido"
          [class.activo]="operacionActual() === 'DEPOSITO'"
          [attr.aria-selected]="operacionActual() === 'DEPOSITO'"
          (click)="cambiar('DEPOSITO')"
        >
          {{ 'fondos.depositar' | transloco }}
        </button>
        <button
          type="button"
          role="tab"
          class="sentido"
          [class.activo]="operacionActual() === 'RETIRO'"
          [attr.aria-selected]="operacionActual() === 'RETIRO'"
          (click)="cambiar('RETIRO')"
        >
          {{ 'fondos.retirar' | transloco }}
        </button>
      </div>

      <div class="campo">
        <label for="monto">{{ 'fondos.monto' | transloco }}</label>
        <input
          id="monto"
          name="monto"
          type="number"
          min="0.01"
          step="0.01"
          [disabled]="!!desafio()"
          [ngModel]="monto()"
          (ngModelChange)="monto.set(+$event)"
        />
      </div>

      @if (operacionActual() === 'DEPOSITO') {
        <button
          class="boton boton--primario"
          type="button"
          data-prueba="pagar-stripe"
          [disabled]="ocupado() || !montoValido()"
          (click)="pagarDeposito()"
        >
          {{ (ocupado() ? 'fondos.abriendoStripe' : 'fondos.pagarStripe') | transloco }}
        </button>
      } @else if (!desafio()) {
        @if (retiroDisponible(); as r) {
          <div class="retirable" data-prueba="retirable">
            <strong>{{ 'fondos.retirable' | transloco: { monto: usd(r.retirable) } }}</strong>
            @if (r.enLiquidacion > 0) {
              <p data-prueba="en-liquidacion">
                {{ 'fondos.enLiquidacion' | transloco: { monto: usd(r.enLiquidacion) } }}
                @if (r.liberaEn) {
                  {{ 'fondos.liberaEn' | transloco: { fecha: (r.liberaEn | date: 'medium') } }}
                }
              </p>
            }
          </div>
        }
        <button
          class="boton boton--primario"
          type="button"
          [disabled]="ocupado() || !montoValido()"
          (click)="pedirCodigo()"
        >
          {{ 'fondos.pedirCodigo' | transloco }}
        </button>
      } @else {
        @if (sinCodigo()) {
          <p class="texto-suave" role="status">{{ 'fondos.sinCodigo' | transloco }}</p>
        } @else {
          <p class="texto-suave" role="status">
            {{ 'fondos.codigoEnviado' | transloco: { destino: desafio()!.destino } }}
          </p>
          <div class="campo">
            <label for="codigo">{{ 'fondos.codigo' | transloco }}</label>
            <input
              id="codigo"
              name="codigo"
              inputmode="numeric"
              maxlength="6"
              autocomplete="one-time-code"
              [ngModel]="codigo()"
              (ngModelChange)="codigo.set($event)"
            />
          </div>
        }
        <div class="acciones">
          <button class="boton" type="button" (click)="reiniciar()">
            {{ 'fondos.cancelar' | transloco }}
          </button>
          <button
            class="boton boton--primario"
            type="button"
            [disabled]="ocupado() || (!sinCodigo() && codigo().length !== 6)"
            (click)="confirmar()"
          >
            {{ 'fondos.confirmarRetiro' | transloco }}
          </button>
        </div>
      }
      @if (mensaje()) {
        <div class="aviso aviso--exito" role="status">
          {{ mensaje() | transloco: mensajeDatos() }}
        </div>
      }
      @if (error()) {
        <div class="aviso aviso--error" role="alert">{{ error() | transloco }}</div>
      }
      @if (operacionActual() === 'DEPOSITO') {
        <p class="nota texto-suave" data-prueba="nota-deposito">
          {{ 'fondos.notaStripe' | transloco }}
        </p>
      } @else {
        <p class="nota texto-suave" data-prueba="nota-retiro">{{ 'fondos.nota' | transloco }}</p>
        <p class="nota texto-suave">{{ 'fondos.limites' | transloco }}</p>
      }
    </section>

    <section class="tarjeta movimientos" audRevelar>
      <header class="movimientos-cabecera">
        <div>
          <h2>{{ 'fondos.movimientos' | transloco }}</h2>
          <p class="texto-suave">{{ 'fondos.movimientosAyuda' | transloco }}</p>
        </div>
        @if (movimientos().length > 0) {
          <span class="pastilla">{{
            (movimientos().length === 1 ? 'fondos.unMovimiento' : 'fondos.nMovimientos')
              | transloco: { n: movimientos().length }
          }}</span>
        }
      </header>
      <div class="tabla-contenedor">
        <table class="tabla tabla-movimientos">
          <thead>
            <tr>
              <th scope="col">{{ 'fondos.fecha' | transloco }}</th>
              <th scope="col">{{ 'fondos.tipo' | transloco }}</th>
              <th scope="col">{{ 'fondos.detalle' | transloco }}</th>
              <th scope="col" class="num">{{ 'fondos.montoCol' | transloco }}</th>
              <th scope="col">
                <span class="oculto">{{ 'fondos.verDesglose' | transloco }}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            @for (m of movimientos(); track m.id) {
              <tr
                class="fila-mov"
                [class.fila-mov--abierta]="detalle()?.movimiento?.id === m.id"
                tabindex="0"
                (click)="verDetalle(m)"
                (keydown.enter)="verDetalle(m)"
              >
                <td class="fecha">{{ m.ocurridoEn | date: 'medium' }}</td>
                <td>
                  <span
                    class="tipo-mov"
                    [class.tipo-mov--entrada]="m.monto > 0"
                    [class.tipo-mov--salida]="m.monto < 0"
                    >{{ 'fondos.tipos.' + m.tipo | transloco }}</span
                  >
                </td>
                <td>
                  @if (m.ticker) {
                    <strong>{{ m.ticker }}</strong>
                    <span class="texto-suave"> · {{ m.cantidad }} × {{ m.precio | dinero }}</span>
                  } @else {
                    <span class="texto-suave">—</span>
                  }
                </td>
                <td class="num monto" [class.positivo]="m.monto > 0" [class.negativo]="m.monto < 0">
                  {{ m.monto > 0 ? '+' : '' }}{{ m.monto | dinero }}
                </td>
                <td class="chevron" aria-hidden="true">
                  {{ detalle()?.movimiento?.id === m.id ? '▾' : '▸' }}
                </td>
              </tr>
              @if (detalle()?.movimiento?.id === m.id && detalle()!.comision; as c) {
                <tr class="desglose">
                  <td colspan="5">
                    <dl class="desglose-datos">
                      <div>
                        <dt>{{ 'fondos.valor' | transloco }}</dt>
                        <dd>{{ detalle()!.valor | dinero }}</dd>
                      </div>
                      <div>
                        <dt>{{ 'fondos.comision' | transloco: { pct: c.porcentaje } }}</dt>
                        <dd>{{ c.total | dinero }}</dd>
                      </div>
                      <div>
                        <dt>{{ 'fondos.parteUd' | transloco }}</dt>
                        <dd>{{ c.parteAccionesUd | dinero }}</dd>
                      </div>
                      <div>
                        <dt>{{ 'fondos.parteComisionista' | transloco }}</dt>
                        <dd>{{ c.parteComisionista | dinero }}</dd>
                      </div>
                      @if (detalle()!.pygRealizada; as p) {
                        <div>
                          <dt>{{ 'fondos.pygRealizada' | transloco }}</dt>
                          <dd [class.positivo]="p.resultado > 0" [class.negativo]="p.resultado < 0">
                            {{ p.resultado | dinero }}
                          </dd>
                        </div>
                      }
                    </dl>
                  </td>
                </tr>
              } @else if (detalle()?.movimiento?.id === m.id && detalle()!.transferencia; as t) {
                <tr class="desglose" data-prueba="estado-transferencia">
                  <td colspan="5">
                    <dl class="desglose-datos">
                      <div>
                        <dt>{{ 'fondos.transferencia.titulo' | transloco }}</dt>
                        <dd>{{ 'fondos.transferencia.' + m.tipo + '.' + t | transloco }}</dd>
                      </div>
                    </dl>
                  </td>
                </tr>
              }
            } @empty {
              <tr>
                <td colspan="5" class="texto-suave sin-movimientos">
                  {{ 'fondos.sinMovimientos' | transloco }}
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </section>
  `,
  styles: `
    .encabezado {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      flex-wrap: wrap;
      margin-bottom: 16px;
    }
    .metricas {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 12px;
      margin-bottom: 20px;
    }
    .metrica {
      display: grid;
      gap: 6px;
    }
    .metrica strong {
      font-size: 1.25rem;
    }
    .formulario {
      display: grid;
      gap: 12px;
      max-width: 480px;
      margin-bottom: 24px;
    }
    .selector {
      display: inline-flex;
      gap: 4px;
    }
    .sentido {
      min-width: 120px;
      padding: 8px 16px;
      border: 1px solid transparent;
      border-radius: 8px;
      background: transparent;
      color: var(--texto-suave);
      font: inherit;
      font-weight: 700;
      cursor: pointer;
      transition:
        background 160ms ease,
        color 160ms ease,
        border-color 160ms ease;
    }
    .sentido:hover {
      color: var(--texto);
      background: rgb(255 255 255 / 4%);
    }
    .sentido.activo {
      border-color: var(--border-active);
      background: rgb(0 212 154 / 12%);
      color: var(--color-mint);
      box-shadow: 0 0 18px var(--glow-green);
    }
    .campo {
      display: grid;
      gap: 6px;
    }
    .acciones {
      display: flex;
      gap: 8px;
    }
    .retirable {
      display: grid;
      gap: 4px;
      padding: 8px 12px;
      border-left: 3px solid var(--info);
      background: var(--info-fondo);
      border-radius: 4px;
      font-size: 0.9rem;
    }
    .retirable p {
      margin: 0;
      color: var(--texto-suave);
    }
    .tabla-contenedor {
      overflow-x: auto;
      min-width: 0;
    }
    .movimientos {
      display: grid;
      gap: 14px;
    }
    .movimientos-cabecera {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 12px;
    }
    .movimientos-cabecera h2,
    .movimientos-cabecera p {
      margin: 0;
    }
    .movimientos-cabecera p {
      margin-top: 4px;
      font-size: 0.85rem;
    }
    .tabla-movimientos .sin-movimientos {
      padding: 24px 16px;
      text-align: center;
    }
    .tabla-movimientos {
      display: table;
      width: 100%;
      min-width: 560px;
      border-collapse: collapse;
    }
    .tabla-movimientos thead {
      display: table-header-group;
    }
    .tabla-movimientos tbody {
      display: table-row-group;
    }
    .tabla-movimientos tr {
      display: table-row;
    }
    .tabla-movimientos th,
    .tabla-movimientos td {
      display: table-cell;
      vertical-align: middle;
    }
    /* No "fila": esa clase global (styles.scss) es una rejilla de formulario y rompe la tabla. */
    .fila-mov {
      cursor: pointer;
    }
    .fila-mov:focus-visible {
      outline: 2px solid var(--primario);
      outline-offset: -2px;
    }
    .fila-mov--abierta {
      background: rgb(0 212 154 / 8%);
    }
    .fecha {
      white-space: nowrap;
      color: var(--texto-suave);
      font-size: 0.9rem;
    }
    .tipo-mov {
      display: inline-block;
      padding: 2px 10px;
      border: 1px solid var(--border-default);
      border-radius: 999px;
      font-size: 0.8rem;
      font-weight: 600;
      white-space: nowrap;
    }
    .tipo-mov--entrada {
      border-color: var(--positivo);
      background: var(--positivo-fondo);
      color: var(--positivo);
    }
    .tipo-mov--salida {
      border-color: var(--negativo);
      background: var(--negativo-fondo);
      color: var(--negativo);
    }
    .monto {
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .chevron {
      width: 24px;
      color: var(--texto-suave);
      text-align: center;
    }
    .desglose td {
      background: rgb(8 21 18 / 40%);
    }
    .desglose-datos {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
      gap: 10px;
      margin: 0;
    }
    .desglose-datos dt {
      color: var(--texto-suave);
      font-size: 0.75rem;
    }
    .desglose-datos dd {
      margin: 2px 0 0;
      font-weight: 600;
    }
    .oculto {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
    .num {
      text-align: right;
    }
    .positivo {
      color: var(--positivo);
    }
    .negativo {
      color: var(--negativo);
    }
  `,
})
export class Fondos {
  /** Desde la ruta (fondos/depositar o fondos/retirar). */
  // Con withComponentInputBinding, un parámetro ausente en la URL llega como undefined
  // (no toma el valor por defecto): entrar directo al menú no debe romper la pantalla.
  readonly operacion = input<OperacionFondos | undefined>('DEPOSITO');

  private readonly api = inject(FondosApi);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly saldo = signal<Saldo | null>(null);
  protected readonly movimientos = signal<Movimiento[]>([]);
  protected readonly detalle = signal<DetalleMovimiento | null>(null);
  private readonly elegida = signal<OperacionFondos | null>(null);
  protected readonly operacionActual = computed(
    () => this.elegida() ?? this.operacion() ?? 'DEPOSITO',
  );
  protected readonly monto = signal(100);
  protected readonly codigo = signal('');
  protected readonly desafio = signal<DesafioOtp | null>(null);
  /** Usuario de prueba sin verificación en dos pasos: ms01 no envió código y acepta cualquiera. */
  protected readonly sinCodigo = computed(() => this.desafio()?.canal === CANAL_EXENTO);
  protected readonly ocupado = signal(false);
  protected readonly mensaje = signal('');
  protected readonly mensajeDatos = signal<Record<string, string>>({});
  protected readonly error = signal('');
  /** Cuánto se puede retirar ya (null = no se sabe: ms06 lo valida igual). */
  protected readonly retiroDisponible = signal<RetiroDisponible | null>(null);
  /**
   * Stripe cobra desde USD 0,50; el retiro, desde un centavo y sin pasar de lo que el bróker
   * ya confirmó.
   */
  protected readonly montoValido = computed(() => {
    if (this.operacionActual() === 'DEPOSITO') {
      return this.monto() >= 0.5;
    }
    const tope = this.retiroDisponible()?.retirable;
    return this.monto() >= 0.01 && (tope == null || this.monto() <= tope);
  });
  private readonly navegador = inject(Navegador);
  private readonly idioma = inject(Idioma);
  private clave = claveIdempotencia();

  constructor() {
    this.recargar();
    this.cargarRetirable();
    // SaldoActualizado en vivo (ms13): reservas, liquidaciones, depósitos y retiros.
    inject(TiempoReal)
      .cambios('saldo')
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.recargar());
  }

  private recargar(): void {
    this.api
      .saldo()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (s) => this.saldo.set(s),
        error: () => this.error.set('fondos.errorCarga'),
      });
    this.api
      .movimientos()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (m) => this.movimientos.set(m), error: () => this.movimientos.set([]) });
  }

  /** Lo que se puede retirar ya y lo que espera la confirmación del bróker (informativo). */
  private cargarRetirable(): void {
    this.api
      .retiroDisponible()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (r) => this.retiroDisponible.set(r),
        error: () => this.retiroDisponible.set(null),
      });
  }

  protected cambiar(operacion: OperacionFondos): void {
    this.elegida.set(operacion);
    this.mensaje.set('');
    this.reiniciar();
    if (operacion === 'RETIRO') {
      this.cargarRetirable();
    }
  }

  /**
   * Depósito: ms06 valida la cuenta y los límites del custodio y devuelve la URL de Stripe
   * Checkout. El saldo se acredita cuando Stripe confirma el pago (pantalla de regreso).
   */
  protected pagarDeposito(): void {
    this.ocupado.set(true);
    this.mensaje.set('');
    this.error.set('');
    const monto = Math.round(this.monto() * 100) / 100;
    this.api
      .checkoutDeposito(monto)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ url }) => this.navegador.irA(url),
        error: (e: unknown) => {
          this.ocupado.set(false);
          this.error.set(mensajeErrorFondos(e));
        },
      });
  }

  protected usd(valor: number | null | undefined): string {
    return valor == null ? '—' : `USD ${formatoDinero(this.idioma.locale()).format(valor)}`;
  }

  protected reiniciar(): void {
    this.desafio.set(null);
    this.codigo.set('');
    this.error.set('');
  }

  /** POST /api/fondos/otp: el código queda atado a la operación y al monto. */
  protected pedirCodigo(): void {
    this.ocupado.set(true);
    this.mensaje.set('');
    this.error.set('');
    const monto = Math.round(this.monto() * 100) / 100;
    this.api
      .pedirCodigo(this.operacionActual(), monto)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (d) => {
          this.ocupado.set(false);
          this.monto.set(monto);
          this.clave = claveIdempotencia();
          this.desafio.set(d);
        },
        error: (e: unknown) => {
          this.ocupado.set(false);
          this.error.set(mensajeErrorFondos(e));
        },
      });
  }

  /** Retiro con el código: sale completo por transferencia bancaria. */
  protected confirmar(): void {
    this.ocupado.set(true);
    this.error.set('');
    this.api
      .retirar(this.monto(), this.sinCodigo() ? CODIGO_EXENTO : this.codigo(), this.clave)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (r) => {
          this.ocupado.set(false);
          this.mensaje.set('fondos.retiroHechoBanco');
          this.mensajeDatos.set({ monto: this.usd(Math.abs(r.monto)) });
          this.reiniciar();
          this.recargar();
          this.cargarRetirable();
        },
        error: (e: unknown) => {
          this.ocupado.set(false);
          this.error.set(mensajeErrorFondos(e));
        },
      });
  }

  /** Compras y ventas: comisión y G/P. Depósitos y retiros: estado de la transferencia. */
  protected verDetalle(m: Movimiento): void {
    if (!['COMPRA', 'VENTA', 'DEPOSITO', 'RETIRO'].includes(m.tipo)) {
      return;
    }
    this.api
      .detalle(m.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (d) => this.detalle.set(d), error: () => this.detalle.set(null) });
  }
}
