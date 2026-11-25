import { Component, DestroyRef, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { catchError, forkJoin, of } from 'rxjs';
import { Dinero } from '../../compartido/dinero';
import { Revelar } from '../../compartido/efectos';
import { Fecha } from '../../compartido/formato';
import { Sesion } from '../../core/sesion';
import {
  IdPlan,
  Navegador,
  PLANES_VALIDOS,
  Plan,
  Suscripcion,
  SuscripcionesApi,
  errorSuscripcion,
  guardarPlanPendiente,
  mensajeError,
  planPendiente,
  vigente,
} from '../../core/suscripciones';

/** Beneficios de Premium (claves premium.beneficios.<clave>). */
const BENEFICIOS = ['watchlist', 'alertas', 'tiempoReal', 'cancelar'] as const;

/**
 * UI-INV-16 · Planes Premium (ms11, AUD-203). Muestra los planes de
 * GET /api/suscripciones/planes y, al elegir uno, pide la sesión de Stripe
 * Checkout y redirige a Stripe. Si ya es premium muestra su suscripción; si el
 * token aún no trae el claim (el webhook llegó después del último token), lo
 * renueva. `?plan=` (o el plan elegido en el registro) deja ese plan resaltado.
 */
@Component({
  selector: 'aud-premium',
  imports: [Dinero, Fecha, Revelar, RouterLink, TranslocoPipe],
  template: `
    <span class="etiqueta">UI-INV-16</span>
    <h1>{{ 'premium.titulo' | transloco }}</h1>
    <p class="texto-suave">{{ 'premium.subtitulo' | transloco }}</p>

    @if (error(); as e) {
      <div class="aviso aviso--error" role="alert">
        {{ e | transloco }}
        <button class="boton boton--texto" type="button" (click)="cargar()">
          {{ 'premium.reintentar' | transloco }}
        </button>
      </div>
    }

    @if (cargando()) {
      <p class="texto-suave" role="status">{{ 'premium.cargando' | transloco }}</p>
    } @else if (esPremium(); as s) {
      <section class="tarjeta actual" audRevelar data-prueba="ya-premium">
        <span class="pastilla pastilla--positivo">{{ 'premium.activo' | transloco }}</span>
        <h2>{{ 'premium.yaEres' | transloco }}</h2>
        <p>
          {{ 'premium.planActual' | transloco }}
          <strong>{{ 'premium.intervalo.' + s.intervalo | transloco }}</strong>
          ·
          {{ (s.renovacion_automatica ? 'premium.renuevaEl' : 'premium.terminaEl') | transloco }}
          <strong>{{ s.periodo_fin | fecha: 'longDate' }}</strong>
        </p>
        <div class="acciones">
          <a class="boton boton--primario" routerLink="/app/perfil/suscripcion">{{
            'premium.gestionar' | transloco
          }}</a>
          <a class="boton" routerLink="/app/watchlist">{{ 'premium.irWatchlist' | transloco }}</a>
          <a class="boton" routerLink="/app/alertas">{{ 'premium.irAlertas' | transloco }}</a>
        </div>
      </section>
    } @else {
      @if (suscripcion()?.estado === 'pago_fallido') {
        <div class="aviso" role="alert">
          {{ 'premium.pagoFallido' | transloco }}
          <a routerLink="/app/perfil/suscripcion">{{ 'premium.gestionar' | transloco }}</a>
        </div>
      }
      <div class="planes">
        @for (p of planes(); track p.id) {
          <article
            class="tarjeta plan"
            [class.elegido]="p.id === elegido()"
            [attr.data-plan]="p.id"
            audRevelar
          >
            @if (p.intervalo === 'anual') {
              <span class="pastilla pastilla--info">{{ 'premium.ahorro' | transloco }}</span>
            }
            <h2>{{ 'premium.intervalo.' + p.intervalo | transloco }}</h2>
            <p class="precio">{{ p.precio.monto | dinero: p.precio.moneda }}</p>
            <span class="texto-suave">{{ 'premium.por.' + p.intervalo | transloco }}</span>
            <button
              class="boton"
              [class.boton--primario]="p.id === elegido()"
              type="button"
              [disabled]="pagando() !== null"
              (click)="pagar(p.id)"
            >
              {{ (pagando() === p.id ? 'premium.redirigiendo' : 'premium.pagar') | transloco }}
            </button>
          </article>
        }
      </div>
      <section class="tarjeta" audRevelar>
        <h2>{{ 'premium.incluye' | transloco }}</h2>
        <ul class="beneficios">
          @for (b of beneficios; track b) {
            <li>{{ 'premium.beneficios.' + b | transloco }}</li>
          }
        </ul>
        <p class="texto-suave">{{ 'premium.stripe' | transloco }}</p>
      </section>
    }
  `,
  styles: `
    h1 {
      margin-bottom: 4px;
    }
    .planes {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
      gap: 16px;
      margin: 20px 0;
    }
    .plan {
      display: grid;
      gap: 8px;
      justify-items: start;
    }
    .plan.elegido {
      border-color: var(--border-active);
      box-shadow: 0 0 0 3px var(--glow-green);
    }
    .precio {
      font-size: 1.8rem;
      font-weight: 700;
      margin: 0;
    }
    .actual {
      display: grid;
      gap: 10px;
      justify-items: start;
      margin-top: 20px;
    }
    .acciones {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
    }
    .beneficios {
      margin: 8px 0 12px;
      padding-left: 20px;
      display: grid;
      gap: 6px;
    }
  `,
})
export class Premium implements OnInit {
  private readonly api = inject(SuscripcionesApi);
  private readonly navegador = inject(Navegador);
  private readonly sesion = inject(Sesion);
  private readonly ruta = inject(ActivatedRoute);
  private readonly destruccion = inject(DestroyRef);

  protected readonly beneficios = BENEFICIOS;
  protected readonly cargando = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly planes = signal<Plan[]>([]);
  protected readonly suscripcion = signal<Suscripcion | null>(null);
  protected readonly pagando = signal<IdPlan | null>(null);
  protected readonly elegido = signal<IdPlan>('plan_mensual');
  protected readonly esPremium = computed(() => {
    const s = this.suscripcion();
    return vigente(s) ? s : null;
  });

  ngOnInit(): void {
    const pedido = this.ruta.snapshot.queryParamMap.get('plan') as IdPlan | null;
    const plan = pedido && PLANES_VALIDOS.includes(pedido) ? pedido : planPendiente();
    if (plan) this.elegido.set(plan);
    this.cargar();
  }

  protected cargar(): void {
    this.cargando.set(true);
    this.error.set(null);
    forkJoin({
      planes: this.api.planes(),
      // 404 = nunca tuvo suscripción.
      mia: this.api
        .mia()
        .pipe(
          catchError((e: unknown) =>
            errorSuscripcion(e).estado === 404 ? of(null) : Promise.reject(e),
          ),
        ),
    })
      .pipe(takeUntilDestroyed(this.destruccion))
      .subscribe({
        next: ({ planes, mia }) => {
          this.planes.set(planes.planes);
          this.suscripcion.set(mia);
          this.cargando.set(false);
          if (vigente(mia)) {
            guardarPlanPendiente(null);
            // El token puede ser anterior al webhook: se renueva para traer premium.
            if (!this.sesion.usuario()?.premium) void this.sesion.renovarAhora();
          }
        },
        error: (e: unknown) => {
          this.cargando.set(false);
          this.error.set(mensajeError(e));
        },
      });
  }

  protected pagar(plan: IdPlan, origen: string | null = this.navegador.origen()): void {
    this.elegido.set(plan);
    this.pagando.set(plan);
    this.error.set(null);
    this.api.checkout(plan, origen).subscribe({
      next: ({ url }) => {
        guardarPlanPendiente(plan);
        this.navegador.irA(url);
      },
      error: (e: unknown) => {
        if (origen && errorSuscripcion(e).codigo === 'url_invalida') {
          // Se entró por una dirección distinta de APP_URL: ms11 usa sus URL de regreso.
          this.pagar(plan, null);
          return;
        }
        this.pagando.set(null);
        if (errorSuscripcion(e).codigo === 'suscripcion_vigente') {
          this.cargar();
        }
        this.error.set(mensajeError(e));
      },
    });
  }
}

/** Cada cuánto se consulta el estado al volver de Stripe, y hasta cuántas veces. */
export const INTERVALO_EXITO_MS = 2_000;
export const CONSULTAS_EXITO = 30;

/**
 * UI-INV-16 · Regreso de Stripe Checkout con pago exitoso. El webhook de Stripe
 * llega a ms11 de forma asíncrona: se consulta GET /api/suscripciones/me hasta que
 * quede `activa` y luego se renueva el token hasta que ms01 ponga el claim premium.
 */
@Component({
  selector: 'aud-premium-exito',
  imports: [Fecha, Revelar, RouterLink, TranslocoPipe],
  template: `
    <section class="tarjeta formulario" audRevelar>
      @switch (fase()) {
        @case ('esperando') {
          <span class="etiqueta">UI-INV-16</span>
          <h1>{{ 'premium.exito.esperando' | transloco }}</h1>
          <p class="texto-suave" role="status">{{ 'premium.exito.esperandoTexto' | transloco }}</p>
        }
        @case ('listo') {
          <span class="pastilla pastilla--positivo">{{ 'premium.activo' | transloco }}</span>
          <h1>{{ 'premium.exito.listo' | transloco }}</h1>
          <p>
            {{ 'premium.exito.listoTexto' | transloco }}
            <strong>{{ suscripcion()?.periodo_fin | fecha: 'longDate' }}</strong>
          </p>
          <div class="acciones">
            <a class="boton boton--primario" routerLink="/app/watchlist">{{
              'premium.irWatchlist' | transloco
            }}</a>
            <a class="boton" routerLink="/app/alertas">{{ 'premium.irAlertas' | transloco }}</a>
            <a class="boton boton--texto" routerLink="/app/perfil/suscripcion">{{
              'premium.gestionar' | transloco
            }}</a>
          </div>
        }
        @case ('demora') {
          <h1>{{ 'premium.exito.demora' | transloco }}</h1>
          <p class="texto-suave">{{ 'premium.exito.demoraTexto' | transloco }}</p>
          <button class="boton boton--primario" type="button" (click)="empezar()">
            {{ 'premium.exito.consultar' | transloco }}
          </button>
        }
      }
    </section>
  `,
  styles: `
    .acciones {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      margin-top: 12px;
    }
  `,
})
export class PremiumExito implements OnInit, OnDestroy {
  private readonly api = inject(SuscripcionesApi);
  private readonly sesion = inject(Sesion);

  protected readonly fase = signal<'esperando' | 'listo' | 'demora'>('esperando');
  protected readonly suscripcion = signal<Suscripcion | null>(null);
  private consultas = 0;
  private temporizador: ReturnType<typeof setTimeout> | undefined;

  ngOnInit(): void {
    this.empezar();
  }

  ngOnDestroy(): void {
    clearTimeout(this.temporizador);
  }

  protected empezar(): void {
    clearTimeout(this.temporizador);
    this.consultas = 0;
    this.fase.set('esperando');
    this.consultar();
  }

  private consultar(): void {
    this.consultas++;
    this.api.mia().subscribe({
      next: (s) => {
        this.suscripcion.set(s);
        if (vigente(s)) {
          void this.renovarToken();
        } else {
          this.reintentar();
        }
      },
      // 404 mientras el webhook no ha llegado; un fallo de red también se reintenta.
      error: () => this.reintentar(),
    });
  }

  /** ms01 pone premium al consumir SuscripcionActivada: puede tardar un poco más. */
  private async renovarToken(): Promise<void> {
    guardarPlanPendiente(null);
    if (!this.sesion.usuario()?.premium) {
      await this.sesion.renovarAhora();
    }
    if (this.sesion.usuario()?.premium || this.consultas >= CONSULTAS_EXITO) {
      this.fase.set('listo');
      return;
    }
    this.consultas++;
    this.temporizador = setTimeout(() => void this.renovarToken(), INTERVALO_EXITO_MS);
  }

  private reintentar(): void {
    if (this.consultas >= CONSULTAS_EXITO) {
      this.fase.set('demora');
      return;
    }
    this.temporizador = setTimeout(() => this.consultar(), INTERVALO_EXITO_MS);
  }
}

/** UI-INV-16 · El usuario volvió de Stripe sin pagar: no hubo cobro. */
@Component({
  selector: 'aud-premium-cancelado',
  imports: [Revelar, RouterLink, TranslocoPipe],
  template: `
    <section class="tarjeta formulario" audRevelar>
      <span class="etiqueta">UI-INV-16</span>
      <h1>{{ 'premium.cancelado.titulo' | transloco }}</h1>
      <p class="texto-suave">{{ 'premium.cancelado.texto' | transloco }}</p>
      <div class="acciones">
        <a class="boton boton--primario" routerLink="/app/premium">{{
          'premium.cancelado.volver' | transloco
        }}</a>
        <a class="boton" routerLink="/app/inicio">{{ 'premium.cancelado.inicio' | transloco }}</a>
      </div>
    </section>
  `,
  styles: `
    .acciones {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      margin-top: 12px;
    }
  `,
})
export class PremiumCancelado {}
