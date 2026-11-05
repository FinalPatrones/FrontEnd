import { Component, OnDestroy, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { Revelar } from '../../compartido/efectos';
import {
  Autenticacion,
  contrasenaValida,
  duracionEspera,
  errorDeAutenticacion,
} from '../../core/autenticacion';
import { esCorreo } from '../../core/validacion';

const ESPERA_REENVIO_MS = 60_000;

/**
 * UI-PUB-07 · Recuperar contraseña (HU-11, CU-24) contra ms01:
 * (1) POST /api/auth/contrasena/recuperar con el correo; el mensaje es neutro porque
 * ms01 responde 202 exista o no la cuenta. (2) POST /api/auth/contrasena/restablecer
 * con el código y la contraseña nueva; ms01 cierra todas las sesiones.
 *
 * También la usan los usuarios internos que creó un administrador para definir su
 * primera contraseña. ms01 manda un código (no un enlace), así que no hay ruta con token.
 */
@Component({
  selector: 'aud-recuperar',
  imports: [TranslocoPipe, FormsModule, RouterLink, Revelar],
  template: `
    <section class="tarjeta formulario" audRevelar>
      <h1>{{ (paso() === 1 ? 'recuperar.titulo' : 'recuperar.tituloNueva') | transloco }}</h1>
      @if (aviso()) {
        <div class="aviso aviso--exito" role="status">{{ aviso()! | transloco }}</div>
      }
      @if (error()) {
        <div class="aviso aviso--error" role="alert">{{ error()! | transloco }}</div>
      }

      @if (paso() === 1) {
        <p>
          {{ 'recuperar.escribeCorreo' | transloco }}
        </p>
        <form (ngSubmit)="pedirCodigo()">
          <label>
            <span class="etiqueta">{{ 'recuperar.correo' | transloco }}</span>
            <input
              name="correo"
              type="email"
              [(ngModel)]="correoActual"
              required
              autocomplete="username"
            />
          </label>
          <button
            class="boton boton--primario"
            type="submit"
            [disabled]="enviando() || !correoValido()"
          >
            {{ (enviando() ? 'mfa.enviando' : 'verificar.enviarme') | transloco }}
          </button>
        </form>
      } @else {
        <p class="texto-suave">
          {{ 'recuperar.cuenta' | transloco }} <strong>{{ correoActual() }}</strong> ·
          <button class="enlace" type="button" (click)="cambiarCorreo()">
            {{ 'recuperar.cambiar' | transloco }}
          </button>
        </p>
        <form (ngSubmit)="restablecer()">
          <label>
            <span class="etiqueta">{{ 'recuperar.codigo' | transloco }}</span>
            <input
              name="codigo"
              [(ngModel)]="codigo"
              required
              inputmode="numeric"
              pattern="[0-9]{6}"
              maxlength="6"
              autocomplete="one-time-code"
              placeholder="000000"
            />
          </label>
          <label>
            <span class="etiqueta">{{ 'recuperar.contrasenaNueva' | transloco }}</span>
            <input
              name="contrasenaNueva"
              type="password"
              [(ngModel)]="contrasenaNueva"
              required
              autocomplete="new-password"
              [class.invalido]="!!errorContrasena()"
            />
            @if (errorContrasena()) {
              <span class="error-campo">{{ errorContrasena()! | transloco }}</span>
            } @else {
              <span class="texto-suave">{{ 'recuperar.reglas' | transloco }}</span>
            }
          </label>
          <label>
            <span class="etiqueta">{{ 'recuperar.repite' | transloco }}</span>
            <input
              name="confirmacion"
              type="password"
              [(ngModel)]="confirmacion"
              required
              autocomplete="new-password"
              [class.invalido]="confirmacion() !== '' && confirmacion() !== contrasenaNueva()"
            />
            @if (confirmacion() !== '' && confirmacion() !== contrasenaNueva()) {
              <span class="error-campo">{{ 'registro.err.confirmacion' | transloco }}</span>
            }
          </label>
          <button class="boton boton--primario" type="submit" [disabled]="enviando() || !listo()">
            {{ (enviando() ? 'recuperar.guardando' : 'recuperar.guardar') | transloco }}
          </button>
        </form>
        <p class="texto-suave">
          {{ 'mfa.noLlego' | transloco }}
          @if (esperaReenvio() > 0) {
            {{ 'mfa.podrasPedir' | transloco: { segundos: esperaReenvio() } }}
          } @else {
            <button class="enlace" type="button" (click)="pedirCodigo()" [disabled]="enviando()">
              {{ 'mfa.enviarNuevo' | transloco }}
            </button>
          }
        </p>
      }
      <p class="texto-suave">
        <a routerLink="/login">{{ 'mfa.volverLogin' | transloco }}</a>
      </p>
    </section>
  `,
  styles: `
    .enlace {
      padding: 0;
      border: 0;
      background: none;
      color: var(--primario);
      font: inherit;
      text-decoration: underline;
      cursor: pointer;
    }
  `,
})
export class Recuperar implements OnInit, OnDestroy {
  /** `?correo=` desde el login, para no escribirlo dos veces. */
  readonly correo = input<string>();

  private readonly autenticacion = inject(Autenticacion);
  private readonly router = inject(Router);
  private readonly transloco = inject(TranslocoService);

  protected readonly paso = signal<1 | 2>(1);
  protected readonly correoActual = signal('');
  protected readonly codigo = signal('');
  protected readonly contrasenaNueva = signal('');
  protected readonly confirmacion = signal('');
  protected readonly enviando = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);
  /** Error del servidor sobre la contraseña (400 errores.contrasenaNueva). */
  private readonly errorServidorContrasena = signal<string | null>(null);
  private readonly ahora = signal(Date.now());
  private readonly reenvioPermitidoEn = signal(0);
  private intervalo: ReturnType<typeof setInterval> | undefined;

  protected readonly correoValido = computed(() => esCorreo(this.correoActual().trim()));
  protected readonly errorContrasena = computed(() => {
    const valor = this.contrasenaNueva();
    if (valor !== '' && !contrasenaValida(valor)) {
      return 'registro.err.contrasena';
    }
    return this.errorServidorContrasena();
  });
  protected readonly listo = computed(
    () =>
      /^\d{6}$/.test(this.codigo()) &&
      contrasenaValida(this.contrasenaNueva()) &&
      this.confirmacion() === this.contrasenaNueva(),
  );
  protected readonly esperaReenvio = computed(() =>
    Math.max(0, Math.ceil((this.reenvioPermitidoEn() - this.ahora()) / 1000)),
  );

  ngOnInit(): void {
    this.correoActual.set(this.correo() ?? '');
    this.intervalo = setInterval(() => this.ahora.set(Date.now()), 1000);
  }

  ngOnDestroy(): void {
    clearInterval(this.intervalo);
  }

  protected cambiarCorreo(): void {
    this.paso.set(1);
    this.aviso.set(null);
    this.error.set(null);
  }

  protected pedirCodigo(): void {
    this.enviando.set(true);
    this.error.set(null);
    this.aviso.set(null);
    this.autenticacion.recuperarContrasena(this.correoActual()).subscribe({
      next: () => {
        this.enviando.set(false);
        this.paso.set(2);
        this.reenvioPermitidoEn.set(Date.now() + ESPERA_REENVIO_MS);
        this.aviso.set('recuperar.enviado');
      },
      error: (e: unknown) => {
        this.enviando.set(false);
        const problema = errorDeAutenticacion(e);
        if (problema.estado === 429 && problema.reintentarEn) {
          this.reenvioPermitidoEn.set(Date.now() + problema.reintentarEn * 1000);
          this.error.set(
            this.transloco.translate('mfa.espera', {
              espera: duracionEspera(problema.reintentarEn),
            }),
          );
        } else {
          this.error.set(problema.mensaje);
        }
      },
    });
  }

  protected restablecer(): void {
    this.enviando.set(true);
    this.error.set(null);
    this.aviso.set(null);
    this.errorServidorContrasena.set(null);
    this.autenticacion
      .restablecerContrasena(this.correoActual(), this.codigo(), this.contrasenaNueva())
      .subscribe({
        next: () => {
          this.enviando.set(false);
          this.contrasenaNueva.set('');
          this.confirmacion.set('');
          this.router.navigate(['/login'], { queryParams: { aviso: 'restablecida' } });
        },
        error: (e: unknown) => {
          this.enviando.set(false);
          this.codigo.set('');
          const problema = errorDeAutenticacion(e);
          if (problema.estado === 400 && problema.campos['contrasenaNueva']) {
            this.errorServidorContrasena.set(problema.campos['contrasenaNueva']);
          } else if (problema.estado === 401 && problema.intentosRestantes !== undefined) {
            const n = problema.intentosRestantes;
            this.error.set(
              this.transloco.translate(n === 1 ? 'mfa.incorrecto1' : 'mfa.incorrecto', { n }),
            );
          } else if (problema.estado === 401 || problema.estado === 429) {
            this.error.set(problema.estado === 429 ? 'verificar.agotaste' : 'verificar.vencio');
          } else {
            this.error.set(problema.mensaje);
          }
        },
      });
  }
}
