import { TranslocoPipe } from '@jsverse/transloco';
import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { EMPTY, filter, merge, switchMap, takeWhile, timer } from 'rxjs';
import { InsigniaEstadoOrden } from '../../compartido/insignia-estado-orden';
import { Orden, OrdenesApi, TransicionOrden } from '../../core/trading';
import { TiempoReal } from '../../core/tiempo-real';
import { RouterLink } from '@angular/router';
import { Dinero } from '../../compartido/dinero';
import { FocoLuz, Revelar } from '../../compartido/efectos';

/** Claves de ordenDetalle.pasos.<paso>. */
const PASOS = ['pendiente', 'enviada', 'enEjecucion', 'ejecutada'];

const INTERVALO_MS = 3000;
const FINALES = new Set(['EJECUTADA', 'CANCELADA', 'RECHAZADA', 'EXPIRADA', 'FALLIDA']);

@Component({
  selector: 'aud-orden-detalle',
  imports: [DatePipe, TranslocoPipe, Dinero, FocoLuz, InsigniaEstadoOrden, Revelar, RouterLink],
  template: `
    @if (orden(); as o) {
      <div class="encabezado" audRevelar>
        <div>
          <span class="etiqueta">{{ 'ordenDetalle.etiqueta' | transloco }}</span>
          <h1>
            {{ o.ticker }} ·
            {{ 'ordenes.lados.' + (o.lado === 'COMPRA' ? 'Compra' : 'Venta') | transloco }}
          </h1>
          <p class="texto-suave">
            {{
              o.tipo === 'MARKET'
                ? 'Market'
                : o.tipo === 'LIMIT'
                  ? 'Limit'
                  : o.tipo === 'STOP_LOSS'
                    ? 'Stop Loss'
                    : 'Take Profit'
            }}
            · {{ o.cantidad }} · {{ o.mercadoCodigo }} · {{ 'ordenDetalle.creada' | transloco }}
            {{ o.creadaEn | date: 'medium' }}
          </p>
        </div>
        <div class="acciones">
          <a class="boton" routerLink="/app/portafolio">{{
            'ordenDetalle.verPortafolio' | transloco
          }}</a>
          <a class="boton boton--primario" routerLink="/app/operar">{{
            'ordenDetalle.nuevaOrden' | transloco
          }}</a>
        </div>
      </div>

      <section class="tarjeta estado-vivo" audRevelar audFocoLuz>
        <div class="cabecera-panel">
          <div>
            <h2>{{ 'ordenDetalle.estadoVivo' | transloco }}</h2>
            <p class="texto-suave">{{ 'ordenDetalle.seguimiento' | transloco }}</p>
          </div>
          <aud-insignia-estado-orden [estado]="o.estado" [encolada]="o.encolada" />
        </div>

        <ol class="linea-tiempo" [attr.aria-label]="'ordenDetalle.progreso' | transloco">
          @for (paso of pasos; track paso; let i = $index) {
            <li
              class="paso"
              [class.completado]="i <= pasoActual()"
              [attr.aria-current]="i === pasoActual() ? 'step' : null"
            >
              <span class="numero">{{ i + 1 }}</span>
              <span class="nombre">{{ 'ordenDetalle.pasos.' + paso | transloco }}</span>
            </li>
          }
        </ol>

        @if (o.encolada && o.estado === 'PENDIENTE') {
          <div class="aviso aviso--info en-cola" role="note">
            {{ 'ordenDetalle.enCola' | transloco }}
            @if (o.expiraEn) {
              {{ 'ordenDetalle.vence' | transloco: { fecha: (o.expiraEn | date: 'medium') } }}
            }
          </div>
        }

        @if (o.motivo) {
          <div class="resultado">
            <span class="icono-resultado" aria-hidden="true">{{
              o.estado === 'EJECUTADA' ? '✓' : 'i'
            }}</span>
            <div>
              <strong>{{ 'estadoOrden.' + o.estado + '.texto' | transloco }}</strong>
              <p class="texto-suave">{{ o.motivo }}</p>
            </div>
          </div>
        }

        <div class="metricas">
          <div class="metrica">
            <span class="etiqueta">{{ 'ordenDetalle.precioReal' | transloco }}</span>
            <strong>{{
              o.precioPromedio ?? (o.tipo === 'STOP_LOSS' ? o.precioStop : o.precioLimite) | dinero
            }}</strong>
          </div>
          <div class="metrica">
            <span class="etiqueta">{{ 'ordenDetalle.cantidadEjecutada' | transloco }}</span>
            <strong>{{
              'ordenDetalle.deTotal' | transloco: { n: o.cantidadEjecutada, total: o.cantidad }
            }}</strong>
          </div>
          <div class="metrica">
            <span class="etiqueta">{{ 'ordenDetalle.comisionLiquidada' | transloco }}</span>
            <strong>{{ o.comisionEstimada | dinero }}</strong>
          </div>
          <div class="metrica">
            <span class="etiqueta">{{ 'ordenDetalle.totalDebitado' | transloco }}</span>
            <strong>{{ o.montoEstimado | dinero }}</strong>
          </div>
        </div>
      </section>

      <section class="variantes" audRevelar>
        <div class="titulo-variantes">
          <h2>{{ 'ordenDetalle.historial' | transloco }}</h2>
        </div>
        <ol class="historial">
          @for (t of transiciones(); track t.numero) {
            <li>
              @if (t.estadoAnterior) {
                <span class="texto-suave"
                  >{{ 'estadoOrden.' + t.estadoAnterior + '.texto' | transloco }} →</span
                >
              }
              <strong>{{ 'estadoOrden.' + t.estadoNuevo + '.texto' | transloco }}</strong>
              <span class="texto-suave">
                · {{ t.ocurridaEn | date: 'mediumTime' }} · {{ t.actor }}
                @if (t.actorId) {
                  · {{ t.actorId }}
                }
              </span>
              @if (t.motivo) {
                <div class="texto-suave">{{ t.motivo }}</div>
              }
            </li>
          }
        </ol>
      </section>
    } @else {
      <p class="texto-suave" role="status">
        {{ (error() ? 'ordenDetalle.error' : 'ordenDetalle.cargando') | transloco }}
      </p>
    }
  `,
  styles: `
    .en-cola {
      margin: 0 0 16px;
      border-left-color: var(--info);
      background: var(--info-fondo);
      color: var(--texto);
      font-weight: 400;
    }
    .encabezado {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      flex-wrap: wrap;
      margin-bottom: 16px;
    }
    .encabezado h1 {
      margin: 4px 0;
    }
    .encabezado p {
      margin: 0;
    }
    .acciones {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }
    .historial {
      display: grid;
      gap: 10px;
      padding-left: 18px;
    }
    .estado-vivo {
      margin-bottom: 20px;
    }
    .cabecera-panel {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      flex-wrap: wrap;
    }
    .cabecera-panel h2 {
      margin: 0;
    }
    .cabecera-panel p {
      margin: 4px 0 0;
      font-size: 0.85rem;
    }
    .linea-tiempo {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 8px;
      padding: 0;
      margin: 24px 0;
      list-style: none;
    }
    .paso {
      position: relative;
      display: grid;
      justify-items: center;
      gap: 8px;
      text-align: center;
      color: var(--texto-suave);
    }
    .paso::before {
      content: '';
      position: absolute;
      top: 16px;
      left: calc(-50% + 16px);
      right: calc(50% + 16px);
      height: 2px;
      background: var(--positivo);
      opacity: 0.55;
    }
    .paso:first-child::before {
      display: none;
    }
    .numero {
      position: relative;
      z-index: 1;
      display: grid;
      place-items: center;
      width: 32px;
      height: 32px;
      border: 2px solid var(--positivo);
      border-radius: 50%;
      background: var(--positivo-fondo);
      color: var(--positivo);
      font-weight: 800;
    }
    .paso.completado {
      color: var(--texto);
      font-weight: 600;
    }
    .nombre {
      font-size: 0.85rem;
    }
    .resultado {
      display: flex;
      align-items: flex-start;
      gap: 12px;
      padding: 14px;
      border: 1px solid rgb(52 211 153 / 30%);
      border-radius: 12px;
      background: var(--positivo-fondo);
    }
    .icono-resultado {
      display: grid;
      place-items: center;
      flex: 0 0 26px;
      width: 26px;
      height: 26px;
      border-radius: 50%;
      background: rgb(52 211 153 / 22%);
      color: var(--positivo);
      font-weight: 800;
    }
    .resultado strong {
      color: var(--positivo);
    }
    .resultado p {
      margin: 3px 0 0;
      font-size: 0.82rem;
    }
    .metricas {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 10px;
      margin-top: 16px;
    }
    .metrica {
      display: grid;
      gap: 3px;
      padding: 12px;
      border: 1px solid var(--border-default);
      border-radius: 12px;
      background: rgb(8 21 18 / 32%);
    }
    .metrica strong {
      font-size: 1rem;
    }
    .titulo-variantes {
      margin-bottom: 12px;
    }
    .titulo-variantes p {
      margin: 4px 0 0;
      font-size: 0.85rem;
    }
    .cuadricula-variantes {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 12px;
    }
    .variante {
      display: grid;
      align-content: start;
      gap: 8px;
    }
    .variante h3 {
      margin: 4px 0 0;
      font-size: 1rem;
    }
    .variante p {
      margin: 0;
      font-size: 0.85rem;
      line-height: 1.5;
    }
    .variante .nota {
      padding-top: 8px;
      border-top: 1px solid var(--border-default);
      font-size: 0.8rem;
    }
    @media (max-width: 900px) {
      .metricas {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
      .cuadricula-variantes {
        grid-template-columns: 1fr;
      }
    }
    @media (max-width: 640px) {
      .linea-tiempo {
        grid-template-columns: 1fr;
        justify-items: start;
      }
      .paso {
        grid-template-columns: 32px 1fr;
        justify-items: start;
        text-align: left;
      }
      .paso::before {
        display: none;
      }
      .acciones {
        width: 100%;
      }
      .acciones .boton {
        flex: 1;
      }
      .metricas {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class OrdenDetalle {
  /** ID de la orden (ruta ordenes/:id). */
  readonly id = input('');

  private readonly api = inject(OrdenesApi);
  private readonly tiempoReal = inject(TiempoReal);
  protected readonly pasos = PASOS;
  protected readonly orden = signal<Orden | null>(null);
  protected readonly transiciones = signal<TransicionOrden[]>([]);
  protected readonly error = signal(false);
  /** Índice del paso de la línea de tiempo según el estado de ms04. */
  protected readonly pasoActual = computed(() => {
    const estado = this.orden()?.estado;
    if (estado === 'EJECUTADA') {
      return 3;
    }
    if (estado === 'EN_EJECUCION' || estado === 'CANCELADA') {
      return 2;
    }
    if (estado === 'ENVIADA' || estado === 'RECHAZADA' || estado === 'FALLIDA') {
      return 1;
    }
    return 0;
  });

  constructor() {
    // Recarga la orden cuando ms13 avisa que cambió de estado (OrdenEstadoCambiado). Si
    // el socket no está conectado (caído o acceso de demostración), la consulta cada 3 s.
    // En un estado final deja de seguirla.
    merge(
      toObservable(this.id), // al recibir el id de la ruta
      this.tiempoReal.de('orden.estado').pipe(filter((e) => e.ordenId === this.id())),
      timer(INTERVALO_MS, INTERVALO_MS).pipe(filter(() => !this.tiempoReal.conectado())),
    )
      .pipe(
        switchMap(() => (this.id() ? this.api.detalle(this.id()) : EMPTY)),
        takeWhile((o) => !FINALES.has(o.estado), true),
        takeUntilDestroyed(),
      )
      .subscribe({
        next: (o) => {
          this.orden.set(o);
          this.api.estados(o.id).subscribe({
            next: (h) => this.transiciones.set([...h.estados].sort((a, b) => a.numero - b.numero)),
          });
        },
        error: () => this.error.set(true),
      });
  }
}
