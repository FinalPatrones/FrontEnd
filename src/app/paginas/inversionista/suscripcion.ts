import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { Dinero } from '../../compartido/dinero';
import { Revelar } from '../../compartido/efectos';
import { Fecha } from '../../compartido/formato';
import { PestanasPerfil } from '../../compartido/pestanas-perfil';
import { Sesion } from '../../core/sesion';
import {
  Navegador,
  Pago,
  Suscripcion,
  SuscripcionesApi,
  errorSuscripcion,
  mensajeError,
  vigente,
} from '../../core/suscripciones';

/**
 * UI-INV-17 · Gestionar suscripción (ms11, AUD-203): estado, plan y fin del
 * periodo; cancelar la renovación (sigue premium hasta `periodo_fin`); portal de
 * Stripe para la tarjeta, las facturas o reanudar; historial de pagos paginado.
 */
@Component({
  selector: 'aud-suscripcion',
  imports: [Dinero, Fecha, PestanasPerfil, Revelar, RouterLink, TranslocoPipe],
  template: `
    <span class="etiqueta">UI-INV-17</span>
    <h1>{{ 'suscripcion.titulo' | transloco }}</h1>
    <aud-pestanas-perfil />

    @if (aviso(); as a) {
      <div class="aviso aviso--exito" role="status">{{ a | transloco }}</div>
    }
    @if (error(); as e) {
      <div class="aviso aviso--error" role="alert">{{ e | transloco }}</div>
    }

    @if (cargando()) {
      <p class="texto-suave" role="status">{{ 'premium.cargando' | transloco }}</p>
    } @else if (sinSuscripcion()) {
      <section class="tarjeta muro" audRevelar data-prueba="sin-suscripcion">
        <h2>{{ 'suscripcion.sinTitulo' | transloco }}</h2>
        <p class="texto-suave">{{ 'suscripcion.sinTexto' | transloco }}</p>
        <a class="boton boton--primario" routerLink="/app/premium">{{
          'perfil.conocerPremium' | transloco
        }}</a>
      </section>
    } @else if (suscripcion(); as s) {
      <section class="tarjeta" audRevelar>
        <div class="cabecera">
          <h2>{{ 'premium.intervalo.' + s.intervalo | transloco }}</h2>
          <span class="pastilla" [class]="'pastilla pastilla--' + claseEstado()">{{
            'suscripcion.estado.' + estadoVisto() | transloco
          }}</span>
        </div>
        <dl class="datos">
          @if (s.periodo_fin) {
            <dt>
              {{
                (s.renovacion_automatica ? 'suscripcion.renueva' : 'suscripcion.acceso') | transloco
              }}
            </dt>
            <dd data-prueba="periodo-fin">{{ s.periodo_fin | fecha: 'longDate' }}</dd>
          }
          <dt>{{ 'suscripcion.renovacion' | transloco }}</dt>
          <dd>
            {{ (s.renovacion_automatica ? 'suscripcion.si' : 'suscripcion.no') | transloco }}
          </dd>
          @if (s.cancelada_en) {
            <dt>{{ 'suscripcion.canceladaEn' | transloco }}</dt>
            <dd>{{ s.cancelada_en | fecha: 'longDate' }}</dd>
          }
        </dl>
        @if (s.estado === 'pago_fallido') {
          <div class="aviso" role="alert">{{ 'premium.pagoFallido' | transloco }}</div>
        }
        @if (esVigente() && !s.renovacion_automatica) {
          <p class="texto-suave">{{ 'suscripcion.noRenovara' | transloco }}</p>
        }
        <div class="acciones">
          @if (esVigente() && s.renovacion_automatica) {
            @if (confirmar()) {
              <span>{{ 'suscripcion.confirmar' | transloco }}</span>
              <button
                class="boton boton--peligro"
                type="button"
                [disabled]="ocupado()"
                (click)="cancelar()"
              >
                {{ 'suscripcion.siCancelar' | transloco }}
              </button>
              <button class="boton" type="button" (click)="confirmar.set(false)">
                {{ 'suscripcion.noCancelar' | transloco }}
              </button>
            } @else {
              <button class="boton" type="button" (click)="confirmar.set(true)">
                {{ 'suscripcion.cancelar' | transloco }}
              </button>
            }
          }
          @if (!esVigente()) {
            <a class="boton boton--primario" routerLink="/app/premium">{{
              'suscripcion.volverPremium' | transloco
            }}</a>
          }
          <button
            class="boton boton--texto"
            type="button"
            [disabled]="ocupado()"
            (click)="portal()"
          >
            {{ 'suscripcion.portal' | transloco }}
          </button>
        </div>
      </section>

      <section class="tarjeta" audRevelar>
        <h2>{{ 'suscripcion.pagos' | transloco }}</h2>
        @if (pagos().length === 0) {
          <p class="texto-suave">{{ 'suscripcion.sinPagos' | transloco }}</p>
        } @else {
          <div class="tabla-contenedor">
            <table class="tabla">
              <thead>
                <tr>
                  <th>{{ 'suscripcion.fecha' | transloco }}</th>
                  <th>{{ 'suscripcion.monto' | transloco }}</th>
                  <th>{{ 'suscripcion.estadoPago' | transloco }}</th>
                </tr>
              </thead>
              <tbody>
                @for (p of pagos(); track p.id) {
                  <tr>
                    <td>{{ p.fecha | fecha: 'mediumDate' }}</td>
                    <td>{{ p.monto | dinero: p.moneda.toUpperCase() }}</td>
                    <td>
                      <span
                        class="pastilla"
                        [class.pastilla--positivo]="p.estado === 'pagado'"
                        [class.pastilla--negativo]="p.estado !== 'pagado'"
                        >{{ 'suscripcion.pago.' + estadoPago(p) | transloco }}</span
                      >
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          @if (cursor()) {
            <button class="boton boton--texto" type="button" (click)="masPagos()">
              {{ 'suscripcion.verMas' | transloco }}
            </button>
          }
        }
      </section>
    }
  `,
  styles: `
    section {
      margin-top: 20px;
    }
    .cabecera {
      display: flex;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
      margin-bottom: 12px;
    }
    .cabecera h2 {
      margin: 0;
    }
    .datos {
      display: grid;
      grid-template-columns: max-content 1fr;
      gap: 8px 20px;
      margin: 0 0 12px;
    }
    dt {
      color: var(--texto-suave);
    }
    dd {
      margin: 0;
    }
    .acciones {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 10px;
    }
    .boton--peligro {
      border-color: var(--negativo);
      color: var(--negativo);
    }
    .muro {
      display: grid;
      gap: 10px;
      justify-items: start;
      max-width: 560px;
    }
    .tabla-contenedor {
      overflow-x: auto;
    }
  `,
})
export class GestionSuscripcion implements OnInit {
  private readonly api = inject(SuscripcionesApi);
  private readonly navegador = inject(Navegador);
  private readonly sesion = inject(Sesion);
  private readonly destruccion = inject(DestroyRef);

