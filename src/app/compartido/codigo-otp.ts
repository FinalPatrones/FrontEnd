import {
  Component,
  ElementRef,
  computed,
  input,
  model,
  output,
  signal,
  viewChild,
} from '@angular/core';

/** Cantidad de dígitos de los códigos de un solo uso de ms01 (MFA, registro, recuperación). */
export const LARGO_CODIGO = 6;

/**
 * Código de un solo uso en 6 casillas. Por debajo hay un único `<input>` transparente
 * que cubre las casillas: así siguen funcionando pegar, el autocompletado del SMS
 * (`one-time-code`), los lectores de pantalla y el teclado numérico del celular, sin
 * mover el foco entre seis campos. Al llenar la sexta casilla emite `completo`.
 */
@Component({
  selector: 'aud-codigo-otp',
  template: `
    <div
      class="otp"
      [class.otp--enfocado]="enfocado()"
      [class.otp--error]="invalido()"
      [class.otp--deshabilitado]="deshabilitado()"
    >
      @for (i of posiciones; track i) {
        <span
          class="otp__casilla"
          [class.otp__casilla--llena]="digitos()[i]"
          [class.otp__casilla--activa]="enfocado() && i === indiceActivo()"
          aria-hidden="true"
          >{{ digitos()[i] ?? '' }}</span
        >
        @if (i === mitad - 1) {
          <span class="otp__separador" aria-hidden="true"></span>
        }
      }
      <input
        #entrada
        class="otp__entrada"
        [name]="nombre()"
        [value]="valor()"
        [disabled]="deshabilitado()"
        [attr.aria-label]="etiqueta()"
        [attr.aria-invalid]="invalido() || null"
        type="text"
        inputmode="numeric"
        pattern="[0-9]*"
        autocomplete="one-time-code"
        [attr.maxlength]="largo"
        (input)="alEscribir($event)"
        (focus)="enfocar(true)"
        (blur)="enfocado.set(false)"
        (click)="alFinal()"
        (keyup)="alFinal()"
      />
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .otp {
      position: relative;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      margin: 4px 0;
    }
    .otp__casilla {
      display: grid;
      place-items: center;
      width: clamp(38px, 11vw, 46px);
      height: clamp(46px, 13vw, 54px);
      border-radius: 10px;
      border: 1px solid var(--border-default);
      background: rgb(8 21 18 / 55%);
      color: var(--texto);
      font-size: 1.4rem;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
      transition:
        border-color 160ms ease,
        box-shadow 160ms ease,
        background 160ms ease,
        transform 160ms ease;
    }
    .otp__casilla--llena {
      border-color: rgb(16 185 129 / 55%);
      background: rgb(8 21 18 / 75%);
      animation: otp-entra 140ms ease-out;
    }
    .otp__casilla--activa {
      border-color: var(--border-active);
      box-shadow: 0 0 0 3px var(--glow-green);
    }
    .otp__casilla--activa:empty::after {
      content: '';
      width: 2px;
      height: 22px;
      border-radius: 1px;
      background: var(--color-mint);
      animation: otp-cursor 1s steps(1) infinite;
    }
    .otp__separador {
      width: 10px;
      height: 2px;
      border-radius: 1px;
      background: var(--border-default);
    }
    .otp--error .otp__casilla {
      border-color: var(--negativo);
    }
    .otp--error {
      animation: otp-sacude 320ms ease;
    }
    .otp--deshabilitado .otp__casilla {
      opacity: 0.55;
    }
    .otp .otp__entrada.otp__entrada {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      min-height: 0;
      padding: 0;
      border: 0;
      background: transparent;
      box-shadow: none;
      color: transparent;
      caret-color: transparent;
      font-size: 16px;
      letter-spacing: 2em;
      outline: none;
      cursor: text;
    }
    .otp__entrada::selection {
      background: transparent;
    }
    @keyframes otp-entra {
      from {
        transform: scale(0.92);
      }
      to {
        transform: scale(1);
      }
    }
    @keyframes otp-cursor {
      50% {
        opacity: 0;
      }
    }
    @keyframes otp-sacude {
      25% {
        transform: translateX(-6px);
      }
      50% {
        transform: translateX(5px);
      }
      75% {
        transform: translateX(-3px);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .otp,
      .otp__casilla,
      .otp__casilla--activa:empty::after {
        animation: none;
      }
    }
  `,
})
export class CodigoOtp {
  /** Código escrito hasta ahora (solo dígitos). */
  readonly valor = model('');
  readonly nombre = input('codigo');
  readonly etiqueta = input('');
  readonly deshabilitado = input(false);
  readonly invalido = input(false);
  /** Se emite una vez cada que el código llega a 6 dígitos. */
  readonly completo = output<string>();

  protected readonly largo = LARGO_CODIGO;
  protected readonly mitad = LARGO_CODIGO / 2;
  protected readonly posiciones = Array.from({ length: LARGO_CODIGO }, (_, i) => i);
  protected readonly enfocado = signal(false);
  protected readonly digitos = computed(() => this.valor().split(''));
  protected readonly indiceActivo = computed(() => Math.min(this.valor().length, LARGO_CODIGO - 1));

  private readonly entrada = viewChild.required<ElementRef<HTMLInputElement>>('entrada');

  /** Pone el foco en el código (al cargar la pantalla o tras un error). */
  enfocarCampo(): void {
    this.entrada().nativeElement.focus();
  }

  protected enfocar(valor: boolean): void {
    this.enfocado.set(valor);
    this.alFinal();
  }

  protected alEscribir(evento: Event): void {
    const campo = evento.target as HTMLInputElement;
    const limpio = campo.value.replace(/\D/g, '').slice(0, LARGO_CODIGO);
    campo.value = limpio;
    const antes = this.valor();
    this.valor.set(limpio);
    if (limpio.length === LARGO_CODIGO && limpio !== antes) {
      this.completo.emit(limpio);
    }
  }

  /** El cursor siempre va al final: las casillas se llenan y borran en orden. */
  protected alFinal(): void {
    const campo = this.entrada().nativeElement;
    const fin = campo.value.length;
    if (campo.selectionStart !== fin || campo.selectionEnd !== fin) {
      campo.setSelectionRange(fin, fin);
    }
  }
}
