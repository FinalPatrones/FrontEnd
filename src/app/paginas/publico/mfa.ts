import { DOCUMENT } from '@angular/common';
import {
  Component,
  OnDestroy,
  OnInit,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { CodigoOtp } from '../../compartido/codigo-otp';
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
  imports: [TranslocoPipe, FormsModule, RouterLink, Revelar, CodigoOtp],
  template: `
    <div class="logo-centro">
      <img
        class="logo-img"
        src="assets/identidad/acciones-ud-logo-medianoche-esmeralda.png"
        alt="Acciones UD"
      />
    </div>
    <section class="tarjeta formulario" audRevelar>
      <h1>{{ 'mfa.titulo' | transloco }}</h1>
      @if (autenticacion.desafio(); as d) {
        <p>
          {{ 'mfa.enviamosPor' | transloco }} <strong>{{ canal() | transloco }}</strong>
          {{ preposicion() | transloco }}
          <strong>{{ d.destino }}</strong
          >.
          @if (restante() > 0) {
            <span class="texto-suave">{{ 'mfa.vence' | transloco: { tiempo: reloj() } }}</span>
          }
        </p>
        @if (d.canal === 'whatsapp') {
          <p class="texto-suave">
            {{ 'mfa.sandbox' | transloco }}
          </p>
        }
      }
      @if (aviso()) {
        <div class="aviso aviso--exito" role="status">{{ aviso()! | transloco }}</div>
      }
      @if (error()) {
        <div class="aviso aviso--error" role="alert">{{ error()! | transloco }}</div>
      }
      @if (bloqueado()) {
        <a class="boton boton--primario" routerLink="/login" [queryParams]="{ destino: destino() }">
          {{ 'mfa.volverLogin' | transloco }}
        </a>
      } @else {
        <form (ngSubmit)="verificar()">
          <span class="etiqueta">{{ 'mfa.codigo' | transloco }}</span>
          <aud-codigo-otp
            [valor]="codigo()"
            (valorChange)="alCambiarCodigo($event)"
            (completo)="verificar()"
            [etiqueta]="'mfa.codigo' | transloco"
            [deshabilitado]="enviando()"
            [invalido]="codigoErroneo()"
          />
          <p class="texto-suave ayuda-codigo">{{ 'mfa.automatico' | transloco }}</p>
          <button
            class="boton boton--primario"
            type="submit"
            [disabled]="enviando() || !codigoValido()"
          >
            {{ (enviando() ? 'mfa.verificando' : 'mfa.verificar') | transloco }}
          </button>
        </form>
        <p class="texto-suave">
          {{ 'mfa.noLlego' | transloco }}
          @if (esperaReenvio() > 0) {
            {{ 'mfa.podrasPedir' | transloco: { segundos: esperaReenvio() } }}
          } @else {
            <button class="enlace" type="button" (click)="reenviar()" [disabled]="reenviando()">
              {{ (reenviando() ? 'mfa.enviando' : 'mfa.enviarNuevo') | transloco }}
            </button>
          }
        </p>
      }
    </section>
  `,
  styles: `
    .ayuda-codigo {
      margin: -4px 0 0;
      text-align: center;
      font-size: 0.8rem;
    }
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
  private readonly transloco = inject(TranslocoService);
  private readonly documento = inject(DOCUMENT);

  protected readonly codigo = signal('');
  /** Marca las casillas en rojo tras un código incorrecto, hasta que se vuelva a escribir. */
  protected readonly codigoErroneo = signal(false);
  private readonly campoCodigo = viewChild(CodigoOtp);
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
    setTimeout(() => this.campoCodigo()?.enfocarCampo());
  }

  /**
   * Si la navegación falla (por ejemplo, no se pudo descargar el chunk de la
   * pantalla tras un despliegue), se carga la ruta completa: la sesión se recupera
   * con la cookie de refresh al arrancar.
   */
  protected cargarCompleta(ruta: string): void {
    this.documento.defaultView?.location.assign(ruta);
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
        this.aviso.set('mfa.nuevoEnviado');
      },
      error: (e: unknown) => {
        this.reenviando.set(false);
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

  protected alCambiarCodigo(valor: string): void {
    this.codigo.set(valor);
    if (valor) {
      this.codigoErroneo.set(false);
    }
  }

  /**
   * Se llama al llenar la sexta casilla, con Enter o con el botón; nunca dos veces a
   * la vez. Tras un código correcto el desafío ya no existe y el formulario queda
   * bloqueado hasta salir de la página: un Enter mientras se descarga la siguiente
   * pantalla no vuelve a verificar.
   */
  protected verificar(): void {
    if (this.enviando() || !this.codigoValido() || !this.autenticacion.desafio()) {
      return;
    }
    this.enviando.set(true);
    this.error.set(null);
    this.aviso.set(null);
    this.autenticacion.verificarCodigo(this.codigo()).subscribe({
      next: (usuario) => {
        // enviando sigue en true: el formulario no se rehabilita mientras se navega.
        const ruta = rutaTrasIniciar(usuario.rol, this.destino(), usuario.roles);
        this.router.navigateByUrl(ruta).catch(() => this.cargarCompleta(ruta));
      },
      error: (e: unknown) => {
        this.enviando.set(false);
        this.codigo.set('');
        const problema = errorDeAutenticacion(e);
        if (problema.estado === 401 && problema.intentosRestantes !== undefined) {
          const n = problema.intentosRestantes;
          this.error.set(
            this.transloco.translate(n === 1 ? 'mfa.incorrecto1' : 'mfa.incorrecto', { n }),
          );
          this.codigoErroneo.set(true);
          // Las casillas se habilitan en el siguiente ciclo; ahí se devuelve el foco.
          setTimeout(() => this.campoCodigo()?.enfocarCampo());
        } else if (problema.estado === 401 || problema.estado === 429) {
          // Código vencido, ya usado o intentos agotados: el desafío no sirve más.
          this.autenticacion.descartarDesafio();
          this.bloqueado.set(true);
          this.error.set(problema.estado === 429 ? 'mfa.agotaste' : 'mfa.vencio');
        } else {
          this.error.set(problema.mensaje);
        }
      },
    });
  }
}