  protected readonly cargando = signal(true);
  protected readonly sinSuscripcion = signal(false);
  protected readonly suscripcion = signal<Suscripcion | null>(null);
  protected readonly pagos = signal<Pago[]>([]);
  protected readonly cursor = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);
  protected readonly confirmar = signal(false);
  protected readonly ocupado = signal(false);

  protected readonly esVigente = computed(() => vigente(this.suscripcion()));
  /** "cancelada al final": activa y vigente pero sin renovación. */
  protected readonly estadoVisto = computed(() => {
    const s = this.suscripcion();
    if (!s) return 'pendiente';
    return s.estado === 'activa' && !s.renovacion_automatica ? 'porTerminar' : s.estado;
  });
  protected readonly claseEstado = computed(() => {
    switch (this.estadoVisto()) {
      case 'activa':
        return 'positivo';
      case 'porTerminar':
      case 'pago_fallido':
      case 'pendiente':
        return 'aviso';
      default:
        return 'negativo';
    }
  });

  ngOnInit(): void {
    this.cargar();
  }

  protected estadoPago(p: Pago): string {
    return ['pagado', 'fallido'].includes(p.estado) ? p.estado : 'otro';
  }

  private cargar(): void {
    this.api
      .mia()
      .pipe(takeUntilDestroyed(this.destruccion))
      .subscribe({
        next: (s) => {
          this.suscripcion.set(s);
          this.cargando.set(false);
          // El token puede ir atrasado respecto de ms11 (premium en un sentido u otro).
          if (vigente(s) !== !!this.sesion.usuario()?.premium) void this.sesion.renovarAhora();
          this.masPagos();
        },
        error: (e: unknown) => {
          this.cargando.set(false);
          if (errorSuscripcion(e).estado === 404) {
            this.sinSuscripcion.set(true);
          } else {
            this.error.set(mensajeError(e));
          }
        },
      });
  }

  protected masPagos(): void {
    this.api.pagos(20, this.cursor() ?? undefined).subscribe({
      next: (p) => {
        this.pagos.update((actual) => [...actual, ...p.pagos]);
        this.cursor.set(p.siguiente_cursor);
      },
      error: (e: unknown) => this.error.set(mensajeError(e)),
    });
  }

  protected cancelar(): void {
    this.ocupado.set(true);
    this.error.set(null);
    this.api.cancelar().subscribe({
      next: (s) => {
        this.ocupado.set(false);
        this.confirmar.set(false);
        this.suscripcion.set(s);
        this.aviso.set('suscripcion.cancelada');
      },
      error: (e: unknown) => {
        this.ocupado.set(false);
        this.confirmar.set(false);
        this.error.set(mensajeError(e));
      },
    });
  }

  protected portal(origen: string | null = this.navegador.origen()): void {
    this.ocupado.set(true);
    this.error.set(null);
    this.api.portal(origen).subscribe({
      next: ({ url }) => this.navegador.irA(url),
      error: (e: unknown) => {
        if (origen && errorSuscripcion(e).codigo === 'url_invalida') {
          this.portal(null);
          return;
        }
        this.ocupado.set(false);
        this.error.set(mensajeError(e));
      },
    });
  }
}
