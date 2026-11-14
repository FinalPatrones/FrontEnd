import {
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  model,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

/**
 * País del catálogo de registro con su indicativo y la longitud del número nacional
 * (sin el indicativo). `ejemplo` es el número que se muestra de placeholder.
 */
export interface PaisTelefono {
  iso3: string;
  iso2: string;
  indicativo: string;
  min: number;
  max: number;
  ejemplo: string;
}

/** Los mismos países de PAISES (catalogos-registro), Colombia primero. */
export const PAISES_TELEFONO: readonly PaisTelefono[] = [
  { iso3: 'COL', iso2: 'co', indicativo: '57', min: 10, max: 10, ejemplo: '3001234567' },
  { iso3: 'ARG', iso2: 'ar', indicativo: '54', min: 10, max: 11, ejemplo: '91123456789' },
  { iso3: 'BRA', iso2: 'br', indicativo: '55', min: 10, max: 11, ejemplo: '11912345678' },
  { iso3: 'CAN', iso2: 'ca', indicativo: '1', min: 10, max: 10, ejemplo: '4165550123' },
  { iso3: 'CHL', iso2: 'cl', indicativo: '56', min: 9, max: 9, ejemplo: '912345678' },
  { iso3: 'ECU', iso2: 'ec', indicativo: '593', min: 9, max: 9, ejemplo: '991234567' },
  { iso3: 'ESP', iso2: 'es', indicativo: '34', min: 9, max: 9, ejemplo: '612345678' },
  { iso3: 'USA', iso2: 'us', indicativo: '1', min: 10, max: 10, ejemplo: '2015550123' },
  { iso3: 'MEX', iso2: 'mx', indicativo: '52', min: 10, max: 10, ejemplo: '5512345678' },
  { iso3: 'PAN', iso2: 'pa', indicativo: '507', min: 8, max: 8, ejemplo: '61234567' },
  { iso3: 'PER', iso2: 'pe', indicativo: '51', min: 9, max: 9, ejemplo: '912345678' },
  { iso3: 'VEN', iso2: 've', indicativo: '58', min: 10, max: 10, ejemplo: '4121234567' },
];

const COLOMBIA = PAISES_TELEFONO[0];

/** Grupos del número nacional según su longitud: 10 dígitos → 319 207 5462. */
function grupos(longitud: number): number[] {
  switch (longitud) {
    case 7:
      return [3, 4];
    case 8:
      return [4, 4];
    case 9:
      return [3, 3, 3];
    case 10:
      return [3, 3, 4];
    case 11:
      return [3, 4, 4];
    default:
      return Array.from({ length: Math.ceil(longitud / 3) }, () => 3);
  }
}

/**
 * Número nacional con espacios. Mientras se escribe sigue el patrón del número
 * completo del país ("319 2" camino de "319 207 5462").
 */
export function formatearNacional(digitos: string, pais: PaisTelefono = COLOMBIA): string {
  const patron = grupos(digitos.length >= pais.min ? digitos.length : pais.max);
  const partes: string[] = [];
  let resto = digitos;
  for (const n of patron) {
    if (!resto) break;
    partes.push(resto.slice(0, n));
    resto = resto.slice(n);
  }
  if (resto) partes.push(resto);
  return partes.join(' ');
}

/** "+573192075462" → "+57 319 207 5462"; un número de otro país queda igual. */
export function formatearTelefono(e164: string): string {
  const leido = separar(e164);
  return leido
    ? `+${leido.pais.indicativo} ${formatearNacional(leido.nacional, leido.pais)}`
    : e164;
}

/**
 * Separa un número internacional en país y número nacional. Con indicativos
 * compartidos (+1) prefiere `preferido` si coincide.
 */
export function separar(
  valor: string,
  preferido?: PaisTelefono,
): { pais: PaisTelefono; nacional: string } | null {
  const digitos = valor.replace(/\D/g, '');
  const candidatos = [...PAISES_TELEFONO]
    .filter((p) => digitos.startsWith(p.indicativo))
    // El indicativo más largo gana (+593 antes que +5…); con +1, Estados Unidos.
    .sort(
      (a, b) =>
        b.indicativo.length - a.indicativo.length ||
        Number(b.iso3 === 'USA') - Number(a.iso3 === 'USA'),
    );
  if (!candidatos.length) return null;
  const pais =
    preferido && candidatos.some((p) => p.iso3 === preferido.iso3) ? preferido : candidatos[0];
  return { pais, nacional: digitos.slice(pais.indicativo.length) };
}

/** E.164 de un país del catálogo con la longitud nacional correcta. */
export function telefonoValido(e164: string): boolean {
  if (!/^\+[1-9]\d{7,14}$/.test(e164)) return false;
  const leido = separar(e164);
  return (
    !!leido && leido.nacional.length >= leido.pais.min && leido.nacional.length <= leido.pais.max
  );
}

/**
 * Celular con indicativo: bandera y "+57" a la izquierda (Colombia por defecto, se
 * cambia en la lista) y el número con espacios, "319 207 5462". `valor` es E.164 sin
 * espacios ("+573192075462"), lo que espera ms01; vacío si no hay dígitos. Si se pega
 * un número con "+", el indicativo elige el país.
 */
@Component({
  selector: 'aud-campo-telefono',
  imports: [TranslocoPipe],
  host: {
    '(document:click)': 'alClicFuera($event)',
    '(keydown.escape)': 'cerrar(true)',
  },
  template: `
    <div class="campo" [class.invalido]="invalido()">
      <button
        #disparador
        class="pais"
        type="button"
        aria-haspopup="listbox"
        [attr.aria-expanded]="abierto()"
        [attr.aria-label]="
          ('telefono.pais' | transloco) +
          ': ' +
          ('cat.pais.' + pais().iso3 | transloco) +
          ' +' +
          pais().indicativo
        "
        (click)="alternar()"
        (keydown.arrowDown)="abrir(); $event.preventDefault()"
      >
        <img [src]="'banderas/' + pais().iso2 + '.svg'" alt="" width="22" height="16" />
        <span class="indicativo">+{{ pais().indicativo }}</span>
        <svg class="chevron" viewBox="0 0 24 24" width="12" height="12" aria-hidden="true">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      <input
        #entrada
        type="tel"
        inputmode="tel"
        autocomplete="tel-national"
        [attr.name]="nombre()"
        [attr.id]="idEntrada()"
        [attr.aria-label]="'telefono.numero' | transloco"
        [class.invalido]="invalido()"
        [placeholder]="formatearNacional(pais().ejemplo, pais())"
        [value]="visible()"
        (input)="alEscribir($event)"
      />
    </div>
    @if (abierto()) {
      <ul class="menu" role="listbox" [attr.aria-label]="'telefono.pais' | transloco">
        @for (p of paises; track p.iso3; let n = $index) {
          <li role="none">
            <button
              #opcion
              type="button"
              role="option"
              [attr.aria-selected]="p.iso3 === pais().iso3"
              [class.activo]="p.iso3 === pais().iso3"
              (click)="elegir(p)"
              (keydown.arrowDown)="mover(n, 1, $event)"
              (keydown.arrowUp)="mover(n, -1, $event)"
            >
              <img
                [src]="'banderas/' + p.iso2 + '.svg'"
                alt=""
                width="22"
                height="16"
                loading="lazy"
              />
              <span class="nombre">{{ 'cat.pais.' + p.iso3 | transloco }}</span>
              <span class="indicativo">+{{ p.indicativo }}</span>
            </button>
          </li>
        }
      </ul>
    }
  `,
  styles: `
    :host {
      position: relative;
      display: block;
    }
    .campo {
      display: flex;
      gap: 8px;
    }
    .campo input {
      flex: 1;
      min-width: 0;
      letter-spacing: 0.02em;
    }
    .pais {
      display: inline-flex;
      flex: none;
      align-items: center;
      gap: 6px;
      min-height: 40px;
      padding: 0 10px;
      border: 1px solid var(--border-default);
      border-radius: 10px;
      background: rgb(8 21 18 / 55%);
      color: var(--texto);
      font: inherit;
      cursor: pointer;
      transition:
        border-color 160ms ease,
        box-shadow 160ms ease;
    }
    .pais:hover,
    .pais[aria-expanded='true'] {
      border-color: var(--border-active);
    }
    .pais:focus-visible {
      outline: none;
      border-color: var(--border-active);
      box-shadow: 0 0 0 3px var(--glow-green);
    }
    .invalido .pais {
      border-color: var(--negativo);
    }
    img {
      display: block;
      border-radius: 3px;
      box-shadow: 0 0 0 1px rgb(255 255 255 / 12%);
      object-fit: cover;
    }
    .indicativo {
      font-variant-numeric: tabular-nums;
    }
    .chevron {
      fill: none;
      stroke: currentColor;
      stroke-width: 1.8;
      stroke-linecap: round;
      stroke-linejoin: round;
      color: var(--texto-suave);
      transition: transform 160ms ease;
    }
    [aria-expanded='true'] .chevron {
      transform: rotate(180deg);
    }
    .menu {
      position: absolute;
      top: calc(100% + 6px);
      left: 0;
      z-index: 30;
      width: min(280px, 100%);
      max-height: 300px;
      margin: 0;
      padding: 6px;
      overflow-y: auto;
      list-style: none;
      background: rgb(16 37 31 / 92%);
      border: 1px solid var(--border-default);
      border-radius: 12px;
      box-shadow: 0 12px 32px rgb(0 0 0 / 45%);
      -webkit-backdrop-filter: blur(14px) saturate(140%);
      backdrop-filter: blur(14px) saturate(140%);
      animation: aparecer 120ms ease-out;
    }
    .menu button {
      display: flex;
      align-items: center;
      gap: 10px;
      width: 100%;
      padding: 8px 10px;
      border: 0;
      border-radius: 8px;
      background: transparent;
      color: var(--texto);
      font: inherit;
      font-size: 0.9rem;
      text-align: left;
      cursor: pointer;
    }
    .menu .nombre {
      flex: 1;
    }
    .menu .indicativo {
      color: var(--texto-suave);
    }
    .menu button:hover,
    .menu button:focus-visible {
      background: rgb(255 255 255 / 6%);
      outline: none;
    }
    .menu button.activo,
    .menu button.activo .indicativo {
      color: var(--primario);
      font-weight: 600;
    }
    @keyframes aparecer {
      from {
        opacity: 0;
        transform: translateY(-4px);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .menu,
      .chevron {
        animation: none;
        transition: none;
      }
    }
  `,
})
export class CampoTelefono {
  /** E.164 sin espacios ("+573192075462"); vacío si no hay número. */
  readonly valor = model('');
  readonly nombre = input('telefono');
  readonly idEntrada = input<string | null>(null);
  readonly invalido = input(false);

  protected readonly paises = PAISES_TELEFONO;
  protected readonly formatearNacional = formatearNacional;
  protected readonly pais = signal<PaisTelefono>(COLOMBIA);
  protected readonly nacional = signal('');
  protected readonly abierto = signal(false);
  protected readonly visible = computed(() => formatearNacional(this.nacional(), this.pais()));

  private readonly elemento = inject(ElementRef<HTMLElement>);
  private readonly disparador = viewChild.required<ElementRef<HTMLButtonElement>>('disparador');
  private readonly entrada = viewChild.required<ElementRef<HTMLInputElement>>('entrada');
  private readonly opciones = viewChildren<ElementRef<HTMLButtonElement>>('opcion');

  constructor() {
    // Un valor que llega de afuera (p. ej. al volver a este paso) se muestra separado.
    effect(() => {
      const externo = this.valor();
      if (externo === this.e164()) return;
      const leido = separar(externo, this.pais());
      if (leido) {
        this.pais.set(leido.pais);
        this.nacional.set(leido.nacional.slice(0, leido.pais.max));
      } else if (!externo) {
        this.nacional.set('');
      }
    });
  }

  private e164(): string {
    return this.nacional() ? `+${this.pais().indicativo}${this.nacional()}` : '';
  }

  protected alEscribir(evento: Event): void {
    const campo = evento.target as HTMLInputElement;
    const texto = campo.value;
    const cursor = campo.selectionStart ?? texto.length;
    const digitosAntes = texto.slice(0, cursor).replace(/\D/g, '').length;
    let digitos = texto.replace(/\D/g, '');
    let pais = this.pais();

    // Pegado o escrito con "+": el indicativo decide el país.
    const leido = texto.trim().startsWith('+') ? separar(digitos, pais) : null;
    if (leido) {
      pais = leido.pais;
      digitos = leido.nacional;
    } else if (
      digitos.length === pais.indicativo.length + pais.max &&
      digitos.startsWith(pais.indicativo)
    ) {
      // Número completo sin "+" (573192075462): se quita el indicativo repetido.
      digitos = digitos.slice(pais.indicativo.length);
    }
    digitos = digitos.slice(0, pais.max);

    this.pais.set(pais);
    this.nacional.set(digitos);
    this.valor.set(this.e164());

    // El input muestra los espacios; el cursor queda después del mismo dígito.
    const formateado = formatearNacional(digitos, pais);
    campo.value = formateado;
    const desplazados = leido ? formateado.length : posicionDelDigito(formateado, digitosAntes);
    campo.setSelectionRange(desplazados, desplazados);
  }

  protected elegir(pais: PaisTelefono): void {
    this.pais.set(pais);
    this.nacional.update((d) => d.slice(0, pais.max));
    this.valor.set(this.e164());
    this.cerrar();
    this.entrada().nativeElement.focus();
  }

  protected alternar(): void {
    if (this.abierto()) {
      this.cerrar();
    } else {
      this.abrir();
    }
  }

  protected abrir(): void {
    this.abierto.set(true);
    queueMicrotask(() => {
      const activo = PAISES_TELEFONO.indexOf(this.pais());
      this.opciones()[activo]?.nativeElement.focus();
    });
  }

  protected cerrar(devolverFoco = false): void {
    if (!this.abierto()) return;
    this.abierto.set(false);
    if (devolverFoco) this.disparador().nativeElement.focus();
  }

  protected mover(indice: number, paso: number, evento: Event): void {
    evento.preventDefault();
    const total = this.opciones().length;
    this.opciones()[(indice + paso + total) % total]?.nativeElement.focus();
  }

  protected alClicFuera(evento: MouseEvent): void {
    if (!this.elemento.nativeElement.contains(evento.target as Node)) this.cerrar();
  }
}

/** Posición en el texto formateado justo después del dígito número `n`. */
function posicionDelDigito(texto: string, n: number): number {
  if (n <= 0) return 0;
  let vistos = 0;
  for (let i = 0; i < texto.length; i++) {
    if (/\d/.test(texto[i]) && ++vistos === n) return i + 1;
  }
  return texto.length;
}
