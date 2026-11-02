import { Component, OnDestroy, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Revelar } from '../../compartido/efectos';
import { Autenticacion, errorDeAutenticacion } from '../../core/autenticacion';
import { CANAL_POR_DEFECTO, NOMBRE_CANAL, preposicionDestino } from '../../core/canales';
import { rutaTrasIniciar } from '../../core/sesion';

/**
 * UI-PUB-06 · Segundo factor (paso 2 de 2): código de 6 dígitos contra
 * POST /api/auth/mfa/verificar. Muestra a dónde se envió (enmascarado), el tiempo
 * restante y los intentos que quedan. El código no se guarda en ningún lado.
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
          <a routerLink="/login" [queryParams]="{ destino: destino() }">Vuelve a iniciar sesión</a>
          para recibir uno nuevo.
        </p>
      }
    </section>
  `,
  styles: `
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
  private readonly ahora = signal(Date.now());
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
    this.intervalo = setInterval(() => this.ahora.set(Date.now()), 1000);
  }

  ngOnDestroy(): void {
    clearInterval(this.intervalo);
  }

  protected verificar(): void {
    this.enviando.set(true);
    this.error.set(null);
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
