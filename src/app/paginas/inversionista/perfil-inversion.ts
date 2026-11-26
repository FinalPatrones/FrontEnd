import { Component, computed, inject, signal } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { toSignal } from '@angular/core/rxjs-interop';
import { Revelar } from '../../compartido/efectos';
import { Fecha } from '../../compartido/formato';
import { FORMULARIO, OpcionSelector } from '../../compartido/formulario';
import { PestanasPerfil } from '../../compartido/pestanas-perfil';
import {
  AsesoriaApi,
  DatosPerfilInversion,
  Horizonte,
  NivelRiesgo,
  PerfilInversion,
  errorAsesoria,
} from '../../core/asesoria';

export const NIVELES: NivelRiesgo[] = ['CONSERVADOR', 'MODERADO', 'AGRESIVO'];
export const HORIZONTES: Horizonte[] = ['CORTO', 'MEDIANO', 'LARGO'];
export const MAX_OBJETIVOS = 5;

/** Valida el formulario con las mismas reglas de ms12; devuelve los campos con error. */
export function erroresPerfil(p: {
  objetivos: string[];
  toleranciaPerdida: number | null;
  notas: string;
}): Record<string, string> {
  const errores: Record<string, string> = {};
  const objetivos = p.objetivos.map((o) => o.trim()).filter((o) => o);
  if (objetivos.length === 0 || objetivos.length > MAX_OBJETIVOS) {
    errores['objetivos'] = 'perfilInversion.errObjetivos';
  } else if (objetivos.some((o) => o.length > 120)) {
    errores['objetivos'] = 'perfilInversion.errObjetivoLargo';
  }
  const t = p.toleranciaPerdida;
  if (t === null || !Number.isInteger(t) || t < 0 || t > 100) {
    errores['toleranciaPerdida'] = 'perfilInversion.errTolerancia';
  }
  if (p.notas.trim().length > 1000) {
    errores['notas'] = 'perfilInversion.errNotas';
  }
  return errores;
}

/**
 * UI-INV-24 · Perfil de inversión (HU-65, RF-53, CU-30): nivel de riesgo, horizonte,
 * objetivos y pérdida tolerable. ms12 guarda cada cambio como una versión nueva (el
 * historial queda abajo) y avisa al comisionista vigente para que defina su estrategia.
 */
