import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Revelar } from '../../compartido/efectos';
import { errorDeAutenticacion } from '../../core/autenticacion';
import { Cuenta, FaseCustodio, TEXTO_FASE, faseCustodio } from '../../core/cuenta';
import { Sesion } from '../../core/sesion';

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
  imports: [RouterLink, Revelar],
  template: `
    <section class="tarjeta formulario" audRevelar>
      <span class="etiqueta">Cuenta en el custodio</span>
      @if (!sesion.activa()) {
        <h1>Tu cuenta quedó creada</h1>
        <p>Inicia sesión para ver si el bróker ya abrió tu cuenta de inversión.</p>
        <a class="boton boton--primario" routerLink="/login" [queryParams]="{ destino: ruta }">
          Iniciar sesión
        </a>
      } @else if (error()) {
        <h1>No pudimos consultar tu cuenta</h1>
        <div class="aviso aviso--error" role="alert">{{ error() }}</div>
        <button class="boton" type="button" (click)="consultar()">Reintentar</button>
      } @else if (fase(); as f) {
        <h1>{{ texto(f).titulo }}</h1>
        <p>{{ texto(f).detalle }}</p>
        @if (esperando()) {
          <p class="texto-suave" role="status">
            <span class="punto" aria-hidden="true"></span> Consultando de nuevo…
          </p>
        } @else if (f === 'pendiente' || f === 'en-proceso') {
          <p class="texto-suave">
            Sigue en proceso. Puedes entrar a la plataforma mientras tanto; te avisaremos por
            correo.
          </p>
          <button class="boton" type="button" (click)="consultar()">Consultar de nuevo</button>
        }
        @if (estadoBroker()) {
          <p class="texto-suave">Estado informado por el bróker: {{ estadoBroker() }}</p>
        }
        <a class="boton boton--primario" routerLink="/app/inicio">Ir al inicio</a>
      } @else {
        <p class="texto-suave" role="status">Consultando…</p>
      }
    </section>
  `,
  styles: `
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
  protected readonly ruta = '/registro/estado';

  protected readonly fase = signal<FaseCustodio | null>(null);
  protected readonly estadoBroker = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  private readonly consultas = signal(0);
  private temporizador: ReturnType<typeof setTimeout> | undefined;

  protected readonly esperando = computed(() => {
    const f = this.fase();
    return (f === 'pendiente' || f === 'en-proceso') && this.consultas() < CONSULTAS_MAXIMAS;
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
    clearTimeout(this.temporizador);
    this.error.set(null);
    this.consultas.set(0);
    this.una();
  }

  private una(): void {
    this.cuenta.yo().subscribe({
      next: (usuario) => {
        const estado = usuario.perfil?.cuentaBrokerEstado ?? null;
        this.estadoBroker.set(estado);
        this.fase.set(faseCustodio(estado));
        this.consultas.update((n) => n + 1);
        if (this.esperando()) {
          this.temporizador = setTimeout(() => this.una(), INTERVALO_CONSULTA_MS);
        }
      },
      error: (e: unknown) => this.error.set(errorDeAutenticacion(e).mensaje),
    });
  }
}
