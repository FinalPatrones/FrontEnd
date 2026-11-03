import { Component, OnDestroy, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Revelar } from '../../compartido/efectos';
import { Autenticacion, errorDeAutenticacion } from '../../core/autenticacion';
import { CANAL_POR_DEFECTO, NOMBRE_CANAL, preposicionDestino } from '../../core/canales';
import { esCorreo } from '../../core/validacion';

/**
 * UI-PUB-03 · Verificación del correo o del teléfono, según el canal de ms01 (HU-06 CA2), contra
 * POST /api/auth/registro/verificar y /reenviar. Llega aquí después del registro o
 * desde el login (`?correo=`) si la cuenta aún no se verificó. Al validar el código
 * la cuenta queda activa y ms01 avisa al resto del sistema (UsuarioRegistrado).
 */
@Component({
  selector: 'aud-verificar-registro',
  imports: [FormsModule, RouterLink, Revelar],
  template: `
    <section class="tarjeta formulario" audRevelar>
      <h1>Verifica tu {{ contacto() }}</h1>
      @if (aviso()) {
        <div class="aviso aviso--exito" role="status">{{ aviso() }}</div>
      }
      @if (error()) {
        <div class="aviso aviso--error" role="alert">{{ error() }}</div>
      }
      @if (autenticacion.verificacion(); as v) {
        @if (v.destino && v.enviado) {
          <p>
            Te enviamos un código por <strong>{{ canal() }}</strong> {{ preposicion() }}
            <strong>{{ v.destino }}</strong
            >.
            @if (restante() > 0) {
              <span class="texto-suave">Vence en {{ reloj() }}.</span>
            }
          </p>
        } @else if (v.destino) {
          <p>
            Tu cuenta quedó creada, pero no pudimos enviar el código {{ preposicion() }}
            <strong>{{ v.destino }}</strong
            >. Pide uno nuevo.
          </p>
        } @else {
          <p>
            Tu cuenta <strong>{{ v.correo }}</strong> aún no está verificada. Pide un código para
            terminar.
          </p>
        }
        @if (v.canal === 'whatsapp') {
          <p class="texto-suave">
            Mientras Twilio esté en modo sandbox, el mensaje solo llega si tu número está unido al
            sandbox de WhatsApp de Acciones UD.
          </p>
        }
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
          <button class="enlace" type="button" (click)="reenviar()" [disabled]="reenviando()">
            {{ reenviando() ? 'Enviando…' : 'Enviar un código nuevo' }}
          </button>
        </p>
      } @else {
        <p>Escribe el correo con el que te registraste y te enviamos un código nuevo.</p>
        <form (ngSubmit)="empezarConCorreo()">
          <label>
            <span class="etiqueta">Correo</span>
            <input
              name="correoVerificacion"
              type="email"
              [(ngModel)]="correoEscrito"
              required
              autocomplete="email"
            />
          </label>
          <button class="boton boton--primario" type="submit" [disabled]="!correoValido()">
            Enviarme un código
          </button>
        </form>
      }
      <p class="texto-suave">¿Ya la verificaste? <a routerLink="/login">Inicia sesión</a></p>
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
export class VerificarRegistro implements OnInit, OnDestroy {
  /** `?correo=` al venir del login con la cuenta sin verificar. */
  readonly correo = input<string>();

  protected readonly autenticacion = inject(Autenticacion);
  private readonly router = inject(Router);

  protected readonly codigo = signal('');
  protected readonly correoEscrito = signal('');
  protected readonly enviando = signal(false);
  protected readonly reenviando = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);
  private readonly ahora = signal(Date.now());
  private intervalo: ReturnType<typeof setInterval> | undefined;

  protected readonly codigoValido = computed(() => /^\d{6}$/.test(this.codigo()));
  protected readonly correoValido = computed(() => esCorreo(this.correoEscrito().trim()));
  private readonly canalCodigo = computed(
    () => this.autenticacion.verificacion()?.canal ?? CANAL_POR_DEFECTO,
  );
  protected readonly canal = computed(() => NOMBRE_CANAL[this.canalCodigo()]);
  protected readonly preposicion = computed(() => preposicionDestino(this.canalCodigo()));
  protected readonly contacto = computed(() =>
    this.canalCodigo() === 'correo' ? 'correo' : 'teléfono',
  );
  protected readonly restante = computed(() =>
    Math.max(
      0,
      Math.ceil(((this.autenticacion.verificacion()?.venceEn ?? 0) - this.ahora()) / 1000),
    ),
  );
  protected readonly reloj = computed(() => {
    const s = this.restante();
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  });

  ngOnInit(): void {
    const correo = this.correo();
    if (correo && this.autenticacion.verificacion()?.correo !== correo.trim().toLowerCase()) {
      this.autenticacion.prepararVerificacion(correo);
    }
    this.intervalo = setInterval(() => this.ahora.set(Date.now()), 1000);
  }

  ngOnDestroy(): void {
    clearInterval(this.intervalo);
  }

  protected empezarConCorreo(): void {
    this.autenticacion.prepararVerificacion(this.correoEscrito());
    this.reenviar();
  }

  protected verificar(): void {
    this.enviando.set(true);
    this.error.set(null);
    this.aviso.set(null);
    this.autenticacion.verificarRegistro(this.codigo()).subscribe({
      next: () => {
        this.enviando.set(false);
        // Tras iniciar sesión se ve el estado de la cuenta en el custodio (UI-PUB-04).
        this.router.navigate(['/login'], {
          queryParams: { registrado: '1', destino: '/registro/estado' },
        });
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
          this.error.set(
            problema.estado === 429
              ? 'Agotaste los intentos para este código. Pide uno nuevo.'
              : 'El código venció o ya se usó. Pide uno nuevo.',
          );
        } else {
          this.error.set(problema.mensaje);
        }
      },
    });
  }

  protected reenviar(): void {
    this.reenviando.set(true);
    this.error.set(null);
    this.aviso.set(null);
    this.autenticacion.reenviarCodigoRegistro().subscribe({
      next: () => {
        this.reenviando.set(false);
        // ms01 no dice si la cuenta existe: el mensaje es el mismo en ambos casos.
        this.aviso.set('Si la cuenta está pendiente de verificar, te enviamos un código nuevo.');
      },
      error: (e: unknown) => {
        this.reenviando.set(false);
        const problema = errorDeAutenticacion(e);
        this.error.set(
          problema.estado === 429
            ? 'Ya te enviamos varios códigos. Espera unos minutos antes de pedir otro.'
            : problema.mensaje,
        );
      },
    });
  }
}
