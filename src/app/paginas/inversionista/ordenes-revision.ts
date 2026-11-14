import { Component, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { Dinero } from '../../compartido/dinero';
import { Revelar } from '../../compartido/efectos';
import { Fecha } from '../../compartido/formato';
import { InsigniaEstadoOrden } from '../../compartido/insignia-estado-orden';
import { TiempoReal } from '../../core/tiempo-real';
import { Orden, OrdenesApi, detalleError } from '../../core/trading';

/**
 * UI-INV-11 · Órdenes en revisión (ms04, AUD-171). Cuando el administrador cambia el
 * horario de un mercado (ms02, HorarioMercadoCambiado), las órdenes en cola de ese
 * mercado quedan EN_REVISION: el usuario decide si reconfirmarlas (vuelven a la cola
 * con el horario nuevo y lo apartado) o cancelarlas (se devuelve lo apartado).
 */
@Component({
  selector: 'aud-ordenes-revision',
  imports: [Dinero, Fecha, InsigniaEstadoOrden, Revelar, RouterLink, TranslocoPipe],
  template: `
    <div class="encabezado" audRevelar>
      <div>
        <h1>{{ 'revision.titulo' | transloco }}</h1>
        <p class="texto-suave">{{ 'revision.subtitulo' | transloco }}</p>
      </div>
      <a class="boton" routerLink="/app/ordenes">{{ 'revision.volver' | transloco }}</a>
    </div>

    @if (mensaje(); as m) {
      <div
        class="aviso"
        [class.aviso--error]="m.error"
        [class.aviso--exito]="!m.error"
        role="status"
      >
        {{ m.clave ? (m.clave | transloco: { ticker: m.ticker }) : m.texto }}
      </div>
    }

    <section class="tarjeta" audRevelar>
      @if (cargando()) {
        <p class="texto-suave">{{ 'revision.cargando' | transloco }}</p>
      } @else if (errorCarga()) {
        <div class="aviso aviso--error" role="alert">
          {{ 'revision.errorCarga' | transloco }}
          <button class="boton boton--texto" type="button" (click)="cargar()">
            {{ 'alertas.reintentar' | transloco }}
          </button>
        </div>
      } @else if (ordenes().length === 0) {
        <p class="texto-suave vacio">{{ 'revision.vacio' | transloco }}</p>
      } @else {
        <ul class="lista">
          @for (o of ordenes(); track o.id) {
            <li class="orden" [attr.data-orden]="o.id">
              <div class="cabecera">
                <a class="ticker" [routerLink]="['/app/ordenes', o.id]">{{ o.ticker }}</a>
                <span class="texto-suave"
                  >{{ 'revision.lado.' + o.lado | transloco }} · {{ o.cantidad }} ·
                  {{ o.mercadoCodigo }}</span
                >
                <aud-insignia-estado-orden [estado]="o.estado" />
              </div>
              <p class="motivo">{{ o.motivo }}</p>
              <p class="texto-suave detalle">
                @if (o.montoEstimado !== null) {
                  {{ 'revision.apartado' | transloco }} {{ o.montoEstimado | dinero }} ·
                }
                @if (o.expiraEn) {
                  {{ 'revision.vence' | transloco }} {{ o.expiraEn | fecha: 'short' }}
                }
              </p>
              <div class="acciones">
                <button
                  class="boton boton--primario"
                  type="button"
                  [disabled]="ocupada() === o.id"
                  (click)="reconfirmar(o)"
                >
                  {{ 'revision.reconfirmar' | transloco }}
                </button>
                <button
                  class="boton boton--vender"
                  type="button"
                  [disabled]="ocupada() === o.id"
                  (click)="cancelar(o)"
                >
                  {{ 'revision.cancelar' | transloco }}
                </button>
              </div>
            </li>
          }
        </ul>
      }
    </section>
  `,
  styles: `
    .encabezado {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      margin-bottom: 16px;
    }
    .encabezado p {
      margin: 4px 0 0;
    }
    .aviso {
      margin-bottom: 12px;
    }
    .lista {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      gap: 12px;
    }
    .orden {
      border: 1px solid var(--borde, rgba(127, 127, 127, 0.25));
      border-radius: 12px;
      padding: 12px 14px;
    }
    .cabecera {
      display: flex;
      gap: 10px;
      align-items: center;
      flex-wrap: wrap;
    }
    .ticker {
      font-weight: 800;
    }
    .motivo {
      margin: 8px 0 4px;
    }
    .detalle {
      margin: 0 0 8px;
    }
    .acciones {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }
    .vacio {
      padding: 24px 0;
      text-align: center;
    }
  `,
})
export class OrdenesRevision implements OnInit {
  private readonly api = inject(OrdenesApi);

  protected readonly ordenes = signal<Orden[]>([]);
  protected readonly cargando = signal(true);
  protected readonly errorCarga = signal(false);
  protected readonly ocupada = signal<string | null>(null);
  protected readonly mensaje = signal<{
    error: boolean;
    clave?: string;
    ticker?: string;
    texto?: string;
  } | null>(null);

  constructor() {
    // Un cambio de horario o una reconfirmación en otra pestaña llega por ms13.
    inject(TiempoReal)
      .cambios('orden.estado')
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.cargar(true));
  }

  ngOnInit(): void {
    this.cargar();
  }

  cargar(silencioso = false): void {
    this.cargando.set(!silencioso);
    this.errorCarga.set(false);
    this.api.historial({ estado: 'EN_REVISION', size: 50 }).subscribe({
      next: (p) => {
        this.ordenes.set(p.content);
        this.cargando.set(false);
      },
      error: () => {
        this.cargando.set(false);
        this.errorCarga.set(true);
      },
    });
  }

  protected reconfirmar(o: Orden): void {
    this.resolver(o, this.api.reconfirmar(o.id), 'revision.okReconfirmada');
  }

  protected cancelar(o: Orden): void {
    this.resolver(o, this.api.cancelar(o.id), 'revision.okCancelada');
  }

  private resolver(o: Orden, peticion: ReturnType<OrdenesApi['cancelar']>, clave: string): void {
    this.ocupada.set(o.id);
    this.mensaje.set(null);
    peticion.subscribe({
      next: () => {
        this.ocupada.set(null);
        this.ordenes.update((xs) => xs.filter((x) => x.id !== o.id));
        this.mensaje.set({ clave, ticker: o.ticker, error: false });
      },
      error: (e: unknown) => {
        this.ocupada.set(null);
        const texto = detalleError(e);
        this.mensaje.set(
          texto ? { texto, error: true } : { clave: 'revision.errorAccion', error: true },
        );
      },
    });
  }
}
