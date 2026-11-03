import { Component, OnDestroy, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Revelar } from '../../compartido/efectos';
import { Autenticacion, duracionEspera, errorDeAutenticacion } from '../../core/autenticacion';
import { CANAL_POR_DEFECTO, NOMBRE_CANAL, preposicionDestino } from '../../core/canales';
import { rutaTrasIniciar } from '../../core/sesion';

/** Espera mínima de ms01 entre envíos del código (HU-10 CA3). */
const ESPERA_REENVIO_MS = 60_000;

/**
 * UI-PUB-06 · Segundo factor (paso 2 de 2): código de 6 dígitos contra
 * POST /api/auth/mfa/verificar. Muestra a dónde se envió (enmascarado), el tiempo
 * restante, los intentos que quedan y permite pedir otro código pasados 60 s
 * (POST /api/auth/mfa/reenviar). El código no se guarda en ningún lado.
 */
@Component({
  selector: 'aud-mfa',
  imports: [FormsModule, RouterLink, Revelar],
  template: `
    <div class="logo-centro">
      <img
        class="logo-img"
        src="assets/identidad/acciones-ud-logo-medianoche-esmeralda.png"
        alt="Acciones UD"
      />
    </div>
    <section class="tarjeta formulario" audRevelar>
      <h1>Verifica que eres tú</h1>
      @if (autenticacion.desafio(); as d) {
        <p>
          Te enviamos un código por <strong>{{ canal() }}</strong> {{ preposicion() }}
          <strong>{{ d.destino }}</strong
          >.
          @if (restante() > 0) {
            <span class="texto-suave">Vence en {{ reloj() }}.</span>
          }
        </p>
        @if (d.canal === 'whatsapp') {
          <p class="texto-suave">
            Mientras Twilio esté en modo sandbox, el mensaje solo llega si tu número está unido al
            sandbox de WhatsApp de Acciones UD.
          </p>
        }
      }
      @if (aviso()) {
        <div class="aviso aviso--exito" role="status">{{ aviso() }}</div>
      }
      @if (error()) {
        <div class="aviso aviso--error" role="alert">{{ error() }}</div>
      }
      @if (bloqueado()) {
        <a class="boton boton--primario" routerLink="/login" [queryParams]="{ destino: destino() }">
          Volver a iniciar sesión
        </a>
      } @else {
        <form (ngSubmit)="verificar()">
          <label>
            <span class="etiqueta">Código de verificación</span>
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
          <button
            class="boton boton--primario"
            type="submit"
            [disabled]="enviando() || !codigoValido()"
          >
            {{ enviando() ? 'Verificando…' : 'Verificar' }}
          </button>
        </form>
        <p class="texto-suave">
          ¿No te llegó?
          @if (esperaReenvio() > 0) {
            Podrás pedir otro en {{ esperaReenvio() }} s.
          } @else {
            <button class="enlace" type="button" (click)="reenviar()" [disabled]="reenviando()">
              {{ reenviando() ? 'Enviando…' : 'Enviar un código nuevo' }}
            </button>
          }
        </p>
      }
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
    .logo-centro {
      display: flex;
      justify-content: center;
      margin: 24px auto 0;
      max-width: 440px;
    }
    .logo-img {
      height: 56px;
      width: auto;
      display: block;
    }
  `,
})
export class Mfa implements OnInit, OnDestroy {
  readonly destino = input<string>();

  protected readonly autenticacion = inject(Autenticacion);
  private readonly router = inject(Router);

  protected readonly codigo = signal('');
  protected readonly enviando = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly bloqueado = signal(false);
  protected readonly reenviando = signal(false);
  protected readonly aviso = signal<string | null>(null);
  private readonly ahora = signal(Date.now());
  /** Desde cuándo se puede pedir otro código (ms01 exige 60 s entre envíos). */
  private readonly reenvioPermitidoEn = signal(Date.now() + ESPERA_REENVIO_MS);
  private intervalo: ReturnType<typeof setInterval> | undefined;

  protected readonly codigoValido = computed(() => /^\d{6}$/.test(this.codigo()));
  protected readonly canal = computed(
    () => NOMBRE_CANAL[this.autenticacion.desafio()?.canal ?? CANAL_POR_DEFECTO],
  );
  protected readonly preposicion = computed(() =>
    preposicionDestino(this.autenticacion.desafio()?.canal ?? CANAL_POR_DEFECTO),
  );
  protected readonly restante = computed(() =>
    Math.max(0, Math.ceil(((this.autenticacion.desafio()?.venceEn ?? 0) - this.ahora()) / 1000)),
  );
  protected readonly esperaReenvio = computed(() =>
    Math.max(0, Math.ceil((this.reenvioPermitidoEn() - this.ahora()) / 1000)),
  );
  protected readonly reloj = computed(() => {
    const s = this.restante();
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  });

  ngOnInit(): void {
    // Sin paso 1 (recarga o acceso directo) no hay a quién verificar.
    if (!this.autenticacion.desafio()) {
      this.router.navigate(['/login'], { queryParams: { destino: this.destino() } });
      return;
    }
    const d = this.autenticacion.desafio()!;
    this.reenvioPermitidoEn.set(d.venceEn - d.expiraEn * 1000 + ESPERA_REENVIO_MS);
    this.intervalo = setInterval(() => this.ahora.set(Date.now()), 1000);
  }

  ngOnDestroy(): void {
    clearInterval(this.intervalo);
  }

  protected reenviar(): void {
    this.reenviando.set(true);
    this.error.set(null);
    this.aviso.set(null);
    this.autenticacion.reenviarCodigoMfa().subscribe({
      next: () => {
        this.reenviando.set(false);
        this.reenvioPermitidoEn.set(Date.now() + ESPERA_REENVIO_MS);
        this.aviso.set('Te enviamos un código nuevo; el anterior ya no sirve.');
      },
      error: (e: unknown) => {
        this.reenviando.set(false);
        const problema = errorDeAutenticacion(e);
        if (problema.estado === 429 && problema.reintentarEn) {
          this.reenvioPermitidoEn.set(Date.now() + problema.reintentarEn * 1000);
          this.error.set(
            `Espera ${duracionEspera(problema.reintentarEn)} antes de pedir otro código.`,
          );
        } else {
          this.error.set(problema.mensaje);
        }
      },
    });
  }

  protected verificar(): void {
    this.enviando.set(true);
    this.error.set(null);
    this.aviso.set(null);
    this.autenticacion.verificarCodigo(this.codigo()).subscribe({
      next: (usuario) => {
        this.enviando.set(false);
        this.router.navigateByUrl(rutaTrasIniciar(usuario.rol, this.destino()));
      },
      error: (e: unknown) => {
        this.enviando.set(false);
        this.codigo.set('');
        const problema = errorDeAutenticacion(e);
        if (problema.estado === 401 && problema.intentosRestantes !== undefined) {
          const n = problema.intentosRestantes;
          this.error.set(
            `Código incorrecto. Te ${n === 1 ? 'queda 1 intento' : `quedan ${n} intentos`}.`,
          );
        } else if (problema.estado === 401 || problema.estado === 429) {
          // Código vencido, ya usado o intentos agotados: el desafío no sirve más.
          this.autenticacion.descartarDesafio();
          this.bloqueado.set(true);
          this.error.set(
            problema.estado === 429
              ? 'Agotaste los intentos para este código. Vuelve a iniciar sesión.'
              : 'El código venció. Vuelve a iniciar sesión para recibir uno nuevo.',
          );
        } else {
          this.error.set(problema.mensaje);
        }
      },
    });
  }
}
