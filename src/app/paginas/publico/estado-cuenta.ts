import { TranslocoPipe } from '@jsverse/transloco';
import { Component, DestroyRef, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { Revelar } from '../../compartido/efectos';
import { errorDeAutenticacion } from '../../core/autenticacion';
import { Cuenta, FaseCustodio, TEXTO_FASE, UsuarioMe, faseCustodio } from '../../core/cuenta';
import { Sesion } from '../../core/sesion';
import { IdPlan, planPendiente } from '../../core/suscripciones';
import { SincronizacionIdentificacionPanel } from '../../compartido/sincronizacion-identificacion';

/** Cada cuánto se vuelve a consultar mientras ms05 crea la cuenta, y hasta cuándo. */
export const INTERVALO_CONSULTA_MS = 5_000;
export const CONSULTAS_MAXIMAS = 24;

/**
 * UI-PUB-04 · Estado de la cuenta en custodio (HU-08, RF-02, CU-08). ms05 abre la
 * cuenta en Alpaca al consumir `UsuarioRegistrado` y ms01 guarda su estado
 * (`CuentaBrokerCreada`) en `perfil.cuentaBrokerEstado` de GET /api/usuarios/me.
 * Mientras no esté lista se consulta cada 5 s durante 2 minutos. Necesita sesión:
 * sin ella invita a iniciar sesión y vuelve aquí.
 */
@Component({
  selector: 'aud-estado-cuenta',
  imports: [TranslocoPipe, RouterLink, Revelar, SincronizacionIdentificacionPanel],
  template: `
    <section class="tarjeta formulario" audRevelar>
      <span class="etiqueta">{{ 'estadoCuenta.etiqueta' | transloco }}</span>
      @if (sesion.activa()) {
        <aud-sincronizacion-identificacion
          [gestionExterna]="true"
          [usuario]="usuario()"
          (consultaSolicitada)="consultar()"
        />
        <a class="boton boton--texto" routerLink="/app/perfil/datos-broker">{{
          'perfil.verDatosBroker' | transloco
        }}</a>
      }
      @if (!sesion.activa()) {
        <h1>{{ 'estadoCuenta.creada' | transloco }}</h1>
        <p>{{ 'estadoCuenta.iniciaParaVer' | transloco }}</p>
        <a class="boton boton--primario" routerLink="/login" [queryParams]="{ destino: ruta }">
          {{ 'estadoCuenta.iniciarSesion' | transloco }}
        </a>
      } @else if (error()) {
        <h1>{{ 'estadoCuenta.noPudimos' | transloco }}</h1>
        <div class="aviso aviso--error" role="alert">{{ error()! | transloco }}</div>
        <button class="boton" type="button" (click)="consultar()">
          {{ 'estadoCuenta.reintentar' | transloco }}
        </button>
      } @else if (fase(); as f) {
        <h1>{{ texto(f).titulo | transloco }}</h1>
        <p>{{ texto(f).detalle | transloco }}</p>
        @if (esperando()) {
          <p class="texto-suave" role="status">
            <span class="punto" aria-hidden="true"></span>
            {{ 'estadoCuenta.consultandoNuevo' | transloco }}
          </p>
        } @else if (f === 'pendiente' || f === 'en-proceso') {
          <p class="texto-suave">
            {{ 'estadoCuenta.enProceso' | transloco }}
          </p>
          <button class="boton" type="button" (click)="consultar()">
            {{ 'estadoCuenta.consultarNuevo' | transloco }}
          </button>
        }
        @if (estadoBroker()) {
          <p class="texto-suave">
            {{ 'estadoCuenta.estadoBroker' | transloco: { estado: estadoBroker() } }}
          </p>
        }
        @if (planPendiente(); as p) {
          <div class="aviso aviso--info plan-pendiente" data-prueba="plan-pendiente">
            <strong>{{ 'estadoCuenta.planPendiente' | transloco }}</strong>
            <span>{{ 'estadoCuenta.planPendienteTexto' | transloco }}</span>
            <a
              class="boton boton--primario"
              routerLink="/app/premium"
              [queryParams]="{ plan: p }"
              >{{ 'estadoCuenta.pagarPremium' | transloco }}</a
            >
          </div>
        }
        <a class="boton" [class.boton--primario]="!planPendiente()" routerLink="/app/inicio">{{
          'estadoCuenta.irInicio' | transloco
        }}</a>
      } @else {
        <p class="texto-suave" role="status">{{ 'estadoCuenta.consultando' | transloco }}</p>
      }
    </section>
  `,
  styles: `
    .plan-pendiente {
      display: grid;
      gap: 8px;
      justify-items: start;
      margin: 12px 0;
    }
    .punto {
      display: inline-block;
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--primario);
      animation: latido 1.2s ease-in-out infinite;
    }
    @keyframes latido {
      50% {
        opacity: 0.3;
      }
    }
  `,
})
export class EstadoCuenta implements OnInit, OnDestroy {
  protected readonly sesion = inject(Sesion);
  private readonly cuenta = inject(Cuenta);
  private readonly destruccion = inject(DestroyRef);
  protected readonly usuario = signal<UsuarioMe | null>(null);
  private consultando = false;
  protected readonly ruta = '/registro/estado';
  /** Plan Premium elegido en el registro y aún sin pagar (el usuario no es premium). */
  protected readonly planPendiente = computed<IdPlan | null>(() =>
    this.sesion.usuario()?.premium ? null : planPendiente(),
  );

  protected readonly fase = signal<FaseCustodio | null>(null);
  protected readonly estadoBroker = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  private readonly consultas = signal(0);
  private temporizador: ReturnType<typeof setTimeout> | undefined;

  protected readonly esperando = computed(() => {
    const f = this.fase();
    const pendiente = this.usuario()?.sincronizacionBroker?.estado === 'PENDIENTE';
    return (
      (f === 'pendiente' || f === 'en-proceso' || pendiente) && this.consultas() < CONSULTAS_MAXIMAS
    );
  });

  ngOnInit(): void {
    if (this.sesion.activa()) {
      this.consultar();
    }
  }

  ngOnDestroy(): void {
    clearTimeout(this.temporizador);
  }

  protected texto(fase: FaseCustodio) {
    return TEXTO_FASE[fase];
  }

  protected consultar(): void {
    if (this.consultando) return;
    clearTimeout(this.temporizador);
    this.error.set(null);
    this.consultas.set(0);
    this.una();
  }

  private una(): void {
    this.consultando = true;
    this.cuenta
      .yo()
      .pipe(takeUntilDestroyed(this.destruccion))
      .subscribe({
        next: (usuario) => {
          this.consultando = false;
          this.usuario.set(usuario);
          const estado = usuario.perfil?.cuentaBrokerEstado ?? null;
          this.estadoBroker.set(estado);
          this.fase.set(faseCustodio(estado));
          this.consultas.update((n) => n + 1);
          if (this.esperando()) {
            this.temporizador = setTimeout(() => this.una(), INTERVALO_CONSULTA_MS);
          }
        },
        error: (e: unknown) => {
          this.consultando = false;
          this.error.set(errorDeAutenticacion(e).mensaje);
        },
      });
  }
}