@Component({
  selector: 'aud-perfil-inversion',
  imports: [Fecha, PestanasPerfil, Revelar, TranslocoPipe, ...FORMULARIO],
  template: `
    <h1>{{ 'perfilInversion.titulo' | transloco }}</h1>
    <aud-pestanas-perfil />
    <p class="texto-suave">{{ 'perfilInversion.ayuda' | transloco }}</p>

    @if (aviso(); as a) {
      <div class="aviso aviso--exito" role="status">{{ a | transloco }}</div>
    }
    @if (error(); as e) {
      <div class="aviso aviso--error" role="alert">{{ e }}</div>
    }

    @if (cargado()) {
      <form
        class="tarjeta formulario"
        novalidate
        (submit)="$event.preventDefault(); guardar()"
        audRevelar
      >
        <fieldset>
          <legend>{{ 'perfilInversion.nivelRiesgo' | transloco }}</legend>
          <div class="niveles">
            @for (n of niveles; track n) {
              <label class="nivel" [class.activo]="nivelRiesgo() === n">
                <input
                  type="radio"
                  name="nivelRiesgo"
                  [value]="n"
                  [checked]="nivelRiesgo() === n"
                  (change)="nivelRiesgo.set(n)"
                />
                <strong>{{ 'perfilInversion.niveles.' + n | transloco }}</strong>
                <span class="texto-suave">{{
                  'perfilInversion.nivelesAyuda.' + n | transloco
                }}</span>
              </label>
            }
          </div>
        </fieldset>

        <aud-campo para="horizonte" [etiqueta]="'perfilInversion.horizonte' | transloco">
          <aud-selector
            id="horizonte"
            [opciones]="opcionesHorizonte()"
            [valor]="horizonte()"
            (valorChange)="horizonte.set($event ?? horizonte())"
          />
        </aud-campo>

        <aud-campo
          para="objetivo-0"
          [etiqueta]="'perfilInversion.objetivos' | transloco"
          [ayuda]="'perfilInversion.objetivosAyuda' | transloco: { max: maxObjetivos }"
          [error]="errores()['objetivos'] ? (errores()['objetivos'] | transloco) : ''"
        >
          <div class="objetivos">
            @for (o of objetivos(); track $index) {
              <div class="objetivo">
                <aud-texto
                  [id]="'objetivo-' + $index"
                  [valor]="o"
                  (valorChange)="cambiarObjetivo($index, $event)"
                  [maximo]="120"
                  [etiquetaAccesible]="'perfilInversion.objetivoN' | transloco: { n: $index + 1 }"
                />
                @if (objetivos().length > 1) {
                  <button
                    class="boton boton--texto"
                    type="button"
                    (click)="quitarObjetivo($index)"
                    [attr.aria-label]="'perfilInversion.quitar' | transloco"
                  >
                    ✕
                  </button>
                }
              </div>
            }
            @if (objetivos().length < maxObjetivos) {
              <button class="boton boton--texto agregar" type="button" (click)="agregarObjetivo()">
                + {{ 'perfilInversion.agregarObjetivo' | transloco }}
              </button>
            }
          </div>
        </aud-campo>

        <aud-campo
          para="tolerancia"
          [etiqueta]="'perfilInversion.tolerancia' | transloco"
          [ayuda]="'perfilInversion.toleranciaAyuda' | transloco"
          [error]="
            errores()['toleranciaPerdida'] ? (errores()['toleranciaPerdida'] | transloco) : ''
          "
        >
          <aud-texto
            id="tolerancia"
            tipo="number"
            [min]="0"
            [max]="100"
            [paso]="1"
            sufijo="%"
            [valor]="toleranciaTexto()"
            (valorChange)="toleranciaTexto.set($event)"
            [invalido]="!!errores()['toleranciaPerdida']"
          />
        </aud-campo>

        <aud-campo
          para="notas-perfil"
          [etiqueta]="'perfilInversion.notas' | transloco"
          [error]="errores()['notas'] ? (errores()['notas'] | transloco) : ''"
        >
          <aud-area-texto id="notas-perfil" [(valor)]="notas" [maximo]="1000" [filas]="3" />
        </aud-campo>

        <button class="boton boton--primario" type="submit" [disabled]="guardando()">
          {{ (guardando() ? 'perfilInversion.guardando' : 'perfilInversion.guardar') | transloco }}
        </button>
      </form>

      <section class="tarjeta" audRevelar>
        <h2>{{ 'perfilInversion.historial' | transloco }}</h2>
        @if (historial().length === 0) {
          <p class="texto-suave">{{ 'perfilInversion.sinHistorial' | transloco }}</p>
        } @else {
          <ol class="historial">
            @for (v of historial(); track v.version) {
              <li [attr.data-version]="v.version">
                <strong>v{{ v.version }}</strong> · {{ v.creadoEn | fecha: 'short' }} ·
                {{ 'perfilInversion.niveles.' + v.nivelRiesgo | transloco }} ·
                {{ 'perfilInversion.horizontes.' + v.horizonte | transloco }} ·
                {{ 'perfilInversion.toleranciaCorta' | transloco: { pct: v.toleranciaPerdida } }}
                <div class="texto-suave">{{ v.objetivos.join(' · ') }}</div>
              </li>
            }
          </ol>
        }
      </section>
    } @else if (!error()) {
      <p class="texto-suave" role="status">{{ 'asesoria.cargando' | transloco }}</p>
    }
  `,
  styles: `
    .formulario {
      display: grid;
      gap: 16px;
      max-width: 720px;
      margin-bottom: 16px;
    }
    fieldset {
      border: 0;
      padding: 0;
      margin: 0;
    }
    legend {
      margin-bottom: 8px;
      color: var(--texto-suave);
      font-size: 0.8125rem;
      font-weight: 600;
    }
    .niveles {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 10px;
    }
    .nivel {
      display: grid;
      gap: 4px;
      padding: 12px;
      border: 1px solid var(--border-default);
      border-radius: 12px;
      cursor: pointer;
    }
    .nivel.activo {
      border-color: var(--border-active);
      box-shadow: 0 0 0 3px var(--glow-green);
    }
    .nivel input {
      justify-self: start;
    }
    .objetivos {
      display: grid;
      gap: 8px;
    }
    .objetivo {
      display: flex;
      gap: 8px;
      align-items: center;
    }
    .objetivo aud-texto {
      flex: 1;
    }
    .agregar {
      justify-self: start;
    }
    h2 {
      margin: 0 0 12px;
    }
    .historial {
      display: grid;
      gap: 10px;
      margin: 0;
      padding-left: 18px;
    }
  `,
})
export class PerfilInversionPagina {
  private readonly api = inject(AsesoriaApi);
  private readonly transloco = inject(TranslocoService);
  private readonly traducciones = toSignal(this.transloco.selectTranslation());

  protected readonly niveles = NIVELES;
  protected readonly maxObjetivos = MAX_OBJETIVOS;
  protected readonly cargado = signal(false);
  protected readonly guardando = signal(false);
  protected readonly intento = signal(false);
  protected readonly aviso = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);

  protected readonly nivelRiesgo = signal<NivelRiesgo>('MODERADO');
  protected readonly horizonte = signal<Horizonte>('MEDIANO');
  protected readonly objetivos = signal<string[]>(['']);
  protected readonly toleranciaTexto = signal('10');
  protected readonly notas = signal('');
  protected readonly historial = signal<PerfilInversion[]>([]);

  protected readonly opcionesHorizonte = computed<OpcionSelector<Horizonte>[]>(() => {
    this.traducciones();
    return HORIZONTES.map((h) => ({
      valor: h,
      etiqueta: this.transloco.translate(`perfilInversion.horizontes.${h}`),
    }));
  });

  private readonly tolerancia = computed(() => {
    const texto = this.toleranciaTexto().trim();
    return texto === '' ? null : Number(texto);
  });

  protected readonly errores = computed(() =>
    this.intento()
      ? erroresPerfil({
          objetivos: this.objetivos(),
          toleranciaPerdida: this.tolerancia(),
          notas: this.notas(),
        })
      : {},
  );

  constructor() {
    this.api.perfilInversion().subscribe({
      next: (r) => {
        this.aplicar(r.actual);
        this.historial.set(r.historial);
        this.cargado.set(true);
      },
      error: (e: unknown) => this.error.set(errorAsesoria(e).mensaje),
    });
  }

  private aplicar(p: PerfilInversion | null): void {
    if (!p) {
      return;
    }
    this.nivelRiesgo.set(p.nivelRiesgo);
    this.horizonte.set(p.horizonte);
    this.objetivos.set(p.objetivos.length ? [...p.objetivos] : ['']);
    this.toleranciaTexto.set(String(p.toleranciaPerdida));
    this.notas.set(p.notas ?? '');
  }

  protected cambiarObjetivo(i: number, valor: string): void {
    this.objetivos.update((l) => l.map((o, j) => (j === i ? valor : o)));
  }

  protected agregarObjetivo(): void {
    this.objetivos.update((l) => (l.length < MAX_OBJETIVOS ? [...l, ''] : l));
  }

  protected quitarObjetivo(i: number): void {
    this.objetivos.update((l) => l.filter((_, j) => j !== i));
  }

  protected guardar(): void {
    this.intento.set(true);
    this.aviso.set(null);
    this.error.set(null);
    if (Object.keys(this.errores()).length > 0) {
      return;
    }
    const datos: DatosPerfilInversion = {
      nivelRiesgo: this.nivelRiesgo(),
      horizonte: this.horizonte(),
      objetivos: this.objetivos()
        .map((o) => o.trim())
        .filter((o) => o),
      toleranciaPerdida: this.tolerancia()!,
      notas: this.notas().trim() || null,
    };
    this.guardando.set(true);
    this.api.guardarPerfilInversion(datos).subscribe({
      next: (r) => {
        this.guardando.set(false);
        this.intento.set(false);
        this.aplicar(r.actual);
        this.historial.set(r.historial);
        this.aviso.set('perfilInversion.ok');
      },
      error: (e: unknown) => {
        this.guardando.set(false);
        const problema = errorAsesoria(e);
        const campos = Object.values(problema.errores);
        this.error.set(campos.length ? campos.join(' · ') : problema.mensaje);
      },
    });
  }
}
